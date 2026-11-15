// Explicit fake-DOM/fake-trace tests of guided next practice. The fixture model
// supplies synthetic summaries only; real compiler/RAM evidence is tested in
// test_cell_transfer_native.mjs. No browser/keyboard/learning claim is implied.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldCellTraceView} from '../src/world-cell-trace-view.mjs';
import {createWorld} from '../src/world-foundry-core.mjs';
import {createWorldPlaytest} from '../src/world-playtest.mjs';

class Element{
  constructor(doc,tag){Object.assign(this,{doc,tagName:tag,children:[],listeners:{},attrs:{},dataset:{},_text:'',hidden:false,disabled:false,open:false});}
  get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
  set textContent(value){this._text=String(value);this.children=[];}
  append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=[...nodes];this._text='';}
  setAttribute(key,value){this.attrs[key]=String(value);}addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  fire(type){return Promise.all((this.listeners[type]??[]).map(fn=>fn({target:this})));}focus(){this.doc.activeElement=this;}
}
const all=node=>[node,...node.children.flatMap(all)];
const find=(node,label)=>all(node).find(n=>n._text===label);
const labelled=(node,label)=>all(node).find(n=>n.attrs['aria-label']===label);
const text=node=>all(node).map(n=>n._text).join('\n');
const serialize=(node,ignoredText=null)=>JSON.stringify(all(node).map(n=>Object.fromEntries(Object.entries(n).filter(([key])=>!['doc','children','listeners'].includes(key)&&!(n===ignoredText&&key==='_text')))));
const hashes=()=>({inputSha256:'a'.repeat(64),sourceSha256:'b'.repeat(64),binarySha256:'c'.repeat(64),frameSha256:'d'.repeat(64)});
const proof=()=>({world:createWorld(),route:Array(4).fill('right'),...hashes()});
function fakeTrace(p,cellIndex){
  const engine=createWorldPlaytest(p.world),states=[engine.snapshot(),...p.route.map(direction=>engine.move(direction))];
  const tile=p.world.tiles[cellIndex];return {format:'second-life-world-cell-trace-summary',version:1,cellIndex,sourceLineNumber:200,tokenColumn:1,sourceToken:'$0'+tile,tileValue:tile,
    sourceLine:'FAKE_TRACE_SOURCE_SENTINEL',romValue:tile,romOffset:600+cellIndex,cpuAddress:0x8000+cellIndex,ramAddress:0x300+cellIndex,identities:{...hashes(),linkerDebugSha256:'e'.repeat(64)},
    checkpoints:states.map((state,step)=>({step,direction:step?p.route[step-1]:null,frame:60+8*step,expectedValue:state.tiles[cellIndex],observedValue:state.tiles[cellIndex],position:state.position,remaining:state.remaining,won:Number(state.won)}))};
}
function setup(p=proof()){
  const doc={createElement:tag=>new Element(doc,tag)},mount=new Element(doc,'main'),state={current:true,busy:false},calls=[],downloads=[];
  const view=createWorldCellTraceView({document:doc,mount,proof:p,isCurrent:()=>state.current,isBusy:()=>state.busy,download:(blob,name)=>downloads.push({blob,name}),runTrace:(passed,index,options)=>new Promise((resolve,reject)=>calls.push({proof:passed,index,options,resolve,reject}))});
  return {doc,mount,state,calls,downloads,view,proof:p,details:mount.children[0],row:labelled(mount,'Map row (1–12)'),column:labelled(mount,'Map column (1–16)'),step:labelled(mount,'Prediction checkpoint'),guess:labelled(mount,'Your predicted RAM value'),
    start:find(mount,'Trace this cell'),predict:find(mount,'Predict first'),commit:find(mount,'Commit & check'),back:find(mount,'Return to tracing'),cancel:find(mount,'Cancel cell trace'),status:all(mount).find(n=>n.attrs.role==='status'),output:all(mount).find(n=>n.className==='world-cell-trace-output')};
}
const selected=e=>(Number(e.row.value)-1)*16+Number(e.column.value)-1;
const next=e=>find(e.output,'Try a new cell');
async function open(e){e.details.open=true;await e.details.fire('toggle');}
async function select(e,index){e.row.value=String(Math.floor(index/16)+1);e.column.value=String(index%16+1);await e.column.fire('input');}
async function guess(e,value='0',step=e.proof.route.length){e.step.value=String(step);await e.step.fire('change');e.guess.value=String(value);await e.guess.fire('change');}
async function check(e,{cell=selected(e),value='0',step=e.proof.route.length,trace=null}={}){
  await open(e);if(!e.start.hidden)await e.predict.fire('click');await select(e,cell);await guess(e,value,step);const pending=e.commit.fire('click');e.calls.at(-1).resolve(trace??fakeTrace(e.proof,cell));await pending;
}
async function ordinary(e,index,{corrupt=false}={}){
  await open(e);if(e.start.hidden)await e.back.fire('click');await select(e,index);const pending=e.start.fire('click'),trace=fakeTrace(e.proof,index);if(corrupt)delete trace.romValue;e.calls.at(-1).resolve(trace);await pending;
}
function unrevealed(e){assert.equal(e.output.children.length,0);assert.doesNotMatch(serialize(e.mount),/FAKE_TRACE_SOURCE_SENTINEL|Your prediction matched|Your prediction differed|Native RAM measured|measured RAM|expectedValue|observedValue/);assert.equal(find(e.mount,'Download cell trace'),undefined);}

