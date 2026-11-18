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


test('cleanup failure cannot replace a frame error or prevent fallback and canvas removal',async()=>{
 const {environment}=await harness,error=new Error('Original projection failure');let fail=false;
 const e=environment(900,675,{disposeFailure:true,onLayout(){if(fail)throw error;}});fail=true;
 assert.doesNotThrow(()=>e.step(32));cleaned(e,error);
});
test('explicit disposal attempts every owned resource once before reporting cleanup failures',async()=>{
 const {environment}=await harness,e=environment();
 const geometry=new Set(),materials=new Set();e.renderer.scene.traverse(o=>{if(o.geometry)geometry.add(o.geometry);if(o.material)materials.add(o.material);});
 const counts=new Map(),error=new Error('Geometry cleanup failed');let first=true;
 for(const item of [...geometry,...materials]){const original=item.dispose.bind(item);const broken=first;first=false;item.dispose=()=>{counts.set(item,(counts.get(item)||0)+1);original();if(broken)throw error;};}
 assert.throws(()=>e.api.dispose(),failure=>{assert.equal(failure.name,'AggregateError');assert.equal(failure.errors[0],error);return true;});
 assert.equal(counts.size,geometry.size+materials.size);assert.ok([...counts.values()].every(n=>n===1));
 assert.equal(e.renderer.disposed,true);assert.equal(e.container.children.length,0);assert.equal(e.callbacks.size,0);
 assert.doesNotThrow(()=>e.api.dispose());assert.ok([...counts.values()].every(n=>n===1));
});
test('partial initialization cleanup preserves the startup error even if renderer disposal fails',async()=>{
 const {environment}=await harness;assert.doesNotThrow(()=>environment(900,675,{canvasFailure:true,disposeFailure:true}));
});
