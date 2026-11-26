'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=require('./fixtures/room-scene-harness.cjs');
test('Model F Type 2 stays seated, opens at keyboard position and shows passive artwork and solder relief',async()=>{
 const {environment,THREE}=await load();
 const states=[];
 const e=environment(390,844,{initialMachine:'dos',onTeardown:s=>states.push(s)});
 try{
  e.api.setTeardown(true);e.step();
  const scene=e.renderer.scene;
  const original=scene.getObjectByName('dos-keyboard');
  const keyboard=scene.getObjectByName('ibm-model-f-open-keyboard');
  const planar=scene.getObjectByName('teardown-dos').getObjectByName('teardown-pcb');
  assert.ok(original.visible&&!keyboard.visible);
  e.api.selectTeardownView('ibm-model-f-type2');e.step();
  assert.equal(states.at(-1).view,'ibm-model-f-type2');assert.ok(keyboard.visible&&!original.visible&&planar.visible);
  assert.ok(keyboard.getWorldPosition(new THREE.Vector3()).distanceTo(original.getWorldPosition(new THREE.Vector3()))<1e-8);
  const board=keyboard.getObjectByName('ibm-model-f-pad-card');
  const optical=keyboard.getObjectByName('ibm-model-f-matrix-optical');
  const bumps=keyboard.getObjectByName('ibm-model-f-solder-landmarks');
  assert.equal(board.geometry.parameters.shapes.holes.length,6);
  assert.equal(optical.material.map.image.data.filter((a,i)=>i%4===3&&a===255).length,30270);
  assert.equal(bumps.count,141);assert.ok(bumps.isInstancedMesh);
  assert.equal(keyboard.children.filter(o=>o.name==='ibm-model-f-cable-land').length,10);
  assert.equal(new THREE.Raycaster().intersectObject(optical).length,0);
  assert.equal(new THREE.Raycaster().intersectObject(bumps).length,0);
  assert.ok(keyboard.getObjectByName('ibm-model-f-steel-carrier'));
  for(const part of ['matrix','logic','harness']){
   const name='ibm-f-key-'+part;
   const hit=keyboard.getObjectByName('teardown-chip-'+name);
   const aim=hit.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);
   assert.ok(Math.abs(aim.x)<1&&Math.abs(aim.y)<1,name+' remains in the portrait camera');
   const event={clientX:(aim.x+1)*195,clientY:(1-aim.y)*422,button:0,pointerId:1,detail:1,
    isPrimary:true,pointerType:'touch',buttons:1,preventDefault(){},stopImmediatePropagation(){}};
   const events=e.renderer.domElement.listeners;
   events.pointerdown(event);events.pointerup({...event,buttons:0});events.click({...event,buttons:0});
   assert.equal(states.at(-1).selected,name);
  }
  e.api.showTeardownAssembly();e.step();assert.ok(original.visible&&!keyboard.visible);
  e.api.selectTeardownView('ibm-model-f-type2');e.step();e.api.setTeardown(false);e.step();
  assert.ok(original.visible);assert.equal(states.at(-1),null);
 }finally{e.api.dispose();}
});
