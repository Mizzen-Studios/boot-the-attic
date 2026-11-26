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

/** Visual replica comparator; observed original-contact meshes stay on top. */
export function addC64ReplicaScene({width,depth,boardTop,parent,materials}) {
 const root=new THREE.Group();
 root.name='teardown-c64-replica-study';parent.add(root);
 const records=new Map();
 const add=(family,tint,center,xAxis,sx,sy,sz,ref)=>{
  const key=family+':'+tint;
  if(!records.has(key))records.set(key,{family,tint,values:[]});
  const zAxis=xAxis.clone().cross(Y).normalize();
  const m=new THREE.Matrix4().makeBasis(xAxis,Y,zAxis);
  m.scale(new THREE.Vector3(sx,sy,sz));
  m.setPosition(...center);
  records.get(key).values.push({m,ref});
 };
 const unit=width/(4460/10.7);
 const minimumPartWidth=unit*.65;
 const xz=([u,v])=>[(u-.5)*width,(v-.5)*depth];
 for(const [ref,value,type,tint,origin,uv,along,across,heightMm,pins,existing]of c64ReplicaPlacements) {
  if(existing||value==='NC')continue;
  const [x,z]=xz(uv);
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
    unit*36,unit*1.45,unit*21,ref);
   add('block','silver',[x,boardTop+relief*1.28,z-unit*4.8],metal,
    unit*36,unit*8.5,unit*1.4,ref);
   add('block','silver',[x,boardTop+relief*2.05,z-unit*6.7],metal,
    unit*36,unit*1.5,unit*5.1,ref);
   add('block','pin',[x,boardTop+relief*1.14,z+unit*2],metal,
    unit*3.4,unit*2.5,unit*3.4,ref);
  }
  if(type==='header'){
   // The keyboard and LED headers sit lengthwise along the board's Z axis.
   const count=ref==='CN1'?20:3;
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
   add('block','dark',[x+q+unit*2.0,boardTop+relief*.60,z],direction,unit*3.4,relief*.36,side*.38,ref);
  }else if(type==='fuse'){
   for(const sideSign of [-1,1]){
    const q=sideSign*span*.39;
    add('horizontal','silver',[x+direction.x*q,boardTop+relief*.53,z+direction.z*q],
     direction,span*.20,relief*1.14,side*1.07,ref);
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
 for(const [key,{family,tint,values}] of records) {
  if(!modelMaterials.has(tint)) {
   const m=new THREE.MeshStandardMaterial({color:COLOR[tint],roughness:.64,
     metalness:['pin','silver'].includes(tint)?.47:.08});
   materials.add(m);modelMaterials.set(tint,m);
  }
  const render=nonInteractive(new THREE.InstancedMesh(geometries[family],modelMaterials.get(tint),values.length));
  render.name='teardown-c64-placement-'+key;
  render.userData.refs=values.map(p=>p.ref);
  values.forEach((r,i)=>render.setMatrixAt(i,r.m));
  render.instanceMatrix.needsUpdate=true;
  render.computeBoundingSphere();
  root.add(render);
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
