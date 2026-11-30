import * as THREE from './vendor/three.module.js';

// Approximate body centres from German's original 3206 × 2294 image
// (CC BY-SA 3.0). These are physical observations, not values or routing.
export const ibmDonorPassives = [
 // [identifier, x, y, apparent body length, local plan rotation, family]
 ['c8',468,1491,178,0,'moulded'],
 ['c9',3112,559,115,90,'moulded'],
 ['c5',3102,1443,116,90,'moulded'],
 ['jack-filter-1',260,341,47,90,'blue'],
 ['jack-filter-2',329,353,43,0,'blue'],
 ['jack-filter-3',437,348,72,0,'blue'],
 ['jack-filter-4',270,450,48,68,'blue'],
 ['jack-filter-5',237,505,38,90,'blue'],
 ['jack-filter-6',309,876,61,90,'blue'],
 ['edge-filter-1',3052,1144,46,90,'yellow'],
 ['edge-filter-2',3080,1143,48,90,'yellow'],
 ['edge-filter-3',3060,1380,47,90,'yellow'],
 ['edge-filter-4',3049,1480,45,90,'blue'],
 ['edge-filter-5',3052,1601,46,90,'blue'],
 ['edge-filter-6',3097,1599,44,90,'yellow'],
 ['edge-filter-7',3097,1731,45,90,'yellow'],
];
const rowX=[2294,2538,2794];
const rowY=[
 [1076,1162,1268,1380,1477,1574,1674,1791,2000],
 [1081,1162,1283,1369,1479,1564,1679,1782,2013],
 [1082,1173,1282,1375,1488,1592,1686,1787,1999],
];
// Three photographed inter-bank rows with slim dipped package profiles.
for(const [column,x] of rowX.entries()){
 for(const [row,y] of rowY[column].entries()){
  const color=column===0&&row!==3?'yellow':'blue';
  const u=column===0&&row===3?2271:x-(column===0&&row>=6?12:0);
  ibmDonorPassives.push(['ram-filter-'+(column+1)+'-'+(row+1),u,y,column===0?55:45,90,color]);
 }
}

// Shared invisible hit volume. It is never drawn (material.visible=false), so
// it adds no draw calls, but it still answers Raycaster for click and hover.
const hitGeometry=new THREE.BoxGeometry(1,1,1);
const hitMaterial=new THREE.MeshBasicMaterial({visible:false,depthWrite:false,side:THREE.DoubleSide});

/**
 * Tag one physical component and register it.
 * registry: Map keyed by userData.teardownChip -> {body,backing,label,info}
 *   body    Object3D that carries userData.teardownChip (anchor or shell group)
 *   backing invisible proxy Mesh, child of body, also tagged; raycast target
 *   label   short display name; info: one or two plain sentences
 * size/center are in body-local units; centre defaults to sitting on the board.
 */
export function tagIbm5150Component(registry,body,{key,label,info,size,center,floor=0}){
 const dims=size.map(v=>Math.max(v*1.1,floor));
 // The proxy is enlarged by 1.1 (or raised to the floor), so a centre taken
 // from the unscaled size would put its underside below the board. Keep the
 // vertical centre at or above half the finalized height.
 const at=[...(center||[0,size[1]/2,0])];
 at[1]=Math.max(at[1],dims[1]/2);
 const backing=new THREE.Mesh(hitGeometry,hitMaterial);
 backing.name=key+'-hit';
 backing.scale.set(dims[0],dims[1],dims[2]);
 backing.position.set(at[0],at[1],at[2]);
 backing.userData.teardownChip=key;
 backing.userData.teardownProxy=true;
 // Survives any later "disable raycast" traversal of the parent group.
 backing.raycast=THREE.Mesh.prototype.raycast;
 body.userData.teardownChip=key;
 body.add(backing);
 registry.set(key,{body,backing,label,info});
 return backing;
}

