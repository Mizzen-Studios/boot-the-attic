import * as THREE from './vendor/three.module.js';
import {addIbm5150DonorPassives,tagIbm5150Component} from './room-ibm5150-donor-passives.mjs';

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
export const ibmIsaSlotUv=index=>[ibmIsaSlots[index][0]/960,ibmIsaSlots[index][1]/687];

export function addIbm5150Fittings({width,depth,boardTop,parent,box,cylinder,mat,batch,teardownChips}){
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
 // Optional caller-supplied Map; otherwise one is created and exposed on
 // base.userData.teardownChips. Shared with the donor passives module.
 const chips=teardownChips??new Map();
 base.userData.teardownChips=chips;
 const floor=unit*.006;
 function tag(pieces,name,label,info,size,center){
  tagIbm5150Component(chips,pieces.parent,{key:'ibm5150-fitting-'+name,label,info,size,center,floor});
 }
 for(const [index,u] of [.123,.207].entries()){
  const c=group('power-'+(index+1),u,.043),w=width*.080,d=depth*.042,H=unit*.038;
  box(w,H*.24,d,0,H*.12,0,colors.cream,c);
  for(const z of [-1,1])box(w,H*.70,d*.16,0,H*.52,z*d*.43,colors.cream,c);
  for(let i=0;i<6;i++){
   const x=(i-2.5)*w/6;
   box(w*.08,H*.53,d*.25,x,H*.46,0,colors.brass,c);
   box(w*.08,H*.44,d*.63,x-w*.072,H*.40,0,colors.cream,c);
  }
  pinCount(c,6);
  tag(c,'power-'+(index+1),'Power connector '+(index+1),
   'Six-contact connector that brings DC power from the power supply to the system board (IBM 5150 Technical Reference, Aug 1981). Contacts are representative, not a pinout.',
   // tagIbm5150Component enlarges every dimension by 1.1, so divide it out of
   // the width: the pick box matches the housing and neighbours 0.084 apart
   // (housing 0.080 wide) cannot overlap. Height and depth keep their clearance.
   [w/1.1,H*.9,d*1.0]);
  batch(c);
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
  c.parent.userData.levers=8;
  tag(c,'configuration-'+(index+1),'Configuration DIP switch bank '+(index+1),
   'A bank of eight switches whose positions describe the memory and adapter configuration of the original 5150 board, so software can learn what is installed (IBM 5150 Technical Reference, Aug 1981). Lever positions here are representative, not real settings.',
   [w,H*1.2,d*1.32],[0,H*.6,0]);
  batch(c);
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
  pinCount(c,5);
  tag(c,id,id==='keyboard'?'Keyboard jack':'Cassette jack',
   id==='keyboard'?
    'Round jack where the keyboard cable plugs into the system board, so keystrokes reach the computer. Five representative contacts; not a pinout.':
    'Round jack for the cassette recorder cable, carrying program data as audio to and from tape. Five representative contacts; not a pinout.',
   [w*1.17,H,d],[-w*.085,H*.5,0]);
  batch(c);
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
 pinCount(socket,40);
 tag(socket,'coprocessor-socket','Coprocessor socket (empty)',
  'Forty-contact socket footprint above the 8088 that accepts an optional 8087 numeric coprocessor to speed up floating-point maths. No chip is fitted on this donor board.',
  [W,h*1.6,D],[0,h*.8,0]);
 batch(socket);
 const speaker=group('speaker-header',.973,.808);
 box(unit*.018,unit*.012,depth*.047,0,unit*.006,0,colors.dark,speaker);
 for(let i=0;i<4;i++)box(unit*.020,unit*.015,depth*.003,unit*.009,unit*.012,(i-1.5)*depth*.010,colors.brass,speaker);
 pinCount(speaker,4);
 tag(speaker,'speaker-header','Speaker header',
  'Header that routes the board\u2019s audio output to the internal speaker. Four contacts, representative only.',
  [unit*.028,unit*.02,depth*.047],[unit*.005,unit*.01,0]);
 batch(speaker);
 // German's early planar. Centres use the full 1400 × 1002 registered
 // photo frame; no contours are reused as electrical routing.
 const donor=(name,x,y)=>group(name,x/1400,y/1002);
 {
  const p4=donor('cassette-p4',1347,468);
  const pitch=width*.0115,h=unit*.017;
  box(pitch*1.8,h*.25,pitch*1.92,0,h*.125,0,colors.dark,p4);
  for(const x of [-.5,.5])for(const z of [-.5,.5]) {
   const pin=box(pitch*.16,h,pitch*.16,x*pitch,h*.60,z*pitch,colors.brass,p4);
   pin.name='ibm-p4-post';
  }
  const cap=mat('#225d9c',{roughness:.72});
  const shunt=box(pitch*1.8,h*.76,pitch*.81,0,h*.84,pitch*.50,cap,p4);
  shunt.name='ibm-p4-fitted-shunt';
  box(pitch,unit*.0005,pitch*.30,0,h*1.23,pitch*.50,colors.well,p4);
  pinCount(p4,4);
  tag(p4,'cassette-p4','Cassette header P4 (jumper)',
   'A header with a removable shunt that bridges two posts to select a board option. Four posts, with a blue shunt fitted across one pair as seen on German\u2019s planar. Which circuit the shunt selects is not modelled.',
   [pitch*1.8,h*1.25,pitch*1.92]);
  batch(p4);
 }
 {
  const tuner=donor('clock-trimmer-t1',402,73);
  const r=width*.022,h=unit*.014,porcelain=mat('#d1c9ad',{roughness:.8});
  box(r*2.35,h*.39,r*1.65,r*.13,h*.195,0,porcelain,tuner);
  for(const z of [-.81,.81])box(r*.55,h*.22,r*.38,0,h*.13,r*z,colors.tin,tuner);
  const screw=cylinder(r,h,0,h*.87,0,colors.brass,tuner);
  screw.name='ibm-t1-adjustment';
  cylinder(r*.69,h*.14,0,h*1.44,0,colors.tin,tuner);
  const recess=box(r*1.13,h*.03,r*.20,0,h*1.52,0,colors.well,tuner);
  recess.rotation.y=-.56;
  tag(tuner,'clock-trimmer-t1','Clock trimmer T1',
   'An adjustable trimmer: turning its screw changes a component value to fine-tune the timing circuit it is named for in this model. It sits on a porcelain base with a slotted screw head. Its setting is not modelled.',
   [r*2.35,h*1.55,r*2],[r*.13,h*.775,0]);
  batch(tuner);
 }
 {
  const relay=donor('cassette-motor-relay',66,434);
  const w=width*.034,d=depth*.097,h=unit*.030;
  const housing=mat('#d1b982',{roughness:.37,transparent:true,opacity:.47,depthWrite:false});
  const metal=mat('#947c58',{roughness:.64,metalness:.34});
  box(w,h*.23,d,0,h*.115,0,colors.cream,relay).name='ibm-relay-base';
  for(const x of [-1,1])box(w*.12,h*.49,d*.79,x*w*.30,h*.53,0,colors.brass,relay);
  box(w*.24,h*.34,d*.45,0,h*.42,0,metal,relay);
  box(w,h*.82,d,0,h*.64,0,housing,relay).name='ibm-relay-clear-cover';
  tag(relay,'cassette-motor-relay','Cassette motor relay',
   'An electrically operated switch that lets software start and stop the cassette tape transport. It has a clear cover over its contacts. Coil and contact wiring are not modelled.',
   [w,h*1.05,d]);
  // Do not merge the transparent cover into opaque details.
 }
 {
  const delay=donor('delay-pe21199',1277,285);
  const w=width*.066,d=depth*.049,h=unit*.023;
  const packageBody=box(w,h,d,0,h*.5,0,colors.dark,delay);
  packageBody.name='ibm-pe21199-package';
  delay.parent.userData.marking='PE-21199 · 100 ns';
  delay.parent.userData.totalDelayNs=100;
  // The donor confirms the package outline and marking, not every contact.
  // Omit indistinct lead positions instead of fitting a full generic DIP.
  tag(delay,'delay-pe21199','Delay line PE-21199',
   'A delay line passes a signal on after a fixed wait, here 100 ns total per the PE-21199 marking. Only the outline and marking come from the donor photo; individual leads and the circuit it serves are not modelled.',
   [w,h,d]);
  batch(delay);
 }
 // Each expansion connector is one entry. Its 62 contacts (31 per side) are
 // grouped under it; no individual pin or trace is registered. Invisible
 // proxy only: the connector's visible geometry is built elsewhere.
 // Slot number counts from the left as seen from the front: the comment above
 // says image y increases leftward, so array index 4 is slot 1.
 {
  for(const index of ibmIsaSlots.keys()){
   const number=ibmIsaSlots.length-index,[u,v]=ibmIsaSlotUv(index);
   const slot=group('isa-connector-'+number,u,v);
   pinCount(slot,ibmIsaFingersPerSide*2);
   // Visible size matches the rendered slots: width ibmIsaWidthPx*width/960,
   // depth 31*depth/687, height unit*ibmIsaHeight. tagIbm5150Component
   // enlarges every size by 1.1, so each dimension is divided by 1.1 first.
   const W=ibmIsaWidthPx*width/960,D=ibmIsaFingersPerSide*depth/687,H=unit*ibmIsaHeight;
   tag(slot,'isa-connector-'+number,'Expansion slot '+number,
    'Card-edge connector where an adapter card plugs in, slot '+number+' of '+ibmIsaSlots.length+'. Its contacts carry address, data, control and power from the system board to the expansion adapter (IBM 5150 Technical Reference, Aug 1981). '+
    ibmIsaFingersPerSide*2+' contacts ('+ibmIsaFingersPerSide+' per side) are grouped as one connector; individual pins and signals are not modelled.',
    [W/1.1,H/1.1,D/1.1],[0,H/2,0]);
  }
 }
 addIbm5150DonorPassives({width,depth,boardTop,parent:base,mat,box,cylinder,batch,teardownChips:chips});
 base.traverse(item=>{if(item.isMesh&&!item.userData.teardownProxy)item.raycast=()=>{};});
 return base;
}
