import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {BOARD_PHOTOS} from '../src/room-board-photos.mjs';
import {TEARDOWNS} from '../src/room-teardown.mjs';
import {buildNes004,NES_004_CHIPS} from '../src/room-nes-004.mjs';

function fixture(registerFace){
 const parent=new THREE.Group();
 const mesh=(geometry,material,x,y,z,g)=>{
  const node=new THREE.Mesh(geometry,material);node.position.set(x,y,z);g.add(node);return node;
 };
 const box=(w,h,d,x,y,z,material,g)=>mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,g);
 const mat=(color,extras)=>new THREE.MeshStandardMaterial({color,...extras});
 const result=buildNes004({parent,mesh,box,mat,floor:.01,registerFace});
 parent.updateMatrixWorld(true);return {...result,parent};
}
const all=(parent,prefix)=>parent.children.filter(x=>x.name.startsWith(prefix));
test('NES-004 3D donor data has eight button patterns and inert observed routes',()=>{
 const {parent,plate,top,parts}=fixture(false);
 assert.equal(plate.geometry.parameters.shapes.holes.length,8);
 assert.equal(plate.material.map,null);
 assert.equal(all(parent,'nes-004-contact-').length,8);
 assert.equal(all(parent,'nes-004-carbon-').length,16);
 assert.equal(all(parent,'nes-004-solder-fillet').length,16);
 const route=parent.getObjectByName('nes-004-observed-paths');
 assert.equal(route.userData.observedSpanCount,16);
 assert.equal(route.raycast(),undefined);
 assert.equal(route.userData.teardownChip,undefined);
 assert.ok(route.geometry.attributes.position.count>300);
 assert.deepEqual([...parts.keys()].sort(),['nes-004-actions','nes-004-direction']);
 for(const part of all(parent,'nes-004-contact-')){
  const ray=new THREE.Raycaster(part.position.clone().setY(top+.02),new THREE.Vector3(0,-1,0));
  assert.ok(ray.intersectObject(plate).length,part.name+' is seated');
 }
});
test('flipped register face retains the same five terminals and has one 16-pin body',()=>{
 const contact=fixture(false),register=fixture(true);
 assert.equal(register.plate.scale.x,-1);
 assert.equal(register.plate.geometry.parameters.shapes.holes.length,contact.plate.geometry.parameters.shapes.holes.length);
 const start=all(contact.parent,'nes-004-harness-terminal'),flip=all(register.parent,'nes-004-harness-terminal');
 assert.equal(start.length,5);assert.equal(flip.length,5);
 assert.equal(all(register.parent,'nes-004-harness-lead').length,5);
 for(const [i,p] of start.entries()){
  assert.ok(Math.abs((p.position.x+flip[i].position.x))<1e-8);
  assert.equal(p.position.z,flip[i].position.z);
 }
 assert.equal(all(register.parent,'nes-004-register-lead').length,16);
 assert.equal(all(register.parent,'nes-004-register-pad').length,16);
 assert.deepEqual([...register.parts.keys()],['nes-004-register']);
 assert.equal(register.parent.getObjectByName('nes-004-observed-paths'),undefined);
 assert.ok(register.parts.get('nes-004-register').body.position.y>register.top);
 assert.deepEqual(BOARD_PHOTOS.nes.filter(x=>x.key.startsWith('nes-004-')).map(x=>x.key),['nes-004-register','nes-004-contacts']);
 assert.ok(NES_004_CHIPS.every(([key])=>TEARDOWNS.nes.chips.some(entry=>entry[0]===key)));
});
