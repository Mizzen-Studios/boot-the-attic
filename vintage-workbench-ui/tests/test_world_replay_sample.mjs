// Fixture tests use the real world, drawing and playtest model. View tests use a minimal fake DOM and a
// deterministic FAKE runner: they are not real WASM/CPU worker runs, browser layout checks or live acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createWorld,validateWorld} from '../src/world-foundry-core.mjs';
import {validateFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {createWorldPlaytest} from '../src/world-playtest.mjs';
import {splitReplayRoutes} from '../src/world-route-comparison.mjs';
import {observedBy} from '../src/world-replay-contract.mjs';
import {SAMPLE_REPLAY,createSampleReplayInput} from '../src/world-replay-sample.mjs';
import {createWorldReplayView} from '../src/world-replay-view.mjs';

const hash=ch=>ch.repeat(64);

test('sample fixture matches the QA world, drawing and route',()=>{
 const input=createSampleReplayInput();
 const {tiles}=input.world;
 assert.equal(input.world.start,17);
 assert.equal(tiles.length,192);
 const floorish=[17,18,19,20,33,34,35];
 tiles.forEach((t,i)=>{if(!floorish.includes(i))assert.equal(t,1,`tile ${i} is wall`);});
 assert.deepEqual([17,20,33,34].map(i=>tiles[i]),[0,0,0,0]);
 assert.equal(tiles[18],3);assert.equal(tiles[19],2);assert.equal(tiles[35],2);
 assert.deepEqual(input.pixels,Array.from({length:64},(_,i)=>i%9===0||i%8===0?3:0));
 assert.deepEqual(input.route,['down','right','right']);
 assert.equal(input.attempt,3);assert.equal(input.alternate,'up');assert.equal(input.cell,19);
 assert.doesNotThrow(()=>validateWorld(input.world));
 assert.doesNotThrow(()=>validateFoundryPixels(input.pixels));
});

test('the real playtest model starts at 17 and the changed move leaves more signals',()=>{
 const input=createSampleReplayInput();
 const model=createWorldPlaytest(validateWorld(input.world));
 assert.equal(model.snapshot().position,17);
 const lanes=splitReplayRoutes(input.route,input.attempt,input.alternate);
 const remaining=moves=>{const m=createWorldPlaytest(validateWorld(input.world));let s=m.snapshot();for(const d of moves)s=m.move(d);return s.remaining;};
 assert.equal(remaining(lanes.baseline),1);
 assert.equal(remaining(lanes.alternate),2);
});

test('each call returns fresh copies and the description is frozen',()=>{
 const a=createSampleReplayInput();
 a.world.tiles[34]=1;a.route.push('up');a.pixels[0]=0;
 const b=createSampleReplayInput();
 assert.equal(b.world.tiles[34],0);assert.equal(b.route.length,3);assert.equal(b.pixels[0],3);
 assert.equal(b.world.start,17);assert.notEqual(a.world,b.world);
 assert.ok(Object.isFrozen(SAMPLE_REPLAY)&&Object.isFrozen(SAMPLE_REPLAY.route));
});

// ---- minimal fake DOM -------------------------------------------------------------------------------------
class El{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.attrs={};this.hidden=false;this.disabled=false;this._value='';this.open=false;this.className='';this.own='';}
 // Real <select> behavior: with options, value is the selected option's value (first by default); an unmatched assignment gives ''.
 get value(){
  if(this.tagName!=='SELECT')return this._value;
  const options=this.children.filter(c=>c.tagName==='OPTION');
  if(this._value===null)return '';
  const hit=options.find(o=>o._value===this._value);
  return hit?hit._value:(options[0]?._value??'');
 }
 set value(v){
  if(this.tagName!=='SELECT'){this._value=v;return;}
  const text=String(v);
  this._value=this.children.some(c=>c.tagName==='OPTION'&&c._value===text)?text:null;
 }
 set textContent(v){this.own=String(v);this.children=[];}
 get textContent(){return this.own+this.children.map(c=>c.textContent).join('');}
 append(...n){this.children.push(...n);}
 replaceChildren(...n){this.children=[...n];if(this.tagName==='SELECT')this._value='';}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k]??null;}
 addEventListener(t,f){(this.listeners[t]??=[]).push(f);}
 fire(t){for(const f of this.listeners[t]||[])f({type:t,target:this});}
 click(){this.fire('click');}
 focus(o){El.focusLog.push([this,o]);}
 all(){return this.children.flatMap(c=>[c,...c.all()]);}
 find(tag,text){return this.all().find(e=>e.tagName===tag.toUpperCase()&&(text===undefined||e.own===text||e.textContent===text));}
}
const fakeDoc={createElement:tag=>new El(tag)};
El.focusLog=[];
const settle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};

