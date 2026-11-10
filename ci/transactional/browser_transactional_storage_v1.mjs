// Genuine Chrome IndexedDB acceptance. No installs, external writes or product edits.
// COUNCIL_CANDIDATE_COMMIT=<full> COUNCIL_CANDIDATE_TREE=<full> node <script> <complete repo>
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export const LEARNING_COUNT=20,PROJECT_REPEATS=3;
const DB='second-life-documents',STORE='documents',LEARNING='second-life.learning.v1',PROJECT='second-life.project-disks.v1';
const FLAGS=['--headless','--no-first-run','--no-default-browser-check','--remote-debugging-port=0'];
const PINNED_SOURCE={"document-storage.mjs":"e01fd31a380125e4b0c7eecfc9c639517e40f9ac8653852f771edbc1b1029ad5","learning-state.mjs":"76bc0fc21f00caadcc0f1f09ae19ca39bf353d3b9679a60e49db8f97afdcdf52","learning-catalog.mjs":"26523f2a7eb9cc65cf4b82206e5f6e060842b396f037dd6ab6f47a31d7b858ad","project-storage.mjs":"0fee7872ce26d885513ba985aca56e5f544b2d5a4842bbfc8704ae8c4023e6a2","project-state.js":"b58551f404a29d6fb5c1a0bce0bf5b458655ed37d3621c22b25022ae210d88b5"}; // Filled only after independent source review and freeze.
const SOURCE_FILES=['document-storage.mjs','learning-state.mjs','learning-catalog.mjs','project-storage.mjs','project-state.js'];
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const digest=value=>createHash('sha256').update(value).digest('hex');
export function compare(actual,expected){try{assert.deepEqual(actual,expected);return {passed:true,actual,expected};}catch(error){return {passed:false,actual,expected,error:error.message};}}

// Forward the exact transaction object, receiver and args. These listeners add
// no requests to a production transaction and never resolve its promises.
export function installTransactionObserver(){
  const state=window.txEvidence={next:0,rows:[]};
  const native=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(...args){
    const tx=Reflect.apply(native,this,args);
    if(this.name==='second-life-documents'){
      const row={id:++state.next,operation:window.txOperation??null,mode:tx.mode,stores:Array.from(tx.objectStoreNames),state:'pending',createdAt:performance.now()};state.rows.push(row);
      tx.addEventListener('complete',()=>{row.state='complete';row.finishedAt=performance.now();},{once:true});
      tx.addEventListener('abort',()=>{row.state='aborted';row.error=tx.error?.name??null;row.finishedAt=performance.now();},{once:true});
    }
    return tx;
  };
}

// All request loops here belong to the explicit fixture barrier, never to a
// production callback. Actual IDB serializes later transactions behind it.
export function installFixtureHelpers(){
  window.openRaw=()=>new Promise((resolve,reject)=>{const request=indexedDB.open('second-life-documents',1);request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('documents'))request.result.createObjectStore('documents',{keyPath:'id'});};request.onerror=()=>reject(request.error);request.onsuccess=()=>resolve(request.result);});
  window.rawRead=async id=>{const db=await openRaw();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('documents','readonly');let value;tx.objectStore('documents').get(id).onsuccess=event=>{value=event.target.result??null;};tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error);});}finally{db.close();}};
  window.rawPut=async value=>{const db=await openRaw();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('documents','readwrite');tx.objectStore('documents').put(value);tx.oncomplete=()=>resolve(true);tx.onabort=()=>reject(tx.error);});}finally{db.close();}};
  window.holdNative=async id=>{
    const db=await openRaw();window.txOperation='fixture-barrier';
    const tx=db.transaction('documents','readwrite'),store=tx.objectStore('documents');
    const barrier=window.barrier={active:true,started:false,initial:null,requests:0,committed:false,aborted:false};
    barrier.done=new Promise((resolve,reject)=>{tx.oncomplete=()=>{barrier.committed=true;db.close();resolve(true);};tx.onabort=()=>{barrier.aborted=true;db.close();reject(tx.error);};});
    barrier.done.catch(()=>{});barrier.release=()=>{barrier.active=false;};barrier.abort=()=>{barrier.active=false;tx.abort();};
    const next=()=>{const request=store.get(id);request.onsuccess=()=>{if(!barrier.started){barrier.initial=request.result??null;barrier.started=true;}barrier.requests++;if(barrier.active)next();};};next();return true;
  };
  window.ops={};
  window.startOperation=(name,work)=>{
    window.txOperation=name;const op=ops[name]={settled:false};
    let promise;try{promise=work();}catch(error){promise=Promise.reject(error);}
    op.promise=promise.then(value=>({fulfilled:true,value}),error=>({fulfilled:false,error:String(error),code:error.code??null})).then(result=>{
      op.settled=true;op.result={...result,transactionStates:window.txEvidence?.rows.filter(row=>row.operation===name).map(row=>({...row}))??null};if(window.txOperation===name)window.txOperation=null;return op.result;
    });return true;
  };
  window.abortAfterNextPut=()=>{
    const original=IDBObjectStore.prototype.put;window.abortEvidence={requestSucceeded:false,transactionAborted:false};
    IDBObjectStore.prototype.put=function(...args){
      const request=Reflect.apply(original,this,args);
      if(this.name==='documents'){
        IDBObjectStore.prototype.put=original;const tx=this.transaction;
        tx.addEventListener('abort',()=>{abortEvidence.transactionAborted=true;},{once:true});
        request.addEventListener('success',()=>{abortEvidence.requestSucceeded=true;tx.abort();},{once:true});
      }
      return request;
    };
  };
}
export const SETUP=`(async()=>{
  window.lm=await import('./learning-state.mjs');window.catalog=await import('./learning-catalog.mjs');window.pm=await import('./project-storage.mjs');window.ps=await import('./project-state.js');
  window.learning=lm.createLearningStorage({storage:localStorage});window.projects=pm.createProjectStorage({storage:localStorage});
  window.fixture=id=>({complete:true,lesson:catalog.lessonById(id),edited:{sourceSha256:'a'.repeat(64),binarySha256:'b'.repeat(64)}});
  window.projectFixture=(name,source)=>({...ps.createProject('gameboy',source),name});
  return typeof indexedDB?.open==='function';
})()`;

