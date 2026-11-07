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
 def test_modified_source_notices_preserve_known_dates_without_backdating(self):
  meta=json.loads((V/'source/PROVENANCE.json').read_text())
  notices=meta['changedFileNotices']
  self.assertEqual(notices['noticeAddedDate'],'2026-11-07')
  self.assertFalse(notices['legalClearance'])
  self.assertEqual(notices['originalModificationDates'],{'include/config.h':None,'Makefile.common':None})
  with tarfile.open(V/'source'/meta['distributedArchive']) as archive:
   for name in ['include/config.h','Makefile.common']:
    text=archive.extractfile('vice-source/'+name).read().decode()
    self.assertIn('Second Life modification notice added 2026-11-07',text[:400])
    self.assertIn('original edit date is not',text[:400])
    self.assertIn('No historical date is inferred',text[:400])
   for name in ['libretro/libretro-font.i','vice/src/c64/psid.c','vice/src/c64/cart/easyflash.c']:
    text=archive.extractfile('vice-source/'+name).read().decode()
    self.assertIn('Second Life modification, 2026-11-07',text)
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
 def test_current_notice_repair_audit_and_rebuild_records_are_bound(self):
  source=json.loads((V/'source/PROVENANCE.json').read_text())
  source_sha=hashlib.sha256((V/'source'/source['distributedArchive']).read_bytes()).hexdigest()
  outputs={name:hashlib.sha256((V/name).read_bytes()).hexdigest() for name in ['vice.mjs','vice.wasm']}
  audit=json.loads((V/'source/EXCLUDED-ARRAY-AUDIT.json').read_text())
  self.assertEqual(audit['sourceArchiveSha256'],source_sha)
  self.assertEqual(audit['wasmSha256'],outputs['vice.wasm'])
  self.assertTrue(audit['pass']);self.assertTrue(all(not r['matches'] for r in audit['arrays']))
  repair=json.loads((V/'source/SOURCE-NOTICE-REPAIR.json').read_text())
  self.assertEqual(repair['candidateArchiveSha256'],source_sha)
  self.assertEqual(repair['outputs'],outputs)
  self.assertEqual(repair['cleanBuildCount'],2)
  self.assertEqual(repair['unchangedEntryCount'],4114)
  self.assertEqual({r['path'] for r in repair['changes']},{'include/config.h','Makefile.common'})
  self.assertTrue(all(r['onlyPrependedNotice'] for r in repair['changes']))
  self.assertTrue(repair['wasmRebuilt']);self.assertFalse(repair['legalClearance'])
  repro=json.loads((V/'source/REPRODUCIBILITY.json').read_text())
  self.assertEqual(repro['sourceArchiveSha256'],source_sha)
  self.assertEqual(repro['outputs'],outputs);self.assertFalse(repro['legalClearance'])
  sdk=json.loads((V/'source/SDK-PROVENANCE.json').read_text())
  self.assertEqual(sdk['version'],'4.0.10')
  self.assertEqual(sdk['emscriptenRevision'],'b7dc6e5747465580df5984e723b9d1f10d8e804b')
  self.assertTrue(sdk['runtimeSourceMatchesBundled']);self.assertEqual(sdk['runtimeSourceFileCount'],4416)
  self.assertEqual(sdk['runtimeSourceArchiveSha256'],hashlib.sha256((V/'source/emscripten-4.0.10-runtime-source.tar.gz').read_bytes()).hexdigest())
  self.assertEqual(sdk['runtimeSourceManifestSha256'],hashlib.sha256((V/'source/emscripten-4.0.10-runtime-source.tar.json').read_bytes()).hexdigest())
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
