// Cross-machine checkpoint tests. Machines here are deterministic FAKES driven by the real playtest model;
// they are not real WASM/CPU worker runs, browser layout checks or live-account acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,validateWorld} from '../src/world-foundry-core.mjs';
import {createWorldPlaytest} from '../src/world-playtest.mjs';
import {compareWorldRoutes,firstCheckpointDivergence,MAX_CHECKPOINT_INPUTS} from '../src/world-route-comparison.mjs';
import {captureWorldReplay,validateWorldReplay,observedBy,CHECKPOINT_TARGETS,REPLAY_MACHINES} from '../src/world-replay-contract.mjs';
import {judgeTrace,judgeRouteSplit,runWorldReplayPair} from '../src/world-replay-pair.mjs';
import {createSampleReplayInput} from '../src/world-replay-sample.mjs';
import {createWorldReplayView} from '../src/world-replay-view.mjs';

const hash=ch=>ch.repeat(64);
const media=new Uint8Array([1,2,3]);

/** Fake machine adapter: the real model stands in for the emulator and counts boots, moves and disposals. */
function modelAdapter(world,target,log={boots:0,disposed:0}){
 return {log,async boot(bytes){
  assert.ok(bytes instanceof Uint8Array);
  log.boots++;
  const model=createWorldPlaytest(world);
  return {
   move(direction){model.move(direction);},
   read(cell){
    const s=model.snapshot();
    return {tile:target==='dos'||(target==='atari2600'&&world.tiles[cell]===3)?null:s.tiles[cell],position:target==='dos'?null:s.position,remaining:s.remaining};
   },
   dispose(){log.disposed++;},
  };
 }};
}
async function nativeResult(request,{checkpoints=request.checkpoints===true}={}){
 const log={boots:0,disposed:0};
 const result=await compareWorldRoutes({media,route:request.route,attempt:request.attempt,alternate:request.alternate,cell:request.cell,
  adapter:modelAdapter(request.world,request.target,log),checkpoints});
 return structuredClone({...result,target:request.target,sourceSha256:hash('a'),binarySha256:hash(request.target==='nes'?'b':'c'),observation:observedBy(request.target)});
}
const sample=(target,extra={})=>({...createSampleReplayInput(),target,...extra});
const clone=value=>structuredClone(value);
const brief=lane=>lane.checkpoints.map(c=>[c.step,c.direction,c.reading.position,c.reading.remaining,c.reading.tile]);

test('sample checkpoints: boot plus three inputs per lane, alternate blocked, cell 19 never collected',async()=>{
 const result=await nativeResult(sample('nes',{checkpoints:true}));
 assert.deepEqual(brief(result.baseline),[[0,null,17,2,2],[1,'down',33,2,2],[2,'right',34,2,2],[3,'right',35,1,2]]);
 assert.deepEqual(brief(result.alternate),[[0,null,17,2,2],[1,'down',33,2,2],[2,'right',34,2,2],[3,'up',34,2,2]]);
 assert.deepEqual(result.baseline.reading,result.baseline.checkpoints.at(-1).reading);
 assert.deepEqual(result.alternate.reading,result.alternate.checkpoints.at(-1).reading);
 const d=firstCheckpointDivergence(result.baseline.checkpoints,result.alternate.checkpoints);
 assert.equal(d.step,3);assert.deepEqual(d.fields,['position','remaining']);
 assert.equal(MAX_CHECKPOINT_INPUTS+1,4);
});

test('without the option the comparison is unchanged and reports no checkpoints',async()=>{
 const plain=await nativeResult(sample('nes'),{checkpoints:false});
 assert.equal('checkpoints' in plain.baseline,false);assert.equal('checkpoints' in plain.alternate,false);
 assert.equal(plain.baseline.reading.position,35);assert.equal(plain.alternate.reading.position,34);
 const longer={...sample('nes'),route:['down','right','right','left'],attempt:4,alternate:'up'};
 assert.ok(await nativeResult(longer,{checkpoints:false}),'longer routes still work for the existing comparison');
 await assert.rejects(nativeResult(longer,{checkpoints:true}),/Too many inputs/);
 await assert.rejects(nativeResult(sample('nes'),{checkpoints:'yes'}),/checkpoint option/);
});

test('boots two independent copies and disposes both, also on cancellation',async()=>{
 const input=sample('nes');
 const log={boots:0,disposed:0};
 await compareWorldRoutes({media,route:input.route,attempt:3,alternate:'up',cell:19,adapter:modelAdapter(input.world,'nes',log),checkpoints:true});
 assert.deepEqual(log,{boots:2,disposed:2});
 const controller=new AbortController(),cancelled={boots:0,disposed:0};
 const adapter=modelAdapter(input.world,'nes',cancelled),boot=adapter.boot;
 adapter.boot=async bytes=>{const machine=await boot(bytes);const move=machine.move;machine.move=d=>{move(d);controller.abort();};return machine;};
 await assert.rejects(compareWorldRoutes({media,route:input.route,attempt:3,alternate:'up',cell:19,adapter,signal:controller.signal,checkpoints:true}),{name:'AbortError'});
 assert.equal(cancelled.boots,1);assert.equal(cancelled.disposed,1);
});

