import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../src/vendor/three.module.js';
import { ATARI2600_POPULATION, ATARI2600_POPULATION_SOURCE, ATARI2600_VISIBLE_COPPER } from '../src/room-atari2600-population-data.mjs';
import { addAtari2600Population } from '../src/room-atari2600-population.mjs';
import { buildBoardMesh } from '../src/room-board-mesh.mjs';
import { BOARD_PHOTOS } from '../src/room-board-photos.mjs';

const mat = (color,options={})=>new THREE.MeshStandardMaterial({color,...options});
const mesh = (geometry,material,x,y,z,parent)=>{
  const item=new THREE.Mesh(geometry,material);
  parent.add(item); item.position.set(x,y,z); return item;
};
const box = (w,h,d,x,y,z,m,p)=>mesh(new THREE.BoxGeometry(w,h,d),m,x,y,z,p);
const cylinder = (r,h,x,y,z,m,p)=>mesh(new THREE.CylinderGeometry(r,r,h,12),m,x,y,z,p);
const width=.77,depth=width/BOARD_PHOTOS.atari2600[0].aspect,boardTop=.054;
const base={width,depth,boardTop,box,cylinder,mat,batch:()=>{}};

test('all 102 fitted package families build non-textured, noninteractive geometry',()=>{
 const parent=new THREE.Group();
 const fitted=addAtari2600Population({...base,parent});
 const refs=new Set(), ray=new THREE.Raycaster(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-1,0));
 const [pw,ph]=ATARI2600_POPULATION_SOURCE.documentedPhotoPlane;
 assert.equal(ATARI2600_POPULATION.length,102);
 assert.equal(fitted.children.length,102);
 for (const [ref,family,x,y,w,d] of ATARI2600_POPULATION){
  assert.ok(!refs.has(ref));
  refs.add(ref);
  assert.ok(x>48&&x<1208&&y>63&&y<685&&w>0&&d>0,ref);
  const node=fitted.getObjectByName('atari2600-rev16-fitted-'+ref);
  assert.ok(node?.isGroup,ref);
  assert.equal(node.userData.photoPlacement.kind,family);
  assert.equal(node.position.y,boardTop);
  assert.ok(Math.abs(node.position.x-(x/pw-.5)*width)<1e-10);
  assert.ok(Math.abs(node.position.z-(y/ph-.5)*depth)<1e-10);
  assert.ok(node.children.length>0);
  for(const mesh of node.children){
   assert.equal(mesh.material.map,null);
   assert.ok(mesh.geometry.attributes.position.count>0);
   assert.equal(ray.intersectObject(mesh).length,0);
  }
 }
 for(const ref of ATARI2600_POPULATION_SOURCE.preservedNamedPartRefs)assert.ok(!refs.has(ref));
 assert.equal(fitted.getObjectByName('atari2600-rev16-fitted-C226').userData.photoPlacement.kind,'cap-axial');
});

test('mainboard keeps the existing named parts, prior copper and mounted underside',()=>{
 const parent=new THREE.Group();
 const {chips}=buildBoardMesh({...base,key:'atari2600',parent,mesh,materials:new Set(),regions:BOARD_PHOTOS.atari2600[0].regions,floor:.021});
 // Original named entries are preserved. Every fitted Rev. 16 package is also
 // registered with an ID derived from its ref (same slug and duplicate suffix rule
 // as addAtari2600Population), so the Map is no longer limited to the original five.
 const originalIds=['cart','cpu','r234','riot','tia'];
 const dynamic=new Map();
 for(const [ref,kind] of ATARI2600_POPULATION){
  const base='atari2600-rev16-part-'+String(ref).toLowerCase().replace(/[^a-z0-9]+/g,'-');
  let id=base;
  for(let i=2;dynamic.has(id);i++)id=base+'-'+i;
  dynamic.set(id,{ref,kind});
 }
 assert.equal(dynamic.size,102);
 for(const id of originalIds)assert.ok(chips.has(id),id);
 assert.deepEqual([...chips.keys()].filter(id=>!id.startsWith('atari2600-rev16-part-')).sort(),originalIds);
 assert.deepEqual([...chips.keys()].filter(id=>id.startsWith('atari2600-rev16-part-')).sort(),[...dynamic.keys()].sort());
 for(const [id,{ref,kind}] of dynamic){
  const entry=chips.get(id);
  assert.equal(entry.body.userData.teardownChip,id,id+' canonical tag');
  assert.equal(typeof entry.label,'string',id);
  assert.ok(entry.label.startsWith(ref+' ')&&entry.label.length>ref.length+1,id+' label names the ref and package');
  assert.equal(typeof entry.info,'string',id);
  assert.match(entry.info,/visual proxies/,id+' states proxies are not measured');
  assert.match(entry.info,/(?:Value|Its circuit, value), part number and nets are not identified/,id+' makes no value or net claim');
 }
 const surface=parent.getObjectByName('teardown-board-surface');
 assert.equal(surface.children.filter(o=>o.name==='atari-rev16-observed-copper').length,3);
 const added=surface.children.filter(o=>o.name.startsWith('atari2600-rev16-visible-copper-'));
 assert.equal(added.length,ATARI2600_VISIBLE_COPPER.length);
 for(const copper of added){
  assert.ok(copper.geometry.index.count>0);
  assert.equal(copper.userData.teardownChip,undefined);
  assert.equal(new THREE.Raycaster().intersectObject(copper).length,0);
 }
 const hidden=parent.getObjectByName('atari2600-rev16-observed-rear-tracks');
 assert.ok(hidden&&!hidden.visible&&hidden.children.length===5);
 assert.equal(parent.getObjectByName('teardown-passive-components'),undefined,'legacy geometry is not duplicated');
});

