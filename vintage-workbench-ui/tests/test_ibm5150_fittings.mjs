import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BoxGeometry,CylinderGeometry,Group,Mesh,MeshStandardMaterial,Raycaster,Vector3} from '../src/vendor/three.module.js';
import {addIbm5150Fittings} from '../src/room-ibm5150-fittings.mjs';

test('IBM renders independent fitted connectors, seats and eight-lever switch banks',()=>{
 const parent=new Group();
 const mat=(color,opts={})=>new MeshStandardMaterial({color,...opts});
 const mesh=(geometry,material,x,y,z,owner)=>{
  const m=new Mesh(geometry,material);m.position.set(x,y,z);owner.add(m);return m;
 };
 const box=(w,h,d,x,y,z,m,g)=>mesh(new BoxGeometry(w,h,d),m,x,y,z,g);
 const cylinder=(r,h,x,y,z,m,g)=>mesh(new CylinderGeometry(r,r,h,12),m,x,y,z,g);
 const base=addIbm5150Fittings({width:1,depth:.715,boardTop:.03,parent,box,cylinder,mat,batch(){}});
 parent.updateMatrixWorld(true);
 assert.ok(base?.isGroup);
 const outlines=[];
 for(const [name,key,count] of [['power-1','contacts',6],['power-2','contacts',6],
   ['configuration-1','levers',8],['configuration-2','levers',8],
   ['keyboard','contacts',5],['cassette','contacts',5],['speaker-header','contacts',4],['coprocessor-socket','contacts',40]]){
  const fitting=base.getObjectByName('ibm5150-fitting-'+name);
  assert.equal(fitting?.userData[key],count);
  const bounds=new Box3().setFromObject(fitting);
  assert.ok(!bounds.isEmpty());outlines.push(bounds);
  fitting.traverse(child=>{if(child.isMesh)assert.equal(child.material.map,null);});
 }
 assert.ok(outlines[0].max.x<outlines[1].min.x,'PSU sockets don’t overlap');
 assert.ok(outlines[4].max.z<outlines[5].min.z,'DIN sockets don’t overlap');
 assert.equal(base.getObjectByName('ibm5150-fitting-coprocessor-socket').userData.fittedChip,false);
 const center=outlines[0].getCenter(new Vector3());
 const ray=new Raycaster(new Vector3(center.x,center.y+1,center.z),new Vector3(0,-1,0));
 assert.equal(ray.intersectObject(base,true).length,0,'non-teaching parts do not steal chip picks');
});
