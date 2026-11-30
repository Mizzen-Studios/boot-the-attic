import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildIbmFdc,decodeFdcCopper} from '../src/room-ibm-fdc.mjs';

test('IBM diskette adapter shows real fitted bodies, both edges and inert routing',()=>{
 const parent=new THREE.Group();
 const mat=(color,options)=>new THREE.MeshStandardMaterial({color,...options});
 const mesh=(geometry,material,x,y,z,group)=>{
  const item=new THREE.Mesh(geometry,material);item.position.set(x,y,z);group.add(item);return item;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const {parts,plate}=buildIbmFdc({parent,mat,mesh,box,cylinder,batch(){},floor:.02});
 assert.equal(parts.size,64);assert.ok(parts.has('fdc-internal')&&parts.has('fdc-external'));assert.equal(plate.material.map,null);
 assert.equal(plate.geometry.parameters.shapes.holes.length,2);
 assert.equal(parts.get('fdc-internal').body.userData.contactCount,34);
 assert.equal(parts.get('fdc-external').body.userData.contactCount,37);
 const counts={body:0,controller:0,'ibm-fdc-internal-finger':0,'ibm-fdc-isa-finger':0};
 parent.traverse(o=>{const key=o.userData.fdcFitted??o.name;if(Object.hasOwn(counts,key))counts[key]++;});
 assert.deepEqual(counts,{body:25,controller:1,'ibm-fdc-internal-finger':34,'ibm-fdc-isa-finger':31});
 const additional={component:[],solder:[]};
 parent.traverse(o=>{if(o.userData.fdcCableLand)additional[o.userData.fdcCableLand.face].push(o);});
 assert.deepEqual(parts.get('fdc-internal').body.userData.contactsBySide,{component:17,solder:17});
 const boardTop=.06;
 const contactRay=new THREE.Raycaster(new THREE.Vector3(-.33,1,-.10),new THREE.Vector3(0,-1,0));
 parent.updateMatrixWorld(true);
 for(let i=0;i<17;i++){
  const a=additional.component[i],b=additional.solder[i];
  assert.equal(a.userData.fdcCableLand.pin,2*i+2);
  assert.equal(b.userData.fdcCableLand.pin,2*i+1);
  assert.equal(a.position.x,b.position.x);assert.equal(a.position.z,b.position.z);
  assert.ok(Math.abs(a.position.y-a.geometry.parameters.height/2-boardTop)<1e-10);
  assert.ok(Math.abs(b.position.y+b.geometry.parameters.height/2-(boardTop-.007))<1e-10);
  assert.equal(contactRay.intersectObject(a).length+contactRay.intersectObject(b).length,0);
 }

 for(const [ref,i,j] of [['R4',167,272],['D1',325,365],['D2',325,376],['R6',398,364],['R7',398,373]]){
  const part=parent.getObjectByName('ibm-fdc-fitted-'+ref);
  assert.deepEqual(part.userData.donorPosition,[i,j]);
  assert.ok(part.geometry.isBufferGeometry&&part.rotation.z===-Math.PI/2);
  assert.ok(Math.abs(part.position.y-part.geometry.parameters.radiusTop-boardTop)<1e-10);
  assert.equal(part.raycast(),undefined);
 }
 for(const [ref,i,j] of [['R2',60,322],['C11',67,318],['C12',77,322],['R3',90,325]]){
  const fitted=parent.getObjectByName('ibm-fdc-observed-'+ref);
  assert.deepEqual(fitted.userData.donorPosition,[i,j]);
  assert.equal(fitted.children.filter(o=>o.geometry.type==='TubeGeometry').length,2);
  assert.ok(fitted.children.every(o=>o.isMesh&&o.raycast()===undefined));
 }
 const j1=parent.getObjectByName('ibm-fdc-j1-observed-interposer');
 assert.equal(j1.children.filter(o=>o.name==='ibm-fdc-j1-observed-formed-terminal').length,19);
 assert.equal(j1.children.filter(o=>o.name==='ibm-fdc-j1-retainer-head').length,2);
 assert.equal(parts.get('fdc-external').body.userData.observedRearTerminalRow,19);
 assert.ok(j1.children.every(o=>o.raycast()===undefined));
 const {width,height,rgba}=decodeFdcCopper();let lit=0;
 for(let i=3;i<rgba.length;i+=4)lit+=rgba[i]===255;
 assert.deepEqual([width,height,lit],[1000,512,4483]);

 const lands={component:[],solder:[]};
 parent.traverse(o=>{if(o.userData.ibmIsaLand)lands[o.userData.ibmIsaLand.face].push(o);});
 assert.equal(lands.component.length,31);
 assert.equal(lands.solder.length,31);
 const meshTop=plate.position.y+plate.geometry.parameters.options.depth;
 for(const [i,a] of lands.component.entries()){
  const b=lands.solder[i];
  assert.deepEqual([a.position.x,a.position.z],[b.position.x,b.position.z]);
  assert.equal(a.userData.ibmIsaLand.position,i+1);
  assert.equal(b.userData.ibmIsaLand.position,i+1);
  assert.ok(Math.abs(a.position.y-a.geometry.parameters.height/2-meshTop)<1e-10);
  assert.ok(Math.abs(b.position.y+b.geometry.parameters.height/2-plate.position.y)<1e-10);
  assert.equal(a.raycast(),undefined);
  assert.equal(b.raycast(),undefined);
 }
 parent.updateMatrixWorld(true);
 const copper=parent.getObjectByName('ibm-fdc-optical-front');
 assert.equal(new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0)).intersectObject(copper).length,0);
});
