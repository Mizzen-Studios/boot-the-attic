// Minimal-observer diagnosis, not acceptance. Run only on the authorized runner.
// node browser_storage_diagnostic_v2.mjs /absolute/exact/candidate [--projects]
// Twenty predeclared fresh contexts, never retry-until-green. No product edits.
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export const EXPECTED_COMMIT='d28fdd753d5d568a7a4b83c4bc0ab82d76e3d206';
export const EXPECTED_TREE='52215f10343770c860d728c9dd63f15f437ff22c';
export const SEQUENCE_COUNT=20;
export const PROJECT_REPEATS=3;
const KEY='second-life.learning.v1',PROJECT_KEY='second-life.project-disks.v1',SENTINEL='council-source-sentinel';
const FLAGS=['--headless','--no-first-run','--no-default-browser-check','--remote-debugging-port=0'];
const EXPECTED_HASHES={'learning-state.mjs':'03cd9c13769dac7322b21000249288aebaff05521a3cd88659f8d78f8fce5c5b','learning-catalog.mjs':'26523f2a7eb9cc65cf4b82206e5f6e060842b396f037dd6ab6f47a31d7b858ad','project-state.js':'b58551f404a29d6fb5c1a0bce0bf5b458655ed37d3621c22b25022ae210d88b5','project-storage.mjs':'34107e7ae0682f22f4d773e2b69b6216ba56d141e0513a681e32c2bb65760d69'};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const digest=data=>createHash('sha256').update(data).digest('hex');
export const LEARNING_SETUP=`(async()=>{window.storeModule=await import('./learning-state.mjs');window.catalog=await import('./learning-catalog.mjs');window.fixture=id=>({complete:true,lesson:catalog.lessonById(id),edited:{sourceSha256:'a'.repeat(64),binarySha256:'b'.repeat(64)}});window.savedIds=()=>storeModule.parseLearningProgress(localStorage.getItem(storeModule.LEARNING_STORAGE_KEY)).records.map(record=>record.id).sort();return !!navigator.locks?.request})()`;
export const PROJECT_SETUP=`(async()=>{window.projectState=await import('./project-state.js');window.projectModule=await import('./project-storage.mjs');window.projectStore=projectModule.createProjectStorage({storage:localStorage});window.makeProject=(name,source)=>({...projectState.createProject('gameboy',source),name});window.projectSummary=()=>projectStore.read().map(({machineId,name,source})=>({machineId,name,source})).sort((a,b)=>a.name.localeCompare(b.name));return !!navigator.locks?.request})()`;
export function compareObservation(actual,expected){try{assert.deepEqual(actual,expected);return {passed:true,actual,expected};}catch(error){return {passed:false,actual,expected,error:error.message};}}
export function returnedIds(result){return result?.fulfilled&&Array.isArray(result.value?.records)?result.value.records.map(record=>record.id).sort():null;}
export function writerReaderComparison(writer,reader,expected){
  const returned=returnedIds(writer),writerMatches=compareObservation(returned,expected).passed,readerMatches=compareObservation(reader,expected).passed;
  return {writerReturned:returned,originalAReader:reader,expected,classification:!writer?.fulfilled?'production-promise-rejected':!writerMatches?'writer-result-mismatch':!readerMatches?'writer-result-correct-original-reader-mismatch':'writer-result-and-original-reader-match',caveat:'A production return proves its encoded value and own immediate readback under this source, not cross-tab convergence or disk durability.'};
}

