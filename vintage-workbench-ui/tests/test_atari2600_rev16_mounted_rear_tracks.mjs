import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';
import { BOARD_PHOTOS } from '../src/room-board-photos.mjs';
import { buildTeardownCase } from '../src/room-teardown-case.mjs';

const mat = (color,options={})=>new THREE.MeshStandardMaterial({color,...options});
const mesh = (geometry,material,x,y,z,parent)=>{
 const item=new THREE.Mesh(geometry,material);
 item.position.set(x,y,z); parent.add(item); return item;
};
const box = (w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder = (r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);

function within(x,y,outline){
 let inside=false;
 for(let i=0,j=outline.length-1;i<outline.length;j=i++){
   const a=outline[i],b=outline[j];
   if((a.y>y)!==(b.y>y) && x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside;
}
test('Atari underside spans stay under the mounted laminate and do not become interactive',()=>{
 const parent=new THREE.Group();
 const c=buildTeardownCase({id:'atari2600',parent,box,mesh,mat});
 const photo=BOARD_PHOTOS.atari2600[0];
 const width=Math.min(c.w-c.lip*2,(c.d-c.lip*2)*photo.aspect)*.97;
 const depth=width/photo.aspect;
 const partOptions={key:'atari2600',width,depth,regions:photo.regions,parent,box,cylinder,mesh,mat,materials:new Set(),batch:()=>{},boardTop:.054,floor:c.floor};
 const {plate}=buildBoardMesh(partOptions);
 const layer=parent.getObjectByName('atari2600-rev16-observed-rear-tracks');
 const floor=parent.getObjectByName('teardown-case-floor');
 parent.updateMatrixWorld(true);
 assert.equal(layer.visible,false);
 assert.equal(layer.children.length,5);
 assert.ok(layer.position.y<plate.position.y && plate.position.y-layer.position.y<1e-5);
 assert.ok(layer.position.y>c.floor);
 assert.match(layer.userData.atari2600RearEvidence.hiddenReason,/Opaque lower-case floor/);
 assert.match(photo.note,/not visible while the board is mounted/);
 assert.equal(layer.parent,plate.parent);
 const shape=plate.geometry.parameters.shapes;
 const outline=shape.getPoints();
 const holes=shape.holes.map(h=>h.getPoints());
 const down=new THREE.Vector3(0,-1,0),up=new THREE.Vector3(0,1,0);
 let triangleCount=0;
 for(const trace of layer.children){
  assert.ok(trace.isMesh);
  const {position,normal}=trace.geometry.attributes;
  for(let i=0;i<position.count;i++){
   const x=position.getX(i),z=position.getZ(i);
   assert.ok(within(x,-z,outline),trace.name+' fits the mounted board perimeter');
   assert.ok(!holes.some(h=>within(x,-z,h)),trace.name+' does not cover a hole');
   assert.equal(normal.getY(i),-1);
   const fromTop=new THREE.Raycaster(new THREE.Vector3(x,.2,z),down);
   const fromBottom=new THREE.Raycaster(new THREE.Vector3(x,-.1,z),up);
   assert.ok(fromTop.intersectObject(plate).length>0);
   assert.ok(fromBottom.intersectObject(floor).length>0);
   assert.equal(fromBottom.intersectObject(trace).length,0);
  }
  triangleCount+=trace.geometry.index.count/3;
 }
 assert.equal(triangleCount,44);
});
