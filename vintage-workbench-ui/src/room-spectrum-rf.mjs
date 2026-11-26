import * as THREE from './vendor/three.module.js';
import {SpectrumRfInstalledAspect,SpectrumRfStudyAspect} from './room-board-metadata.mjs';

export {SpectrumRfInstalledAspect,SpectrumRfStudyAspect};
export const SPECTRUM_RF_CHIPS=[
 ['zx-rf-installed-socket','RF output · UM1233 E36','TV aerial output','The rear-facing socket is part of the fitted UK UHF modulator. The metal enclosure screens its circuitry.'],
 ['zx-rf-study-socket','RF socket · 8438','RF output','The socket enters the larger compartment through the rear wall. This module is from a separate Issue 4B reference.'],
 ['zx-rf-study-tuner','Tuning core · 8438','Oscillator tuning','The adjustable core sits at the front of the narrower compartment. The RF channel is set by this oscillator circuit.'],
];

const divider=[[.673,.018],[.667,.338],[.499,.617],[.484,.964]];
// Manually picked optical body centers in a rim frame, not a PCB netlist.
// Geometry is authored anew from visible physical forms. Hidden bodies and
// obscured connections are not included.
const visiblePackages=[
 ['rear-left-black',.309,.263,'transistor',.084],['rear-centre-black',.468,.212,'transistor',.078],
 ['rear-divider-black',.571,.256,'transistor',.08],['left-mid-black',.454,.416,'transistor',.08],
 ['right-mid-black',.833,.388,'transistor',.08],['left-green-small',.162,.579,'discGreen',.052],
 ['centre-green',.565,.464,'discGreen',.064],['left-large-disc',.242,.761,'discOrange',.11],
 ['right-wall-disc',.906,.456,'discOrange',.09],['right-divider-disc',.523,.761,'discOrange',.078],
 ['axial-resistor',.328,.433,'resistor',.114],['front-black-axial',.399,.802,'axial',.115],
 ['right-black-coil',.632,.676,'coil',.081],['rear-right-small',.853,.211,'discOrange',.043],
 ['right-centre-small',.743,.459,'discOrange',.038],['left-white-conductor',.085,.275,'wireGuide',.089],
 ['left-white-conductor-low',.081,.501,'wireGuide',.086],
 ['left-trimmer',.236,.584,'trimmer',.056],['centre-trimmer',.332,.582,'trimmer',.056],
 ['right-trimmer',.744,.529,'trimmer',.056],['left-antenna-loop',.197,.246,'loop',.068],
];

