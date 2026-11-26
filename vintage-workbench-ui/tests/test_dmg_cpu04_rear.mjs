import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildDmgCpu04Rear} from '../src/room-dmg-cpu04-rear.mjs';
const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
test('same-revision detached CPU-04 underside keeps fitted shield, trails and 3D joints',()=>{
 const parent=new THREE.Group(),{plate,parts}=buildDmgCpu04Rear({parent,mesh,box,mat,batch(){},floor:0});
 assert.equal(plate.userData.detachedStudy,true);
 assert.equal(plate.geometry.parameters.shapes.holes.length,7);
 const shield=parent.getObjectByName('dmg-cpu04-fitted-copper-shield');
 assert.equal(shield.geometry.parameters.shapes.holes.length,4);
 assert.ok(shield.position.y>plate.position.y);
 const connector=parent.getObjectByName('dmg-cpu04-rear-ribbon-socket');
 assert.ok(connector.position.y>shield.position.y);
 assert.equal(parent.getObjectByName('dmg-cpu04-rear-metal').children.length,108);
 const overlay=parent.getObjectByName('dmg-cpu04-rear-optical-routes');
 assert.equal(overlay.userData.routeArtwork,true);
 const hits=[];overlay.raycast(new THREE.Raycaster(),hits);assert.deepEqual(hits,[]);
 assert.equal(parts.size,0);
});

test('exposed CPU-04 ribbon and port fields place 38 distinct solder reliefs on laminate',()=>{
 const parent=new THREE.Group(),{plate}=buildDmgCpu04Rear({parent,mesh,box,mat,batch(){},floor:0});
 parent.updateMatrixWorld(true);
 const ink=parent.getObjectByName('dmg-cpu04-top-field-solder');
 const centres=new Set();
 for(const [family,count] of [['port-field',16],['ribbon-field',22]]){
  const field=ink.getObjectByName('dmg-cpu04-'+family);
  assert.equal(field.children.length,count);
  field.children.forEach((joint,i)=>{
   const coords=field.userData.photoCentres[i];
   const key=coords.join(',');
   assert.ok(!centres.has(key));
   centres.add(key);
   assert.ok(joint.isMesh&&joint.position.y>.06);
   const ray=new THREE.Raycaster(new THREE.Vector3(joint.position.x,.09,joint.position.z),new THREE.Vector3(0,-1,0));
   assert.equal(ray.intersectObject(joint).length,0);
   assert.ok(ray.intersectObject(plate).length>0,'joint is supported by laminate');
  });
 }
 assert.equal(centres.size,38);
});
