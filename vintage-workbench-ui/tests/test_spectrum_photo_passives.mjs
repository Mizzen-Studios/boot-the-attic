import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import {buildBoardMesh} from '../src/room-board-mesh.mjs';
import {BOARD_PHOTOS} from '../src/room-board-photos.mjs';
import {spectrumObservedPassives as study} from '../src/room-spectrum-observed-passives-data.mjs';
import {spectrumLeftAxialFittings} from '../src/room-spectrum-passive-terminations-data.mjs';
import {batchInertHardware} from '../src/loft-assets.js';
const originalChipIds=['cpu','ula','lowram','highram','rom'];
const passiveChipId=/^spectrum-passive-opt-\d{3}$/;
function assertChipIds(chips){
 for(const id of originalChipIds)assert(chips.has(id),id+' must stay registered');
 const extra=[...chips.keys()].filter(id=>!originalChipIds.includes(id));
 assert.equal(extra.filter(id=>passiveChipId.test(id)).length,120);
 assert.equal(extra.filter(id=>!passiveChipId.test(id)).length,15);
 assert.equal(chips.size,140);
}
function build(key){
 const parent=new THREE.Group(), width=.87, depth=.524, boardTop=.032;
 const mat=(color,p)=>new THREE.MeshStandardMaterial({color,...p});
 const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;};
 const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
 const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
 const {plate,chips}=buildBoardMesh({key,regions:BOARD_PHOTOS[key][0].regions,parent,width,depth,boardTop,mat,mesh,box,cylinder,materials:new Set(),batch:batchInertHardware,floor:null});
 parent.updateMatrixWorld(true);
 return {parent,width,depth,boardTop,plate,chips};
}
test('120 donor passives rendered in at most 10 inert instance calls',()=>{
 const {parent,width,depth,plate,chips}=build('spectrum');
 const p=parent.getObjectByName('spectrum-original-photo-passives');
 assert.equal(p.userData.bodyCount,120);
 assert.equal(p.children.filter(o=>o.name.endsWith('-body')).reduce((n,m)=>n+m.count,0),120);
 const backing=p.children.filter(o=>o.name==='spectrum-passive-pick-backing');
 assert.equal(backing.length,1);
 const [pick]=backing;
 assert.equal(pick.material.visible,false);
 assert.equal(pick.count,120);
 assert(Array.isArray(pick.userData.teardownChipByInstance));
 assert.equal(pick.userData.teardownChipByInstance.length,120);
 assert(pick.userData.teardownChipByInstance.every(id=>passiveChipId.test(id)));
 assert(p.children.filter(o=>o!==pick).length<=10,'at most 10 drawn passive batches');
 assert(p.children.every(o=>o.isInstancedMesh));
 assert.equal(parent.getObjectByName('teardown-board-surface'),undefined,'replaced generic passes');
 assert.equal(parent.getObjectByName('teardown-spectrum-observed-ic6-front').userData.observedCopperSegments,3);
 assertChipIds(chips);
 const down=new THREE.Vector3(0,-1,0);
 for(const [id,family,u,v] of study.population){
  const chipId='spectrum-passive-'+id;
  const rawRay=new THREE.Raycaster(new THREE.Vector3((u/960-.5)*width,1,(v/578-.5)*depth),down);
  assert(rawRay.intersectObject(plate).length>0, family+' centre lies outside plate at '+u+','+v);
  const entry=chips.get(chipId);
  assert(entry,chipId+' is registered');
  const index=pick.userData.teardownChipByInstance.indexOf(chipId);
  assert(Number.isInteger(entry.backingInstance)&&entry.backingInstance>=0, chipId+' has a backing instance index');
  assert(index>=0, chipId+' has a proxy instance');
  assert.equal(entry.backingInstance,index,chipId+' backing index must equal its proxy instance');
  const m=new THREE.Matrix4(),actual=new THREE.Vector3();
  pick.getMatrixAt(index,m);
  actual.setFromMatrixPosition(m.premultiply(pick.matrixWorld));
  const ray=new THREE.Raycaster(new THREE.Vector3(actual.x,1,actual.z),down);
  const hits=ray.intersectObject(p,true);
  assert(hits.length>0, family+' centre hits no passive proxy');
  assert(hits.every(h=>h.object===pick),'only the invisible pick proxy is raycast');
  const own=hits.filter(h=>h.instanceId===index);
  assert(own.length>0, family+' actual centre does not hit its own proxy instance');
  assert(own.every(h=>pick.userData.teardownChipByInstance[h.instanceId]===chipId));
  assert(passiveChipId.test(chipId));
 }
});
test('photo passives do not affect any other machine',()=>{
 for(const key of ['nes','gameboy','c64','atari','atari2600','dos']){
  assert.equal(build(key).parent.getObjectByName('spectrum-original-photo-passives'),undefined);
 }
});

