import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildBoardMesh} from '../src/room-board-mesh.mjs';
import {addDmgCpu04Population} from '../src/room-dmg-cpu04-population.mjs';
import {BOARD_PHOTOS} from '../src/room-board-photos.mjs';

const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);

test('installed CPU-04 carries 34 unique solid photographed bodies and passive front route art',()=>{
 const parent=new THREE.Group(),boardTop=.07,width=.44,depth=.73;
 // The photographed route art is cut from the board outline; four holes stand in for the board cut-outs.
 const shape=new THREE.Shape();
 shape.moveTo(-width/2,-depth/2);shape.lineTo(width/2,-depth/2);shape.lineTo(width/2,depth/2);shape.lineTo(-width/2,depth/2);shape.closePath();
 for(const [cx,cy] of [[-.15,-.2],[.15,-.2],[-.15,.2],[.15,.2]]){
  const hole=new THREE.Path();
  hole.moveTo(cx-.02,cy-.02);hole.lineTo(cx+.02,cy-.02);hole.lineTo(cx+.02,cy+.02);hole.lineTo(cx-.02,cy+.02);hole.closePath();
  shape.holes.push(hole);
 }
 const chips=addDmgCpu04Population({shape,width,depth,boardTop,parent,box,mesh,mat,batch(){}});
 assert.ok(chips instanceof Map);
 const study=parent.getObjectByName('dmg-cpu04-source-registered-population');
 assert.equal(chips.group,study);
 const parts=study.children.filter(part=>part.name.startsWith('dmg-cpu04-fitted-'));
 assert.equal(parts.length,34);
 assert.equal(new Set(parts.map(x=>x.name)).size,34);
 for(const part of parts){
  assert.ok(part.isMesh);
  assert.ok(part.geometry.parameters.height>0);
  assert.ok(Math.abs(part.position.y-part.geometry.parameters.height/2-boardTop)<1e-10);
  assert.ok(part.userData.photoBodyCentre.every(Number.isFinite));
 }
 // Every body is a selectable teardown entry keyed by its canonical chip id.
 assert.equal(chips.size,34);
 assert.equal(new Set(parts.map(x=>x.userData.teardownChip)).size,34);
 for(const part of parts){
  const id='dmg-cpu04-fitted-'+part.name.slice('dmg-cpu04-fitted-'.length).toLowerCase();
  assert.equal(part.userData.teardownChip,id);
  const entry=chips.get(id);
  assert.ok(entry,'entry for '+id);
  assert.equal(entry.body,part);
  assert.equal(entry.backing,null);
  for(const key of ['label','info'])assert.ok(typeof entry[key]==='string'&&entry[key].length>0,id+' '+key);
 }
 assert.deepEqual([...chips.keys()].sort(),parts.map(x=>x.userData.teardownChip).sort());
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
