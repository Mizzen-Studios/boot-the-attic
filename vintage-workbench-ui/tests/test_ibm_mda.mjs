import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildIbmMda,decodeMdaCopper} from '../src/room-ibm-mda.mjs';
test('MDA optically located front routing and 31 edge fingers are real static 3D',()=>{
 const parent=new THREE.Group();
 const mat=(color,options)=>new THREE.MeshStandardMaterial({color,...options});
 const mesh=(geometry,material,x,y,z,group)=>{
  const result=new THREE.Mesh(geometry,material);result.position.set(x,y,z);group.add(result);return result;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const {parts,plate}=buildIbmMda({parent,mat,mesh,box,cylinder,batch(){},floor:.02});
 assert.equal(parts.size,3);
 assert.equal(plate.material.map,null);
 const copper=parent.getObjectByName('ibm-mda-optical-front');
 const {width,height,rgba}=decodeMdaCopper();
 assert.deepEqual([width,height],[1200,426]);
 let count=0;for(let i=3;i<rgba.length;i+=4)count+=rgba[i]===255;
 assert.equal(count,10948);
 assert.equal(parts.get('mda-edge').body.userData.contactCount,31);
 let bodies=0,fingers=0;
 parent.traverse(o=>{if(o.userData.mdaFitted==='DIP')bodies++;if(o.name==='ibm-mda-isa-finger')fingers++;});
 assert.equal(bodies,71);assert.equal(fingers,31);
 parent.updateMatrixWorld(true);
 assert.equal(new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0)).intersectObject(copper).length,0);
});
