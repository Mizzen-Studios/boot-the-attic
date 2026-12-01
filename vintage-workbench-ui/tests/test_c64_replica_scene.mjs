import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import * as THREE from '../src/vendor/three.module.js';
import {buildBoardMesh} from '../src/room-board-mesh.mjs';
import {BOARD_PHOTOS} from '../src/room-board-photos.mjs';
import {buildC64ReplicaRearView} from '../src/room-c64-replica.mjs';
import {c64ReplicaPlacements} from '../src/room-c64-replica-data.mjs';

const {read}= {read:s=>readFileSync(new URL(s,import.meta.url))};
const hash=b=>createHash('sha256').update(b).digest('hex');
const report=JSON.parse(read('../docs/pcb-evidence/c64-replica-scene.json'));

test('replica copper both-layer output is digest-pinned and present',()=>{
 assert.deepEqual(report.counts,{tracks:6552,pads:1217,padDrills:1177,viaDrills:574,profileCutouts:12,bodyOpenings:1760});
 assert.equal(report.faceRasterReport.front.copperPolygons,887);
 assert.equal(report.faceRasterReport.back.copperPolygons,1029);
 for(const a of report.assets) {
  const b=read('../src/teardown-pcb/'+a.file);
  assert.equal(b.length,a.bytes);
  assert.equal(hash(b),a.sha256);
  assert.equal(b.toString('hex',0,8),'89504e470d0a1a0a');
  assert.equal(b.readUInt32BE(16),2300);
  assert.equal(b.readUInt32BE(20),1203);
  assert.equal(b[25],6,'RGBA overlay, not photograph');
 }
});

