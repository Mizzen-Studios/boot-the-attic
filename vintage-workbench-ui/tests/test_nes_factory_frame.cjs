'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
test('NES factory orientation stays solder-side-up with both boards fitted',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const updates=[];
 const env=environment(390,844,{initialMachine:'nes',onTeardown:s=>updates.push(s)});
 try{
  env.api.setTeardown(true);env.step();
  const shell=env.renderer.scene.getObjectByName('teardown-nes');
  const rotated=shell.getObjectByName('nes-cpu07-mounted-laminate');
  const assembly=rotated.parent;
  assert.equal(updates.at(-1).view,'nes-installed');
  assert.ok(assembly.visible);
  const copper=rotated.getObjectByName('nes-cpu07-observed-rear-copper');
  assert.ok(copper?.isMesh);
  assert.equal(copper.raycast(new THREE.Raycaster(),[]),undefined);
  assert.ok(rotated.rotation.x>3.14&&rotated.rotation.z===0);
  const rf=assembly.getObjectByName('nes-installed-rf-shield'),cart=assembly.getObjectByName('nes-mounted-cartridge-connector');
  assert.ok(rf.position.x>.2&&rf.position.z<-.1);
  assert.equal(rf.rotation.y,Math.PI);assert.ok(cart);
  const pcb=shell.getObjectByName('nes-sw-02-installed');
  let sw; shell.traverse(o=>{if(o.userData.teardownView==='nes-sw-02-fitted')sw=o;});
  assert.ok(sw?.visible);
  env.api.selectTeardownView('nes-sw-02-fitted');env.step();
  assert.ok(assembly.visible&&sw.visible);
  env.api.selectTeardownView('nes');env.step();
  assert.ok(!assembly.visible&&!sw.visible);
  assert.ok(!shell.getObjectByName('teardown-lower-case').visible);
  env.api.showTeardownAssembly();env.step();
  assert.ok(assembly.visible&&sw.visible);
  assert.ok(shell.getObjectByName('teardown-lower-case').visible);
 }finally{env.api.dispose();}
});
