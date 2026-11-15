// Independent pure-boundary tests. Synthetic trace summaries are deliberate
// fixtures, not evidence that an imported JSON object is an authentic replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureCellPrediction,evaluateCellPrediction,CELL_PREDICTION_SCOPE} from '../src/cell-prediction.mjs';

const keys=['inputSha256','sourceSha256','binarySha256','frameSha256'];
const reference=()=>Object.fromEntries(keys.map((key,index)=>[key,'abcd'[index].repeat(64)]));
function prediction(overrides={}){return {cellIndex:18,step:1,value:0,routeLength:2,reference:reference(),...overrides};}
function trace(){return {
  format:'second-life-world-cell-trace-summary',version:1,cellIndex:18,
  identities:{...reference(),linkerDebugSha256:'e'.repeat(64)},
  checkpoints:[
    {step:0,direction:null,frame:60,expectedValue:2,observedValue:2,position:17,remaining:1,won:0},
    {step:1,direction:'right',frame:68,expectedValue:0,observedValue:0,position:18,remaining:0,won:0},
    {step:2,direction:'right',frame:76,expectedValue:0,observedValue:0,position:19,remaining:0,won:1},
  ],sourceLine:'UNUSED GENERATED SOURCE',romValue:2,ramAddress:0x312,
};}

test('capture is a bounded independent immutable commitment and does not mutate its input',()=>{
  const raw=prediction(),before=structuredClone(raw),captured=captureCellPrediction(raw);
  assert.deepEqual(raw,before);assert.deepEqual(captured,before);assert.notEqual(captured,raw);assert.notEqual(captured.reference,raw.reference);
  raw.cellIndex=19;raw.step=2;raw.value=3;raw.routeLength=256;raw.reference.frameSha256='f'.repeat(64);
  assert.deepEqual(captured,before);assert.ok(Object.isFrozen(captured));assert.ok(Object.isFrozen(captured.reference));
  assert.throws(()=>{captured.value=2;},TypeError);assert.throws(()=>{captured.reference.inputSha256='f'.repeat(64);},TypeError);
});

test('capture accepts both cell bounds, all four tile values, initial and terminal checkpoints',()=>{
  for(const cellIndex of [0,191])for(const routeLength of [1,256])for(const step of [0,routeLength])for(const value of [0,1,2,3]){
    const raw=prediction({cellIndex,routeLength,step,value});assert.deepEqual(captureCellPrediction(raw),raw);
  }
});

for(const [field,values]of [
  ['cellIndex',[-1,-0,192,1.5,'18',NaN,Infinity,null,undefined]],
  ['routeLength',[-1,-0,0,257,1.5,'2',NaN,Infinity,null,undefined]],
  ['step',[-1,-0,3,1.5,'1',NaN,Infinity,null,undefined]],
  ['value',[-1,-0,4,1.5,'0',NaN,Infinity,null,undefined]],
])test('capture rejects every malformed '+field,()=>{
  for(const value of values)assert.throws(()=>captureCellPrediction(prediction({[field]:value})),undefined,`${field}=${String(value)}`);
});

for(const [name,mutate]of [
  ['extra key',p=>{p.extra=true;}],['symbol key',p=>{p[Symbol('extra')]=1;}],
  ['hidden extra key',p=>Object.defineProperty(p,'extra',{value:1})],
  ['null prototype',p=>Object.setPrototypeOf(p,null)],['custom prototype',p=>Object.setPrototypeOf(p,{})],
  ['missing field',p=>delete p.value],['nonenumerable field',p=>Object.defineProperty(p,'value',{enumerable:false})],
  ['extra reference key',p=>{p.reference.extra=true;}],['reference symbol',p=>{p.reference[Symbol('extra')]=1;}],
  ['missing reference hash',p=>delete p.reference.inputSha256],
  ['reference null prototype',p=>Object.setPrototypeOf(p.reference,null)],
])test('capture rejects '+name,()=>{const raw=prediction();mutate(raw);assert.throws(()=>captureCellPrediction(raw));});

