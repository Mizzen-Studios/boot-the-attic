// Storage-only real Chrome diagnosis, not acceptance or a fix. No dependencies.
// Run only on the authorized hosted runner, with a complete exact candidate:
// node browser_storage_diagnostic_v1.mjs /absolute/complete/repository
// Existing product and frozen acceptance scripts are never changed.
import {spawn, execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

export const EXPECTED_COMMIT='d28fdd753d5d568a7a4b83c4bc0ab82d76e3d206';
export const EXPECTED_TREE='52215f10343770c860d728c9dd63f15f437ff22c';
const KEY='second-life.learning.v1', SENTINEL='council-source-sentinel';
const FLAGS=['--headless','--no-first-run','--no-default-browser-check','--remote-debugging-port=0'];
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const digest=data=>createHash('sha256').update(data).digest('hex');

// Injected before production imports. No reads on installation, lock acquire,
// storage-event arrival, or logging. Wrappers forward the exact receiver/args,
// return value/promise and exceptions. Logging has unavoidable timing overhead.
export function installStorageObserver(label,key,sentinel) {
  const rows=[], state={label,sequence:0,dropped:0,operation:null,rows};
  const truncate=value=>typeof value==='string'&&value.length>20480?{truncated:true,length:value.length,prefix:value.slice(0,20480)}:value;
  const log=(kind,details={})=>{
    try {
      const now=performance.now();
      const row={tab:label,sequence:++state.sequence,kind,operation:state.operation,wallMs:Date.now(),timeOrigin:performance.timeOrigin,now,epochMs:performance.timeOrigin+now,visibility:document.visibilityState,...details};
      if(rows.length<400)rows.push(row);else state.dropped++;
      if(state.sequence<=400&&typeof globalThis.__storageDiagnosticEvent==='function')globalThis.__storageDiagnosticEvent(JSON.stringify(row));
    } catch {} // Observability must never turn a successful native action into failure.
  };
  state.log=log;
  globalThis.__storageDiagnostic=state;
  for(const name of ['getItem','setItem','removeItem']) {
    const descriptor=Object.getOwnPropertyDescriptor(Storage.prototype,name),original=descriptor.value;
    Object.defineProperty(Storage.prototype,name,{...descriptor,value:function(...args){
      const relevant=typeof args[0]==='string'&&(args[0]===key||args[0]===sentinel);
      if(relevant)log('storage.'+name+'.call',{key:args[0],...(name==='setItem'?{value:truncate(args[1])}:{})});
      try {
        const result=Reflect.apply(original,this,args);
        if(relevant)log('storage.'+name+'.return',{key:args[0],...(name==='getItem'?{value:truncate(result)}:{})});
        return result;
      } catch(error){if(relevant)log('storage.'+name+'.throw',{key:args[0],error:String(error)});throw error;}
    }});
  }
  if(navigator.locks?.request) {
    const owner=Object.getPrototypeOf(navigator.locks),descriptor=Object.getOwnPropertyDescriptor(owner,'request'),original=descriptor.value;
    let requestSequence=0;
    Object.defineProperty(owner,'request',{...descriptor,value:function(...args){
      if(args[0]!==key)return Reflect.apply(original,this,args);
      const requestId=label+':lock:'+ ++requestSequence,operation=state.operation;
      log('lock.request.call',{requestId,requestOperation:operation,mode:typeof args[1]==='object'?args[1]?.mode:null});
      const index=typeof args[1]==='function'?1:2,callback=args[index],forward=[...args];
      if(typeof callback==='function')forward[index]=function(...callbackArgs){
        const previousOperation=state.operation;state.operation=operation;
        log('lock.callback.acquire',{requestId,requestOperation:operation,lock:callbackArgs[0]?{name:callbackArgs[0].name,mode:callbackArgs[0].mode}:null});
        try {
          const result=Reflect.apply(callback,this,callbackArgs);
          // Return is NOT lock release. In particular, fixture hold returns a
          // promise. Only native request settlement is a post-release marker.
          log('lock.callback.return',{requestId,requestOperation:operation,returnedPromise:result instanceof Promise});
          return result;
        } catch(error){log('lock.callback.throw',{requestId,requestOperation:operation,error:String(error)});throw error;}
        finally {state.operation=previousOperation;}
      };
      try {
        const result=Reflect.apply(original,this,forward);
        result.then(value=>log('lock.request.fulfilled-after-release',{requestId,requestOperation:operation,records:value?.records?.map(record=>record.id)}),error=>log('lock.request.rejected-after-release',{requestId,requestOperation:operation,error:String(error)}));
        return result;
      } catch(error){log('lock.request.throw',{requestId,requestOperation:operation,error:String(error)});throw error;}
    }});
  }
  addEventListener('storage',event=>{if(event.key===key||event.key===sentinel||event.key===null)log('storage.event',{key:event.key,oldValue:truncate(event.oldValue),newValue:truncate(event.newValue),url:event.url});});
  log('observer.installed');
}

export function compareObservation(actual,expected) {
  try {assert.deepEqual(actual,expected);return {passed:true,expected,actual};}
  catch(error){return {passed:false,expected,actual,error:error.message};}
}

export async function main(repoArgument) {
  assert(repoArgument&&!repoArgument.startsWith('--')&&process.argv.length===3,'Supply only a complete exact repository root');
  assert(Number(process.versions.node.split('.')[0])>=22&&typeof WebSocket==='function','Use preinstalled Node 22+; no installs');
  const repo=resolve(repoArgument), git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();
  const checkIdentity=()=>{
    const identity={commit:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),trackedChanges:git('status','--porcelain','--untracked-files=no')};
    assert.equal(identity.commit,EXPECTED_COMMIT,'Exact previously tested candidate required');
    assert.equal(identity.tree,EXPECTED_TREE);assert.equal(identity.trackedChanges,'','Do not diagnose modified tracked source');return identity;
  };
  const identity=checkIdentity();
  const sourceHashes=Object.fromEntries(['learning-state.mjs','learning-catalog.mjs'].map(name=>[name,digest(readFileSync(join(repo,'vintage-workbench-ui/src',name)))]));
  assert.equal(sourceHashes['learning-state.mjs'],'03cd9c13769dac7322b21000249288aebaff05521a3cd88659f8d78f8fce5c5b');
  assert.equal(sourceHashes['learning-catalog.mjs'],'26523f2a7eb9cc65cf4b82206e5f6e060842b396f037dd6ab6f47a31d7b858ad');
  const profile=mkdtempSync(join(tmpdir(),'second-life-storage-diagnostic-'));
  const report={revision:'storage-diagnostic-v1',status:'running',executionStatus:'running',acceptanceStatus:'not-retested; prior v3 failures remain failed',scope:'Real Chrome, production module, temporary profile and fixture completions only. Storage diagnostic, not acceptance or real lesson evidence. No room/WebGL mode is claimed.',identity,sourceHashes,flags:[...FLAGS,'--user-data-dir=<fresh temporary directory>','about:blank'],limits:{hardMs:360000,operationMs:20000,rowsPerTab:400},priorFailures:[{run:'42914966218',mode:'real3D',stage:'serialized saves',expected:['ghost-position','nes-palette'],actual:['ghost-position']},{run:'42914966218',mode:'intentional fallback',stage:'clear then save',expected:['nes-palette'],actual:['ghost-height','ghost-position','nes-palette']}],scenarios:[],errors:[],timeline:[],commands:[]};
  const pending=new Map(),pages=new Map(),contexts=new Set();
  let chrome,server,ws,sequence=0,commandSequence=0,reportWritten=false;
  const emit=()=>{console.log('COUNCIL_STORAGE_DIAGNOSTIC_REPORT='+JSON.stringify(report));reportWritten=true;};
  const hard=setTimeout(()=>{report.status='failed';report.executionStatus='incomplete-hard-deadline';report.error='Hard six-minute diagnostic deadline. Partial observations are not a pass.';emit();ws?.close();chrome?.kill();server?.kill();process.exit(1);},360000);
  function ready(child,stream,expression) {
    return new Promise((resolve,reject)=>{
      let output='',done=false;
      const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(value);};
      const timer=setTimeout(()=>finish(Error('Startup deadline: '+output.slice(-1500))),20000);
      child[stream].on('data',chunk=>{output=(output+chunk).slice(-16000);const match=output.match(expression);if(match)finish(null,match[1]);});
      child.on('error',error=>finish(error));child.on('exit',()=>finish(Error('Startup exited: '+output.slice(-1500))));
    });
  }
  function send(method,params={},sessionId) {
    const id=++sequence;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{pending.delete(id);const page=pages.get(sessionId);reject(Error(method+' exceeded 20 seconds: '+JSON.stringify({sessionId,page:page?.label,lastEvents:report.timeline.filter(row=>row.sessionId===sessionId).slice(-12)})));},20000);
      pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
    });
  }
  async function page(context,label) {
    const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId:context});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    const p={context,label,targetId,sessionId,retired:false};pages.set(sessionId,p);
    p.cmd=(method,params)=>send(method,params,sessionId);
    p.evaluate=async(expression,command=expression.slice(0,100))=>{
      const item={id:++commandSequence,tab:label,sessionId,targetId,command,startMs:Date.now()};report.commands.push(item);
      try {
        const response=await p.cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
        if(response.exceptionDetails)throw Error(response.exceptionDetails.exception?.description||response.exceptionDetails.text);
        item.endMs=Date.now();item.status='fulfilled';return response.result.value;
      } catch(error){item.endMs=Date.now();item.status='rejected';item.error=String(error);throw error;}
    };
    p.until=async(expression,label)=>{
      const start=Date.now();let last;
      while(Date.now()-start<20000){last=await p.evaluate(expression,label);if(last)return {elapsedMs:Date.now()-start};await delay(80);}
      throw Error(label+' timed out: '+JSON.stringify({tab:p.label,elapsedMs:Date.now()-start,last,lastEvents:report.timeline.filter(row=>row.sessionId===sessionId).slice(-12)}));
    };
    await p.cmd('Runtime.enable');await p.cmd('Page.enable');
    await p.cmd('Runtime.addBinding',{name:'__storageDiagnosticEvent'});
    await p.cmd('Emulation.setDeviceMetricsOverride',{width:640,height:480,deviceScaleFactor:1,mobile:false});
    await p.cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await p.cmd('Page.addScriptToEvaluateOnNewDocument',{source:`(${installStorageObserver.toString()})(${JSON.stringify(label)},${JSON.stringify(KEY)},${JSON.stringify(SENTINEL)})`});
    await p.cmd('Page.navigate',{url:server.endpoint+'licences.html'});
    await send('Target.activateTarget',{targetId});await p.cmd('Page.bringToFront');
    await p.until("document.readyState==='complete'",'Document ready');
    await p.evaluate(`(async()=>{window.storeModule=await import('./learning-state.mjs');window.catalog=await import('./learning-catalog.mjs');window.fixture=id=>({complete:true,lesson:catalog.lessonById(id),edited:{sourceSha256:'a'.repeat(64),binarySha256:'b'.repeat(64)}});window.savedIds=()=>storeModule.parseLearningProgress(localStorage.getItem(storeModule.LEARNING_STORAGE_KEY)).records.map(record=>record.id).sort();window.operations={};window.watchOperation=(name,work)=>{__storageDiagnostic.operation=name;__storageDiagnostic.log('fixture.operation.start',{name});let promise;try{promise=work()}catch(error){__storageDiagnostic.log('fixture.operation.throw',{name,error:String(error)});throw error}window.operations[name]=promise;promise.then(value=>__storageDiagnostic.log('fixture.promise.fulfilled',{name,records:value?.records?.map(record=>record.id),value}),error=>__storageDiagnostic.log('fixture.promise.rejected',{name,error:String(error)}));return true};return !!navigator.locks?.request})()`,'Import production modules and install fixtures').then(value=>assert(value,'Actual browser Web Locks required'));
    return p;
  }
  async function snapshot(p,label) {
    const value=await p.evaluate(`(()=>{__storageDiagnostic.operation=${JSON.stringify('snapshot:'+label)};__storageDiagnostic.log('fixture.snapshot.start');const raw=localStorage.getItem(${JSON.stringify(KEY)});let ids,error;try{ids=storeModule.parseLearningProgress(raw).records.map(record=>record.id).sort()}catch(e){error=String(e)}const sentinel=localStorage.getItem(${JSON.stringify(SENTINEL)});return {raw,ids,error,sentinel,wallMs:Date.now(),now:performance.now(),visibility:document.visibilityState,sequence:__storageDiagnostic.sequence,dropped:__storageDiagnostic.dropped}})()`,'Snapshot '+label);
    return {label,tab:p.label,sessionId:p.sessionId,targetId:p.targetId,context:p.context,...value};
  }
  async function retire(p) {
    if(p.retired)return;
    // Copy retained rows before retirement, independently of binding arrival.
    p.harvest=await p.evaluate('({rows:__storageDiagnostic.rows,dropped:__storageDiagnostic.dropped})','Harvest before target retirement');
    assert.equal(p.harvest.dropped,0,'Diagnostic rows were not dropped');
    assert.equal((await send('Target.closeTarget',{targetId:p.targetId})).success,true,'Target closed');p.retired=true;
  }
  const expect=(stage,label,actual,expected)=>{const check={label,...compareObservation(actual,expected)};stage.assertions.push(check);return check.passed;};
  const startOperation=(p,name,code)=>p.evaluate(`watchOperation(${JSON.stringify(name)},()=>${code})`,'Start '+name);
  const settle=(p,name)=>p.evaluate(`operations[${JSON.stringify(name)}].then(value=>({fulfilled:true,records:value?.records?.map(record=>record.id).sort(),value}),error=>({fulfilled:false,error:String(error)}))`,'Await '+name);
  async function hold(a,tag) {
    await a.evaluate(`__storageDiagnostic.operation=${JSON.stringify(tag+':hold')};window.lockHeld=false;window.heldLock=navigator.locks.request(storeModule.LEARNING_STORAGE_KEY,{mode:'exclusive'},()=>{window.lockHeld=true;return new Promise(resolve=>window.releaseLock=resolve)});true`,'Request fixture hold '+tag);
    await a.until('window.lockHeld','Fixture exclusive hold acquired');
  }
  async function queued(a,count) {
    await a.until(`navigator.locks.query().then(query=>{__storageDiagnostic.log('fixture.lock.query',{held:query.held,pending:query.pending});return query.pending.filter(lock=>lock.name===storeModule.LEARNING_STORAGE_KEY).length===${count}})`,'Exactly '+count+' requests queued');
  }
  async function release(a,tag) {
    await a.evaluate(`__storageDiagnostic.log('fixture.hold.release-requested',{tag:${JSON.stringify(tag)}});releaseLock();true`,'Release fixture hold '+tag);
  }
  async function observations(context,originals,stage) {
    // First assertion is already recorded. These are evidence, never retries.
    stage.observations.push(...await Promise.all(originals.map(p=>snapshot(p,stage.name+':immediate'))));
    const fresh=await page(context,stage.name+':fresh');
    stage.observations.push(await snapshot(fresh,stage.name+':fresh-same-context'));
    await delay(1000); // Fixed diagnostic sampling interval, not a pass predicate.
    stage.observations.push(...await Promise.all([...originals,fresh].map(p=>snapshot(p,stage.name+':later-1000ms'))));
    await retire(fresh);
  }
  async function serializedSaves(a,b,stage) {
    await hold(a,stage.name);
    await startOperation(a,stage.name+':saveA',"storeModule.saveLearningCompletion(localStorage,fixture('ghost-position'))");await queued(a,1);
    await startOperation(b,stage.name+':saveB',"storeModule.saveLearningCompletion(localStorage,fixture('nes-palette'))");await queued(a,2);
    expect(stage,'No write while held',await a.evaluate('localStorage.getItem(storeModule.LEARNING_STORAGE_KEY)','Original held read'),null);
    await release(a,stage.name);
    stage.promiseResults.push({tab:a.label,name:'saveA',...await settle(a,stage.name+':saveA')},{tab:b.label,name:'saveB',...await settle(b,stage.name+':saveB')});
    expect(stage,'Original immediate A reader after both saves',await a.evaluate('savedIds()','Original serialized saves assertion'),['ghost-position','nes-palette']);
  }
  async function staleClear(a,b,stage) {
    await a.evaluate('window.clearBaseline=localStorage.getItem(storeModule.LEARNING_STORAGE_KEY)','Capture original clear baseline');await hold(a,stage.name);
    await startOperation(b,stage.name+':saveC',"storeModule.saveLearningCompletion(localStorage,fixture('ghost-height'))");await queued(a,1);
    await startOperation(a,stage.name+':staleClear','storeModule.clearLearningProgress(localStorage,clearBaseline)');await queued(a,2);
    await release(a,stage.name);
    stage.promiseResults.push({tab:b.label,name:'saveC',...await settle(b,stage.name+':saveC')});
    const cleared=await settle(a,stage.name+':staleClear');stage.promiseResults.push({tab:a.label,name:'staleClear',...cleared});
    expect(stage,'Original stale-baseline clear refuses unseen save',!cleared.fulfilled&&/changed in another tab/.test(cleared.error),true);
    expect(stage,'Original immediate A reader preserves all three',await a.evaluate('savedIds()','Original stale clear assertion'),['ghost-height','ghost-position','nes-palette']);
  }
  async function clearThenSave(a,b,stage) {
    await a.evaluate('window.clearBaseline=localStorage.getItem(storeModule.LEARNING_STORAGE_KEY)','Capture original clear baseline');await hold(a,stage.name);
    await startOperation(a,stage.name+':goodClear','storeModule.clearLearningProgress(localStorage,clearBaseline)');await queued(a,1);
    await startOperation(b,stage.name+':afterClear',"storeModule.saveLearningCompletion(localStorage,fixture('nes-palette'))");await queued(a,2);
    await release(a,stage.name);
    stage.promiseResults.push({tab:a.label,name:'goodClear',...await settle(a,stage.name+':goodClear')},{tab:b.label,name:'afterClear',...await settle(b,stage.name+':afterClear')});
    expect(stage,'Original immediate A reader after clear then save',await a.evaluate('savedIds()','Original clear then save assertion'),['nes-palette']);
    expect(stage,'Unrelated storage survives',await a.evaluate(`localStorage.getItem(${JSON.stringify(SENTINEL)})`,'Source sentinel'), 'unchanged');
  }
  async function runScenario(name,plans,seed=[]) {
    const linked=plans.length>1;
    const scenario={name,status:'running',stages:[],setup:[],observations:[],retirement:[],pages:[],sampling:linked?'Original linked phase ordering; no extra reads, fresh pages or sampling delays between stages. Later stages after a retained failure are exploratory continuation.':'Independent single phase; immediate, fresh and later snapshots follow its original assertions.'};report.scenarios.push(scenario);
    const {browserContextId:context}=await send('Target.createBrowserContext');contexts.add(context);scenario.context=context;
    let a,b;
    try {
      a=await page(context,name+':A');
      if(!seed.length)b=await page(context,name+':B');
      await a.evaluate(`localStorage.setItem(${JSON.stringify(SENTINEL)},'unchanged')`,'Create temporary source sentinel');
      for(const id of seed){await startOperation(a,'seed:'+id,`storeModule.saveLearningCompletion(localStorage,fixture(${JSON.stringify(id)}))`);const outcome=await settle(a,'seed:'+id);assert(outcome.fulfilled,'Seed must succeed');scenario.setup.push(outcome);}
      if(seed.length)b=await page(context,name+':B');
      if(seed.length){
        // Seed is finished before B opens; verify and deliberately warm both
        // views before the independent race. This is an explicit precondition,
        // not a repaired result or retry of the earlier original sequence.
        scenario.setup.push(...await Promise.all([snapshot(a,'seed-precondition'),snapshot(b,'seed-precondition')]));
        for(const view of scenario.setup.filter(x=>x.ids))assert.deepEqual(view.ids,[...seed].sort(),'Fresh seeded views must agree before the fixture starts');
      }
      for(const [stageName,run] of plans) {
        const stage={name:name+':'+stageName,status:'running',assertions:[],promiseResults:[],observations:[],exploratoryContinuation:scenario.stages.some(prior=>prior.status==='failed')};scenario.stages.push(stage);
        try {await run(a,b,stage);}
        catch(error){stage.error=String(error.stack||error);stage.unreached='Some fixture operations were not reached. No retry.';}
        // Original linked stages must not be warmed or delayed by diagnostic
        // readers between phases. Single-phase scenarios sample immediately.
        if(!linked)try {await observations(context,[a,b],stage);}catch(error){stage.observationError=String(error.stack||error);}
        const allowedRejection=stageName==='stale-clear'?'staleClear':null;
        for(const outcome of stage.promiseResults)if(outcome.name!==allowedRejection)expect(stage,outcome.name+' production promise fulfills',outcome.fulfilled,true);
        stage.status=stage.error||stage.observationError||stage.assertions.some(check=>!check.passed)?'failed':'passed';
        console.log('COUNCIL_STORAGE_DIAGNOSTIC_PHASE='+JSON.stringify({scenario:name,stage:stage.name,status:stage.status,assertions:stage.assertions}));
        if(stage.error){scenario.unreached='Remaining linked stages skipped after operational error. Independent fresh-context scenarios still run.';break;}
      }
      if(linked)try {await observations(context,[a,b],scenario);}catch(error){scenario.observationError=String(error.stack||error);}
    } catch(error){scenario.error=String(error.stack||error);}
    finally {
      try {
        // Close every original and intermediate reader. Keep the SAME browser
        // context alive, then create a new same-origin page over its storage.
        for(const p of [...pages.values()].filter(p=>p.context===context&&!p.retired))await retire(p);
        const final=await page(context,name+':post-retirement');
        scenario.retirement.push(await snapshot(final,'after-all-prior-tabs-retired'));
        await delay(1000);scenario.retirement.push(await snapshot(final,'post-retirement-later-1000ms'));
        await retire(final);
      } catch(error){scenario.retirementError=String(error.stack||error);}
      scenario.pages=[...pages.values()].filter(p=>p.context===context).map(p=>({label:p.label,sessionId:p.sessionId,targetId:p.targetId,retired:p.retired,harvest:p.harvest}));
      try {await send('Target.disposeBrowserContext',{browserContextId:context});contexts.delete(context);}catch(error){scenario.cleanupError=String(error);throw error;}
      scenario.status=scenario.error||scenario.observationError||scenario.retirementError||scenario.stages.some(stage=>stage.status!=='passed')?'failed':'passed';
    }
  }
  try {
    const executable=execFileSync('bash',['-lc','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
    report.browser=execFileSync(executable,['--version'],{encoding:'utf8'}).trim();
    server=spawn('python3',['-u',join(repo,'vintage-workbench-ui/serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});
    server.endpoint=await ready(server,'stdout',/(http:\/\/127\.0\.0\.1:\d+\/)/);
    chrome=spawn(executable,[...FLAGS,'--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
    ws=new WebSocket(await ready(chrome,'stderr',/DevTools listening on (ws:\/\/\S+)/));
    await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
    ws.addEventListener('message',event=>{
      const value=JSON.parse(event.data);
      if(value.id){const item=pending.get(value.id);if(!item)return;pending.delete(value.id);clearTimeout(item.timer);value.error?item.reject(Error(value.error.message)):item.resolve(value.result);}
      else if(value.method==='Runtime.bindingCalled'&&value.params.name==='__storageDiagnosticEvent'){
        if(report.timeline.length<6000)try{report.timeline.push({...JSON.parse(value.params.payload),sessionId:value.sessionId,targetId:pages.get(value.sessionId)?.targetId,receivedAtMs:Date.now()});}catch(error){report.errors.push({kind:'binding-parse',error:String(error)});}
        else if(!report.timelineTruncated){report.timelineTruncated=true;report.errors.push({kind:'timeline-cap',error:'Timeline exceeded 6000 events'});}
      } else if(value.method==='Runtime.exceptionThrown'&&report.errors.length<40)report.errors.push({sessionId:value.sessionId,targetId:pages.get(value.sessionId)?.targetId,tab:pages.get(value.sessionId)?.label,error:value.params.exceptionDetails.exception?.description||value.params.exceptionDetails.text});
    });
    await runScenario('original-linked-sequence',[['serialized-saves',serializedSaves],['stale-clear',staleClear],['clear-then-save',clearThenSave]]);
    await runScenario('independent-serialized-saves',[['serialized-saves',serializedSaves]]);
    await runScenario('independent-stale-clear',[['stale-clear',staleClear]],['ghost-position','nes-palette']);
    await runScenario('independent-clear-then-save',[['clear-then-save',clearThenSave]],['ghost-position','nes-palette','ghost-height']);
    report.finalIdentity=checkIdentity();
    for(const [name,hash] of Object.entries(sourceHashes))assert.equal(digest(readFileSync(join(repo,'vintage-workbench-ui/src',name))),hash,'Source stayed unchanged');
    report.status=report.errors.length||report.scenarios.some(s=>s.status!=='passed')?'failed':'observed-no-failure';
    report.executionStatus=report.errors.length||report.scenarios.some(s=>s.error||s.observationError||s.retirementError||s.stages.some(stage=>stage.error||stage.observationError))?'completed-with-operational-errors':'completed';
    report.reproductionStatus=report.scenarios.some(s=>s.stages.some(stage=>stage.assertions.some(check=>!check.passed)))?'one-or-more-original-expectations-failed':'no-original-expectation-failure-observed';
    report.interpretation='Original expected-vs-actual failures are never overwritten by later snapshots. A clean diagnostic run cannot retroactively pass run 42914966218. Compare actual locked get/set/remove, operation results, events and fresh views before classifying stale readers versus lost writes.';
    if(report.status==='failed')process.exitCode=1;
  } catch(error){report.status='failed';report.executionStatus='incomplete';report.error=String(error.stack||error);process.exitCode=1;}
  finally {
    clearTimeout(hard);
    if(!reportWritten)emit();
    ws?.close();chrome?.kill();server?.kill();
    for(const item of pending.values()){clearTimeout(item.timer);item.reject(Error('Browser closed'));}pending.clear();
    await delay(300);rmSync(profile,{recursive:true,force:true});
  }
  return report;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main(process.argv[2]);
