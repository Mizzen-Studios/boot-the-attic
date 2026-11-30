import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';
import { BOARD_PHOTOS } from '../src/room-board-photos.mjs';
import { batchInertHardware } from '../src/loft-assets.js';
import { decodeSpectrumOpticalFront } from '../src/room-spectrum-optical-front.mjs';
import { spectrumIssue4bOpticalFront } from '../src/spectrum-issue4b-optical-front-data.mjs';
import { spectrumObservedPassives } from '../src/room-spectrum-observed-passives-data.mjs';
import { spectrumObservedSupport } from '../src/room-spectrum-observed-support.mjs';
const originalChipIds=['cpu','ula','lowram','highram','rom'];
const passiveChipId=/^spectrum-passive-opt-\d{3}$/;
function assertChipIds(chips){
 for(const id of originalChipIds)assert(chips.has(id),id+' must stay registered');
 const extra=[...chips.keys()].filter(id=>!originalChipIds.includes(id));
 assert.equal(extra.filter(id=>passiveChipId.test(id)).length,120);
 assert.equal(extra.filter(id=>!passiveChipId.test(id)).length,15);
 assert.equal(chips.size,140);
}

test('optical copper has broad coverage and no image colours',()=>{
 const { width, height, rgba }=decodeSpectrumOpticalFront();
 assert.equal(width,1920); assert.equal(height,1156);
 let nonzero=0; for(let i=0;i<rgba.length;i+=4){
  if(rgba[i+3])nonzero++;
  if(rgba[i]!==255||rgba[i+1]!==255||rgba[i+2]!==255)assert.fail('not a binary optical mask');
 }
 assert.equal(nonzero,spectrumIssue4bOpticalFront.pixels);
 assert.equal(spectrumIssue4bOpticalFront.regions,364);
 for(const [u,v] of [[440,224],[650,220],[540,340],[799,208],[856,510],[384,80],[143,88]]) {
  assert.equal(rgba[(v*2*width+u*2)*4+3],0,'suppressed foreground');
 }
 const boxes=[[110,155,250,374],[427,259,599,291],[690,236,865,355],[80,376,673,408],[102,486,392,513]];
 for(const [l,t,r,b] of boxes){
  let present=0;
  for(let y=t*2;y<b*2;y++)for(let x=l*2;x<r*2;x++)present+=rgba[(y*width+x)*4+3]>0;
  assert(present>1000, 'coverage is visible in each route corridor');
 }
 assert.throws(()=>decodeSpectrumOpticalFront({width:1,height:1,rle:'gA=='}),/Truncated/);
 assert.throws(()=>decodeSpectrumOpticalFront({width:-1,height:1,rle:''}),/size/);
 assert.throws(()=>decodeSpectrumOpticalFront({width:1,height:1,rle:'BA=='}),/Invalid.*run/);
});

