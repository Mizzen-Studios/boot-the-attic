import * as THREE from './vendor/three.module.js';
import {mdaMaskBits,mdaMaskSize,mdaMaskPixelCount} from './ibm-mda-route-data.mjs';

export const IBM_MDA_CHIPS=[
 // The MC6845 label omits the U35 location designator: the source does not verify board
 // location or revision, so only the chip type is shown.
 ['mda-crtc','MC6845 CRT controller','Display timing','The MC6845 is a CRT controller that generates display timing and video memory addresses. Documented: IBM’s 6025005 Technical Reference names it as the adapter’s CRT controller. General role: the character pixels come from separate character-generator circuitry, not from this chip.'],
 ['mda-bracket','Display and printer connectors','External ports','The rear bracket carries the card’s two external ports, one for a display and one for a printer. Documented: IBM’s 6025005 Technical Reference describes a 9-pin monochrome display connector and a 25-pin parallel printer connector. General role: these carry signals to the monitor and printer; pin assignments are not modeled here.'],
 ['mda-edge','8-bit ISA card edge','System expansion bus','The card edge is the contact row that plugs into an 8-bit ISA expansion slot in the PC. Documented: IBM’s Technical Reference (figure 3) lists 62 card tabs, 31 on each side. General role: the bus carries address, data and control signals between the card and the system board.'],
];
// Existing selectable parts keep their text above; userData.label/info mirror it.
const known=new Map(IBM_MDA_CHIPS.map(([key,label,,info])=>[key,[label,info]]));
// Descriptions for fitted bodies separate what the model draws (shape, lead style,
// donor-photo position) from the likely part family. Neither assigns an exact chip,
// value or circuit function. Coordinates appear only in later sentences for traceability.
const at=(u,v)=>`donor-photo position ${u}, ${v} (1200 × 426 grid)`;

const outline=[[32,28],[1081,14],[1087,328],[1078,330],[1078,354],[808,357],[804,333],[14,335],[17,310]];
const rows=[
 [58,[55,97,127,164,191,223,263,302,341,384,425,468,510,554,593,637,675,714,749,780,813,846,876,905,939,974,1010,1043]],
 [178,[88,128,161,204,253,296,341,382,423,551]],
 [150,[808,845,888,933,989,1033]],
 [238,[829,871,908,954,994,1038]],
 [281,[40,73,110,145,224,262,303,336,378,416,453,493,536,573,607,648,683,714,753]],
];
const visibleCaps=[[231,24],[72,101],[516,84],[907,89],[775,126],[517,126],[432,141],[38,232],[209,247],[378,240],[464,241],[517,239],[551,242],[643,236],[740,215],[60,294],[977,291]];

export function decodeMdaCopper(){return decodeVisibleCopper(mdaMaskSize,mdaMaskBits,mdaMaskPixelCount);}
export function decodeVisibleCopper(size,bits,pixelCount){
 const [width,height]=size,bytes=atob(bits),rgba=new Uint8Array(width*height*4).fill(255);
 let i=0,current=0,lit=0;
 while(i<bytes.length){
  let n=0,shift=0,b;
  do{
   if(i>=bytes.length||shift>21)throw Error('Invalid optical route run');
   b=bytes.charCodeAt(i++);n+=(b&127)*2**shift;shift+=7;
  }while(b&128);
  const stop=current+(n>>1);
  if(stop<=current||stop>width*height)throw Error('Invalid optical route length');
  if(n&1)lit+=stop-current;else for(let q=current;q<stop;q++)rgba[4*q+3]=0;
  current=stop;
 }
 if(current!==width*height||lit!==pixelCount)throw Error('Invalid optical route totals');
 return {width,height,rgba};
}

// IBM Technical Reference (August 1981), figure 3, 62 card tabs.
// Authoritative count; solder-face placement is the corresponding projection
// of the observed component-face row rather than an underside trace survey.
export function addIbmIsaCardEdge({box,parent,mat,name,x,z,top,thickness,step,first,width,depth}){
 const height=.001;
 for(const [face,y] of [['component',top+height/2],['solder',top-thickness-height/2]]){
  for(let i=0;i<31;i++){
   const finger=box(width,height,depth,x(first+i*step),y,z,mat,parent);
   finger.name=face==='component'?name:name+'-solder';
   finger.userData.ibmIsaLand={face,position:i+1};
   finger.raycast=()=>{};
  }
 }
}

