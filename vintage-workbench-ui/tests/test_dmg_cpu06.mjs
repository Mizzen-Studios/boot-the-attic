import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildDmgCpu06Exhibit,DMG_CPU06_CHIPS} from '../src/room-dmg-cpu06.mjs';
import {DMG_CPU06_PARSED_PARTS,DMG_CPU06_REAR_PARTS} from '../src/dmg-cpu06-placement-data.mjs';
const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
const build=(solderFace)=>{
 const parent=new THREE.Group();
 return {parent,...buildDmgCpu06Exhibit({parent,mat,mesh,box,cylinder,floor:0,solderFace})};
};
test('both faces render solid laminate, detached mount, clipped noninteractive copper and donated component locations',()=>{
 let count=0;
 for(const side of [false,true]){
  const x=build(side);
  const c=x.parent.getObjectByName('dmg06-source-copper');
  assert.equal(c.geometry.parameters.shapes.holes.length,12);
  const hits=[];
  c.raycast(new THREE.Raycaster(),hits);
  assert.deepEqual(hits,[]);
  assert.equal(x.plate.userData.detachedStudy,true);
  for(const [ref] of side?DMG_CPU06_REAR_PARTS:DMG_CPU06_PARSED_PARTS){
   const o=x.parent.getObjectByName('dmg06-part-'+ref);
   assert.ok(o?.children[0]?.isMesh,ref);
   assert.ok(o.children[0].geometry.attributes.position.count>0,ref);
   count++;
  }
 }
 assert.equal(count,48);
});
test('all visible CPU-06 hotspot IDs resolve on their actual view',()=>{
 const front=build(false), rear=build(true);
 for(const [id] of DMG_CPU06_CHIPS){
  const view=id==='dmg06-p4'?rear:front;
  assert.equal(view.parts.get(id).body.userData.teardownChip,id);
  assert.equal(view.parts.get(id).backing.visible,false);
 }
});
