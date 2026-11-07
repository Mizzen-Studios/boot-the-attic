#!/usr/bin/env python3
"""Offline integrity, source availability and licensing checks, not guest execution."""
import hashlib
import json
from pathlib import Path
import unittest
import zipfile
import tarfile

VENDOR = Path(__file__).resolve().parents[2] / 'src/vendor/dos-cdrom'

class CdromPackageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((VENDOR / 'manifest.json').read_text())

    def test_every_vendor_file_is_pinned(self):
        actual = {f.relative_to(VENDOR).as_posix() for f in VENDOR.rglob('*') if f.is_file() and f.name != 'manifest.json'}
        self.assertEqual(actual, set(self.manifest['files']))
        for name, expected in self.manifest['files'].items():
            data = (VENDOR / name).read_bytes()
            self.assertEqual(len(data), expected['bytes'], name)
            self.assertEqual(hashlib.sha256(data).hexdigest(), expected['sha256'], name)

    def test_original_source_and_notices_available(self):
        gcd = (VENDOR / 'sources/gcdrom/XCDROM.ASM').read_text()
        self.assertIn('either version 2 of GPL', gcd)
        self.assertIn('redistribute it', (VENDOR / 'licenses/SHSUCDX-LICENSE.txt').read_text())
        self.assertEqual((VENDOR / 'licenses/SHSUCDX-LICENSE.txt').read_bytes(), (VENDOR / 'sources/shsucdx/LICENSE.txt').read_bytes())
        self.assertEqual((VENDOR / 'licenses/GCDROM-GPL-2.0.txt').read_bytes(), (VENDOR / 'sources/gcdrom/GNU_GPL.TXT').read_bytes())

    def test_only_marked_legacy_fallback_source_change(self):
        original = (VENDOR / 'sources/gcdrom/XCDROM.ASM').read_text()
        modified = (VENDOR / 'sources/gcdrom-v86/XCDROM.ASM').read_text()
        self.assertTrue(modified.startswith('; ALTERED SOURCE: Second Life Retro Workbench, 2026-11-07.'))
        body = '\n'.join(modified.split('\n')[5:])
        expected = original.replace('CDATA\tequ\t00080h\t\t;Data port.', 'CDATA\tequ\t001F0h\t\t;Data port: restored legacy IDE fallback for v86.')
        self.assertEqual(body, expected)
        self.assertEqual((VENDOR / 'sources/gcdrom-v86/GNU_GPL.TXT').read_bytes(), (VENDOR / 'sources/gcdrom/GNU_GPL.TXT').read_bytes())
        self.assertTrue((VENDOR / 'sources/gcdrom-v86/legacy-ide.patch').is_file())
        self.assertNotEqual((VENDOR / 'GCDROM.SYS').read_bytes(), (VENDOR / 'GCDSTOCK.SYS').read_bytes())
        self.assertEqual((VENDOR / 'GCDROM.SYS').read_bytes()[:4], b'\xff\xff\xff\xff')

    def test_original_archives_are_retained(self):
        with zipfile.ZipFile(VENDOR / 'upstream/gcdrom-2.4b-freedos.zip') as archive:
            self.assertIn('SOURCE/GCDROM/SOURCES.ZIP', archive.namelist())
        with tarfile.open(VENDOR / 'upstream/shsucd-5ea0787549f60270df5f70a0d6b8d4d9f5cb49da.tar.gz') as archive:
            self.assertTrue(any(name.endswith('/LICENSE.txt') for name in archive.getnames()))
            self.assertTrue(any(name.endswith('/shsucdx.nsm') for name in archive.getnames()))

    def test_stock_binary_is_device_driver(self):
        data = (VENDOR / 'GCDSTOCK.SYS').read_bytes()
        self.assertEqual(data[:4], b'\xff\xff\xff\xff')
        self.assertIn(b'GCDROM', data)
        self.assertIn(b'3.09', (VENDOR / 'SHSUCDX.COM').read_bytes())

if __name__ == '__main__':
    unittest.main()