test('an invalid machine reading at any checkpoint rejects the run',async()=>{
 const input=sample('nes');
 for(const bad of [{tile:9,position:17,remaining:2},{tile:2,position:999,remaining:2},{tile:2,position:17,remaining:-1},{tile:2,position:17,remaining:1.5}]){
  let reads=0;
  const adapter={async boot(){return {move(){},read(){return ++reads===1?bad:{tile:2,position:17,remaining:2};},dispose(){}};}};
  await assert.rejects(compareWorldRoutes({media,route:input.route,attempt:3,alternate:'up',cell:19,adapter,checkpoints:true}),/valid map reading/);
 }
});

test('capture offers checkpoints on all seven machines within the bound',()=>{
 assert.deepEqual([...CHECKPOINT_TARGETS],['nes','gameboy','spectrum','c64','dos','atari','atari2600']);
 assert.deepEqual([...CHECKPOINT_TARGETS].sort(),Object.keys(REPLAY_MACHINES).sort());
 for(const target of CHECKPOINT_TARGETS)assert.equal(captureWorldReplay(sample(target,{checkpoints:true})).checkpoints,true,target);
 assert.throws(()=>captureWorldReplay({...sample('nes',{checkpoints:true}),route:['down','right','right','left'],attempt:4,alternate:'up'}),/not available/);
 assert.throws(()=>captureWorldReplay({...sample('dos',{checkpoints:true}),route:['down','right','right','left'],attempt:4,alternate:'up'}),/not available/);
 assert.throws(()=>captureWorldReplay(sample('nes',{checkpoints:1})),/not available/);
 assert.equal('checkpoints' in captureWorldReplay(sample('nes')),false);
 assert.equal('checkpoints' in captureWorldReplay(sample('dos',{checkpoints:false})),false);
});

test('validation accepts a genuine trace on every machine; DOS reports signals and a null position',async()=>{
 for(const target of CHECKPOINT_TARGETS){
  const request=captureWorldReplay(sample(target,{checkpoints:true}));
  const raw=await nativeResult(request);
  const checked=validateWorldReplay(raw,request);
  assert.equal(checked.baseline.checkpoints.length,4,target);assert.equal(checked.alternate.checkpoints.length,4,target);
  assert.deepEqual(checked.baseline.checkpoints.map(c=>c.reading.remaining),[2,2,2,1],target);
  assert.deepEqual(checked.alternate.checkpoints.map(c=>c.reading.remaining),[2,2,2,2],target);
  const positions=checked.alternate.checkpoints.map(c=>c.reading.position);
  assert.deepEqual(positions,target==='dos'?[null,null,null,null]:[17,33,34,34],target);
 }
});

test('DOS checkpoints that borrow a position are rejected, and RAM machines may not omit it',async()=>{
 const dos=captureWorldReplay(sample('dos',{checkpoints:true}));
 const good=await nativeResult(dos);
 const borrowed=clone(good);borrowed.baseline.checkpoints[1].reading.position=33;
 assert.throws(()=>validateWorldReplay(borrowed,dos),/checkpoints did not match/);
 const nes=captureWorldReplay(sample('nes',{checkpoints:true}));
 const raw=await nativeResult(nes);raw.baseline.checkpoints[1].reading.position=null;
 assert.throws(()=>validateWorldReplay(raw,nes),/checkpoints did not match/);
});

