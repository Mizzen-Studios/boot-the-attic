import * as THREE from './vendor/three.module.js';
import {addIbmIsaCardEdge,decodeVisibleCopper} from './room-ibm-mda.mjs';
import {fdcMaskBits,fdcMaskSize,fdcMaskPixelCount} from './ibm-fdc-route-data.mjs';

// Teardown copy. Each first sentence names the part or its likely family, then gives its general role.
// Verified facts: IBM 6025005 Technical Reference, p. 2-108 (cable land assignment) and figure 3 (ISA edge).
// The controller's NEC μPD765A name comes from the teardown label and is not confirmed in this file.
// Colour, shape and position never fix a specific chip, value or role. Model names (R4, D1) are not verified markings.
export const IBM_FDC_CHIPS=[
 ['fdc-controller','Diskette controller chip (NEC μPD765A)','Diskette controller','This controller chip runs drive commands to seek, read, write and format floppy media. The teardown label names it NEC μPD765A; this name is not confirmed against the IBM 6025005 reference here. The timing and drive-select circuitry around it is a plausible general role, not a verified one.'],
 ['fdc-internal','Internal 34-contact cable edge','Internal diskette connection','A 34-contact edge connector that carries signals from the adapter to up to two internal drives. IBM 6025005 documents even contacts on the component side and odd ground contacts on the solder side (p. 2-108). The position and contact pitch come from the donor photo, and the cable run length is not documented here.'],
 ['fdc-external','External 37-contact D-shell connector','External diskette connection','A D-shaped external connector on the bracket for external diskette drives. The model shows 37 contacts; the exact pin assignments are not reproduced here. It is a separate connector from the parallel printer port.'],
];
// Existing selectable parts keep their text above; userData.label/info mirror it.
const known=new Map(IBM_FDC_CHIPS.map(([key,label,,info])=>[key,[label,info]]));
const at=(i,j)=>`donor-photo position ${i}, ${j} (1000 × 512 grid)`;
const unidentified='Its marking, part number, value and circuit role are not recorded here.';
const outline=[[48,24],[903,13],[908,388],[849,390],[848,419],[542,421],[541,396],[49,400],[49,273],[12,272],[13,100],[47,99]];
const dipRows=[[66,[184,254,309,376,686,744,802]],[164,[117,185,252,313,377,503,563,626,685,743,799]],[282,[375,440,508,565,629,687,743]]];
const capacitors=[[157,53],[220,94],[285,98],[351,45],[417,140],[476,139],[592,139],[645,81],[837,91],[563,316],[689,325],[818,320],[302,262],[307,249],[474,253],[222,286],[223,365]];
export const decodeFdcCopper=()=>decodeVisibleCopper(fdcMaskSize,fdcMaskBits,fdcMaskPixelCount);