for(const key of keys)test('capture rejects malformed '+key,()=>{
  for(const value of ['', 'a'.repeat(63),'a'.repeat(65),'a'.repeat(64)+'\n','a'.repeat(64)+'\r\n','A'.repeat(64),'g'.repeat(64),0,null,{}]){
    const raw=prediction();raw.reference[key]=value;assert.throws(()=>captureCellPrediction(raw));
  }
});

test('capture rejects accessors without invoking them, including nested reference hashes',()=>{
  for(const key of ['cellIndex','step','value','routeLength','reference',...keys]){
    const raw=prediction(),owner=keys.includes(key)?raw.reference:raw;let reads=0;
    Object.defineProperty(owner,key,{enumerable:true,get(){reads++;throw Error('getter must never run');}});
    assert.throws(()=>captureCellPrediction(raw));assert.equal(reads,0,key);
  }
});

test('capture rejects non-record inputs without coercion',()=>{
  for(const value of [null,undefined,0,'prediction',[],new Date(),()=>{}])assert.throws(()=>captureCellPrediction(value));
});

test('feedback compares one committed guess with its selected observed byte, not initial ROM or another checkpoint',()=>{
  for(const [step,value,matched,observedValue]of [[0,2,true,2],[0,0,false,2],[1,0,true,0],[1,2,false,0],[2,3,false,0]]){
    const result=evaluateCellPrediction(prediction({step,value}),trace());
    assert.equal(result.step,step);assert.equal(result.predictedValue,value);assert.equal(result.observedValue,observedValue);assert.equal(result.matched,matched);
    assert.equal(result.frame,60+8*step);assert.ok(Object.isFrozen(result));assert.ok(Object.isFrozen(result.reference));
  }
  const changed=trace();changed.checkpoints[1].expectedValue=changed.checkpoints[1].observedValue=3;
  assert.equal(evaluateCellPrediction(prediction({value:0}),changed).matched,false);
  assert.equal(evaluateCellPrediction(prediction({value:3}),changed).matched,true);
});

test('feedback is minimal, independent of mutable inputs, and does not include a score, route or answer collection',()=>{
  const p=prediction(),t=trace(),result=evaluateCellPrediction(p,t);
  assert.deepEqual(Object.keys(result).sort(),['cellIndex','step','predictedValue','observedValue','matched','frame','position','remaining','won','reference'].sort());
  assert.equal(Object.hasOwn(result,'checkpoints'),false);assert.equal(Object.hasOwn(result,'grade'),false);
  p.value=3;p.reference.inputSha256='f'.repeat(64);t.checkpoints[1].observedValue=3;t.identities.sourceSha256='f'.repeat(64);
  assert.equal(result.observedValue,0);assert.equal(result.predictedValue,0);assert.deepEqual(result.reference,reference());
  assert.match(CELL_PREDICTION_SCOPE,/one (?:prediction|guess)/i);assert.match(CELL_PREDICTION_SCOPE,/route/i);assert.match(CELL_PREDICTION_SCOPE,/not.*(?:score|grade|skill)|does not measure expertise/i);
});

for(const key of keys)test('evaluation binds the committed '+key,()=>{
  const t=trace();t.identities[key]='f'.repeat(64);assert.throws(()=>evaluateCellPrediction(prediction(),t));
});

