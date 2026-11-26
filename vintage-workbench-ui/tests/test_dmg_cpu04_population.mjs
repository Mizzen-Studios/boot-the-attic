import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildBoardMesh} from '../src/room-board-mesh.mjs';
import {BOARD_PHOTOS} from '../src/room-board-photos.mjs';

const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);

test('installed CPU-04 carries 34 unique solid photographed bodies and passive front route art',()=>{
 const parent=new THREE.Group(),boardTop=.07;
 const result=buildBoardMesh({key:'gameboy',parent,width:.44,depth:.73,mat,mesh,box,cylinder,
  boardTop,batch(){},regions:BOARD_PHOTOS.gameboy[0].regions,materials:new Set()});
 const study=parent.getObjectByName('dmg-cpu04-source-registered-population');
 const parts=study.children.filter(part=>part.name.startsWith('dmg-cpu04-fitted-'));
 assert.equal(parts.length,34);
 assert.equal(new Set(parts.map(x=>x.name)).size,34);
 for(const part of parts){
  assert.ok(part.isMesh);
  assert.ok(part.geometry.parameters.height>0);
  assert.ok(Math.abs(part.position.y-part.geometry.parameters.height/2-boardTop)<1e-10);
  assert.ok(part.userData.photoBodyCentre.every(Number.isFinite));
 }
 const art=study.getObjectByName('dmg-cpu04-visible-optical-routes');
 assert.equal(art.geometry.parameters.shapes.holes.length,4);
 assert.equal(art.castShadow,false);
 const hits=[];art.raycast(new THREE.Raycaster(),hits);assert.deepEqual(hits,[]);
 assert.deepEqual([...result.chips.keys()],['cpu','vram','wram','amp']);
});
