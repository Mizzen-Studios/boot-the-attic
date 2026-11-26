import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { addC64ConnectorPanel } from '../src/room-c64-connector-panel.mjs';

test('installed side panel has four actual apertures and six photographed fasteners',()=>{
 const parent=new THREE.Group();
 const mat=(color,params={})=>new THREE.MeshStandardMaterial({color,...params});
 const mesh=(g,m,x,y,z,a)=>{
  const o=new THREE.Mesh(g,m);o.position.set(x,y,z);a.add(o);return o;
 };
 const box=(w,h,d,x,y,z,m,a)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,a);
 const cylinder=(r,h,x,y,z,m,a)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,a);
 const panel=addC64ConnectorPanel({width:1.42,depth:.65,boardTop:.067,parent,mesh,box,cylinder,mat});
 const flange=panel.getObjectByName('c64-panel-open-flange');
 assert.equal(flange.geometry.parameters.shapes.holes.length,4);
 assert.equal(panel.children.filter(o=>o.name.startsWith('c64-panel-retainer-')).length,2);
 assert.equal(panel.children.filter(o=>o.name.startsWith('c64-DE9-upper-fastener-')).length,4);
 parent.updateMatrixWorld(true);
 for(const v of [.159087,.240149,.342736,.487807]){
  const from=new THREE.Vector3(1,.084,(v-.5)*.65);
  // Check the actual mesh opening, bypassing the display's no-pick function.
  const ray=new THREE.Raycaster(from,new THREE.Vector3(-1,0,0)), hits=[];
  THREE.Mesh.prototype.raycast.call(flange,ray,hits);
  assert.equal(hits.length,0,'connector centre must remain open');
 }
 const between=new THREE.Raycaster(new THREE.Vector3(1,.084,(.408-.5)*.65),new THREE.Vector3(-1,0,0));
 const hits=[];THREE.Mesh.prototype.raycast.call(flange,between,hits);
 assert(hits.length>0,'the region between DB9 ports is solid');
 assert.deepEqual(between.intersectObject(panel,true),[],'metal and fasteners should not intercept touches');
});
