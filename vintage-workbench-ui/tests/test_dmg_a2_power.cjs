'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
test('DMG Type A2 is seated edge-on and detached faces do not replace the assembly during installed focus',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const states=[];
 const e=environment(390,844,{initialMachine:'gameboy',onTeardown:n=>states.push(n)});
 try {
  e.api.setTeardown(true);e.step();
  const body=e.renderer.scene.getObjectByName('teardown-gameboy');
  const board=body.getObjectByName('dmg-a2-power-pcb');
  assert.ok(board.isMesh&&board.parent.visible);
  const localNormal=new THREE.Vector3(0,1,0).applyQuaternion(board.parent.quaternion);
  assert.ok(localNormal.dot(new THREE.Vector3(-1,0,0))>.99999,'component side points toward left channel wall');
  assert.ok(board.parent.position.x<-.24);
  const mounted=e.renderer.scene.getObjectByName('dmg-jack-installed-pcb');
  assert.ok(mounted.parent.parent.visible);
  e.api.selectTeardownView('dmg-a2-installed');e.step();
  assert.equal(states.at(-1).view,'dmg-a2-installed');
  assert.ok(mounted.parent.parent.visible);
  assert.ok(board.parent.visible);
  const copper=board.parent.getObjectByName('dmg-a2-observed-rear-copper');
  assert.equal(copper.userData.segmentCount,22);
  assert.equal(new THREE.Raycaster().intersectObject(copper,true).length,0);
  const assertRelief=root=>{
   const relief=root.getObjectByName('dmg-a2-solder-relief');
   assert.ok(relief?.isGroup);
   assert.equal(relief.children.filter(n=>n.name==='dmg-a2-observed-lead-end').length,10);
   assert.equal(relief.children.filter(n=>n.name==='dmg-a2-observed-open-land').length,3);
   assert.ok(relief.children.every(n=>n.position.y<-.003));
   assert.ok(relief.children.filter(n=>n.name==='dmg-a2-observed-open-land').every(n=>n.geometry.parameters.innerRadius>0));
   assert.equal(new THREE.Raycaster().intersectObject(relief,true).length,0);
  };
  assertRelief(board.parent);
  for(const key of ['dmg-a2-j1','dmg-a2-coil-back']){
   const hit=body.getObjectByName('teardown-region-'+key);
   const pos=hit.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);
   assert.ok([pos.x,pos.y,pos.z].every(n=>Math.abs(n)<1),'installed connector and transformer both in view');
   e.api.selectTeardownChip(key);e.step();
   assert.equal(states.at(-1).selected,key);
  }
  e.api.selectTeardownView('dmg-a2-front');e.step();
  assert.equal(states.at(-1).view,'dmg-a2-front');
  assert.equal(board.parent.visible,false);
  e.api.selectTeardownView('dmg-a2-rear');e.step();
  assert.equal(states.at(-1).view,'dmg-a2-rear');
  const study=board.parent.parent.children.find(n=>n!==board.parent&&n.visible&&n.getObjectByName('dmg-a2-solder-relief'));
  assertRelief(study);
  e.api.showTeardownAssembly();e.step();
  assert.equal(states.at(-1).view,'gameboy');
  assert.ok(board.parent.visible);
 }finally{e.api.dispose();}
});