test('next practice is offered only after a successful checked prediction, not open, choice or ordinary tracing',async()=>{
  const e=setup();await open(e);assert.equal(next(e),undefined);await e.predict.fire('click');await guess(e);assert.equal(next(e),undefined);assert.equal(e.calls.length,0);
  await ordinary(e,37);assert.equal(next(e),undefined);await check(e,{cell:37});assert.ok(next(e));assert.equal(e.calls.length,2);
});

test('guided choice selects untraced signal 147 at final attempt, clears all evidence and leaves guess blank without replay',async()=>{
  const e=setup(),before=structuredClone(e.proof);await check(e,{cell:37,value:'2'});const button=next(e),download=find(e.output,'Download cell trace'),checkpoint=labelled(e.output,'Replay checkpoint');assert.match(text(e.output),/Your prediction differed/);
  const count=e.calls.length;await button.fire('click');assert.equal(selected(e),147);assert.equal(e.step.value,'4');assert.equal(e.guess.value,'');assert.equal(e.commit.disabled,true);assert.equal(e.doc.activeElement,e.guess);assert.equal(e.calls.length,count);unrevealed(e);
  await download.fire('click');checkpoint.value='0';await checkpoint.fire('change');await button.fire('click');assert.equal(e.downloads.length,0);assert.equal(e.calls.length,count);unrevealed(e);assert.deepEqual(e.proof,before);
});

test('guided and manual selection have identical pre-commit DOM apart from their explanatory status',async()=>{
  const guided=setup();await check(guided,{cell:37});await next(guided).fire('click');
  const manual=setup();await open(manual);await manual.predict.fire('click');await select(manual,147);
  assert.equal(serialize(guided.mount,guided.status),serialize(manual.mount,manual.status));
  assert.doesNotMatch(text(guided.status),/\$0[0-3]|correct|matched|contrasting value|expected/i);
});

test('the new question requires another explicit commit and measured success, not the helper model',async()=>{
  const e=setup();await check(e,{cell:37});await next(e).fire('click');await e.commit.fire('click');assert.equal(e.calls.length,1);
  await guess(e,'2');assert.equal(e.calls.length,1);const pending=e.commit.fire('click');assert.equal(e.calls.length,2);assert.equal(e.calls[1].index,147);unrevealed(e);
  e.calls[1].resolve(fakeTrace(e.proof,147));await pending;assert.match(text(e.output),/Your prediction matched/);assert.match(text(e.output),/Native RAM measured signal \$02 at attempt 4/);
  await next(e).fire('click');assert.equal(selected(e),174);assert.equal(e.calls.length,2);unrevealed(e);
});

test('a failed new native run supplies no model answer; fresh retry remains required',async()=>{
  const e=setup();await check(e,{cell:37});await next(e).fire('click');await guess(e,'2');const pending=e.commit.fire('click');e.calls[1].reject(Error('native replay unavailable'));await pending;
  unrevealed(e);assert.match(e.status.textContent,/native replay unavailable.*No predicted reading is substituted/);assert.equal(next(e),undefined);
  const retry=e.commit.fire('click');assert.equal(e.calls.length,3);e.calls[2].resolve(fakeTrace(e.proof,147));await retry;assert.match(text(e.output),/Your prediction matched/);
});

test('rechecking the same cell does not create a two-cell claim or allow an older detached next handler',async()=>{
  const e=setup();await check(e,{cell:37});const old=next(e);await check(e,{cell:37,value:'2'});const before=serialize(e.mount);await old.fire('click');assert.equal(serialize(e.mount),before);assert.equal(e.calls.length,2);
  assert.doesNotMatch(text(e.mount),/Two cells|cells have now|checkedCount|score:\s*\d|understand.*improv/i);await next(e).fire('click');assert.equal(selected(e),147);
});

test('selecting a guided question without checking it does not record that cell as revealed',async()=>{
  const e=setup();await check(e,{cell:37});await next(e).fire('click');assert.equal(selected(e),147);await check(e,{cell:37});await next(e).fire('click');assert.equal(selected(e),147);
});

test('a successful ordinary trace excludes its cell from guided practice in the same open panel',async()=>{
  const e=setup();await ordinary(e,147);await check(e,{cell:37});await next(e).fire('click');assert.equal(selected(e),157);
});

