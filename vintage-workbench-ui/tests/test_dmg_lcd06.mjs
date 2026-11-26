import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildDmgLcd06Exhibit} from '../src/room-dmg-lcd06.mjs';
import {LCD06_FRONT,LCD06_REAR} from '../src/dmg-lcd06-placement-data.mjs';
const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
const build=(solderFace)=>{
 const parent=new THREE.Group();
 return {parent,...buildDmgLcd06Exhibit({parent,mat,mesh,box,cylinder,floor:0,solderFace})};
};
test('opposite LCD-06 faces show the measured population subset on solid boards',()=>{
 for(const side of [false,true]){
  const {parent,plate,parts}=build(side);
  assert.equal(plate.geometry.parameters.shapes.holes.length,12);
  assert.deepEqual({isExtruded:plate.geometry.type==='ExtrudeGeometry',map:plate.material.map},{isExtruded:true,map:null});
  const rows=side?LCD06_REAR:LCD06_FRONT;
  assert.equal(rows.length,side?33:15);
  for(const [name] of rows){
   const o=parent.getObjectByName('dmg-lcd06-part-'+name);
   assert.ok(o?.children.length,name);
   assert.ok(o.children.every(x=>x.isMesh&&x.geometry.attributes.position.count>0),name);
  }
  assert.equal(parts.size,side?2:6);
  assert.ok(parent.getObjectByName('dmg-lcd06-display-plinth')?.isMesh);
  if(side){
   for(let j=1;j<=6;j++){
    assert.equal(parent.getObjectByName('dmg-lcd06-part-J'+j).children[0].geometry.type,'TubeGeometry');
   }
   assert.equal(parent.getObjectByName('dmg-lcd06-optical-routes'),undefined);
  }else{
   const pins=parent.getObjectByName('dmg-lcd06-part-main-flex').children;
   assert.equal(pins.filter(o=>o.material.visible).length,22);
   const hits=[], copper=parent.getObjectByName('dmg-lcd06-optical-routes');
   copper.raycast(new THREE.Raycaster(),hits);
   assert.deepEqual(hits,[]);
  }
 }
});
