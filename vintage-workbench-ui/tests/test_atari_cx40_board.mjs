import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildAtariCx40Board} from '../src/room-atari-cx40-board.mjs';

const mat=(color,o={})=>new THREE.MeshStandardMaterial({color,...o});
const mesh=(geo,m,x,y,z,parent)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);parent?.add(o);return o;};
const box=(w,h,d,x,y,z,m,parent)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,parent);
const cylinder=(r,h,x,y,z,m,parent)=>mesh(new THREE.CylinderGeometry(r,r,h,16),m,x,y,z,parent);

const parent=new THREE.Group();
const board=buildAtariCx40Board({parent,mesh,box,cylinder,mat});
parent.updateMatrixWorld(true);
const copper=board.group.children.find(o=>o.name==='atari-cx40-observed-copper');
assert.ok(copper,'copper mesh exists');
const holes=board.plate.geometry.parameters.shapes.holes.map(hole=>hole.getPoints().map(({x,y})=>[x,-y]));
assert.equal(holes.length,7);

// Raw geometry raycast, bypassing the inert override.
const rawHits=(x,z)=>{
 const rc=new THREE.Raycaster(new THREE.Vector3(x,1,z),new THREE.Vector3(0,-1,0));
 const out=[];THREE.Mesh.prototype.raycast.call(copper,rc,out);return out;
};

const pos=copper.geometry.getAttribute('position');
assert.ok(pos.count>0&&pos.count%3===0);
let positive=0;
for(let i=0;i<pos.count;i+=3){
 const cx=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3,cz=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3;
 if(rawHits(cx,cz).length>0)positive++;
 const publicRay=new THREE.Raycaster(new THREE.Vector3(cx,1,cz),new THREE.Vector3(0,-1,0));
 assert.equal(publicRay.intersectObject(copper,false).length,0,'aimed public ray leaves foil inert');
}
assert.equal(positive,pos.count/3,'every clipped triangle centroid is a raw hit');

for(const [h,hole] of holes.entries()){
 const cx=hole.reduce((s,p)=>s+p[0],0)/hole.length,cz=hole.reduce((s,p)=>s+p[1],0)/hole.length;
 const r=Math.min(...hole.map(p=>Math.hypot(p[0]-cx,p[1]-cz)))*.9*Math.cos(Math.PI/hole.length);
 const samples=[[cx,cz]];
 for(let k=0;k<16;k++)for(const f of [.5,1])samples.push([cx+r*f*Math.cos(k*Math.PI/8),cz+r*f*Math.sin(k*Math.PI/8)]);
 for(const [x,z] of samples){
  const ray=new THREE.Raycaster(new THREE.Vector3(x,1,z),new THREE.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(board.plate,false).length,0,'sample lies in the opening in the actual plate');
  assert.equal(rawHits(x,z).length,0,`no copper hit inside hole ${h} at ${x},${z}`);
 }
}

// No triangle vertex lies strictly inside a hole polygon.
const inside=(poly,p)=>{
 let sign=0;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length];
  const s=(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  if(Math.abs(s)<1e-12)return false;
  if(!sign)sign=Math.sign(s);else if(Math.sign(s)!==sign)return false;
 }
 return true;
};
for(let i=0;i<pos.count;i++)for(const hole of holes){
 const cx=hole.reduce((s,p)=>s+p[0],0)/hole.length,cz=hole.reduce((s,p)=>s+p[1],0)/hole.length;
 const shrunk=hole.map(p=>[cx+(p[0]-cx)*.98,cz+(p[1]-cz)*.98]);
 assert.equal(inside(shrunk,[pos.getX(i),pos.getZ(i)]),false,'vertex inside hole');
}

assert.ok(pos.count/3<400,'triangle count stays modest');
console.log('atari cx40 board test file loaded');