test('every machine rejects missing, corrupt, stale and extra checkpoints',async()=>{
 for(const target of CHECKPOINT_TARGETS){
  const request=captureWorldReplay(sample(target,{checkpoints:true}));
  const good=await nativeResult(request);
  const cases={
   missingList:r=>{delete r.baseline.checkpoints;},
   missingOne:r=>{r.alternate.checkpoints.pop();},
   extraEntry:r=>{r.baseline.checkpoints.push(clone(r.baseline.checkpoints[3]));},
   forgedRemaining:r=>{r.alternate.checkpoints[1].reading.remaining=1;},
   forgedBoot:r=>{r.baseline.checkpoints[0].reading.remaining=1;},
   staleStep:r=>{r.baseline.checkpoints[2].step=1;},
   staleDirection:r=>{r.baseline.checkpoints[1].direction='up';},
   stalePrefix:r=>{r.alternate.checkpoints=clone(r.baseline.checkpoints);},
   invalidNumber:r=>{r.baseline.checkpoints[1].reading.remaining=Number.NaN;},
   invalidNull:r=>{r.baseline.checkpoints[0]=null;},
   extraKey:r=>{r.baseline.checkpoints[0].reading.extra=1;},
  };
  for(const [name,mutate] of Object.entries(cases)){
   const raw=clone(good);mutate(raw);
   assert.throws(()=>validateWorldReplay(raw,request),/(checkpoints|emulator reading|Unexpected)/,`${target} ${name}`);
  }
  for(const lane of ['baseline','alternate'])for(let step=0;step<4;step++){
   const raw=clone(good),entry=raw[lane].checkpoints[step];
   entry.reading={...entry.reading,remaining:entry.reading.remaining+1};
   assert.throws(()=>validateWorldReplay(raw,request),/checkpoints did not match/,`${target} ${lane} ${step}`);
  }
  assert.throws(()=>validateWorldReplay(good,{...request,checkpoints:undefined}),/Unexpected checkpoints/,target);
 }
});

test('validation rejects missing, forged, stale, extra, invalid and wrong-target observations',async()=>{
 const request=captureWorldReplay(sample('nes',{checkpoints:true}));
 const good=await nativeResult(request);
 const cases={
  missingList:r=>{delete r.baseline.checkpoints;},
  missingOne:r=>{r.alternate.checkpoints.pop();},
  extraEntry:r=>{r.baseline.checkpoints.push(clone(r.baseline.checkpoints[3]));},
  notArray:r=>{r.baseline.checkpoints={length:4};},
  forgedBootPosition:r=>{r.baseline.checkpoints[0].reading.position=33;},
  forgedMiddleRemaining:r=>{r.alternate.checkpoints[1].reading.remaining=1;},
  forgedTile:r=>{r.baseline.checkpoints[2].reading.tile=0;},
  forgedCollected:r=>{r.alternate.checkpoints[3].reading.tile=0;},
  staleStepDirection:r=>{r.baseline.checkpoints[1].direction='up';},
  staleStep:r=>{r.baseline.checkpoints[2].step=1;},
  stalePrefix:r=>{r.alternate.checkpoints=clone(r.baseline.checkpoints);},
  swappedOrder:r=>{r.baseline.checkpoints.reverse();},
  invalidNumber:r=>{r.baseline.checkpoints[1].reading.position=Number.NaN;},
  invalidString:r=>{r.baseline.checkpoints[1].reading.remaining='2';},
  invalidNull:r=>{r.baseline.checkpoints[0]=null;},
  extraReadingKey:r=>{r.baseline.checkpoints[0].reading.extra=1;},
  missingReadingKey:r=>{delete r.baseline.checkpoints[0].reading.tile;},
  finalDisagrees:r=>{r.baseline.reading.position=34;},
 };
 for(const [name,mutate] of Object.entries(cases)){
  const raw=clone(good);mutate(raw);
  assert.throws(()=>validateWorldReplay(raw,request),/(checkpoints|emulator reading|Unexpected)/,name);
 }
 // Every prefix is verified on its own: forging any single step is caught.
 for(const lane of ['baseline','alternate'])for(let step=0;step<4;step++){
  const raw=clone(good);
  // The last checkpoint reading can share its object with the lane's final reading. Detach a copy so only the checkpoint changes.
  const entry=raw[lane].checkpoints[step];
  entry.reading={...entry.reading};
  const finalBefore=clone(raw[lane].reading);
  entry.reading.remaining+=1;
  assert.deepEqual(raw[lane].reading,finalBefore,`${lane} ${step} final reading unchanged`);
  assert.notEqual(entry.reading.remaining,good[lane].checkpoints[step].reading.remaining,`${lane} ${step} mutated`);
  assert.throws(()=>validateWorldReplay(raw,request),/checkpoints did not match/,`${lane} ${step}`);
 }
 // Wrong target: trace not requested, or result for another machine.
 assert.throws(()=>validateWorldReplay(good,{...request,checkpoints:undefined}),/Unexpected checkpoints/);
 assert.throws(()=>validateWorldReplay(good,{...request,target:'dos',checkpoints:true}),/Unexpected replay result/);
 const dosRequest={...request,target:'dos'};
 // A RAM machine's positions are not DOS evidence.
 assert.throws(()=>validateWorldReplay({...clone(good),target:'dos',observation:observedBy('dos')},dosRequest),/(emulator reading|checkpoints)/);
 assert.throws(()=>validateWorldReplay({...clone(good),target:'atari2600'},{...request,target:'nes'}),/Unexpected replay result/);
});

