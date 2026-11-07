"""Verify pinned replacement evidence and retained source/notices, not legal clearance."""
import hashlib
import json
from pathlib import Path
import re
import tarfile
import unittest

UI = Path(__file__).resolve().parents[1]
VENDOR = UI/'src/vendor/cc65'

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

class Cc65ProvenanceTest(unittest.TestCase):
    def test_manifest_covers_every_current_file(self):
        manifest = json.loads((VENDOR/'manifest.json').read_text())
        actual = {p.relative_to(VENDOR).as_posix() for p in VENDOR.rglob('*')
                  if p.is_file() and p.name != 'manifest.json' and '__pycache__' not in p.parts}
        self.assertEqual(actual, set(manifest['files']))
        for name, record in manifest['files'].items():
            raw = (VENDOR/name).read_bytes()
            self.assertEqual(record, {'bytes': len(raw), 'sha256': digest(raw)}, name)

    def test_runtime_build_matches_served_bytes_and_integrity_pins(self):
        build = json.loads((VENDOR/'build-evidence/build.json').read_text())
        source = (UI/'src/compilers/cc65-wasi.mjs').read_text()
        self.assertEqual(build['sdk']['wasiLibcCommit'], '2fc32bc81b9f07f8d9525edea59bfbaf760c06d6')
        self.assertEqual(build['host']['buildEnvironment'], {'PATH': '/usr/bin:/bin', 'LC_ALL': 'C', 'TZ': 'UTC'})
        for name, record in build['tools'].items():
            raw = (VENDOR/(name+'.wasm')).read_bytes()
            self.assertEqual(record['binary'], {'bytes': len(raw), 'sha256': digest(raw)})
            self.assertIn(digest(raw), source)
            trace = (VENDOR/f'build-evidence/{name}.build.log').read_text()
            mapping = (VENDOR/f'build-evidence/{name}.map').read_text()
            pattern = r'\$BUILD/wasi-sdk-31\.0-x86_64-linux/([^\s():]+(?:\([^()]+\))?)'
            selected = {s for s in re.findall(pattern, trace+'\n'+mapping)
                        if s.endswith(('.a', '.o', ')'))}
            self.assertEqual(selected, set(record['runtimeInputs']))
            self.assertTrue(any('libclang_rt.builtins' in s for s in selected))
            self.assertTrue(any('libwasi-emulated-getpid' in s for s in selected))
        asset = json.loads((VENDOR/'sdk-release-asset.json').read_text())['asset']
        self.assertEqual(asset['digest'], 'sha256:'+build['sdk']['archiveSha256'])

    def test_libc_notices_are_exact_pinned_source_files(self):
        name = 'wasi-libc-2fc32bc81b9f07f8d9525edea59bfbaf760c06d6'
        with tarfile.open(VENDOR/f'runtime-sources/{name}.tar.gz') as archive:
            for path in (VENDOR/'runtime-notices').rglob('*'):
                if path.is_file():
                    member = name+'/'+path.relative_to(VENDOR/'runtime-notices').as_posix()
                    self.assertEqual(path.read_bytes(), archive.extractfile(member).read(), member)
        submodule = json.loads((VENDOR/'wasi-headers-submodule.json').read_text())
        with tarfile.open(VENDOR/f'runtime-sources/WASI-{submodule["sha"]}.tar.gz') as archive:
            self.assertTrue(any(member.isfile() for member in archive))

    def test_compiler_rt_source_retention(self):
        report = json.loads((VENDOR/'runtime-sources/compiler-rt-source-packaging.json').read_text())
        path = VENDOR/'runtime-sources'/report['outputArchive']
        self.assertEqual(digest(path.read_bytes()), report['outputArchiveSha256'])
        prefix = 'llvm-project-'+report['upstreamCommit']+'/compiler-rt/'
        with tarfile.open(path) as archive:
            self.assertEqual(set(archive.getnames()), set(report['retained']))
            for member in archive:
                item = report['retained'][member.name]
                self.assertEqual((member.size, member.mode, member.linkname, member.type.decode()),
                                 (item['bytes'], item['mode'], item['linkname'], item['type']))
                if member.isfile():
                    self.assertEqual(digest(archive.extractfile(member).read()), item['sha256'])
            for name in ['ashlti3.c','muloti4.c','multi3.c','udivmodti4.c','udivti3.c']:
                self.assertIn(prefix+'lib/builtins/'+name, archive.getnames())
            self.assertEqual(archive.extractfile(prefix+'LICENSE.TXT').read(),
                             (VENDOR/'LLVM-COMPILER-RT-LICENSE.txt').read_bytes())

    def test_original_binaries_remain_private_and_unchanged(self):
        saved = UI/'artifacts/toolchain-provenance/cc65-original'
        original = json.loads((saved/'manifest.json').read_text())
        for name in ['ca65.wasm','ld65.wasm']:
            raw = (saved/name).read_bytes()
            self.assertEqual(digest(raw), original['files'][name]['sha256'])
            self.assertNotEqual(raw, (VENDOR/name).read_bytes())
        self.assertIn('exclude', (saved/'README.md').read_text())

if __name__ == '__main__':
    unittest.main(verbosity=2)
