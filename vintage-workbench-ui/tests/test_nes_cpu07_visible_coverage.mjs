import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { BOARD_PHOTOS } from '../src/room-board-photos.mjs';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';
import { buildNesCpu07RearView } from '../src/room-nes-cpu07-rear.mjs';
import { decodeNesCpu07OpticalSurface } from '../src/room-nes-cpu07-optical-surface.mjs';
import { nesCpu07Components,nesCpu07Crop,nesCpu07Donor } from '../src/nes-cpu07-component-data.mjs';

const width=.64,depth=width/(960/700),boardTop=.065,floor=0;
const mesh=(g,m,x,y,z,p)=>{
 const obj=new THREE.Mesh(g,m);obj.position.set(x,y,z);p.add(obj);return obj;
};
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
const mat=(color,p)=>new THREE.MeshStandardMaterial({color,...p});
const make=()=>{
 const parent=new THREE.Group();
 const {plate,chips}=buildBoardMesh({key:'nes',width,depth,boardTop,regions:BOARD_PHOTOS.nes.find(p=>p.key==='nes').regions,
  parent,mesh,box,cylinder,mat,materials:new Set(),batch(){},floor});
 return {parent,plate,chips};
};

test('renders the photographed donor’s 89 inventoried main-board bodies without duplicate proxy parts',()=>{
 const {parent,chips}=make();
 const assembly=parent.getObjectByName('nes-cpu07-fitted-components'),id=new Set();
 const [cw,ch,vw,vh]=nesCpu07Crop,[iw,ih,sha]=nesCpu07Donor;
 assert.equal(assembly.userData.donorSha256,sha);
 assert.equal(assembly.userData.inventoryCount,89);
 assert.equal(nesCpu07Components.length,89);
 const opticalBodies=new Map();
 assembly.traverse(o=>{
  const tag=o.userData.nesCpu07;if(!tag)return;
  assert.ok(o.isMesh&&o.material.map===null);
  assert.ok(!id.has(tag.ref));id.add(tag.ref);opticalBodies.set(tag.ref,o);
  const bb=new THREE.Box3().setFromObject(o);
  assert.ok(bb.max.y>bb.min.y&&bb.max.y>boardTop);
 });
 for(const [ref,,x,y] of nesCpu07Components){
  const o=opticalBodies.get(ref);
  const centre=o?.getWorldPosition(new THREE.Vector3());
  assert.ok(centre&&Math.abs(centre.x-(x*cw/(vw*iw)-.5)*width)<1e-12
              &&Math.abs(centre.z-(y*ch/(vh*ih)-.5)*depth)<1e-12,ref+' uses the donor XY');
 }
 assert.equal(id.size,89);
 // The six original named chips keep their exact ids, names and pick regions.
 const originalIds=['cart','cpu','expansion','ppu','ram','vram'];
 const originalRefs=new Set(['U1','U4','U5','U6','P1','P2']);
 for(const name of originalIds){
  const entry=chips.get(name);
  assert.ok(entry,name+' remains registered');
  const {body,backing}=entry;
  assert.equal(body.name,'teardown-chip-'+name);
  assert.equal(body.userData.teardownChip,name);
  assert.equal(backing.visible,false);
  assert.ok(parent.getObjectByName('teardown-region-'+name));
 }
 // Every other rendered inventory body registers exactly once from the same inventory.
 const extraIds=[...chips.keys()].filter(k=>!originalIds.includes(k));
 assert.equal(chips.size,89);
 assert.equal(extraIds.length,83);
 assert.equal(new Set(extraIds).size,83);
 const expectedExtra=new Map(nesCpu07Components.filter(([ref])=>!originalRefs.has(ref)).map(c=>[c[0],c]));
 assert.equal(expectedExtra.size,83);
 const seenRefs=new Set();
 for(const partId of extraIds){
  const {body,backing,label,info,ref,type}=chips.get(partId);
  assert.ok(expectedExtra.has(ref),partId+' maps to an inventoried, non-original ref');
  assert.ok(!seenRefs.has(ref),ref+' registers once');seenRefs.add(ref);
  const [,invType,x,y]=expectedExtra.get(ref);
  assert.equal(type,invType,ref+' keeps its inventory type');
  assert.ok(typeof label==='string'&&label.startsWith(ref+' ')&&label.length>ref.length+1,ref+' has a meaningful label');
  assert.ok(typeof info==='string'&&info.length>label.length,ref+' has descriptive info');
  // The info text opens with what the part does. It must not repeat the title.
  const firstSentence=info.split('. ')[0];
  assert.ok(!info.startsWith(label)&&!firstSentence.includes(label),ref+' first sentence does not repeat the title');
  assert.ok(firstSentence.length>label.length,ref+' first sentence says what the part does');
  // Geometry and uncertainty wording stay in every description.
  assert.ok(info.includes('the envelope is approximate'),ref+' says the envelope is approximate');
  assert.ok(/not (identified|confirmed|traced|verified)/.test(info),ref+' says what is not confirmed');
  // Canonical rendered body, with the donor tag, exists for this ref.
  const rendered=opticalBodies.get(ref);
  assert.ok(rendered&&rendered.userData.nesCpu07.ref===ref&&rendered.userData.nesCpu07.type===invType);
  // Active proxy geometry: named, tagged, hidden material, on the donor XY above the board.
  assert.ok(body.isMesh&&body.material.visible===false);
  assert.equal(body.name,'teardown-region-'+partId);
  assert.equal(body.userData.teardownChip,partId);
  assert.equal(parent.getObjectByName('teardown-region-'+partId),body);
  assert.ok(backing&&backing.visible===false);
  body.updateWorldMatrix(true,false);
  const bb=new THREE.Box3().setFromObject(body),centre=bb.getCenter(new THREE.Vector3());
  assert.ok(bb.max.x>bb.min.x&&bb.max.z>bb.min.z&&bb.max.y>bb.min.y&&bb.max.y>boardTop,ref+' proxy has volume above the board');
  assert.ok(Math.abs(centre.x-(x*cw/(vw*iw)-.5)*width)<1e-9
         &&Math.abs(centre.z-(y*ch/(vh*ih)-.5)*depth)<1e-9,ref+' proxy is centred on the donor XY');
 }
 assert.deepEqual([...seenRefs].sort(),[...expectedExtra.keys()].sort());
 // U2 (latch) and U3 (decoder) have separate roles in the source guide.
 const byRef=new Map(extraIds.map(partId=>[chips.get(partId).ref,chips.get(partId)]));
 const latch=byRef.get('U2'),decoder=byRef.get('U3');
 assert.ok(latch&&decoder,'U2 and U3 are registered');
 assert.ok(latch.label.startsWith('U2 74LS373 octal transparent latch'),'U2 keeps its title');
 assert.ok(decoder.label.startsWith('U3 74LS139 dual 2-to-4 decoder'),'U3 keeps its title');
 assert.ok(latch.info.startsWith('Stores eight bits at once:'),'U2 opens with its latch role');
 assert.ok(/latches/.test(latch.info)&&!/decod|select/i.test(latch.info),'U2 describes a latch, not a decoder');
 assert.ok(decoder.info.startsWith('Turns a two-bit input code into one active-low output'),'U3 opens with its decode role');
 assert.ok(/select/.test(decoder.info)&&!/latch|stores/i.test(decoder.info),'U3 describes a decoder, not a latch');
});

