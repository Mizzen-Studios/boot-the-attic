import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {buildBoardMesh} from '../src/room-board-mesh.mjs';
import {ibmSupportPackages,ibmObservedPassives,ibmIsaCopper} from '../src/room-ibm5150-population.mjs';
test('places 51 support packages and 63 passives, and draws 13 inert original IBM ISA spans',()=>{
 const width=1.1,depth=width*687/960,boardTop=.067,parent=new THREE.Group(),materials=new Set();
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,...extra});
 const mesh=(geometry,material,x,y,z,g)=>{
  const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);g.add(m);return m;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const {plate}=buildBoardMesh({key:'dos',regions:{},width,depth,boardTop,parent,mesh,box,cylinder,mat,materials,batch(){}});
 parent.updateMatrixWorld(true);
 const parts=parent.getObjectByName('teardown-passive-components');
 assert.equal(parts.children.length,ibmObservedPassives.length);
 assert.equal(parts.children.length,63);
 assert.ok(parts.children.every(p=>p.children.length>=2&&p.children.every(x=>x.isMesh)));
 assert.equal(ibmSupportPackages.length,51);
 assert.equal(new Set(ibmSupportPackages.map(p=>JSON.stringify(p.slice(1)))).size,51);
 const shape=parent.getObjectByName('ibm5150-observed-isa-copper');
 assert.equal(shape.userData.spanCount,ibmIsaCopper.length);
 assert.equal(ibmIsaCopper.length,13);
 for(const entry of ibmIsaCopper)for(const [u,v] of entry){
  const ray=new THREE.Raycaster(new THREE.Vector3((u-.5)*width,1,(v-.5)*depth),new THREE.Vector3(0,-1,0));
  assert.ok(ray.intersectObject(plate,false).length);
  assert.equal(ray.intersectObject(shape,false).length,0);
 }
});

test('5150 wraparound cover slides forward before parking; the planar stays put',async()=>{
 const {buildTeardownBoard}=await import('../src/room-teardown.mjs');
 const host=new THREE.Group(),original=new THREE.Group();
 host.add(original);
 const mat=(color,extra={})=>new THREE.MeshStandardMaterial({color,...extra});
 const mesh=(geometry,material,x,y,z,g)=>{
  const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);g.add(m);return m;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const v=buildTeardownBoard({id:'dos',original,box,roundBox:box,cylinder,mesh,mat,materials:new Set(),batch(){}});
 const board=v.activeView.group.position.clone();
 const chassis=v.board.getObjectByName('teardown-lower-case').position.clone();
 v.setLift(.38);
 assert.ok(v.lid.position.z>0);
 assert.equal(v.lid.position.x,0);
 assert.equal(v.lid.position.y,0);
 assert.ok(v.lid.rotation.toArray().slice(0,3).every(x=>x===0));
 v.setLift(1);
 assert.ok(v.lid.position.z>=v.chassis.d && v.lid.position.y>0);
 assert.deepEqual(v.activeView.group.position,board);
 assert.deepEqual(v.board.getObjectByName('teardown-lower-case').position,chassis);
});