test('refits 16 original-photo DRAM bodies while preserving both learning groups',()=>{
 const {parent,width,depth,chips}=build('spectrum');
 const observed=new Map();
 parent.traverse(o=>{if(o.userData.observedPackage)observed.set(o.userData.observedPackage,o);});
 assert.equal(observed.size,16);
 for(const [group,bodies] of Object.entries(study.memoryBodies)){
  assert.equal(bodies.length,8);
  for(const [ref,x,z] of bodies){
   const part=observed.get(ref);
   assert.equal(part.userData.teardownChip,group);
   const a=part.getWorldPosition(new THREE.Vector3());
   assert(Math.abs(a.x-(x/960-.5)*width)<1e-6 && Math.abs(a.z-(z/578-.5)*depth)<1e-6);
  }
  assert(chips.get(group).body);
 }
});

test('all 256 formed DIP leads seat on their matching solder feet without stealing clicks',()=>{
 const {parent,boardTop,width,depth}=build('spectrum');
 const term=parent.getObjectByName('spectrum-dram-fitted-terminations');
 const leads=term.getObjectByName('spectrum-dram-formed-leads');
 const feet=term.getObjectByName('spectrum-dram-observed-solder-feet');
 assert.deepEqual(term.children,[leads,feet]);
 assert.equal(leads.count,256);
 assert.equal(feet.count,256);
 assert(leads.isInstancedMesh&&feet.isInstancedMesh);
 assert(leads.geometry.parameters.shapes.extractPoints().shape.length>=8);
 const position=new THREE.Vector3(),leg=new THREE.Matrix4(),pad=new THREE.Matrix4();
 const ray=new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0));
 for(const [n,[,u,v,w,d]] of Object.values(study.memoryBodies).flat().entries()){
  for(let i=0;i<16;i++){
   const side=i<8?-1:1,index=n*16+i;
   leads.getMatrixAt(index,leg);feet.getMatrixAt(index,pad);
   const tip=position.set(.723,.04,0).applyMatrix4(leg).clone();
   const solder=position.setFromMatrixPosition(pad);
   assert(Math.abs(tip.x-solder.x)<1e-7 && Math.abs(tip.z-solder.z)<1e-7);
   assert(Math.abs(solder.x-((u/960-.5)*width+side*.723*w*width/960))<1e-7);
   assert(Math.abs(solder.z-((v/578-.5)*depth+(((i%8+.5)/8-.5)*d*depth/578*.94)))<1e-7);
   assert(solder.y>boardTop);
   ray.ray.origin.set(solder.x,1,solder.z);
   assert.equal(ray.intersectObject(term,true).length,0);
  }
 }
});

test('four observed logic DIPs have 62 formed leads seated on visible pad rows',()=>{
 const {parent,width,depth,boardTop}=build('spectrum');
 const group=parent.getObjectByName('spectrum-logic-fitted-terminations');
 const leads=group.getObjectByName('spectrum-logic-formed-leads');
 const feet=group.getObjectByName('spectrum-logic-solder-feet');
 assert.equal(leads.count,62);
 assert.equal(feet.count,62);
 assert(leads.isInstancedMesh&&feet.isInstancedMesh);
 const a=new THREE.Matrix4(),b=new THREE.Matrix4(),tip=new THREE.Vector3(),pad=new THREE.Vector3();
 const locations=[[9,165,207,204,281],[8,436,466,194,259],[7,487,516,193,251],[7,545,577,193,252]];
 const ray=new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0));
 let j=0;
 for(const [n,l,r,p,q] of locations)for(const x of [l,r])for(let i=0;i<n;i++){
  leads.getMatrixAt(j,a);feet.getMatrixAt(j++,b);
  tip.set(1,.02,0).applyMatrix4(a);
  pad.setFromMatrixPosition(b);
  const z=p+i*(q-p)/(n-1);
  assert(Math.abs(tip.x-pad.x)<1e-7&&Math.abs(tip.z-pad.z)<1e-7);
  assert(Math.abs(pad.x-(x/960-.5)*width)<1e-7);
  assert(Math.abs(pad.z-(z/578-.5)*depth)<1e-7);
  assert(pad.y>boardTop);
  ray.ray.origin.set(pad.x,1,pad.z);
  assert.equal(ray.intersectObject(group,true).length,0);
 }
});

