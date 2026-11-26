import * as THREE from './vendor/three.module.js';
import { c64ReplicaPlacements } from './room-c64-replica-data.mjs';

// Commodore P/N 990439, 250407 Rev B assembly drawing sheet 7.
const SOCKET_REFS=new Set(['U1','U2','U3','U4','U5','U7','U17','U18','U19']);
const BOARD_W=1100, BOARD_H=575;
// Centers of the openings lightly quantized from the WG installed photo.
// Central pattern uses three larger openings in lieu of the grid.
const vicHoles=[];
for(let row=0;row<11;row++)for(let col=0;col<14;col++){
 if(row>=5&&row<=8&&col>=4&&col<=6)continue;
 vicHoles.push([633+13.20*col,257+13.22*row,1.8]);
}
vicHoles.push([691,332,2.4],[707,343,2.4],[691,353,2.4]);
const rfHoles=[[632,106,5.2],[678,99,6],[628,138,5.6],[749,128,6.2]];
const SHELLS={
 'c64-vic-shield':{xy:[589,227,834,421],h:.051,holes:vicHoles,
  // Rectangular retaining openings beside the left fold.
  slots:[[596,263,608,278],[596,369,608,385]]},
 'c64-rf-can':{xy:[601,25,773,192],h:.055,holes:rfHoles,
  slots:[[652,64,675,82],[710,94,726,108]]},
 'c64-expansion-can':{xy:[786,20,974,123],h:.044,holes:[],ribs:[813,944]},
};

export function buildC64HardwareShell({kind,width,depth,parent,mesh,box,mat}){
 const schema=SHELLS[kind];
 if(!schema)throw new TypeError('Unsupported C64 fitted shell');
 const {xy:[x0,y0,x1,y1],holes,h,slots=[],ribs=[]}=schema;
 const w=Math.abs(x1-x0)*width/BOARD_W,d=Math.abs(y1-y0)*depth/BOARD_H;
 const x=p=>p*width/BOARD_W-width/2,z=p=>p*depth/BOARD_H-depth/2;
 const xL=x(x0),xR=x(x1),zB=z(y1),zT=z(y0);
 const metal=mat('#b6b7af',{metalness:.47,roughness:.42});
 const lip=mat('#8a8e87',{metalness:.41,roughness:.58});
 const group=new THREE.Group();group.name=kind;parent.add(group);
 const points=[[xL,zT],[xR,zT],[xR,zB],[xL,zB]];
 const shape=new THREE.Shape();points.forEach(([x,z],i)=>shape[i?'lineTo':'moveTo'](x,-z));shape.closePath();
 for(const [xp,zp,r] of holes){
  const hole=new THREE.Path();hole.absellipse(x(xp),-z(zp),r*width/BOARD_W,r*depth/BOARD_H,0,2*Math.PI,true);shape.holes.push(hole);
 }
 for(const [x0,y0,x1,y1] of slots){
  const hole=new THREE.Path();hole.moveTo(x(x0),-z(y0));hole.lineTo(x(x1),-z(y0));hole.lineTo(x(x1),-z(y1));
  hole.lineTo(x(x0),-z(y1));hole.closePath();shape.holes.push(hole);
 }
 const thickness=.0018;
 const cover=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:6}),metal,0,h,0,group);
 cover.rotation.x=-Math.PI/2;
 cover.name=kind+'-cover';
 cover.userData.observedCover=true;
 const isCartridgeGuide=kind==='c64-expansion-can';
 // The rear of the console (zT) is the cartridge insertion side, not a sheet-metal wall.
 for(const side of isCartridgeGuide?[1]:[-1,1]){
  box(w*.997,h,thickness,(xL+xR)/2,h/2,(zT+zB)/2+side*(d-thickness)/2,lip,group);
 }
 const sideFrame=(x,a,b)=>box(thickness,h,b-a,x,h/2,(a+b)/2,lip,group);
 sideFrame(xR-thickness/2,zT+thickness,zB-thickness);
 sideFrame(xL+thickness/2,zT+thickness,zB-thickness);
 for(const xp of ribs)box(w*.024,.0018,d*.68,x(xp),h+thickness,(zT+zB)/2,metal,group).name=kind+'-rib';
 if(isCartridgeGuide){
  const socket=new THREE.Group();socket.name='c64-CN6-socket';
  group.add(socket);
  const xMid=(xL+xR)/2,slotW=w*.81,slotY=h*.48,mouth=zT+d*.45,end=zB-thickness;
  const bakelite=mat('#232a2b',{roughness:.73});
  const copper=mat('#ae8755',{metalness:.67,roughness:.43});
  const run=end-mouth,pitch=slotW/22;
  for(const row of [-1,1]){
   box(slotW,h*.24,run,xMid,slotY+row*h*.24,(end+mouth)/2,bakelite,socket);
  }
  for(const side of [-1,1]){
   box(w*.036,h*.73,run,xMid+side*slotW*.52,h*.45,(end+mouth)/2,bakelite,socket);
  }
  // 44 socket springs, two rows of 22. Their profiles are illustrative.
  const pins=new THREE.InstancedMesh(new THREE.BoxGeometry(pitch*.49,h*.053,run*.62),copper,44);
  pins.name='c64-CN6-spring-contacts';
  const matrix=new THREE.Matrix4();
  for(let row=0;row<2;row++)for(let col=0;col<22;col++){
   matrix.makeTranslation(xMid+(col-10.5)*pitch,slotY+(2*row-1)*h*.11,mouth+run*.41);
   pins.setMatrixAt(row*22+col,matrix);
  }
  pins.instanceMatrix.needsUpdate=true;
  socket.add(pins);
  // Nominal mounting tabs for the folded guide, at the shield sidewalls.
  for(const side of [-1,1])for(const t of [.13,.78]){
   const foot=box(w*.047,thickness,d*.12,xMid+side*(w-thickness)/2,thickness/2,zT+t*d,metal,group);
   foot.name='c64-cartridge-guide-326116-01-foot';
  }
  group.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 }
 return {group,cover,top:h+thickness};
}

