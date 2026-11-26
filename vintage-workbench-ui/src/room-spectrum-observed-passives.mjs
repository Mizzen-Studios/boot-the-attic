import * as THREE from './vendor/three.module.js';
import { spectrumObservedPassives as data } from './room-spectrum-observed-passives-data.mjs';

const NO_HIT=()=>{};
const MATERIAL={axial:'#c29b73','axial-cap':'#c78685',diode:'#472a25',ceramic:'#d2914b',electrolytic:'#4294c8'};
const STRIPE={axial:'#96362b','axial-cap':'#8c3132',diode:'#bfc2b8',electrolytic:'#c8d1cb'};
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
 return group;
}
