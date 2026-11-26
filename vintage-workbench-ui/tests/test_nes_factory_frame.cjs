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

test('NES connector is a passive front-facing socket with 72 opposed spring contacts',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const env=environment(390,844,{initialMachine:'nes'});
 try{
  env.api.setTeardown(true);env.step();
  const socket=env.renderer.scene.getObjectByName('nes-mounted-cartridge-connector');
  const leaves=socket.getObjectByName('nes-cartridge-spring-contacts').children;
  const positions=[];
  for(const leaf of leaves){
   if(leaf.isInstancedMesh){
    for(let i=0;i<leaf.count;i++){
     const matrix=new THREE.Matrix4();
     leaf.getMatrixAt(i,matrix);
     positions.push(new THREE.Vector3().setFromMatrixPosition(matrix));
    }
   }else positions.push(leaf.position);
  }
  assert.equal(positions.length,72);
  const upper=positions.filter(p=>p.y>0);
  const lower=positions.filter(p=>p.y<0);
  assert.equal(upper.length,36);
  assert.equal(lower.length,36);
  assert.deepEqual(upper.map(p=>p.x),lower.map(p=>p.x));
  socket.traverse(o=>{if(o.isMesh)assert.equal(o.raycast(new THREE.Raycaster(),[]),undefined);});
  const ray=new THREE.Raycaster(new THREE.Vector3(0,0,.1),new THREE.Vector3(0,0,-1));
  const lips=socket.children.filter(o=>o.name==='nes-cartridge-slot-lip');
  assert.equal(lips.length,2);
  for(const lip of lips){
   lip.geometry.computeBoundingBox();
   const bounds=lip.geometry.boundingBox.clone().translate(lip.position);
   assert.equal(ray.ray.intersectsBox(bounds),false,'cartridge entry must not be filled by a lip');
  }
 }finally{env.api.dispose();}
});
