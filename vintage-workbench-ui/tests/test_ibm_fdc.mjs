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
 assert.equal(parts.size,3);assert.equal(plate.material.map,null);
 assert.equal(plate.geometry.parameters.shapes.holes.length,2);
 assert.equal(parts.get('fdc-internal').body.userData.contactCount,17);
 assert.equal(parts.get('fdc-external').body.userData.contactCount,37);
 const counts={body:0,controller:0,'ibm-fdc-internal-finger':0,'ibm-fdc-isa-finger':0};
 parent.traverse(o=>{const key=o.userData.fdcFitted??o.name;if(Object.hasOwn(counts,key))counts[key]++;});
 assert.deepEqual(counts,{body:25,controller:1,'ibm-fdc-internal-finger':17,'ibm-fdc-isa-finger':31});
 const {width,height,rgba}=decodeFdcCopper();let lit=0;
 for(let i=3;i<rgba.length;i+=4)lit+=rgba[i]===255;
 assert.deepEqual([width,height,lit],[1000,512,4483]);
 parent.updateMatrixWorld(true);
 const copper=parent.getObjectByName('ibm-fdc-optical-front');
 assert.equal(new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0)).intersectObject(copper).length,0);
});
