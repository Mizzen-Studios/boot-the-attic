import subprocess,json,time,pathlib,hashlib,shutil
root=pathlib.Path('/workspace/shared/clean-mature-atari-verify'); out=pathlib.Path('/workspace/shared/clean-mature-atari-verification')
commands=[('manifest-before','python3 vintage-workbench-ui/tests/test_checkpoint_manifest.py'),('node','WORKSPACE_TEST_NASM=1 GAMEBOY_TEST_ROM="$PWD/vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb" node --test --test-reporter=tap --test-concurrency=2 $(cat vintage-workbench-ui/artifacts/clean-mature-integration/node-files.txt)'),('bridge','PYTHONPATH=kiroween-acp-bridge python3 -m unittest discover -s kiroween-acp-bridge/tests -v'),('routes','PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_room_routes.py'),('licence','PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_licence_package.py'),('atari-package','python3 vintage-workbench-ui/tests/test_atari800_package.py'),('licence-index','python3 vintage-workbench-ui/scripts/build-licence-index.py --check'),('dos-static','PYTHONPATH=vintage-workbench-ui python3 vintage-workbench-ui/tests/test_browser_dos_static.py'),('v86-patch','python3 vintage-workbench-ui/tests/test_v86_csp_patch.py')]
results=[]
for name,cmd in commands:
 start=time.time()
 with (out/(name+'.log')).open('w') as f:
  p=subprocess.run(cmd,shell=True,executable='/bin/bash',cwd=root,stdout=f,stderr=subprocess.STDOUT)
 results.append(dict(stage=name,command=cmd,exit_code=p.returncode,seconds=round(time.time()-start,2)))
 (out/'results.json').write_text(json.dumps(results,indent=2)+'\n')
 print(name,p.returncode,flush=True)
 if name=='manifest-before' and p.returncode: raise SystemExit(p.returncode)
# Preserve all test generated diffs before restoring.
status=subprocess.check_output(['git','status','--porcelain=v1','--untracked-files=all'],cwd=root)
(out/'status-generated.txt').write_bytes(status)
tracked=subprocess.check_output(['git','diff','--name-only','-z'],cwd=root).decode().split('\0')
untracked=subprocess.check_output(['git','ls-files','--others','--exclude-standard','-z'],cwd=root).decode().split('\0')
artifacts=[]
for kind,paths in [('tracked',tracked),('untracked',untracked)]:
 for name in filter(None,paths):
  src=root/name
  if src.is_file():
   dest=out/'generated'/name;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,dest)
   artifacts.append(dict(path=name,kind=kind,sha256=hashlib.sha256(src.read_bytes()).hexdigest()))
(out/'generated-artifacts.json').write_text(json.dumps(artifacts,indent=2)+'\n')
print('Generated artifacts captured. Review paths before cleanup.',flush=True)
