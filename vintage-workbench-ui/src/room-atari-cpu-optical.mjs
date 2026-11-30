import * as THREE from './vendor/three.module.js';
import {atariOsLeftTraces} from './atari800-os-optical-data.mjs';
import {atariRamCopperSize,atariRamCopperBits} from './atari800-ram-optical-copper-data.mjs';
import {atariCpuCopperBits,atariCpuFingers,atariCpuParts,atariCpuSize} from './atari800-cpu-optical-data.mjs';

const cpuAppearance={key:"atari-cpu",size:atariCpuSize,bits:atariCpuCopperBits,parts:atariCpuParts,fingers:atariCpuFingers};

export function decodeAtariCpuCopper(){return decodeAtariCardCopper(cpuAppearance);}
export function decodeAtariCardCopper({bits,size:[width,height]}){
 const packed=atob(bits);
 const pixels=new Uint8Array(width*height);
 let cursor=0;
 for(let i=0;i<packed.length;){
  let word=0,shift=0,byte;
  do{
   if(i>=packed.length||shift>21)throw Error('Truncated Atari card artwork');
   byte=packed.charCodeAt(i++);word+=(byte&127)*2**shift;shift+=7;
  }while(byte&128);
  const end=cursor+(word>>1);
  if(end<=cursor||end>pixels.length)throw Error('Invalid Atari card artwork run');
  if(word&1)pixels.fill(1,cursor,end);
  cursor=end;
 }
 if(cursor!==pixels.length)throw Error('Incomplete Atari card artwork');
 return {pixels,width,height};
}