for(const [name,mutate]of [
  ['wrong format',t=>{t.format='imported-result';}],['wrong version',t=>{t.version=2;}],
  ['wrong selected cell',t=>{t.cellIndex=19;}],['wrong cell type',t=>{t.cellIndex='18';}],
  ['missing checkpoint',t=>{t.checkpoints.pop();}],['extra checkpoint',t=>{t.checkpoints.push({...t.checkpoints[2]});}],
  ['oversize checkpoint array',t=>{t.checkpoints=Array(258).fill(t.checkpoints[0]);}],
  ['sparse checkpoint array',t=>{delete t.checkpoints[0];}],['checkpoint array extra key',t=>{t.checkpoints.extra=1;}],
  ['checkpoint array symbol',t=>{t.checkpoints[Symbol('x')]=1;}],
  ['array subclass',t=>Object.setPrototypeOf(t.checkpoints,Object.create(Array.prototype))],
  ['hidden checkpoint entry',t=>Object.defineProperty(t.checkpoints,'0',{enumerable:false})],
  ['out-of-order step',t=>{t.checkpoints[0].step=1;}],['negative zero step',t=>{t.checkpoints[0].step=-0;}],['noninteger step',t=>{t.checkpoints[1].step=1.5;}],
  ['initial direction',t=>{t.checkpoints[0].direction='right';}],['invalid direction',t=>{t.checkpoints[1].direction='north';}],
  ['wrong frame',t=>{t.checkpoints[1].frame=69;}],['frame string',t=>{t.checkpoints[1].frame='68';}],
  ['inconsistent expectation',t=>{t.checkpoints[1].expectedValue=2;}],
  ['invalid unselected observed byte',t=>{t.checkpoints[0].observedValue=255;}],
  ['invalid unselected expected byte',t=>{t.checkpoints[0].expectedValue=-1;}],
  ['string observed byte',t=>{t.checkpoints[1].observedValue='0';}],
  ['extra checkpoint field',t=>{t.checkpoints[0].answer=2;}],
  ['null-prototype checkpoint',t=>Object.setPrototypeOf(t.checkpoints[0],null)],
  ['out-of-range player',t=>{t.checkpoints[0].position=192;}],
  ['negative remaining',t=>{t.checkpoints[0].remaining=-1;}],
  ['invalid win state',t=>{t.checkpoints[0].won=2;}],
  ['trace null prototype',t=>Object.setPrototypeOf(t,null)],
  ['identity null prototype',t=>Object.setPrototypeOf(t.identities,null)],
])test('evaluation fails closed on '+name,()=>{const t=trace();mutate(t);assert.throws(()=>evaluateCellPrediction(prediction(),t));});

test('evaluation rejects all accessed getters without executing them',()=>{
  const paths=[['trace','format'],['trace','version'],['trace','cellIndex'],['trace','identities'],['trace','checkpoints'],['identities','inputSha256'],['array','0'],['point','observedValue'],['point','expectedValue'],['point','frame']];
  for(const [where,key]of paths){
    const t=trace();let reads=0;const owner=where==='trace'?t:where==='identities'?t.identities:where==='array'?t.checkpoints:t.checkpoints[0];
    Object.defineProperty(owner,key,{enumerable:true,get(){reads++;throw Error('getter must never run');}});
    assert.throws(()=>evaluateCellPrediction(prediction(),t));assert.equal(reads,0,where+'.'+key);
  }
});

test('unrelated linkage fields are not evaluated or echoed by the pure feedback helper',()=>{
  const t=trace();let reads=0;Object.defineProperty(t,'sourceLine',{enumerable:true,get(){reads++;throw Error('not a feedback field');}});
  assert.equal(evaluateCellPrediction(prediction(),t).matched,true);assert.equal(reads,0);
});

test('evaluation rejects negative zero selected cell even when the commitment is cell zero',()=>{
  const t=trace();t.cellIndex=-0;assert.throws(()=>evaluateCellPrediction(prediction({cellIndex:0}),t));
});

test('evaluation rejects malformed hashes in either reference or trace identity',()=>{
  for(const key of keys){
    const t=trace();t.identities[key]+='\n';assert.throws(()=>evaluateCellPrediction(prediction(),t));
  }
});

test('maximum route has exactly 257 checkpoints and terminal step 256',()=>{
  const t=trace();t.checkpoints=Array.from({length:257},(_,step)=>({step,direction:step?'left':null,frame:60+8*step,expectedValue:0,observedValue:0,position:17,remaining:0,won:0}));
  const result=evaluateCellPrediction(prediction({step:256,routeLength:256}),t);assert.equal(result.frame,2108);assert.equal(result.matched,true);
});
