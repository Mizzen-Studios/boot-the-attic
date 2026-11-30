import * as THREE from './vendor/three.module.js';
import { spectrumObservedPassives as data } from './room-spectrum-observed-passives-data.mjs';

import { spectrumLeftAxialFittings } from './room-spectrum-passive-terminations-data.mjs';

const leftFittings=new Map(spectrumLeftAxialFittings.map(([id,...landmarks])=>[id,landmarks]));
const NO_HIT=()=>{};
const MATERIAL={axial:'#c29b73','axial-cap':'#c78685',diode:'#472a25',ceramic:'#d2914b',electrolytic:'#4294c8'};
const STRIPE={axial:'#96362b','axial-cap':'#8c3132',diode:'#bfc2b8',electrolytic:'#c8d1cb'};
// Learning text per body family: [title, first sentence]. The family comes from
// the body style seen in the donor photo. No reference, value or net is implied.
const FAMILY={
 axial:['Axial passive component',
  'A passive part with one lead out of each end of a cylindrical body; in this style it is commonly a resistor, which limits current or sets a signal level.'],
 'axial-cap':['Axial capacitor',
  'A capacitor stores electric charge, which lets it smooth a supply voltage or pass and filter signals, and this one has a lead out of each end of its body.'],
 diode:['Diode',
  'A diode lets current flow in one direction only, and the stripe on its body normally marks the cathode end.'],
 ceramic:['Ceramic-body capacitor',
  'Ceramic-body parts like this are usually capacitors, which store charge to smooth a supply voltage or filter signals.'],
 electrolytic:['Electrolytic capacitor',
  'An electrolytic capacitor stores a relatively large charge, is polarised so it must be fitted the right way round, and is typically used to smooth or buffer a supply.'],
};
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

export function addSpectrumObservedPassives({width,depth,boardTop,parent,mat,teardownChip}) {
 const [pw,ph]=data.framePx;
 const xScale=width/pw,zScale=depth/ph;
 const cylinders=new THREE.CylinderGeometry(.5,.5,1,12);
 const boxes=new THREE.BoxGeometry(1,1,1);
 const specs=new Map();
 const picks=[]; // [id,kind,bodyKey,bodyIndex,cx,cy,cz,sx,sy,sz]
 const add=(key,g,col,o)=>{
  if(!specs.has(key))specs.set(key,{g,col,matrices:[]});
  o.updateMatrix();specs.get(key).matrices.push(o.matrix.clone());
  return specs.get(key).matrices.length-1;
 };
 const make=(x,y,z,w,h,d,angle=null)=>{
  const o=new THREE.Object3D();o.position.set(x,y,z);o.scale.set(w,h,d);
  if(angle!==null){o.rotation.order='YXZ';o.rotation.z=Math.PI/2;o.rotation.y=angle;}
  return o;
 };
 for(const [id,kind0,u0,v0,wRaw,dRaw] of data.population){
  const fitting=leftFittings.get(id);
  const [u,v,w0,d0]=fitting??[u0,v0,wRaw,dRaw];
  const kind=id==='opt-004'?'diode':id==='opt-009'?'axial-cap':kind0;
  const x=(u-pw/2)*xScale,z=(v-ph/2)*zScale, w=w0*xScale,d=d0*zScale;
  if(kind==='ceramic'){
   const index=add('ceramic-body',cylinders,MATERIAL.ceramic,make(x,boardTop+d*.35,z,w,d*.70,d));
   picks.push([id,kind,'ceramic-body',index,x,boardTop+d*.35,z,w,d*.70,d]);
   continue;
  }
  const alongX=w>=d,extent=alongX?w:d,diameter=alongX?d:w;
  const turn=alongX?0:-Math.PI/2;
  const axis=(alongX?[1,0]:[0,1]), [dx,dz]=axis;
  const level=boardTop+diameter*.54;
  const index=add(kind+'-body',cylinders,MATERIAL[kind],make(x,level,z,diameter,extent,diameter,turn));
  picks.push([id,kind,kind+'-body',index,x,level,z,alongX?extent:diameter,diameter,alongX?diameter:extent]);
  const band=extent*.26;
  add(kind+'-band',cylinders,STRIPE[kind],make(x+dx*band,level,z+dz*band,diameter*1.015,extent*.085,diameter*1.015,turn));
  if(fitting)continue; // seated leads below replace the generic proxy
  for(const sign of [-1,1]){
   const end=extent*.66*sign, len=extent*.31, wire=diameter*.16;
   add('lead',boxes,'#b3a892',make(x+dx*end,boardTop+wire*.45,z+dz*end,alongX?len:wire,wire,alongX?wire:len));
  }
 }
 const group=new THREE.Group();group.name='spectrum-original-photo-passives';parent.add(group);
 group.userData={source:data.source, photoBlob:data.photoBlob,bodyCount:data.population.length,approximate:true};
 const bodyMeshes=new Map();
 for(const [key,{g,col,matrices}] of specs){
  const o=new THREE.InstancedMesh(g,mat(col,{roughness:.52}),matrices.length);
  o.name='spectrum-visible-'+key;o.raycast=NO_HIT;group.add(o);
  bodyMeshes.set(key,o);
  matrices.forEach((m,i)=>o.setMatrixAt(i,m));
  o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();
 }
 addSpectrumLeftAxialTerminations({width,depth,boardTop,parent,mat});
 addSpectrumDramTerminations({width,depth,boardTop,parent,mat});
 registerObservedPassives({picks,bodyMeshes,group,teardownChip});
 return group;
}