// Operations and queue/settle order match v3. No observers, early handlers,
// additional readers, fresh pages, sleeps or output between these phases.
// Only the values at already-existing await positions are retained instead of true.
export async function originalLearningSequence(a,b,helpers,result){
  const {hold,queued,release,settle,expect}=helpers;
  const stage=(name)=>{const value={name,assertions:[],returns:{},exploratoryContinuation:result.stages.some(s=>s.assertions.some(c=>!c.passed))};result.stages.push(value);return value;};
  let s=stage('serialized-saves');
  await hold(a,KEY);
  await a.evaluate("window.saveA=storeModule.saveLearningCompletion(localStorage,fixture('ghost-position'));true",'Queue saveA');await queued(a,KEY,1);
  await b.evaluate("window.saveB=storeModule.saveLearningCompletion(localStorage,fixture('nes-palette'));true",'Queue saveB');await queued(a,KEY,2);
  expect(s,'No write while held',await a.evaluate('localStorage.getItem(storeModule.LEARNING_STORAGE_KEY)','Original held read'),null);
  await release(a);
  s.returns.saveA=await settle(a,'saveA');s.returns.saveB=await settle(b,'saveB');
  s.originalAReader=await a.evaluate('savedIds()','Original two-save assertion');expect(s,'A sees both saved completions',s.originalAReader,['ghost-position','nes-palette']);
  s=stage('stale-clear');
  await a.evaluate('window.clearBaseline=localStorage.getItem(storeModule.LEARNING_STORAGE_KEY)','Original stale clear baseline');await hold(a,KEY);
  await b.evaluate("window.saveC=storeModule.saveLearningCompletion(localStorage,fixture('ghost-height'));true",'Queue saveC');await queued(a,KEY,1);
  // v3 already attached a rejection handler here; retain its timing and capture
  // an unexpected successful clear's real production value as well.
  await a.evaluate('window.staleClear=storeModule.clearLearningProgress(localStorage,clearBaseline).then(value=>({fulfilled:true,value}),error=>({fulfilled:false,error:String(error)}));true','Queue staleClear');await queued(a,KEY,2);
  await release(a);s.returns.saveC=await settle(b,'saveC');s.returns.staleClear=await a.evaluate('staleClear','Original stale clear await');
  expect(s,'Stale clear rejects unseen save',!s.returns.staleClear.fulfilled&&/changed in another tab/.test(s.returns.staleClear.error),true);
  s.originalAReader=await a.evaluate('savedIds()','Original stale-clear assertion');expect(s,'A sees all three completions',s.originalAReader,['ghost-height','ghost-position','nes-palette']);
  s=stage('clear-then-save');
  await a.evaluate('window.clearBaseline=localStorage.getItem(storeModule.LEARNING_STORAGE_KEY)','Original clear baseline');await hold(a,KEY);
  await a.evaluate('window.goodClear=storeModule.clearLearningProgress(localStorage,clearBaseline);true','Queue goodClear');await queued(a,KEY,1);
  await b.evaluate("window.afterClear=storeModule.saveLearningCompletion(localStorage,fixture('nes-palette'));true",'Queue afterClear');await queued(a,KEY,2);
  await release(a);s.returns.goodClear=await settle(a,'goodClear');s.returns.afterClear=await settle(b,'afterClear');
  s.originalAReader=await a.evaluate('savedIds()','Original clear-then-save assertion');expect(s,'A sees only later NES completion',s.originalAReader,['nes-palette']);
  expect(s,'Unrelated storage survives',await a.evaluate("localStorage.getItem('council-source-sentinel')",'Original sentinel assertion'),'unchanged');
}
export function inspectLearningReturns(result,expect){
  for(const s of result.stages){
    const expectations=s.name==='serialized-saves'?{saveA:['ghost-position'],saveB:['ghost-position','nes-palette']}:s.name==='stale-clear'?{saveC:['ghost-height','ghost-position','nes-palette']}:{goodClear:[],afterClear:['nes-palette']};
    for(const [name,expected] of Object.entries(expectations))if(Object.hasOwn(s.returns,name)){expect(s,name+' production promise fulfills',s.returns[name].fulfilled,true);expect(s,name+' returns expected encoded records',returnedIds(s.returns[name]),expected);}
    const selected=s.name==='serialized-saves'?'saveB':s.name==='stale-clear'?'saveC':'afterClear';
    if(s.returns[selected]&&s.originalAReader)s.comparison=writerReaderComparison(s.returns[selected],s.originalAReader,expectations[selected]);
  }
}