function describeDonorPassive(name,kind){
 const shape={moulded:'moulded axial body',blue:'blue dipped body',yellow:'yellow dipped body'}[kind];
 const unknown='Value, polarity and circuit net are not modelled.';
 if(/^c\d+$/.test(name)){
  const ref=name.toUpperCase();
  return {label:ref+' · capacitor',
   info:'A capacitor stores electric charge; depending on the circuit it smooths power, filters or couples signals. The reference prefix C marks '+ref+' as one, a '+shape+' with two leads placed from German\u2019s planar photo, and its specific job is not established here. '+unknown};
 }
 const m=name.match(/^(jack|edge|ram)-filter-(\d+)(?:-(\d+))?$/);
 if(!m)return {label:name,info:shape+'. '+unknown};
 const label=m[1]==='ram'?'RAM-row passive, column '+m[2]+' row '+m[3]:
  m[1]==='jack'?'Jack-area passive '+m[2]:'Board-edge passive '+m[2];
 const small='Small '+shape+' with two leads, ';
 const info=m[1]==='ram'?
  small+'seated between the photographed RAM bank rows, where decoupling capacitors (which give nearby chips brief bursts of current) are typically fitted. The photo does not confirm that role, its value or its family.':
  small+(m[1]==='jack'?'near the keyboard and cassette jacks':'along the board edge')+
   '. The photo does not establish its family, value or role.';
 return {label,info};
}

export function addIbm5150DonorPassives({width,depth,boardTop,parent,mat,box,cylinder,batch,teardownChips=new Map()}){
 const proxies=[];
 const fitted=new THREE.Group();fitted.name='ibm5150-donor-passive-details';parent.add(fitted);
 const bulk=new THREE.Group();fitted.add(bulk);
 const tin=mat('#aead9a',{metalness:.53,roughness:.48});
 const materials={moulded:mat('#a95744'),yellow:mat('#c09e3a'),blue:mat('#2586aa')};
 const px=width/3206;
 for(const [name,u,v,length,angle,kind] of ibmDonorPassives){
  const anchor=new THREE.Group();anchor.position.set((u/3206-.5)*width,boardTop,(v/2294-.5)*depth);
  anchor.rotation.y=angle*Math.PI/180;
  anchor.name='ibm5150-donor-'+name;anchor.userData.observedPassive=kind;
  fitted.add(anchor);
  const span=length*px,radius=kind==='moulded'?Math.min(length*.205,24)*px:span*.22;
  const rise=radius*1.24,leadCenter=span*.67;
  proxies.push([anchor,name,kind,[span*1.4,rise+radius*1.1,radius*2.2]]);
  if(kind==='moulded')cylinder(radius,span,0,rise,0,materials[kind],anchor).rotation.z=Math.PI/2;
  else {
   const body=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),materials[kind]);
   body.position.y=rise;body.scale.set(span*.50,radius*1.06,radius*.74);
   anchor.add(body);
  }
  for(const s of [-1,1]){
   cylinder(radius*.19,span*.20,s*span*.57,rise,0,tin,anchor).rotation.z=Math.PI/2;
   cylinder(radius*.19,rise,s*leadCenter,rise/2,0,tin,anchor);
   if(kind==='moulded')box(radius*.60,radius*.14,radius*.60,s*leadCenter,radius*.07,0,tin,anchor);
  }
 }
 // Batch across packages for mobile while retaining their anchor datums.
 fitted.updateMatrixWorld(true);
 for(const anchor of fitted.children.slice(1)){
  for(const child of [...anchor.children])bulk.attach(child);
 }
 batch(bulk);
 bulk.traverse(node=>{if(node.isMesh)node.raycast=()=>{};});
 // Proxies go on after the bulk attach above (which empties each anchor) and
 // after the raycast disable, so they stay pickable and are never batched.
 const floor=Math.min(width,depth)*.006;
 for(const [anchor,name,kind,size] of proxies){
  const {label,info}=describeDonorPassive(name,kind);
  tagIbm5150Component(teardownChips,anchor,{key:'ibm5150-donor-'+name,label,info,size,floor});
 }
 fitted.userData.teardownChips=teardownChips;
 return fitted;
}
