// Independent explicit fake-DOM behavior tests. These cover state, labels and
// focus targets, not browser layout, keyboard activation, assistive technology,
// actual Worker transport or native execution (covered separately).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldCellTraceView} from '../src/world-cell-trace-view.mjs';
import {createWorldNativeProofView} from '../src/world-native-proof-view.mjs';
import {CELL_PREDICTION_SCOPE} from '../src/cell-prediction.mjs';

class Element{
  constructor(doc,tag){Object.assign(this,{doc,tagName:tag,children:[],listeners:{},attrs:{},dataset:{},_text:'',hidden:false,disabled:false,open:false});}
  get textContent(){return this._text+this.children.map(node=>node.textContent).join('');}
  set textContent(value){this._text=String(value);this.children=[];}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[...nodes];this._text='';}
  setAttribute(key,value){this.attrs[key]=String(value);}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  fire(type,extra={}){return Promise.all((this.listeners[type]??[]).map(fn=>fn({target:this,...extra})));}
  focus(){this.doc.activeElement=this;}
}
const all=node=>[node,...node.children.flatMap(all)];
const find=(node,label)=>all(node).find(n=>n._text===label);
const labelled=(node,label)=>all(node).find(n=>n.attrs['aria-label']===label);
const text=node=>all(node).map(n=>n._text).join('\n');
// Includes hidden descendants, all attributes, dataset, selected values, titles
// and class names. A hidden element is not considered an answer barrier.
const serialize=node=>JSON.stringify(all(node).map(n=>Object.fromEntries(Object.entries(n).filter(([key])=>!['doc','children','listeners'].includes(key)))));
const hashes=()=>({inputSha256:'b'.repeat(64),sourceSha256:'c'.repeat(64),binarySha256:'d'.repeat(64),frameSha256:'e'.repeat(64)});
function fakeProof(status='matched'){
  const tiles=Array(192).fill(0);tiles[18]=2;tiles[19]=3;
  const states=[{position:17,remaining:1,won:0,mapSha256:'a'.repeat(64)},{position:18,remaining:0,won:0,mapSha256:'a'.repeat(64)},{position:19,remaining:0,won:1,mapSha256:'a'.repeat(64)}];
  return {format:'second-life-world-native-proof',version:1,target:'nes',status,world:{tiles,start:17},pixels:Array(64).fill(1),route:['right','right'],comparedMoves:2,totalMoves:2,
    observations:states.map((state,step)=>({step,direction:step?'right':null,expected:state,observed:state,matched:status==='matched'})),mismatch:status==='matched'?null:{step:1,field:'position',expected:18,observed:19},
    program:new Uint8Array([1,2,3]),frame:new Uint8Array(245760),source:'FAKE PROOF SOURCE',width:256,height:240,...hashes(),compilerVersion:'FAKE',runtimeVersion:'FAKE'};
}
function fakeTrace(cellIndex=18){return {
  format:'second-life-world-cell-trace-summary',version:1,cellIndex,sourceLineNumber:240,tokenColumn:15,sourceToken:'$02',tileValue:2,
  sourceLine:'.byte $00,$00,$02,$03 ; TRACE_SOURCE_SENTINEL',romValue:2,romOffset:0x5012,cpuAddress:0xD002,ramAddress:0x300+cellIndex,
  identities:{...hashes(),linkerDebugSha256:'f'.repeat(64)},
  checkpoints:[{step:0,direction:null,frame:60,expectedValue:2,observedValue:2,position:17,remaining:1,won:0},{step:1,direction:'right',frame:68,expectedValue:0,observedValue:0,position:18,remaining:0,won:0},{step:2,direction:'right',frame:76,expectedValue:0,observedValue:0,position:19,remaining:0,won:1}],
};}
function setup(proof=fakeProof()){
  const doc={createElement:tag=>new Element(doc,tag)},mount=new Element(doc,'main'),calls=[],downloads=[],state={current:true,busy:false};
  const view=createWorldCellTraceView({document:doc,mount,proof,isCurrent:()=>state.current,isBusy:()=>state.busy,download:(blob,name)=>downloads.push({blob,name}),runTrace:(passed,index,options)=>new Promise((resolve,reject)=>calls.push({proof:passed,index,options,resolve,reject}))});
  return {doc,mount,proof,calls,downloads,state,view,details:mount.children[0],row:labelled(mount,'Map row (1–12)'),column:labelled(mount,'Map column (1–16)'),
    start:find(mount,'Trace this cell'),cancel:find(mount,'Cancel cell trace'),predict:find(mount,'Predict first'),commit:find(mount,'Commit & check'),back:find(mount,'Return to tracing'),
    step:labelled(mount,'Prediction checkpoint'),guess:labelled(mount,'Your predicted RAM value'),panel:labelled(mount,'Predict a RAM byte'),
    output:all(mount).find(n=>n.className==='world-cell-trace-output'),status:all(mount).find(n=>n.attrs.role==='status')};
}
async function open(e){e.details.open=true;await e.details.fire('toggle');}
async function enter(e){await open(e);await e.predict.fire('click');}
async function choose(e,value='0',step){if(step!==undefined){e.step.value=String(step);await e.step.fire('change');}e.guess.value=value;await e.guess.fire('change');}
async function checked(e,value='0',step=1,trace=fakeTrace()){await enter(e);await choose(e,value,step);const pending=e.commit.fire('click');e.calls.at(-1).resolve(trace);await pending;}
function unrevealed(e){
  assert.equal(e.output.children.length,0);
  assert.doesNotMatch(serialize(e.mount),/TRACE_SOURCE_SENTINEL|Your prediction matched|Your prediction differed|Native RAM measured|measured RAM|editor model expected|sourceLineNumber|observedValue/);
  assert.equal(find(e.mount,'Download cell trace'),undefined);
}