export function buildSpectrumRf({parent,mesh,box,cylinder,mat,materials,batch,floor,sourceView}){
 const installed=!!sourceView;
 const width=installed?sourceView.width*.166:.30;
 const depth=installed?sourceView.depth*.192:width/SpectrumRfStudyAspect;
 const x=u=>(u-.5)*width,z=v=>(v-.5)*depth;
 const top=floor+width*.025,wall=width*.033,can=width*.39;
 const panel=new THREE.Group();panel.name=installed?'zx-rf-8423-installed-shell':'zx-rf-8438-comparison';
 parent.add(panel);
 if(installed)parent.position.set((.166-.5)*sourceView.width,0,(.158-.5)*sourceView.depth);
 const C={
  laminate:mat('#794d32',{roughness:.78}),metal:mat('#a7a7a0',{metalness:.54,roughness:.46}),
  tin:mat('#c5c2b7',{metalness:.53,roughness:.42}),black:mat('#282c29'),port:mat('#181c1a'),cream:mat('#c4bb99'),
  red:mat('#643634'),gold:mat('#b88654',{metalness:.50,roughness:.44}),
  green:mat('#527250'),orange:mat('#b77548'),tan:mat('#b49a69'),darkGreen:mat('#325e47'),
 };
 const B=(u,v,w,d,h,y,m,g=panel)=>box(w*width,h,d*depth,x(u),y,z(v),C[m],g);
 const loc=(u,v,r,h,y,m,g=panel)=>cylinder(r*width,h,x(u),y,z(v),C[m],g);
 // Approximate observed folded can and base. Top opening, socket and tabs
 // are modeled in profile, not painted on the enclosure.
 const shape=new THREE.Shape();
 [[.04,.04],[.96,.04],[.96,.94],[.06,.94],[.04,.90]].forEach(([u,v],i)=>shape[i?'lineTo':'moveTo'](x(u),-z(v)));
 shape.closePath();
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:width*.031,bevelEnabled:false,curveSegments:8}),C.laminate,0,top,0,parent);
 plate.name=installed?'zx-rf-8423-installed-pcb':'teardown-pcb';plate.rotation.x=-Math.PI/2;
 plate.userData.installedStudy=installed;plate.userData.photoAspect=installed?SpectrumRfInstalledAspect:SpectrumRfStudyAspect;
 const bottom=top+width*.031;
 for(const u of [wall/width/2,1-wall/width/2])B(u,.5,wall/width,1,can,top+can/2,'metal');
 for(const v of [wall/depth/2,1-wall/depth/2])B(.5,v,1,wall/depth,can,top+can/2,'metal');
 const y=top+can*.55;
 const socket=loc(.205,-.045,.111,depth*.105,y,'tin',parent);socket.rotation.x=Math.PI/2;
 const sleeve=loc(.205,-.104,.075,width*.011,y,'port');sleeve.rotation.x=Math.PI/2;
 const rim=new THREE.Mesh(new THREE.TorusGeometry(width*.091,width*.014,6,16),C.metal);
 rim.position.set(x(.205),y,z(-.108));panel.add(rim);
 const contact=loc(.205,-.11,.026,width*.012,y,'gold');contact.rotation.x=Math.PI/2;
 const parts=new Map();
 function target(id,body,u,v,uSize,vSize,h){
  body.name='teardown-chip-'+id;body.userData.teardownChip=id;
  const targets=new THREE.Group();parent.add(targets);
  const hit=B(u,v,uSize,vSize,.002,h,'black',targets);
  hit.name='teardown-region-'+id;hit.material=mat('#000',{visible:false});hit.userData.teardownChip=id;
  hit.castShadow=hit.receiveShadow=false;
  const xx=uSize/2,zz=vSize/2;
  const line=new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false});materials.add(line);
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
   [[u-xx,v-zz],[u+xx,v-zz],[u+xx,v+zz],[u-xx,v+zz]].map(([a,b])=>new THREE.Vector3(x(a),h+.003,z(b)))),line);
  backing.visible=false;backing.raycast=()=>{};parent.add(backing);parts.set(id,{body,backing});
 }
 target(installed?'zx-rf-installed-socket':'zx-rf-study-socket',socket,.205,-.064,.225,.14,y+width*.107);
 if(installed){
  const lidOutline=new THREE.Shape();
  [[.04,.03],[.957,.03],[.97,.12],[.97,.95],[.92,.99],[.04,.99],[.02,.93],[.02,.09]].forEach(([u,v],i)=>lidOutline[i?'lineTo':'moveTo'](x(u),-z(v)));
  lidOutline.closePath();
  const opening=new THREE.Path();
  opening.absellipse(x(.823),-z(.696),width*.076,depth*.100,0,2*Math.PI,true);
  lidOutline.holes.push(opening);
  const lid=mesh(new THREE.ExtrudeGeometry(lidOutline,{depth:width*.021,bevelEnabled:false,curveSegments:14}),C.tin,0,top+can,0,panel);
  lid.name='zx-rf-8423-vented-lid';lid.rotation.x=-Math.PI/2;
  for(const i of [0,1,2,3,4])B(.111+i*.175,1.012,.044,.047,width*.026,top+can*.185,'tin');
 }else{
  // The folded partition follows the six-feature rim registration, with
  // the tuner and aerial socket kept on opposite sides.
  for(let i=1;i<divider.length;i++){
   const [u0,v0]=divider[i-1],[u1,v1]=divider[i];
   const dx=x(u1)-x(u0),dz=z(v1)-z(v0);
   const o=box(Math.hypot(dx,dz),can*.86,width*.020,x((u0+u1)/2),top+can*.49,z((v0+v1)/2),C.tin,panel);
   o.rotation.y=-Math.atan2(dz,dx);o.name='zx-rf-8438-divider-segment';
  }
  const circuits=new THREE.Group();circuits.name='zx-rf-8438-visible-components';panel.add(circuits);
  for(const [id,u,v,k,s] of visiblePackages){
   const length=s*width;
   let o;
   if(k==='transistor'||k==='trimmer'){
    const tall=width*(k==='transistor'?.128:.092);
    o=loc(u,v,s*.42,tall,bottom+tall/2,k==='transistor'?'black':'cream',circuits);
    const leads=k==='transistor'?3:2;
    for(let i=0;i<leads;i++)B(u+(i-(leads-1)/2)*s*.34,v+s*.36,.010,.030,width*.025,bottom+width*.008,'tin',circuits);
   }else if(k==='discGreen'||k==='discOrange'){
    const h=width*(k==='discOrange'?.086:.053);
    o=loc(u,v,s*.42,h,bottom+length*.40,k==='discOrange'?'orange':'green',circuits);
    o.scale.y=.22;o.rotation.z=Math.PI/2;
    for(const a of [-1,1])B(u+a*s*.16,v,.01,.012,width*.023,bottom+width*.009,'tin',circuits);
   }else if(k==='resistor'||k==='axial'){
    o=loc(u,v,s*.15,length,bottom+length*.22,k==='resistor'?'tan':'black',circuits);o.rotation.z=Math.PI/2;
    for(const a of [-1,1]){
     const lead=loc(u+a*s*.575,v,s*.035,length*.17,bottom+length*.22,'tin',circuits);lead.rotation.z=Math.PI/2;
    }
    if(k==='resistor')for(const [i,color] of ['red','darkGreen','gold'].entries()){
     const stripe=loc(u+(i-1)*s*.19,v,s*.162,length*.057,bottom+length*.22,color,circuits);stripe.rotation.z=Math.PI/2;
    }
   }else if(k==='coil'||k==='loop'){
    o=B(u,v,s,s*1.20,width*.044,bottom+width*.032,k==='coil'?'black':'gold',circuits);
    for(let i=0;i<3;i++){
     const turn=new THREE.Mesh(new THREE.TorusGeometry(length*.36,width*.008,6,13),C[k==='coil'?'tin':'gold']);
     turn.position.set(x(u+(i-1)*s*.21),bottom+width*.032,z(v));turn.rotation.y=Math.PI/2;circuits.add(turn);
    }
   }else{
    o=B(u,v,s,s*1.18,width*.095,bottom+width*.052,'cream',circuits);
   }
   o.name='zx-rf-8438-'+id;
  }
  const former=loc(.842,.763,.095,width*.104,bottom+width*.052,'red',parent);
  loc(.842,.763,.055,width*.025,bottom+width*.111,'port');
  loc(.842,.763,.028,width*.031,bottom+width*.121,'tin');
  target('zx-rf-study-tuner',former,.842,.763,.21,.25,bottom+width*.145);
  // The comparison is supported on a small matte pedestal, not fitted into
  // the Sinclair case or presented as the installed 8423 donor.
  B(.5,.5,.77,.68,width*.047,floor-width*.024,'black');
 }
 // Keep training targets visible/pickable but make trim and pins inert.
 batch(panel);panel.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return {plate,width,depth,center:new THREE.Vector3(0,top+can*.47,0),parts,
  cameraNormal:new THREE.Vector3(.19,1,-.37)};
}
