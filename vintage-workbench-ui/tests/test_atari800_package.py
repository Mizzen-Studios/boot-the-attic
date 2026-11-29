"""Pinned source/runtime integrity, not public-release or browser clearance."""
import hashlib
import json
from pathlib import Path
import tarfile
import unittest

UI = Path(__file__).resolve().parents[1]
VENDOR = UI / 'src/vendor/atari800'
NATIVE = UI / 'native/atari800-mature'

ORIGINAL_SOURCE_SHA256 = 'b05b7b0932a19754eef42839aa0f04aa8a5ec1e55f51054ef3f802d83c7362f7'
BUNDLED_SOURCE_SHA256 = '318ae6ace4c4747ed8a2c82dd821b51bf4aa67647acfb0b5cb8f9b01d7cc3210'
PREFIX = 'atari800-7.2.1/'
OMITTED = ['util/colors.xex', 'util/colormix.xex']

class Atari800PackageTest(unittest.TestCase):
    def test_exact_bundled_source_subset_and_replacement_inputs(self):
        archive = VENDOR / 'atari800-7.2.1-src.tgz'
        self.assertEqual(hashlib.sha256(archive.read_bytes()).hexdigest(), BUNDLED_SOURCE_SHA256)
        self.assertNotEqual(BUNDLED_SOURCE_SHA256, ORIGINAL_SOURCE_SHA256)
        with tarfile.open(archive) as src:
            names = set(src.getnames())
            for name in ['COPYING', 'DOC/CREDITS', 'src/atari.c', 'src/antic.c',
                         'src/gtia.c', 'src/pokey.c', 'src/libatari800/api.c',
                         'emuos/LICENSE', 'emuos/Makefile', 'emuos/src/atarifont.bin',
                         'emuos/src/atariifont.bin', 'src/roms/altirraos_800.c',
                         'src/roms/altirra_basic.c', 'test/acid800.atr', 'test/README.html']:
                self.assertIn('atari800-7.2.1/' + name, names)
            self.assertEqual(src.extractfile('atari800-7.2.1/emuos/LICENSE').read(),
                             (VENDOR / 'licenses/ALTIRRA-LICENSE.txt').read_bytes())

    def test_shipped_runtime_matches_pinned_build_and_integration_inputs(self):
        provenance = json.loads((VENDOR / 'build-provenance.json').read_text())
        self.assertEqual(provenance['upstream']['commit'], '63a381884175e3cbfc745ff00dfb3d70d928eb50')
        self.assertEqual(provenance['upstream']['upstream_source_changes'], [])
        self.assertEqual(provenance['upstream']['source_archive']['sha256'], BUNDLED_SOURCE_SHA256)
        self.assertEqual(provenance['upstream']['source_archive']['bytes'],
                         (VENDOR / 'atari800-7.2.1-src.tgz').stat().st_size)
        self.assertEqual(provenance['toolchain']['emscripten'], '4.0.10')
        self.assertFalse(provenance['machine']['snapshot_support'])
        checkpoint = provenance['machine']['xex_play_checkpoint']
        self.assertTrue(checkpoint['supported'])
        self.assertFalse(checkpoint['persistent'])
        self.assertFalse(checkpoint['portable_snapshot'])
        self.assertIn('exact future PCM', checkpoint['unsupported'])
        self.assertIn('ATR/mounted media', checkpoint['unsupported'])
        self.assertIn('xex_play_checkpoint', (NATIVE / 'provenance.py').read_text())
        for name, record in provenance['files'].items():
            data = (VENDOR / name).read_bytes()
            self.assertEqual(len(data), record['bytes'])
            self.assertEqual(hashlib.sha256(data).hexdigest(), record['sha256'])
        for name, record in {**provenance['adapter'], **provenance.get('disk_verification_sources', {})}.items():
            # Current vendor provenance describes the current adapter and build.sh
            # exactly. The older original-archive record lives in
            # reports/disks/build-provenance.json and is not checked here.
            data = (NATIVE / name).read_bytes()
            self.assertEqual(len(data), record['bytes'])
            self.assertEqual(hashlib.sha256(data).hexdigest(), record['sha256'])

    def test_bundled_archive_is_exact_subset_without_utility_executables(self):
        with tarfile.open(VENDOR / 'atari800-7.2.1-src.tgz') as src:
            names = src.getnames()
        self.assertEqual(len(names), 564)
        self.assertEqual(len(set(names)), 564)
        for omitted in OMITTED:
            self.assertNotIn(PREFIX + omitted, names)
        self.assertFalse([n for n in names if n.lower().rsplit('/', 1)[-1] in ('colors.xex', 'colormix.xex')])
        asx_stems = {n.lower().rsplit('/', 1)[-1][:-4] for n in names
                     if n.lower().startswith(PREFIX + 'util/') and n.lower().endswith('.asx')}
        self.assertLessEqual({'colors', 'colormix'}, asx_stems)
        for required in ['COPYING', 'emuos/LICENSE', 'src/roms/altirraos_800.c', 'test/acid800.atr']:
            self.assertIn(PREFIX + required, names)

    def test_build_scripts_accept_only_exact_selected_digests(self):
        for script in ['build.sh', 'build-debug.sh']:
            text = (NATIVE / script).read_text()
            self.assertEqual(text.count(ORIGINAL_SOURCE_SHA256), 1, script)
            self.assertEqual(text.count(BUNDLED_SOURCE_SHA256), 1, script)
            self.assertIn('Unsupported source archive digest', text, script)
            self.assertIn('A8_SOURCE_ARCHIVE is not an existing file', text, script)
            # Fallback download stays pinned to the original upstream archive.
            self.assertIn('does not match the original pin', text, script)
            self.assertIn('releases/download/ATARI800_7_2_1/atari800-7.2.1-src.tgz', text, script)
            # Extraction/build caches are keyed by the actual selected digest.
            self.assertIn('-$SOURCE_SHA256', text, script)
        self.assertIn('build-source-input.json', (NATIVE / 'provenance.py').read_text())

    def test_runtime_source_subset_preserves_every_recorded_file_and_pthread_stubs(self):
        metadata = json.loads((VENDOR / 'emscripten-runtime-source.tar.json').read_text())
        archive = VENDOR / 'emscripten-runtime-source.tar.gz'
        self.assertEqual(hashlib.sha256(archive.read_bytes()).hexdigest(), metadata['archiveSha256'])
        with tarfile.open(archive) as source:
            records = metadata['files']
            self.assertEqual(set(source.getnames()), {'emscripten-4.0.10/' + name for name in records})
            for name, record in records.items():
                data = source.extractfile('emscripten-4.0.10/' + name).read()
                self.assertEqual(len(data), record['bytes'])
                self.assertEqual(hashlib.sha256(data).hexdigest(), record['sha256'])
            for required in ['system/lib/pthread/library_pthread_stub.c',
                             'system/lib/pthread/pthread_self_stub.c',
                             'system/lib/libc/musl/COPYRIGHT', 'tools/system_libs.py']:
                self.assertIn(required, records)

    def test_original_rom_downloader_and_host_network_are_disabled(self):
        config = (VENDOR / 'config.h').read_text()
        self.assertIn('#define EMUOS_ALTIRRA 1', config)
        for macro in ['HAVE_DOWNLOAD', 'NETSIO', 'R_IO_DEVICE', 'NTSC_FILTER']:
            self.assertNotRegex(config, r'(?m)^#define ' + macro + r'\b')
        bridge = (NATIVE / 'bridge.c').read_text()
        self.assertIn('defined(HAVE_DOWNLOAD)', bridge)
        self.assertIn('#error', bridge)
        self.assertIn('--disable-download', (NATIVE / 'build.sh').read_text())

    def test_toolchain_and_nonuniform_archive_terms_have_notices(self):
        for name in ['GPL-2.txt', 'LGPL-2.txt', 'LGPL-2.1.txt', 'GPL-3.txt',
                     'Apache-2.0.txt', 'ALTIRRA-LICENSE.txt', 'UPSTREAM-CREDITS.txt',
                     'ACID800-README.html', 'EMSCRIPTEN-LICENSE.txt', 'MUSL-COPYRIGHT.txt',
                     'COMPILER-RT-LICENSE.txt', 'LLVM-LIBC-LICENSE.txt', 'DLMALLOC-SOURCE.c']:
            self.assertGreater((VENDOR / 'licenses' / name).stat().st_size, 100)
        self.assertIn('b7dc6e5747465580df5984e723b9d1f10d8e804b', (VENDOR / 'README.md').read_text())

if __name__ == '__main__':
    unittest.main(verbosity=2)
