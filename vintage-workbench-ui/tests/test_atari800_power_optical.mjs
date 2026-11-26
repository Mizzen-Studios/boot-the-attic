import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {buildAtariPowerBoard} from '../src/room-atari-power-board.mjs';
import {powerOpticalSpans} from '../src/room-atari-power-copper.mjs';

test('the observed power-board copper spans are clipped by design to the fitted laminate and inert',()=>{
 const parent=new THREE.Group();
 const mat=(color,props={})=>new THREE.MeshStandardMaterial({color,...props});
 const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;};
 const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
 const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,16),m,x,y,z,p);
 const {plate,parts}=buildAtariPowerBoard({parent,mesh,box,cylinder,mat,batch(){},floor:.023});
 parent.updateMatrixWorld(true);
 const routes=parent.getObjectByName('atari-power-observed-front-copper');
 assert.equal(routes.children.length,11);
 assert.equal(parts.size,7);
 const fitted=[],contacts=[],leads=[];
 parent.traverse(object=>{
  if(object.name==='atari-power-fitted-detail') fitted.push(object);
  if(object.name==='atari-power-io-contact') contacts.push(object);
  if(object.name==='atari-power-j202-lead') leads.push(object);
 });
 assert.equal(fitted.length,14);
 assert.equal(contacts.length,13);
 assert.equal(leads.length,4);
 for(const detail of [...fitted,...contacts,...leads]){
  assert.ok(detail.geometry.attributes.position.count>0);
  assert.ok(detail.position.y>.054);
  const ray=new THREE.Raycaster(new THREE.Vector3(detail.position.x,1,detail.position.z),new THREE.Vector3(0,-1,0));
  assert.ok(ray.intersectObject(plate).length>0,'fitted detail is registered over the sideboard');
 }
 for(const [i,trace] of routes.children.entries()){
  assert.equal(trace.name,'atari-power-optical-span-'+(i+1));
  assert.equal(trace.userData.teardownChip,undefined);
  assert.equal(trace.userData.routeArtwork,'original-front-photo');
  for(const [x,y] of powerOpticalSpans[i]){
   const origin=new THREE.Vector3(.311+(x-556)*.00135,1,(y-387)*.001);
   const ray=new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0));
   assert.ok(ray.intersectObject(plate).length>0,'trace is inside board, away from open mounting holes');
   assert.equal(ray.intersectObject(trace).length,0,'trace does not block selection');
  }
  assert.ok(trace.geometry.index.count>0);
  assert.ok(Math.abs(trace.position.y-.05432)<1e-8);
 }
});

test('A203 service PCB stays mounted inside the Atari 800 power-board RF can',()=>{
 const parent=new THREE.Group();
 const mat=(color,props={})=>new THREE.MeshStandardMaterial({color,...props});
 const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;};
 const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
 const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,16),m,x,y,z,p);
 const {plate,parts}=buildAtariPowerBoard({parent,mesh,box,cylinder,mat,batch(){},floor:.023});
 parent.updateMatrixWorld(true);
 const rfCan=parent.getObjectByName('atari-power-rf-can');
 const rf=rfCan.getObjectByName('atari-ca012174-mounted-cutaway');
 const props=rf.getObjectByName('atari-ca012174-fitted-components');
 assert.equal(props.children.length,18);
 const bounds=new THREE.Box3().setFromObject(rf);
 const bottom=new THREE.Box3().setFromObject(rfCan.children[0]);
 assert.ok(bounds.min.x>bottom.min.x+.003&&bounds.max.x<bottom.max.x-.003);
 assert.ok(bounds.min.z>bottom.min.z+.003&&bounds.max.z<bottom.max.z-.003);
 assert.ok(bounds.min.y>=bottom.max.y-1e-7,'module is supported by its can base');
 assert.ok(bounds.max.y<bottom.max.y+.022,'component tops stay within the lifted lid plane');
 const ray=new THREE.Raycaster(new THREE.Vector3(rf.position.x,1,rf.position.z),new THREE.Vector3(0,-1,0));
 assert.ok(ray.intersectObject(plate).length>0,'can stays over sideboard laminate');
 assert.ok(ray.intersectObject(parent.getObjectByName('teardown-region-a8-rf')).length>0);
 assert.equal(parts.get('a8-rf').body,rf.getObjectByName('atari-ca012174-installed-pcb'));
 assert.equal(ray.intersectObject(props,true).length,0,'fitted shapes do not replace the RF hotspot');
});
