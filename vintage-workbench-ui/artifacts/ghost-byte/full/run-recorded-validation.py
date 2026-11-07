import json, pathlib, subprocess, time, os, sys
root=pathlib.Path('/workspace/scratch/2f2c1efc0427/second-life-ghost-byte-validation'); out=pathlib.Path('/workspace/scratch/2f2c1efc0427/second-life-ghost-byte-validation-results')
previous=json.loads((root/'vintage-workbench-ui/artifacts/t64-fallback-integration/full/summary.json').read_text())
checks=[c for c in previous['checks'] if c['name']!='manifest-after']
for c in checks:
 if c['name']=='node-aggregate':
  c['command'] += ['vintage-workbench-ui/tests/test_ghost_byte_proof.mjs','vintage-workbench-ui/tests/test_ghost_byte_lens.mjs']
  c['environmentOverrides']['GAMEBOY_TEST_ROM']=str(root/'vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb')
for path in sorted((root/'vintage-workbench-ui/src').glob('ghost-byte-*')):
 checks.append({'name':'syntax-byte-'+path.stem,'command':['node','--check',str(path.relative_to(root))],'environmentOverrides':{}})
checks.append({'name':'syntax-symbols','command':['node','--check','vintage-workbench-ui/src/compilers/rgbds-symbols.mjs'],'environmentOverrides':{}})
summary={'testedCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'baseCommit':'413c43425d000fb21999213d40fdac5889c12d3a','scope':'Fresh no-hardlinks private checkout; real offline compiler/runtime + deterministic UI. No browser/device acceptance.','host':previous['host'],'checks':[]}
for c in checks:
 started=time.monotonic();env=os.environ.copy();env.update(c.get('environmentOverrides',{}))
 with (out/(c['name']+'.log')).open('w') as f:
  result=subprocess.run(c['command'],cwd=root,env=env,stdout=f,stderr=subprocess.STDOUT)
 record={'name':c['name'],'command':c['command'],'environmentOverrides':c.get('environmentOverrides',{}),'exitCode':result.returncode,'seconds':round(time.monotonic()-started,2)}
 summary['checks'].append(record);(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(c['name'],result.returncode,record['seconds'],flush=True)
 if result.returncode: print((out/(c['name']+'.log')).read_text()[-4000:],flush=True)
# Preserve all generated tracked evidence without modifying historical originals in delivery.
changed=subprocess.check_output(['git','diff','--name-only'],cwd=root,text=True).splitlines();untracked=subprocess.check_output(['git','ls-files','--others','--exclude-standard'],cwd=root,text=True).splitlines()
import shutil,hashlib
inventory={}
for group,paths in [('regenerated-artifacts',changed),('generated-untracked',untracked)]:
 for p in paths:
  src=root/p
  if src.is_file():
   dst=out/group/p;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst);inventory[group+'/'+p]=hashlib.sha256(src.read_bytes()).hexdigest()
(out/'generated-inventory.json').write_text(json.dumps(inventory,indent=2)+'\n')
if changed:subprocess.run(['git','restore','--',*changed],cwd=root,check=True)
with (out/'manifest-after.log').open('w') as f:final=subprocess.run(['python3','vintage-workbench-ui/tests/test_checkpoint_manifest.py'],cwd=root,stdout=f,stderr=subprocess.STDOUT)
summary['checks'].append({'name':'manifest-after','command':['python3','vintage-workbench-ui/tests/test_checkpoint_manifest.py'],'exitCode':final.returncode,'note':'After preserving regenerated outputs and restoring tracked historical evidence.'})
summary['allPassed']=all(c['exitCode']==0 for c in summary['checks']);(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n'); print('ALL PASSED',summary['allPassed'],flush=True)
