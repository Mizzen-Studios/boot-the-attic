#!/usr/bin/env python3
"""Read-only comparison of integrated VICE source and retained double builds."""
from pathlib import Path
import argparse, hashlib, json, tarfile
p=argparse.ArgumentParser(); p.add_argument('integration',type=Path); p.add_argument('retained',type=Path); a=p.parse_args()
v=a.integration/'vintage-workbench-ui/src/vendor/vice'; r=a.retained
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
report={'scope':'Retained byte/source correspondence; no new compilation or legal/browser acceptance','outputs':{},'staticArchives':{},'runtimeSource':{}}
for name in ['vice.mjs','vice.wasm','BUILD-PROVENANCE.json']:
 vals={k:sha(d/name) for k,d in [('integrated',v),('output-1',r/'output-1'),('output-2',r/'output-2')]}
 assert len(set(vals.values()))==1,(name,vals)
 report['outputs'][name]=vals
repro=json.loads((v/'source/REPRODUCIBILITY.json').read_text())
for i in [1,2]:
 actual=sha(r/f'build-{i}/libvice.a'); assert actual==repro['coreStaticArchiveSha256']
 report['staticArchives'][f'build-{i}']=actual
meta=json.loads((v/'source/PROVENANCE.json').read_text()); archive=v/'source'/meta['distributedArchive'];changed=[]
with tarfile.open(archive) as t,tarfile.open(r/'previous-source.tar.xz') as old:
 members={x.name:x for x in t.getmembers()}; om={x.name:x for x in old.getmembers()}; assert members.keys()==om.keys()
 for name,m in members.items():
  assert (m.mode,m.mtime,m.uid,m.gid)==(om[name].mode,om[name].mtime,om[name].uid,om[name].gid),name
  b=t.extractfile(m).read();ob=old.extractfile(om[name]).read()
  if b!=ob:
   assert b.endswith(ob),name
   changed.append({'path':name,'onlyPrependedBytes':True,'beforeSha256':hashlib.sha256(ob).hexdigest(),'afterSha256':hashlib.sha256(b).hexdigest()})
  for i in [1,2]: assert (r/f'build-{i}'/name).read_bytes()==b,(i,name)
assert sha(archive)==repro['sourceArchiveSha256']
report['source']={'archiveSha256':sha(archive),'fileCount':len(members),'unchangedCount':len(members)-len(changed),'metadataPreserved':['mode','mtime','uid','gid'],'bothExtractedBuildTreesMatchEveryFile':True,'changes':changed}
for name,retained in [('emscripten-4.0.10-runtime-source.tar.gz','sdk-runtime-source.tar.gz'),('emscripten-4.0.10-runtime-source.tar.json','sdk-runtime-source.tar.json')]:
 assert (v/'source'/name).read_bytes()==(r/retained).read_bytes()
 report['runtimeSource'][name]={'sha256':sha(v/'source'/name),'matchesRetainedSdkPackage':True}
report['pass']=True
print(json.dumps(report,indent=2))
