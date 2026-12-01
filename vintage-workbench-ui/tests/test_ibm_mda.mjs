import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildIbmMda,decodeMdaCopper} from '../src/room-ibm-mda.mjs';
test('MDA optically located front routing and 62 two-sided edge fingers are real static 3D',()=>{
 const parent=new THREE.Group();
 const mat=(color,options)=>new THREE.MeshStandardMaterial({color,...options});
 const mesh=(geometry,material,x,y,z,group)=>{
  const result=new THREE.Mesh(geometry,material);result.position.set(x,y,z);group.add(result);return result;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const {parts,plate}=buildIbmMda({parent,mat,mesh,box,cylinder,batch(){},floor:.02});
 assert.equal(parts.size,101);
 assert.ok(parts.has('mda-edge'));
 assert.equal(plate.material.map,null);
 const copper=parent.getObjectByName('ibm-mda-optical-front');
 const {width,height,rgba}=decodeMdaCopper();
 assert.deepEqual([width,height],[1200,426]);
 let count=0;for(let i=3;i<rgba.length;i+=4)count+=rgba[i]===255;
 assert.equal(count,10948);
 assert.equal(parts.get('mda-edge').body.userData.contactCount,62);
 let bodies=0,fingers=0;
 parent.traverse(o=>{if(o.userData.mdaFitted==='DIP')bodies++;if(o.name==='ibm-mda-isa-finger')fingers++;});
 assert.equal(bodies,71);assert.equal(fingers,31);
 assert.deepEqual(parts.get('mda-edge').body.userData.contactsBySide,{component:31,solder:31});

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

 const portPassives=[];
 parent.traverse(o=>{if(o.name==='ibm-mda-port-passive')portPassives.push(o);});
 assert.equal(portPassives.length,8);
 assert.deepEqual(portPassives.map(o=>o.userData.donorPosition),
  [[1048,102],[1050,135],[1053,167],[1058,198],[1062,230],[1063,264],[1072,43],[1076,57]]);
 for(const [i,p] of portPassives.entries()){
  assert.equal(p.raycast(),undefined);
  assert.equal(i<6?p.rotation.x:p.rotation.z,Math.PI/2);
  assert.ok(p.position.y>meshTop);
 }
 parent.updateMatrixWorld(true);
 assert.equal(new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0)).intersectObject(copper).length,0);
});
