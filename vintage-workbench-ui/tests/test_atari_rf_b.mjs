import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { buildAtariRfBView, RF_B_FIT } from '../src/room-atari-rf-b.mjs';
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const mesh=(g,m,x,y,z,p)=>{const v=new THREE.Mesh(g,m);v.position.set(x,y,z);p.add(v);return v;};
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,8),m,x,y,z,p);
test('RF B has 18 individually placed 3D parts and one drilled mounting opening',()=>{
 const parent=new THREE.Group();
 const {plate,width,depth,top}=buildAtariRfBView({parent,mesh,box,cylinder,mat,floor:0});
 const parts=parent.getObjectByName('atari-ca012174-fitted-components').children;
 assert.equal(parts.length,18);
 assert.equal(new Set(parts.map(part=>part.name)).size,18);
 assert.equal(plate.geometry.parameters.shapes.holes.length,1);
 assert.equal(plate.geometry.parameters.shapes.extractPoints().shape.length>8,true,'notch retained');
 for(const part of parts){
  const x=part.position.x,z=part.position.z;
  assert.equal(part.position.y,top);
  assert.ok(Math.abs(x)<width/2&&Math.abs(z)<depth/2);
  assert.ok(part.children.length>=3,part.name);
  for(const p of part.children){const hits=[];p.raycast(new THREE.Raycaster(),hits);assert.equal(hits.length,0);}
 }
 assert.equal(RF_B_FIT.filter(p=>p[1]==='axial').length,6);
 assert.equal(RF_B_FIT.filter(p=>p[1]==='disc').length,6);
 assert.equal(parts.find(p=>p.name.endsWith('LM3086')).children.length,29);
 assert.equal(parts.find(p=>p.name.endsWith('terminal')).children.length,6);
});