function hashFor(target){return hash(target==='nes'?'b':'c');}
function evidenceFor(request){
 const lanes=splitReplayRoutes(request.route,request.attempt,request.alternate);
 const lane=name=>{
  const m=createWorldPlaytest(request.world);let s=m.snapshot();
  for(const d of lanes[name])s=m.move(d);
  const tile=request.target==='atari2600'&&request.world.tiles[request.cell]===3?null:s.tiles[request.cell];
  return {direction:lanes[name].at(-1),reading:{tile:request.target==='dos'?null:tile,position:request.target==='dos'?null:s.position,remaining:s.remaining}};
 };
 return {target:request.target,cell:request.cell,attempt:request.attempt,observation:observedBy(request.target),
  sourceSha256:hash('a'),binarySha256:hashFor(request.target),baseline:lane('baseline'),alternate:lane('alternate')};
}

function setup({route=null,pairOk=true,run}={}){
 const state={route,pairOk,revision:0,getInputCalls:0};
 const mount=new El('div');
 const calls=[];
 const runner=run||(async request=>{calls.push(request);return evidenceFor(request);});
 const view=createWorldReplayView({document:fakeDoc,mount,
  getInput:()=>{state.getInputCalls++;return state.route?{world:createWorld(),pixels:Array.from({length:64},()=>0),route:state.route.slice()}:null;},
  isAvailable:()=>Boolean(state.route)&&state.pairOk,pairIsAvailable:()=>state.pairOk,getRevision:()=>state.revision,run:runner});
 const section=mount.children[0];
 const q={section,state,view,calls,
  sample:section.find('fieldset','Try the sample')||section.all().find(e=>e.tagName==='FIELDSET'&&e.className.includes('world-replay-sample')),
  summary:section.find('summary'),
  compare:section.find('button','Compare runs'),
  pairRun:section.find('button','Compare machines'),
  sampleRun:section.find('button','Run the sample on both machines'),
  toolbar:section.children.find(c=>c.className==='world-cell-trace-controls'),
  pairBox:section.all().find(e=>e.tagName==='FIELDSET'&&e.className==='world-replay-pair')};
 q.sampleStatus=q.sample.all().filter(e=>e.getAttribute('role')==='status')[0];
 q.sampleSelects=q.sample.all().filter(e=>e.tagName==='SELECT');
 return q;
}

test('fresh world: only the sample path and its controls, single-target flow hidden and inert',async()=>{
 const q=setup();
 assert.equal(q.section.hidden,false);
 assert.equal(q.summary.textContent,'Try the sample · compare machines');
 assert.equal(q.toolbar.hidden,true);assert.equal(q.pairBox.hidden,true);
 assert.equal(q.sample.hidden,false);
 assert.ok(q.sample.find('legend','Try the sample'));
 assert.equal(q.sampleSelects.length,3);
 assert.equal(q.compare.disabled,true);assert.equal(q.pairRun.disabled,true);
 q.compare.click();q.pairRun.click();await settle();
 assert.equal(q.calls.length,0);
 assert.equal(q.state.getInputCalls,0,'no user input is read without an available route');
 assert.equal(q.sampleRun.disabled,false);
 q.state.pairOk=false;q.view.refresh();
 assert.equal(q.section.hidden,true);assert.equal(q.sampleRun.disabled,true);
});

