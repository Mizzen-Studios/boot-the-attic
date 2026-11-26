import * as THREE from './vendor/three.module.js';

// Visible bodies in the pinned 960 × 578 component-side frame.
// Entries are observation labels, not invented manufacturing refdes.
export const spectrumObservedSupport = [
 ['video-dip',184,246,25,79,'dip18'],
 ['centre-dip-ic25',450,227,23,76,'dip16'],
 ['centre-dip-ic24',500,222,24,72,'dip14'],
 ['centre-dip-ic23',561,222,26,72,'dip14'],
 ['video-transistor-left',119,177,15,15,'transistor'],
 ['video-transistor-right',153,179,17,18,'transistor'],
 ['video-transistor-centre',214,242,14,16,'transistor'],
 ['transistor-tr3',279,240,12,20,'transistor'],
 ['transistor-tr8',307,240,15,21,'transistor'],
 ['small-can-at-rf',274,147,36,11,'crystal'],
 ['large-oscillator-can',288,183,47,33,'crystal'],
 ['voltage-regulator-7805',845,102,28,36,'regulator'],
 ['converter-transistor-left',819,373,14,25,'transistor'],
 ['converter-transistor-right',844,374,15,24,'transistor'],
 ['converter-rectifier-left',744,391,24,12,'rectifier'],
 ['converter-rectifier-right',789,395,26,13,'rectifier'],
 ['speaker-circuit-package',723,453,24,8,'transistor'],
 ['tan-axial-left-column',131,186,17,8,'axial'],
];

// The ends of the two visible rows, measured on the original donor in
// the 960 x 578 frame: [outer left x, outer right x, first z, last z].
// Intermediate pins retain the observed pitch; no hidden footprint is mapped.
const logicRows=Object.freeze({
 'video-dip':[165,207,204,281],
 'centre-dip-ic25':[436,466,194,259],
 'centre-dip-ic24':[487,516,193,251],
 'centre-dip-ic23':[545,577,193,252],
});

function addFormedLogicLeads({specimens,width,depth,boardTop,parent,mat}){
 const group=new THREE.Group();group.name='spectrum-logic-fitted-terminations';parent.add(group);
 const n=specimens.reduce((sum,row)=>sum+row[3]*2,0);
 group.userData={leadCount:n,approximate:true};
 // A slight knee and slant keep the package shoulder and tin foot joined.
 const shape=new THREE.Shape();
 [[0,.49],[.27,.49],[.77,.10],[1,.09],[1,.02],[.73,.02],[.23,.38],[0,.38]]
  .forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](x,y));
 shape.closePath();
 const profile=new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false});
 profile.translate(0,0,-.5);
 const pin=new THREE.InstancedMesh(profile,mat('#bcbab3',{metalness:.61,roughness:.38}),n);
 const foot=new THREE.InstancedMesh(new THREE.SphereGeometry(.5,10,6),mat('#b6ae95',{metalness:.53,roughness:.44}),n);
 pin.name='spectrum-logic-formed-leads';foot.name='spectrum-logic-solder-feet';
 const dummy=new THREE.Object3D(),scaleX=width/960,scaleZ=depth/578;
 let j=0;
 for(const [id,x,w,count,tall] of specimens){
  const [left,right,first,last]=logicRows[id];
  const pitch=(last-first)*scaleZ/(count-1);
  for(const [side,end] of [[-1,left],[1,right]])for(let i=0;i<count;i++){
   const shoulder=x+side*w*.44, run=side*(end-shoulder)*scaleX;
   const z=(first+i*(last-first)/(count-1)-289)*scaleZ;
   dummy.position.set((shoulder-480)*scaleX,boardTop,z);
   dummy.scale.set(run,tall,pitch*.47);dummy.rotation.y=side<0?Math.PI:0;
   dummy.updateMatrix();pin.setMatrixAt(j,dummy.matrix);
   dummy.position.x=(end-480)*scaleX;dummy.position.y=boardTop+tall*.025;
   dummy.scale.set(4.2*scaleX,tall*.066,pitch*.58);dummy.rotation.y=0;
   dummy.updateMatrix();foot.setMatrixAt(j++,dummy.matrix);
  }
 }
 for(const part of [pin,foot]){
  part.instanceMatrix.needsUpdate=true;
  part.computeBoundingSphere();
  part.raycast=()=>{};group.add(part);
 }
}

export function addSpectrumObservedSupport({ width, depth, boardTop, parent, box, cylinder, mat, batch }) {
 const unit=Math.min(width,depth), group=new THREE.Group();
 group.name='spectrum-photo-support-components'; parent.add(group);
 group.userData.observedBodyCount=spectrumObservedSupport.length;
 const black=mat('#242523'), leg=mat('#c5c2b1',{metalness:.35,roughness:.47});
 const tan=mat('#a68653'), ceramic=mat('#aa692d'), stripe=mat('#bd923f');
 const makeBox=(...args)=>box(...args,group);
 const makeCylinder=(...args)=>cylinder(...args,group);
 const specimens=[];
 for(const [id,x,z,w,d,family] of spectrumObservedSupport){
  const px=(x/960-.5)*width, pz=(z/578-.5)*depth, bw=w*width/960, bd=d*depth/578;
  const tall=unit*(family.startsWith('dip')?.026:family==='regulator'?.016:.05);
  if(family.startsWith('dip')){
   const count=Number(family.slice(3))/2;
   makeBox(bw,tall,bd,px,boardTop+tall*.56,pz,black);
   specimens.push([id,x,w,count,tall]);
  }else if(family==='crystal'||family==='regulator'){
   const tab=family==='regulator';
   makeBox(bw,tall*(tab?.32:.15),bd,px,boardTop+tall*.14,pz,leg);
   makeBox(bw*(tab?.66:.91),tall*.64,bd*.93,px,boardTop+tall*.52,pz,tab?black:leg);
   if(tab)for(let i=0;i<3;i++)makeBox(bw*.3,tall*.2,bd*.08,px+bw*.6,boardTop+tall*.16,pz+(i-1)*bd*.26,leg);
  }else if(family==='transistor'){
   makeBox(bw*.86,tall*.54,bd*.84,px,boardTop+tall*.38,pz,black);
   const rounded=makeCylinder(Math.min(bw,bd)*.43,tall*.38,px,boardTop+tall*.53,pz,black);
   rounded.scale.x=.8;
   for(let i=0;i<3;i++)makeBox(bw*.12,tall*.1,bd*.22,px+(i-1)*bw*.31,boardTop+tall*.13,pz+bd*.46,leg);
  }else{
   const longX=bw>=bd, length=Math.max(bw,bd),r=Math.min(bw,bd)*.42;
   const color=family==='axial'?tan:family==='ceramic'?ceramic:black;
   const lay=(radius,len,shift,material)=>{
    const rod=makeCylinder(radius,len,px+(longX?shift:0),boardTop+r*1.08,pz+(longX?0:shift),material);
    if(longX)rod.rotation.z=Math.PI/2;else rod.rotation.x=Math.PI/2;
   };
   lay(r,length,0,color);
   if(family==='rectifier'||family==='axial')lay(r*1.035,length*.13,length*.23,stripe);
   for(const j of [-1,1])lay(r*.17,length*.27,j*length*.59,leg);
  }
 }
 batch(group);
 addFormedLogicLeads({specimens,width,depth,boardTop,parent,mat});
 group.traverse(object=>{if(object.isMesh)object.raycast=()=>{};});
 return group;
}