test('Atari 2600 trace uses the machine-specific exit rule and stays valid on a different cell',async()=>{
 const request=captureWorldReplay(sample('atari2600',{checkpoints:true,cell:18}));
 const raw=await nativeResult(request);
 assert.deepEqual(raw.baseline.checkpoints.map(c=>c.reading.tile),[null,null,null,null]);
 assert.ok(validateWorldReplay(raw,request));
 const wrong=clone(raw);wrong.baseline.checkpoints[0].reading.tile=3;
 assert.throws(()=>validateWorldReplay(wrong,request),/checkpoints did not match/);
});

test('pair: both machines are compared and only the recorded-versus-changed divergence is reported',async()=>{
 const base={...createSampleReplayInput(),checkpoints:true},before=JSON.stringify(base),seen=[];
 const result=await runWorldReplayPair(base,{run:async request=>{seen.push(request);return nativeResult(request);}});
 assert.equal(JSON.stringify(base),before);
 assert.deepEqual(seen.map(r=>[r.target,r.checkpoints]),[['nes',true],['atari2600',true]]);
 assert.ok(Object.isFrozen(seen[0].route));
 assert.equal(result.verdict.kind,'recorded');
 assert.deepEqual(result.trace.targets,['nes','atari2600']);
 assert.equal(result.trace.steps.length,4);
 assert.deepEqual(result.trace.divergence,{step:3,
  recorded:{direction:'right',position:35,remaining:1},changed:{direction:'up',position:34,remaining:2}});
 assert.deepEqual(result.trace.steps.map(s=>s.same),[true,true,true,false]);
 // No device-versus-device difference field exists; devices are only checked for agreement.
 assert.equal(JSON.stringify(result.trace).includes('"tile"'),false);
});

test('pair: every machine pairing runs with checkpoints; DOS pairs compare signals only with null position',async()=>{
 const ram=['nes','gameboy','spectrum','c64','atari','atari2600'];
 for(const targets of [['nes','gameboy'],['gameboy','atari2600'],['spectrum','c64'],['atari','nes'],['dos','atari'],['c64','dos'],['dos','nes']]){
  const seen=[];
  const result=await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{targets,run:async request=>{seen.push(request);return nativeResult(request);}});
  assert.deepEqual(seen.map(r=>r.checkpoints),[true,true],targets.join());
  assert.ok(result.sides.every(s=>s.status==='complete'),targets.join());
  assert.ok(result.verdict,targets.join());
  const hasDos=targets.includes('dos');
  assert.equal(result.trace.positionMeasured,!hasDos,targets.join());
  assert.equal(result.trace.steps.length,4);
  assert.equal(result.trace.divergence.step,3,targets.join());
  assert.deepEqual(result.trace.steps.map(s=>s.same),[true,true,true,false],targets.join());
  assert.deepEqual(result.trace.steps.map(s=>s.recorded.position),hasDos?[null,null,null,null]:[17,33,34,35],targets.join());
  assert.deepEqual(result.trace.steps.map(s=>s.changed.position),hasDos?[null,null,null,null]:[17,33,34,34],targets.join());
 }
 // All six RAM-reading machines can be paired with each other and keep position.
 for(const a of ram)for(const b of ram){
  if(a===b)continue;
  const result=await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{targets:[a,b],run:async request=>nativeResult(request)});
  assert.equal(result.trace.positionMeasured,true,`${a} ${b}`);
  assert.equal(result.trace.divergence.recorded.position,35,`${a} ${b}`);
 }
 const plain=await runWorldReplayPair(createSampleReplayInput(),{run:async request=>{assert.equal('checkpoints' in request,false);return nativeResult(request);}});
 assert.equal('trace' in plain,false);assert.ok(plain.verdict);
 await assert.rejects(runWorldReplayPair({...createSampleReplayInput(),checkpoints:'yes'},{run:async()=>{}}),/checkpoint/);
});

test('pair: DOS and a RAM machine share signal evidence and never borrow a position',async()=>{
 const result=await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{targets:['atari','dos'],run:async request=>nativeResult(request)});
 const [ram,dos]=result.sides;
 assert.ok(ram.evidence.baseline.checkpoints.every(c=>Number.isInteger(c.reading.position)));
 assert.ok(dos.evidence.baseline.checkpoints.every(c=>c.reading.position===null));
 assert.ok(dos.evidence.alternate.checkpoints.every(c=>c.reading.position===null));
 assert.deepEqual(result.trace.steps.map(s=>[s.recorded.remaining,s.changed.remaining]),[[2,2],[2,2],[2,2],[1,2]]);
 assert.equal(JSON.stringify(result.trace).includes('33'),false);
 // The view prints that the position was not measured. See the view test below.
});

