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

export function addIbm5150DonorPassives({width,depth,boardTop,parent,mat,box,cylinder,batch}){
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
 return fitted;
}
