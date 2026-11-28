import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld} from '../src/world-foundry-core.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {createWorldPlaytest} from '../src/world-playtest.mjs';
import {splitReplayRoutes} from '../src/world-route-comparison.mjs';
import {observedBy} from '../src/world-replay-contract.mjs';
import {DEFAULT_PAIR_TARGETS,judgePair,runWorldReplayPair,scorePrediction,validatePairTargets} from '../src/world-replay-pair.mjs';

const hash=ch=>ch.repeat(64);
const input=()=>({world:createWorld(),pixels:createFoundryPixels(),route:['right','right'],attempt:2,alternate:'down',cell:37});

/** Build a well-formed mock result for a request, mirroring what a real native run must report. */
function evidenceFor(request,patch=()=>{}){
 const lanes=splitReplayRoutes(request.route,request.attempt,request.alternate);
 const lane=name=>{
  const model=createWorldPlaytest(request.world);let s=model.snapshot();
  for(const move of lanes[name])s=model.move(move);
  const tile=request.target==='atari2600'&&request.world.tiles[request.cell]===3?null:s.tiles[request.cell];
  return {direction:lanes[name].at(-1),reading:{tile:request.target==='dos'?null:tile,position:request.target==='dos'?null:s.position,remaining:s.remaining}};
 };
 const result={target:request.target,cell:request.cell,attempt:request.attempt,observation:observedBy(request.target),
  sourceSha256:hash('a'),binarySha256:hash(request.target==='nes'?'b':'c'),baseline:lane('baseline'),alternate:lane('alternate')};
 patch(result);return result;
}

test('defaults to NES and Atari 2600 and accepts all seven offered machines',()=>{
 assert.deepEqual([...DEFAULT_PAIR_TARGETS],['nes','atari2600']);
 for(const t of ['gameboy','nes','spectrum','c64','dos','atari','atari2600'])assert.deepEqual(validatePairTargets([t,t==='nes'?'dos':'nes']).length,2);
 assert.throws(()=>validatePairTargets(['nes','nes']),/different/);
 assert.throws(()=>validatePairTargets(['nes','amiga']),/offered/);
 assert.throws(()=>validatePairTargets(['nes']),/two/);
});

test('runs sequentially with identical, unchanged world, drawing and route; verdict only compares remaining signals',async()=>{
 const base=input(),before=JSON.stringify(base),seen=[],order=[];let active=0;
 const run=async(request,{onProgress})=>{
  assert.equal(++active,1,'sides must not overlap');order.push(request.target);
  seen.push(JSON.stringify({...request,target:undefined}));
  assert.ok(Object.isFrozen(request.world)&&Object.isFrozen(request.route));
  onProgress({stage:'build'});onProgress({stage:'replay'});
  await Promise.resolve();active--;return evidenceFor(request);
 };
 const progress=[];
 const result=await runWorldReplayPair(base,{run,prediction:'same',onProgress:p=>progress.push(`${p.target}:${p.stage}`)});
 assert.deepEqual(order,['nes','atari2600']);
 assert.equal(seen[0],seen[1]);
 assert.equal(JSON.stringify(base),before);
 assert.deepEqual(progress,['nes:start','nes:build','nes:replay','atari2600:start','atari2600:build','atari2600:replay']);
 const kindOf=e=>e.alternate.reading.remaining<e.baseline.reading.remaining?'changed':e.baseline.reading.remaining<e.alternate.reading.remaining?'recorded':'same';
 const kind=kindOf(result.sides[0].evidence);
 assert.equal(result.verdict.kind,kind);
 assert.deepEqual(result.sides.map(s=>[s.target,s.status,s.evidence.observation]),[['nes','complete','ram'],['atari2600','complete','packed-ram']]);
 assert.deepEqual(result.score,{prediction:'same',outcome:kind==='same'?'correct':'incorrect'});
 assert.notEqual(result.sides[0].evidence.binarySha256,result.sides[1].evidence.binarySha256);
 assert.equal(JSON.stringify(result).includes('equivalen'),false);
});