test('scene represents every named placement, preserves measured parts, and labels separate rear',()=>{
 const width=1.42,depth=.65,boardTop=.067,parent=new THREE.Group(),materials=new Set();
 const mat=(color,params={})=>{
  const m=new THREE.MeshStandardMaterial({color,...params});
  materials.add(m);return m;
 };
 const mesh=(g,m,x,y,z,a)=>{
  const o=new THREE.Mesh(g,m);o.position.set(x,y,z);a.add(o);return o;
 };
 const box=(w,h,d,x,y,z,m,a)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,a);
 const cylinder=(r,h,x,y,z,m,a)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,a);
 const reference=BOARD_PHOTOS.c64[0];
 const {plate,chips}=buildBoardMesh({key:'c64',regions:reference.regions,width,depth,boardTop,parent,mesh,box,cylinder,
  mat,materials,batch(){},floor:null});
 assert.equal(new Set(c64ReplicaPlacements.map(p=>p[0])).size,215);
 assert.equal(c64ReplicaPlacements.find(p=>p[0]==='C88')[1],'470uF/50V','retain exact WG variant');
 assert(c64ReplicaPlacements.filter(p=>p[4]==='WG-optical-XY').length===8);
 // The six pre-existing selectable parts remain, and the mounted connector panel
 // adds seven physical pieces: one bracket, two retainers and four DE9 fasteners.
 const panelParts=new Map([
  ['c64-panel-251095-01-bracket','Connector panel bracket 251095-01'],
  ['c64-panel-retainer-1','Panel retaining screw 1'],
  ['c64-panel-retainer-2','Panel retaining screw 2'],
  ['c64-DE9-upper-fastener-1','DE9 upper fastener 1'],
  ['c64-DE9-upper-fastener-2','DE9 upper fastener 2'],
  ['c64-DE9-upper-fastener-3','DE9 upper fastener 3'],
  ['c64-DE9-upper-fastener-4','DE9 upper fastener 4'],
 ]);
 const cn10Id='c64-wg-cn10';
 const replicaIds=[...chips.keys()].filter(id=>id.startsWith('c64-replica-'));
 const existingIds=[...chips.keys()].filter(id=>!id.startsWith('c64-replica-')&&!panelParts.has(id)&&id!==cn10Id);
 assert.equal(existingIds.length,6,'the original six selectable parts are all still present');
 assert(existingIds.includes('vic'));
 assert.deepEqual([...chips.keys()].filter(id=>panelParts.has(id)).sort(),[...panelParts.keys()].sort());
 assert.equal(replicaIds.length,192,'one selectable id per replica body');
 for(const [id,label] of panelParts){
  const entry=chips.get(id);
  assert(entry.body?.isObject3D,id);
  assert.equal(entry.backing.userData.teardownChip,id,id+' pick surface tag');
  assert.equal(entry.backing.raycast,THREE.Mesh.prototype.raycast,id+' has exactly one raycast surface');
  assert.equal(entry.body.userData.teardownChip,id,id+' body tag');
  assert.equal(entry.label,label);
  assert.equal(typeof entry.info,'string');
  assert(entry.info.length>0,id);
 }
 const fitted=parent.getObjectByName('c64-fitted-ic-sockets');
 assert.equal(fitted.children.length,9);
 for(const [ref,count] of [['U1',40],['U2',40],['U3',24],['U4',24],['U5',24],['U7',40],['U17',28],['U18',28],['U19',40]]){
  const part=fitted.getObjectByName('c64-socket-'+ref);
  assert.equal(part.userData.socketPins,count);
  assert(part.children.length>=4);
 }
 const vic=fitted.getObjectByName('c64-vic-ii-socketed-package');
 assert.equal(vic.userData.teardownChip,'vic');
 const leads=fitted.getObjectByName('c64-vic-ii-package-leads');
 assert(leads.isInstancedMesh);
 assert.equal(leads.count,40);
 const rows=new Map(),poseLead=new THREE.Matrix4();
 for(let i=0;i<40;i++){
  leads.getMatrixAt(i,poseLead);
  const loc=new THREE.Vector3().setFromMatrixPosition(poseLead);
  if(!rows.has(loc.z))rows.set(loc.z,new Set());
  rows.get(loc.z).add(loc.x);
 }
 assert.deepEqual([...rows.values()].map(p=>p.size),[20,20]);
 const {body:cover,setRevealed}=chips.get('vic');
 const cap=cover.parent,shield=cap.parent;
 assert.equal(cap.name,'c64-vic-cap-251024-01');
 assert(cap.getObjectByName('c64-vic-cap-thermal-contact'));
 assert.equal(cap.children.filter(p=>p.name==='c64-vic-cap-retainer').length,4);
 const closed=cap.position.clone();
 const vicSeat=vic.getWorldPosition(new THREE.Vector3());
 setRevealed(true);
 assert(cap.position.y>.11&&cap.position.z>.12);
 assert(cover.userData.detached);
 assert.equal(shield.position.y,0,'shield frame stays seated');
 assert(vicSeat.equals(vic.getWorldPosition(new THREE.Vector3())));
 setRevealed(false);
 assert(closed.equals(cap.position));
 assert(!cover.userData.detached);
 assert.equal(cover.name,'teardown-chip-vic','VIC roof remains selectable');
 assert.equal(cover.geometry.parameters.shapes.holes.length,147);
 assert(cover.parent.children.length>=5,'perforated roof and folded walls');
 const rf=parent.getObjectByName('c64-rf-can-cover');
 assert.equal(rf.geometry.parameters.shapes.holes.length,6,'lid keeps its six real apertures');
 const rfDetails=rf.parent.getObjectByName('c64-rf-visible-fittings');
 const namesRF=['c64-rf-recessed-head-0','c64-rf-recessed-head-1','c64-rf-recessed-head-2','c64-rf-violet-body',
  'c64-rf-blue-link','c64-rf-red-body','c64-rf-insulating-collar','c64-rf-raised-tongue','c64-rf-rear-outlet'];
 assert(namesRF.every(n=>rfDetails.getObjectByName(n)?.isMesh));
 for(const name of namesRF.slice(0,7))assert.ok(rfDetails.getObjectByName(name).position.y<rf.position.y);
 assert.equal(rfDetails.getObjectByName('c64-rf-rear-outlet').geometry.parameters.shapes.holes.length,1);
 rf.geometry.computeBoundingBox();
 assert(rfDetails.getObjectByName('c64-rf-rear-outlet').position.z<-rf.geometry.boundingBox.max.y);
 assert(rfDetails.children.every(o=>o.raycast()===undefined&&o.material.map===null));
 const cn6=parent.getObjectByName('c64-expansion-can');
 assert.equal(cn6.children.filter(n=>n.name.endsWith('-rib')).length,2);
 assert.equal(cn6.children.filter(n=>n.name==='c64-cartridge-guide-326116-01-foot').length,4);
 const socket=cn6.getObjectByName('c64-CN6-socket');
 const contacts=socket.getObjectByName('c64-CN6-spring-contacts');
 assert(contacts.isInstancedMesh);
 assert.equal(contacts.count,44);
 const matrix=new THREE.Matrix4(),locations=[];
 for(let i=0;i<44;i++){
  contacts.getMatrixAt(i,matrix);
  locations.push(new THREE.Vector3().setFromMatrixPosition(matrix));
 }
 assert.equal(new Set(locations.map(v=>v.x)).size,22);
 assert.equal(new Set(locations.map(v=>v.y)).size,2);
 assert(locations.every(v=>[v.x,v.y,v.z].every(Number.isFinite)));
 parent.updateMatrixWorld(true);
 const mouthRay=new THREE.Raycaster(new THREE.Vector3(.42,boardTop+.044*.48,-1),new THREE.Vector3(0,0,1));
 assert.deepEqual(mouthRay.intersectObject(cn6,true),[],'expansion fitting is non-interactive');
 const main=parent.getObjectByName('teardown-c64-replica-study');
 assert.equal(main.userData.replicaPlacements,215);
 const names=new Set();
 let drawCalls=0;
 for(const child of main.children.filter(o=>o.isInstancedMesh&&o.name!=='teardown-c64-replica-hit-proxy')){
  drawCalls++;
  assert(child.count===child.userData.refs.length);
  for(const ref of child.userData.refs)names.add(ref);
  const transform=new THREE.Matrix4();
  for(let i=0;i<child.count;i++){
   child.getMatrixAt(i,transform);
   assert(transform.elements.every(Number.isFinite));
   assert(transform.elements[13]>=boardTop);
  }
 }
 assert(drawCalls<=16, `Too many replica draws: ${drawCalls}`);
 assert.deepEqual([...names].sort(),c64ReplicaPlacements.filter(x=>!x.at(-1)&&x[1]!=='NC'&&!['C203','CN10'].includes(x[0])).map(x=>x[0]).sort());
 assert.equal(names.size,192);
 assert(!names.has('C204'),'original donor leaves NC position unpopulated');
 assert(!names.has('C203'),'empty C203 land has no replica body');
 assert(!chips.has('c64-replica-c203')&&!chips.has('c64-replica-c204'),'C203 and C204 have no hitbox');
 assert(!chips.has('c64-wg-c203'),'C203 land has no hitbox');
 assert.equal(replicaIds.length,names.size,'replica ids match replica bodies');
 assert.equal(chips.size,206,'six original, seven panel, one donor-only CN10 and 192 replica selectable IDs');
 const cn10=chips.get(cn10Id);
 assert(cn10,'CN10 is selectable as the donor-only Power light connector');
 assert.equal(cn10.label,'CN10 (Power light connector)');
 assert.equal(cn10.replica,false);
 const firstSentence=cn10.info.split(/(?<=\.)\s/)[0];
 assert(firstSentence.length<=105,firstSentence);
 assert.match(firstSentence,/\bpower light\b/i,'CN10 first sentence names the power light');
 assert.match(firstSentence,/\bmotherboard\b/i,'CN10 first sentence names the motherboard');
 const hitProxy=main.getObjectByName('teardown-c64-replica-hit-proxy');
 assert.equal(hitProxy.userData.teardownChipByInstance[cn10.bodyInstance],cn10Id);
 assert.equal(hitProxy.userData.teardownChipByInstance.filter(id=>id===cn10Id).length,1);
 const cn10Body=main.getObjectByName('c64-wg-original-fittings').getObjectByName('c64-wg-cn10-body')
  .getWorldPosition(new THREE.Vector3());
 const cn10Ray=new THREE.Raycaster(cn10Body.clone().setY(boardTop+.2),new THREE.Vector3(0,-1,0));
 assert(cn10Ray.intersectObject(hitProxy,false).some(h=>h.instanceId===cn10.bodyInstance),'CN10 is pickable through the batched proxy');
 assert.equal(cn10.backing.visible,false);
 const instances=(kind,ref)=>main.getObjectByName('teardown-c64-placement-'+kind)
  .userData.refs.filter(name=>name===ref).length;
 assert.equal(instances('block:pin','CN1'),19);
 const pins=main.getObjectByName('teardown-c64-placement-block:pin');
 const pose=new THREE.Matrix4();
 const pinZ=pins.userData.refs.flatMap((ref,i)=>{
  if(ref!=='CN1')return [];
  pins.getMatrixAt(i,pose);return [pose.elements[14]];
 }).sort((a,b)=>a-b);
 const pitch=pinZ[1]-pinZ[0];
 for(let i=1;i<pinZ.length-1;i++)assert.ok(Math.abs(pinZ[i]-pinZ[i-1]-pitch)<1e-7);
 assert.ok(Math.abs(pinZ.at(-1)-pinZ.at(-2)-2*pitch)<1e-7,'the key is second from the front pin-1 end');
 const wg=main.getObjectByName('c64-wg-original-fittings');
 assert.equal(wg.children.filter(o=>o.name==='c64-wg-c203-unpopulated-land').length,2);
 assert.equal(wg.children.filter(o=>o.name==='c64-wg-cn10-contact').length,3);
 assert.equal(wg.getObjectByName('c64-wg-visible-u2-wire').geometry.type,'TubeGeometry');
 assert(wg.children.every(o=>o.raycast()===undefined&&o.material.map===null));
 assert.notEqual(wg.getObjectByName('c64-wg-cn10-body').material.color.getHexString(),'232a2b');
 for(const ref of ['CN8','CN9'])assert.equal(instances('facing:pin',ref),9);
 for(const ref of ['CN4','CN5','CN7']){
  assert.equal(instances('facing:silver',ref),1);
  assert.equal(instances('facing:socket',ref),1);
 }
 assert.equal(instances('horizontal:silver','F1'),2);
 assert.equal(instances('block:dark','SW1'),2);
 assert.equal(instances('block:silver','VR2'),3,'folded heat sink');
 assert.equal(instances('block:pin','VR2'),1,'regulator mounting fastener');
 const front=parent.getObjectByName('teardown-c64-replica-front-copper');
 assert(front.material.map.name.endsWith('-front.png'));
 assert.equal(front.userData.teardownChip,undefined,'copper traces are not clickable');
 assert(parent.getObjectByName('teardown-c64-observed-top-cn2'));
 assert(parent.getObjectByName('teardown-c64-observed-top-cn3'));
 assert(parent.getObjectByName('teardown-c64-observed-cassette-tails'));
 const rearGroup=new THREE.Group();
 const rear=buildC64ReplicaRearView({sourceView:{photo:reference,width,depth,surface:plate},
  parent:rearGroup,materials,mesh,floor:-.04});
 assert(rear&&rear.plate!==plate);
 assert.equal(rearGroup.scale.x,-1);
 assert(rearGroup.getObjectByName('teardown-c64-replica-back-copper').material.map.name.endsWith('-back.png'));
 const rearView=BOARD_PHOTOS.c64.find(view=>view.key==='c64-replica-solder');
 assert.equal(rearView.title,'Replica underside');
 assert.match(rearView.note,/not original/);
});

