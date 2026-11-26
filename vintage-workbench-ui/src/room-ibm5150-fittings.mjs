import * as THREE from './vendor/three.module.js';

// Optical centres from the original early planar. Image y increases leftward
// after installation; IBM numbers slots 1–5 from left when viewed from front.
export const ibmIsaSlots=[[204,349],[204,425],[204,501],[204,575],[204,652]];
export const ibmIsaWidthPx=260;
export const ibmIsaFingersPerSide=31;
export const ibmIsaContactSpan=.91*(ibmIsaFingersPerSide-1)/ibmIsaFingersPerSide;
export const ibmIsaHeight=.054;

/**
 * Approximate fitted 1981 planar connector and switch geometry, registered
 * to German's 16–64 KiB specimen. Socket contacts, levers and latches are
 * representative and must not be interpreted as a pinout or switch settings.
 */
export function addIbm5150Fittings({width,depth,boardTop,parent,box,cylinder,mat,batch}){
 const base=new THREE.Group();base.name='ibm5150-fittings';parent.add(base);
 const unit=Math.min(width,depth);
 const colors={cream:mat('#ded6bb'),dark:mat('#262722'),well:mat('#111411'),blue:mat('#728f9b'),
  brass:mat('#b69856',{roughness:.52,metalness:.37}),tin:mat('#b5b2a4',{roughness:.49,metalness:.49})};
 function group(name,u,v){
  const shell=new THREE.Group();shell.name='ibm5150-fitting-'+name;base.add(shell);
  shell.position.set((u-.5)*width,boardTop,(v-.5)*depth);
  const pieces=new THREE.Group();shell.add(pieces);
  return pieces;
 }
 function pinCount(pieces,count){pieces.parent.userData.contacts=count;}
 for(const [index,u] of [.123,.207].entries()){
  const c=group('power-'+(index+1),u,.043),w=width*.080,d=depth*.042,H=unit*.038;
  box(w,H*.24,d,0,H*.12,0,colors.cream,c);
  for(const z of [-1,1])box(w,H*.70,d*.16,0,H*.52,z*d*.43,colors.cream,c);
  for(let i=0;i<6;i++){
   const x=(i-2.5)*w/6;
   box(w*.08,H*.53,d*.25,x,H*.46,0,colors.brass,c);
   box(w*.08,H*.44,d*.63,x-w*.072,H*.40,0,colors.cream,c);
  }
  pinCount(c,6);batch(c);
 }
 for(const [index,v] of [.120,.340].entries()){
  const c=group('configuration-'+(index+1),.414,v),w=width*.065,d=depth*.055,H=unit*.034;
  box(w,H,d,0,H*.50,0,colors.blue,c);
  for(let i=0;i<8;i++){
   const x=(i-3.5)*w/8;
   box(w*.104,H*.10,d*.60,x,H*.99,0,colors.well,c);
   box(w*.082,H*.17,d*.42,x,H*1.09,0,colors.cream,c);
   for(const sign of [-1,1])box(w*.043,H*.20,d*.22,x,H*.15,sign*d*.55,colors.tin,c);
  }
  c.parent.userData.levers=8;batch(c);
 }
 for(const [id,v] of [['keyboard',.207],['cassette',.306]]){
  const c=group(id,.043,v),w=width*.062,d=depth*.085,H=unit*.071;
  box(w,H,d,0,H*.5,0,colors.dark,c);
  const disc=cylinder(H*.40,w*.040,-w*.510,H*.52,0,colors.tin,c);disc.rotation.z=Math.PI/2;
  const inlet=cylinder(H*.345,w*.041,-w*.535,H*.52,0,colors.well,c);inlet.rotation.z=Math.PI/2;
  for(let i=0;i<5;i++){
   const angle=(i/4)*Math.PI;
   const p=cylinder(H*.025,w*.020,-w*.565,H*.50+Math.sin(angle)*H*.21,Math.cos(angle)*H*.21,colors.tin,c);
   p.rotation.z=Math.PI/2;
  }
  pinCount(c,5);batch(c);
 }
 // The long 8087 footprint above the 8088 is fitted with an empty socket
 // on this donor. Keep it separate from the installed package inventory.
 const socket=group('coprocessor-socket',.174,.214),W=width*.159,D=depth*.059,h=unit*.014;
 box(W,h,D,0,h/2,0,colors.dark,socket);
 for(const sign of [-1,1]){
  box(W,h*.55,D*.12,0,h*1.25,sign*D*.40,colors.dark,socket);
  for(let i=0;i<20;i++)box(W*.022,h*.35,D*.13,((i+.5)/20-.5)*W*.91,h*1.17,sign*D*.30,colors.tin,socket);
 }
 socket.parent.userData.fittedChip=false;
 pinCount(socket,40);batch(socket);
 const speaker=group('speaker-header',.973,.808);
 box(unit*.018,unit*.012,depth*.047,0,unit*.006,0,colors.dark,speaker);
 for(let i=0;i<4;i++)box(unit*.020,unit*.015,depth*.003,unit*.009,unit*.012,(i-1.5)*depth*.010,colors.brass,speaker);
 pinCount(speaker,4);batch(speaker);
 base.traverse(item=>{if(item.isMesh)item.raycast=()=>{};});
 return base;
}
