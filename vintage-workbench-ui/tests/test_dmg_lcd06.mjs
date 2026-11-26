import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {attachDmgLcd06ToLid,buildDmgLcd06Exhibit} from '../src/room-dmg-lcd06.mjs';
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
  assert.equal(rows.length,side?32:15);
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

test('LCD speaker stays under the grille and the two leads terminate at their own physical lugs',()=>{
 const lid=new THREE.Group();
 const mounted=attachDmgLcd06ToLid({lid,mat,mesh,box,cylinder});
 for(const [root,isFitted] of [[lid,true],[build(true).parent,false]]){
  root.updateMatrixWorld(true);
  const audio=root.getObjectByName('dmg-lcd06-speaker-assembly');
  assert.equal(audio.userData.fittedUnderGrille,isFitted);
  assert.ok(audio.getObjectByName('dmg-lcd06-speaker-back-frame')?.isMesh);
  assert.ok(audio.getObjectByName('dmg-lcd06-speaker-magnet')?.isMesh);
  assert.equal(audio.children.filter(o=>o.name==='dmg-lcd06-observed-clipped-lead').length,2);
  for(const label of ['SP1','SP2']){
   const lead=audio.getObjectByName('dmg-lcd06-harness-'+label);
   const [pad,lug]=lead.userData.endpoints.map(name=>audio.getObjectByName(name));
   assert.equal(lead.geometry.type,'TubeGeometry');
   assert.ok(lead.geometry.parameters.path.getPoint(0).distanceTo(pad.position)<.002);
   assert.ok(lead.geometry.parameters.path.getPoint(1).distanceTo(lug.position)<.002);
   assert.notEqual(pad,lug);
   assert.equal(new THREE.Raycaster().intersectObject(lead).length,0);
  }
 }
 const grilleBacking=lid.getObjectByName('dmg-lcd06-speaker-back-frame').getWorldPosition(new THREE.Vector3());
 assert.ok(grilleBacking.x>.17&&grilleBacking.x<.22&&grilleBacking.z>.44&&grilleBacking.z<.49,
  'rear speaker sits behind the modeled front vents');
 assert.ok(lid.getObjectByName(mounted.plate.name));
});

test('Unit #1 fitted flex and LED solder relief appear on both rear views, not on front',()=>{
 const lid=new THREE.Group();
 attachDmgLcd06ToLid({lid,mat,mesh,box,cylinder});
 for(const rear of [build(true).parent,lid]){
  rear.updateMatrixWorld(true);
  const tail=rear.getObjectByName('dmg-lcd06-rear-flex');
  const film=tail.getObjectByName('dmg-lcd06-flex-film');
  const strips=tail.getObjectByName('dmg-lcd06-flex-conductors');
  assert.equal(strips.geometry.attributes.position.count,21*film.geometry.attributes.position.count);
  const bounds=new THREE.Box3().setFromObject(tail);
  assert.ok(!bounds.isEmpty()&&bounds.max.y-bounds.min.y>.04);
  assert.deepEqual(new THREE.Raycaster().intersectObject(tail,true),[]);
  const rearLed=rear.getObjectByName('dmg-lcd06-rear-fitted-relief');
  assert.equal(rearLed.children.length,4);
  assert.deepEqual(new THREE.Raycaster().intersectObject(rearLed,true),[]);
  assert.equal(rear.getObjectByName('dmg-lcd06-vr1-knurl').count,32);
  assert.ok(rear.getObjectByName('dmg-lcd06-vr1-spindle'));
 }
 assert.equal(build(false).parent.getObjectByName('dmg-lcd06-rear-flex'),undefined);
});
