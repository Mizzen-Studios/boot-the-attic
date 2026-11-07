import os,sys,json,time,subprocess,hashlib,shutil
from pathlib import Path
root=Path(sys.argv[1]).resolve(); out=Path(sys.argv[2]).resolve();out.mkdir(parents=True,exist_ok=True)
flags=['--wasm-num-compilation-tasks=0','--no-wasm-tier-up']
env=os.environ.copy();env.update(WORKSPACE_TEST_NASM='1',GAMEBOY_TEST_ROM=str(root/'vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb'),LEARNING_WRITE_EVIDENCE='1',LEARNING_EXPANSION_WRITE_EVIDENCE='1',JOYSTICK_WRITE_EVIDENCE='1')
summary={'testedCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'host':{'node':subprocess.check_output(['node','--version'],text=True).strip(),'v8':subprocess.check_output(['node','-p','process.versions.v8'],text=True).strip(),'flags':flags,'testConcurrency':1},'checks':[]}
def run(name,command,extra=None,timeout=1800):
    start=time.monotonic(); runenv=env|{'PYTHONDONTWRITEBYTECODE':'1'}|(extra or {})
    print('START',name,flush=True)
    with (out/(name+'.log')).open('w') as f:
        try: r=subprocess.run(command,cwd=root,env=runenv,stdout=f,stderr=subprocess.STDOUT,timeout=timeout);code=r.returncode
        except subprocess.TimeoutExpired:code='timeout'
    record={'name':name,'command':command,'environmentOverrides':extra or {},'exitCode':code,'seconds':round(time.monotonic()-start,2)}
    summary['checks'].append(record);(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print('END',name,code,record['seconds'],flush=True)
    return code
run('manifest-before',['python3','vintage-workbench-ui/tests/test_checkpoint_manifest.py'])
files=sorted(str(p.relative_to(root)) for p in (root/'vintage-workbench-ui/tests').glob('test_*') if p.suffix in ['.mjs','.cjs'] and p.name not in {'test_spectrum_browser.cjs','test_private_kiro_browser.cjs'})
(out/'node-entrypoints.txt').write_text('\n'.join(files)+'\n');summary['nodeEntrypoints']=len(files)
summary['nodeEnvironment']={k:env[k] for k in ['WORKSPACE_TEST_NASM','GAMEBOY_TEST_ROM','LEARNING_WRITE_EVIDENCE','LEARNING_EXPANSION_WRITE_EVIDENCE','JOYSTICK_WRITE_EVIDENCE']}
summary['excludedAcceptanceScripts']=['test_spectrum_browser.cjs','test_private_kiro_browser.cjs']
run('node-aggregate',['node',*flags,'--test','--test-reporter=tap','--test-concurrency=1',*files])
checks=[('bridge',['python3','-m','unittest','discover','-s','kiroween-acp-bridge/tests','-v'],{'PYTHONPATH':str(root/'kiroween-acp-bridge')}),('routes',['python3','vintage-workbench-ui/tests/test_room_routes.py'],{'PYTHONPATH':str(root/'vintage-workbench-ui')}),('licences',['python3','vintage-workbench-ui/tests/test_licence_package.py'],{'PYTHONPATH':str(root/'vintage-workbench-ui')}),('atari-package',['python3','vintage-workbench-ui/tests/test_atari800_package.py'],{}),('vice-package',['python3','vintage-workbench-ui/tests/test_c64_vice_package.py'],{}),('firmware',['python3','vintage-workbench-ui/native/c64/verify-firmware.py'],{}),('licence-index',['python3','vintage-workbench-ui/scripts/build-licence-index.py','--check'],{}),('dos-static',['python3','vintage-workbench-ui/tests/test_browser_dos_static.py'],{'PYTHONPATH':str(root/'vintage-workbench-ui')}),('v86-patch',['python3','vintage-workbench-ui/tests/test_v86_csp_patch.py'],{})]
for name,cmd,extra in checks:run(name,cmd,extra)
for i in range(1,4):run('room-repeat-'+str(i),['node',*flags,'--test','vintage-workbench-ui/tests/test_room_ui.cjs','vintage-workbench-ui/tests/test_c64_vice_room.mjs'])
changed=subprocess.check_output(['git','diff','--name-only','a5d3b9d','HEAD'],cwd=root,text=True).splitlines()
syntax=[p for p in changed if p.endswith(('.mjs','.js','.cjs'))]
for i,p in enumerate(syntax):run('syntax-'+str(i),['node','--check',p],timeout=60)
# Preserve outputs changed by tests, then restore only generated historical artifacts from tested commit.
changes=subprocess.check_output(['git','diff','--name-only'],cwd=root,text=True).splitlines()
records=[]
for p in changes:
    if '/artifacts/' not in p:raise RuntimeError('Unexpected non-artifact mutation: '+p)
    src=root/p;target=out/'regenerated'/p;target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,target)
    records.append({'path':p,'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'bytes':src.stat().st_size})
(out/'regenerated-artifacts.json').write_text(json.dumps(records,indent=2)+'\n')
if changes:subprocess.run(['git','restore','--',*changes],cwd=root,check=True)
run('manifest-after',['python3','vintage-workbench-ui/tests/test_checkpoint_manifest.py'])
summary['workingTreeAfter']=subprocess.check_output(['git','status','--short'],cwd=root,text=True)
summary['allCommandsPassed']=all(x['exitCode']==0 for x in summary['checks'])
(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print('COMPLETE',summary['allCommandsPassed'],flush=True)
