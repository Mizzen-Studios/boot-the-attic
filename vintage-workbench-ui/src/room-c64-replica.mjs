import * as THREE from './vendor/three.module.js';
import {c64ReplicaPlacements} from './room-c64-replica-data.mjs';

const COLOR={dark:'#212626',cream:'#e7d4a6',orange:'#be7446',red:'#a24435',sand:'#cdb07c',
 silver:'#b5b5a8',glass:'#abae9b',pin:'#b8b9a7'};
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
  if(existing)continue;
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
  if(type==='dip'&&pins) {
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