test('pair: DOS and a RAM machine that genuinely disagree on signals give no trace and no verdict',async()=>{
 const result=await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{targets:['nes','dos'],run:async request=>{
  const raw=await nativeResult(request);
  if(request.target==='dos'){
   // Corrupt but internally consistent: final reading and last checkpoint both claim 2 signals left.
   raw.baseline.reading={...raw.baseline.reading,remaining:2};
   raw.baseline.checkpoints[3]={...raw.baseline.checkpoints[3],reading:raw.baseline.reading};
  }
  return raw;
 }});
 assert.equal(result.sides[0].status,'complete');
 assert.equal(result.sides[1].status,'failed');
 assert.equal(result.trace,null);assert.equal(result.verdict,null);
 // Two independently valid sides that disagree are refused by judgeTrace itself.
 const agree=await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{targets:['nes','dos'],run:async request=>nativeResult(request)});
 const sides=clone(agree.sides);
 sides[1].evidence.alternate.checkpoints[3].reading.remaining=1;
 assert.equal(judgeTrace(sides),null);
 const bad=clone(agree.sides);
 bad[1].evidence.baseline.checkpoints[2].reading.position=34;
 assert.equal(judgeTrace(bad),null,'a DOS position is never accepted');
 const lost=clone(agree.sides);
 lost[0].evidence.baseline.checkpoints[2].reading.position=null;
 assert.equal(judgeTrace(lost),null,'a RAM machine may not omit position');
});

test('pair: a missing, forged or extra checkpoint fails that side and removes the trace but keeps the other side',async()=>{
 const attacks={
  missing:r=>{delete r.alternate.checkpoints;},
  forged:r=>{r.baseline.checkpoints[3].reading.position=34;},
  extra:r=>{r.baseline.checkpoints.push(clone(r.baseline.checkpoints[3]));},
  stale:r=>{r.baseline.checkpoints[2]={...r.baseline.checkpoints[2],step:5};},
 };
 for(const [name,attack] of Object.entries(attacks)){
  const result=await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{run:async request=>{
   const raw=await nativeResult(request);if(request.target==='atari2600')attack(raw);return raw;
  }});
  assert.equal(result.sides[0].status,'complete',name);assert.equal(result.sides[1].status,'failed',name);
  assert.equal(result.trace,null,name);assert.equal(result.verdict,null,name);
 }
});

test('pair: a runner that omits requested checkpoints is rejected, not accepted as a count-only result',async()=>{
 const result=await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{run:async request=>nativeResult(request,{checkpoints:false})});
 assert.deepEqual(result.sides.map(s=>s.status),['failed','failed']);assert.equal(result.trace,null);
});

test('judgeTrace refuses machines that disagree, incomplete sides and oversize lists',async()=>{
 const pair=await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{run:async request=>nativeResult(request)});
 assert.ok(judgeTrace(pair.sides));
 const tamper=mutate=>{const sides=clone(pair.sides);mutate(sides);return judgeTrace(sides);};
 assert.equal(tamper(s=>{s[1].evidence.alternate.checkpoints[3].reading.position=0;}),null);
 assert.equal(tamper(s=>{s[1].evidence.baseline.checkpoints[0].reading.remaining=0;}),null);
 assert.equal(tamper(s=>{s[1].evidence.baseline.checkpoints.pop();}),null);
 assert.equal(tamper(s=>{s[1].evidence.baseline.checkpoints[1].direction='left';}),null);
 assert.equal(tamper(s=>{delete s[0].evidence.baseline.checkpoints;}),null);
 assert.equal(tamper(s=>{s[1]={target:'atari2600',status:'failed',error:'x'};}),null);
 assert.equal(tamper(s=>{for(const side of s)for(const lane of ['baseline','alternate'])side.evidence[lane].checkpoints.push(side.evidence[lane].checkpoints[3]);}),null);
 assert.equal(judgeTrace(null),null);
});

test('identical routes report no divergence and all-equal steps',()=>{
 const same=[{step:0,direction:null,reading:{tile:2,position:17,remaining:2}}];
 assert.equal(firstCheckpointDivergence(same,clone(same)),null);
 assert.equal(firstCheckpointDivergence(same,[]),null);
 const sides=['nes','atari2600'].map(target=>({target,status:'complete',evidence:{baseline:{checkpoints:same},alternate:{checkpoints:clone(same)}}}));
 assert.equal(judgeTrace(sides).divergence,null);
});

test('world, route and drawing are not mutated by a checkpoint run',async()=>{
 const input={...createSampleReplayInput(),checkpoints:true};
 const before=JSON.stringify(input);
 await runWorldReplayPair(input,{run:async request=>nativeResult(request)});
 assert.equal(JSON.stringify(input),before);
 const world=createWorld();assert.doesNotThrow(()=>validateWorld(world));
});

