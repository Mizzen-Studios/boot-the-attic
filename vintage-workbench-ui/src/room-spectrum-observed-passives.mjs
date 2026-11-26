import * as THREE from './vendor/three.module.js';
import { spectrumObservedPassives as data } from './room-spectrum-observed-passives-data.mjs';

const NO_HIT=()=>{};
const MATERIAL={axial:'#c29b73','axial-cap':'#c78685',diode:'#472a25',ceramic:'#d2914b',electrolytic:'#4294c8'};
const STRIPE={axial:'#96362b','axial-cap':'#8c3132',diode:'#bfc2b8',electrolytic:'#c8d1cb'};
// The donor shows each DRAM row as raised shoulders leaning down to
// separate bright feet. Model the fitted metal only, not the hidden holes,
// exact lead contour, or electrical geometry beyond the feet.
function addSpectrumDramTerminations({width,depth,boardTop,parent,mat}){
 const [pw,ph]=data.framePx;
 const profile=new THREE.Shape();
 [[.47,.48],[.59,.48],[.665,.15],[.760,.13],[.760,.04],[.633,.04],
  [.566,.36],[.47,.39]].forEach(([x,y],i)=>profile[i?'lineTo':'moveTo'](x,y));
 profile.closePath();
 const leadGeometry=new THREE.ExtrudeGeometry(profile,{depth:.043,bevelEnabled:false});
 leadGeometry.translate(0,0,-.0215);
 const filletGeometry=new THREE.SphereGeometry(.5,10,6);
 const packages=Object.values(data.memoryBodies).flat();
 const group=new THREE.Group();
 group.name='spectrum-dram-fitted-terminations';
 group.userData={packages:packages.length,leadCount:packages.length*16,approximate:true};
 const leadMesh=new THREE.InstancedMesh(leadGeometry,mat('#bcbab3',{metalness:.61,roughness:.38}),group.userData.leadCount);
 const feet=new THREE.InstancedMesh(filletGeometry,mat('#b6ae95',{metalness:.53,roughness:.44}),group.userData.leadCount);
 leadMesh.name='spectrum-dram-formed-leads';feet.name='spectrum-dram-observed-solder-feet';
 const o=new THREE.Object3D(),shell=Math.min(width,depth)*.034;
 let j=0;
 for(const [,u,v,w,d] of packages){
  const x=(u/pw-.5)*width,z=(v/ph-.5)*depth,bodyW=w*width/pw,bodyD=d*depth/ph;
  for(const side of [-1,1])for(let i=0;i<8;i++){
   const cz=z+((i+.5)/8-.5)*bodyD*.94;
   o.position.set(x,boardTop,cz);
   o.scale.set(bodyW,shell,bodyD);
   o.rotation.y=side<0?Math.PI:0;
   o.updateMatrix();leadMesh.setMatrixAt(j,o.matrix);
   o.position.set(x+side*.723*bodyW,boardTop+.018*shell,cz);
   o.scale.set(bodyW*.134,shell*.083,bodyD*.055);
   o.rotation.y=0;
   o.updateMatrix();feet.setMatrixAt(j,o.matrix);
   j++;
  }
 }
 for(const parts of [leadMesh,feet]){
  parts.instanceMatrix.needsUpdate=true;
  parts.computeBoundingSphere();
  parts.raycast=NO_HIT;
  group.add(parts);
 }
 parent.add(group);
}

export function addSpectrumObservedPassives({width,depth,boardTop,parent,mat}) {
 const [pw,ph]=data.framePx;
 const xScale=width/pw,zScale=depth/ph;
 const cylinders=new THREE.CylinderGeometry(.5,.5,1,12);
 const boxes=new THREE.BoxGeometry(1,1,1);
 const specs=new Map();
 const add=(key,g,col,o)=>{
  if(!specs.has(key))specs.set(key,{g,col,matrices:[]});
  o.updateMatrix();specs.get(key).matrices.push(o.matrix.clone());
 };
 const make=(x,y,z,w,h,d,angle=null)=>{
  const o=new THREE.Object3D();o.position.set(x,y,z);o.scale.set(w,h,d);
  if(angle!==null){o.rotation.order='YXZ';o.rotation.z=Math.PI/2;o.rotation.y=angle;}
  return o;
 };
 for(const [,kind,u,v,w0,d0] of data.population){
  const x=(u-pw/2)*xScale,z=(v-ph/2)*zScale, w=w0*xScale,d=d0*zScale;
  if(kind==='ceramic'){
   add('ceramic-body',cylinders,MATERIAL.ceramic,make(x,boardTop+d*.35,z,w,d*.70,d));
   continue;
  }
  const alongX=w>=d,extent=alongX?w:d,diameter=alongX?d:w;
  const turn=alongX?0:-Math.PI/2;
  const axis=(alongX?[1,0]:[0,1]), [dx,dz]=axis;
  const level=boardTop+diameter*.54;
  add(kind+'-body',cylinders,MATERIAL[kind],make(x,level,z,diameter,extent,diameter,turn));
  const band=extent*.26;
  add(kind+'-band',cylinders,STRIPE[kind],make(x+dx*band,level,z+dz*band,diameter*1.015,extent*.085,diameter*1.015,turn));
  for(const sign of [-1,1]){
   const end=extent*.66*sign, len=extent*.31, wire=diameter*.16;
   add('lead',boxes,'#b3a892',make(x+dx*end,boardTop+wire*.45,z+dz*end,alongX?len:wire,wire,alongX?wire:len));
  }
 }
 const group=new THREE.Group();group.name='spectrum-original-photo-passives';parent.add(group);
 group.userData={source:data.source, photoBlob:data.photoBlob,bodyCount:data.population.length,approximate:true};
 for(const [key,{g,col,matrices}] of specs){
  const o=new THREE.InstancedMesh(g,mat(col,{roughness:.52}),matrices.length);
  o.name='spectrum-visible-'+key;o.raycast=NO_HIT;group.add(o);
  matrices.forEach((m,i)=>o.setMatrixAt(i,m));
  o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();
 }
 addSpectrumDramTerminations({width,depth,boardTop,parent,mat});
 return group;
}