export async function main(repoArgument){
  assert(repoArgument&&process.argv.length===3,'Supply complete exact candidate repository');assert(Number(process.versions.node.split('.')[0])>=22&&typeof WebSocket==='function','Preinstalled Node22+ required');
  const repo=resolve(repoArgument),commit=process.env.COUNCIL_CANDIDATE_COMMIT,tree=process.env.COUNCIL_CANDIDATE_TREE;
  assert(/^[a-f0-9]{40}$/.test(commit||'')&&/^[a-f0-9]{40}$/.test(tree||''),'Exact reviewed immutable commit/tree required');
  const checkIdentity=()=>{const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();assert.equal(git('rev-parse','HEAD'),commit);assert.equal(git('rev-parse','HEAD^{tree}'),tree);assert.equal(git('status','--porcelain','--untracked-files=no'),'');};checkIdentity();
  assert.equal(Object.keys(PINNED_SOURCE).length,SOURCE_FILES.length,'Unfrozen acceptance: reviewed source hashes missing');
  const sourceHashes=Object.fromEntries(SOURCE_FILES.map(name=>[name,digest(readFileSync(join(repo,'vintage-workbench-ui/src',name)))]));for(const [name,hash] of Object.entries(PINNED_SOURCE))assert.equal(sourceHashes[name],hash,name+' reviewed source');
  const names=[...Array.from({length:LEARNING_COUNT},(_,n)=>({name:'learning-'+(n+1),kind:'learning',instrumented:true})),...['distinct-project','stale-project'].flatMap(kind=>Array.from({length:PROJECT_REPEATS},(_,n)=>({name:kind+'-'+(n+1),kind,instrumented:true}))),{name:'uninstrumented-learning',kind:'uninstrumented-learning',instrumented:false},{name:'uninstrumented-project',kind:'uninstrumented-project',instrumented:false},...['migration-old-client','corrupt-legacy-learning','corrupt-legacy-project','corrupt-current-learning','corrupt-current-project','abort-learning','abort-project','abort-migration','unavailable-capability','future-version','generation-reset','recovery-history-limit'].map(kind=>({name:kind,kind,instrumented:true}))];
  const report={revision:'transactional-storage-v1',status:'running',identity:{commit,tree},sourceHashes,scope:'Actual Chrome IndexedDB and unmodified production modules. Fixed contention schedules, uninstrumented merges and isolated fault/boundary fixtures. No physical-disk durability or old-client reconciliation claim.',priorFailureRuns:['42914966218','42921042372'],limits:{hardMs:480000,operationMs:20000},flags:[...FLAGS,'--user-data-dir=<fresh temporary profile>','about:blank'],scenarios:names.map(x=>({...x,status:'not-started',assertions:[],operations:[],views:[]})),commands:[],errors:[]};
  const profile=mkdtempSync(join(tmpdir(),'second-life-idb-acceptance-')),pending=new Map(),pages=new Map();let chrome,server,ws,sequence=0;
  const emit=()=>console.log('COUNCIL_TRANSACTIONAL_STORAGE_REPORT='+JSON.stringify(report));
  const hard=setTimeout(()=>{report.status='failed';report.error='Hard eight-minute deadline; unrun scenarios remain not-started.';emit();ws?.close();chrome?.kill();server?.kill();process.exit(1);},480000);
  function ready(child,stream,re){return new Promise((resolve,reject)=>{let output='',done=false;const end=(error,value)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(value);};const timer=setTimeout(()=>end(Error('Startup deadline '+output.slice(-1000))),20000);child[stream].on('data',part=>{output=(output+part).slice(-16000);const match=output.match(re);if(match)end(null,match[1]);});child.on('error',error=>end(error));child.on('exit',()=>end(Error('Startup exited '+output.slice(-1000))));});}
  function send(method,params={},sessionId){const id=++sequence;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+' deadline '+JSON.stringify({sessionId,page:pages.get(sessionId)?.label,lastCommands:report.commands.filter(x=>x.sessionId===sessionId).slice(-5)})));},20000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
  async function page(context,label,instrumented=true){
    const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId:context}),{sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});const p={context,label,targetId,sessionId,instrumented,retired:false};pages.set(sessionId,p);p.cmd=(method,params)=>send(method,params,sessionId);
    p.eval=async(expression,action=expression.slice(0,100))=>{const row={sessionId,targetId,label,action,start:Date.now()};report.commands.push(row);try{const result=await p.cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);row.status='fulfilled';row.end=Date.now();return result.result.value;}catch(error){row.status='rejected';row.end=Date.now();row.error=String(error);throw error;}};
    p.until=async(expression,label)=>{const start=Date.now();while(Date.now()-start<20000){if(await p.eval(expression,label))return;await delay(80);}throw Error(label+' timed out for '+p.label);};
    await p.cmd('Page.enable');await p.cmd('Runtime.enable');await p.cmd('Emulation.setDeviceMetricsOverride',{width:640,height:480,deviceScaleFactor:1,mobile:false});await p.cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await p.cmd('Page.navigate',{url:server.endpoint+'licences.html'});await send('Target.activateTarget',{targetId});await p.cmd('Page.bringToFront');await p.until("document.readyState==='complete'",'Document ready');
    if(instrumented)await p.eval(`(${installTransactionObserver.toString()})()`,'Install forwarding native transaction lifecycle observer');
    await p.eval(`(${installFixtureHelpers.toString()})()`,'Define real IndexedDB fixture helpers');assert(await p.eval(SETUP,'Import actual production modules'));return p;
  }
  const check=(r,label,actual,expected)=>{const value={label,...compare(actual,expected)};r.assertions.push(value);return value.passed;};
  const operation=async(p,name,expression)=>p.eval(`startOperation(${JSON.stringify(name)},()=>${expression})`,'Start '+name);
  async function outcome(p,name,r,expectedSuccess=true){const value=await p.eval(`ops[${JSON.stringify(name)}].promise`,'Await '+name);r.operations.push({tab:p.label,name,...value});check(r,name+' outcome',value.fulfilled,expectedSuccess);if(p.instrumented){check(r,name+' has genuine transaction',value.transactionStates?.length>0,true);check(r,name+' promise follows transaction terminal event',value.transactionStates?.every(tx=>tx.state===(expectedSuccess?'complete':'aborted')),true);}return value;}
  const queued=async(p,name)=>p.until(`txEvidence.rows.some(row=>row.operation===${JSON.stringify(name)}&&row.state==='pending')`,'Actual native transaction created for '+name);
  async function barrier(a,id,r){await a.eval(`holdNative(${JSON.stringify(id)})`,'Start actual readwrite barrier');await a.until('barrier.started','Native barrier active');r.barrierInitials??=[];r.barrierInitials.push(await a.eval('barrier.initial','Read barrier own initial snapshot'));}
  async function releaseBarrier(a,ops,r){for(const [p,name] of ops)check(r,name+' remains pending behind real write transaction',await p.eval(`ops[${JSON.stringify(name)}].settled`,'Check pending '+name),false);await a.eval('barrier.release();barrier.done','Commit fixture barrier');}
  const learningIds=snapshot=>snapshot.progress.records.map(x=>x.id).sort();
  const projectSummary=projects=>projects.map(({machineId,name,source,input})=>({machineId,name,source,input})).sort((a,b)=>a.name.localeCompare(b.name));
  async function readLearning(p,r,label,expected){const snapshot=await p.eval('learning.read()',label);check(r,label,learningIds(snapshot),expected);return snapshot;}
  async function runLearning(a,b,r){
    check(r,'Empty A initialization',learningIds(await a.eval('learning.read()')),[]);check(r,'Empty B initialization',learningIds(await b.eval('learning.read()')),[]);
    await barrier(a,LEARNING,r);check(r,'Barrier initially has no learning records',r.barrierInitials.at(-1).value,{version:1,records:[]});
    await operation(a,'saveA',"learning.save(fixture('ghost-position'))");await queued(a,'saveA');await operation(b,'saveB',"learning.save(fixture('nes-palette'))");await queued(b,'saveB');await releaseBarrier(a,[[a,'saveA'],[b,'saveB']],r);
    const one=await outcome(a,'saveA',r),two=await outcome(b,'saveB',r);check(r,'First save returns one completion',learningIds(one.value),['ghost-position']);check(r,'Second save returns both',learningIds(two.value),['ghost-position','nes-palette']);
    await readLearning(a,r,'A immediately sees committed pair',['ghost-position','nes-palette']);await a.eval('learning.read().then(value=>window.confirmed=value)','Capture authoritative clear revision');
    await barrier(a,LEARNING,r);await operation(b,'saveC',"learning.save(fixture('ghost-height'))");await queued(b,'saveC');await operation(a,'staleClear','learning.clear(confirmed)');await queued(a,'staleClear');await releaseBarrier(a,[[b,'saveC'],[a,'staleClear']],r);
    await outcome(b,'saveC',r);const stale=await outcome(a,'staleClear',r,false);check(r,'Stale clear conflict code',stale.code,'CONFLICT');await readLearning(a,r,'Stale clear preserves all',['ghost-height','ghost-position','nes-palette']);
    await a.eval('learning.read().then(value=>window.confirmed=value)','Capture current clear revision');await barrier(a,LEARNING,r);await operation(a,'clear','learning.clear(confirmed)');await queued(a,'clear');await operation(b,'laterSave',"learning.save(fixture('nes-palette'))");await queued(b,'laterSave');await releaseBarrier(a,[[a,'clear'],[b,'laterSave']],r);
    const cleared=await outcome(a,'clear',r),later=await outcome(b,'laterSave',r);check(r,'Committed clear returns empty',learningIds(cleared.value),[]);check(r,'Later committed save cannot resurrect',learningIds(later.value),['nes-palette']);await readLearning(a,r,'A immediately sees only later save',['nes-palette']);r.expectedLearning=later.value;
  }
  async function runProject(a,b,r,stale){
    if(stale){const seed=await a.eval("projects.save(projectFixture('Shared','; seed'))",'Seed project');await a.eval(`projects.rememberLoaded(${JSON.stringify(seed)});true`);const loaded=await b.eval('projects.read()');check(r,'B loads exact seed',loaded,[seed]);await b.eval(`projects.rememberLoaded(${JSON.stringify(seed)});true`);}else{check(r,'A empty projects',await a.eval('projects.read()'),[]);check(r,'B empty projects',await b.eval('projects.read()'),[]);}
    const nameA=stale?'Shared':'Diagnostic A',nameB=stale?'Shared':'Diagnostic B',sourceA=stale?'; newer A':'; diagnostic A',sourceB=stale?'; stale B':'; diagnostic B';
    await barrier(a,PROJECT,r);await operation(a,'projectA',`projects.save(projectFixture(${JSON.stringify(nameA)},${JSON.stringify(sourceA)}))`);await queued(a,'projectA');await operation(b,'projectB',`projects.save(projectFixture(${JSON.stringify(nameB)},${JSON.stringify(sourceB)}))`);await queued(b,'projectB');await releaseBarrier(a,[[a,'projectA'],[b,'projectB']],r);
    const first=await outcome(a,'projectA',r),second=await outcome(b,'projectB',r,!stale);check(r,'A saved source',first.value?.source,sourceA);if(stale)check(r,'Stale project conflicts',second.code,'CONFLICT');else check(r,'B saved source',second.value?.source,sourceB);
    r.expectedProjects=stale?[first.value]:[first.value,second.value].sort((a,b)=>a.name.localeCompare(b.name));check(r,'Immediate project read preserves expected exact documents',(await a.eval('projects.read()')).sort((a,b)=>a.name.localeCompare(b.name)),r.expectedProjects);
  }
  async function terminal(context,a,b,r){
    const capture=async(p,label)=>{const value={label,tab:p.label,learning:await p.eval('learning.read()'),projects:await p.eval('projects.read()'),legacyLearning:await p.eval(`localStorage.getItem(${JSON.stringify(LEARNING)})`),legacyProjects:await p.eval(`localStorage.getItem(${JSON.stringify(PROJECT)})`),sentinel:await p.eval("localStorage.getItem('council-source-sentinel')")};r.views.push(value);if(r.expectedLearning)check(r,label+' exact learning snapshot',value.learning,r.expectedLearning);if(r.expectedProjects)check(r,label+' exact project documents',value.projects.sort((a,b)=>a.name.localeCompare(b.name)),r.expectedProjects);check(r,label+' unrelated storage untouched',value.sentinel,'unchanged');return value;};
    await capture(a,'original A');await capture(b,'original B');const fresh=await page(context,r.name+':fresh',r.instrumented);await capture(fresh,'fresh same context');
    for(const p of [...pages.values()].filter(p=>p.context===context&&!p.retired)){p.txRows=await p.eval('window.txEvidence?.rows??null','Retain lifecycle evidence before closing original tab');await p.eval('learning.close();projects.close();true','Close production connections');await send('Target.closeTarget',{targetId:p.targetId});p.retired=true;}
    const reopened=await page(context,r.name+':reopened',r.instrumented);await capture(reopened,'after all prior connections/tabs retired');
  }
  async function boundary(a,b,r){
    const learningRecord=await a.eval("({id:'ghost-position',revision:catalog.lessonById('ghost-position').revision,completedAt:'2026-11-10T00:00:00.000Z',sourceSha256:'a'.repeat(64),binarySha256:'b'.repeat(64)})");
    const legacyLearning=JSON.stringify({version:1,records:[learningRecord]}),legacyProjects=await a.eval("JSON.stringify([projectFixture('Legacy project','; retained source')])");
    const failure=async(p,expression,label)=>{const value=await p.eval(`(async()=>{try{return {fulfilled:true,value:await (${expression})}}catch(error){return {fulfilled:false,error:String(error),code:error.code??null}}})()`,label);r.operations.push({name:label,...value});check(r,label+' rejects safely',value.fulfilled,false);return value;};
    const seedLegacy=async()=>{await a.eval(`localStorage.setItem(${JSON.stringify(LEARNING)},${JSON.stringify(legacyLearning)});localStorage.setItem(${JSON.stringify(PROJECT)},${JSON.stringify(legacyProjects)});true`,'Seed valid synthetic legacy bytes');};
    if(r.kind==='migration-old-client'){
      await seedLegacy();const initialLearning=await a.eval('learning.read()'),projects=await a.eval('projects.read()');check(r,'Legacy learning migrated',initialLearning.progress,JSON.parse(legacyLearning));check(r,'Learning reports retained backup',initialLearning.legacyBackupRetained,true);check(r,'Legacy projects migrated',projects,JSON.parse(legacyProjects));check(r,'Project reports retained backup',await a.eval('projects.getRecoveryInfo().legacyBackupRetained'),true);
      const initialL=await a.eval(`rawRead(${JSON.stringify(LEARNING)})`),initialP=await a.eval(`rawRead(${JSON.stringify(PROJECT)})`);check(r,'Learning envelope retains exact original bytes',initialL.legacyRaw,legacyLearning);check(r,'Project envelope retains exact original bytes',initialP.legacyRaw,legacyProjects);
      const cleared=await a.eval('learning.read().then(snapshot=>learning.clear(snapshot))');
      const lateLearning1=JSON.stringify({version:1,records:[{...learningRecord,id:'ghost-height'}]}),lateLearning2=JSON.stringify({version:1,records:[{...learningRecord,id:'nes-palette'}]});
      const lateProjects=await b.eval("JSON.stringify([projectFixture('Legacy project','; OLD CLIENT replacement')])");
      // The tab which actually writes legacy bytes must observe its own write.
      // Do not poll another renderer cache to force the legacy warning to pass.
      await b.eval(`localStorage.setItem(${JSON.stringify(LEARNING)},${JSON.stringify(lateLearning1)});localStorage.setItem(${JSON.stringify(PROJECT)},${JSON.stringify(lateProjects)});true`,'Actual older-client writes to the retained legacy backend');
      const observed=await b.eval('learning.read()');check(r,'Observed old learning change is flagged',observed.legacyChanged,true);check(r,'Old learning write never reimports',observed.progress,cleared.progress);check(r,'Old project write never replaces current projects',await b.eval('projects.read()'),projects);check(r,'Observed old project change is flagged',await b.eval('projects.getRecoveryInfo().legacyChanged'),true);
      check(r,'Learning writes refuse known unresolved old-client change',(await failure(b,"learning.save(fixture('ghost-position'))",'Old-client learning write refusal')).code,'LEGACY_CHANGED');
      check(r,'Learning clear refuses known unresolved old-client change',(await failure(b,`learning.clear(${JSON.stringify(observed)})`,'Old-client clear refusal')).code,'LEGACY_CHANGED');
      check(r,'Project writes refuse known unresolved old-client change',(await failure(b,"projects.save(projectFixture('Another','; another'))",'Old-client project write refusal')).code,'LEGACY_CHANGED');
      const oldToken=await b.eval('learning.readRecovery()');r.recoveryCopies={oldToken};check(r,'Recovery exposes original raw',oldToken.originalRaw,legacyLearning);check(r,'Recovery exposes observed old-client raw',oldToken.currentRaw,lateLearning1);
      await b.eval(`localStorage.setItem(${JSON.stringify(LEARNING)},${JSON.stringify(lateLearning2)});true`);
      const beforeAck=await b.eval(`rawRead(${JSON.stringify(LEARNING)})`);check(r,'Stale recovery acknowledgment refuses changed bytes',(await failure(b,`learning.acceptLegacy(${JSON.stringify(oldToken)})`,'Stale acknowledgment refusal')).code,'CONFLICT');check(r,'Stale acknowledgment cannot change authority',await b.eval(`rawRead(${JSON.stringify(LEARNING)})`),beforeAck);
      const latest=await b.eval('learning.readRecovery()');r.recoveryCopies.latest=latest;await operation(b,'accept-learning',`learning.acceptLegacy(${JSON.stringify(latest)})`);const accepted=await outcome(b,'accept-learning',r);check(r,'Explicit learning acknowledgment preserves current payload',accepted.value.progress,cleared.progress);check(r,'Explicit acknowledgment clears observed mismatch',accepted.value.legacyChanged,false);
      const projectRecovery=await b.eval('projects.readRecovery()');r.recoveryCopies.project=projectRecovery;await operation(b,'accept-project',`projects.acceptLegacy(${JSON.stringify(projectRecovery)})`);await outcome(b,'accept-project',r);
      check(r,'Acknowledgment cannot grant a project overwrite baseline',(await failure(b,"projects.save(projectFixture('Legacy project','; unauthorized stale edit'))",'Recovery is not an explicit project Load')).code,'CONFLICT');
      const l=await b.eval(`rawRead(${JSON.stringify(LEARNING)})`),p=await b.eval(`rawRead(${JSON.stringify(PROJECT)})`);check(r,'Acknowledgment preserves original learning backup',l.legacyRaw,legacyLearning);check(r,'Acknowledgment archives accepted later raw',l.legacyHistory.includes(lateLearning2),true);check(r,'Acknowledgment preserves original project backup',p.legacyRaw,legacyProjects);check(r,'Acknowledgment archives later project copy',p.legacyHistory.includes(lateProjects),true);check(r,'Acknowledgment never merges old project source',p.value,projects);check(r,'Acknowledgment does not rewrite old learning storage',await b.eval(`localStorage.getItem(${JSON.stringify(LEARNING)})`),lateLearning2);check(r,'Acknowledgment does not rewrite old project storage',await b.eval(`localStorage.getItem(${JSON.stringify(PROJECT)})`),lateProjects);
      r.expectedLearning=accepted.value;r.expectedProjects=projects;
      // Documented boundary requires older tabs to close/reload. Reopen both
      // after acknowledgment; do not claim old renderer caches are reconciled.
      for(const old of [a,b]){old.txRows=await old.eval('txEvidence.rows');await old.eval('learning.close();projects.close();true');await send('Target.closeTarget',{targetId:old.targetId});old.retired=true;}
      const freshA=await page(a.context,r.name+':after-ack-A',true),freshB=await page(a.context,r.name+':after-ack-B',true);await terminal(a.context,freshA,freshB,r);return;
    }
    if(r.kind.startsWith('corrupt-legacy-')){
      const isLearning=r.kind.endsWith('learning'),key=isLearning?LEARNING:PROJECT,store=isLearning?'learning':'projects',bad='{broken legacy bytes';
      await a.eval(`localStorage.setItem(${JSON.stringify(key)},${JSON.stringify(bad)});true`);
      const failed=await failure(a,store+'.read()','Corrupt legacy read');check(r,'Corrupt legacy error code',failed.code,'CORRUPT_LEGACY');
      await failure(a,isLearning?"learning.save(fixture('ghost-position'))":"projects.save(projectFixture('Test','; test'))",'Corrupt legacy save');
      check(r,'Corrupt legacy bytes not deleted',await a.eval(`localStorage.getItem(${JSON.stringify(key)})`),bad);check(r,'Corrupt legacy never initializes authoritative record',await a.eval(`rawRead(${JSON.stringify(key)})`),null);
      const recovery=await a.eval(store+'.readRecovery()');check(r,'Malformed legacy can still be recovered verbatim',recovery.currentRaw,bad);check(r,'Malformed legacy recovery has no acceptance token',recovery.generation,null);check(r,'Malformed recovery cannot authorize overwrite',(await failure(a,`${store}.acceptLegacy(${JSON.stringify(recovery)})`,'Reject acceptance without initialized authority')).code,'INVALID_INPUT');
      const fresh=await page(a.context,r.name+':fresh',true);await failure(fresh,store+'.read()','Fresh view still rejects corrupt legacy');check(r,'Fresh view retains legacy bytes',await fresh.eval(`localStorage.getItem(${JSON.stringify(key)})`),bad);return;
    }
    if(r.kind.startsWith('corrupt-current-')){
      const isLearning=r.kind.endsWith('learning'),key=isLearning?LEARNING:PROJECT,store=isLearning?'learning':'projects';const validSnapshot=await a.eval(store+'.read()');
      const validEnvelope=await a.eval(`rawRead(${JSON.stringify(key)})`);
      const malformed={...validEnvelope,value:isLearning?{version:1,records:[{id:'invalid'}]}:[{format:'invalid'}]};
      await a.eval(`rawPut(${JSON.stringify(malformed)})`,'Seed malformed envelope using an actual committed IndexedDB transaction');
      check(r,'Corrupt current read code',(await failure(a,store+'.read()','Corrupt authoritative read')).code,'CORRUPT_RECORD');await failure(a,isLearning?"learning.save(fixture('ghost-position'))":"projects.save(projectFixture('Test','; test'))",'Corrupt authoritative save');
      if(isLearning)await failure(a,`learning.clear(${JSON.stringify(validSnapshot)})`,'Corrupt authoritative clear');
      check(r,'Malformed authoritative bytes untouched',await a.eval(`rawRead(${JSON.stringify(key)})`),malformed);const fresh=await page(a.context,r.name+':fresh',true);await failure(fresh,store+'.read()','Fresh connection rejects malformed record');check(r,'Malformed record retained after fresh connection',await fresh.eval(`rawRead(${JSON.stringify(key)})`),malformed);return;
    }
    if(r.kind==='abort-learning'||r.kind==='abort-project'){
      const isLearning=r.kind==='abort-learning',key=isLearning?LEARNING:PROJECT;let baseline;
      if(isLearning)baseline=await a.eval("learning.save(fixture('ghost-position'))");else{await a.eval("projects.save(projectFixture('Seed','; seed'))");baseline=await a.eval('projects.read()');}
      const raw=await a.eval(`rawRead(${JSON.stringify(key)})`);await a.eval('abortAfterNextPut();true','Inject one abort after a real put request succeeds');
      await operation(a,'aborted-write',isLearning?"learning.save(fixture('nes-palette'))":"projects.save(projectFixture('Later','; must not persist'))");const failed=await outcome(a,'aborted-write',r,false);check(r,'Injected actual abort rejects commit',failed.code,'TRANSACTION_ABORTED');check(r,'Request success did occur before actual abort',await a.eval('abortEvidence'),{requestSucceeded:true,transactionAborted:true});check(r,'Aborted transaction exposes no partial write',await a.eval(`rawRead(${JSON.stringify(key)})`),raw);
      if(isLearning)r.expectedLearning=baseline;else r.expectedProjects=baseline;await terminal(a.context,a,b,r);return;
    }
    if(r.kind==='abort-migration'){
      await seedLegacy();await a.eval('abortAfterNextPut();true');await operation(a,'aborted-migration','learning.read()');await outcome(a,'aborted-migration',r,false);check(r,'Migration put succeeded but transaction aborted',await a.eval('abortEvidence'),{requestSucceeded:true,transactionAborted:true});check(r,'Aborted migration leaves no envelope',await a.eval(`rawRead(${JSON.stringify(LEARNING)})`),null);check(r,'Aborted migration preserves exact legacy recovery',await a.eval(`localStorage.getItem(${JSON.stringify(LEARNING)})`),legacyLearning);
      // This is a separate recovery/reopen assertion, not retrying the failed
      // mutation to change its outcome. The expected abort remains recorded.
      await a.eval('learning.close();projects.close();true');const fresh=await page(a.context,r.name+':reopen',true);const recovered=await fresh.eval('learning.read()');check(r,'Reopen migrates preserved legacy after prior abort',recovered.progress,JSON.parse(legacyLearning));check(r,'Reopen retains recovery flag',recovered.legacyBackupRetained,true);return;
    }
    if(r.kind==='unavailable-capability'){
      await seedLegacy();const result=await a.eval(`(async()=>{const l=lm.createLearningStorage({storage:localStorage,indexedDB:null}),p=pm.createProjectStorage({storage:localStorage,indexedDB:null});const outcomes=[];for(const work of [()=>l.read(),()=>l.save(fixture('ghost-position')),()=>p.read(),()=>p.save(projectFixture('X','; X'))])try{outcomes.push({fulfilled:true,value:await work()})}catch(error){outcomes.push({fulfilled:false,code:error.code})}l.close();p.close();return outcomes})()`,'Explicit capability-absence fixture, not an actual browser permission denial');check(r,'Unavailable capability refuses all persistence',result,Array(4).fill({fulfilled:false,code:'UNAVAILABLE'}));check(r,'Unavailable learning backup unchanged',await a.eval(`localStorage.getItem(${JSON.stringify(LEARNING)})`),legacyLearning);check(r,'Unavailable project backup unchanged',await a.eval(`localStorage.getItem(${JSON.stringify(PROJECT)})`),legacyProjects);return;
    }
    if(r.kind==='generation-reset'){
      const old=await a.eval('learning.read()');
      await a.eval(`(async()=>{const db=await openRaw();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('documents','readwrite');tx.objectStore('documents').delete(${JSON.stringify(LEARNING)});tx.oncomplete=()=>resolve(true);tx.onabort=()=>reject(tx.error)})}finally{db.close()}})()`,'Deliberately remove only fixture record in actual committed transaction');
      const current=await b.eval('learning.read()');check(r,'Recreated record has same initial revision',current.revision,old.revision);check(r,'Recreated authority has a fresh generation',current.generation!==old.generation,true);
      await operation(a,'stale-generation-clear',`learning.clear(${JSON.stringify(old)})`);const refused=await outcome(a,'stale-generation-clear',r,false);check(r,'Old-generation clear token refuses despite equal revision',refused.code,'CONFLICT');r.expectedLearning=current;await terminal(a.context,a,b,r);return;
    }
    if(r.kind==='recovery-history-limit'){
      await seedLegacy();const original=await a.eval('learning.read()');let accepted;
      for(let i=1;i<=8;i++){
        await a.eval(`localStorage.setItem(${JSON.stringify(LEARNING)},${JSON.stringify('synthetic old-client recovery copy '+i)});true`);
        const token=await a.eval('learning.readRecovery()');await operation(a,'accept-copy-'+i,`learning.acceptLegacy(${JSON.stringify(token)})`);accepted=(await outcome(a,'accept-copy-'+i,r)).value;
      }
      const before=await a.eval(`rawRead(${JSON.stringify(LEARNING)})`);check(r,'Every accepted old-client copy retained',before.legacyHistory,Array.from({length:8},(_,i)=>'synthetic old-client recovery copy '+(i+1)));check(r,'Original valid recovery never displaced',before.legacyRaw,legacyLearning);check(r,'Acknowledgments never changed current learning payload',accepted.progress,original.progress);
      const overflow='synthetic old-client recovery copy 9';await a.eval(`localStorage.setItem(${JSON.stringify(LEARNING)},${JSON.stringify(overflow)});true`);const token=await a.eval('learning.readRecovery()');await operation(a,'reject-overflow',`learning.acceptLegacy(${JSON.stringify(token)})`);const refused=await outcome(a,'reject-overflow',r,false);check(r,'Full recovery archive refuses destructive replacement',refused.code,'RECOVERY_LIMIT');check(r,'All accepted authority/copies survive capacity refusal',await a.eval(`rawRead(${JSON.stringify(LEARNING)})`),before);check(r,'Unaccepted new copy remains available in legacy storage',await a.eval(`localStorage.getItem(${JSON.stringify(LEARNING)})`),overflow);
      const fresh=await page(a.context,r.name+':fresh',true);check(r,'Fresh connection preserves full archive',await fresh.eval(`rawRead(${JSON.stringify(LEARNING)})`),before);return;
    }
    if(r.kind==='future-version'){
      const saved=await a.eval("learning.save(fixture('ghost-position'))");const raw=await a.eval(`rawRead(${JSON.stringify(LEARNING)})`);await a.eval('learning.close();projects.close();true');await b.eval('learning.close();projects.close();true');
      await a.eval("new Promise((resolve,reject)=>{const q=indexedDB.open('second-life-documents',2);q.onerror=()=>reject(q.error);q.onsuccess=()=>{q.result.close();resolve(true)}})",'Create actual higher-version database without changing its data');
      const value=await failure(a,"lm.createLearningStorage({storage:localStorage}).read()",'Older supported client refuses newer database version');check(r,'Unsupported-version access refuses safely',value.code,'UNAVAILABLE');
      const retained=await a.eval(`new Promise((resolve,reject)=>{const q=indexedDB.open('second-life-documents');q.onerror=()=>reject(q.error);q.onsuccess=()=>{const db=q.result,tx=db.transaction('documents','readonly');let value;tx.objectStore('documents').get(${JSON.stringify(LEARNING)}).onsuccess=e=>value=e.target.result;tx.oncomplete=()=>{db.close();resolve(value)};tx.onabort=()=>reject(tx.error)}})`);check(r,'Unsupported-version refusal does not destroy saved data',retained,raw);r.savedBeforeVersionChange=saved;return;
    }
    throw Error('Unknown boundary '+r.kind);
  }
  async function uninstrumented(a,b,r){
    check(r,'A has no transaction observer',await a.eval('window.txEvidence===undefined'),true);check(r,'B has no transaction observer',await b.eval('window.txEvidence===undefined'),true);
    const isLearning=r.kind==='uninstrumented-learning';await a.eval(isLearning?'learning.read()':'projects.read()');await b.eval(isLearning?'learning.read()':'projects.read()');
    await Promise.all([operation(a,'first',isLearning?"learning.save(fixture('ghost-position'))":"projects.save(projectFixture('Diagnostic A','; diagnostic A'))"),operation(b,'second',isLearning?"learning.save(fixture('nes-palette'))":"projects.save(projectFixture('Diagnostic B','; diagnostic B'))")]);
    const first=await outcome(a,'first',r),second=await outcome(b,'second',r);
    if(isLearning){const expected=await a.eval('learning.read()');check(r,'Uninstrumented concurrent merge retains both',learningIds(expected),['ghost-position','nes-palette']);check(r,'At least one committed return includes full merged pair',[first.value,second.value].some(value=>learningIds(value).join(',')==='ghost-position,nes-palette'),true);r.expectedLearning=expected;}
    else r.expectedProjects=[first.value,second.value].sort((a,b)=>a.name.localeCompare(b.name));
    await terminal(a.context,a,b,r);
  }
  async function runScenario(r){
    r.status='running';const {browserContextId:context}=await send('Target.createBrowserContext');r.context=context;r.startedAt=Date.now();
    try{const a=await page(context,r.name+':A',r.instrumented),b=await page(context,r.name+':B',r.instrumented);await a.eval("localStorage.setItem('council-source-sentinel','unchanged');true");
      if(r.kind==='learning'){await runLearning(a,b,r);await terminal(context,a,b,r);}
      else if(r.kind==='distinct-project'||r.kind==='stale-project'){await runProject(a,b,r,r.kind==='stale-project');await terminal(context,a,b,r);}
      else if(r.kind.startsWith('uninstrumented-'))await uninstrumented(a,b,r);
      else await boundary(a,b,r);
    }catch(error){r.error=String(error.stack||error);r.unreached='Later checks in this scenario were not reached. No retry; remaining predeclared contexts are independent.';}
    finally{
      r.transactionEvidence=[...pages.values()].filter(p=>p.context===context&&p.retired).map(p=>({tab:p.label,rows:p.txRows??null}));
      for(const p of [...pages.values()].filter(p=>p.context===context&&!p.retired))try{r.transactionEvidence.push({tab:p.label,rows:await p.eval('window.txEvidence?.rows??null')});await p.eval("if(window.barrier?.active)barrier.abort();learning.close();projects.close();true");}catch(error){r.cleanupObservationError=String(error);}
      await send('Target.disposeBrowserContext',{browserContextId:context});r.finishedAt=Date.now();r.status=r.error||r.cleanupObservationError||r.assertions.some(x=>!x.passed)?'failed':'passed';
    }
    console.log('COUNCIL_TRANSACTIONAL_STORAGE_SCENARIO='+JSON.stringify({name:r.name,status:r.status,failed:r.assertions.filter(x=>!x.passed),error:r.error}));
  }
  try{
    const executable=execFileSync('bash',['-lc','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();report.browser=execFileSync(executable,['--version'],{encoding:'utf8'}).trim();
    server=spawn('python3',['-u',join(repo,'vintage-workbench-ui/serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});server.endpoint=await ready(server,'stdout',/(http:\/\/127\.0\.0\.1:\d+\/)/);
    chrome=spawn(executable,[...FLAGS,'--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});ws=new WebSocket(await ready(chrome,'stderr',/DevTools listening on (ws:\/\/\S+)/));await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
    ws.addEventListener('message',event=>{const value=JSON.parse(event.data);if(value.id){const item=pending.get(value.id);if(!item)return;pending.delete(value.id);clearTimeout(item.timer);value.error?item.reject(Error(value.error.message)):item.resolve(value.result);}});
    for(const r of report.scenarios)await runScenario(r);checkIdentity();for(const [name,hash] of Object.entries(sourceHashes))assert.equal(digest(readFileSync(join(repo,'vintage-workbench-ui/src',name))),hash,'Source unchanged');report.status=report.scenarios.every(r=>r.status==='passed')?'passed':'failed';report.executionStatus='completed';if(report.status==='failed')process.exitCode=1;
  }catch(error){report.status='failed';report.executionStatus='incomplete';report.error=String(error.stack||error);process.exitCode=1;}
  finally{clearTimeout(hard);emit();ws?.close();chrome?.kill();server?.kill();for(const item of pending.values()){clearTimeout(item.timer);item.reject(Error('Browser closed'));}pending.clear();await delay(300);rmSync(profile,{recursive:true,force:true});}
  return report;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main(process.argv[2]);
