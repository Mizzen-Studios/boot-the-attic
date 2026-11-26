'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
test('mounted C64 cap lifts on pinning VIC, resets on reselection, view changes and re-entry',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const e=environment(390,844,{initialMachine:'c64',compact:true});
 try{
  e.api.setTeardown(true);e.step(15);
  const cap=e.renderer.scene.getObjectByName('c64-vic-cap-251024-01');
  const chip=e.renderer.scene.getObjectByName('c64-vic-ii-socketed-package');
  assert(chip,'the U19 package survives scene batching');
  const installed=chip.getWorldPosition(new THREE.Vector3());
  assert.equal(cap.userData.revealed,false);
  e.api.selectTeardownChip('vic');e.step(15);
  assert.equal(cap.userData.revealed,true);
  const apparentCenter=chip.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);
  const lineOfSight=new THREE.Raycaster();
  lineOfSight.setFromCamera(new THREE.Vector2(apparentCenter.x,apparentCenter.y),e.renderer.camera);
  assert(!lineOfSight.ray.intersectsBox(new THREE.Box3().setFromObject(cap)),'parked cap does not obscure U19 on mobile');
  assert(chip.getWorldPosition(new THREE.Vector3()).distanceTo(installed)<1e-6);
  e.api.selectTeardownChip('cpu');
  assert.equal(cap.userData.revealed,false);
  e.api.selectTeardownChip('vic');
  e.api.selectTeardownView('c64-replica-solder');
  assert.equal(cap.userData.revealed,false);
  e.api.showTeardownAssembly();
  e.api.selectTeardownChip('vic');
  assert.equal(cap.userData.revealed,true);
  e.api.setTeardown(false);e.api.setTeardown(true);e.step(15);
  assert.equal(cap.userData.revealed,false);
 }finally{e.api.dispose();}
});