test('machine board-picker IDs are unique, including the C64 replica underside',()=>{
 for(const [machine,photos] of Object.entries(BOARD_PHOTOS)){
  assert.equal(new Set(photos.map(photo=>photo.key)).size,photos.length,machine);
 }
 assert.equal(BOARD_PHOTOS.c64.filter(photo=>photo.key==='c64-replica-solder').length,1);
});

// Builds only the board chip map, using the same inputs as the scene test above.
function buildReplicaChips(){
 const width=1.42,depth=.65,boardTop=.067,parent=new THREE.Group(),materials=new Set();
 const mat=(color,params={})=>{
  const m=new THREE.MeshStandardMaterial({color,...params});
  materials.add(m);return m;
 };
 const mesh=(g,m,x,y,z,a)=>{
  const o=new THREE.Mesh(g,m);o.position.set(x,y,z);a.add(o);return o;
 };
 const box=(w,h,d,x,y,z,m,a)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,a);
 const cylinder=(r,h,x,y,z,m,a)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,a);
 const reference=BOARD_PHOTOS.c64[0];
 const {chips}=buildBoardMesh({key:'c64',regions:reference.regions,width,depth,boardTop,parent,mesh,box,cylinder,
  mat,materials,batch(){},floor:null});
 return chips;
}

