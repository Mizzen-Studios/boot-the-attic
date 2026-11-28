"""Local Git fixtures for the reviewed-release index check."""
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from verify_release_index import verify  # noqa: E402


class ReviewedReleaseIndexTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name)
        self.source, self.target = root / 'source', root / 'target'
        self.paths = root / 'reviewed'
        for folder in (self.source, self.target):
            folder.mkdir()
            self.git(folder, 'init', '-q')
            (folder / '.gitignore').write_text('vendor/\n')
            (folder / 'vendor').mkdir()
            (folder / 'vendor' / 'source archive.txt').write_text('corresponding-source fixture\n')
            (folder / 'test.sh').write_text('#!/bin/sh\n')
            (folder / 'test.sh').chmod(0o755)
        self.git(self.source, 'add', '-f', '.')
        # core.filemode=false (Windows) ignores chmod, so set the indexed mode explicitly.
        self.git(self.source, 'update-index', '--chmod=+x', 'test.sh')
        self.git(self.source, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
                 '-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture')
        self.commit = self.git(self.source, 'rev-parse', 'HEAD').decode().strip()
        self.paths.write_bytes(b'.gitignore\0test.sh\0vendor/source archive.txt\0')
        self.git(self.target, 'add', '.')
        self.git(self.target, 'update-index', '--chmod=+x', 'test.sh')

    def git(self, folder, *args):
        return subprocess.check_output(['git', '-c', 'core.hooksPath=/dev/null', *args],
                                       cwd=folder, stderr=subprocess.PIPE, timeout=15)

    def check(self):
        return verify(self.source, self.commit, self.paths, self.target)

    def test_drops_ignored_vendor_on_plain_add_and_accepts_exact_stage(self):
        with self.assertRaisesRegex(ValueError, 'Missing staged: 1'):
            self.check()
        self.git(self.target, 'add', '-f', '--', 'vendor/source archive.txt')
        self.assertEqual(self.check(), 3)

    def test_verifies_a_reviewed_subset_not_every_source_path(self):
        self.paths.write_bytes(b'.gitignore\0test.sh\0')
        self.assertEqual(self.check(), 2)
        self.commit = 'HEAD'
        with self.assertRaisesRegex(ValueError, 'full reviewed commit'):
            self.check()

    def test_rejects_changed_blob_and_unreviewed_extra_file(self):
        (self.target / 'vendor' / 'source archive.txt').write_text('other bytes')
        (self.target / 'extra').write_text('outside reviewed list')
        self.git(self.target, 'add', '-f', 'vendor', 'extra')
        with self.assertRaisesRegex(ValueError, 'Unexpected staged: 1.*Wrong staged mode or blob: 1'):
            self.check()

    def test_rejects_mode_change_and_invalid_review_list(self):
        self.git(self.target, 'add', '-f', 'vendor')
        self.git(self.target, 'update-index', '--chmod=-x', 'test.sh')
        with self.assertRaisesRegex(ValueError, 'Wrong staged mode or blob: 1'):
            self.check()
        for value in (b'', b'test.sh', b'test.sh\0test.sh\0', b'../test.sh\0'):
            self.paths.write_bytes(value)
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.check()


if __name__ == '__main__':
    unittest.main()
