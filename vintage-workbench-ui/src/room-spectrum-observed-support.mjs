import * as THREE from './vendor/three.module.js';

// Visible support bodies in the pinned 960 × 578 component-side frame.
// Positions and package families are optical, not a production BOM.
export const spectrumObservedSupport = [
 ['left-dip',184,246,25,79,'dip16'],
 ['centre-dip-1',447,224,34,69,'dip16'],
 ['centre-dip-2',493,222,28,69,'dip16'],
 ['centre-dip-3',554,224,29,69,'dip16'],
 ['memory-support-1',532,340,23,75,'dip16'],
 ['memory-support-2',568,341,23,73,'dip16'],
 ['memory-support-3',609,342,24,78,'dip16'],
 ['memory-support-4',647,342,24,78,'dip16'],
 ['power-coil',851,151,40,43,'coil'],
 ['power-socket',852,48,29,44,'socket'],
];

export function addSpectrumObservedSupport({ width, depth, boardTop, parent, box, cylinder, mat, batch }) {
 const unit=Math.min(width,depth), group=new THREE.Group();
 group.name='spectrum-photo-support-components'; parent.add(group);
 group.userData.observedBodyCount=spectrumObservedSupport.length;
 const black=mat('#242523'), leg=mat('#c5c2b1',{metalness:.35,roughness:.47});
 const coil=mat('#5d4334',{roughness:.74});
 for(const [id,x,z,w,d,family] of spectrumObservedSupport){
  const px=(x/960-.5)*width, pz=(z/578-.5)*depth, bw=w*width/960, bd=d*depth/578;
  const tall=unit*(family==='dip16'?.026:.062);
  if(family==='dip16'){
   box(bw,tall,bd,px,boardTop+tall*.56,pz,black,group);
   for(const sign of [-1,1])for(let i=0;i<8;i++){
    box(bw*.18,tall*.23,bd*.062,px+sign*bw*.53,boardTop+tall*.25,pz+((i+.5)/8-.5)*bd,leg,group);
   }
  }else if(family==='coil'){
   const rad=Math.min(bw,bd)*.42;
   box(bw,tall*.24,bd,px,boardTop+tall*.12,pz,black,group);
   cylinder(rad,tall*.8,px,boardTop+tall*.58,pz,coil,group);
   cylinder(rad*.9,tall*.19,px,boardTop+tall,pz,black,group);
  }else{
   box(bw,tall*.76,bd,px,boardTop+tall*.38,pz,black,group);
   const barrel=cylinder(bw*.48,bd*.97,px,boardTop+tall*.62,pz,black,group);
   barrel.rotation.x=Math.PI/2;
  }
 }
 batch(group);
 group.traverse(object=>{if(object.isMesh)object.raycast=()=>{};});
 return group;
}