// One invisible InstancedMesh holds a pick box per discrete body, so the whole
// population stays a single draw call and raycasts report `instanceId`.
function registerObservedPassives({picks,bodyMeshes,group,teardownChip}){
 if(!teardownChip||!picks.length)return;
 const fresh=picks.filter(([id,,key,index])=>{
  const body=bodyMeshes.get(key);
  if(teardownChip.has('spectrum-passive-'+id))return false;
  for(const e of teardownChip.values())if(e?.body===body&&e.bodyInstance===index)return false;
  return true;
 });
 if(!fresh.length)return;
 const backing=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
  new THREE.MeshBasicMaterial({visible:false}),fresh.length);
 backing.name='spectrum-passive-pick-backing';
 // instanceId -> stable registry ID, read by the scene picker.
 backing.userData.teardownChipByInstance=fresh.map(([id])=>'spectrum-passive-'+id);
 const o=new THREE.Object3D();
 fresh.forEach(([id,kind,key,index,cx,cy,cz,sx,sy,sz],i)=>{
  o.position.set(cx,cy,cz);o.scale.set(sx,sy,sz);o.rotation.set(0,0,0);
  o.updateMatrix();backing.setMatrixAt(i,o.matrix);
  teardownChip.set('spectrum-passive-'+id,{
   body:bodyMeshes.get(key),bodyInstance:index,
   backing,backingInstance:i,
   label:(FAMILY[kind]?.[0]??'Passive component')+' '+id,
   info:(FAMILY[kind]?.[1]??'Two-lead passive part seen in the donor photo.')+
    ' Position is approximate. Reference, value and circuit role are not read from the photo.',
  });
 });
 backing.instanceMatrix.needsUpdate=true;backing.computeBoundingSphere();
 group.add(backing);
}

// Continuous formed metal terminating at both visible donor solder fillets.
// Scale the profile along each photographed body-end–pad span independently.
function addSpectrumLeftAxialTerminations({width,depth,boardTop,parent,mat}){
 const shape=new THREE.Shape();
 [[0,1.01],[.38,1.01],[.75,.66],[1,.62],[1,.37],
  [.70,.40],[.32,.76],[0,.76]].forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](x,y));
 shape.closePath();
 const metal=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false});
 metal.translate(0,0,-.5);
 const group=new THREE.Group();
 group.name='spectrum-left-axial-fitted-terminations';
 group.userData={approximate:true,leadCount:spectrumLeftAxialFittings.length*2};
 const leads=new THREE.InstancedMesh(metal,mat('#c1bdb1',{metalness:.61,roughness:.38}),group.userData.leadCount);
 const feet=new THREE.InstancedMesh(new THREE.SphereGeometry(.5,10,6),mat('#b7ac94',{metalness:.53,roughness:.44}),group.userData.leadCount);
 leads.name='spectrum-left-axial-formed-leads';
 feet.name='spectrum-left-axial-solder-feet';
 const [pw,ph]=data.framePx;
 const o=new THREE.Object3D(),xPx=width/pw,zPx=depth/ph;
 let i=0;
 for(const [,u,v,w,d,lx,lz,rx,rz] of spectrumLeftAxialFittings){
  const h=d*zPx*.54;
  for(const [sign,px,pz] of [[-1,lx,lz],[1,rx,rz]]){
   const ax=(u+w*.48*sign-pw/2)*xPx, az=(v-ph/2)*zPx;
   const bx=(px-pw/2)*xPx,bz=(pz-ph/2)*zPx;
   o.position.set(ax,boardTop,az);
   o.scale.set(Math.hypot(bx-ax,bz-az),h,d*zPx*.16);
   o.rotation.y=-Math.atan2(bz-az,bx-ax);
   o.updateMatrix();leads.setMatrixAt(i,o.matrix);
   o.position.set(bx,boardTop+h*.18,bz);
   o.scale.set(d*xPx*.63,h*.68,d*zPx*.63);
   o.rotation.y=0;
   o.updateMatrix();feet.setMatrixAt(i++,o.matrix);
  }
 }
 for(const m of [leads,feet]){
  m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();
  m.raycast=NO_HIT;group.add(m);
 }
 parent.add(group);
}