// The nine named socket bodies sit on the board under their fitted packages.
// Footprints reuse the already registered replica locations with low relief;
// the individual contact cavities are not claimed as donor measurements.
export function addC64PackageSockets({width,depth,boardTop,parent,box,mat,batch}){
 const group=new THREE.Group();group.name='c64-fitted-ic-sockets';parent.add(group);
 const black=mat('#15191a',{roughness:.73});
 for(const [ref,,,,,[u,v],[ux,uz],[vx,vz],,pins] of c64ReplicaPlacements){
  if(!SOCKET_REFS.has(ref))continue;
  const span=2*Math.hypot(ux*width,uz*depth),side=2*Math.hypot(vx*width,vz*depth);
  const a=new THREE.Group();group.add(a);a.name='c64-socket-'+ref;
  a.position.set((u-.5)*width,boardTop,(v-.5)*depth);a.rotation.y=-Math.atan2(uz*depth,ux*width);
  a.userData.socketPins=pins;
  const h=width*.0042;
  for(const edge of [-1,1])box(span*1.035,h,side*.16,0,h/2,edge*side*.46,black,a);
  for(const edge of [-1,1])box(span*.064,h,side*.80,edge*span*.48,h/2,0,black,a);
  if(ref==='U19'){
   const cp=mat('#303537',{roughness:.68});
   box(span*.89,h*1.4,side*.74,0,h*1.37,0,cp,a).name='c64-vic-ii-socketed-package';
  }
 }
 batch(group);
 group.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return group;
}

// Centres and head extents from Sven Petersen's WG A 47284, 4460 × 2332,
// placed in the same full-image frame as the original CN2/CN3 observations.
// First row is the open bore, not evidence that every stock case lacked a screw.
// The connector-panel retainers at the back right are separate hardware.
export const c64ObservedCaseMounts=Object.freeze([
 ['rear-left',230,300,24,null],
 ['rear-middle',1110,299,26,'silver'],
 ['rear-serial-side',2094,303,26,'silver'],
 ['side-right',4258,1373,23,'gold'],
 ['front-left',224,1934,27,'silver'],
 ['front-middle',2301,1934,28,'silver'],
 ['front-right',4224,1923,28,'silver'],
]);

export function addC64ObservedCaseMounts({width,depth,boardTop,thickness,floor,parent,mesh,box,cylinder,mat}){
 const fittings=new THREE.Group();fittings.name='c64-observed-case-mounts';parent.add(fittings);
 const silver=mat('#b2b4aa',{metalness:.62,roughness:.48});
 const gold=mat('#a69a59',{metalness:.61,roughness:.47});
 const plastic=mat('#9f9073',{roughness:.77});
 const shadow=mat('#4c493d',{roughness:.83});
 const underside=boardTop-thickness,stand=underside-floor;
 for(const [id,px,py,extent,finish] of c64ObservedCaseMounts){
  const mount=new THREE.Group();mount.name='c64-case-mount-'+id;fittings.add(mount);
  mount.position.set((px/4460-.5)*width,0,(py/2332-.5)*depth);
  mount.userData.observedFinish=finish;
  const r=extent*width/4460;
  // A hollow visible bore continues into the nominal case boss. No screw
  // thread, underside shell detail, or measured boss height is asserted.
  if(stand>0){
   const ring=new THREE.Shape();ring.absarc(0,0,r*1.36,0,2*Math.PI,false);
   const bore=new THREE.Path();bore.absarc(0,0,r*.72,0,2*Math.PI,true);
   ring.holes.push(bore);
   const seat=mesh(new THREE.ExtrudeGeometry(ring,{depth:stand,bevelEnabled:false,curveSegments:12}),
    plastic,0,floor,0,mount);
   seat.rotation.x=-Math.PI/2;seat.name='c64-case-boss';
  }
  if(!finish)continue;
  const h=r*.35;
  cylinder(r*.67,thickness+h,0,boardTop-thickness/2,0,silver,mount).name='c64-case-screw-stem';
  const head=cylinder(r,h,0,boardTop+h/2,0,finish==='gold'?gold:silver,mount);
  head.name='c64-case-screw-head';
  for(let i=0;i<2;i++){
   const drive=box(r*1.22,.00024,r*.25,0,boardTop+h+.00012,0,shadow,mount);
   drive.rotation.y=i*Math.PI/2+(px%17)*.11;
  }
 }
 fittings.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return fittings;
}
