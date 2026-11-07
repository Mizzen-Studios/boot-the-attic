"""Source/runtime integrity and ROM exclusion, not general compatibility acceptance."""
import hashlib,json,lzma,tarfile,unittest
from pathlib import Path
UI=Path(__file__).resolve().parents[1]
V=UI/'src/vendor/vice'
class VicePackageTest(unittest.TestCase):
 def test_pinned_source_has_no_embedded_or_data_payload(self):
  meta=json.loads((V/'source/PROVENANCE.json').read_text())
  self.assertEqual(meta['commit'],'5ebe7d333ab15be57a9dde5f46c29a5bbd5f44f8')
  expected,name=(V/'source/SHA256SUMS').read_text().strip().split(None,1)
  path=V/'source'/name;self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),expected)
  records={name:sha for sha,name in (line.split(None,1)for line in (V/'source/FILES.sha256').read_text().splitlines())}
  with tarfile.open(path) as archive:
   self.assertEqual(len(archive.getmembers()),len(records))
   for member in archive:
    name=member.name.removeprefix('vice-source/')
    self.assertFalse(name.startswith(('include/embedded/','vice/data/')))
    self.assertTrue(member.isfile());self.assertNotIn('..',Path(name).parts)
    self.assertEqual(hashlib.sha256(archive.extractfile(member).read()).hexdigest(),records[name])
   self.assertNotIn('vice-source/vice/src/c64/musdrv.h',archive.getnames())
   psid=archive.extractfile('vice-source/vice/src/c64/psid.c').read().decode()
   self.assertNotIn('#include "musdrv.h"',psid)
   self.assertNotIn('mus_install',psid)
   self.assertIn('MUS/SIDplayer is unavailable',psid)
   self.assertRegex(psid,r'(?s)static int mus_load_file\(const char\* filename, int ispsid\)\s*\{[^}]*return -1;')
   font=archive.extractfile('vice-source/libretro/libretro-font.i').read().decode()
   self.assertIn('font_array[128*8] = {0}',font)
   self.assertNotRegex(font,r'0x[0-9a-fA-F]{2}')
   easyflash=archive.extractfile('vice-source/vice/src/c64/cart/easyflash.c').read().decode()
   self.assertNotIn('eapiam29f040',easyflash)
   self.assertNotIn('memcpy(romh_banks + 0x1800',easyflash)
   self.assertIn('Preserve the user-supplied EAPI',easyflash)
   config=archive.extractfile('vice-source/include/config.h').read().decode()
   self.assertNotRegex(config,r'(?m)^\s*#\s*define\s+USE_EMBEDDED\b')
 def test_source_compression_is_small_and_preserves_tar_identity(self):
  meta=json.loads((V/'source/PROVENANCE.json').read_text())
  name=meta['distributedArchive'];self.assertTrue(name.endswith('.tar.xz'))
  path=V/'source'/name
  self.assertLess(path.stat().st_size,12*1024*1024)
  self.assertEqual(hashlib.sha256(lzma.decompress(path.read_bytes())).hexdigest(),meta['uncompressedArchiveSha256'])
  self.assertFalse(list((V/'source').glob('*rom-free.tar.gz')))
 def test_removed_driver_and_font_windows_absent_from_wasm(self):
  fixture=json.loads((UI/'tests/c64-vice-excluded-array-fingerprints.json').read_text())
  blocked={h for a in fixture['arrays'] for h in a['windowSha256']}
  self.assertGreater(len(blocked),100)
  data=(V/'vice.wasm').read_bytes();size=fixture['windowBytes']
  hits=set()
  for i in range(len(data)-size+1):
   fingerprint=hashlib.sha256(data[i:i+size]).hexdigest()
   if fingerprint in blocked:hits.add(fingerprint)
  self.assertEqual(hits,set())
 def test_shipped_artifacts_match_reproducible_inputs(self):
  p=json.loads((V/'BUILD-PROVENANCE.json').read_text())
  self.assertFalse(p['firmwareBundled']);self.assertIn('4.0.10',p['compiler'])
  for name,sha in p['inputs'].items():self.assertEqual(hashlib.sha256((UI/name).read_bytes()).hexdigest(),sha,name)
  for name,sha in p['outputs'].items():self.assertEqual(hashlib.sha256((V/name).read_bytes()).hexdigest(),sha,name)
 def test_runtime_source_retains_cxx_notices_and_bytes(self):
  p=V/'source/emscripten-4.0.10-runtime-source.tar.gz'
  meta=json.loads(p.with_suffix('.json').read_text())
  self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(),meta['archiveSha256'])
  with tarfile.open(p) as archive:
   names=archive.getnames()
   for needed in ['system/lib/libcxx/','system/lib/libcxxabi/','system/lib/compiler-rt/']:
    self.assertTrue(any(needed in n for n in names),needed)
  for name in ['libcxx-LICENSE.txt','libcxxabi-LICENSE.txt','compiler-rt-LICENSE.txt','MUSL-COPYRIGHT.txt']:
   self.assertGreater((V/'licenses'/name).stat().st_size,100)
if __name__=='__main__':unittest.main(verbosity=2)
