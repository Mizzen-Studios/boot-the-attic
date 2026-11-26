import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { buildNesSwitchBoard } from '../src/room-nes-switch.mjs';
import { NES_SWITCH_CHIPS } from '../src/room-nes-switch-fitted.mjs';
import { BOARD_PHOTOS } from '../src/room-board-photos.mjs';

function board(solderFace){
 const parent=new THREE.Group();
 const mat=(color,extras)=>new THREE.MeshStandardMaterial({color,...extras});
 function mesh(geometry,material,x,y,z,group){
   const node=new THREE.Mesh(geometry,material);node.position.set(x,y,z);group.add(node);return node;
 }
 const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
 const result=buildNesSwitchBoard({parent,mat,mesh,box,floor:.01,solderFace});
 parent.updateMatrixWorld(true);
 return {...result,parent};
}

test('the component face has solid fitted parts, each anchored above the original drilled laminate',()=>{
 const {parts,parent,plate,top}=board(false);
 const options=BOARD_PHOTOS.nes.find(view=>view.key==='nes-sw-02-fitted');
 assert.deepEqual([...parts.keys()].sort(),Object.keys(options.regions).sort());
 assert.deepEqual([...parts.keys()].sort(),NES_SWITCH_CHIPS.map(row=>row[0]).sort());
 assert.equal(plate.material.map,null);
 assert.equal(plate.geometry.parameters.shapes.holes.length,15);
 for(const [key,{body,backing}] of parts){
   assert.ok(body.isMesh&&body.visible);
   assert.equal(body.userData.teardownChip,key);
   assert.equal(body.parent.userData.teardownChip,key);
   assert.equal(backing.visible,false);
   assert.ok(new THREE.Box3().setFromObject(body).min.y>=top-1e-8);
 }
 const harness=parent.getObjectByName('nes-sw02-harness');
 const wire=(pin)=>harness.getObjectByName('P6-wire-'+pin);
 assert.equal(harness.children.filter(n=>n.geometry.type==='TubeGeometry').length,5);
 const holes=plate.geometry.parameters.shapes.holes;
 for(const [i,[pin,color]] of [[5,0xe9e6da],[2,0xc7312c],[1,0x694337],[4,0xe2b732],[3,0xe1793c]].entries()){
   assert.equal(wire(pin).material.color.getHex(),color);
   const curve=wire(pin).geometry.parameters.path;
   const bounds=new THREE.Box2().setFromPoints(holes[i].getPoints());
   assert.ok(bounds.containsPoint(new THREE.Vector2(curve.v0.x,-curve.v0.z)));
   assert.ok(curve.v1.y>curve.v0.y&&curve.v1.y>curve.v2.y);
 }
 assert.ok(parent.getObjectByName('light-guide')?.material.transparent);
 assert.equal(parent.children.filter(n=>n.name==='nes-switch-rear-copper').length,0);
});

test('the solder face still has seven inert copper regions and no selectable fitted parts',()=>{
 const {parts,parent,plate}=board(true);
 assert.equal(parts.size,0);
 assert.equal(plate.geometry.parameters.shapes.holes.length,15);
 const rear=parent.children.filter(n=>n.name==='nes-switch-rear-copper');
 assert.equal(rear.length,7);
 for(const face of rear){
   assert.equal(face.material.map,null);
   assert.equal(face.raycast(),undefined);
   assert.equal(face.userData.teardownChip,undefined);
 }
});
