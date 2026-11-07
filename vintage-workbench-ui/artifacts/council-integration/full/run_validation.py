"""Run recorded configuration against this combined checkout, not a prior tree.
Usage: python3 run_validation.py CHECKOUT OUTPUT_DIRECTORY
"""
import copy,hashlib,json,os,pathlib,platform,re,shutil,subprocess,sys,time
root=pathlib.Path(sys.argv[1]).resolve();out=pathlib.Path(sys.argv[2]).resolve();out.mkdir(parents=True,exist_ok=True)
if out.is_relative_to(root):raise SystemExit('Output must be outside the validation checkout.')
prior=json.loads((root/'vintage-workbench-ui/artifacts/ghost-byte/full/summary.json').read_text())
checks=copy.deepcopy([c for c in prior['checks'] if c['name']!='manifest-after'])
excluded=['test_ghost_byte_browser.cjs','test_first_success_browser.cjs','test_private_kiro_browser.cjs','test_room_fallback_browser.cjs','test_spectrum_browser.cjs']
entries=sorted(str(p.relative_to(root)) for p in (root/'vintage-workbench-ui/tests').glob('test_*') if p.suffix in ['.cjs','.mjs'] and p.name not in excluded)
for c in checks:
 if c['name']=='node-aggregate':
  c['command']=c['command'][:6]+entries
  c['environmentOverrides']['GAMEBOY_TEST_ROM']=str(root/'vintage-workbench-ui/artifacts/browser-gameboy/ghost-garden.gb')
 if c['name']=='bridge': c['environmentOverrides']={'PYTHONPATH':str(root/'kiroween-acp-bridge')}
 elif 'PYTHONPATH' in c.get('environmentOverrides',{}): c['environmentOverrides']['PYTHONPATH']=str(root/'vintage-workbench-ui')
checks += [{'name':'release-docs','command':['python3','vintage-workbench-ui/tests/test_release_documentation.py'],'environmentOverrides':{}},{'name':'whitespace','command':['git','diff','413c434','--check'],'environmentOverrides':{}}]
checked={c['command'][-1] for c in checks if c['command'][:2]==['node','--check']}
changed=subprocess.check_output(['git','diff','413c434','--name-only'],cwd=root,text=True).splitlines()
for p in changed:
 if p.endswith(('.js','.mjs','.cjs')) and '/artifacts/' not in p and p not in checked:
  checks.append({'name':'syntax-integrated-'+pathlib.Path(p).stem,'command':['node','--check',p],'environmentOverrides':{}})
summary={'testedCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'baseCommit':'413c43425d000fb21999213d40fdac5889c12d3a','scope':'Fresh no-hardlinks combined private checkout; real offline compiler/runtime plus deterministic UI and fake-agent ACP contract tests. No browser/device or live Kiro acceptance.','host':{**prior['host'],'node':subprocess.check_output(['node','--version'],text=True).strip(),'python':platform.python_version()},'excludedBrowserAcceptanceScripts':excluded,'excludedHistoricalPythonTests':['test_server.py','test_live_api.py','test_live_dos.py'],'exclusionReason':'Browser acceptance requires an allowed browser host; historical Python tests target the retired server.py/DOSBox service, not serve.py/browser product.','nodeEntrypoints':len(entries),'checks':[],'status':'running'}
(out/'node-entrypoints.txt').write_text('\n'.join(entries)+'\n')
for c in checks:
 started=time.monotonic();env=os.environ.copy();env.update(c.get('environmentOverrides',{}));print('START',c['name'],flush=True)
 with (out/(c['name']+'.log')).open('w') as f:r=subprocess.run(c['command'],cwd=root,env=env,stdout=f,stderr=subprocess.STDOUT)
 record={'name':c['name'],'command':c['command'],'environmentOverrides':c.get('environmentOverrides',{}),'exitCode':r.returncode,'seconds':round(time.monotonic()-started,2)};summary['checks'].append(record);(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print('END',c['name'],r.returncode,record['seconds'],flush=True)
 if r.returncode:print((out/(c['name']+'.log')).read_text()[-5000:],flush=True)
changed=subprocess.check_output(['git','diff','--name-only'],cwd=root,text=True).splitlines();untracked=subprocess.check_output(['git','ls-files','--others','--exclude-standard'],cwd=root,text=True).splitlines();inventory={}
for group,paths in [('regenerated-artifacts',changed),('generated-untracked',untracked)]:
 for p in paths:
  src=root/p
  if src.is_file():
   dst=out/group/p;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,dst);inventory[group+'/'+p]={'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'bytes':src.stat().st_size}
(out/'generated-inventory.json').write_text(json.dumps(inventory,indent=2)+'\n')
if any(not p.startswith('vintage-workbench-ui/artifacts/') for p in changed):raise RuntimeError('Unexpected non-evidence modification: '+repr(changed))
if changed:subprocess.run(['git','restore','--',*changed],cwd=root,check=True)
cmd=['python3','vintage-workbench-ui/tests/test_checkpoint_manifest.py']
with (out/'manifest-after.log').open('w') as f:r=subprocess.run(cmd,cwd=root,stdout=f,stderr=subprocess.STDOUT)
summary['checks'].append({'name':'manifest-after','command':cmd,'environmentOverrides':{},'exitCode':r.returncode,'note':'After preserving generated outputs and restoring historical tracked evidence.'})
summary['allCommandsPassed']=all(c['exitCode']==0 for c in summary['checks']);summary['nodeTotals']={k:int(v) for k,v in re.findall(r'^# (tests|suites|pass|fail|cancelled|skipped|todo) (\d+)$',(out/'node-aggregate.log').read_text(),re.M)};summary['status']='completed';(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps({k:summary[k] for k in ['testedCommit','allCommandsPassed','nodeTotals','nodeEntrypoints','status']},indent=2),flush=True)
sys.exit(0 if summary['allCommandsPassed'] else 1)
