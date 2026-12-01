import * as THREE from './vendor/three.module.js';
import {c64ReplicaPlacements} from './room-c64-replica-data.mjs';

const COLOR={dark:'#212626',cream:'#e7d4a6',orange:'#be7446',red:'#a24435',sand:'#cdb07c',
 socket:'#090c0b',silver:'#b5b5a8',glass:'#abae9b',pin:'#b8b9a7'};
const horizontal=new Set(['axial','resistor','ferrite','diode','large-cap','red-film','fuse']);
const vertical=new Set(['can','disc','crystal','adjuster']);
const Y=new THREE.Vector3(0,1,0);

function nonInteractive(o) {
 o.raycast=()=>{};
 o.castShadow=false;
 o.receiveShadow=false;
 return o;
}

function addRouting({face,width,depth,top,parent,materials}) {
 const url=`/teardown-pcb/c64-250407-replica-${face}.png`;
 const material=new THREE.MeshStandardMaterial({transparent:true,alphaTest:.45,
  color:'#ffffff',roughness:.65,metalness:.06});
 const texture=typeof document==='undefined'?new THREE.Texture():new THREE.TextureLoader().load(url);
 texture.name=url;
 texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=4;
 material.map=texture;
 material.addEventListener('dispose',()=>texture.dispose());
 materials.add(material);
 const plane=nonInteractive(new THREE.Mesh(new THREE.PlaneGeometry(width,depth),material));
 plane.name=`teardown-c64-replica-${face}-copper`;
 plane.rotation.x=-Math.PI/2;
 plane.position.y=top+.00008;
 plane.userData.referenceOnly=true;
 plane.userData.routeArtwork='bwack 250407 Rev. B replica; CERN-OHL-1.2';
 parent.add(plane);
 return plane;
}

// Full-image pixels in the licensed WG A 47284 component-side photograph.
// Commodore service manual 314001-02, drawing 251138 sheet 2, labels CN10 as LED.
// C203 has empty solder lands on this photo donor and C204 is NC. Neither gets a fitted part or hitbox.
const observedWgOverrides=new Set(['C203','CN10']);
const WG_CN10_ID='c64-wg-cn10';
function addObservedWgFittings({parent,materials,width,depth,top}){
 const group=new THREE.Group();group.name='c64-wg-original-fittings';parent.add(group);
 const x=p=>(p/4460-.5)*width,z=p=>(p/2332-.5)*depth;
 const material=(color,metalness=.08)=>{
  const m=new THREE.MeshStandardMaterial({color,roughness:.63,metalness});materials.add(m);return m;
 };
 const tin=material('#aca99c',.64),ivory=material('#d9c9a5');
 const bakelite=material('#6c6053'),green=material('#24922f');
 const add=(g,m,x,y,z,name)=>{
  const o=nonInteractive(new THREE.Mesh(g,m));o.name=name;o.position.set(x,y,z);group.add(o);return o;
 };
 // Both terminals of this option position carry solder, but no capacitor
 // body or bridging link is present on the original WG specimen.
 for(const [u,v] of [[2200,713],[2304,687]]){
  const r=width*10/4460;
  add(new THREE.SphereGeometry(1,12,8),tin,x(u),top+.0005,z(v),'c64-wg-c203-unpopulated-land')
   .scale.set(r,r*.40,r*.83);
 }
 // Only the visible millimetres between the adjacent installed CIA sockets.
 const path=new THREE.CatmullRomCurve3([
  [569,601,.0035],[578,604,.0042],[587,611,.0038],[592,619,.0023],
 ].map(([u,v,y])=>new THREE.Vector3(x(u),top+y,z(v))));
 add(new THREE.TubeGeometry(path,10,width*5/4460,7,false),green,0,0,0,'c64-wg-visible-u2-wire');
 // CN10 is the Power light connector. Service manual 314001-02, drawing 251138 sheet 2,
 // labels it LED. The three-contact body and extended tongue are from the WG A 47284 photo.
 // Nothing disconnected from the photographed header is attributed to WG.
 const cuboid=(w,h,d,u,v,y,m,name)=>add(new THREE.BoxGeometry(w*width/4460,h,d*depth/2332),m,x(u),top+y,z(v),name);
 cuboid(62,.009,81,4217,1685,.0045,ivory,'c64-wg-cn10-body');
 cuboid(74,.005,49,4146,1685,.0090,ivory,'c64-wg-cn10-tongue');
 for(const v of [1658,1685,1710]){
  cuboid(18,.0014,13,4215,v,.0094,bakelite,'c64-wg-cn10-contact-well');
  cuboid(8,.002,5,4218,v,.0104,tin,'c64-wg-cn10-contact');
 }
 group.userData.evidence='WG A 47284 photos: option lands only at C203, near-CIA insulation, and fitted CN10 housing';
 // Pick box over the CN10 body and tongue (u 4109 to 4248, v 1685 +/- 40.5), used only by the batched proxy.
 const cn10Hit=new THREE.Matrix4().compose(new THREE.Vector3(x(4178.5),top+.008,z(1685)),
  new THREE.Quaternion(),new THREE.Vector3(139*width/4460,.016,81*depth/2332));
 return {group,cn10Hit};
}