test('opening and entering the optional exercise runs nothing and gives labelled, unselected choices',async()=>{
  const e=setup();assert.equal(e.panel.hidden,true);assert.equal(e.calls.length,0);await open(e);assert.equal(e.calls.length,0);
  await e.predict.fire('click');assert.equal(e.calls.length,0);assert.equal(e.downloads.length,0);assert.equal(e.panel.hidden,false);assert.equal(e.guess.value,'');
  assert.equal(e.commit.disabled,true);assert.equal(e.doc.activeElement,e.step);assert.equal(e.start.hidden,true);assert.equal(e.start.disabled,true);
  assert.deepEqual(e.step.children.map(n=>n.value),['1','2']);assert.equal(e.guess.children.length,5);assert.equal(e.status.attrs['aria-live'],'polite');assert.equal(e.status.attrs.role,'status');
  assert.match(text(e.panel),/Practice only\. You can retry; nothing is stored\./);unrevealed(e);
  const map=all(e.mount).find(n=>n.className==='world-cell-trace-map');assert.match(map.attrs['aria-label'],/starting[- ](?:state|map)|initial[- ](?:state|map)/i);
});

test('entering removes the previous ordinary trace including hidden answer data and invalidates its handlers',async()=>{
  const e=setup();await open(e);const initial=e.start.fire('click');e.calls[0].resolve(fakeTrace());await initial;
  const oldDownload=find(e.output,'Download cell trace'),oldCheckpoint=labelled(e.output,'Replay checkpoint');assert.match(serialize(e.mount),/TRACE_SOURCE_SENTINEL/);
  await e.predict.fire('click');unrevealed(e);for(const hash of Object.values(hashes()))assert.equal(serialize(e.mount).includes(hash),false);
  await oldDownload.fire('click');oldCheckpoint.value='1';await oldCheckpoint.fire('change');assert.equal(e.downloads.length,0);unrevealed(e);assert.equal(e.calls.length,1);
});

