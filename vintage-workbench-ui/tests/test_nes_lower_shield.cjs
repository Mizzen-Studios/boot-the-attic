'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');

test('installed NES lower shield is passive and keeps a real expansion opening',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 const env=environment(390,844,{initialMachine:'nes'});
 try{
  env.api.setTeardown(true);env.step();
  const shield=env.renderer.scene.getObjectByName('nes-installed-lower-shield');
  assert.ok(shield.parent.visible);
  const sheet=shield.getObjectByName('nes-lower-shield-sheet');
  assert.equal(sheet.geometry.parameters.shapes.holes.length,1);
  const points=sheet.geometry.parameters.shapes.holes[0].getPoints();
  const aperture=new THREE.Box2().setFromPoints(points);
  assert.ok(aperture.getSize(new THREE.Vector2()).x>.1);
  assert.equal(shield.children.filter(o=>o.name==='nes-expansion-aperture-fold').length,4);
  shield.updateMatrixWorld(true);
  const center=aperture.getCenter(new THREE.Vector2());
  const castAt=point=>{
   const from=sheet.localToWorld(new THREE.Vector3(point.x,point.y,.2));
   const to=sheet.localToWorld(new THREE.Vector3(point.x,point.y,-.2));
   const ray=new THREE.Raycaster(from,to.sub(from).normalize());
   const hits=[];
   THREE.Mesh.prototype.raycast.call(sheet,ray,hits);
   return hits.length;
  };
  assert.equal(castAt(center),0);
  assert.ok(castAt(new THREE.Vector2(-.24,.10))>0);
  shield.traverse(o=>{if(o.isMesh)assert.equal(o.raycast(new THREE.Raycaster(),[]),undefined);});
  env.api.selectTeardownView('nes');env.step();
  assert.equal(shield.parent.visible,false);
  env.api.showTeardownAssembly();env.step();
  assert.equal(shield.parent.visible,true);
 }finally{env.api.dispose();}
});
