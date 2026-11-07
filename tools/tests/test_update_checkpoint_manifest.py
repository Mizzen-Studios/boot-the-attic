"""Real disposable Git fixtures; no remote, SDK or model invocation."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('checkpoint', Path(__file__).resolve().parents[1] / 'update_checkpoint_manifest.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CheckpointTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        subprocess.run(['git', 'init', '--quiet', str(self.root)], check=True)
        self.manifest = self.root / 'MANIFEST.json'
        self.manifest.write_text(json.dumps({'date': 'historical date', 'scope': 'keep exact historical scope',
                                             'excludedFiles': ['MANIFEST.json'], 'files': {}}))
        (self.root / 'source.txt').write_bytes(b'original\x00\xff\r\n')
        self.git('add', 'MANIFEST.json', 'source.txt')

    def git(self, *args):
        return module.git(self.root, *args)

    def test_exact_staged_bytes_metadata_and_self_exclusion(self):
        before_index = self.git('ls-files', '--stage', '-z')
        self.assertEqual(module.refresh(self.root, True), 1)
        result = json.loads(self.manifest.read_text())
        self.assertEqual(result['date'], 'historical date')
        self.assertEqual(result['scope'], 'keep exact historical scope')
        self.assertEqual(result['files'], {'source.txt': hashlib.sha256((self.root / 'source.txt').read_bytes()).hexdigest()})
        self.assertEqual(self.git('ls-files', '--stage', '-z'), before_index)
        self.assertEqual(module.refresh(self.root), 1)

    def test_check_is_read_only_and_write_is_deterministic(self):
        before = self.manifest.read_bytes()
        with self.assertRaisesRegex(ValueError, 'stale'):
            module.refresh(self.root)
        self.assertEqual(self.manifest.read_bytes(), before)
        module.refresh(self.root, True)
        once = self.manifest.read_bytes()
        module.refresh(self.root, True)
        self.assertEqual(self.manifest.read_bytes(), once)
        self.assertFalse(list(self.root.glob('.checkpoint-manifest-*')))

    def test_unstaged_change_is_not_blessed(self):
        before = self.manifest.read_bytes()
        (self.root / 'source.txt').write_text('unstaged')
        with self.assertRaisesRegex(ValueError, 'differ from the index'):
            module.refresh(self.root, True)
        self.assertEqual(self.manifest.read_bytes(), before)

    def test_staged_addition_deletion_and_odd_utf8_filename(self):
        self.git('rm', '--cached', 'source.txt')
        name = 'café\tline\n.txt'
        (self.root / name).write_text('new')
        (self.root / 'untracked.txt').write_text('not a checkpoint input')
        self.git('add', name)
        module.refresh(self.root, True)
        self.assertEqual(set(json.loads(self.manifest.read_text())['files']), {name})

    def test_symlink_index_entry_rejected(self):
        (self.root / 'link').symlink_to(self.root / 'source.txt')
        self.git('add', 'link')
        with self.assertRaisesRegex(ValueError, 'non-regular'):
            module.refresh(self.root, True)

    def test_gitlink_and_unmerged_index_entries_rejected(self):
        oid = self.git('rev-parse', ':source.txt').decode().strip()
        self.git('update-index', '--add', '--cacheinfo', f'160000,{oid},submodule')
        with self.assertRaisesRegex(ValueError, 'non-regular'):
            module.refresh(self.root, True)
        self.git('update-index', '--force-remove', 'submodule')
        subprocess.run(['git', 'update-index', '--index-info'], cwd=self.root,
                       input=f'100644 {oid} 1\tconflict.txt\n'.encode(), check=True)
        with self.assertRaisesRegex(ValueError, 'Unmerged'):
            module.refresh(self.root, True)

    def test_failed_atomic_write_preserves_original_and_cleans_temporary(self):
        original = self.manifest.read_bytes()
        for method in ('fsync', 'replace'):
            with self.subTest(method=method), patch.object(module.os, method, side_effect=OSError('Injected failure')):
                with self.assertRaises(OSError):
                    module.refresh(self.root, True)
            self.assertEqual(self.manifest.read_bytes(), original)
            self.assertFalse(list(self.root.glob('.checkpoint-manifest-*')))

    def test_index_change_before_replace_keeps_original(self):
        original, actual_git, reads = self.manifest.read_bytes(), module.git, 0
        def changing_git(root, *args):
            nonlocal reads
            result = actual_git(root, *args)
            if args[0] == 'ls-files':
                reads += 1
                if reads == 3:
                    return result + b'changed'
            return result
        with patch.object(module, 'git', side_effect=changing_git):
            with self.assertRaisesRegex(ValueError, 'index changed'):
                module.refresh(self.root, True)
        self.assertEqual(self.manifest.read_bytes(), original)
        self.assertFalse(list(self.root.glob('.checkpoint-manifest-*')))

    def test_manifest_permissions_preserved(self):
        self.manifest.chmod(0o640)
        module.refresh(self.root, True)
        self.assertEqual(self.manifest.stat().st_mode & 0o777, 0o640)

    def test_sha256_git_object_format_supported(self):
        root = self.root / 'sha256-repo'
        subprocess.run(['git', 'init', '--quiet', '--object-format=sha256', str(root)], check=True)
        (root / 'MANIFEST.json').write_bytes(self.manifest.read_bytes())
        (root / 'source.txt').write_bytes(b'non-default object algorithm')
        module.git(root, 'add', 'MANIFEST.json', 'source.txt')
        self.assertEqual(module.refresh(root, True), 1)
        self.assertEqual(module.refresh(root), 1)

    def test_symlink_worktree_replacement_rejected(self):
        source = self.root / 'source.txt'
        source.rename(self.root / 'outside.txt')
        source.symlink_to(self.root / 'outside.txt')
        with self.assertRaisesRegex(ValueError, 'Symlink'):
            module.refresh(self.root, True)

    def test_missing_worktree_input_rejected(self):
        (self.root / 'source.txt').unlink()
        with self.assertRaises(OSError):
            module.refresh(self.root, True)

    def test_duplicate_manifest_keys_and_extra_exclusions_rejected(self):
        for raw in ('{"files":{},"files":{},"excludedFiles":["MANIFEST.json"]}',
                    '{"files":{},"excludedFiles":["MANIFEST.json","source.txt"]}'):
            self.manifest.write_text(raw)
            with self.assertRaises(ValueError):
                module.refresh(self.root, True)

    def test_manifest_symlink_rejected(self):
        self.manifest.rename(self.root / 'old-manifest')
        self.manifest.symlink_to(self.root / 'old-manifest')
        with self.assertRaisesRegex(ValueError, 'Symlink'):
            module.refresh(self.root, True)

    def test_git_index_lie_does_not_bypass_content_check(self):
        self.git('update-index', '--assume-unchanged', 'source.txt')
        (self.root / 'source.txt').write_text('changed despite assumed-clean stat')
        with self.assertRaisesRegex(ValueError, 'differ from the index'):
            module.refresh(self.root, True)


if __name__ == '__main__':
    unittest.main()