test('closing resets this panel history and reopening neither traces nor remembers prior revealed cells',async()=>{
  const e=setup();await ordinary(e,147);await check(e,{cell:37});const detached=next(e);await detached.fire('click');assert.equal(selected(e),157);
  e.details.open=false;await e.details.fire('toggle');const count=e.calls.length;await open(e);await detached.fire('click');assert.equal(e.calls.length,count);unrevealed(e);
  await check(e,{cell:37});await next(e).fire('click');assert.equal(selected(e),147);
});

test('a render failure does not record a cell as revealed',async()=>{
  const e=setup();await ordinary(e,147,{corrupt:true});unrevealed(e);assert.match(e.status.textContent,/unavailable/);await check(e,{cell:37});await next(e).fire('click');assert.equal(selected(e),147);
});

test('a cancelled or superseded trace does not record its late cell as revealed',async()=>{
  for(const cancel of [true,false]){
    const e=setup();await open(e);await select(e,147);const pending=e.start.fire('click'),old=e.calls[0];if(cancel)await e.cancel.fire('click');else await select(e,37);
    assert.equal(old.options.signal.aborted,true);old.resolve(fakeTrace(e.proof,147));await pending;await check(e,{cell:37});await next(e).fire('click');assert.equal(selected(e),147);
  }
});

test('contrast exhaustion preserves the measured result, disables next, and keeps manual selection available',async()=>{
  const tiles=Array(192).fill(1);tiles[17]=0;tiles[18]=2;tiles[19]=3;const e=setup({...proof(),world:{tiles,start:17},route:['right','right']});
  for(const cell of [17,18,19])await ordinary(e,cell);await check(e,{cell:0,value:'1'});const button=next(e),before=serialize(e.output),count=e.calls.length;await button.fire('click');
  assert.equal(button.disabled,true);assert.match(e.status.textContent,/No contrasting untraced cell remains.*choose a cell manually/);assert.equal(selected(e),0);assert.equal(e.calls.length,count);assert.ok(find(e.output,'Download cell trace'));assert.match(text(e.output),/Your prediction matched/);
  const after=serialize(e.output);assert.notEqual(after,before);await button.fire('click');assert.equal(serialize(e.output),after);assert.equal(e.row.disabled,false);assert.equal(e.column.disabled,false);await select(e,1);unrevealed(e);
});

test('helper exception preserves current measured output and safely disables next without retry loops',async()=>{
  // Fault injection into the otherwise trusted captured fixture, not an import.
  const e=setup();await check(e,{cell:37});e.proof.world.tiles=e.proof.world.tiles.map(value=>value===2?0:value);const button=next(e),count=e.calls.length;await button.fire('click');
  assert.equal(button.disabled,true);assert.match(e.status.textContent,/New cell unavailable.*choose a cell manually/);assert.match(text(e.output),/Your prediction matched/);assert.ok(find(e.output,'Download cell trace'));await button.fire('click');assert.equal(e.calls.length,count);
});

for(const change of ['guess','checkpoint','cell','back','close','busy','current','invalidate','dispose','pending','programmatic cell'])test('detached or ineligible next handler is inert after '+change,async()=>{
  const e=setup();await check(e,{cell:37});const button=next(e);let pending;
  if(change==='guess'){e.guess.value='2';await e.guess.fire('change');}else if(change==='checkpoint'){e.step.value='3';await e.step.fire('change');}else if(change==='cell')await select(e,147);
  else if(change==='back')await e.back.fire('click');else if(change==='close'){e.details.open=false;await e.details.fire('toggle');}else if(change==='busy')e.state.busy=true;else if(change==='current')e.state.current=false;
  else if(change==='invalidate'||change==='dispose')e.view[change]();else if(change==='pending')pending=e.commit.fire('click');else e.row.value='10';
  const count=e.calls.length,before=serialize(e.mount);await button.fire('click');assert.equal(serialize(e.mount),before);assert.equal(e.calls.length,count);
  if(pending){e.calls.at(-1).resolve(fakeTrace(e.proof,37));await pending;}
});

for(const change of ['cancel','cell','close','busy','current','dispose'])test('fresh guided check discards late native output after '+change,async()=>{
  const e=setup();await check(e,{cell:37});await next(e).fire('click');await guess(e,'2');const pending=e.commit.fire('click'),old=e.calls[1];
  if(change==='cancel')await e.cancel.fire('click');else if(change==='cell')await select(e,157);else if(change==='close'){e.details.open=false;await e.details.fire('toggle');}else if(change==='busy'){e.state.busy=true;e.view.refresh();}else if(change==='current'){e.state.current=false;e.view.refresh();}else e.view.dispose();
  assert.equal(old.options.signal.aborted,true);const before=serialize(e.mount);old.options.onProgress({stage:'complete',step:4,total:4});old.resolve(fakeTrace(e.proof,147));await pending;assert.equal(serialize(e.mount),before);unrevealed(e);
});