// First sentence of each replica pick, chosen from the reference designator family.
// Visual shape is never used. Exact value and identity stay in the replica data.
function replicaFunction(ref,value=''){
 const v=String(value).toUpperCase();
 if(/^RP\d/.test(ref))return `${ref} is a resistor pack that holds several matched resistors in one package.`;
 if(/^R\d/.test(ref))return `${ref} is a resistor or trimmer that limits current or sets a bias or divider level.`;
 if(/^C\d/.test(ref))return `${ref} is a capacitor that filters, decouples or times a signal on the board.`;
 if(/^L\d/.test(ref))return `${ref} is an inductor that stores energy and filters current or tunes a frequency.`;
 if(/^FB\d/.test(ref))return `${ref} is a ferrite bead that damps high-frequency noise on the wire it sits on.`;
 if(/^CR\d/.test(ref))return /BRIDGE/.test(v)
  ?`${ref} is a bridge rectifier that turns AC input into pulsating DC.`
  :`${ref} is a diode that passes current one way for rectifying or clamping voltage.`;
 if(/^Q\d/.test(ref))return `${ref} is a transistor that switches or amplifies current in its circuit.`;
 if(/^VR\d/.test(ref))return `${ref} is a voltage regulator that holds a fixed supply output.`;
 if(/^SW\d/.test(ref))return `${ref} is a power switch that turns the supply on or off.`;
 if(/^F\d/.test(ref))return `${ref} is a fuse that opens the supply path if current exceeds its rating.`;
 if(/^(E|JP)\d/.test(ref))return `${ref} is a jumper link that connects or isolates a board net when fitted.`;
 if(/^Y\d/.test(ref))return `${ref} is a timing crystal that sets the clock frequency of its circuit.`;
 if(/^CN\d/.test(ref)){
  if(/KEYBOARD/.test(v))return `${ref} is the keyboard connector that carries the key matrix to the board.`;
  if(/POWER/.test(v))return `${ref} is a power connector that brings supply voltage onto the board.`;
  if(/^AV/.test(v))return `${ref} is an audio-video connector that feeds a TV or monitor cable.`;
  if(/SERIAL/.test(v))return `${ref} is a serial bus connector for disk drives and printers.`;
  if(/CONTROL/.test(v))return `${ref} is a controller port for joystick or paddle cables.`;
  return `${ref} is a connector that links the board to an external cable or part.`;
 }
 if(/^U\d/.test(ref)){
  // Commodore service manual 314001-02, circuit theory page 9; drawing 251138 sheet 2, page 33:
  // U32 MC4044 is the phase/frequency detector with charge pump in the C64 clock circuit.
  // Reported as primary confirmation by the user; not re-checked against the manuals in this session.
  if(ref==='U32'&&/MC4044/.test(v))return `${ref} is a phase detector that compares clocks to help keep the C64 timing in sync.`;
  if(/CIA/.test(v))return `${ref} is a timer and I/O interface chip that handles ports and interrupts.`;
  if(/VIC/.test(v))return `${ref} is a video chip that generates the picture signal.`;
  if(/6581|\bSID\b/.test(v))return `${ref} is a sound chip that generates the audio voices.`;
  if(/6510|MPU|CPU/.test(v))return `${ref} is the processor chip that runs the program.`;
  if(/PLA/.test(v))return `${ref} is a logic array that decodes addresses and chip selects.`;
  if(/^4164/.test(v))return `${ref} is a dynamic RAM chip that stores working data.`;
  if(/^2114/.test(v))return `${ref} is a static RAM chip that stores working data.`;
  if(/^23\d\d/.test(v))return `${ref} is a ROM chip that holds fixed program or character data.`;
  if(/^4066/.test(v))return `${ref} is an analog switch chip that routes or gates signals.`;
  if(/^556/.test(v))return `${ref} is a dual timer chip that makes timing and oscillator signals.`;
  if(/^74/.test(v))return `${ref} is a logic chip that gates, latches, counts or selects signals.`;
  return `${ref} is an integrated circuit for signal processing${value?`, listed as ${value}`:''}; its exact role here is unverified.`;
 }
 if(/^M\d/.test(ref)&&/MODULATOR/.test(v))return `${ref} is a shield part for a modulator, listed as ${value}; its exact role here is unverified.`;
 return `${ref} is a board part for which the replica list records no function; its exact role here is unverified.`;
}