test('Rev. 16 rear-edge sockets have open recesses and 18 seated controller pins',()=>{
 const parent=new THREE.Group();
 const fitted=addAtari2600Population({...base,parent});
 parent.updateMatrixWorld(true);
 const checkOpen=(mouth,rayOrigin)=>{
  const ray=new THREE.Raycaster(rayOrigin,new THREE.Vector3(0,0,1));
  const hits=[];
  THREE.Mesh.prototype.raycast.call(mouth,ray,hits);
  assert.equal(hits.length,0,'front-facing centre is genuinely open');
 };
 assert.equal(fitted.getObjectByName('atari2600-rev16-fitted-J202').userData.photoPlacement.kind,fitted.getObjectByName('atari2600-rev16-fitted-J203').userData.photoPlacement.kind,'J202 and J203 are the same controller socket family');
 for(const ref of ['J202','J203']){
  const socket=fitted.getObjectByName('atari2600-rev16-fitted-'+ref);
  const mouth=socket.getObjectByName('atari2600-controller-mouth');
  const pins=socket.children.filter(part=>part.name==='atari2600-controller-contact');
  assert.ok(mouth.position.z<0&&mouth.geometry.parameters.shapes.holes.length===1);
  assert.equal(pins.length,9);
  const levels=[...new Set(pins.map(pin=>pin.position.y))].sort((a,b)=>b-a);
  assert.deepEqual(levels.map(y=>pins.filter(pin=>pin.position.y===y).length),[5,4]);
  const halfDepth=pins[0].geometry.parameters.height/2;
  for(const pin of pins){
   assert.ok(pin.position.z-halfDepth>mouth.position.z,'pins are inset');
   assert.ok(pin.position.z+halfDepth<=mouth.position.z+mouth.geometry.parameters.options.depth);
   assert.equal(pin.rotation.x,Math.PI/2);
   assert.equal(pin.userData.teardownChip,undefined);
  }
  checkOpen(mouth,socket.localToWorld(new THREE.Vector3(0,(levels[0]+levels[1])/2,-1)));
 }
 const socket=fitted.getObjectByName('atari2600-rev16-fitted-J201');
 const sleeve=socket.getObjectByName('atari2600-power-jack-bushing');
 const contact=socket.getObjectByName('atari2600-power-jack-recess-contact');
 assert.ok(contact.position.z>sleeve.position.z);
 checkOpen(sleeve,socket.localToWorld(new THREE.Vector3(0,contact.position.y,-1)));
});

test('exact Rev. 16 donor carrier adds five exposed terminals and two elevated bodies',()=>{
 const parent=new THREE.Group();
 const fitted=addAtari2600Population({...base,parent});
 const carrier=fitted.getObjectByName('atari2600-rev16-fitted-V01');
 const can=fitted.getObjectByName('atari2600-rev16-fitted-A204');
 const named=name=>carrier.children.filter(n=>n.name===name);
 const laminate=named('atari2600-rf-carrier-laminate')[0];
 assert.ok(carrier.position.x<can.position.x);
 assert.ok(laminate.position.y>0);
 const terminals=named('atari2600-rf-carrier-terminal');
 assert.equal(terminals.length,5);
 assert.ok(terminals.every((n,i)=>n.position.y>laminate.position.y&&n.position.z<0
  &&(!i||terminals[i-1].position.x<n.position.x)));
 const bodies=named('atari2600-rf-carrier-coated-body');
 assert.equal(bodies.length,2);
 assert.ok(bodies.every(n=>n.position.y<laminate.position.y&&n.position.z>0
  &&n.geometry.parameters.radiusTop>0&&n.userData.teardownChip===undefined));
});