export function buildIbmFdc({parent,mat,mesh,box,cylinder,batch,floor}){
 const width=.70,depth=.70*512/1000,top=floor+.04,u=width/1000,v=depth/512,thickness=.007;
 const x=i=>(i-500)*u,z=j=>(j-256)*v;
 const shape=new THREE.Shape();outline.forEach(([i,j],n)=>shape[n?'lineTo':'moveTo'](x(i),-z(j)));shape.closePath();
 for(const [i,j] of [[888,32],[67,370]]){const hole=new THREE.Path();hole.absarc(x(i),-z(j),.004,0,2*Math.PI,true);shape.holes.push(hole);}
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false}),mat('#34714e'),0,top-thickness,0,parent);
 plate.name='teardown-pcb';plate.userData.photoAspect=1000/512;plate.rotation.x=-Math.PI/2;
 const geometry=new THREE.ShapeGeometry(shape),{position,uv}=geometry.attributes;
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/width+.5,.5-position.getY(i)/depth);
 const a=decodeFdcCopper(),map=new THREE.DataTexture(a.rgba,a.width,a.height,THREE.RGBAFormat);
 map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 const surface=mat('#9ebd84',{map,alphaTest:.42,roughness:.66});surface.addEventListener('dispose',()=>map.dispose());
 const copper=mesh(geometry,surface,0,top+.00018,0,parent);
 copper.name='ibm-fdc-optical-front';copper.rotation.x=-Math.PI/2;copper.raycast=()=>{};
 copper.castShadow=copper.receiveShadow=false;
 const details=new THREE.Group();parent.add(details);
 const rear=new THREE.Group();rear.name='ibm-fdc-rear-hardware';parent.add(rear);
 const C={black:mat('#242b28'),silver:mat('#aea99a',{metalness:.45}),gold:mat('#b99a51',{metalness:.51}),
  cream:mat('#d2c6ac'),amber:mat('#af812a'),red:mat('#a74a37'),steel:mat('#8c8e83',{metalness:.52})};
 const B=(i,j,w,d,h,c,dy=h/2,group=details)=>box(w*u,h,d*v,x(i),top+dy,z(j),C[c],group);
 for(const [i,j] of [[281,214],[738,351]])B(i,j,160,41,.029,'black',-.02);
 const parts=new Map();
 // Options: hit=[w,d] photo-unit region (default 72% of the body footprint);
 // keep leaves an existing body name in place; home is an unbatched group that
 // receives the hit region and outline (bodies may sit in a batched group).
 function mark(key,i,j,w,d,h,body,{meta=known.get(key),hit:size=[w*.72,d*.72],keep=false,home=body.parent}={}){
  if(!meta)throw Error('Missing teardown metadata for '+key);
  if(!keep)body.name='teardown-chip-'+key;
  body.userData.teardownChip=key;[body.userData.label,body.userData.info]=meta;
  const hit=box(size[0]*u,.002,size[1]*v,x(i),top+h+.002,z(j),mat('#000',{visible:false}),home);
  hit.name='teardown-region-'+key;hit.userData.teardownChip=key;hit.castShadow=hit.receiveShadow=false;
  const a=x(i),b=z(j),a0=w*u*.54,b0=d*v*.54,y=top+h+.006;
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
   [[a-a0,y,b-b0],[a+a0,y,b-b0],[a+a0,y,b+b0],[a-a0,y,b+b0]].map(q=>new THREE.Vector3(...q))),
   new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false}));
  backing.visible=false;backing.raycast=()=>{};home.add(backing);parts.set(key,{body,backing});
 }
 for(const [j,row] of dipRows)for(const i of row){
  const body=B(i,j,20,65,.012,'black',.006,parent);body.userData.fdcFitted='body';
  for(const side of [-1,1])for(let pin=0;pin<8;pin++)B(i+side*14,j+(pin-3.5)*8,7,3,.003,'silver',.002);
  mark(`fdc-dip-${i}-${j}`,i,j,20,65,.012,body,{meta:['16-lead DIP package',
   `Likely a 16-lead dual in-line (DIP) chip, a common housing for logic, memory or interface parts. This body is modeled with 16 leads at ${at(i,j)}. ${unidentified} Its outline alone does not show whether it is a ROM, RAM or logic chip.`]});
 }
 const chip=B(533,65,184,53,.015,'black',.0075,parent);chip.userData.fdcFitted='controller';
 for(const side of [-1,1])for(let i=0;i<20;i++)B(533+(i-9.5)*9,65+side*29,4,7,.004,'silver',.002);
 mark('fdc-controller',533,65,184,53,.015,chip);
 for(const [i,j] of capacitors){
  const cap=cylinder(.0048,.013,x(i),top+.007,z(j),C.amber,parent);cap.rotation.x=Math.PI/2;
  mark(`fdc-cap-${i}-${j}`,i,j,14,19,.0118,cap,{hit:[8,10],meta:['Capacitor-style cylinder',
   `Likely a capacitor, a cylindrical part that stores charge and filters or couples signals. This body sits at ${at(i,j)}. Capacitance, voltage rating and polarity are not recorded, and the finish does not set them.`]});
 }
 for(const [i,j,w,d] of [[117,67,40,73],[151,330,92,83],[260,279,43,42],[258,349,42,51]]){
  const body=B(i,j,w,d,.014,'cream',.007,parent);
  mark(`fdc-cream-${i}-${j}`,i,j,w,d,.014,body,{meta:['Unidentified cream body',
   `Rectangular body of unknown type; its outline could fit a chip, socket or passive part. It sits at ${at(i,j)}. ${unidentified} Candidates: a small logic or driver chip (switches signals) or a resistor network (sets voltage levels).`]});
 }
 for(const [i,j,w,d] of [[319,297,18,42],[337,297,18,42],[457,355,41,18],[457,375,41,18]]){
  const body=B(i,j,w,d,.016,'red',.008,parent);
  mark(`fdc-red-${i}-${j}`,i,j,w,d,.016,body,{meta:['Unidentified red body',
   `Rectangular body of unknown type; its colour and outline do not identify it. It sits at ${at(i,j)}. ${unidentified} Candidates: a small chip (logic or driver functions) or a fixed capacitor (smooths supply noise).`]});
 }
 // Fitted left-to-right leads seen in German's photo, no electrical values.
 const discrete=[
  // designator, centre X/Y, optical body length, inner lead span to each pad
  ['R4',167,272,19,23],['D1',325,365,13,23],['D2',325,376,13,23],
  ['R6',398,364,21,24],['R7',398,373,21,24],
 ];
 const resistor=mat('#b69365'),glass=mat('#a96b50',{metalness:.12,roughness:.42});
 for(const [ref,i,j,length,span] of discrete){
  const isDiode=ref[0]==='D',radius=isDiode?.0025:.0034;
  const o=cylinder(radius,length*u,x(i),top+radius,z(j),isDiode?glass:resistor,parent);
  o.name='ibm-fdc-fitted-'+ref;o.userData.donorPosition=[i,j];
  o.rotation.z=-Math.PI/2;o.raycast=()=>{};
  const stub=(span-length/2)*u;
  for(const sign of [-1,1]){
   const lead=cylinder(.0011,stub,x(i)+sign*(length*u+stub)/2,top+radius,z(j),C.silver,details);
   lead.rotation.z=-Math.PI/2;lead.raycast=()=>{};
   cylinder(.0011,radius,x(i+sign*span),top+radius/2,z(j),C.silver,details).raycast=()=>{};
  }
  mark('fdc-'+ref.toLowerCase(),i,j,length,2*radius/v,2*radius,o,{keep:true,hit:[length*.8,6],meta:[
   `${ref} · ${isDiode?'diode (named in model)':'resistor (named in model)'}`,
   isDiode
    ? `Axial glass-style body named ${ref} in this model, likely a diode that passes current mainly one way. Signal or rectifier type and cathode end are not recorded. It sits at ${at(i,j)}, with leads ending at lands ${span} donor-photo units either side of centre.`
    : `Axial body named ${ref} in this model, likely a resistor that limits current or divides voltage. Its value is not recorded, and the name is not a verified marking. It sits at ${at(i,j)}, with leads ending at lands ${span} donor-photo units either side of centre.`]});
 }

 // Four separately visible upright/tilted bodies beside U19. Leads end
 // at the two donor-visible lands; no connections beyond lands are assigned.
 for(const [ref,i,j,a,b,c,d,isBand] of [
  ['R2',60,322,57,298,57,343,true],['C11',67,318,65,294,66,349,false],
  ['C12',77,322,75,295,76,342,false],['R3',90,325,87,296,89,341,true],
 ]){
  const fitted=new THREE.Group();fitted.name='ibm-fdc-observed-'+ref;parent.add(fitted);
  fitted.userData.donorPosition=[i,j];
  const profile=cylinder(isBand?.0028:.0034,.011,x(i),top+.007,z(j),isBand?resistor:C.black,fitted);
  profile.rotation.x=isBand?.28:.12;
  if(isBand)for(const [delta,color] of [[-.003,'#773b27'],[.001,'#af4a36'],[.003,'#777d69']]){
   const band=cylinder(.00284,.001,x(i),top+.007+delta,z(j)+delta*.29,mat(color),fitted);
   band.rotation.copy(profile.rotation);
  }
  for(const [ii,jj,sign] of [[a,b,-1],[c,d,1]]){
   const from=new THREE.Vector3(x(i),top+.007+sign*.004,z(j)+sign*.001);
   const seat=new THREE.Vector3(x(ii),top+.001,z(jj));
   const path=new THREE.CatmullRomCurve3([from,new THREE.Vector3(seat.x,top+.004,seat.z),seat]);
   mesh(new THREE.TubeGeometry(path,5,.00072,5,false),C.silver,0,0,0,fitted);
   cylinder(.0018,.001,x(ii),top+.0005,z(jj),C.silver,fitted);
  }
  fitted.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
  mark('fdc-'+ref.toLowerCase(),i,j,9,12,.0125,fitted,{keep:true,hit:[isBand?5:6,10],meta:[
   `${ref} · ${isBand?'resistor (named in model)':'capacitor (named in model)'}`,
   isBand
    ? `Axial body named ${ref} in this model, likely a resistor; resistors limit current or divide voltage. Its colour bands are drawn for appearance and are not decoded into a value. Its two leads end at donor-visible lands at ${at(i,j)}, with no other connection assigned.`
    : `Cylindrical body named ${ref} in this model, likely a capacitor that stores charge. Capacitance, voltage rating and polarity are not recorded. Its two leads end at donor-visible lands at ${at(i,j)}, with no other connection assigned.`]});
 }
 const internal=B(29,186,29,168,.002,'cream',-.001,parent);
 internal.userData.contactCount=34;
 internal.userData.contactsBySide={component:17,solder:17};
 // IBM 6025005 (Aug 1981), p. 2-108: odd lands on the solder side
 // (ground) and even lands on the component side. Reuse the photo-located
 // pitch across the laminate; this does not infer any back-side routing.
 const fingerHeight=.001;
 for(const [face,first,dy] of [['component',2,fingerHeight/2],['solder',1,-thickness-fingerHeight/2]]){
  for(let i=0;i<17;i++){
   const finger=B(30,109+i*9.65,30,6,fingerHeight,'gold',dy);
   finger.name='ibm-fdc-internal-finger';
   finger.userData.fdcCableLand={face,pin:first+2*i};
   finger.raycast=()=>{};
  }
 }
 mark('fdc-internal',29,186,29,168,.005,internal);
 addIbmIsaCardEdge({box,parent:details,mat:C.gold,name:'ibm-fdc-isa-finger',x,z:z(402),
  top,thickness,step:9.58,first:549,width:6.7*u,depth:24*v});
 // Invisible proxy for the card-edge group; the 62 tabs themselves stay unmarked.
 const isaCentre=549+15*9.58,isa=box(294.1*u,.001,24*v,x(isaCentre),top+.001,z(402),mat('#000',{visible:false}),parent);
 isa.userData.contactCount=62;isa.userData.contactsBySide={component:31,solder:31};
 mark('fdc-isa-edge',isaCentre,402,294.1,24,.003,isa,{meta:['8-bit ISA card edge',
  'The gold-finger edge that plugs the adapter into an 8-bit ISA expansion slot on the PC bus. Two rows of 31 tabs, 62 in total, follow the IBM Technical Reference (August 1981, figure 3). The component-face row is placed from the donor photo, and the solder-face row is its projection, not a surveyed trace.']});
 for(const [i,j,w,d,h] of [[940,252,14,267,.038],[946,57,17,55,.036],[946,422,13,122,.035],[962,30,45,12,.034]])B(i,j,w,d,h,'steel',h/2,rear);
 const j1=new THREE.Group();j1.name='ibm-fdc-j1-observed-interposer';rear.add(j1);
 B(873,254,30,263,.002,'amber',.002,j1).name='ibm-fdc-j1-terminal-carrier';
 for(const j of [132,373]){
  B(898,j,56,18,.006,'steel',.006,j1).name='ibm-fdc-j1-retainer-tab';
  cylinder(.0062,.005,x(875),top+.008,z(j),C.silver,j1).name='ibm-fdc-j1-retainer-head';
 }
 const external=B(910,253,36,218,.022,'black',.018,rear);external.userData.contactCount=37;
 external.userData.observedRearTerminalRow=19;
 for(let i=0;i<19;i++){
  const j=158.5+i*10.63;
  const path=new THREE.CatmullRomCurve3([
   new THREE.Vector3(x(896),top+.014,z(j)),
   new THREE.Vector3(x(875),top+.014,z(j)),
   new THREE.Vector3(x(868),top+.003,z(j+1)),
  ]);
  mesh(new THREE.TubeGeometry(path,5,.001,6,false),C.gold,0,0,0,j1).name='ibm-fdc-j1-observed-formed-terminal';
 }
 j1.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 mark('fdc-j1-interposer',873,254,30,263,.011,j1,{keep:true,home:rear,meta:['J1 rear terminal strip (observed)',
  'A rear terminal strip of 19 formed pins that sits behind the external connector. Only this exposed row was observed. The external connector is modeled with 37 contacts, and no routing between the two is assumed. The model draws the pins on an amber carrier with two retainer tabs.']});
 // Existing educational mouth positions stay separate from the one exposed rear row.
 for(const [row,count] of [[0,19],[1,18]])for(let i=0;i<count;i++)B(928+row*7,158+(i+(row?.5:0))*10.5,6,3,.004,'gold',.031,rear).raycast=()=>{};
 mark('fdc-external',910,253,54,217,.033,external);
 batch(details);
 // Keep the three original entries first so any consumer that selects the first part is unchanged.
 const ordered=new Map(['fdc-controller','fdc-internal','fdc-external'].map(key=>[key,parts.get(key)]));
 for(const [key,part] of parts)if(!ordered.has(key))ordered.set(key,part);
 return {plate,width,depth,parts:ordered,center:new THREE.Vector3(0,top+.014,-.009),rear,
  anchors:{first:x(549),last:x(549+30*9.58),edgeTip:z(421),edgeShoulder:z(390),bracket:x(940),pcbTop:top}};
}