test('choosing or changing a guess never runs a trace; hidden ordinary trigger cannot bypass commitment',async()=>{
  const e=setup();await enter(e);await e.commit.fire('click');await e.start.fire('click');assert.equal(e.calls.length,0);
  for(const value of ['0','1','2','3']){await choose(e,value);await e.start.fire('click');assert.equal(e.calls.length,0);unrevealed(e);}
  await e.details.fire('toggle');assert.equal(e.calls.length,0);
});

for(const [value,matched]of [['0',true],['2',false]])test('one explicit commit checks a fresh measured byte with '+(matched?'matched':'differed')+' feedback',async()=>{
  const e=setup(),before=structuredClone(e.proof);await enter(e);await choose(e,value,1);
  const pending=e.commit.fire('click');assert.equal(e.calls.length,1);assert.equal(e.calls[0].proof,e.proof);assert.equal(e.calls[0].index,18);assert.equal(e.commit.disabled,true);assert.equal(e.cancel.hidden,false);unrevealed(e);
  await e.commit.fire('click');await e.start.fire('click');assert.equal(e.calls.length,1);
  e.calls[0].options.onProgress({stage:'replay',step:1,total:2});assert.match(e.status.textContent,/Reading real NES RAM after attempt 1 of 2/);unrevealed(e);
  e.calls[0].resolve(fakeTrace());await pending;
  assert.match(text(e.output),matched?/Your prediction matched/:/Your prediction differed/);assert.match(text(e.output),/Native RAM measured floor \$00 at attempt 1 \(frame 68\)/);
  assert.equal(labelled(e.output,'Replay checkpoint').value,'1');assert.ok(labelled(e.output,'Checked prediction'));
  assert.match(e.status.textContent,matched?/matched/i:/differed/i);assert.match(e.status.textContent,/native RAM measured \$00/i);assert.match(e.status.textContent,/attempt 1/i);assert.ok(text(e.output).includes(CELL_PREDICTION_SCOPE));
  assert.equal(e.downloads.length,0);assert.deepEqual(e.proof,before);assert.equal(e.commit.disabled,false);assert.equal(e.cancel.hidden,true);
});

test('initial state is visible context, never a prediction choice, and programmatic step zero cannot commit',async()=>{
  const e=setup();await enter(e);assert.equal(e.step.children.some(option=>option.value==='0'||option.textContent==='Initial state'),false);
  await choose(e,'2',0);assert.equal(e.commit.disabled,true);await e.commit.fire('click');assert.equal(e.calls.length,0);unrevealed(e);
  await choose(e,'0',1);const pending=e.commit.fire('click');e.calls[0].resolve(fakeTrace());await pending;
  const replay=labelled(e.output,'Replay checkpoint');assert.equal(replay.children.some(option=>option.value==='0'),true);assert.equal(replay.value,'1');
});

for(const mode of ['prediction','ordinary'])for(const failure of [false,true])test(mode+' start focuses visible Cancel and '+(failure?'failure':'completion')+' restores its trigger',async()=>{
  const e=setup();if(mode==='prediction'){await enter(e);await choose(e,'0',1);}else await open(e);
  const trigger=mode==='prediction'?e.commit:e.start;trigger.focus();const pending=trigger.fire('click');
  assert.equal(e.doc.activeElement,e.cancel);assert.equal(e.cancel.hidden,false);assert.equal(e.cancel.disabled,false);
  if(failure)e.calls[0].reject(Error('injected run failure'));else e.calls[0].resolve(fakeTrace());await pending;
  assert.equal(e.cancel.hidden,true);assert.equal(e.doc.activeElement,trigger);assert.equal(trigger.hidden,false);assert.equal(trigger.disabled,false);
});

for(const mode of ['prediction','ordinary'])for(const failure of [false,true])test(mode+' '+(failure?'failure':'completion')+' does not steal focus moved away from Cancel',async()=>{
  const e=setup();if(mode==='prediction'){await enter(e);await choose(e,'0',1);}else await open(e);
  const trigger=mode==='prediction'?e.commit:e.start,pending=trigger.fire('click');assert.equal(e.doc.activeElement,e.cancel);
  const summary=e.details.children[0];summary.focus();if(failure)e.calls[0].reject(Error('injected run failure'));else e.calls[0].resolve(fakeTrace());await pending;
  assert.equal(e.cancel.hidden,true);assert.equal(e.doc.activeElement,summary);
});

