import * as THREE from './vendor/three.module.js';
import {buildNesAlpsRF} from './room-nes-rf-optical.mjs';
import { nesCpu07Crop,nesCpu07Donor,nesCpu07Components,nesCpu07PassiveTerminalPairs,nesCpu07OscillatorFittings } from './nes-cpu07-component-data.mjs';

const chipCodes={U1:'ram',U4:'vram',U5:'ppu',U6:'cpu',P1:'cart',P2:'expansion'};
const passiveFamilies=new Set(['resistor','choke','ceramic','disc','electrolytic','axial-cap','ferrite','trimmer','crystal-blue','resonator','array','array-blue','transistor']);
// Names for the component `type` values used below. They describe the rendered
// package only; no value, part number or net is implied.
const discreteTypeLabels=Object.freeze({
 dip:'DIP package',slot:'slot connector',expansion:'expansion connector',rf:'RF modulator',
 socket:'socket',power:'power connector',array:'array package','array-blue':'array package (blue)',
 transistor:'transistor',resonator:'resonator',trimmer:'trimmer',disc:'ceramic disc',ceramic:'ceramic body',
 resistor:'resistor',choke:'choke',ferrite:'ferrite',electrolytic:'electrolytic capacitor',
 'axial-cap':'axial capacitor','crystal-blue':'crystal (blue sleeve)',
});
// What each package type does in general. Used for parts whose ref is not in
// `nesCpu07PartGuide`. No value, part number, circuit or net is implied.
const discreteTypeTeach=Object.freeze({
 dip:'An integrated circuit in a dual in-line package: one chip that packs many logic, memory or processing functions into a single part.',
 slot:'A card-edge socket that joins a plug-in board or cartridge to the console board.',
 expansion:'A connector that brings board signals out to an add-on device.',
 rf:'An RF modulator: it turns the console video and audio into a radio-frequency signal that a TV can tune to.',
 socket:'A socket that holds a part or plug so it can be removed without soldering.',
 power:'A connector that brings supply power onto the board.',
 array:'A multi-pin package holding several small parts, commonly a resistor network.',
 'array-blue':'A multi-pin package holding several small parts, commonly a resistor network.',
 transistor:'A transistor: a small semiconductor switch or amplifier controlled by one of its leads.',
 resonator:'A ceramic resonator: a vibrating element that sets the frequency of a clock or oscillator.',
 trimmer:'A trimmer: an adjustable part whose setting is tuned once, at assembly or service.',
 disc:'A ceramic disc part, commonly a small capacitor that smooths supply noise or couples signals.',
 ceramic:'A ceramic-bodied part, commonly a small capacitor that smooths supply noise or couples signals.',
 resistor:'A resistor: it limits current or sets a voltage by resisting current flow.',
 choke:'A choke: a coil that lets steady current through and resists fast changes, used to filter noise.',
 ferrite:'A ferrite bead: it damps high-frequency noise on a lead.',
 electrolytic:'An electrolytic capacitor: it stores a large amount of charge to steady a supply or couple low-frequency signals.',
 'axial-cap':'An axial-lead capacitor: it stores charge to smooth a supply or pass signals between stages.',
 'crystal-blue':'A crystal in a blue sleeve: a quartz element that vibrates at one fixed frequency to time a circuit.',
});

// Parts identified from the NES-CPU-07 revision map and the traced schematic
// named below. Each entry says what the device type does. A bus role or net is
// stated only where the cited documents were checked; otherwise `note` says it
// is unconfirmed.
const nesCpu07Source='Ref and part type follow the NES-CPU-07 revision map (boardmaps.silvestron.com/nintendo-entertainment-system/NES-CPU-07) and the schenkzoola traced NES schematic (github.com/schenkzoola/NES); they were not re-checked against this photo.';
const nesCpu07PartGuide=Object.freeze({
 U2:{title:'74LS373 octal transparent latch',
  does:'Stores eight bits at once: while its enable input is high the outputs follow the inputs, and when enable falls the outputs hold the last value, so a bus value that is about to change stays stable for the next chip.',
  note:'Which bus it latches is not confirmed here.'},
 U3:{title:'74LS139 dual 2-to-4 decoder',
  does:'Turns a two-bit input code into one active-low output out of four, which is how a few address bits select one memory or device region at a time.',
  note:'Which address regions it selects is not confirmed here.'},
 U7:{title:'MN74HC368 tri-state inverting buffer',
  does:'Puts inverted copies of its inputs onto a shared line only while enabled; when disabled its outputs float, so other parts can use that line.',
  note:'Use in the controller read interface is the expected family role but is not confirmed for this ref here.'},
 U8:{title:'MN74HC368 tri-state inverting buffer',
  does:'Puts inverted copies of its inputs onto a shared line only while enabled; when disabled its outputs float, so other parts can use that line.',
  note:'Use in the controller read interface is the expected family role but is not confirmed for this ref here.'},
 U9:{title:'74HCU04 hex inverter',
  does:'Flips each of its six inputs to the opposite logic level. The unbuffered U type is the kind often paired with a crystal to build an oscillator.',
  note:'Whether this unit forms the oscillator is not verified here.'},
 U10:{title:'3193A CIC lockout chip',
  does:'Checks the cartridge: it exchanges a code with a matching chip in the game, and if the two disagree it keeps the console in reset so the game does not run.',
  note:'Its pin connections are not identified here.'},
 X1:{title:'21.47727 MHz master crystal',
  does:'Sets the console master timing: this quartz crystal vibrates at 21.47727 MHz and the CPU and picture-chip clocks are divided down from it.',
  note:'The exact oscillator circuit around it is not traced here.'},
});

