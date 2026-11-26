import * as THREE from './vendor/three.module.js';
import {atariMemoryGuideRows} from './room-atari-memory-guide.mjs';
import {atariCpuFingers,atariCpuSize} from './atari800-cpu-optical-data.mjs';
import {atariOsFingers,atariOsSize} from './atari800-os-optical-data.mjs';

const CARD_KEYS=['atari-cpu','atari-ram-rear','atari-ram-middle','atari-ram','atari-os'];
const firstLast=(a,[w,h])=>[a[0],a.at(-1)].map(row=>[row[2]/w,row[3]/h]);
const ramBaseline=[[.2057825,.6437983],[.6320428,.8714728]];
const endByKey={
 'atari-cpu':firstLast(atariCpuFingers,atariCpuSize),
 'atari-ram-rear':ramBaseline,
 'atari-ram-middle':ramBaseline,
 'atari-ram':ramBaseline,
 'atari-os':firstLast(atariOsFingers,atariOsSize),
};
const baseNormal=new THREE.Vector3(.21,1,.29).normalize();
const raise=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2);
const yAxis=new THREE.Vector3(0,1,0);
const locatorSymbol='atari-mounted-station';

export const atariDuplicateMemoryPhotos=[
 {key:'atari-ram-rear',title:'Rear 16 KiB RAM card',heading:'Rear RAM · 48 KiB expansion example'},
 {key:'atari-ram-middle',title:'Middle 16 KiB RAM card',heading:'Middle RAM · 48 KiB expansion example'},
].map(p=>({...p,aspect:960/672,author:'Evan-Amos',license:'Public domain',regions:{},
 source:'https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg',
 note:'Installed upright in this 48 KiB cutaway. This position reuses the reference RAM card; the specific fitted board may differ.'}));

// Primary seated motherboard: original 500×671 reference rectangle. 4 photographed RAM/ROM rows.
export function atariMountStations(width,depth,boardTop){
 const project=(x,y)=>new THREE.Vector3((x/500-.5)*width,boardTop,(y/671-.5)*depth);
 const [xMin,xMax]=[148,368];
 // The wider fifth (CPU) connector is behind the card guide. Its approximate
 // center derives from the separate bare motherboard donor. Its hidden
 // connector body is not reconstructed as a visible fifth empty socket.
 return [[(xMin+xMax)/2,73,206],...atariMemoryGuideRows.map(([,bounds,faces])=>{
  const x0=(faces[0][1][0]+faces[1][1][0])/2,x1=(faces[0][1].at(-1)+faces[1][1].at(-1))/2;
  return [(x0+x1)/2,(bounds[1]+bounds[3])/2,x1-x0];
 })].map(([x,sortedZ,contactWidth],i)=>{
  const where=project(x,sortedZ);
  // Existing socket mouths sit above the component face. A tiny insertion
  // seats the finger ends into that region rather than floating above it.
  where.y+=width*.020;
  return {key:CARD_KEYS[i],anchor:where,contactWidth:width*contactWidth/500};
 });
}

function copyRam({source,parent,photo}){
 const group=source.group.clone(true);
 group.traverse(o=>{
  delete o.userData.teardownChip;
  // Clone shares meshes and textures. Copy non-picking behavior where the
  // source deliberately decorates a surface instead of blocking the pointer.
  if(o.isLine || o.name==='teardown-region-ram')o.visible=false;
  if(o.isMesh&&o.name!=='teardown-pcb')o.raycast=()=>{};
 });
 parent.add(group);
 return {...source,photo,group,surface:group.getObjectByName('teardown-pcb'),center:source.center.clone()};
}

export function mountAtariInstalledBoards({board,views,boardTop=.054}){
 const primary=views.get('atari'),ram=views.get('atari-ram');
 if(!primary||!ram||!views.has('atari-cpu')||!views.has('atari-os'))return false;
 // Detached exhibits have substantially larger raw photo extents. Fit each
 // card by its original edge-contact row, translated to the observed sockets.
 for(const photo of atariDuplicateMemoryPhotos){
  if(!views.has(photo.key))views.set(photo.key,copyRam({source:ram,parent:board,photo}));
 }
 primary.installed=true;
 primary.group.userData.teardownView='atari';
 for(const {key,anchor,contactWidth} of atariMountStations(primary.width,primary.depth,boardTop)){
  const view=views.get(key),[[u0,v0],[u1,v1]]=endByKey[key];
  const [x0,z0]=[(u0-.5)*view.width,(v0-.5)*view.depth];
  const [x1,z1]=[(u1-.5)*view.width,(v1-.5)*view.depth];
  const yaw=Math.atan2(z1-z0,x1-x0);
  const scale=contactWidth/Math.hypot(x1-x0,z1-z0);
  const q=raise.clone().multiply(new THREE.Quaternion().setFromAxisAngle(yAxis,yaw));
  // Real fingers are on the component face at boardTop, not at the scene
  // origin. Transform that mating row first, then move it into the socket.
  const localPlug=new THREE.Vector3((x0+x1)/2,boardTop,(z0+z1)/2);
  view.group.position.copy(anchor).sub(localPlug.clone().multiplyScalar(scale).applyQuaternion(q));
  view.group.quaternion.copy(q);
  view.group.scale.setScalar(scale);
  view.group.name=locatorSymbol+'-'+key;
  view.group.userData.teardownView=key;
  view.group.visible=true;
  view.installed=true;
  view.cameraNormal=baseNormal.clone().applyQuaternion(q.clone().invert());
  view.frameWidth=view.width*scale;
  // Vertical cards need projected height, not the raw photo depth as though
  // they were a flat board. Keep some overview material in the close-up.
  view.frameDepth=view.depth*scale*.74;
  view.group.userData.atariMount={photo:key,yaw,scale,bottom:localPlug.toArray(),anchor:anchor.toArray()};
 }
 return true;
}