for(const field of ['guess','step'])test('noncanonical '+field+' values cannot commit even through synthetic events',async()=>{
  const e=setup();await enter(e);
  for(const value of ['', '-1','-0','01','1.0','1e0','+1',' 1','1 ','NaN','Infinity','257','1\n']){
    await choose(e,'0',1);e[field].value=value;await e[field].fire('change');if(field==='step')await choose(e,'0');await e.commit.fire('click');assert.equal(e.calls.length,0,field+'='+JSON.stringify(value));unrevealed(e);
  }
  if(field==='guess'){e.guess.value='4';await e.guess.fire('change');await e.commit.fire('click');assert.equal(e.calls.length,0);}
  else {await choose(e,'0');e.step.value='3';await e.step.fire('change');e.guess.value='0';await e.guess.fire('change');await e.commit.fire('click');assert.equal(e.calls.length,0);}
});

test('closed disclosure and absent or oversized routes cannot enter or commit the exercise',async()=>{
  const closed=setup();await closed.predict.fire('click');await closed.commit.fire('click');assert.equal(closed.panel.hidden,true);assert.equal(closed.calls.length,0);
  for(const route of [[],Array(257).fill('right')]){
    const proof=fakeProof();proof.route=route;const e=setup(proof);await open(e);assert.equal(e.predict.disabled,true);await e.predict.fire('click');await e.commit.fire('click');assert.equal(e.panel.hidden,true);assert.equal(e.calls.length,0);
  }
});

test('changing checkpoint clears an uncommitted guess and changing selection requires a fresh guess',async()=>{
  const e=setup();await enter(e);await choose(e,'2');e.step.value='1';await e.step.fire('change');assert.equal(e.guess.value,'');assert.equal(e.commit.disabled,true);
  await choose(e,'0');e.column.value='4';await e.column.fire('input');assert.equal(e.guess.value,'');assert.equal(e.commit.disabled,true);assert.equal(e.calls.length,0);unrevealed(e);
});

for(const field of ['row','column','step','guess'])test('changing '+field+' aborts commitment and stale completion cannot replace a later check',async()=>{
  const e=setup();await enter(e);await choose(e,'0',1);const pending=e.commit.fire('click'),old=e.calls[0];
  if(field==='row'||field==='column'){e[field].value='3';await e[field].fire('input');}else {e[field].value=field==='step'?'2':'2';await e[field].fire('change');}
  assert.equal(old.options.signal.aborted,true);unrevealed(e);await choose(e,'0',1);
  const newer=e.commit.fire('click'),current=e.calls[1];assert.ok(current);const before=e.status.textContent;
  old.options.onProgress({stage:'complete',step:2,total:2});old.resolve(fakeTrace());await pending;
  assert.equal(e.status.textContent,before);assert.equal(e.commit.disabled,true);assert.equal(current.options.signal.aborted,false);unrevealed(e);
  current.resolve(fakeTrace(current.index));await newer;assert.match(text(e.output),/Your prediction matched/);
});

for(const field of ['row','column','step','guess'])test('changing '+field+' after feedback removes checked answers and disables the old export',async()=>{
  const e=setup();await checked(e);const download=find(e.output,'Download cell trace');
  e[field].value=field==='row'||field==='column'?'3':'2';await e[field].fire(field==='row'||field==='column'?'input':'change');
  unrevealed(e);await download.fire('click');assert.equal(e.downloads.length,0);assert.equal(e.calls.length,1);
});

test('cancel restores commit focus and allows a genuinely fresh retry without accepting stale rejection',async()=>{
  const e=setup();await enter(e);await choose(e,'0',1);const pending=e.commit.fire('click'),old=e.calls[0];await e.cancel.fire('click');
  assert.equal(old.options.signal.aborted,true);assert.equal(e.doc.activeElement,e.commit);unrevealed(e);const message=e.status.textContent;
  old.reject(Error('stale failure'));await pending;assert.equal(e.status.textContent,message);
  const retry=e.commit.fire('click');assert.equal(e.calls.length,2);e.calls[1].resolve(fakeTrace());await retry;assert.match(text(e.output),/Your prediction matched/);
});

