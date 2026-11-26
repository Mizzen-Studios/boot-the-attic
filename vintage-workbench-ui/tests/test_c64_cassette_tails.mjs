import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';
import { c64ObservedTopContacts } from '../src/room-c64-edge-contacts-data.mjs';
import { c64ObservedCassetteTails } from '../src/room-c64-cassette-tails-data.mjs';

test('six distinct original C64 tail interiors are supported, top-facing, and inert',()=>{
 const width=1.42,depth=.65,boardTop=.067,parent=new THREE.Group(),materials=new Set();
 const mat=(color,extra={})=>{
  const material=new THREE.MeshStandardMaterial({color,...extra});
  materials.add(material);
  return material;
 };
 const mesh=(geometry,material,x,y,z,group)=>{
  const object=new THREE.Mesh(geometry,material);
  object.position.set(x,y,z); group.add(object); return object;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const {plate}=buildBoardMesh({key:'c64',regions:{},width,depth,boardTop,parent,mesh,box,cylinder,
  mat,materials,batch(){},floor:null});
 parent.updateMatrixWorld(true);
 const model=parent.getObjectByName('teardown-c64-observed-cassette-tails');
 assert(model);
 assert.equal(model.userData.observedFragments,6);
 const position=model.geometry.getAttribute('position'), normal=model.geometry.getAttribute('normal');
 const index=model.geometry.getIndex(), nodesForPin=[];
 assert.equal(position.count,60);
 let first=0;
 for(const [i,[pin,points]] of c64ObservedCassetteTails.entries()) {
  assert.equal(pin,6-i);
  assert.equal(points.length,10);
  const contact=c64ObservedTopContacts.find(r=>r[0]==='CN3')[2][i][1];
  assert(Math.max(...contact.map(p=>p[1])) < Math.min(...points.map(p=>p[1])));
  let area=0;
  points.forEach(([u,v],j)=>{
   const k=first+j;
   nodesForPin.push(pin);
   const [uu,vv]=points[(j+1)%points.length];
   area+=u*vv-v*uu;
   assert(Math.abs(position.getX(k)-(u-.5)*width)<1e-7);
   assert(Math.abs(position.getZ(k)-(v-.5)*depth)<1e-7);
   assert.equal(position.getY(k),0);
   // Collinear input vertices can be omitted from triangulation.
   assert(normal.getY(k)===0||normal.getY(k)>.999);
   const ray=new THREE.Raycaster(new THREE.Vector3(position.getX(k),1,position.getZ(k)),new THREE.Vector3(0,-1,0));
   assert(ray.intersectObject(plate,false).length);
   assert.equal(ray.intersectObject(model,false).length,0);
  });
  assert(Math.abs(area)>0);
  first+=points.length;
 }
 for(let i=0;i<index.count;i+=3) {
  const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
  assert.equal(nodesForPin[a],nodesForPin[b]); assert.equal(nodesForPin[b],nodesForPin[c]);
  const ab=[position.getX(b)-position.getX(a),position.getZ(b)-position.getZ(a)];
  const ac=[position.getX(c)-position.getX(a),position.getZ(c)-position.getZ(a)];
  assert(ab[1]*ac[0]-ab[0]*ac[1]>0,'Triangles must point up and have positive area');
 }
 assert(index.count>0);
 assert.equal(model.castShadow,false);
 assert.equal(model.receiveShadow,false);
});