// ---- view: minimal fake DOM, FAKE runner -------------------------------------------------------------------
class El{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.attrs={};this.hidden=false;this.disabled=false;this._value='';this.open=false;this.className='';this.own='';}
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
 click(){for(const f of this.listeners.click||[])f({type:'click',target:this});}
 focus(o){El.focusLog.push([this,o]);}
 all(){return this.children.flatMap(c=>[c,...c.all()]);}
 find(tag,text){return this.all().find(e=>e.tagName===tag.toUpperCase()&&(text===undefined||e.own===text||e.textContent===text));}
}
El.focusLog=[];
const doc={createElement:tag=>new El(tag)};
const settle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};

function mountView(options){
 const mount=new El('div');
 createWorldReplayView({document:doc,mount,getInput:()=>null,isAvailable:()=>false,pairIsAvailable:()=>true,getRevision:()=>0,...options});
 const section=mount.children[0];
 return {section,requests:[],run:section.find('button','Run the sample on both machines'),
  result:section.all().find(e=>e.className==='world-replay-sample-result')};
}

test('view: sample shows an optional collapsed step table with the first divergence; counts and focus are unchanged',async()=>{
 const requests=[];
 const q=mountView({checkpoints:true,run:async request=>{requests.push(request);return nativeResult(request);}});
 El.focusLog.length=0;
 q.run.click();await settle();
 assert.deepEqual(requests.map(r=>r.checkpoints),[true,true]);
 const [counts,evidence,trace]=q.result.all().filter(e=>e.tagName==='TABLE'||e.tagName==='DETAILS');
 assert.equal(counts.tagName,'TABLE');
 assert.deepEqual(counts.find('tbody').children.map(tr=>tr.children.map(c=>c.textContent)),[['Right (recorded)','1','1'],['Up (changed)','2','2']]);
 assert.ok(evidence.textContent.startsWith('Evidence'));
 assert.equal(trace.className,'world-replay-sample-trace');assert.equal(trace.open,false);
 assert.equal(trace.find('summary').textContent,'Step by step');
 assert.match(trace.textContent,/First difference: after input 3\. Recorded right is at row 3, column 4 with 1 signal left\. Changed up is at row 3, column 3 with 2 signals left\. NES and Atari 2600 agree on position and signal count at every step\./);
 const steps=trace.find('table');
 assert.deepEqual(steps.find('tbody').children.map(tr=>tr.children.map(c=>c.textContent)),[
  ['Boot','row 2, column 2 · 2 signals left','row 2, column 2 · 2 signals left'],
  ['1','down: row 3, column 2 · 2 signals left','down: row 3, column 2 · 2 signals left'],
  ['2','right: row 3, column 3 · 2 signals left','right: row 3, column 3 · 2 signals left'],
  ['3','right: row 3, column 4 · 1 signal left','up: row 3, column 3 · 2 signals left'],
 ]);
 assert.equal(steps.find('tbody').children[3].getAttribute('data-first-difference'),'true');
 assert.ok(steps.find('thead').children[0].children.every(th=>th.getAttribute('scope')==='col'));
 // Only the existing result region takes focus, exactly once; the disclosure never does.
 assert.equal(El.focusLog.filter(([e])=>e===q.result).length,1);
 assert.equal(El.focusLog.some(([e])=>e===trace||e===steps),false);
});

test('view: an injected runner without the option shows no trace and still works',async()=>{
 const requests=[];
 const q=mountView({run:async request=>{requests.push(request);return nativeResult(request,{checkpoints:false});}});
 q.run.click();await settle();
 assert.deepEqual(requests.map(r=>'checkpoints' in r),[false,false]);
 assert.equal(q.result.all().some(e=>e.className==='world-replay-sample-trace'),false);
 assert.ok(q.result.find('table'));
});

test('view: DOS pair shows signals only and labels position as not measured',async()=>{
 const q=mountView({checkpoints:true,run:async request=>nativeResult(request)});
 const selects=q.section.all().filter(e=>e.tagName==='SELECT');
 const second=selects.at(-2);
 assert.equal(second.children.some(o=>o._value==='dos'),true);
 second.value='dos';for(const f of second.listeners.input||[])f({});
 q.run.click();await settle();
 const trace=q.result.all().find(e=>e.className==='world-replay-sample-trace');
 assert.ok(trace);
 assert.match(trace.textContent,/Recorded right has 1 signal left \(position not measured\)\. Changed up has 2 signals left \(position not measured\)\./);
 assert.match(trace.textContent,/NES and DOS agree on signal counts \(position not measured on DOS\) at every step/);
 assert.doesNotMatch(trace.textContent,/row \d+, column/);
 assert.match(q.result.textContent,/Same outcome on both machines/);
});