/** Visual replica comparator; observed original-contact meshes stay on top. */
export function addC64ReplicaScene({width,depth,boardTop,parent,materials,teardownChip=null}) {
 const root=new THREE.Group();
 root.name='teardown-c64-replica-study';parent.add(root);
 const records=new Map();
 // The first instance added for a ref is its main body (label anchor). Pass
 // body=true for other real sub-bodies (heat sink plates, shells, caps). Leads,
 // header pins and contact faces are never body instances.
 const seenRefs=new Set(),mainByRef=new Map(),placementInfo=new Map();
 const add=(family,tint,center,xAxis,sx,sy,sz,ref,body=false)=>{
  const key=family+':'+tint;
  if(!records.has(key))records.set(key,{family,tint,values:[]});
  const zAxis=xAxis.clone().cross(Y).normalize();
  const m=new THREE.Matrix4().makeBasis(xAxis,Y,zAxis);
  m.scale(new THREE.Vector3(sx,sy,sz));
  m.setPosition(...center);
  const valid=[sx,sy,sz].every(s=>Number.isFinite(s)&&s>0)&&m.elements.every(Number.isFinite);
  const main=!seenRefs.has(ref);seenRefs.add(ref);
  const value={m,ref,main,body:valid&&(main||body)};
  if(main)mainByRef.set(ref,value);
  records.get(key).values.push(value);
 };
 const unit=width/(4460/10.7);
 const minimumPartWidth=unit*.65;
 const xz=([u,v])=>[(u-.5)*width,(v-.5)*depth];
 for(const [ref,value,type,tint,origin,uv,along,across,heightMm,pins,existing]of c64ReplicaPlacements) {
  if(existing||value==='NC'||observedWgOverrides.has(ref))continue;
  const [x,z]=xz(uv);
  placementInfo.set(ref,{value,type,pins});
  const rx=along[0]*width,rz=along[1]*depth;
  const direction=new THREE.Vector3(rx,0,rz).normalize();
  const transverse=direction.clone().cross(Y).normalize();
  const span=Math.max(minimumPartWidth,2*Math.hypot(rx,rz));
  const side=Math.max(minimumPartWidth,2*Math.hypot(across[0]*width,across[1]*depth));
  const isAxial=horizontal.has(type);
  const relief=isAxial?Math.min(heightMm*unit,side*1.04):heightMm*unit;
  const physicalFamily=isAxial?'horizontal':type==='disc'?'ellipsoid':vertical.has(type)?'round':'block';
  add(physicalFamily,tint,[x,boardTop+relief*.49,z],direction,span,relief,side,ref);
  if(ref==='VR2'){
   // Commodore drawing 250407 Rev B, items 166/173/177: VR2 folded heat
   // sink with M3 hardware. The visible folded form is independently
   // corroborated by the component-side donor, not inferred from the pads.
   const metal=new THREE.Vector3(1,0,0);
   add('block','silver',[x,boardTop+relief*.32,z+unit*4.0],metal,
    unit*36,unit*1.45,unit*21,ref,true);
   add('block','silver',[x,boardTop+relief*1.28,z-unit*4.8],metal,
    unit*36,unit*8.5,unit*1.4,ref,true);
   add('block','silver',[x,boardTop+relief*2.05,z-unit*6.7],metal,
    unit*36,unit*1.5,unit*5.1,ref,true);
   add('block','pin',[x,boardTop+relief*1.14,z+unit*2],metal,
    unit*3.4,unit*2.5,unit*3.4,ref);
  }
  if(type==='header'){
   // The keyboard header sits lengthwise along the board's Z axis.
   const count=20;
   for(let i=0;i<count;i++){
    // The original CN1 pin-1 end faces the case front (+Z).
    // Keep all 20 positions at pitch but omit the pin-2 key.
    if(ref==='CN1'&&i===18)continue;
    const alongRow=((i+.5)/count-.5)*side*.94;
    add('block','pin',[x,boardTop+relief*1.14,z+alongRow],direction,unit*.50,relief*.46,unit*.50,ref);
   }
  }else if(type==='connector'){
   const rear=ref==='CN4'||ref==='CN5';
   const face=rear?direction.clone().negate():transverse;
   const diameter=rear?span:side;
   const reach=rear?side/2:span/2;
   const at=(offset,y,extra=0)=>[x+face.x*offset+(rear?0:reach+extra),boardTop+y,
    z+face.z*offset+(rear?-reach-extra:0)];
   if(ref==='CN8'||ref==='CN9'){
    // Side-facing DE-9 control sockets: a steel rim and insulating insert.
    add('block','silver',at(0,relief*.56),direction,unit*1.7,relief*.83,diameter*1.04,ref);
    add('block','socket',at(0,relief*.56,unit*.92),direction,unit*.4,relief*.62,diameter*.75,ref);
    for(const [row,count] of [[0,5],[1,4]])for(let i=0;i<count;i++)
     add('facing','pin',at(((i-(count-1)/2)/5)*diameter*.66,relief*(.44+row*.24),unit*1.2),
      transverse,unit*.58,unit*.58,unit*.83,ref);
    for(const sign of [-1,1])add('block','pin',at(sign*diameter*.47,relief*.56,unit*.91),
     direction,unit*.4,unit*2,unit*2,ref);
   }else{
    // DINs: separate circular shell and recessed black mating face.
    const d=Math.min(diameter*.91,relief*.89);
    const faceAxis=rear?direction:transverse;
    add('facing','silver',at(0,relief*.51,unit*.34),faceAxis,d,d,unit*1.8,ref);
    add('facing','socket',at(0,relief*.51,unit*1.26),faceAxis,d*.85,d*.85,unit*.24,ref);
   }
  }else if(type==='switch'){
   const q=span*.52;
   add('block','silver',[x+q,boardTop+relief*.60,z],direction,unit*1.7,relief*.67,side*.74,ref);
   add('block','dark',[x+q+unit*2.0,boardTop+relief*.60,z],direction,unit*3.4,relief*.36,side*.38,ref,true);
  }else if(type==='fuse'){
   for(const sideSign of [-1,1]){
    const q=sideSign*span*.39;
    add('horizontal','silver',[x+direction.x*q,boardTop+relief*.53,z+direction.z*q],
     direction,span*.20,relief*1.14,side*1.07,ref,true);
    add('block','pin',[x+direction.x*q,boardTop+relief*.20,z+direction.z*q],
     direction,span*.12,relief*.40,side*1.24,ref);
   }
  }else if(type==='dip'&&pins) {
   // Replica nominal pin count; approximate body/pin heights are visual only.
   for(let i=0;i<pins/2;i++)for(const sign of [-1,1]) {
    const q=((i+.5)/(pins/2)-.5)*span*.86, t=sign*side*.475;
    add('block','pin',[x+direction.x*q+transverse.x*t,boardTop+.43*unit,z+direction.z*q+transverse.z*t],
     direction,Math.min(span/pins*.50,unit*1.0),unit*.86,unit*1.48,ref);
   }
  }else if(isAxial) {
   for(const sign of [-1,1]){
    const q=sign*span*.53;
    add('block','pin',[x+direction.x*q,boardTop+.63*unit,z+direction.z*q],direction,
     Math.min(span*.13,unit*3.7),unit*.69,unit*.78,ref);
   }
  }
 }
 const geometries={block:new THREE.BoxGeometry(1,1,1),
  round:new THREE.CylinderGeometry(.5,.5,1,10),
  facing:new THREE.CylinderGeometry(.5,.5,1,16).rotateX(Math.PI/2),
  horizontal:new THREE.CylinderGeometry(.5,.5,1,10).rotateZ(Math.PI/2),
  ellipsoid:new THREE.SphereGeometry(.5,10,7)};
 const modelMaterials=new Map();
 // Educational picking. Catalog and physical entries already in the Map win;
 // replica ids are namespaced and never replace an existing id.
 const chipIds=new Map(),takenIds=new Set();
 if(teardownChip instanceof Map)for(const [ref,main] of mainByRef){
  const id='c64-replica-'+String(ref).toLowerCase().replace(/[^a-z0-9]+/g,'-');
  if(!main.body||teardownChip.has(id)||takenIds.has(id))continue;
  takenIds.add(id);chipIds.set(ref,id);
 }
 const mains=new Map(),proxyBodies=[];
 for(const [key,{family,tint,values}] of records) {
  if(!modelMaterials.has(tint)) {
   const m=new THREE.MeshStandardMaterial({color:COLOR[tint],roughness:.64,
     metalness:['pin','silver'].includes(tint)?.47:.08});
   materials.add(m);modelMaterials.set(tint,m);
  }
  const render=nonInteractive(new THREE.InstancedMesh(geometries[family],modelMaterials.get(tint),values.length));
  render.name='teardown-c64-placement-'+key;
  render.userData.refs=values.map(p=>p.ref);
  // Only real bodies carry an id. Leads, pins and contact faces stay null and,
  // because this render mesh's raycast is disabled, can never be picked.
  render.userData.teardownChipByInstance=values.map(p=>p.body?chipIds.get(p.ref)??null:null);
  values.forEach((r,i)=>{
   render.setMatrixAt(i,r.m);
   const id=chipIds.get(r.ref);
   if(!id||!r.body)return;
   proxyBodies.push({m:r.m,id});
   if(r.main)mains.set(r.ref,{mesh:render,index:i,m:r.m});
  });
  render.instanceMatrix.needsUpdate=true;
  render.computeBoundingSphere();
  root.add(render);
 }
 // Built before the proxy so CN10 joins the same single invisible instanced batch.
 const wg=addObservedWgFittings({parent:root,materials,width,depth,top:boardTop});
 // CN10 is donor-only, not a replica placement. It gets one pick instance in the proxy.
 const cn10Pick=teardownChip instanceof Map&&!teardownChip.has(WG_CN10_ID);
 if(cn10Pick)proxyBodies.push({m:wg.cn10Hit,id:WG_CN10_ID});
 const cn10Index=cn10Pick?proxyBodies.length-1:-1;
 if(proxyBodies.length){
  // One invisible instanced proxy for every valid body. An invisible material
  // is skipped by the renderer, so this adds no draw call; it only receives rays.
  const proxyMaterial=new THREE.MeshBasicMaterial({visible:false});materials.add(proxyMaterial);
  const proxy=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),proxyMaterial,proxyBodies.length);
  proxy.name='teardown-c64-replica-hit-proxy';
  proxy.castShadow=proxy.receiveShadow=false;
  proxy.userData.teardownChipByInstance=proxyBodies.map(p=>p.id);
  proxyBodies.forEach((p,i)=>proxy.setMatrixAt(i,p.m));
  proxy.instanceMatrix.needsUpdate=true;
  proxy.computeBoundingSphere();
  root.add(proxy);
  const outline=new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false});
  materials.add(outline);
  const corner=new THREE.Vector3();
  for(const [ref,id] of chipIds){
   const anchor=mains.get(ref);
   if(!anchor)continue;
   // Hidden footprint outline of the main body, matching the other chip entries.
   const points=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([a,b])=>{
    corner.set(a,.5,b).applyMatrix4(anchor.m);return new THREE.Vector3(corner.x,corner.y+.004,corner.z);
   });
   const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),outline);
   backing.name='teardown-c64-replica-outline-'+id;backing.visible=false;backing.raycast=()=>{};
   root.add(backing);
   const {value,type,pins}=placementInfo.get(ref)||{};
   const detail=[value?`value "${value}"`:null,type?`type ${type}`:null,pins?`${pins} pins`:null].filter(Boolean).join(', ');
   teardownChip.set(id,{body:anchor.mesh,bodyInstance:anchor.index,backing,replica:true,
    label:`${ref} (replica)`,
    info:`${replicaFunction(ref,value)} ${detail?`Replica placement: ${detail}. `:''}Position and body shape come from the bwack 250407 Rev. B replica placement list. This is a generic model, not a confirmed original part.`});
  }
  if(cn10Pick){
   // Same hidden footprint treatment as the replica entries; the pick is the shared proxy instance.
   const points=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([a,b])=>{
    corner.set(a,.5,b).applyMatrix4(wg.cn10Hit);return new THREE.Vector3(corner.x,corner.y+.004,corner.z);
   });
   const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),outline);
   backing.name='teardown-c64-wg-cn10-outline';backing.visible=false;backing.raycast=()=>{};
   root.add(backing);
   teardownChip.set(WG_CN10_ID,{body:proxy,bodyInstance:cn10Index,backing,replica:false,
    label:'CN10 (Power light connector)',
    info:'Connects the case power light to the motherboard so it lights when powered. Position and three-contact body come from the WG A 47284 component-side photo. Service manual 314001-02, drawing 251138 sheet 2, labels CN10 LED.'});
  }
 }
 addRouting({face:'front',width,depth,top:boardTop,parent:root,materials});
 root.userData.wgOverrides=c64ReplicaPlacements.filter(p=>p[4]!=='replica').map(p=>p[0]);
 root.userData.detailedFittings=['CN1','CN4','CN5','CN7','CN8','CN9','CN10','F1','SW1'];
 root.userData.replicaPlacements=c64ReplicaPlacements.length;
 root.userData.scope='Replica-derived routing and generic component bodies; original contacts and measured XY overrides take priority.';
 return root;
}

/** A detached face study, not a second board presented as installed hardware. */
export function buildC64ReplicaRearView({sourceView,parent,materials,mesh,floor}) {
 if(sourceView?.photo?.key!=='c64'||!sourceView.surface?.geometry)return null;
 const {surface,width,depth}=sourceView;
 const thickness=surface.geometry.parameters?.options?.depth;
 if(!(thickness>0)||!Number.isFinite(floor))return null;
 parent.name='teardown-c64-replica-solder-side';
 parent.position.y=floor+thickness;
 const plate=mesh(surface.geometry.clone(),surface.material,0,-thickness,0,parent);
 plate.rotation.copy(surface.rotation);
 // Mirror U across the board's long centreline within the board itself,
 // retaining the same top/bottom (Z) in both photographs.
 parent.scale.x=-1;
 plate.name='teardown-pcb';
 plate.userData.photoAspect=width/depth;
 addRouting({face:'back',width,depth,top:0,parent,materials});
 return {plate,width,depth,top:parent.position.y};
}
