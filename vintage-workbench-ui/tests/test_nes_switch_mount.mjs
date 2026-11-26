import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {buildNesSwitchBoard} from '../src/room-nes-switch.mjs';

function fixture(){
 const parent=new THREE.Group();
 function mesh(geometry,material,x,y,z,group){
   const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);group.add(m);return m;
 }
 const mat=(color,params)=>new THREE.MeshStandardMaterial({color,...params});
 const box=(w,h,d,x,y,z,color,group)=>mesh(new THREE.BoxGeometry(w,h,d),color,x,y,z,group);
 return {parent,mat,mesh,box,floor:.018};
}
const near=(a,b)=>Math.abs(a-b)<1e-8;
test('mounted SW-02 sits on board posts and aligns with both front-left switch caps',()=>{
 const f=fixture();
 const {plate,parts,width,depth,top}=buildNesSwitchBoard({...f,solderFace:false,mounted:true});
 f.parent.updateMatrixWorld(true);
 assert.equal(plate.userData.installedSwitchBoard,true);
 assert.equal(plate.geometry.parameters.shapes.holes.length,15);
 assert.ok(width>.28 && depth<.09);
 assert.equal(f.parent.getObjectByName('nes-switch-display-cradle'),undefined);
 const laminate=new THREE.Box3().setFromObject(plate);
 assert.ok(laminate.min.x>-.354&&laminate.max.x<0,'board clears the inside of the left wall');
 assert.ok(laminate.min.z>.15&&laminate.max.z<.244,'board clears the front wall and stays in the front strip');
 const supports=f.parent.children.filter(o=>o.name==='nes-switch-mount-boss');
 const pins=f.parent.children.filter(o=>o.name==='nes-switch-mount-pin');
 assert.equal(supports.length,2);assert.equal(pins.length,2);
 for(let i=0;i<2;i++){
   const boss=new THREE.Box3().setFromObject(supports[i]);
   assert.ok(near(boss.min.y,f.floor)&&near(boss.max.y,laminate.min.y));
   const pin=pins[i],a=new THREE.Box3().setFromObject(pin);
   assert.ok(a.max.y>top&&near(a.min.y,laminate.min.y));
   const hole=plate.geometry.parameters.shapes.holes[5+i];
   const bounds=new THREE.Box2().setFromPoints(hole.getPoints());
   assert.ok(bounds.containsPoint(new THREE.Vector2(pin.position.x,-pin.position.z)));
 }
 const links=f.parent.children.filter(o=>o.name==='nes-switch-button-link');
 assert.equal(links.length,2);
 for(const [i,key,x] of [[0,'power',-.250],[1,'reset',-.130]]){
   const body=parts.get('nes-sw02-'+key).body;
   const worldPos=body.getWorldPosition(new THREE.Vector3());
   const link=links[i].getWorldPosition(new THREE.Vector3());
   assert.ok(near(worldPos.x,x)&&near(link.x,x));
   assert.ok(Math.abs(link.y-.055)<.004,'mechanical links align in height');
   assert.ok(near(new THREE.Box3().setFromObject(links[i]).max.z,.241));
 }
});
test('solder-side optics cannot accidentally be mounted upside down',()=>{
 assert.throws(()=>buildNesSwitchBoard({...fixture(),solderFace:true,mounted:true}),/detached study/);
 const f=fixture(),result=buildNesSwitchBoard({...f,solderFace:true});
 assert.equal(result.parts.size,0);
 assert.equal(f.parent.children.filter(o=>o.name==='nes-switch-rear-copper').length,7);
 assert.equal(f.parent.children.filter(o=>o.name==='nes-switch-display-cradle').length,2);
});
