'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');

test('original C64 Rev. B mounted scene retains the photographed bore and six installed screws',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const env=environment(390,844,{initialMachine:'c64'});
 try{
  env.api.setTeardown(true);env.step();
  const fittings=env.renderer.scene.getObjectByName('c64-observed-case-mounts');
  assert.ok(fittings?.parent.visible);
  assert.equal(fittings.children.length,7);
  assert.equal(fittings.children.filter(o=>o.getObjectByName('c64-case-screw-head')).length,6);
  assert.equal(fittings.getObjectByName('c64-case-mount-side-right').userData.observedFinish,'gold');
  assert.equal(fittings.getObjectByName('c64-case-mount-rear-left').getObjectByName('c64-case-screw-head'),undefined);
  assert.ok(fittings.parent.getObjectByName('c64-connector-panel-251095-01'));
  assert.ok(fittings.parent.getObjectByName('c64-expansion-can'));
  assert.equal(fittings.parent.getObjectByName('teardown-pcb-mounts'),undefined,'old generic mounts were removed');
  const plate=fittings.parent.getObjectByName('teardown-pcb');
  assert.equal(plate.geometry.parameters.shapes.holes.length,7);
  fittings.parent.updateWorldMatrix(true,true);
  for(const mount of fittings.children){
   const boss=mount.getObjectByName('c64-case-boss');
   assert.equal(boss.geometry.parameters.shapes.holes.length,1);
   const [x,z]=[mount.position.x,mount.position.z];
   const from=fittings.parent.localToWorld(new THREE.Vector3(x,.25,z));
   const to=fittings.parent.localToWorld(new THREE.Vector3(x,0,z));
   const ray=new THREE.Raycaster(from,to.sub(from).normalize()),hits=[];
   THREE.Mesh.prototype.raycast.call(plate,ray,hits);
   assert.equal(hits.length,0,'plate is bored at '+mount.name);
   assert.equal(ray.intersectObject(fittings,true).length,0,'no decorative geometry intercepts picking');
  }
  env.api.selectTeardownView('c64-replica-solder');env.step();
  assert.equal(fittings.parent.visible,false);
  env.api.showTeardownAssembly();env.step();
  assert.equal(fittings.parent.visible,true);
 }finally{env.api.dispose();}
});