test('sample runs both machines, shows values above details, and leaves user state alone',async()=>{
 const q=setup();
 q.sampleRun.click();await settle();
 assert.equal(q.calls.length,2);
 assert.deepEqual(q.calls.map(c=>c.target),['nes','atari2600']);
 const first=q.calls[0],input=createSampleReplayInput();
 assert.deepEqual([...first.world.tiles],input.world.tiles);
 assert.deepEqual([...first.route],input.route);
 assert.equal(first.attempt,3);assert.equal(first.alternate,'up');assert.equal(first.cell,19);
 assert.ok(Object.isFrozen(first.world));
 const table=q.sample.find('table');
 assert.ok(table,'semantic table');
 assert.ok(table.find('caption'));
 const rows=table.find('tbody').children.map(tr=>tr.children.map(c=>c.textContent));
 assert.deepEqual(rows,[
  ['Right (recorded)','1','1'],
  ['Up (changed)','2','2'],
 ]);
 assert.equal(table.find('caption').textContent,'Signals left');
 assert.deepEqual(table.find('thead').children[0].children.map(c=>c.textContent),['Move','NES','2600']);
 assert.equal(table.find('thead').children[0].children[2].getAttribute('aria-label'),'Atari 2600');
 const evidence=q.sample.find('details');
 assert.ok(evidence&&evidence.textContent.includes('Emulator RAM')&&evidence.textContent.includes('Atari RAM playfield'));
 const region=q.sample.all().find(e=>e.className==='world-replay-sample-result');
 const kids=q.sample.children;
 assert.ok(kids.indexOf(region)<kids.findIndex(c=>c.className==='world-cell-trace-controls world-replay-pair-controls'),'result precedes controls');
 assert.equal(region.getAttribute('role'),'region');assert.equal(region.getAttribute('aria-label'),'Sample result');
 assert.match(q.sampleStatus.textContent,/^Same outcome on both machines\. Recorded move leaves fewer signals\./);
 assert.equal(q.state.getInputCalls,0);
 assert.equal(q.sampleRun.disabled,false);
});

test('prediction is scored from the verified verdict',async()=>{
 const q=setup();
 const [,,prediction]=q.sampleSelects;
 const options=prediction.children.map(o=>o.value);
 assert.deepEqual(options,['none','recorded','changed','same','unsure']);
 prediction.value='recorded';prediction.fire('input');
 q.sampleRun.click();await settle();
 assert.match(q.sampleStatus.textContent,/Your prediction was correct\./);
 prediction.value='changed';prediction.fire('input');
 q.sampleRun.click();await settle();
 assert.match(q.sampleStatus.textContent,/Your prediction was not correct\./);
});

test('route present: compare-your-map flow is shown and the sample is a separate option that ignores it',async()=>{
 const q=setup({route:['right','right']});
 assert.equal(q.summary.textContent,'Try another move · compare machines');
 assert.equal(q.toolbar.hidden,false);assert.equal(q.pairBox.hidden,false);assert.equal(q.sample.hidden,false);
 const before=JSON.stringify(q.state.route),machine=q.section.find('select');
 const machineBefore=machine.value;
 q.sampleRun.click();await settle();
 assert.equal(q.calls.length,2);
 assert.equal(q.calls[0].cell,19);assert.deepEqual([...q.calls[0].route],['down','right','right']);
 assert.equal(JSON.stringify(q.state.route),before);
 assert.equal(machine.value,machineBefore);
 assert.equal(q.compare.disabled,false);
});

test('same machine twice cannot run the sample',async()=>{
 const q=setup();
 const [a,b]=q.sampleSelects;
 b.value=a.value;b.fire('input');
 assert.equal(q.sampleRun.disabled,true);
 q.sampleRun.click();await settle();
 assert.equal(q.calls.length,0);
});