/** Photo-centred approximate package envelopes; not PCB drill or seating geometry.
 *
 * Returns the existing `Map` of named chips (`id -> {body,backing}`). With the
 * optional `discreteParts` (true, or a function called as `(id,record)`), the Map
 * also carries `chips.discrete`: a Map of `{body,backing,label,info,ref,type}` for
 * every unnamed part, keyed by `body.userData.teardownChip`. `body` is an
 * invisible-material pick proxy in an unbatched group; visible meshes stay batched.
 */
export function buildNesCpu07Components({width,depth,boardTop,parent,mesh,box,cylinder,mat,materials,batch,discreteParts}){
 const [cw,ch,vw,vh]=nesCpu07Crop,[iw,ih,sha]=nesCpu07Donor;
 const sx=width*cw/(vw*iw),sz=depth*ch/(vh*ih),h=Math.min(width,depth);
 const pin=mat('#c4ba9e',{metalness:.62,roughness:.36}),padGold=mat('#b89450',{metalness:.52,roughness:.40});
 const black=mat('#262726'),cream=mat('#ddd3b9'),blue=mat('#2776a4'),coil=mat('#4a8c47');
 const rfMetal=mat('#9a968b',{metalness:.57,roughness:.51}),tan=mat('#c98942'),bodyTan=mat('#c9a574');
 const glass=mat('#ac5c43',{roughness:.33}),silver=mat('#c0b9a6',{metalness:.69,roughness:.37});
 const group=new THREE.Group();group.name='nes-cpu07-fitted-components';
 group.userData.donorSha256=sha;group.userData.inventoryCount=nesCpu07Components.length;parent.add(group);
 const hitMaterial=mat('#000000',{visible:false});
 const passives=new THREE.Group();passives.name='teardown-passive-components';group.add(passives);
 const details=new THREE.Group();details.name='nes-cpu07-component-detail';group.add(details);
 const measured=new THREE.Group();measured.name='nes-cpu07-photo-registered-passive-fittings';group.add(measured);
 function lead(ref,role,index,points,radius){
  const line=new THREE.CatmullRomCurve3(points.map(([px,py,height])=>new THREE.Vector3(
   (px*sx)-width/2,boardTop+height,(py*sz)-depth/2)));
  const fitting=mesh(new THREE.TubeGeometry(line,12,radius,6,false),silver,0,0,0,measured);
  fitting.name='nes-cpu07-'+ref+'-'+role+'-'+index;
  fitting.userData.readFromDonor={ref,role,points:points.map(([px,py])=>[px,py])};
  fitting.raycast=()=>{};
  return fitting;
 }
 // Each body retains a distinct identity; anonymous leads and casing inserts
 // are batched across the board by the room renderer rather than adding a
 // draw call for each of the original package pins.
 const chips=new Map();
 const discrete=discreteParts?new Map():null;
 let picks=null,outlineMaterial=null;
 if(discrete){
  picks=new THREE.Group();picks.name='nes-cpu07-discrete-pick-proxies';group.add(picks);
  outlineMaterial=new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false});
  materials.add(outlineMaterial);
 }
 const registerDiscrete=(ref,type,pinCount,x,z,w,d,top)=>{
  const base='nes-cpu07-part-'+String(ref).toLowerCase().replace(/[^a-z0-9]+/g,'-');
  let partId=base;
  for(let i=2;discrete.has(partId);i++)partId=base+'-'+i;
  const pickH=(type==='disc'||type==='ceramic'?top*1.2:top*1.15)+h*.002;
  const body=box(w,pickH,d,x,boardTop+pickH/2,z,hitMaterial,picks);
  body.name='teardown-region-'+partId;body.userData.teardownChip=partId;body.castShadow=body.receiveShadow=false;
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
   [-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>new THREE.Vector3(
    x+a*w*.52,boardTop+pickH+h*.016,z+b*d*.52))),outlineMaterial);
  backing.visible=false;backing.raycast=()=>{};picks.add(backing);
  const guide=Object.hasOwn(nesCpu07PartGuide,ref)?nesCpu07PartGuide[ref]:null;
  const kind=guide?guide.title:ref==='X1'?'crystal':discreteTypeLabels[type]||type;
  const label=ref+' '+kind+(pinCount>2?', '+pinCount+' pins':'');
  const placed='Placed from the CPU07 donor photo; the envelope is approximate.';
  const record={body,backing,label,
   info:guide?guide.does+' '+guide.note+' '+nesCpu07Source+' '+placed
    :(discreteTypeTeach[type]||'A fitted part.')+' Its circuit, value, part number and nets are not identified. '+placed,
   ref,type};
  discrete.set(partId,record);
  if(typeof discreteParts==='function')discreteParts(partId,record);
 };
 const smallSphere=new THREE.SphereGeometry(.5,12,7);
 for(const [ref,type,px,py,pw,pd,pinCount] of nesCpu07Components){
  const x=px*sx-width/2,z=py*sz-depth/2,w=pw*sx,d=pd*sz,longX=w>=d;
  let body,top;
  const at=(dx,dy,dz)=>[x+dx,boardTop+dy,z+dz];
  const id=chipCodes[ref];
  let bodyParent=passiveFamilies.has(type)?passives:group,fittings=details;
  if(id){
   bodyParent=new THREE.Group();
   bodyParent.userData.teardownChip=id;group.add(bodyParent);
   fittings=new THREE.Group();bodyParent.add(fittings);
  }
  const b=(bw,bh,bd,dx,dy,dz,material,parts=fittings)=>box(bw,bh,bd,...at(dx,dy,dz),material,parts);
  const c=(radius,length,dx,dy,dz,material,parts=fittings)=>cylinder(radius,length,...at(dx,dy,dz),material,parts);
  const align=(n)=>{if(longX)n.rotation.z=Math.PI/2;else n.rotation.x=Math.PI/2;return n;};
  if(type==='dip'){
   top=h*.037;
   body=b(w,top,d,0,top*.65,0,black,bodyParent);
   for(const side of [-1,1])for(let j=0;j<pinCount/2;j++)
    b(w/pinCount*.98,h*.005,d*.17,w*((j+.5)/(pinCount/2)-.5)*.94,h*.003,side*d*.52,pin);
   c(d*.11,h*.001,-w*.39,top*1.15,0,pin);
  }else if(type==='slot'||type==='expansion'){
   top=h*(type==='slot'?.08:.055);
   body=b(w,top*.23,d,0,top*.115,0,black,bodyParent);
   if(type==='expansion')b(w*1.04,top*.48,d*1.07,0,top*.24,0,rfMetal);
   for(const s of [-1,1]){
    b(w,top,d*.16,0,top*.5,s*d*.43,black);
    b(w*.028,top,d, s*w*.485,top*.5,0,black);
    for(let j=0;j<pinCount/2;j++) b(w/pinCount*.85,top*.13,d*.22,
     w*((j+.5)/(pinCount/2)-.5)*.88,top*.27,s*d*.16,padGold);
   }
  }else if(type==='rf'){
   top=h*.079;
   const module=new THREE.Group();module.position.set(x,0,z);bodyParent.add(module);
   ({plate:body}=buildNesAlpsRF({parent:module,mesh,box,mat,width:w*.82,depth:d*.86,bottom:boardTop}));
  }else if(type==='socket'||type==='power'){
   top=h*.057;
   const color=type==='power'?blue:cream;
   body=b(w,top*.20,d,0,top*.10,0,color,bodyParent);
   for(const s of [-1,1]){
    b(w,top,d*.13,0,top*.5,s*d*.435,color);
    b(w*.14,top,d*.75,s*w*.43,top*.5,0,color);
   }
   for(let j=0;j<pinCount;j++){
    const k=(j+.5)/pinCount-.5;
    b(longX?w/pinCount*.16:w*.33,top*.42,longX?d*.33:d/pinCount*.17,
      longX?k*w*.77:0,top*.44,longX?0:k*d*.77,pin);
   }
  }else if(type==='array'||type==='array-blue'||type==='transistor'||type==='resonator'){
   top=h*(type==='transistor'?.023:type==='resonator'?.031:.037);
   const color=type==='resonator'?cream:type==='array-blue'?blue:black;
   body=b(w,top,d,0,top*.6,0,color,bodyParent);
   for(let j=0;j<pinCount;j++){
    const k=(j+.5)/pinCount-.5;
    b(longX?w/pinCount*.46:w*.25,h*.005,longX?d*.36:d/pinCount*.46,
      longX?k*w*.85:w*.17,h*.003,longX?d*.51:k*d*.85,pin);
   }
  }else if(ref==='X1'){
   // Both leads leave the left end of the can. The separate bright wire
   // passes over the blue sleeve and returns into the board at both ends.
   const radius=d*.447,centre=radius+h*.008;
   top=centre+radius;
   body=align(c(radius,w*.96,0,centre,0,blue,bodyParent));
   align(c(radius*.887,h*.003,w*.47,centre,0,silver));
   align(c(radius*.85,h*.003,-w*.47,centre,0,cream));
   nesCpu07OscillatorFittings.terminals.forEach(([ax,ay],i)=>{
    lead('X1','terminal',i,[[ax,ay,.0005],[ax+6,ay,centre*.83],[px-pw*.477,ay,centre*.89]],h*.0021);
   });
   const [[ax,ay],[bx,by]]=nesCpu07OscillatorFittings.strapAnchors;
   lead('X1','strap',0,[[ax,ay,.00055],[ax,py-pd*.39,centre+radius*.60],
    [(ax+bx)/2,py,top+h*.002],[bx,py+pd*.39,centre+radius*.60],[bx,by,.00055]],h*.0023);
  }else if(type==='trimmer'){
   top=h*.032;
   body=c(Math.min(w,d)*.5,top,0,top*.5,0,coil,bodyParent);
   c(Math.min(w,d)*.19,h*.003,0,top,0,padGold);b(w*.28,h*.002,d*.035,0,top+h*.002,0,black);
  }else if(type==='disc'||type==='ceramic'){
   top=Math.min(h*.054,Math.max(w,d)*.87);
   body=mesh(smallSphere.clone(),tan,...at(0,top*.69,0),bodyParent);
   body.scale.set(w,top,d);
   for(const s of [-1,1])c(h*.0019,top*.48,longX?s*w*.30:0,top*.24,longX?0:s*d*.30,pin);
  }else{
   const radius=Math.min(w,d)*.49,len=Math.max(w,d);
   top=radius*2+h*.009;
   const colour=type==='electrolytic'||type==='crystal-blue'?blue:type==='choke'?coil:
     type==='ferrite'?black:type==='axial-cap'?glass:bodyTan;
   const centre=radius+h*.009;
   body=align(c(radius,len,0,centre,0,colour,bodyParent));
   if(type==='electrolytic'||type==='crystal-blue')for(const s of [-1,1])
    align(c(radius*.90,h*.002,longX?s*len*.485:0,centre,longX?0:s*len*.485,silver));
   const fitted=nesCpu07PassiveTerminalPairs[ref];
   if(fitted)fitted.forEach(([tx,ty],i)=>{
    const side=i===0?-1:1;
    const bx=longX?px+side*pw*.485:px,bz=longX?py:py+side*pd*.485;
    lead(ref,'terminal',i,[[tx,ty,.00055],[.64*tx+.36*bx,.64*ty+.36*bz,centre*.84],[bx,bz,centre]],h*.002);
   });
   else for(const s of [-1,1]){
    if(type==='electrolytic')c(h*.0024,centre*.68,longX?len*.38:s*w*.18,centre*.34,longX?s*d*.18:len*.38,pin);
    else align(c(h*.0025,len*.23,longX?s*len*.59:0,centre,longX?0:s*len*.59,pin));
   }
  }
  body.name='nes-cpu07-fitted-'+ref;body.userData.nesCpu07={ref,type,centre:[px,py]};
  if(id){
   body.name='teardown-chip-'+id;body.userData.teardownChip=id;
   const target=b(w*.94,h*.002,d*.92,0,top+h*.008,0,hitMaterial,bodyParent);
   target.name='teardown-region-'+id;target.userData.teardownChip=id;target.castShadow=target.receiveShadow=false;
   const line=new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false});
   materials.add(line);
   const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
    [-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>new THREE.Vector3(
      x+a*w*.51,boardTop+top+h*.016,z+b*d*.51))),line);
   backing.visible=false;backing.raycast=()=>{};group.add(backing);
   chips.set(id,{body,backing});
   batch(fittings);
  }else if(discrete)registerDiscrete(ref,type,pinCount,x,z,w,d,top);
 }
 // Keep body mesh names and picks alive; batch housings, pins and inserts only.
 batch(details);
 batch(measured);
 measured.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 if(discrete)chips.discrete=discrete;
 return chips;
}
