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
 const lands=study.getObjectByName('dmg-cpu04-front-observed-lands');
 assert.equal(lands.children.length,12);
 assert.equal(lands.children.filter(o=>o.geometry.type==='SphereGeometry').length,12);
 const landHits=[];lands.traverse(o=>{if(o.isMesh)o.raycast(new THREE.Raycaster(),landHits);});
 assert.deepEqual(landHits,[]);
 for(const land of lands.children)assert.ok(land.userData.photoCentre.every(Number.isFinite));
 const art=study.getObjectByName('dmg-cpu04-visible-optical-routes');
 assert.equal(art.geometry.parameters.shapes.holes.length,4);
 assert.equal(art.castShadow,false);
 const hits=[];art.raycast(new THREE.Raycaster(),hits);assert.deepEqual(hits,[]);
 assert.deepEqual([...result.chips.keys()],['cpu','vram','wram','amp']);
});

test('CPU-04 battery contacts are separate stamped assemblies reaching from the board edge into the bay',()=>{
 const parent=new THREE.Group(),boardTop=-.037;
 buildBoardMesh({key:'gameboy',parent,width:.44,depth:.73,mat,mesh,box,cylinder,
  boardTop,batch(){},regions:BOARD_PHOTOS.gameboy[0].regions,materials:new Set()});
 const group=parent.getObjectByName('dmg-cpu04-battery-assembly');
 const spring=group.getObjectByName('dmg-cpu04-battery-negative-spring');
 const tongue=group.getObjectByName('dmg-cpu04-battery-positive-tongue');
 assert.equal(group.children.filter(o=>o.name==='dmg-cpu04-battery-strap').length,6);
 assert.equal(group.children.filter(o=>o.name.startsWith('dmg-cpu04-battery-base-')).length,2);
 assert.equal(spring.geometry.type,'TubeGeometry');
 spring.geometry.computeBoundingBox();
 assert.ok(spring.geometry.boundingBox.max.x<0&&tongue.position.x>0);
 assert.ok(spring.geometry.boundingBox.max.z>tongue.position.z+.03);
 assert.ok(group.children.every(o=>!o.userData.teardownChip&&o.raycast()===undefined));
});
