import * as THREE from './vendor/three.module.js';

// Visible bodies in the pinned 960 × 578 component-side frame.
// Entries are observation labels, not invented manufacturing refdes.
export const spectrumObservedSupport = [
 ['video-dip',184,246,25,79,'dip18'],
 ['centre-dip-ic25',447,224,34,69,'dip16'],
 ['centre-dip-ic24',493,222,28,69,'dip14'],
 ['centre-dip-ic23',556,224,29,69,'dip14'],
 ['power-coil',851,151,40,43,'coil'],
 ['power-socket',852,48,29,44,'socket'],
 ['video-transistor-left',119,177,15,15,'transistor'],
 ['video-transistor-right',153,179,17,18,'transistor'],
 ['video-transistor-centre',214,242,14,16,'transistor'],
 ['transistor-tr3',279,240,12,20,'transistor'],
 ['transistor-tr8',307,240,15,21,'transistor'],
 ['keyboard-header-kb1',202,316,68,17,'header'],
 ['large-oscillator-can',288,183,47,33,'crystal'],
 ['voltage-regulator-7805',845,102,28,36,'regulator'],
 ['converter-transistor-left',819,373,14,25,'transistor'],
 ['converter-transistor-right',844,374,15,24,'transistor'],
 ['converter-rectifier-left',744,391,24,12,'rectifier'],
 ['converter-rectifier-right',789,395,26,13,'rectifier'],
 ['speaker-circuit-package',723,453,24,8,'transistor'],
 ['capacitor-c80',725,500,55,14,'capacitor'],
 ['small-ceramic-at-rf',284,110,9,16,'ceramic'],
 ['axial-at-rf-edge',295,109,6,22,'axial'],
 ['tan-axial-near-rf',271,111,8,17,'axial'],
 ['tan-axial-left-column',131,186,17,8,'axial'],
];

export function addSpectrumObservedSupport({ width, depth, boardTop, parent, box, cylinder, mat, batch }) {
 const unit=Math.min(width,depth), group=new THREE.Group();
 group.name='spectrum-photo-support-components'; parent.add(group);
 group.userData.observedBodyCount=spectrumObservedSupport.length;
 const black=mat('#242523'), leg=mat('#c5c2b1',{metalness:.35,roughness:.47});
 const coil=mat('#5d4334',{roughness:.74}), tan=mat('#a68653'), ceramic=mat('#aa692d'), stripe=mat('#bd923f');
 const makeBox=(...args)=>box(...args,group);
 const makeCylinder=(...args)=>cylinder(...args,group);
 for(const [id,x,z,w,d,family] of spectrumObservedSupport){
  const px=(x/960-.5)*width, pz=(z/578-.5)*depth, bw=w*width/960, bd=d*depth/578;
  const tall=unit*(family.startsWith('dip')?.026:family==='regulator'?.016:.05);
  if(family.startsWith('dip')){
   const count=Number(family.slice(3))/2;
   makeBox(bw,tall,bd,px,boardTop+tall*.56,pz,black);
   for(const sign of [-1,1])for(let i=0;i<count;i++){
    makeBox(bw*.18,tall*.23,bd*.54/count,px+sign*bw*.53,boardTop+tall*.25,pz+((i+.5)/count-.5)*bd,leg);
   }
  }else if(family==='coil'){
   const rad=Math.min(bw,bd)*.42;
   makeBox(bw,tall*.24,bd,px,boardTop+tall*.12,pz,black);
   makeCylinder(rad,tall*.8,px,boardTop+tall*.58,pz,coil);
   makeCylinder(rad*.9,tall*.19,px,boardTop+tall,pz,black);
  }else if(family==='socket'){
   makeBox(bw,tall*.76,bd,px,boardTop+tall*.38,pz,black);
   makeCylinder(bw*.48,bd*.97,px,boardTop+tall*.62,pz,black).rotation.x=Math.PI/2;
  }else if(family==='header'){
   makeBox(bw,tall*.58,bd,px,boardTop+tall*.29,pz,black);
   for(let i=0;i<5;i++)makeBox(bw*.06,tall*.17,bd*.42,px+((i+.5)/5-.5)*bw*.82,boardTop+tall*.60,pz,leg);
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
   if(family==='capacitor'){
    for(const j of [-1,1])makeBox(length*.18,tall*.08,r*.12,px+length*.58,boardTop+tall*.13,pz+j*r*.48,leg);
   }else for(const j of [-1,1])lay(r*.17,length*.27,j*length*.59,leg);
  }
 }
 batch(group);
 group.traverse(object=>{if(object.isMesh)object.raycast=()=>{};});
 return group;
}