test('predictions are scored only against a verified verdict',async()=>{
 // Readings are checked against the recorded route, so a machine reporting a
 // different count is rejected as a failed side instead of becoming a verdict.
 const base=input();
 const unsure=await runWorldReplayPair(base,{run:async request=>evidenceFor(request),prediction:'unsure'});
 assert.equal(unsure.score.outcome,'unsure');
 const disagree=await runWorldReplayPair(base,{run:async request=>evidenceFor(request,r=>{if(request.target==='atari2600')r.alternate.reading.remaining+=1;}),prediction:'changed'});
 assert.equal(disagree.verdict,null);assert.equal(disagree.score.outcome,'unscored');
 const none=await runWorldReplayPair(base,{run:async request=>evidenceFor(request)});
 assert.equal(none.score.outcome,'none');
 const first=none.sides[0].evidence;
 const expected=first.alternate.reading.remaining<first.baseline.reading.remaining?'changed':first.baseline.reading.remaining<first.alternate.reading.remaining?'recorded':'same';
 assert.equal(none.verdict.kind,expected);
 const wrongGuess=['recorded','changed','same'].find(k=>k!==expected);
 const wrong=await runWorldReplayPair(base,{run:async request=>evidenceFor(request),prediction:wrongGuess});
 assert.equal(wrong.verdict.kind,expected);assert.equal(wrong.score.outcome,'incorrect');
 const right=await runWorldReplayPair(base,{run:async request=>evidenceFor(request),prediction:expected});
 assert.equal(right.score.outcome,'correct');
});

const side=(target,recorded,changed)=>({target,status:'complete',evidence:{baseline:{reading:{remaining:recorded}},alternate:{reading:{remaining:changed}}}});

test('verdict names which move leaves fewer signals and never exposes a different outcome',()=>{
 assert.equal(judgePair([side('nes',3,1),side('atari2600',3,1)]).kind,'changed');
 assert.equal(judgePair([side('nes',1,3),side('atari2600',1,3)]).kind,'recorded');
 assert.equal(judgePair([side('nes',2,2),side('atari2600',2,2)]).kind,'same');
 assert.deepEqual(judgePair([side('nes',3,1),side('atari2600',3,1)]).remaining.map(r=>[r.target,r.recorded,r.changed]),[['nes',3,1],['atari2600',3,1]]);
 // Hypothetical machine mismatch or malformed counts: no verdict.
 for(const bad of [
  [side('nes',3,1),side('atari2600',3,2)],
  [side('nes',3,1),side('atari2600',2,1)],
  [side('nes',-1,1),side('atari2600',-1,1)],
  [side('nes',1.5,1),side('atari2600',1.5,1)],
  [side('nes','3',1),side('atari2600','3',1)],
  [side('nes',3,1),{target:'atari2600',status:'failed',error:'x'}],
  [side('nes',3,1)],[null,null],null,
 ])assert.equal(judgePair(bad),null,JSON.stringify(bad));
 for(const kind of ['different','agree'])assert.equal(judgePair([side('nes',3,1),side('atari2600',3,1)]).kind===kind,false);
});

test('prediction scoring covers recorded, changed, same, unsure, none and no verdict',()=>{
 const v=kind=>({kind,remaining:[]});
 for(const kind of ['recorded','changed','same']){
  for(const guess of ['recorded','changed','same'])assert.equal(scorePrediction(guess,v(kind)).outcome,guess===kind?'correct':'incorrect');
  assert.equal(scorePrediction('unsure',v(kind)).outcome,'unsure');
  assert.equal(scorePrediction('none',v(kind)).outcome,'none');
 }
 for(const guess of ['recorded','changed','same','unsure','none'])assert.equal(scorePrediction(guess,null).outcome,'unscored');
 assert.deepEqual(scorePrediction('changed',v('changed')),{prediction:'changed',outcome:'correct'});
});