test('view: a forged checkpoint shows failure and no step table',async()=>{
 const q=mountView({checkpoints:true,run:async request=>{
  const raw=await nativeResult(request);if(request.target==='atari2600')raw.alternate.checkpoints[3].reading.remaining=1;return raw;
 }});
 q.run.click();await settle();
 assert.equal(q.result.all().some(e=>e.className==='world-replay-sample-trace'),false);
 assert.match(q.result.textContent,/No verdict/);
 assert.match(q.result.find('tbody').children[0].children[2].textContent,/^Failed:/);
});

// ---- route split: DOS counts signals, Game Boy alone supplies the position ------------------------------------
const pairSides=async targets=>(await runWorldReplayPair({...createSampleReplayInput(),checkpoints:true},{targets,run:async request=>nativeResult(request)})).sides;
const EXPECTED_SPLIT={machine:'gameboy',step:3,recorded:{direction:'right',position:35},changed:{direction:'up',position:34}};

test('split: DOS and Game Boy give the same Game Boy position in either order, and DOS never supplies one',async()=>{
 for(const targets of [['dos','gameboy'],['gameboy','dos']]){
  const sides=await pairSides(targets);
  const before=JSON.stringify(sides);
  assert.deepEqual(judgeRouteSplit(sides),EXPECTED_SPLIT,targets.join());
  assert.equal(JSON.stringify(sides),before,'inputs are not mutated');
  const dos=sides.find(s=>s.target==='dos');
  assert.ok(dos.evidence.baseline.checkpoints.every(c=>c.reading.position===null));
 }
});

test('split: missing, malformed or contradictory data suppresses it',async()=>{
 const base=await pairSides(['dos','gameboy']);
 assert.ok(judgeRouteSplit(base));
 const gb=s=>s.find(x=>x.target==='gameboy').evidence,dos=s=>s.find(x=>x.target==='dos').evidence;
 const cases={
  noGbList:s=>{delete gb(s).baseline.checkpoints;},
  noGbAlternateList:s=>{delete gb(s).alternate.checkpoints;},
  noDosList:s=>{delete dos(s).alternate.checkpoints;},
  gbListNotArray:s=>{gb(s).baseline.checkpoints={length:4};},
  gbShort:s=>{gb(s).alternate.checkpoints.pop();},
  gbEntryNull:s=>{gb(s).baseline.checkpoints[1]=null;},
  gbNoReading:s=>{delete gb(s).baseline.checkpoints[2].reading;},
  gbNullPosition:s=>{gb(s).baseline.checkpoints[2].reading.position=null;},
  gbStringPosition:s=>{gb(s).alternate.checkpoints[3].reading.position='34';},
  gbFractionPosition:s=>{gb(s).alternate.checkpoints[3].reading.position=33.5;},
  gbNaNPosition:s=>{gb(s).alternate.checkpoints[3].reading.position=Number.NaN;},
  gbNegativePosition:s=>{gb(s).alternate.checkpoints[3].reading.position=-1;},
  gbOutOfRangePosition:s=>{gb(s).baseline.checkpoints[3].reading.position=192;},
  dosBorrowsPosition:s=>{for(const lane of ['baseline','alternate'])dos(s)[lane].checkpoints[1].reading.position=33;},
  dosRemainingDisagrees:s=>{dos(s).baseline.checkpoints[3].reading.remaining=2;},
  dosAlternateRemainingDisagrees:s=>{dos(s).alternate.checkpoints[3].reading.remaining=1;},
  gbRemainingDisagrees:s=>{gb(s).baseline.checkpoints[0].reading.remaining=1;},
  noDivergenceInCounts:s=>{for(const e of [gb(s),dos(s)])e.baseline.checkpoints[3].reading.remaining=2;},
  samePositionAtSplit:s=>{gb(s).alternate.checkpoints[3].reading.position=35;},
  differentPositionBeforeSplit:s=>{gb(s).alternate.checkpoints[1].reading.position=32;},
  directionDisagrees:s=>{gb(s).alternate.checkpoints[3].direction='left';},
  stepDisagrees:s=>{for(const e of [gb(s),dos(s)])e.baseline.checkpoints[2].step=7;},
  gbObservationForged:s=>{gb(s).observation='packed-ram';},
  dosObservationForged:s=>{dos(s).observation='ram';},
  gbSideFailed:s=>{const i=s.findIndex(x=>x.target==='gameboy');s[i]={target:'gameboy',status:'failed',error:'x'};},
  dosSideCancelled:s=>{const i=s.findIndex(x=>x.target==='dos');s[i]={target:'dos',status:'cancelled'};},
  oneSideOnly:s=>{s.pop();},
  threeSides:s=>{s.push(clone(s[0]));},
 };
 for(const [name,mutate] of Object.entries(cases)){
  const sides=clone(base);mutate(sides);
  assert.equal(judgeRouteSplit(sides),null,name);
 }
 for(const bad of [null,undefined,{},'x',[],[null,null],[{},{}]])assert.equal(judgeRouteSplit(bad),null);
 // A throwing getter must not escape.
 const hostile=clone(base);Object.defineProperty(hostile[0],'evidence',{get(){throw Error('boom');}});
 assert.equal(judgeRouteSplit(hostile),null);
});

