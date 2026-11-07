import copy,gzip,hashlib,json,os,pathlib,subprocess,sys,time
root=pathlib.Path(sys.argv[1]).resolve();out=pathlib.Path(sys.argv[2]).resolve();out.mkdir(parents=True,exist_ok=True)
if out.is_relative_to(root):raise SystemExit('Output must be outside the validation checkout.')
prior=json.loads((root/'vintage-workbench-ui/artifacts/council-followups/full/summary.json').read_text())
checks=copy.deepcopy([c for c in prior['checks'] if c['name'] not in ['node-aggregate','manifest-after']])
for c in checks:
 if c['name']=='bridge':c['environmentOverrides']={'PYTHONPATH':str(root/'kiroween-acp-bridge')}
 elif 'PYTHONPATH' in c.get('environmentOverrides',{}):c['environmentOverrides']['PYTHONPATH']=str(root/'vintage-workbench-ui')
checks += [
 {'name':'product-and-tests-unchanged','command':['git','diff','--exit-code',prior['testedCommit'],'HEAD','--','vintage-workbench-ui/src','vintage-workbench-ui/native','vintage-workbench-ui/tests','kiroween-acp-bridge',':(exclude)vintage-workbench-ui/src/licences/RELEASE-COMPLIANCE.md'],'environmentOverrides':{}},
 {'name':'focused-final','command':['node','--wasm-num-compilation-tasks=0','--no-wasm-tier-up','--test','--test-concurrency=1',*[f'vintage-workbench-ui/tests/{p}' for p in ['test_ghost_byte_lens.mjs','test_ghost_byte_proof.mjs','test_first_creation_state.mjs','test_first_creation_ui.cjs','test_first_success_ui.cjs','test_modern_workbench.cjs','test_workspace_ui.cjs','test_learning_ui.cjs','test_room_fallback_navigation.cjs','test_room_ui.cjs']]],'environmentOverrides':{}},
 {'name':'manifest-after','command':['python3','vintage-workbench-ui/tests/test_checkpoint_manifest.py'],'environmentOverrides':{}}]
summary={'testedPackageCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'fullRuntimeTestedCommit':prior['testedCommit'],'scope':'Fresh final package recheck after documentation/evidence/log-whitespace-only changes. Full 854-test run remains recorded at the original source commit; unchanged product source, native inputs and tests verified here. Only the served RELEASE-COMPLIANCE.md documentation copy is excluded from this byte-unchanged check.','checks':[],'status':'running'}
with (out/'package-check.log').open('w') as log:
 for c in checks:
  env=os.environ.copy();env.update(c.get('environmentOverrides',{}));log.write('\nCHECK '+c['name']+'\n');log.flush();started=time.monotonic();r=subprocess.run(c['command'],cwd=root,env=env,stdout=log,stderr=subprocess.STDOUT)
  summary['checks'].append({'name':c['name'],'command':c['command'],'environmentOverrides':c.get('environmentOverrides',{}),'exitCode':r.returncode,'seconds':round(time.monotonic()-started,2)});(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(c['name'],r.returncode,flush=True)
raw_records=[]
for archive in sorted(root.rglob('*.raw.gz')):
 display=archive.with_name(archive.name.removesuffix('.raw.gz'));raw=gzip.decompress(archive.read_bytes());normalized=b'\n'.join(line.rstrip(b' \t') for line in raw.split(b'\n'))
 assert display.read_bytes()==normalized,archive
 raw_records.append({'archive':str(archive.relative_to(root)),'originalSha256':hashlib.sha256(raw).hexdigest(),'displaySha256':hashlib.sha256(normalized).hexdigest()})
summary['rawLogIntegrity']={'passed':True,'records':raw_records};summary['allCommandsPassed']=all(c['exitCode']==0 for c in summary['checks']);summary['status']='completed';summary['workingTreeAfter']=subprocess.check_output(['git','status','--short'],cwd=root,text=True);(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print('ALL PASSED',summary['allCommandsPassed'],flush=True);sys.exit(0 if summary['allCommandsPassed'] else 1)
