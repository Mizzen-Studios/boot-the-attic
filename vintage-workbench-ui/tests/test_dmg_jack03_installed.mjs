import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildTeardownCase} from '../src/room-teardown-case.mjs';
import {buildDmgJack03Installed,DMG_CPU04_HARNESS_ANCHORS} from '../src/room-dmg-jack03.mjs';
function mesh(g,m,x,y,z,p){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o}
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
function build(){
 const parent=new THREE.Group();
 const spec=buildTeardownCase({id:'gameboy',parent,mat,mesh,box});
 // Harness wires are only built when the seated mainboard frame is supplied.
 const mainboard={width:.44,depth:.73,boardTop:spec.floor+.05};
 const fit=buildDmgJack03Installed({parent,mat,mesh,box,cylinder,...spec,mainboard});
 parent.updateMatrixWorld(true);
 return {parent,spec,mainboard,...fit};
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
});

test('mounted JACK03 harness has four tube leads from the J1 stubs to the supplied mainboard frame',()=>{
 const {parent,spec,mainboard}=build();
 const mount=parent.getObjectByName('dmg-jack03-installed');
 const pinNumber=o=>Number.parseInt(String(o.userData.jack03Pin.pin??'').replace(/\D/g,''),10);
 // Source J1 stubs: bounding-box centre in x/y, face toward the mainboard (min z), in board-group space.
 const stubs=mount.children.filter(o=>o.userData.jack03Pin?.ref==='J1').map(o=>{
  const bounds=new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(mount.matrix,o.matrix));
  return {pin:pinNumber(o),point:new THREE.Vector3((bounds.min.x+bounds.max.x)/2,(bounds.min.y+bounds.max.y)/2,bounds.min.z)};
 }).sort((a,b)=>a.pin-b.pin);
 assert.equal(stubs.length,4);
 assert.equal(new Set(stubs.map(s=>s.pin)).size,4);
 const rankByX=[...stubs].sort((a,b)=>a.point.x-b.point.x);

 const wires=[];
 parent.traverse(o=>{if(/^dmg-jack-installed-harness-\d+$/.test(o.name))wires.push(o);});
 assert.equal(wires.length,4);
 assert.deepEqual(wires.map(o=>o.name).sort(),[1,2,3,4].map(i=>'dmg-jack-installed-harness-'+i));
 const near=(a,b,message)=>assert.ok(a.distanceTo(b)<1e-6,message+' '+a.toArray()+' vs '+b.toArray());
 const minY=spec.floor+.008;
 const used=new Set();
 for(const wire of wires){
  assert.ok(wire.isMesh);
  assert.equal(wire.geometry.type,'TubeGeometry');
  const meta=wire.userData.harness;
  const stub=stubs.find(s=>s.pin===meta.pin);
  assert.ok(stub,'lead is tied to a real J1 pin');
  assert.ok(!used.has(meta.pin),'one lead per J1 pin');
  used.add(meta.pin);
  const points=wire.geometry.parameters.path.points;
  // The lead starts on the J1 stub (y is only lifted off the procedural floor).
  near(points[0],new THREE.Vector3(stub.point.x,Math.max(stub.point.y,minY),stub.point.z),'path starts at J1 stub');
  near(meta.jackEnd,points[0],'metadata jack end is path start');
  // The lead ends on the supplied frame at the anchor matching the stub's left-to-right order.
  const [u,v]=DMG_CPU04_HARNESS_ANCHORS[rankByX.indexOf(stub)];
  const end=new THREE.Vector3((u-.5)*mainboard.width,mainboard.boardTop+.004,(v-.5)*mainboard.depth);
  near(points.at(-1),end,'path ends at mainboard anchor');
  near(meta.mainboardEnd,end,'metadata mainboard end is path end');
  assert.ok(Math.abs(end.x)<=mainboard.width/2&&Math.abs(end.z)<=mainboard.depth/2,'end is inside board outline');
  assert.ok(parent.getObjectByName('dmg-jack-installed-harness-land-'+wire.name.split('-').at(-1)),'solder land at mainboard end');
 }
 assert.deepEqual([...used].sort((a,b)=>a-b),stubs.map(s=>s.pin));
});
