import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildTeardownCase} from '../src/room-teardown-case.mjs';
import {buildDmgJack03Installed} from '../src/room-dmg-jack03.mjs';
function mesh(g,m,x,y,z,p){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o}
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
function build(){
 const parent=new THREE.Group();
 const spec=buildTeardownCase({id:'gameboy',parent,mat,mesh,box});
 const fit=buildDmgJack03Installed({parent,mat,mesh,box,cylinder,...spec});
 parent.updateMatrixWorld(true);
 return {parent,spec,...fit};
}
test('mounted JACK03 has solder side up, existing training asset remains untouched, and socket fits scene notch',()=>{
 const {parent,spec,plate,parts}=build();
 const mount=parent.getObjectByName('dmg-jack03-installed');
 const copper=parent.getObjectByName('dmg-jack-installed-rear-copper');
 assert.ok(mount?.isGroup);
 assert.ok(plate.userData.installedStudy);
 assert.equal(parts.size,1);
 assert.equal(copper.userData.copperRegions.length,9);
 assert.equal(mount.children.filter(o=>o.userData.jack03Pin).length,14);
 const outline=parent.getObjectByName('teardown-gameboy-wall-and-jack-aperture');
 const walls=parent.getObjectByName('teardown-case-walls');
 const pocket=new THREE.Box3().setFromObject(plate);
 assert.ok(pocket.max.z>.54&&pocket.max.z<.571);
 const centerX=-.0042;
 const towardPort=new THREE.Vector3(0,0,1);
 const intersects=(x,y,z)=>new THREE.Raycaster(new THREE.Vector3(x,y,z),towardPort).intersectObjects([walls,outline],false);
 for(const x of [centerX-.024,centerX,centerX+.024]){
  for(const y of [-.106,-.092,-.080,-.066,-.058])assert.equal(intersects(x,y,.50).length,0,'socket notch projects open across radius samples');
 }
 assert.ok(intersects(.046,-.085,.56).length>0,'case wall remains beside aperture');
 assert.equal(intersects(-.16,-.061,.51)[0]?.point.z.toFixed(3),'0.571','cavity extends under laminate');
 const { min }=new THREE.Box3().setFromObject(mount);
 assert.ok(min.y>spec.floor,'hidden fitted parts do not puncture procedural case floor');
 const rear=copper.getWorldPosition(new THREE.Vector3());
 assert.ok(rear.y>pocket.min.y,'rear face is toward opened case');
 const hits=[];
 copper.raycast(new THREE.Raycaster(),hits);
 assert.deepEqual(hits,[]);
 for(let i=1;i<=4;i++)assert.ok(parent.getObjectByName('dmg-jack-installed-harness-'+i)?.isMesh);
});
