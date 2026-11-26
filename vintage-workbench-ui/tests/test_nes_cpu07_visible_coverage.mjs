import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { BOARD_PHOTOS } from '../src/room-board-photos.mjs';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';
import { buildNesCpu07RearView } from '../src/room-nes-cpu07-rear.mjs';
import { decodeNesCpu07OpticalSurface } from '../src/room-nes-cpu07-optical-surface.mjs';
import { nesCpu07Components,nesCpu07Crop,nesCpu07Donor } from '../src/nes-cpu07-component-data.mjs';

const width=.64,depth=width/(960/700),boardTop=.065,floor=0;
const mesh=(g,m,x,y,z,p)=>{
 const obj=new THREE.Mesh(g,m);obj.position.set(x,y,z);p.add(obj);return obj;
};
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
const mat=(color,p)=>new THREE.MeshStandardMaterial({color,...p});
const make=()=>{
 const parent=new THREE.Group();
 const {plate,chips}=buildBoardMesh({key:'nes',width,depth,boardTop,regions:BOARD_PHOTOS.nes.find(p=>p.key==='nes').regions,
  parent,mesh,box,cylinder,mat,materials:new Set(),batch(){},floor});
 return {parent,plate,chips};
};

test('renders the photographed donor’s 89 inventoried main-board bodies without duplicate proxy parts',()=>{
 const {parent,chips}=make();
 const assembly=parent.getObjectByName('nes-cpu07-fitted-components'),id=new Set();
 const [cw,ch,vw,vh]=nesCpu07Crop,[iw,ih,sha]=nesCpu07Donor;
 assert.equal(assembly.userData.donorSha256,sha);
 assert.equal(assembly.userData.inventoryCount,89);
 assert.equal(nesCpu07Components.length,89);
 const opticalBodies=new Map();
 assembly.traverse(o=>{
  const tag=o.userData.nesCpu07;if(!tag)return;
  assert.ok(o.isMesh&&o.material.map===null);
  assert.ok(!id.has(tag.ref));id.add(tag.ref);opticalBodies.set(tag.ref,o);
  const bb=new THREE.Box3().setFromObject(o);
  assert.ok(bb.max.y>bb.min.y&&bb.max.y>boardTop);
 });
 for(const [ref,,x,y] of nesCpu07Components){
  const o=opticalBodies.get(ref);
  const centre=o?.getWorldPosition(new THREE.Vector3());
  assert.ok(centre&&Math.abs(centre.x-(x*cw/(vw*iw)-.5)*width)<1e-12
              &&Math.abs(centre.z-(y*ch/(vh*ih)-.5)*depth)<1e-12,ref+' uses the donor XY');
 }
 assert.equal(id.size,89);
 assert.deepEqual([...chips.keys()].sort(),['cart','cpu','expansion','ppu','ram','vram']);
 for(const [name,{body,backing}] of chips){
  assert.equal(body.name,'teardown-chip-'+name);
  assert.equal(body.userData.teardownChip,name);
  assert.equal(backing.visible,false);
  assert.ok(parent.getObjectByName('teardown-region-'+name));
 }
});

test('donor optical masks are static, supported by the proxy holes and separated from the 15 checked spans',()=>{
 const {parent,plate}=make();
 const front=parent.getObjectByName('nes-cpu07-approx-optical-front');
 const show=new THREE.Group();
 const view=buildNesCpu07RearView({sourceView:{photo:BOARD_PHOTOS.nes.find(p=>p.key==='nes'),surface:plate,width,depth},
  parent:show,mesh,mat,floor});
 assert.ok(view);
 const back=show.getObjectByName('nes-cpu07-approx-optical-rear');
 const verified=show.getObjectByName('nes-cpu07-observed-rear-copper');
 assert.equal(verified.material.map,null);
 assert.equal(verified.geometry.userData.observedCopperSpans.length,15);
 assert.ok(verified.position.y < back.position.y,'checked lines sit above the rough rear visual layer');
 for(const [face,expectedCount,frontSide,layer] of [
  ['front',128530,THREE.FrontSide,front],['rear',261731,THREE.BackSide,back]]){
  assert.equal(layer.material.side,frontSide);
  assert.ok(layer.material.map.isDataTexture&&layer.material.alphaTest>0);
  assert.equal(layer.userData.teardownChip,undefined);
  const {attributes}=layer.geometry;
  assert.equal(layer.geometry.parameters.shapes,plate.geometry.parameters.shapes);
  assert.ok(plate.geometry.parameters.shapes.holes.length>0);
  for(let i=0;i<attributes.position.count;i++){
   assert.ok(Math.abs(attributes.uv.getX(i)-(attributes.position.getX(i)/width+.5))<1e-6);
   assert.ok(Math.abs(attributes.uv.getY(i)-(.5-attributes.position.getY(i)/depth))<1e-6);
  }
  const image=layer.material.map.image,{data}=decodeNesCpu07OpticalSurface(face);
  assert.equal(data.length,image.width*image.height*4);
  let drawn=0;
  for(let i=3;i<data.length;i+=4){
   assert.ok(data[i]===0||data[i]===255,'map consists only of optical on-off bits, not photographs');
   if(data[i])drawn++;
  }
  assert.equal(drawn,expectedCount);
  assert.equal(new THREE.Raycaster().intersectObject(layer).length,0);
  let disposed=false;
  layer.material.map.addEventListener('dispose',()=>{disposed=true;});
  layer.material.dispose();
  assert.ok(disposed,'dynamic optical texture is reclaimed with its material');
 }
});