export function addAtariRamOpticalCopper(options){
 return addAtariCardOptical(options,{
  key:'atari-ram',size:atariRamCopperSize,bits:atariRamCopperBits,parts:[],fingers:[],
 });
}
// The seated card artwork is appearance-only. The surface is appearance-only, not an electrical connectivity model.
export function addAtariCpuOptical(options){return addAtariCardOptical(options,cpuAppearance);}
// Optional teardownChips: Map<string,{body,backing,label,info}>. The fitted
// part body (already an unbatched, raycastable mesh) is tagged with
// userData.teardownChip. Names, packageProxy and geometry are unchanged.
export function addAtariCardOptical({plate,width,depth,boardTop,parent,mesh,box,cylinder,mat,batch,teardownChips},appearance){
 const {pixels,width:w,height:h}=decodeAtariCardCopper(appearance);
 const geometry=new THREE.ShapeGeometry(plate.geometry.parameters.shapes,12);
 const position=geometry.attributes.position, uv=geometry.attributes.uv;
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/width+.5,.5-position.getY(i)/depth);
 const rgba=new Uint8Array(pixels.length*4);rgba.fill(255);
 for(let i=0;i<pixels.length;i++)if(!pixels[i])rgba[i*4+3]=0;
 const map=new THREE.DataTexture(rgba,w,h,THREE.RGBAFormat);
 map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 const material=mat('#a2a16c',{map,alphaTest:.47,roughness:.72,metalness:.1});
 material.addEventListener('dispose',()=>map.dispose());
 const layer=mesh(geometry,material,0,boardTop+.00006,0,parent);
 layer.rotation.copy(plate.rotation);layer.name=appearance.key+'-apparent-front-copper';
 layer.castShadow=layer.receiveShadow=false;layer.raycast=()=>{};
 if(!appearance.parts.length&&!appearance.fingers.length)return {layer};
 const group=new THREE.Group();group.name=appearance.key+'-fitted-parts';parent.add(group);
 const metal=mat('#b9ad93',{roughness:.52,metalness:.4}),gold=mat('#c4a14c',{roughness:.44,metalness:.43});
 const black=mat('#222522',{roughness:.75}), tan=mat('#b28e60',{roughness:.67}), stripe=mat('#584136',{roughness:.62});
 const amber=mat('#bf831c',{roughness:.48}), green=mat('#2b5547',{roughness:.77});
 const size=width/w;
 const pt=(x,y)=>[(x/w-.5)*width,(y/h-.5)*depth];
 if(appearance.key==='atari-os'){
  // Real copper-side relief for the six verified paths next to A401, above
  // the noninteractive appearance mask. Merge them into one draw call.
  const points=[],indices=[],y=boardTop+.00016;
  const radius=size*.78;
  for(const path of atariOsLeftTraces){
   const local=path.map(([x,z])=>pt(x,z)),start=points.length/3;
   for(const [i,[x,z]] of local.entries()){
    const [px,pz]=local[Math.max(0,i-1)], [nx,nz]=local[Math.min(i+1,local.length-1)];
    const run=nx-px,rise=nz-pz,L=Math.hypot(run,rise);
    const ox=radius*rise/L,oz=-radius*run/L;
    points.push(x+ox,y,z+oz,x-ox,y,z-oz);
    if(i){const j=start+i*2;indices.push(j-2,j-1,j,j-1,j+1,j);}
   }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const runs=mesh(geometry,mat('#beb582',{roughness:.66,metalness:.17}),0,0,0,parent);
  runs.name='atari-os-a401-observed-traces';
  runs.userData.observedFragments=atariOsLeftTraces.length;
  runs.castShadow=runs.receiveShadow=false;runs.raycast=()=>{};
 }
 function partFrame(x1,y1,x2,y2,parentFrame){
  const [x,z]=pt(x1,y1),[u,v]=pt(x2,y2);
  const node=new THREE.Group();node.position.set((x+u)/2,boardTop,(z+v)/2);
  node.rotation.y=-Math.atan2(v-z,u-x);parentFrame.add(node);
  return [node,Math.hypot(u-x,v-z)];
 }
 const ornamental=new THREE.Group();group.add(ornamental);
 for(const [x1,y1,x2,y2,b] of appearance.fingers){
  const [node,l]=partFrame(x1,y1,x2,y2,ornamental);
  box(l,.35*size,b*size,0,.18*size,0,gold,node);
 }
 for(const [ref,type,x1,y1,x2,y2,b,pins] of appearance.parts){
  const [node,l]=partFrame(x1,y1,x2,y2,group),d=b*size;
  const trim=new THREE.Group();node.add(trim);
  let body;
  if(type==='dip'){
   body=box(l,6*size,d,0,5*size,0,black,node);
   for(const sign of [-1,1])for(let i=0;i<pins/2;i++){
    const x=((i+.5)/(pins/2)-.5)*l;
    box(l*.36/(pins/2),3*size,d*.23,x,1.5*size,sign*d*.51,metal,trim);
   }
  }else if(type==='trimmer'){
   box(l*.79,1.7*size,d*.6,0,.85*size,0,metal,trim);
   body=cylinder(d*.48,8*size,0,5.7*size,0,green,node);
   box(d*.34,1.5*size,d*.055,0,9.45*size,0,black,trim);
   if(appearance.key==='atari-cpu'){
    // AB612981: two wide front lugs and an opposing right-side strap.
    // Photo-frame measurements, not a pin-number or connectivity claim.
    const lugCentres=[[762,360],[802,374],[846,314]];
    body.userData.measuredLugs=lugCentres.length;
    for(const [x,y] of lugCentres){
     const [u,z]=pt(x,y);
     cylinder(3.7*size,1.2*size,u,boardTop+.6*size,z,metal,ornamental);
     const inner=node.position.clone();
     const host=new THREE.Group();host.rotation.y=-Math.atan2(inner.z-z,inner.x-u);
     host.position.set(u,boardTop,z);ornamental.add(host);
     const length=Math.hypot(inner.x-u,inner.z-z)*.61;
     box(length,1.6*size,6.5*size,length*.49,1.4*size,0,metal,host);
    }
   }else for(let i=-1;i<=1;i++)box(l*.17,1.7*size,d*.19,i*l*.3,1.4*size,d*.37,metal,trim);
  }else{
   const round=(r,len,x,y,finish,p)=>{const c=cylinder(r,len,x,y,0,finish,p);c.rotation.z=Math.PI/2;return c;};
   const radius=d*.38;
   round(size*1.05,l*1.23,0,1.6*size,metal,trim);
   body=round(radius,l*.66,0,radius+size,type==='resistor'?tan:type==='diode'?black:amber,node);
   if(type==='resistor'||type==='diode'){
    for(const off of type==='resistor'?[-.22,-.11,.11]:[.18])
     round(radius*1.035,l*.065,off*l,radius+size,type==='resistor'?stripe:metal,trim);
   }
  }
  body.name=appearance.key+'-fitted-'+ref;
  body.userData.packageProxy=type;
  if(teardownChips){
   // Titles name the drawn package type and the first sentence teaches what that
   // type does. The reference is not shown, and no role, value or pin
   // assignment is asserted.
   const kindLabel={dip:'Integrated circuit (DIP package)',trimmer:'Trimmer',resistor:'Resistor',diode:'Diode'}[type]||`Axial-lead component (${type})`;
   const teach={
    dip:'A chip that packs many logic, memory or processing functions into one part; which function this one performs is not identified.',
    trimmer:'An adjustable part whose setting is tuned once, at assembly or service, to trim a timing or level; what it trims here is not identified.',
    resistor:'A resistor limits current or sets a voltage by resisting current flow.',
    diode:'A diode lets current flow in one direction only.',
   }[type]||'A two-lead part, commonly a capacitor that stores charge to smooth a supply or pass signals; which one this is is not identified.';
   const card=appearance.key==='atari-cpu'?'CPU':appearance.key==='atari-os'?'OS':appearance.key;
   const base=`${appearance.key}-teardown-${ref}`;
   let id=base;for(let k=2;teardownChips.has(id);k++)id=`${base}-${k}`;
   body.userData.teardownChip=id;
   teardownChips.set(id,{body,backing:node,label:kindLabel,info:
    `${teach} Drawn as a ${type} package proxy on the ${card} card from the photographed parts list.`+
    (type==='dip'&&Number.isInteger(pins)?` ${pins} leads drawn.`:'')+' Reference, role, value and pin assignments are not asserted. Family context: Atari 400/800 Field Service Manual, June 1982 (retrotechwiki.com/Atari_400_800_Field_Service_Manual_June_82).'});
  }
  batch(trim);trim.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 }
 batch(ornamental);ornamental.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 group.userData.scope={fittedBodies:appearance.parts.length,photographedContacts:appearance.fingers.length};
 return {layer,group};
}
