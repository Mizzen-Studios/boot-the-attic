import * as THREE from './vendor/three.module.js';

// Approximate body centres use the Sams CC7 RF module component face.
// Host-specific IC designators omitted from the body name.
export const RF_B_FIT = Object.freeze([
 ['L210','coil',607,350,122,160],['CR250','diode',517,456,34,104],
 ['R252','axial',549,491,38,110],['R251','axial',599,528,39,108],
 ['C251','disc',665,448,30,66],['C254','disc',682,555,68,32],
 ['LM3086','dip',543,619,84,239],['Q203','transistor',695,638,70,52],
 ['T250','transformer',484,781,99,95],['R253','axial',602,758,91,33],
 ['R250','axial',643,775,92,32],['R254','axial',690,783,92,33],
 ['C252','disc',643,946,37,68],['R255','axial',531,991,91,33],
 ['C250','disc',568,1026,67,32],['C255','disc',484,1039,67,36],
 ['C253','disc',603,1065,63,39],['terminal','terminal',679,1043,150,43],
].map(Object.freeze));

/** Shared-service module component face. No copper or exact fitted revision claim. */
export function buildAtariRfBView({parent,mesh,box,cylinder,mat,floor,mounted=false}){
 const width=.40,depth=width*335/834,thickness=.008,top=floor+.034;
 const px=y=>(y-293)*width/834-width/2;
 const pz=x=>depth/2-(x-400)*depth/335;
 const start=[400,293],outline=[start,[735,294],[727,1127],[401,1125],[402,900],[571,900],[582,895],[582,884],[573,879],[402,879]];
 const shape=new THREE.Shape();
 for(const [i,[x,y]] of outline.entries())shape[i?'lineTo':'moveTo'](px(y),-pz(x));
 shape.closePath();
 const hole=new THREE.Path();hole.absarc(px(396),-pz(707),.0025,0,Math.PI*2,true);shape.holes.push(hole);
 const substrate=mat('#857650',{roughness:.76}),core=mat('#212223',{roughness:.60});
 const wire=mat('#bdb9aa',{roughness:.42,metalness:.54}),disc=mat('#916538',{roughness:.58});
 const resistor=mat('#d1b387',{roughness:.61}),bands=mat('#845936',{roughness:.61}),copper=mat('#a97746',{metalness:.4,roughness:.6});
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:12}),substrate,0,top-thickness,0,parent);
 plate.rotation.x=-Math.PI/2;plate.name=mounted?'atari-ca012174-installed-pcb':'teardown-pcb';plate.userData.photoAspect=width/depth;
 parent.name=mounted?'atari-ca012174-mounted-cutaway':'atari-ca012174-detached-component-view';
 const props=new THREE.Group();props.name='atari-ca012174-fitted-components';parent.add(props);
 for(const [id,kind,u,v,spanW,spanD] of RF_B_FIT){
  const part=new THREE.Group();part.name='atari-ca012174-'+id;props.add(part);part.position.set(px(v),top,pz(u));
  const w=spanW*width/834,d=spanD*depth/335;
  const block=(w,h,d,x,y,z,m)=>box(w,h,d,x,y,z,m,part);
  const round=(r,h,x,y,z,m)=>cylinder(r,h,x,y,z,m,part);
  if(kind==='axial'||kind==='diode'){
   const length=Math.max(w,d),r=Math.min(w,d)*.50;
   if(w>=d)part.rotation.y=Math.PI/2;
   const cross=(r,length,y,z,m)=>{const piece=round(r,length,0,y,z,m);piece.rotation.x=Math.PI/2;return piece};
   cross(r,length*.65,r+.001,0,kind==='diode'?core:resistor);
   for(const sign of [-1,1]){
    cross(.001,length*.23,r+.001,sign*length*.39,wire);
    round(.001,r+.001,0,(r+.001)*.50,sign*length*.5,wire);
   }
   cross(r*1.01,length*.07,r+.001,length*.20,kind==='diode'?wire:bands);
  }else if(kind==='disc'){
   const r=Math.max(w,d)*.42;
   if(w<d)part.rotation.y=Math.PI/2;
   for(const sign of [-1,1])round(.001,r*.9,sign*r*.43,r*.45,0,wire);
   round(r*.96,.004,0,r*.88,0,disc).rotation.x=Math.PI/2;
  }else if(kind==='dip'){
   block(w,.011,d,0,.008,0,core);
   for(const bank of [-1,1])for(let i=0;i<7;i++){
    const z=(i-3)*d*.142;
    block(.008,.0015,.003,bank*w*.52,.005,z,wire);
    block(.0015,.005,.003,bank*(w*.52+.003),.0025,z,wire);
   }
  }else if(kind==='coil'){
   const r=Math.min(w,d)*.47;
   round(r,.008,0,.004,0,core);
   round(r*.83,.017,0,.014,0,copper);
   round(r*.49,.006,0,.023,0,core);
   block(r*.50,.0015,.002,0,.026,0,wire);
  }else if(kind==='transformer'){
   block(w,.009,d,0,.0045,0,core);
   round(Math.min(w,d)*.33,.013,0,.013,0,copper);
   block(w*.76,.005,d*.73,0,.020,0,core);
  }else if(kind==='transistor'){
   round(Math.min(w,d)*.48,.013,0,.008,0,core);
   for(let j=-1;j<=1;j++)round(.001,.004,0,.002,j*.003,wire);
  }else{
   block(w,.010,d,0,.005,0,core);
   for(let i=0;i<5;i++)block(.003,.002,.018,(i-2)*w*.18,.005,-d*.5,wire);
  }
 }
 props.traverse(piece=>{if(piece.isMesh)piece.raycast=()=>{}});
 return {plate,width,depth,top};
}
