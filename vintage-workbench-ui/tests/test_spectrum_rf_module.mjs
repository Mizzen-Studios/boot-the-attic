import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {buildSpectrumRf,SpectrumRfInstalledAspect,SpectrumRfStudyAspect} from '../src/room-spectrum-rf.mjs';

function make(sourceView){
 const parent=new THREE.Group(),materials=new Set();
 const mat=(color,opts={})=>new THREE.MeshStandardMaterial({color,...opts});
 const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);p.add(o);o.position.set(x,y,z);return o;};
 const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
 const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,16),m,x,y,z,p);
 const model=buildSpectrumRf({parent,mat,mesh,box,cylinder,materials,batch:()=>{},floor:.032,sourceView});
 parent.updateMatrixWorld(true);
 return {parent,...model};
}

test('the original 8423 remains installed and its lid opening is mesh geometry',()=>{
 const mainWidth=.8,mainDepth=mainWidth*578/960;
 const {parent,plate,depth,width,parts}=make({width:mainWidth,depth:mainDepth});
 assert.ok(parent.position.x<0&&parent.position.z<0);
 assert.equal(plate.userData.installedStudy,true);
 assert.ok(Math.abs(width/depth-SpectrumRfInstalledAspect)<1e-12);
 const lid=parent.getObjectByName('zx-rf-8423-vented-lid');
 assert.ok(lid?.isMesh);
 assert.equal(lid.geometry.parameters.shapes.holes.length,1);
 assert.equal(lid.material.map,null);
 assert.equal(parent.getObjectByName('zx-rf-8438-visible-components'),undefined);
 const {body}=parts.get('zx-rf-installed-socket');
 assert.ok(body.position.z<-depth/2);
 assert.equal(body.material.map,null);
 const hole=new THREE.Vector3(.323*width,lid.position.y+1,.196*depth).add(parent.position);
 const ray=new THREE.Raycaster(hole,new THREE.Vector3(0,-1,0));
 assert.equal(ray.intersectObject(lid).length,0,'aperture really opens through lid');
 assert.ok(ray.intersectObject(plate).length>0,'aperture projects onto the enclosed PCB');
});

test('8438 reconstructs visible interior geometry as a distinct comparison',()=>{
 const {parent,plate,width,depth,parts}=make(undefined);
 assert.equal(plate.userData.installedStudy,false);
 assert.ok(Math.abs(width/depth-SpectrumRfStudyAspect)<1e-12);
 assert.equal(parent.getObjectByName('zx-rf-8423-vented-lid'),undefined);
 assert.equal(parts.size,2);
 assert.equal(parts.get('zx-rf-study-tuner').body.position.x/width+.5,.842);
 const frame=parent.getObjectByName('zx-rf-8438-comparison');
 assert.equal(frame.children.filter(o=>o.name==='zx-rf-8438-divider-segment').length,3);
 const bodies=frame.getObjectByName('zx-rf-8438-visible-components');
 assert.equal(bodies.children.filter(o=>o.name.startsWith('zx-rf-8438-')).length,21);
 assert.ok(bodies.children.every(o=>o.material.map===null));
 const coll=parts.get('zx-rf-study-tuner').body;
 assert.ok(coll.position.z>0&&parts.get('zx-rf-study-socket').body.position.z<0);
});
