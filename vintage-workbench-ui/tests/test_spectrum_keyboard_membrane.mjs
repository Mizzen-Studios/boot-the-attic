import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildSpectrumKeyboardMembrane} from '../src/room-spectrum-keyboard-membrane.mjs';

test('each detached keyboard tail has the right number of terminal strips and remains with the shell',()=>{
 const lid=new THREE.Group();
 function mesh(g,m,x,y,z,p){const object=new THREE.Mesh(g,m);object.position.set(x,y,z);p.add(object);return object;}
 function box(w,h,d,x,y,z,m,p){return mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);}
 const membrane=buildSpectrumKeyboardMembrane({lid,mesh,box,mat:(color,options)=>new THREE.MeshStandardMaterial({color,...options})});
 assert.equal(membrane.parent,lid);
 assert.equal(membrane.children.find(o=>o.name==='spectrum-membrane-backing').geometry.parameters.width,.798);
 for(const [part,contacts] of [['kb1',5],['kb2',8]]){
  const tail=membrane.getObjectByName('spectrum-keyboard-membrane-'+part);
  assert.deepEqual(tail.userData,{contactCount:contacts,socket:'spectrum-fitted-'+part,isDetached:true});
  const strips=tail.children.filter(o=>o.name==='spectrum-flex-contact');
  assert.equal(strips.length,contacts);
  const flex=tail.getObjectByName('spectrum-flex-substrate');
  const positions=flex.geometry.getAttribute('position');
  assert.equal(positions.getY(0)>.065,true);
  assert.equal(positions.getY(32)<.026,true);
  assert(positions.getZ(0)<positions.getZ(32));
  for(const strip of strips){
   assert.equal(strip.material.map,null);
   assert(strip.geometry.getAttribute('position').getY(0)<.034);
   assert.equal(strip.raycast(),undefined);
  }
  const vertex=new THREE.Vector3().fromBufferAttribute(positions,0);
  const seated=tail.localToWorld(vertex.clone());
  lid.position.x=.28;lid.position.y=.13;lid.rotation.y=.17;
  const parked=tail.localToWorld(vertex.clone());
  assert(parked.distanceTo(seated)>.2,'attachment follows the transformed cover');
  lid.position.set(0,0,0);lid.rotation.y=0;
 }
});