test('the retired different-outcome prediction is rejected',async()=>{
 await assert.rejects(runWorldReplayPair(input(),{run:async request=>evidenceFor(request),prediction:'different'}),/prediction/);
});

test('partial failure yields no verdict and keeps the other side',async()=>{
 const run=async request=>{if(request.target==='atari2600')throw Error('Compiler crashed.');return evidenceFor(request);};
 const result=await runWorldReplayPair(input(),{run,prediction:'same'});
 assert.equal(result.verdict,null);assert.equal(result.score.outcome,'unscored');
 assert.deepEqual(result.sides.map(s=>s.status),['complete','failed']);
 assert.match(result.sides[1].error,/Compiler crashed/);
 const first=await runWorldReplayPair(input(),{run:async request=>{if(request.target==='nes')throw 'bad';return evidenceFor(request);}});
 assert.equal(first.verdict,null);assert.equal(first.sides[0].error,'Replay failed.');assert.equal(first.sides[1].status,'complete');
});

test('malformed or mismatched evidence is rejected as a failed side',async()=>{
 const cases=[
  null,{},'text',
  r=>{r.baseline.reading.remaining=99;},
  r=>{r.binarySha256='xyz';},
  r=>{r.observation='ram-fake';},
  r=>{r.cell=0;},
  r=>{r.target='nes';r.attempt=1;},
  r=>{delete r.alternate;},
 ];
 for(const bad of cases){
  const result=await runWorldReplayPair(input(),{targets:['atari2600','nes'],run:async request=>{
   if(request.target==='nes')return evidenceFor(request);
   return typeof bad==='function'?evidenceFor(request,bad):bad;
  }});
  assert.equal(result.sides[0].status,'failed',JSON.stringify(bad));assert.equal(result.verdict,null);
 }
});

test('aborting before, during, and after the first side cancels without a verdict and ignores late results',async()=>{
 const pre=new AbortController();pre.abort();
 await assert.rejects(runWorldReplayPair(input(),{run:async()=>{throw Error('no');},signal:pre.signal}),{name:'AbortError'});

 const during=new AbortController();let calls=0,release;
 const gate=new Promise(r=>release=r);
 const pending=runWorldReplayPair(input(),{signal:during.signal,run:async request=>{calls++;await gate;return evidenceFor(request);}});
 await Promise.resolve();during.abort();release();
 const result=await pending;
 assert.equal(calls,1);assert.equal(result.verdict,null);assert.deepEqual(result.sides.map(s=>s.status),['cancelled','cancelled']);

 const between=new AbortController();
 const afterFirst=await runWorldReplayPair(input(),{signal:between.signal,run:async request=>{
  const r=evidenceFor(request);if(request.target==='nes')between.abort();return r;
 }});
 assert.equal(afterFirst.verdict,null);assert.equal(afterFirst.sides[1].status,'cancelled');
});

test('invalid targets, predictions, runner and route input fail before any run',async()=>{
 let calls=0;const run=async()=>{calls++;};
 await assert.rejects(runWorldReplayPair(input(),{run,targets:['nes','nes']}),/different/);
 await assert.rejects(runWorldReplayPair(input(),{run,prediction:'maybe'}),/prediction/);
 await assert.rejects(runWorldReplayPair(input(),{}),/runner/);
 await assert.rejects(runWorldReplayPair({...input(),cell:500},{run}),/map cell/);
 assert.equal(calls,0);
});

test('a runner cannot alter the captured input seen by the next machine',async()=>{
 const base=input(),seen=[];
 const result=await runWorldReplayPair(base,{run:async request=>{
  seen.push(JSON.stringify(request.world));
  try{request.world.tiles[34]=1;}catch{}
  try{request.route.push('up');}catch{}
  return evidenceFor(request);
 }});
 assert.equal(seen[0],seen[1]);assert.ok(['recorded','changed','same'].includes(result.verdict.kind));
 assert.equal(base.world.tiles[34],0);assert.deepEqual(base.route,['right','right']);
});
