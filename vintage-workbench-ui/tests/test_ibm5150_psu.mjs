import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {buildTeardownBoard} from '../src/room-teardown.mjs';
import {ibmPsuPowerPopulation,ibmPsuAcPopulation,ibmPsuSolderCorridors} from '../src/room-ibm5150-psu-data.mjs';

const mesh=(g,m,x,y,z,root)=>{
 const node=new THREE.Mesh(g,m);node.position.set(x,y,z);root.add(node);return node;
};
const mat=(color,params={})=>new THREE.MeshStandardMaterial({color,...params});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);

test('Sams IBM 5150 PSU study keeps measured, grid and obscured placements distinct',()=>{
 assert.equal(ibmPsuPowerPopulation.length,142);
 assert.equal(ibmPsuPowerPopulation.filter(o=>o.basis==='visible-body').length,18);
 assert.equal(ibmPsuAcPopulation.filter(o=>o.basis==='callout-partly-obscured').length,4);
 assert.deepEqual(ibmPsuAcPopulation.map(o=>o.ref).sort(),['C1','C2','C5','C6','F1','J4','L1','L2','L3','R1']);
 for(const board of [ibmPsuPowerPopulation,ibmPsuAcPopulation]){
  assert.equal(new Set(board.map(o=>o.ref)).size,board.length);
  assert.equal(new Set(board.map(o=>[o.u,o.v].join('/'))).size,board.length);
  for(const {u,v} of board)assert.ok(u>0&&u<1&&v>0&&v<1);
 }
 assert.equal(ibmPsuSolderCorridors.length,32);
 for(const {width,path} of ibmPsuSolderCorridors){
  assert.ok(width>0&&width<.1&&path.length>=3);
  for(const [u,v] of path)assert.ok(u>0&&u<1&&v>0&&v<1);
 }
});

test('IBM PSU study exposes inert boards and restores the unchanged installed hardware',()=>{
 const host=new THREE.Group(),original=new THREE.Group();host.add(original);
 const scene=buildTeardownBoard({id:'dos',original,box,roundBox:box,cylinder,mesh,mat,materials:new Set(),batch(){}});
 const {views,lid,board}=scene;
 const assembly=[lid,board.getObjectByName('teardown-lower-case'),board.getObjectByName('ibm-tandon-adapter-cable-socket')];
 assert.ok(assembly.every(o=>o?.visible));
 assert.ok(views.get('dos').group.visible&&views.get('ibm-fdc').group.visible);
 for(const key of ['ibm-psu-main','ibm-psu-solder','ibm-psu-ac']){
  const view=views.get(key);assert.match(view.photo.title,/comparison/);assert.ok(!view.group.visible);
 }
 const primary=views.get('dos');
 const planarPos=primary.group.position.clone();
 for(const [key,n] of [['ibm-psu-main',142],['ibm-psu-ac',10],['ibm-psu-solder',0]]){
  const view=views.get(key);scene.showView(view);view.group.updateMatrixWorld(true);
  assert.ok(view.group.visible&&view.group.userData.ibmPsuStudy.detached&&!view.installed);
  assert.ok(!primary.group.visible&&assembly.every(o=>!o.visible));
  const parts=view.group.children.filter(o=>o.userData.ibmPsuPart);
  assert.equal(parts.length,n);
  const copper=view.group.getObjectByName('ibm-psu-selected-visible-solder-corridors');
  assert.equal(Boolean(copper),key==='ibm-psu-solder');
  const ray=new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0));
  assert.ok(ray.intersectObject(view.surface).length);
  const hits=ray.intersectObject(view.group,true);
  assert.ok(hits.every(h=>h.object===view.surface));
  if(copper){
   assert.equal(copper.userData.visibleSpanCount,32);
   assert.ok(copper.geometry.attributes.position.count>300);
   assert.ok(copper.geometry.attributes.normal.getY(0)>.99);
   assert.equal(copper.material.map,null);
  }
  scene.showView(primary);
  assert.ok(primary.group.visible&&!view.group.visible&&assembly.every(o=>o.visible));
  assert.ok(views.get('ibm-fdc').group.visible&&views.get('ibm-tandon-logic-a').group.visible);
  assert.deepEqual(primary.group.position,planarPos);
 }
});

test('IBM PSU grid-estimated connector bodies sit on the PCB',()=>{
 const host=new THREE.Group(),original=new THREE.Group();host.add(original);
 const scene=buildTeardownBoard({id:'dos',original,box,roundBox:box,cylinder,mesh,mat,materials:new Set(),batch(){}});
 const view=scene.views.get('ibm-psu-main');scene.showView(view);view.group.updateMatrixWorld(true);
 const outline=new THREE.Box3().setFromObject(view.surface);
 const placements=view.group.children.filter(o=>o.userData.ibmPsuPart);
 const bodies=view.group.getObjectByName('ibm-psu-opaque').children;
 assert.equal(bodies.length,placements.length);
 const plugs=placements.map((d,i)=>[d,bodies[i]]).filter(([d])=>d.userData.ibmPsuPart.kind==='plug');
 assert.equal(plugs.length,2);
 for(const [d,body] of plugs){
  const bounds=new THREE.Box3().setFromObject(body);
  assert.ok(bounds.min.x>=outline.min.x-1e-6&&bounds.max.x<=outline.max.x+1e-6&&bounds.min.z>=outline.min.z-1e-6&&bounds.max.z<=outline.max.z+1e-6,
   d.userData.ibmPsuPart.ref+' overhangs the board');
 }
});