test('installed Spectrum optical layer is clipped, inert, and below verified copper',()=>{
 const parent=new THREE.Group(), width=.87, depth=.52, boardTop=.032;
 const mat=(color,p)=>new THREE.MeshStandardMaterial({color,...p});
 const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o;};
 const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
 const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
 const {plate,chips}=buildBoardMesh({key:'spectrum',regions:BOARD_PHOTOS.spectrum[0].regions,parent,width,depth,boardTop,mat,mesh,box,cylinder,materials:new Set(),batch:batchInertHardware});
 parent.updateMatrixWorld(true);
 const layer=parent.getObjectByName('teardown-spectrum-front-optical');
 assert.equal(layer.geometry.parameters.shapes,plate.geometry.parameters.shapes);
 assert.equal(layer.rotation.x,plate.rotation.x);
 assert.equal(layer.userData.apparentRegions,364);
 assert.equal(layer.userData.noVerifiedNetlist,true);
 assert(layer.position.y<parent.getObjectByName('teardown-spectrum-observed-ic6-front').position.y);
 assert(!layer.castShadow&&!layer.receiveShadow);
 const ray=new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0));
 assert.equal(ray.intersectObject(layer).length,0);
 const fittings=parent.getObjectByName('spectrum-issue4b-fitted-hardware');
 assert.equal(fittings.getObjectByName('spectrum-fitted-kb1').userData.contactCount,5);
 assert.equal(fittings.getObjectByName('spectrum-fitted-kb2').userData.contactCount,8);
 const heatSink=fittings.getObjectByName('spectrum-fitted-heatsink-outline');
 assert(heatSink.geometry.isBufferGeometry);
 // Check extrusion itself: central notch and ROM clearance must not have metal above them.
 for(const [u,v,expectsMetal] of [[405,90,true],[700,85,true],[471,35,false],[701,146,false],[470,161,false]]){
   ray.ray.origin.set((u/960-.5)*width,1,(v/578-.5)*depth);
   const intersects=[];
   THREE.Mesh.prototype.raycast.call(heatSink,ray,intersects);
   assert.equal(intersects.length>0,expectsMetal);
   for(const hit of ray.intersectObject(fittings,true)){
    let node=hit.object;
    while(node&&node.userData.teardownChip===undefined)node=node.parent;
    assert(node,'fitted ray hit at '+u+','+v+' has no registered part ID');
   }
 }

 const power=fittings.getObjectByName('spectrum-fitted-power-jack');
 const hollow=power.getObjectByName('spectrum-power-open-barrel');
 assert.equal(power.children.filter(o=>o.name==='spectrum-power-lug').length,2);
 assert.equal(power.children.filter(o=>o.name==='spectrum-power-lug-joint').length,2);
 assert(power.getObjectByName('spectrum-power-centre-pin').isMesh);
 ray.ray.direction.set(0,0,1);
 for(const [offset,solid] of [[0,false],[.5,false],[.84,true]]){
  ray.ray.origin.copy(hollow.position);
  ray.ray.origin.x+=13*width/960*offset;
  ray.ray.origin.z-=1;
  const hits=[];
  THREE.Mesh.prototype.raycast.call(hollow,ray,hits);
  assert.equal(hits.length>0,solid,'open rear mouth retains its shell wall');
  for(const hit of ray.intersectObject(power,true)){
   let node=hit.object;
   while(node&&node.userData.teardownChip===undefined)node=node.parent;
   assert(node,'power shell hit has no registered part ID');
  }
 }
 const cassette=fittings.getObjectByName('spectrum-fitted-cassette-socket');
 const mouth=cassette.getObjectByName('spectrum-cassette-open-mouth');
 assert.equal(mouth.geometry.parameters.shapes.holes.length,1);
 for(const [offset,hit] of [[0,false],[.86,true]]){
  ray.ray.origin.copy(mouth.position);
  ray.ray.origin.x+=offset*12*width/960;
  ray.ray.origin.z-=1;
  const matches=[];
  THREE.Mesh.prototype.raycast.call(mouth,ray,matches);
  assert.equal(matches.length>0,hit,'cassette mouth has a physical opening');
 }
 const clips=cassette.children.filter(o=>o.name==='spectrum-cassette-visible-slotted-tab');
 assert.equal(clips.length,2);
 assert(clips.every(o=>o.geometry.parameters.shapes.holes.length===1));
 const rf=fittings.getObjectByName('spectrum-rf-adjacent-axial-row');
 assert.equal(rf.children.length,4);
 const axis=rf.children.map(part=>{
  const body=part.getObjectByName('spectrum-rf-axial-package');
  const ends=part.children.filter(o=>o.name==='spectrum-rf-axial-lead').map(o=>o.geometry.parameters.path.points.at(-1));
  assert.equal(ends.length,2);
  assert(ends[0].z<body.position.z&&ends[1].z>body.position.z);
  assert(ends.every(p=>p.y===boardTop));
  return body.position.x;
 });
 assert(axis.every((x,i)=>i===0||x>axis[i-1]),'the two tan packages are separate');
 assert.equal(ray.intersectObject(rf,true).length,0);
 const c80=fittings.getObjectByName('spectrum-fitted-c80');
 const c80body=c80.getObjectByName('spectrum-c80-body');
 assert.equal(c80body.rotation.z,Math.PI/2);
 const leads=c80.children.filter(o=>o.name==='spectrum-c80-lead');
 assert.equal(leads.length,2);
 for(const [i,lead] of leads.entries()){
  lead.geometry.computeBoundingBox();
  const {min,max}=lead.geometry.boundingBox;
  assert(i===0?max.x<c80body.position.x:min.x>c80body.position.x);
  assert(Math.abs(min.y-boardTop)<.003);
  assert.equal(ray.intersectObject(lead).length,0);
 }
 const converter=fittings.getObjectByName('spectrum-fitted-converter-coil-and-d19');
 assert(converter.getObjectByName('spectrum-converter-coil-winding').isMesh);
 assert(converter.getObjectByName('spectrum-converter-coil-cap').isMesh);
 assert.equal(converter.getObjectByName('spectrum-converter-coil-visible-tail').geometry.type,'TubeGeometry');
 const linkFitting=fittings.getObjectByName('spectrum-fitted-converter-links');
 const links=linkFitting.children.filter(o=>o.name==='spectrum-converter-raised-link');
 assert.equal(links.length,2);
 const diode=fittings.getObjectByName('spectrum-d19-body');
 assert.equal(diode.rotation.z,Math.PI/2);
 const diodeFitting=fittings.getObjectByName('spectrum-fitted-d19');
 const diodeLeads=diodeFitting.children.filter(o=>o.name==='spectrum-d19-lead');
 assert.equal(diodeLeads.length,2);
 for(const [i,path] of diodeLeads.entries()){
  const points=path.geometry.parameters.path.points;
  assert(i===0?points.at(-1).x<diode.position.x:points.at(-1).x>diode.position.x);
  assert.equal(points.at(-1).y,boardTop);
  assert.equal(ray.intersectObject(path).length,0);
 }
 for(const link of links){
  const points=link.geometry.parameters.path.points;
  assert.equal(points[0].y,boardTop);
  assert.equal(points.at(-1).y,boardTop);
  assert(points[1].y>boardTop && points[2].y>boardTop);
  if(link.parent?.name==='spectrum-fitted-converter-links'){
   assert(ray.intersectObject(link).every(h=>h.object===link),'tagged link may only hit itself');
  }else{
   assert.equal(ray.intersectObject(link).length,0);
  }
 }
 ray.ray.direction.set(0,-1,0);
 assertChipIds(chips);
 const support=parent.getObjectByName('spectrum-photo-support-components');
 assert.equal(support.userData.observedBodyCount,18);
 assert.equal(new Set(spectrumObservedSupport.map(row=>row[0])).size,18);
 const assigned=[...Object.values(spectrumObservedPassives.memoryBodies).flat()
  .map(([,x,y,w,h])=>[x,y,w,h]),...spectrumObservedPassives.population
  .map(([, ,x,y,w,h])=>[x,y,w,h])];
 for(const [id,x,y,w,h] of spectrumObservedSupport){
  assert(!assigned.some(([otherX,otherY,otherW,otherH])=>
    Math.abs(x-otherX)<Math.min(w,otherW)*.5 && Math.abs(y-otherY)<Math.min(h,otherH)*.5),
    id+' is not an existing fitted passive or DRAM centre');
 }
 assert.equal(spectrumObservedSupport.find(x=>x[0]==='video-dip').at(-1),'dip18');
 for(const [,x,z] of spectrumObservedSupport){
  ray.ray.origin.set((x/960-.5)*width,1,(z/578-.5)*depth);
  assert(ray.intersectObject(plate).length,'each support body sits on the modeled board');
  assert.equal(ray.intersectObject(support,true).length,0);
 }
 let disposed=false;
 layer.material.map.addEventListener('dispose',()=>{disposed=true;});
 layer.material.dispose();
 assert(disposed);
});
