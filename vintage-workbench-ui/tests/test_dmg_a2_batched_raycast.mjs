import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {batchStaticLoft} from '../src/loft-assets.js';
import {buildDmgA2Power} from '../src/room-dmg-a2-power.mjs';

const mat=(c,extra)=>new THREE.MeshStandardMaterial({color:c,...extra});
const mesh=(geometry,material,x,y,z,parent)=>{
 const item=new THREE.Mesh(geometry,material);item.position.set(x,y,z);parent.add(item);return item;
};
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);

// Shoot at the interior of a triangle using the material's actual facing.
function aimedRay(item){
 const {attributes:{position},index}=item.geometry;
 for(let n=0;n<(index?.count??position.count);n+=3){
  const [a,b,c]=[0,1,2].map(i=>new THREE.Vector3().fromBufferAttribute(position,index?index.getX(n+i):n+i).applyMatrix4(item.matrixWorld));
  const dir=b.clone().sub(a).cross(c.clone().sub(a));
  if(dir.lengthSq()<1e-18)continue;
  dir.normalize().multiplyScalar(item.material.side===THREE.BackSide?-1:1);
  const center=a.add(b).add(c).divideScalar(3);
  return new THREE.Raycaster(center.clone().addScaledVector(dir,.01),dir.negate(),0,.03);
 }
 throw Error('No triangle in '+item.name);
}

test('A2 rear mask, copper paths, and solder relief stay inert after scene batching',()=>{
 for(const mode of ['front','rear','installed']){
  const root=new THREE.Group();
  buildDmgA2Power({parent:root,mat,mesh,box,cylinder,batch:batchStaticLoft,floor:0,w:.65,d:1.13,mode});
  root.updateMatrixWorld(true);
  const parts=[];
  let masks=0;
  root.traverse(item=>{
   if(item.isMesh&&item.material.side===THREE.BackSide){parts.push(['mask',item]);masks++;}
  });
  assert.equal(masks,1,mode+' rear mask');
  for(const [type,name] of [['copper','dmg-a2-observed-rear-copper'],['relief','dmg-a2-solder-relief']]){
   const start=parts.length;
   root.getObjectByName(name).traverse(item=>{if(item.isMesh)parts.push([type,item]);});
   assert.ok(parts.length>start,mode+' '+type+' must have geometry');
  }
  for(const [label,item] of parts){
   const ray=aimedRay(item), control=[];
   THREE.Mesh.prototype.raycast.call(item,ray,control);
   assert.ok(control.length,mode+' '+label+' control ray did not reach the actual mesh');
   assert.equal(ray.intersectObject(item,false).length,0,mode+' '+label+' captured an aimed ray');
  }
 }
});
