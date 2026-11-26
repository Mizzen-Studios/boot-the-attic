import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {buildDmgJack03Exhibit} from '../src/room-dmg-jack03.mjs';
import {BOARD_PHOTOS} from '../src/room-board-photos.mjs';

function build(solderFace){
 const stand=new THREE.Group();
 stand.rotation.x=Math.PI/2;
 stand.position.set(1,2,3);
 stand.updateMatrixWorld(true);
 const parent=new THREE.Group();stand.add(parent);
 const mat=(color,options)=>new THREE.MeshStandardMaterial({color,...options});
 const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;};
 const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
 const exhibit=buildDmgJack03Exhibit({parent,mat,mesh,box,floor:-.114,solderFace});
 stand.updateMatrixWorld(true);
 return {parent,...exhibit};
}

test('fitted exhibit contains all seven inspectable component groups and 14 known pins',()=>{
 const e=build(false);
 assert.equal(e.plate.name,'teardown-pcb');
 assert.equal(e.plate.userData.detachedStudy,true);
 assert.ok(e.plate.geometry.isBufferGeometry);
 assert.equal(e.plate.material.map,null);
 const photo=BOARD_PHOTOS.gameboy.find(p=>p.key==='dmg-jack03');
 assert.equal(photo.asset,undefined,'no source photo is shipped or shown in flat fallback');
 assert.deepEqual([...e.parts.keys()].sort(),Object.keys(photo.regions).sort());
 const found=new Set();
 e.parent.traverse(o=>{
  if(o.userData.jack03Pin){
   const {ref,pin}=o.userData.jack03Pin;found.add(ref+'.'+pin);
  }
 });
 assert.deepEqual([...found].sort(),['C1.1','C1.2','C2.1','C2.2','J1.1','J1.2','J1.3','J1.4','L1.1','L1.2','L2.1','L2.2','L3.1','L3.2']);
 for(const {body,backing} of e.parts.values()){
  assert.ok(body.geometry.isBufferGeometry);
  assert.equal(backing.visible,false);
  assert.ok(backing.geometry.attributes.position.count===4);
 }
 assert.ok(Math.abs(e.width-.41)<1e-12);
 assert.ok(e.depth>0&&e.depth<.26);
});

test('rear view flips real copper toward camera without making it interactive',()=>{
 const e=build(true);
 const copper=e.parent.getObjectByName('dmg-jack03-rear-copper');
 assert.deepEqual(copper.userData.copperRegions,['SW','GND','GND_OUT','R_IN','R_FILT','R_OUT','L_IN','L_FILT','L_OUT']);
 assert.equal(copper.material.map,null);
 assert.equal(copper.userData.teardownChip,undefined);
 assert.equal(e.parts.size,0);
 assert.equal(copper.parent.rotation.z,Math.PI);
 const points=copper.geometry.attributes.position;
 const target=copper.localToWorld(new THREE.Vector3().fromBufferAttribute(points,0));
 const ro=e.parent.localToWorld(new THREE.Vector3(0,1,0)).sub(e.parent.localToWorld(new THREE.Vector3())).normalize();
 assert.equal(new THREE.Raycaster(target.clone().add(ro),ro.negate()).intersectObject(copper).length,0);
 assert.equal(BOARD_PHOTOS.gameboy.find(p=>p.key==='dmg-jack03-rear').solderFace,true);
});