test('Rev. 16 shield landing is fitted plate geometry without blocking its window',()=>{
 const parent=new THREE.Group();
 addAtari2600Population({...base,parent});
 parent.updateMatrixWorld(true);
 const root=parent.getObjectByName('atari2600-rev16-shield-landing');
 const tabs=root.children.filter(o=>o.name==='atari2600-observed-shield-tab');
 assert.equal(tabs.length,4);
 assert.ok(tabs.every(o=>o.position.y>boardTop+.002));
 const metal=root.getObjectByName('atari2600-rev16-shield-landing-metal');
 assert.equal(metal.geometry.parameters.shapes.holes.length,16);
 const [pw,ph]=ATARI2600_POPULATION_SOURCE.documentedPhotoPlane;
 const ray=(x,z)=>new THREE.Raycaster(new THREE.Vector3((x/pw-.5)*width,.22,(z/ph-.5)*depth),
  new THREE.Vector3(0,-1,0));
 const centre=ray(615,450),edge=ray(380,510),empty=[],inside=[];
 THREE.Mesh.prototype.raycast.call(metal,centre,empty);
 THREE.Mesh.prototype.raycast.call(metal,edge,inside);
 assert.equal(empty.length,0,'central component window is actually open');
 assert.ok(inside.length>0,'edge has real fitted material');
 assert.equal(edge.intersectObject(root,true).length,0,'plating and tabs do not pick');
});

test('J200 fits one outer guide, three real apertures and two recessed contact rows',()=>{
 const parent=new THREE.Group();
 const {chips}=buildBoardMesh({...base,key:'atari2600',parent,mesh,materials:new Set(),regions:BOARD_PHOTOS.atari2600[0].regions,floor:.021});
 parent.updateMatrixWorld(true);
 const carrier=chips.get('cart').body;
 const frame=carrier.parent.getObjectByName('atari2600-j200-outer-guide');
 const contacts=carrier.parent.getObjectByName('atari2600-j200-contact-rows');
 assert.equal(frame.geometry.parameters.shapes.holes.length,1);
 assert.equal(carrier.geometry.parameters.shapes.holes.length,3);
 assert.equal(contacts.children.length,24);
 assert.equal(new Set(contacts.children.map(o=>o.position.z)).size,2);
 const top=carrier.position.y+carrier.geometry.parameters.options.depth;
 assert.ok(contacts.children.every(o=>o.position.y+o.geometry.parameters.height/2<top));
 for(const p of carrier.geometry.parameters.shapes.holes){
  const {min,max}=new THREE.Box2().setFromPoints(p.getPoints());
  const m=min.add(max).multiplyScalar(.5);
  const origin=carrier.localToWorld(new THREE.Vector3(m.x,m.y,.2));
  const ray=new THREE.Raycaster(origin,new THREE.Vector3(0,-1,0));
  assert.equal(ray.intersectObject(carrier).length,0);
 }
 assert.equal(new THREE.Raycaster().intersectObject(contacts,true).length,0);
});

test('A203 is flat-mounted to the observed metal land with a screw and three inert leads',()=>{
 const parent=new THREE.Group();
 const fitted=addAtari2600Population({...base,parent});
 const node=fitted.getObjectByName('atari2600-rev16-fitted-A203');
 const land=node.getObjectByName('atari2600-a203-fitted-heat-land');
 const head=node.getObjectByName('atari2600-a203-fastener-head');
 const flag=node.getObjectByName('atari2600-a203-metal-tab');
 const leads=node.children.filter(x=>x.name==='atari2600-a203-exposed-lead');
 assert.ok(land.isMesh&&head.isMesh&&flag.isMesh&&head.position.y>flag.position.y);
 assert.equal(leads.length,3);
 assert.ok(leads.every(o=>o.position.x<0&&o.position.y>land.position.y));
 assert.equal(new THREE.Raycaster().intersectObject(node,true).length,0);
});

test('fitted RF connector mouth is open, adjacent A204 retains five visible fold tabs',()=>{
 const parent=new THREE.Group(),g=addAtari2600Population({...base,parent});
 const j=g.getObjectByName('atari2600-rev16-fitted-J204');
 const can=g.getObjectByName('atari2600-rev16-fitted-A204');
 parent.updateMatrixWorld(true);
 const m=j.getObjectByName('atari2600-j204-metal-mouth');
 const insulator=j.getObjectByName('atari2600-j204-insulator');
 const centre=new THREE.Raycaster(j.localToWorld(new THREE.Vector3(0,.22,0)),new THREE.Vector3(0,-1,0));
 for(const mesh of [m,insulator]){
  const hit=[];THREE.Mesh.prototype.raycast.call(mesh,centre,hit);
  assert.equal(hit.length,0);
  assert.equal(mesh.geometry.parameters.shapes.holes.length,1);
 }
 assert.equal(j.children.filter(n=>n.name==='atari2600-j204-side-terminal').length,2);
 assert.equal(can.children.filter(n=>n.name==='atari2600-a204-visible-fold-tab').length,5);
 assert.equal(centre.intersectObject(j,true).length,0);
});
