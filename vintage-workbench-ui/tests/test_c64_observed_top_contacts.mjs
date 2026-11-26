import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { c64ObservedTopContacts } from '../src/room-c64-edge-contacts-data.mjs';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';

const width=1.42, depth=.65, boardTop=.067;
const materials=new Set();
function mat(color,parameters={}) {
 const material=new THREE.MeshStandardMaterial({color,...parameters});
 materials.add(material);
 return material;
}
function mesh(geometry,material,x,y,z,group) {
 const object=new THREE.Mesh(geometry,material);
 object.position.set(x,y,z); group.add(object); return object;
}
const box=(w,h,d,x,y,z,m,g)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,g);
const cylinder=(r,h,x,y,z,m,g)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,g);

function makeBoard() {
 const parent=new THREE.Group();
 const {plate}=buildBoardMesh({key:'c64',regions:{},width,depth,boardTop,parent,mesh,box,cylinder,
  mat,materials,batch(){},floor:null});
 parent.updateMatrixWorld(true);
 return {parent,plate};
}

test('renders the 18 observed contacts over the board, right side up, in two non-interactive meshes',()=>{
 const {parent,plate}=makeBoard();
 for(const [row,finish,contacts] of c64ObservedTopContacts) {
  const object=parent.getObjectByName('teardown-c64-observed-top-'+row.toLowerCase());
  assert(object);
  const count=row==='CN2'?12:6;
  assert.equal(contacts.length,count);
  assert.equal(object.userData.observedTopContactCount,count);
  assert.deepEqual(contacts.map(([pin])=>pin),Array.from({length:count},(_,i)=>count-i));
  assert.equal(object.geometry.getAttribute('position').count,4*count);
  assert.equal(object.geometry.getIndex().count,6*count);
  assert.equal(object.material.color.getHexString(),finish==='gold-toned'?'caa24f':'b0a99a');
  assert.equal(object.castShadow,false);
  assert.equal(object.receiveShadow,false);
  const normal=object.geometry.getAttribute('normal');
  for(let i=0;i<normal.count;i++) assert(normal.getY(i)>.999);
  for(const [,outline] of contacts) for(const [u,v] of outline) {
   const ray=new THREE.Raycaster(new THREE.Vector3((u-.5)*width,1,(v-.5)*depth),
    new THREE.Vector3(0,-1,0));
   assert(ray.intersectObject(plate,false).length>0, 'Observed contact must not overhang the plate');
  }
  const [u,v]=contacts[0][1].reduce((p,xy)=>[p[0]+xy[0]/4,p[1]+xy[1]/4],[0,0]);
  const ray=new THREE.Raycaster(new THREE.Vector3((u-.5)*width,1,(v-.5)*depth),
   new THREE.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(object,false).length,0);
 }
});

test('does not leave either of the former 28-contact placeholder rows',()=>{
 const {parent}=makeBoard();
 const found=[];
 parent.traverse(o=>{
  if(!o.isMesh||o.geometry.type!=='BoxGeometry'||o.material.color?.getHexString()!=='caa24f')return;
  const p=o.getWorldPosition(new THREE.Vector3());
  if(p.z<-.4*depth&&p.x<-.12*width) found.push(o);
 });
 assert.equal(found.length,0);
});