test('split: any pair other than DOS with Game Boy is suppressed',async()=>{
 for(const targets of [['nes','dos'],['dos','nes'],['dos','atari'],['c64','dos'],['dos','atari2600'],['spectrum','dos'],
  ['gameboy','nes'],['gameboy','atari2600'],['atari','gameboy'],['nes','atari2600'],['spectrum','c64']]){
  const sides=await pairSides(targets);
  assert.equal(judgeRouteSplit(sides),null,targets.join());
 }
});

function mountSplitView(){
 const mount=new El('div');
 const api=createWorldReplayView({document:doc,mount,getInput:()=>null,isAvailable:()=>false,pairIsAvailable:()=>true,getRevision:()=>0,
  checkpoints:true,run:async request=>nativeResult(request)});
 const section=mount.children[0];
 const selects=section.all().filter(e=>e.tagName==='SELECT');
 const choose=(select,value)=>{select.value=value;for(const f of select.listeners.input||[])f({});};
 const [first,second,prediction]=selects.slice(-3);
 return {api,section,choose,first,second,prediction,
  run:section.find('button','Run the sample on both machines'),
  result:section.all().find(e=>e.className==='world-replay-sample-result'),
  line:()=>section.all().find(e=>e.className==='world-replay-sample-split')};
}

test('view: DOS with Game Boy prints one line naming Game Boy position and DOS signal counts only, and reset removes it',async()=>{
 const SPLIT_LINE='Where the routes split: after input 3, Game Boy recorded Right at row 3, column 4; changed Up at row 3, column 3. DOS measured signal count only.';
 for(const [a,b] of [['dos','gameboy'],['gameboy','dos']]){
  const q=mountSplitView();
  q.choose(q.first,a);q.choose(q.second,b);
  assert.equal(q.line(),undefined,'no line before a run');
  q.run.click();await settle();
  const line=q.line();
  assert.ok(line,`${a}/${b}`);
  assert.equal(line.tagName,'P');
  assert.equal(line.textContent,SPLIT_LINE);
  assert.equal(q.section.all().filter(e=>e.className==='world-replay-sample-split').length,1);
  assert.doesNotMatch(line.textContent,/NES|Atari|DOS (recorded|changed|at)/);
  assert.match(q.result.textContent,/Same outcome on both machines/);
  assert.equal(q.result.hidden,false);
  // Changing a control resets the sample result and the line with it.
  q.choose(q.prediction,'changed');
  assert.equal(q.line(),undefined,'line gone after a control change');
  assert.equal(q.result.hidden,true);
  // Run again, then reset through invalidate.
  q.run.click();await settle();
  assert.equal(q.line().textContent,SPLIT_LINE);
  q.api.invalidate();
  assert.equal(q.line(),undefined,'line gone after invalidate');
  assert.equal(q.result.hidden,true);
 }
});

test('view: no split line for the default pair, a failed side or a pair without DOS and Game Boy',async()=>{
 const q=mountSplitView();
 q.run.click();await settle();
 assert.ok(q.result.find('table'));
 assert.equal(q.line(),undefined,'NES and Atari 2600');
 for(const [a,b] of [['gameboy','nes'],['dos','nes'],['gameboy','atari']]){
  q.choose(q.first,a);q.choose(q.second,b);
  q.run.click();await settle();
  assert.ok(q.result.find('table'),`${a}/${b}`);
  assert.equal(q.line(),undefined,`${a}/${b}`);
 }
 // A forged Game Boy checkpoint fails that side, so no verdict and no line.
 const mount=new El('div');
 createWorldReplayView({document:doc,mount,getInput:()=>null,isAvailable:()=>false,pairIsAvailable:()=>true,getRevision:()=>0,checkpoints:true,
  run:async request=>{const raw=await nativeResult(request);if(request.target==='gameboy')raw.alternate.checkpoints[3].reading.position=35;return raw;}});
 const section=mount.children[0],selects=section.all().filter(e=>e.tagName==='SELECT').slice(-3);
 for(const [select,value] of [[selects[0],'dos'],[selects[1],'gameboy']]){select.value=value;for(const f of select.listeners.input||[])f({});}
 section.find('button','Run the sample on both machines').click();await settle();
 const result=section.all().find(e=>e.className==='world-replay-sample-result');
 assert.match(result.textContent,/No verdict/);
 assert.equal(section.all().some(e=>e.className==='world-replay-sample-split'),false);
});