test('every replica pick first sentence names its part and fits 105 characters',()=>{
 const chips=buildReplicaChips();
 const replicaIds=[...chips.keys()].filter(id=>id.startsWith('c64-replica-'));
 assert.equal(replicaIds.length,192);
 for(const id of replicaIds){
  const entry=chips.get(id);
  const ref=entry.label.replace(/ \(replica\)$/,'');
  const sentence=entry.info.split(/(?<=\.)\s/)[0];
  assert.ok(sentence.length<=105,`${id} first sentence is ${sentence.length} characters: ${sentence}`);
  const refPattern=ref.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  assert.match(sentence,new RegExp(`^${refPattern} is (?:a|an|the) [A-Za-z0-9].*\\.$`),id);
  assert.match(sentence,/ (?:that|for|when) [a-z]/,`${id} first sentence must say what the part does`);
  assert.doesNotMatch(sentence,/undefined|null|NaN|\[object/,id);
 }
});

test('C36, L4 and Q3 are classified by electrical function, not visual shape',()=>{
 const chips=buildReplicaChips();
 const expectations=[
  ['C36',/^C36 is a capacitor that /,/crystal|resistor|diode|transistor|inductor|regulator/],
  ['L4',/^L4 is an inductor that /,/capacitor|crystal|resistor|diode|transistor|regulator/],
  ['Q3',/^Q3 is a transistor that /,/capacitor|crystal|resistor|diode|inductor|regulator/],
 ];
 for(const [ref,functional,misleading] of expectations){
  const entry=chips.get('c64-replica-'+ref.toLowerCase());
  assert(entry,`${ref} is a replica pick`);
  const sentence=entry.info.split(/(?<=\.)\s/)[0];
  assert.match(sentence,functional,ref);
  assert.doesNotMatch(sentence,misleading,ref);
 }
});