export function inspectLearningTerminals(result){
  const final=result.stages.find(stage=>stage.name==='clear-then-save')?.returns.afterClear;
  for(const view of [...result.observations,...result.retirement]){
    const suffix=view.label+' '+view.tab;
    result.terminalAssertions.push({label:'Terminal schema '+suffix,...compareObservation(view.schemaError,null)});
    result.terminalAssertions.push({label:'Terminal IDs '+suffix,...compareObservation(Array.isArray(view.parsed?.records)?view.parsed.records.map(record=>record.id).sort():view.parsed,['nes-palette'])});
    result.terminalAssertions.push({label:'Terminal matches actual final production return '+suffix,...compareObservation(view.parsed,final?.fulfilled?final.value:{unavailable:'Final save did not fulfill'})});
    result.terminalAssertions.push({label:'Terminal sentinel '+suffix,...compareObservation(view.sentinel,'unchanged')});
  }
}

export async function main(repoArgument,options=[]){
  assert(repoArgument&&!repoArgument.startsWith('--')&&options.every(value=>value==='--projects')&&options.length<=1,'Supply exact repository root and optional --projects');
  assert(Number(process.versions.node.split('.')[0])>=22&&typeof WebSocket==='function','Use preinstalled Node 22+; no installs');
  const projects=options.includes('--projects'),repo=resolve(repoArgument),git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();
  const checkIdentity=()=>{const x={commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),trackedChanges:git('status','--porcelain','--untracked-files=no')};assert.equal(x.commit,EXPECTED_COMMIT);assert.equal(x.tree,EXPECTED_TREE);assert.equal(x.trackedChanges,'');return x;};
  const identity=checkIdentity(),sourceHashes=Object.fromEntries(Object.keys(EXPECTED_HASHES).filter(name=>projects||name.startsWith('learning-')).map(name=>[name,digest(readFileSync(join(repo,'vintage-workbench-ui/src',name)))]));
  for(const [name,hash] of Object.entries(sourceHashes))assert.equal(hash,EXPECTED_HASHES[name],name+' exact source');
  const profile=mkdtempSync(join(tmpdir(),'second-life-storage-minimal-'));
  const report={revision:'storage-diagnostic-v2-minimal',status:'running',executionStatus:'running',acceptanceStatus:'not-retested; prior v3 failures unresolved',scope:'Final fixed diagnostic batch before a source-backed engineering decision. Real Chrome production module fixtures with no browser observer instrumentation; twenty fixed learning sequences and optional six project probes. No app/native/WebGL/assistive-technology certification.',identity,sourceHashes,flags:[...FLAGS,'--user-data-dir=<fresh temporary directory>','about:blank'],limits:{hardMs:360000,operationMs:20000,learningSequences:SEQUENCE_COUNT,projectProbes:projects?2*PROJECT_REPEATS:0},priorRuns:{failedAcceptance:'42914966218',noReproductionWithObservers:'42919103443'},learning:Array.from({length:SEQUENCE_COUNT},(_,index)=>({index:index+1,name:'learning-'+String(index+1).padStart(2,'0'),status:'not-started',stages:[],terminalAssertions:[],observations:[],retirement:[]})),projects:projects?['distinct-slots','stale-same-slot'].flatMap(kind=>Array.from({length:PROJECT_REPEATS},(_,index)=>({name:'project-'+kind+'-'+(index+1),kind,index:index+1,status:'not-started',stages:[],observations:[],retirement:[],scope:'Synthetic-source module probe. Project save returns only its own project, not the merged disk box.'}))):[],commands:[],errors:[]};
  const pending=new Map(),pages=new Map();let chrome,server,ws,sequence=0,commandSequence=0,reportWritten=false;
  const emit=()=>{console.log('COUNCIL_STORAGE_MINIMAL_REPORT='+JSON.stringify(report));reportWritten=true;};
  const hard=setTimeout(()=>{report.status='failed';report.executionStatus='incomplete-hard-deadline';report.error='Hard six-minute deadline. Unrun sequences remain not-started.';emit();ws?.close();chrome?.kill();server?.kill();process.exit(1);},360000);
  const ready=(child,stream,expression)=>new Promise((resolve,reject)=>{let text='',done=false;const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(value);};const timer=setTimeout(()=>finish(Error('Startup deadline: '+text.slice(-1500))),20000);child[stream].on('data',chunk=>{text=(text+chunk).slice(-16000);const match=text.match(expression);if(match)finish(null,match[1]);});child.on('error',error=>finish(error));child.on('exit',()=>finish(Error('Startup exited: '+text.slice(-1500))));});
  function send(method,params={},sessionId){const id=++sequence;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+' exceeded 20 seconds: '+JSON.stringify({sessionId,tab:pages.get(sessionId)?.label,lastCommands:report.commands.filter(row=>row.sessionId===sessionId).slice(-8)})));},20000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
  async function page(context,label,kind='learning'){
    const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId:context}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const p={context,label,kind,targetId,sessionId,retired:false};pages.set(sessionId,p);p.cmd=(method,params)=>send(method,params,sessionId);
    p.evaluate=async(expression,command=expression.slice(0,80))=>{const row={id:++commandSequence,sessionId,targetId,tab:label,command,startMs:Date.now()};report.commands.push(row);try{const response=await p.cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);row.endMs=Date.now();row.status='fulfilled';return response.result.value;}catch(error){row.endMs=Date.now();row.status='rejected';row.error=String(error);throw error;}};
    p.until=async(expression,label)=>{const start=Date.now();let last;while(Date.now()-start<20000){last=await p.evaluate(expression,label);if(last)return;await delay(120);}throw Error(label+' deadline: '+JSON.stringify({tab:p.label,elapsedMs:Date.now()-start,last}));};
    await p.cmd('Page.enable');await p.cmd('Runtime.enable');
    await p.cmd('Emulation.setDeviceMetricsOverride',{width:640,height:480,deviceScaleFactor:1,mobile:false});await p.cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await p.cmd('Page.navigate',{url:server.endpoint+'licences.html'});await send('Target.activateTarget',{targetId});await p.cmd('Page.bringToFront');await p.until("document.readyState==='complete'",'Document ready');
    assert(await p.evaluate(kind==='learning'?LEARNING_SETUP:PROJECT_SETUP,'Import production '+kind+' modules'),'Actual Web Locks required');return p;
  }
  const expect=(s,label,actual,expected)=>{const x={label,...compareObservation(actual,expected)};s.assertions.push(x);return x.passed;};
  const settle=(p,name)=>p.evaluate(`${name}.then(value=>({fulfilled:true,value}),error=>({fulfilled:false,error:String(error)}))`,'Await production '+name);
  const hold=async(a,key)=>{await a.evaluate(`window.lockHeld=false;window.heldLock=navigator.locks.request(${JSON.stringify(key)},{mode:'exclusive'},()=>{window.lockHeld=true;return new Promise(resolve=>window.releaseLock=resolve)});true`,'Request fixture hold');await a.until('window.lockHeld','Hold acquired');};
  const queued=(a,key,count)=>a.until(`navigator.locks.query().then(q=>q.pending.filter(lock=>lock.name===${JSON.stringify(key)}).length===${count})`,'Original queue count '+count);
  const release=a=>a.evaluate('releaseLock();true','Release fixture hold');
  const helpers={expect,settle,hold,queued,release};
  async function snapshot(p,label){const key=p.kind==='learning'?KEY:PROJECT_KEY;const value=await p.evaluate(`(()=>{const raw=localStorage.getItem(${JSON.stringify(key)});let parsed,schemaError=null;try{parsed=${p.kind==='learning'?'storeModule.parseLearningProgress(raw)':"raw===null?[]:JSON.parse(raw).map(record=>projectState.parseProject(JSON.stringify(record)))"}}catch(e){schemaError=String(e)}return {raw,parsed,schemaError,sentinel:localStorage.getItem(${JSON.stringify(SENTINEL)}),wallMs:Date.now(),visibility:document.visibilityState}})()`,'Terminal snapshot '+label);return {label,tab:p.label,context:p.context,sessionId:p.sessionId,targetId:p.targetId,...value};}
  const retire=async p=>{if(!p.retired){assert.equal((await send('Target.closeTarget',{targetId:p.targetId})).success,true);p.retired=true;}};
  async function finishContext(context,result,kind){
    try{
      const originals=[...pages.values()].filter(p=>p.context===context&&!p.retired);
      result.observations.push(...await Promise.all(originals.map(p=>snapshot(p,'after-linked-sequence'))));
      const fresh=await page(context,result.name+':fresh',kind);result.observations.push(await snapshot(fresh,'fresh-same-context'));
      for(const p of [...pages.values()].filter(p=>p.context===context&&!p.retired))await retire(p);
      const final=await page(context,result.name+':post-retirement',kind);result.retirement.push(await snapshot(final,'after-all-prior-tabs-retired'));await retire(final);
    }catch(error){result.observationError=String(error.stack||error);}
    finally{result.pages=[...pages.values()].filter(p=>p.context===context).map(({label,targetId,sessionId,retired})=>({label,targetId,sessionId,retired}));await send('Target.disposeBrowserContext',{browserContextId:context});}
  }
  async function runLearning(result){
    result.status='running';result.startedMs=Date.now();const {browserContextId:context}=await send('Target.createBrowserContext');result.context=context;
    try{const a=await page(context,result.name+':A'),b=await page(context,result.name+':B');await a.evaluate("localStorage.setItem('council-source-sentinel','unchanged')",'Original sentinel setup');await originalLearningSequence(a,b,helpers,result);}
    catch(error){result.error=String(error.stack||error);result.unreached='Remaining operations in this sequence were not run. Subsequent predeclared fresh contexts are separate observations, not a retry.';}
    finally{inspectLearningReturns(result,expect);await finishContext(context,result,'learning');inspectLearningTerminals(result);result.finishedMs=Date.now();result.status=result.error||result.observationError||result.terminalAssertions.some(x=>!x.passed)||result.stages.some(s=>s.assertions.some(x=>!x.passed))?'failed':'observed-no-failure';}
    console.log('COUNCIL_STORAGE_MINIMAL_SEQUENCE='+JSON.stringify({index:result.index,status:result.status,comparisons:result.stages.map(s=>({name:s.name,comparison:s.comparison,failed:s.assertions.filter(x=>!x.passed)}))}));
  }
  async function runProject(result){
    const {kind}=result;result.status='running';result.startedMs=Date.now();
    const {browserContextId:context}=await send('Target.createBrowserContext');result.context=context;
    try{
      const a=await page(context,result.name+':A','projects');let b;
      if(kind==='stale-same-slot'){
        result.seed=await a.evaluate("projectStore.save(makeProject('Diagnostic shared','; seed'))",'Seed through production project API');b=await page(context,result.name+':B','projects');
        const setup="(()=>{const entries=projectStore.read();if(entries.length!==1)throw Error('Expected one seed');projectStore.rememberLoaded(entries[0]);return entries[0]})()";
        result.baselines=[await a.evaluate(setup,'A remembers loaded baseline'),await b.evaluate(setup,'B remembers loaded baseline')];assert.deepEqual(result.baselines[0],result.baselines[1],'Both tabs explicitly loaded the identical baseline');assert.equal(result.baselines[0].source,'; seed');
      }else b=await page(context,result.name+':B','projects');
      const s={name:kind,assertions:[],returns:{}};result.stages.push(s);await hold(a,PROJECT_KEY);
      const nameA=kind==='distinct-slots'?'Diagnostic A':'Diagnostic shared',nameB=kind==='distinct-slots'?'Diagnostic B':'Diagnostic shared',sourceA=kind==='distinct-slots'?'; diagnostic A':'; newer A',sourceB=kind==='distinct-slots'?'; diagnostic B':'; stale B';
      await a.evaluate(`window.projectA=projectStore.save(makeProject(${JSON.stringify(nameA)},${JSON.stringify(sourceA)}));true`,'Queue projectA');await queued(a,PROJECT_KEY,1);
      await b.evaluate(`window.projectB=projectStore.save(makeProject(${JSON.stringify(nameB)},${JSON.stringify(sourceB)})).then(value=>({fulfilled:true,value}),error=>({fulfilled:false,error:String(error)}));true`,'Queue projectB');await queued(a,PROJECT_KEY,2);
      if(kind==='distinct-slots')expect(s,'No project write while held',await a.evaluate('localStorage.getItem(projectModule.PROJECT_STORAGE_KEY)','Held project read'),null);
      await release(a);s.returns.projectA=await settle(a,'projectA');s.returns.projectB=await b.evaluate('projectB','Await production projectB');
      s.originalAReader=await a.evaluate('projectSummary()','Immediate project assertion');
      expect(s,'A save fulfills',s.returns.projectA.fulfilled,true);expect(s,'A returns its requested source',s.returns.projectA.value?.source,sourceA);
      if(kind==='distinct-slots'){expect(s,'B save fulfills',s.returns.projectB.fulfilled,true);expect(s,'B returns its requested source',s.returns.projectB.value?.source,sourceB);expect(s,'Immediate reader retains both sources',s.originalAReader,[{machineId:'gameboy',name:nameA,source:sourceA},{machineId:'gameboy',name:nameB,source:sourceB}]);}
      else {expect(s,'B stale save refuses conflict',!s.returns.projectB.fulfilled&&/changed in another tab/.test(s.returns.projectB.error),true);expect(s,'Immediate reader retains newer A',s.originalAReader,[{machineId:'gameboy',name:nameA,source:sourceA}]);}
      result.expectedFinal=kind==='distinct-slots'?[{machineId:'gameboy',name:nameA,source:sourceA},{machineId:'gameboy',name:nameB,source:sourceB}]:[{machineId:'gameboy',name:nameA,source:sourceA}];
    }catch(error){result.error=String(error.stack||error);}
    finally{await finishContext(context,result,'projects');const s=result.stages[0];if(s&&result.expectedFinal)for(const view of [...result.observations,...result.retirement])expect(s,'Terminal project sources '+view.label+' '+view.tab,Array.isArray(view.parsed)?view.parsed.map(({machineId,name,source})=>({machineId,name,source})).sort((a,b)=>a.name.localeCompare(b.name)):view.parsed,result.expectedFinal);result.status=result.error||result.observationError||result.stages.some(s=>s.assertions.some(x=>!x.passed))?'failed':'observed-no-failure';}
    console.log('COUNCIL_STORAGE_MINIMAL_PROJECT='+JSON.stringify(result));
  }
  try{
    const executable=execFileSync('bash',['-lc','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();report.browser=execFileSync(executable,['--version'],{encoding:'utf8'}).trim();
    server=spawn('python3',['-u',join(repo,'vintage-workbench-ui/serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});server.endpoint=await ready(server,'stdout',/(http:\/\/127\.0\.0\.1:\d+\/)/);
    chrome=spawn(executable,[...FLAGS,'--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});ws=new WebSocket(await ready(chrome,'stderr',/DevTools listening on (ws:\/\/\S+)/));
    await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
    // Controller CDP response handler only. No injected browser event listeners,
    // bindings, storage wrappers, lock wrappers or callback instrumentation.
    ws.addEventListener('message',event=>{const value=JSON.parse(event.data);if(value.id){const item=pending.get(value.id);if(!item)return;pending.delete(value.id);clearTimeout(item.timer);value.error?item.reject(Error(value.error.message)):item.resolve(value.result);}});
    for(const result of report.learning)await runLearning(result);
    for(const result of report.projects)await runProject(result);
    report.finalIdentity=checkIdentity();for(const [name,hash] of Object.entries(sourceHashes))assert.equal(digest(readFileSync(join(repo,'vintage-workbench-ui/src',name))),hash,'Source unchanged');
    const all=[...report.learning,...report.projects];report.status=all.some(s=>s.status!=='observed-no-failure')?'failed':'observed-no-failure';report.executionStatus=all.some(s=>s.error||s.observationError)?'completed-with-operational-errors':'completed';report.reproductionStatus=report.learning.some(s=>s.terminalAssertions.some(check=>!check.passed)||s.stages.some(stage=>stage.assertions.some(check=>!check.passed)))?'learning-expectation-failure-observed':'no-learning-expectation-failure-observed';
    report.interpretation='Fixed sample only. Every original failure and writer result is retained; later convergence and later successful contexts do not repair it. A clean run cannot erase prior v3 failures. CDP and returned-value serialization still impose timing overhead.';if(report.status==='failed')process.exitCode=1;
  }catch(error){report.status='failed';report.executionStatus='incomplete';report.error=String(error.stack||error);process.exitCode=1;}
  finally{clearTimeout(hard);if(!reportWritten)emit();ws?.close();chrome?.kill();server?.kill();for(const item of pending.values()){clearTimeout(item.timer);item.reject(Error('Browser closed'));}pending.clear();await delay(300);rmSync(profile,{recursive:true,force:true});}
  return report;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main(process.argv[2],process.argv.slice(3));