test('return to tracing aborts exercise, restores trace focus and requires explicit ordinary start',async()=>{
  const e=setup();await enter(e);await choose(e,'0');const pending=e.commit.fire('click'),old=e.calls[0];await e.back.fire('click');
  assert.equal(old.options.signal.aborted,true);assert.equal(e.doc.activeElement,e.start);assert.equal(e.panel.hidden,true);assert.equal(e.start.hidden,false);assert.equal(e.guess.value,'');
  old.resolve(fakeTrace());await pending;unrevealed(e);assert.equal(e.calls.length,1);
  const ordinary=e.start.fire('click');assert.equal(e.calls.length,2);e.calls[1].resolve(fakeTrace());await ordinary;
  assert.match(text(e.output),/Native RAM observation/);assert.doesNotMatch(text(e.output),/Your prediction matched|Your prediction differed/);
});

for(const completed of [false,true])test('closing '+(completed?'checked':'running')+' exercise drops answers and reopening runs nothing',async()=>{
  const e=setup();await enter(e);await choose(e,'0');const pending=e.commit.fire('click'),call=e.calls[0];
  if(completed){call.resolve(fakeTrace());await pending;}
  e.details.open=false;await e.details.fire('toggle');unrevealed(e);assert.equal(e.panel.hidden,true);assert.equal(e.guess.value,'');
  if(!completed){assert.equal(call.options.signal.aborted,true);call.resolve(fakeTrace());await pending;}await open(e);assert.equal(e.calls.length,1);unrevealed(e);
  await e.commit.fire('click');assert.equal(e.calls.length,1);
});

for(const reason of ['busy','current','invalidate','dispose'])test(reason+' invalidates pending and finished prediction evidence',async()=>{
  for(const completed of [false,true])for(const reject of [false,true]){
    const e=setup();await enter(e);await choose(e,'0');const pending=e.commit.fire('click'),call=e.calls[0];if(completed){call.resolve(fakeTrace());await pending;}
    if(reason==='busy')e.state.busy=true;else if(reason==='current')e.state.current=false;else e.view[reason]();e.view.refresh();unrevealed(e);const message=e.status.textContent;
    if(!completed){assert.equal(call.options.signal.aborted,true);call.options.onProgress({stage:'complete',step:2,total:2});reject?call.reject(Error('late failure')):call.resolve(fakeTrace());await pending;}
    assert.equal(e.status.textContent,message);unrevealed(e);
    if(reason==='dispose'){await e.commit.fire('click');await e.start.fire('click');assert.equal(e.calls.length,1);}
  }
});

test('failure does not substitute a predicted answer and a retry must run again',async()=>{
  const e=setup();await enter(e);await choose(e,'0');const pending=e.commit.fire('click');e.calls[0].reject(Error('compiler unavailable'));await pending;
  assert.match(e.status.textContent,/compiler unavailable.*No predicted reading is substituted/);unrevealed(e);assert.equal(e.commit.disabled,false);
  const retry=e.commit.fire('click');assert.equal(e.calls.length,2);e.calls[1].resolve(fakeTrace());await retry;assert.match(text(e.output),/Your prediction matched/);
});

for(const corrupt of ['different cell','different identity','missing checkpoint','expected/observed mismatch'])test('malformed fresh summary ('+corrupt+') produces no checked feedback or trace export',async()=>{
  const e=setup();await enter(e);await choose(e,'0');const pending=e.commit.fire('click'),trace=fakeTrace();
  if(corrupt==='different cell')trace.cellIndex=19;else if(corrupt==='different identity')trace.identities.frameSha256='a'.repeat(64);else if(corrupt==='missing checkpoint')trace.checkpoints.pop();else trace.checkpoints[2].expectedValue=2;
  e.calls[0].resolve(trace);await pending;unrevealed(e);assert.match(e.status.textContent,/unavailable/);assert.equal(e.commit.disabled,false);
});