test('donor optical masks are static, supported by the proxy holes and separated from the 15 checked spans',()=>{
 const {parent,plate}=make();
 const front=parent.getObjectByName('nes-cpu07-approx-optical-front');
 const show=new THREE.Group();
 const view=buildNesCpu07RearView({sourceView:{photo:BOARD_PHOTOS.nes.find(p=>p.key==='nes'),surface:plate,width,depth},
  parent:show,mesh,mat,floor});
 assert.ok(view);
 const back=show.getObjectByName('nes-cpu07-approx-optical-rear');
 const verified=show.getObjectByName('nes-cpu07-observed-rear-copper');
 assert.equal(verified.material.map,null);
 assert.equal(verified.geometry.userData.observedCopperSpans.length,15);
 assert.ok(verified.position.y < back.position.y,'checked lines sit above the rough rear visual layer');
 for(const [face,expectedCount,frontSide,layer] of [
  ['front',128530,THREE.FrontSide,front],['rear',261731,THREE.BackSide,back]]){
  assert.equal(layer.material.side,frontSide);
  assert.ok(layer.material.map.isDataTexture&&layer.material.alphaTest>0);
  assert.equal(layer.userData.teardownChip,undefined);
  const {attributes}=layer.geometry;
  assert.equal(layer.geometry.parameters.shapes,plate.geometry.parameters.shapes);
  assert.ok(plate.geometry.parameters.shapes.holes.length>0);
  for(let i=0;i<attributes.position.count;i++){
   assert.ok(Math.abs(attributes.uv.getX(i)-(attributes.position.getX(i)/width+.5))<1e-6);
   assert.ok(Math.abs(attributes.uv.getY(i)-(.5-attributes.position.getY(i)/depth))<1e-6);
  }
  const image=layer.material.map.image,{data}=decodeNesCpu07OpticalSurface(face);
  assert.equal(data.length,image.width*image.height*4);
  let drawn=0;
  for(let i=3;i<data.length;i+=4){
   assert.ok(data[i]===0||data[i]===255,'map consists only of optical on-off bits, not photographs');
   if(data[i])drawn++;
  }
  assert.equal(drawn,expectedCount);
  assert.equal(new THREE.Raycaster().intersectObject(layer).length,0);
  let disposed=false;
  layer.material.map.addEventListener('dispose',()=>{disposed=true;});
  layer.material.dispose();
  assert.ok(disposed,'dynamic optical texture is reclaimed with its material');
 }
});

