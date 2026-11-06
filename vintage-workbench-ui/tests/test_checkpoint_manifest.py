"""Verify a fresh checkpoint before tests regenerate tracked evidence artifacts."""
import hashlib
import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]

class CheckpointManifestTest(unittest.TestCase):
    def test_all_tracked_files_and_hashes(self):
        manifest = json.loads((ROOT / 'MANIFEST.json').read_text())
        tracked = set(subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')) - {'', 'MANIFEST.json'}
        self.assertEqual(set(manifest['files']), tracked, 'Manifest must cover every tracked file except itself')
        self.assertEqual(manifest['excludedFiles'], ['MANIFEST.json'])
        for name, expected in manifest['files'].items():
            path = ROOT / name
            self.assertTrue(path.is_file(), f'Missing tracked file: {name}')
            self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(), expected, f'Hash mismatch: {name}')
        print(f'Checkpoint manifest: all {len(tracked)} tracked files match; no deleted or omitted paths.')

if __name__ == '__main__':
    unittest.main()
