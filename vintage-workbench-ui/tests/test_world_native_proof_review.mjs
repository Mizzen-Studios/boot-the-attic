// Assistant review regressions. Explicit fake compiler/core protocol tests, not native evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureWorldRoute,proveWorldRoute} from '../src/world-native-proof.mjs';
import {createWorld} from '../src/world-foundry-core.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {createWorldPlaytest} from '../src/world-playtest.mjs';
import {sha256} from '../src/ghost-byte-proof.mjs';
const fixture=()=>({world:createWorld(),pixels:createFoundryPixels(),route:['left']});
const compile=async source=>{const program=new Uint8Array(40976);return {program,sourceSha256:await sha256(source),binarySha256:await sha256(program),compilerVersion:'explicit fake unit-test compiler'};};
function fakeCore(input){
  const game=createWorldPlaytest(input.world);let disposed=false;
  return {key(code,pressed){if(pressed)game.move({ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[code]);},releaseKeys(){},frame(){return {rgba:new Uint8ClampedArray(245760)};},inspect(address,length){const s=game.snapshot();return {ram:address===0x300?new Uint8Array(s.tiles):new Uint8Array([address===0?s.position:address===3?s.remaining:Number(s.won)])};},async dispose(){await Promise.resolve();disposed=true;},get disposed(){return disposed;}};
}
test('rejecting invalid direction objects never invokes a toJSON getter',()=>{
  const input=fixture();let invoked=false;const direction={};Object.defineProperty(direction,'toJSON',{get(){invoked=true;throw Error('unexpected getter');}});input.route=[direction];assert.throws(()=>captureWorldRoute(input),/direction string/);assert.equal(invoked,false);
});
test('abort during asynchronous core acquisition still awaits disposal',async()=>{
  const input=fixture(),controller=new AbortController(),core=fakeCore(input);
  await assert.rejects(proveWorldRoute(input,{compile,signal:controller.signal,createCore:async()=>{controller.abort();return core;}}),{name:'AbortError'});assert.equal(core.disposed,true);
});
test('abort from complete notification cannot return a successful proof',async()=>{
  const input=fixture(),controller=new AbortController(),core=fakeCore(input);
  await assert.rejects(proveWorldRoute(input,{compile,signal:controller.signal,createCore:()=>core,onProgress:p=>{if(p.stage==='complete')controller.abort();}}),{name:'AbortError'});assert.equal(core.disposed,true);
});
test('throwing completion callback has already disposed the actual core instance',async()=>{
  const input=fixture(),core=fakeCore(input);
  await assert.rejects(proveWorldRoute(input,{compile,createCore:()=>core,onProgress:p=>{if(p.stage==='complete')throw Error('callback failed');}}),/callback failed/);assert.equal(core.disposed,true);
});