test('photographed axial and oscillator fittings meet donor pads and do not create picks',()=>{
 const {parent}=make();
 const fittings=parent.getObjectByName('nes-cpu07-photo-registered-passive-fittings');
 const [cw,ch,vw,vh]=nesCpu07Crop,[iw,ih]=nesCpu07Donor;
 const sx=width*cw/(vw*iw),sz=depth*ch/(vh*ih);
 assert.equal(fittings.children.length,19);
 const padAt=([x,y])=>new THREE.Vector3(x*sx-width/2,boardTop+.00055,y*sz-depth/2);
 const terminals={
  R13:[[165,205],[165,298]],R12:[[194,205],[193,297]],R11:[[314,253],[314,343]],
  R10:[[344,253],[344,341]],R9:[[525,443],[620,443]],R7:[[525,468],[620,468]],
  R8:[[525,493],[622,493]],C2:[[1161,807],[1166,891]],X1:[[526,191],[526,237]],
 };
 for(const [ref,pads] of Object.entries(terminals)){
  const body=parent.getObjectByName('nes-cpu07-fitted-'+ref);
  const hull=new THREE.Box3().setFromObject(body);
  for(const [i,pad] of pads.entries()){
   const part=fittings.getObjectByName('nes-cpu07-'+ref+'-terminal-'+i);
   const path=part.geometry.parameters.path;
   assert.ok(path.getPoint(0).distanceTo(padAt(pad))<=.000051,ref+' anchored at photographed pad');
   const end=path.getPoint(1);
   assert.ok(hull.clone().expandByScalar(.001).containsPoint(end),ref+' lead enters its modeled body');
   if(ref==='X1')assert.ok(end.x<body.position.x,'both leads reach the same end');
  }
 }
 const x1=parent.getObjectByName('nes-cpu07-fitted-X1');
 const strap=fittings.getObjectByName('nes-cpu07-X1-strap-0').geometry.parameters.path;
 assert.ok(strap.getPoint(0).distanceTo(padAt([624,150]))<1e-9);
 assert.ok(strap.getPoint(1).distanceTo(padAt([620,270]))<1e-9);
 assert.ok(strap.getPoint(.5).y>new THREE.Box3().setFromObject(x1).max.y,'strap passes above sleeve');
 for(const n of fittings.children){
  assert.equal(n.userData.teardownChip,undefined);
  assert.equal(new THREE.Raycaster().intersectObject(n).length,0);
 }
});