for(const corrupt of ['missing ROM value','throwing source display field'])test('render failure ('+corrupt+') removes all partial feedback and permits retry',async()=>{
  const e=setup();await enter(e);await choose(e,'0');const pending=e.commit.fire('click'),trace=fakeTrace();
  if(corrupt==='missing ROM value')delete trace.romValue;
  else Object.defineProperty(trace,'sourceLine',{enumerable:true,get(){throw Error('injected display-field failure');}});
  e.calls[0].resolve(trace);await pending;unrevealed(e);assert.match(e.status.textContent,/unavailable/);assert.equal(e.commit.disabled,false);
  const retry=e.commit.fire('click');assert.equal(e.calls.length,2);e.calls[1].resolve(fakeTrace());await retry;assert.match(text(e.output),/Your prediction matched/);
});

test('programmatic selection changes without events still cannot reveal the prior asynchronous answer',async()=>{
  for(const field of ['row','column','step','guess']){
    const e=setup();await enter(e);await choose(e,'0',1);const pending=e.commit.fire('click');e[field].value=field==='guess'?'2':'2';
    if(field==='row')e.row.value='3'; // row was already 2.
    e.calls[0].resolve(fakeTrace());await pending;unrevealed(e);
  }
});

function parentSetup(){
  const doc={createElement:tag=>new Element(doc,tag)},mount=new Element(doc,'main'),calls=[],state={revision:0,busy:false};const proof=fakeProof();
  const view=createWorldNativeProofView({document:doc,mount,getInput:()=>({world:proof.world,pixels:proof.pixels,route:proof.route}),getRevision:()=>state.revision,isAvailable:()=>true,isBusy:()=>state.busy,download(){},runProof:()=>new Promise((resolve,reject)=>calls.push({resolve,reject}))});
  return {doc,mount,calls,state,view,start:find(mount,'Verify route on NES')};
}

test('parent only exposes exercise on matched proof and revision/reverification clears its commitment',async t=>{
  const previous=globalThis.Worker,workers=[];t.after(()=>{if(previous===undefined)delete globalThis.Worker;else globalThis.Worker=previous;});
  globalThis.Worker=class{constructor(){this.terminated=0;workers.push(this);}postMessage(input){this.input=input;}terminate(){this.terminated++;}};
  for(const reason of ['revision','reverification']){
    const e=parentSetup();assert.equal(find(e.mount,'Predict first'),undefined);let verification=e.start.fire('click');e.calls[0].resolve(fakeProof('mismatch'));await verification;assert.equal(find(e.mount,'Predict first'),undefined);
    verification=e.start.fire('click');e.calls[1].resolve(fakeProof());await verification;
    const details=all(e.mount).find(n=>n.className==='world-cell-trace');details.open=true;await details.fire('toggle');await find(e.mount,'Predict first').fire('click');
    const guess=labelled(e.mount,'Your predicted RAM value');guess.value='0';await guess.fire('change');const commit=find(e.mount,'Commit & check'),previousCount=workers.length,pending=commit.fire('click');
    for(let i=0;i<100&&(workers.length===previousCount||!workers.at(-1).input);i++)await new Promise(resolve=>setImmediate(resolve));
    const worker=workers.at(-1);assert.equal(workers.length,previousCount+1);assert.ok(worker.input);
    let restarted;if(reason==='revision'){e.state.revision++;e.view.refresh();}else restarted=e.start.fire('click');
    await pending;assert.ok(worker.terminated>=1);assert.equal(find(e.mount,'Predict first'),undefined);await commit.fire('click');assert.equal(workers.length,previousCount+1);
    if(restarted){e.calls[2].resolve(fakeProof());await restarted;assert.ok(find(e.mount,'Predict first'));assert.equal(labelled(e.mount,'Your predicted RAM value').value,'');}
  }
});
