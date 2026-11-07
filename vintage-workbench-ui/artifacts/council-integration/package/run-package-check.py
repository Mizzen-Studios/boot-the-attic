import copy,gzip,hashlib,json,os,pathlib,subprocess,sys,time
root=pathlib.Path(sys.argv[1]).resolve();out=pathlib.Path(sys.argv[2]).resolve();out.mkdir(exist_ok=True)
prior=json.loads((root/'vintage-workbench-ui/artifacts/council-integration/full/summary.json').read_text())
checks=copy.deepcopy([c for c in prior['checks'] if c['name'] not in ['node-aggregate','manifest-after']])
for c in checks:
 if c['name']=='bridge':c['environmentOverrides']={'PYTHONPATH':str(root/'kiroween-acp-bridge')}
 elif 'PYTHONPATH' in c.get('environmentOverrides',{}):c['environmentOverrides']['PYTHONPATH']=str(root/'vintage-workbench-ui')
checks += [
 {'name':'product-and-tests-unchanged','command':['git','diff','--exit-code','0a51324','HEAD','--','vintage-workbench-ui/src','vintage-workbench-ui/tests','kiroween-acp-bridge'],'environmentOverrides':{}},
 {'name':'focused-final','command':['node','--wasm-num-compilation-tasks=0','--no-wasm-tier-up','--test','--test-concurrency=1',*[f'vintage-workbench-ui/tests/{p}' for p in ['test_first_success_ui.cjs','test_ghost_byte_lens.mjs','test_ghost_byte_proof.mjs','test_learning_ui.cjs','test_modern_workbench.cjs']]],'environmentOverrides':{}},
 {'name':'manifest-after','command':['python3','vintage-workbench-ui/tests/test_checkpoint_manifest.py'],'environmentOverrides':{}}]
summary={'testedPackageCommit':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'fullRuntimeTestedCommit':prior['testedCommit'],'scope':'Fresh final package recheck after documentation/evidence/log-whitespace-only changes. Full 850-test run remains recorded at original source commit; unchanged source and tests verified here.','checks':[],'status':'running'}
with (out/'package-check.log').open('w') as log:
 for c in checks:
  env=os.environ.copy();env.update(c.get('environmentOverrides',{}));log.write('\nCHECK '+c['name']+'\n');log.flush();started=time.monotonic();r=subprocess.run(c['command'],cwd=root,env=env,stdout=log,stderr=subprocess.STDOUT)
  summary['checks'].append({'name':c['name'],'command':c['command'],'environmentOverrides':c.get('environmentOverrides',{}),'exitCode':r.returncode,'seconds':round(time.monotonic()-started,2)});(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(c['name'],r.returncode,flush=True)
normal=json.loads((root/'vintage-workbench-ui/artifacts/council-integration/full/log-normalization.json').read_text())
for record in normal:
 raw=gzip.decompress((root/record['rawArchive']).read_bytes());assert hashlib.sha256(raw).hexdigest()==record['originalSha256'];assert hashlib.sha256((root/record['path']).read_bytes()).hexdigest()==record['displaySha256']
 if '/first-success/' in record['path']:assert raw==subprocess.check_output(['git','show','4fdd9c1:'+record['path']],cwd=root)
summary['rawLogIntegrity']={'passed':True,'records':len(normal),'priorMilestoneExactMatches':2};summary['allCommandsPassed']=all(c['exitCode']==0 for c in summary['checks']);summary['status']='completed';summary['workingTreeAfter']=subprocess.check_output(['git','status','--short'],cwd=root,text=True);(out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print('ALL PASSED',summary['allCommandsPassed'],flush=True);sys.exit(0 if summary['allCommandsPassed'] else 1)