test('major ICs follow donor positions, keep their hotspots, and do not invent contacts under the heatsink',()=>{
 const {parent,width,depth,boardTop,chips}=build('spectrum');
 const ray=new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0));
 for(const [id,u,v,visible] of [['cpu',949.5,336,25],['ula',530,410,40],['rom',1081,261.5,21]]){
  const body=chips.get(id).body;
  const at=body.getWorldPosition(new THREE.Vector3());
  assert(Math.abs(at.x-(u/1440-.5)*width)<1e-7);
  assert(Math.abs(at.z-(v/867-.5)*depth)<1e-7);
  assert(at.y>boardTop);
  assert.equal(body.userData.visibleContacts,visible);
  ray.ray.origin.set(at.x,1,at.z);
  assert.equal(ray.intersectObject(body)[0].object.userData.teardownChip,id);
  const detail=body.parent.children[0];
  assert.equal(ray.intersectObject(detail,true).length,0);
  assert(detail.children.length<6,'decorative feet and shoulders are batched');
 }
 assert(parent.getObjectByName('spectrum-ula-visible-socket'));
});

test('left axial row replaces 30 proxy stubs with seated inert metal',()=>{
 const {parent,width,depth,boardTop,plate}=build('spectrum');
 const formed=parent.getObjectByName('spectrum-left-axial-fitted-terminations');
 const [leads,feet]=formed.children;
 assert.equal(leads.count,30);
 assert.equal(feet.count,30);
 assert(leads.isInstancedMesh&&feet.isInstancedMesh);
 const proxy=parent.getObjectByName('spectrum-visible-lead');
 assert.equal(proxy.count,2*study.population.filter(([id,type])=>type!=='ceramic'&&!spectrumLeftAxialFittings.some(([f])=>f===id)).length);
 const a=new THREE.Matrix4(),b=new THREE.Matrix4(),tip=new THREE.Vector3(),pad=new THREE.Vector3();
 const scale=new THREE.Vector3();
 const ray=new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0));
 const ids=new Set(),pips=new Set();
 let j=0;
 for(const [id,u,v,w,d,lx,lz,rx,rz] of spectrumLeftAxialFittings){
  ids.add(id);
  for(const [sign,x,z] of [[-1,lx,lz],[1,rx,rz]]){
   pips.add(x+','+z);
   assert(sign<0?x<u-w/2:x>u+w/2);
   leads.getMatrixAt(j,a);feet.getMatrixAt(j++,b);
   tip.set(1,.37,0).applyMatrix4(a);
   pad.setFromMatrixPosition(b);
   scale.setFromMatrixScale(b);
   assert(Math.abs(tip.x-pad.x)<1e-7&&Math.abs(tip.z-pad.z)<1e-7);
   assert(tip.y>boardTop&&tip.y<pad.y+scale.y*.5);
   assert(Math.abs(pad.x-(x/960-.5)*width)<1e-7);
   assert(Math.abs(pad.z-(z/578-.5)*depth)<1e-7);
   ray.ray.origin.set(pad.x,1,pad.z);
   assert(ray.intersectObject(plate).length>0);
   assert.equal(ray.intersectObject(formed,true).length,0);
  }
 }
 assert.equal(ids.size,15);
 assert.equal(pips.size,30);
});

test('left axial solder feet are hit by raw instance rays, not public rays, and misses off-board',()=>{
 const {parent,width,depth,plate}=build('spectrum');
 const formed=parent.getObjectByName('spectrum-left-axial-fitted-terminations');
 const feet=formed.getObjectByName('spectrum-left-axial-solder-feet');
 const [,u,v,,,lx,lz]=spectrumLeftAxialFittings[0];
 assert(Number.isFinite(u)&&Number.isFinite(v));
 const m=new THREE.Matrix4(),pad=new THREE.Vector3();
 feet.getMatrixAt(0,m);pad.setFromMatrixPosition(m);
 assert(Math.abs(pad.x-(lx/960-.5)*width)<1e-7&&Math.abs(pad.z-(lz/578-.5)*depth)<1e-7);
 const ray=new THREE.Raycaster(new THREE.Vector3(pad.x,1,pad.z),new THREE.Vector3(0,-1,0));
 const raw=[];
 THREE.InstancedMesh.prototype.raycast.call(feet,ray,raw);
 assert(raw.length>0,'raw instance ray hits registered foot');
 assert.equal(raw[0].instanceId,0);
 assert.equal(ray.intersectObject(formed,true).length,0,'public ray ignores fitted metal');
 const off=new THREE.Raycaster(new THREE.Vector3(width,1,depth),new THREE.Vector3(0,-1,0));
 const miss=[];
 THREE.InstancedMesh.prototype.raycast.call(feet,off,miss);
 assert.equal(miss.length,0);
 assert.equal(off.intersectObject(plate).length,0,'out-of-board ray misses plate');
});