function gated(){
 const seen=[];let release;const gate=new Promise(r=>release=r);
 const run=async(request,{signal})=>{seen.push(signal);await gate;return evidenceFor(request);};
 return {seen,run,release};
}

test('closing the details, a revision change, unavailability and Cancel abort the sample and show no result',async()=>{
 const triggers={
  close:q=>{q.section.open=false;q.section.fire('toggle');},
  revision:q=>{q.state.revision++;q.view.refresh();},
  unavailable:q=>{q.state.pairOk=false;q.view.refresh();},
  reset:q=>{q.view.invalidate();},
  cancel:q=>{q.sample.find('button','Cancel').click();},
 };
 for(const [name,trigger] of Object.entries(triggers)){
  const g=gated(),q=setup({run:g.run});
  q.section.open=true;
  q.sampleRun.click();await settle();
  assert.equal(g.seen.length,1,name);
  trigger(q);
  assert.equal(g.seen[0].aborted,true,name);
  g.release();await settle();
  assert.equal(q.sample.find('table'),undefined,`${name}: no table after abort`);
  assert.doesNotMatch(q.sampleStatus.textContent,/agree/,name);
  assert.equal(g.seen.length,1,`${name}: second machine never started`);
 }
});

test('a failed side gives no verdict and no success text',async()=>{
 const q=setup({run:async request=>{if(request.target==='atari2600')throw Error('Compiler crashed.');return evidenceFor(request);}});
 q.sampleRun.click();await settle();
 assert.match(q.sampleStatus.textContent,/^No verdict/);
 const cells=q.sample.find('tbody').children[0].children.map(c=>c.textContent);
 assert.equal(cells[1],'1');assert.match(cells[2],/^Failed: Compiler crashed\./);
});

test('a tampered reading is rejected by the existing validation',async()=>{
 const q=setup({run:async request=>{const r=evidenceFor(request);if(request.target==='nes')r.baseline.reading.remaining=9;return r;}});
 q.sampleRun.click();await settle();
 assert.match(q.sampleStatus.textContent,/^No verdict/);
 assert.match(q.sample.find('tbody').children[0].children[1].textContent,/^Failed:/);
});

test('sample is open by default once, a user close is kept, and focus follows only accepted completion',async()=>{
 const q=setup();
 assert.equal(q.section.open,true);
 q.section.open=false;q.section.fire('toggle');q.view.refresh();
 assert.equal(q.section.open,false,'not reopened after the user closed it');
 assert.equal(setup({route:['right']}).section.open,false,'authored route flow is unchanged');
 const region=q.sample.all().find(e=>e.className==='world-replay-sample-result');
 assert.equal(region.hidden,true);
 El.focusLog.length=0;
 q.sampleRun.click();await settle();
 const hit=El.focusLog.filter(([e])=>e===region);
 assert.equal(hit.length,1);assert.deepEqual(hit[0][1],{preventScroll:true});
 assert.equal(region.hidden,false);
 // Cancellation never focuses the result.
 const g=gated(),c=setup({run:g.run});
 const cregion=c.sample.all().find(e=>e.className==='world-replay-sample-result');
 El.focusLog.length=0;
 c.sampleRun.click();await settle();
 c.sample.find('button','Cancel').click();g.release();await settle();
 assert.equal(El.focusLog.some(([e])=>e===cregion),false);
 assert.equal(El.focusLog.some(([e])=>e===c.sampleRun),true);
});

test('CSS keeps the sample table inside 320px and honors hidden on flex containers',()=>{
 const css=fs.readFileSync(new URL('../src/world-foundry.css',import.meta.url),'utf8');
 assert.match(css,/\.world-replay-sample-table\{[^}]*table-layout:fixed[^}]*width:100%/);
 assert.match(css,/\.world-replay-sample-table :is\(th,td\)\{[^}]*overflow-wrap:anywhere/);
 assert.match(css,/\.world-cell-trace \[hidden\]\{display:none\}/);
 assert.doesNotMatch(css,/\.world-replay-sample[^{]*\{[^}]*min-width:\s*\d{3,}/);
});
