import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { buildIbmTandonLogic } from '../src/room-ibm-tandon-logic.mjs';

const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const mesh=(geometry,material,x,y,z,parent)=>{
 const item=new THREE.Mesh(geometry,material);item.position.set(x,y,z);parent.add(item);return item;
};
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,10),m,x,y,z,p);
const args={width:.281,depth:.225,boardTop:.161,mesh,box,cylinder,mat,batch:()=>{}};

test('Tandon representative level logic board, with a single fitted head cable and rear-facing connectors',()=>{
 const parent=new THREE.Group();
 const {plate,parts}=buildIbmTandonLogic({...args,parent});
 assert.ok(plate.isMesh&&plate.userData.installedStudy);
 assert.equal(plate.geometry.parameters.options.depth,.225*.023);
 assert.equal(plate.userData.photoAspect,.281/.225);
 assert.equal(plate.rotation.x,-Math.PI/2);
 const detail=parent.getObjectByName('ibm-tandon-logic-fitted-parts');
 assert.ok(detail.userData.fittedPackageCount>=105);
 const contacts=detail.children.filter(n=>n.name==='ibm-tandon-logic-j1-land');
 assert.equal(contacts.length,34);
 assert.equal(contacts.filter(n=>n.position.y>args.boardTop).length,17);
 assert.equal(contacts.filter(n=>n.position.y<plate.position.y).length,17);
 const j1=parts.get('tandon-logic-j1').body,j2=parts.get('tandon-logic-j2').body;
 assert.ok(j1.position.x>.30*args.width&&j1.position.z<-.40*args.depth);
 assert.ok(j2.position.x<-.39*args.width&&j2.position.z<-.43*args.depth);
 assert.equal(j2.geometry.parameters.shapes.holes.length,4);
 assert.equal(detail.children.filter(n=>n.name==='ibm-tandon-logic-j2-contact').length,4);
 assert.equal(parent.getObjectByName('ibm-tandon-logic-head-6-wires').children.length,4);
 assert.ok(!parent.getObjectByName('ibm-tandon-logic-head-5'));
 assert.deepEqual([...parts.keys()].sort(),['tandon-logic-j1','tandon-logic-j2','tandon-logic-shunt']);
 assert.equal(new THREE.Raycaster().intersectObject(detail,true).length,0);
});

test('a second mounted drive uses distinct control targets',()=>{
 const {parts}=buildIbmTandonLogic({...args,parent:new THREE.Group(),keyPrefix:'tandon-logic-b'});
 assert.equal(parts.size,3);
 assert.ok([...parts].every(([key,p])=>key.startsWith('tandon-logic-b-')&&p.body.userData.teardownChip===key));
});
