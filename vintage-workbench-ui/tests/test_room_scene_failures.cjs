'use strict';
// Real Three geometry with renderer/DOM doubles; not rendered WebGL acceptance.
const test=require('node:test'),assert=require('node:assert/strict');
const setup=require('./fixtures/room-scene-harness.cjs');
const harness=setup((value,message)=>assert.ok(value,message));
function cleaned(e,error){
 assert.equal(e.errors.length,1);assert.equal(e.errors[0],error);
 assert.equal(e.renderer.disposed,true);assert.equal(e.callbacks.size,0);
 assert.equal(e.container.children.length,0);assert.equal(e.observer.disconnected,true);
 assert.equal(e.mediaListeners.size,0);assert.equal(Object.keys(e.renderer.domElement.listeners).length,0);
 e.step(100);e.api.dispose();assert.equal(e.errors.length,1);assert.equal(e.callbacks.size,0);
}
test('first screen-layout failure reports its cause and releases scene resources',async()=>{
 const {environment}=await harness,error=new Error('Screen projection unavailable');
 const e=environment(390,844,{onLayout(){throw error;}});cleaned(e,error);
});
test('late layout failure and camera update failure enter the same fallback boundary',async()=>{
 const {environment}=await harness;
 for(const stage of ['layout','camera']){
  const error=new Error(stage+' failure');let fail=false;
  const e=environment(900,675,{onLayout(){if(fail)throw error;}});
  if(stage==='camera')e.renderer.camera.lookAt=()=>{throw error;};else fail=true;
  assert.doesNotThrow(()=>e.step(32));cleaned(e,error);
 }
});
test('layout callback disposal does not enqueue another animation frame',async()=>{
 const {environment}=await harness;let current;
 const e=environment(900,675,{onLayout(){current?.api.dispose();}});current=e;
 e.step(32);assert.equal(e.errors.length,0);assert.equal(e.callbacks.size,0);assert.equal(e.renderer.disposed,true);
});
