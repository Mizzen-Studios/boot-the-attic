import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {buildBoardMesh} from '../src/room-board-mesh.mjs';
import {addDmgCpu04Population} from '../src/room-dmg-cpu04-population.mjs';
import {BOARD_PHOTOS} from '../src/room-board-photos.mjs';
import {BOARD_DISCRETE_PARTS} from '../src/room-board-metadata.mjs';

const mesh=(g,m,x,y,z,p)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o};
const mat=(color,opts)=>new THREE.MeshStandardMaterial({color,...opts});
const box=(w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder=(r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);

test('installed CPU-04 carries 34 unique solid photographed bodies and passive front route art',()=>{
 const parent=new THREE.Group(),boardTop=.07,width=.44,depth=.73;
 // The photographed route art is cut from the board outline; four holes stand in for the board cut-outs.
 const shape=new THREE.Shape();
 shape.moveTo(-width/2,-depth/2);shape.lineTo(width/2,-depth/2);shape.lineTo(width/2,depth/2);shape.lineTo(-width/2,depth/2);shape.closePath();
 for(const [cx,cy] of [[-.15,-.2],[.15,-.2],[-.15,.2],[.15,.2]]){
  const hole=new THREE.Path();
  hole.moveTo(cx-.02,cy-.02);hole.lineTo(cx+.02,cy-.02);hole.lineTo(cx+.02,cy+.02);hole.lineTo(cx-.02,cy+.02);hole.closePath();
  shape.holes.push(hole);
 }
 const chips=addDmgCpu04Population({shape,width,depth,boardTop,parent,box,mesh,mat,batch(){}});
 assert.ok(chips instanceof Map);
 const study=parent.getObjectByName('dmg-cpu04-source-registered-population');
 assert.equal(chips.group,study);
 const parts=study.children.filter(part=>part.name.startsWith('dmg-cpu04-fitted-'));
 assert.equal(parts.length,34);
 assert.equal(new Set(parts.map(x=>x.name)).size,34);
 for(const part of parts){
  assert.ok(part.isMesh);
  assert.ok(part.geometry.parameters.height>0);
  assert.ok(Math.abs(part.position.y-part.geometry.parameters.height/2-boardTop)<1e-10);
  assert.ok(part.userData.photoBodyCentre.every(Number.isFinite));
 }
 // Every body is a selectable teardown entry keyed by its canonical chip id.
 assert.equal(chips.size,34);
 assert.equal(new Set(parts.map(x=>x.userData.teardownChip)).size,34);
 for(const part of parts){
  const id='dmg-cpu04-fitted-'+part.name.slice('dmg-cpu04-fitted-'.length).toLowerCase();
  assert.equal(part.userData.teardownChip,id);
  const entry=chips.get(id);
  assert.ok(entry,'entry for '+id);
  assert.equal(entry.body,part);
  assert.equal(entry.backing,null);
  for(const key of ['label','info'])assert.ok(typeof entry[key]==='string'&&entry[key].length>0,id+' '+key);
 }
 assert.deepEqual([...chips.keys()].sort(),parts.map(x=>x.userData.teardownChip).sort());
 const lands=study.getObjectByName('dmg-cpu04-front-observed-lands');
 assert.equal(lands.children.length,12);
 assert.equal(lands.children.filter(o=>o.geometry.type==='SphereGeometry').length,12);
 const landHits=[];lands.traverse(o=>{if(o.isMesh)o.raycast(new THREE.Raycaster(),landHits);});
 assert.deepEqual(landHits,[]);
 for(const land of lands.children)assert.ok(land.userData.photoCentre.every(Number.isFinite));
 const art=study.getObjectByName('dmg-cpu04-visible-optical-routes');
 assert.equal(art.geometry.parameters.shapes.holes.length,4);
 assert.equal(art.castShadow,false);
 const hits=[];art.raycast(new THREE.Raycaster(),hits);assert.deepEqual(hits,[]);
});

const firstSentence=text=>text.match(/^.+?[.!?](?=\s|$)/)[0];
const populationChips=()=>{
 const width=.44,depth=.73,shape=new THREE.Shape();
 shape.moveTo(-width/2,-depth/2);shape.lineTo(width/2,-depth/2);shape.lineTo(width/2,depth/2);shape.lineTo(-width/2,depth/2);shape.closePath();
 return addDmgCpu04Population({shape,width,depth,boardTop:.07,parent:new THREE.Group(),box,mesh,mat,batch(){}});
};
// A rendered shape is never an identity: no title or tooltip sentence may say "black package body", "disc-style", "axial body" and so on.
const shapeAsIdentity=/\b(?:black (?:package|rectangular|body)|package body|rectangular|disc-style|can-style|axial body|cylind(?:er|rical)|leads drawn)\b/i;

test('CPU-04 labels teach what each part does, with the DA216 link-port protection lesson, not its rendered shape',()=>{
 const chips=populationChips();
 assert.equal(chips.size,34);
 // IDs stay stable.
 for(const id of ['da1','da2','da3','da4','r1','r4','c21','ceramic-near-da1','right-axial'])assert.ok(chips.has('dmg-cpu04-fitted-'+id),id);
 for(const [id,{label,info}] of chips){
  assert.ok(!shapeAsIdentity.test(label),id+' title is a shape: '+label);
  assert.ok(!shapeAsIdentity.test(firstSentence(info)),id+' first sentence is a shape: '+firstSentence(info));
  assert.ok(!/Black package body|Black rectangular|Disc-style|Can-style|Axial body|no leads drawn/i.test(label+' '+info),id);
 }
 // The four dark bodies are DA216 protection arrays at the Game Link port, not the DAN215 joypad arrays.
 for(const n of [1,2,3,4]){
  const {label,info}=chips.get('dmg-cpu04-fitted-da'+n);
  assert.equal(label,'DA'+n+' · DA216 protection array');
  assert.match(firstSentence(info),/^Limits voltage spikes from the Game Link cable before they reach the processor\.$/);
  assert.match(info,/four DA216 arrays/);
  assert.match(info,/not the DAN215 joypad arrays on the LCD assembly/);
  assert.match(info,/CPU-06 pin mappings are not copied/);
  assert.doesNotMatch(label+info,/DAN215 protection|Black/);
 }
 const arrayIds=[...chips].filter(([,e])=>/DA216/.test(e.label)).map(([id])=>id);
 assert.deepEqual(arrayIds,['da1','da2','da3','da4'].map(n=>'dmg-cpu04-fitted-'+n));
 // Series resistors R1-R3: role corroborated on CPU-06, but its 220 ohm value is not transferred to CPU-04.
 for(const n of [1,2,3]){
  const {label,info}=chips.get('dmg-cpu04-fitted-r'+n);
  assert.equal(label,'R'+n+' · Link-port series resistor');
  assert.match(firstSentence(info),/series.*Game Link signal.*limit transient current.*tame/);
  assert.match(info,/DMG-CPU-06 uses 220 ohms.*CPU-04 value was not read and is not assumed/);
 }
 // R4's photo location is not corroborated as a link-port net, so it is a likely resistor with only its general job.
 const r4=chips.get('dmg-cpu04-fitted-r4');
 assert.equal(r4.label,'Likely resistor, upper middle');
 assert.equal(firstSentence(r4.info),'Resistors like this limit current or set a voltage level; the exact job of this one hasn’t been verified.');
 assert.doesNotMatch(r4.label+' '+r4.info,/DA216|Game Link|series resistor|220 ohm/i);
 const c21=chips.get('dmg-cpu04-fitted-c21');
 assert.equal(c21.label,'C21 · Crystal load capacitor');
 assert.match(firstSentence(c21.info),/^Loads the 4\.194304 MHz crystal/);
 assert.match(c21.info,/27 pF.*marking was not read/);
 // Everything else names a likely family and a general use, and says its role is unverified in the first sentence.
 for(const [id,{label,info}] of chips){
  if(/DA216|series resistor|load capacitor/.test(label))continue;
  assert.match(label,/^Likely (?:ceramic capacitor|electrolytic capacitor|resistor|diode)\b/,id);
  assert.match(firstSentence(info),/hasn’t been verified/,id);
  assert.doesNotMatch(label+info,/\b\d+(?:\.\d+)?\s?(?:pF|nF|uF|µF|ohms?|kΩ|V)\b/,id+' states a value it has not read');
 }
 assert.match(firstSentence(chips.get('dmg-cpu04-fitted-ceramic-near-da1').info),/^Small capacitors like this shunt fast electrical noise;/);
});

test('shared Game Boy extras are identified by what they do, with unverified roles marked',()=>{
 const byId=Object.fromEntries(Object.values(BOARD_DISCRETE_PARTS).flat().map(p=>[p.id,p]));
 const gb=BOARD_DISCRETE_PARTS.gameboy,lcd=BOARD_DISCRETE_PARTS['gameboy-lcd'];
 for(const part of [...gb,...lcd]){
  assert.ok(!shapeAsIdentity.test(part.label),part.id+' title is a shape: '+part.label);
  assert.ok(!shapeAsIdentity.test(firstSentence(part.info)),part.id+' first sentence is a shape');
 }
 assert.match(byId['gameboy-slot-0'].label,/^Game cartridge connector \(P1\)$/);
 assert.match(firstSentence(byId['gameboy-slot-0'].info),/address, data, control and power.*cartridge/);
 assert.match(byId['gameboy-slot-0'].info,/32 pins.*simplified/);
 assert.equal(byId['gameboy-knob-0'].label,'Volume control');
 assert.match(firstSentence(byId['gameboy-knob-0'].info),/how loud/);
 assert.match(byId['gameboy-crystal-0'].label,/4\.194304 MHz/);
 // Parts without a verified role say so in the first sentence or title and name a general use.
 for(const id of ['gameboy-jack-0','gameboy-jack-1','gameboy-switch-0','gameboy-cap-0','gameboy-spring-0','gameboy-plug-0','gameboy-cap-1',
   'gameboy-lcd-plug-0','gameboy-lcd-knob-0','gameboy-lcd-cap-0']){
  assert.match(byId[id].info,/has not been verified/,id);
 }
 // The LCD assembly reuses CPU-board designators for other parts, so none are carried over.
 for(const part of lcd)assert.doesNotMatch(part.label+part.info,/\b(?:DA\d+|DAN215|P1|R\d|C\d+)\b/,part.id);
});

test('CPU-04 battery contacts are separate stamped assemblies reaching from the board edge into the bay',()=>{
 const parent=new THREE.Group(),boardTop=-.037;
 buildBoardMesh({key:'gameboy',parent,width:.44,depth:.73,mat,mesh,box,cylinder,
  boardTop,batch(){},regions:BOARD_PHOTOS.gameboy[0].regions,materials:new Set()});
 const group=parent.getObjectByName('dmg-cpu04-battery-assembly');
 const spring=group.getObjectByName('dmg-cpu04-battery-negative-spring');
 const tongue=group.getObjectByName('dmg-cpu04-battery-positive-tongue');
 assert.equal(group.children.filter(o=>o.name==='dmg-cpu04-battery-strap').length,6);
 assert.equal(group.children.filter(o=>o.name.startsWith('dmg-cpu04-battery-base-')).length,2);
 assert.equal(spring.geometry.type,'TubeGeometry');
 spring.geometry.computeBoundingBox();
 assert.ok(spring.geometry.boundingBox.max.x<0&&tongue.position.x>0);
 assert.ok(spring.geometry.boundingBox.max.z>tongue.position.z+.03);
 assert.ok(group.children.every(o=>!o.userData.teardownChip&&o.raycast()===undefined));
});