export function buildIbmMda({parent,mat,mesh,box,cylinder,batch,floor}){
 const width=.78,depth=.78*426/1200,top=floor+.04,thickness=.007;
 const x=u=>(u/1200-.5)*width,z=v=>(v/426-.5)*depth;
 const shape=new THREE.Shape();outline.forEach(([u,v],i)=>shape[i?'lineTo':'moveTo'](x(u),-z(v)));shape.closePath();
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false}),mat('#315b4d'),0,top-thickness,0,parent);
 plate.name='teardown-pcb';plate.userData.photoAspect=1200/426;plate.rotation.x=-Math.PI/2;
 const copperGeo=new THREE.ShapeGeometry(shape);
 const {position,uv}=copperGeo.attributes;
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/width+.5,.5-position.getY(i)/depth);
 const optical=decodeMdaCopper(),map=new THREE.DataTexture(optical.rgba,optical.width,optical.height,THREE.RGBAFormat);
 map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 const copperMat=mat('#7eaf9a',{map,roughness:.58,alphaTest:.42});
 copperMat.addEventListener('dispose',()=>map.dispose());
 const copper=mesh(copperGeo,copperMat,0,top+.00017,0,parent);
 copper.name='ibm-mda-optical-front';copper.rotation.x=-Math.PI/2;copper.raycast=()=>{};
 copper.castShadow=copper.receiveShadow=false;
 const details=new THREE.Group();parent.add(details);
 const dark=mat('#222925'),pin=mat('#bcb9a9',{metalness:.41}),gold=mat('#af8843',{metalness:.52}),
  white=mat('#c9c5a9'),poly=mat('#b38b38'),steel=mat('#9e9f93',{metalness:.57});
 const px=width/1200,pz=depth/426;
 const rear=new THREE.Group();rear.name='ibm-mda-rear-hardware';parent.add(rear);
 const B=(a,b,w,d,h,material,up=h/2,group=details)=>box(w*px,h,d*pz,x(a),top+up,z(b),material,group);
 for(const [u,v] of [[350,230],[915,285]])B(u,v,206,50,.029,dark,-.020);
 const parts=new Map();
 // Options: hit=[w,d] photo-unit region (default 66% × 67% of the body footprint);
 // keep leaves an existing body name in place; home is an unbatched group that
 // receives the hit region and outline (bodies may sit in a batched group).
 function mark(key,u,v,w,d,h,body,{meta=known.get(key),hit:size=[w*.66,d*.67],keep=false,home=body.parent}={}){
  if(!meta)throw Error('Missing teardown metadata for '+key);
  if(!keep)body.name='teardown-chip-'+key;
  body.userData.teardownChip=key;[body.userData.label,body.userData.info]=meta;
  const hit=B(u,v,size[0],size[1],.002,mat('#000',{visible:false}),h+.002,home);
  hit.name='teardown-region-'+key;hit.userData.teardownChip=key;hit.castShadow=hit.receiveShadow=false;
  const a=x(u),b=z(v),hw=w*px*.55,hd=d*pz*.55,y=top+h+.005;
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
   [[a-hw,y,b-hd],[a+hw,y,b-hd],[a+hw,y,b+hd],[a-hw,y,b+hd]].map(q=>new THREE.Vector3(...q))),
   new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false}));
  backing.visible=false;backing.raycast=()=>{};home.add(backing);parts.set(key,{backing,body});
 }
 function dip(u,v,w,d,pins,alongX=false,key=null,meta=undefined){
  const h=alongX?.015:.010;
  const o=B(u,v,w,d,h,dark,h/2,key?parent:details);
  o.userData.mdaFitted='DIP';
  for(const side of [-1,1])for(let i=0;i<pins/2;i++){
   const along=(i+.5)/(pins/2)-.5;
   if(alongX)B(u+w*.92*along,v+side*d*.60,4.6,8,.004,pin,.002);
   else B(u+side*w*.57,v+d*.93*along,7,2.9,.003,pin,.0015);
  }
  if(key)mark(key,u,v,w,d,h,o,{meta});
 }
 const dipMeta=(u,v,pins)=>[`DIP package, ${pins} leads`,
  `Likely a dual in-line (DIP) chip, a common package on boards of this era. The model draws ${pins} leads; its marking, part number and function are not recorded, so none is assigned. No memory, logic or video role is implied. ${at(u,v)}.`];
 for(const [v,columns] of rows)for(const u of columns)dip(u,v,21,55,16,false,`mda-dip-${u}-${v}`,dipMeta(u,v,16));
 dip(486,165,44,106,28,false,'mda-dip-486-165',dipMeta(486,165,28));dip(672,177,167,44,40,true,'mda-crtc');
 for(const [u,v] of visibleCaps){
  const cap=cylinder(.005,.012,x(u),top+.009,z(v),poly,parent);cap.rotation.x=Math.PI/2;
  for(const sign of [-1,1])B(u+sign*4,v,2.5,4,.006,pin,.003);
  mark(`mda-cap-${u}-${v}`,u,v,15,18,.014,cap,{hit:[8,10],meta:['Possible capacitor',
   `Possibly an electrolytic or film capacitor, a part type used to smooth power or couple signals. The model draws a cylinder with two short leads, which fits that family, but capacitance, voltage and polarity are not recorded. ${at(u,v)}.`]});
 }
 // Eight distinct donor bodies omitted by the general capacitor rows.
 // Near the rear connectors, the orange/yellow bodies have exposed leads
 // at both ends. The greener axial bodies at the corner are banded, but
 // their subtype and values remain unassigned.
 const orange=mat('#bc5c2e',{roughness:.65});
 const green=mat('#598e75',{roughness:.67});
 for(const [index,data] of [
  [1048,102,17,orange],[1050,135,16,poly],[1053,167,17,orange],
  [1058,198,17,orange],[1062,230,17,orange],[1063,264,17,orange],
  [1072,43,22,green],[1076,57,22,green],
 ].entries()){
  const [u,v,length,finish]=data,vertical=index<6,h=.006;
  const dir=vertical?[0,1]:[1,0];
  const body=cylinder(.003,length*(vertical?pz:px),x(u),top+h,z(v),finish,parent);
  if(vertical)body.rotation.x=Math.PI/2;else body.rotation.z=Math.PI/2;
  body.name='ibm-mda-port-passive';
  body.userData.donorPosition=[u,v];body.raycast=()=>{};
  for(const side of [-1,1]){
   const lead=cylinder(.00085,.0042,x(u+dir[0]*side*(length/2+3)),top+h,z(v+dir[1]*side*(length/2+3)),pin,details);
   if(vertical)lead.rotation.x=Math.PI/2;else lead.rotation.z=Math.PI/2;
   lead.raycast=()=>{};
   const vx=x(u+dir[0]*side*(length/2+3))+dir[0]*side*.0016;
   const vz=z(v+dir[1]*side*(length/2+3))+dir[1]*side*.0016;
   cylinder(.00085,h,vx,top+h/2,vz,pin,details).raycast=()=>{};
  }
  mark(`mda-axial-${u}-${v}`,u,v,vertical?6:length,vertical?length:6,h+.003,body,{keep:true,
   hit:vertical?[8,length*.75]:[length*.7,7],meta:['Axial passive',
   `Probably an axial-lead passive, a family that includes resistors and diodes. Candidates are a resistor, which limits current, or a diode, which passes current mainly one way; the model cannot tell which. ${finish===green?'The model draws a banded body near the board corner':'The model draws a body with exposed leads near the rear connectors'}. Subtype, value and connections are not recorded. ${at(u,v)}.`]});
 }
 const clock=B(48,180,36,58,.015,white,.0075,parent);clock.name='ibm-mda-clock-module';
 mark('mda-clock-module',48,180,36,58,.015,clock,{keep:true,meta:['Possible clock oscillator module',
  `Possibly a clock oscillator module, which supplies the timing signal a display card uses. The model's name for this body is not verified against IBM documentation. Frequency, marking and connections are not recorded here. ${at(48,180)}.`]});
 // The selection highlight is separate from the inert metal tabs.
 const edge=B(942,341,265,25,.001,mat('#000',{visible:false}),.001,parent);
 edge.userData.contactCount=62;
 edge.userData.contactsBySide={component:31,solder:31};
 mark('mda-edge',942,341,265,23,.003,edge);
 addIbmIsaCardEdge({box,parent:details,mat:gold,name:'ibm-mda-isa-finger',x,z:z(341),
  top,thickness,step:8.65,first:812,width:5.65*px,depth:23*pz});
 const bracket=B(1156,182,15,352,.039,steel,.021,rear);
 mark('mda-bracket',1154,182,34,302,.044,bracket);
 for(const [v,length,pins] of [[100,50,9],[237,145,25]]){
  const shell=B(1119,v,58,length,.024,dark,.012,rear);
  B(1146,v,9,length*1.03,.031,steel,.0155,rear);
  const rowA=Math.ceil(pins/2);
  for(let i=0;i<pins;i++)B(1099+(i<rowA?0:10),v+((i%rowA+.5)/rowA-.5)*length*.90,5,3,.004,gold,.027,rear);
  mark(pins===9?'mda-display-connector':'mda-printer-connector',1119,v,58,length,.024,shell,{meta:pins===9?
   ['9-pin display connector','A 9-pin monochrome display connector, documented in IBM’s 6025005 Technical Reference. The model shows 9 contacts; signal assignment per contact is not modeled.']:
   ['25-pin printer connector','A 25-pin parallel printer connector, documented in IBM’s 6025005 Technical Reference. The model shows 25 contacts; signal assignment per contact is not modeled.']});
 }
 batch(details);
 // Keep the three original entries first so any consumer that selects the first part is unchanged.
 const ordered=new Map(['mda-crtc','mda-edge','mda-bracket'].map(key=>[key,parts.get(key)]));
 for(const [key,part] of parts)if(!ordered.has(key))ordered.set(key,part);
 return {plate,width,depth,parts:ordered,center:new THREE.Vector3(0,top+.012,-.022),rear,
  anchors:{first:x(812),last:x(812+30*8.65),edgeTip:z(357),edgeShoulder:z(332),bracket:x(1156),pcbTop:top}};
}
