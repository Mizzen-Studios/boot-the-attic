import * as THREE from './vendor/three.module.js';

// C017025 REV.1 single-edge donor pictured in Joystick Hack (Atari2600PAL).
// Atari FD100133 figures 7-1/7-2 confirm the terminals, switches, and signals.
// Coordinates describe fitted photo landmarks, not a manufacturing drawing.
const width=.228,depth=.233,bottom=.024,top=bottom+.003;
const u=x=>(x-460)*width/332,v=y=>(y-270)*depth/450;
const switches=[
 ['fire','Fire',6,325,94,25],['up','Up',1,478,182,23],
 ['left','Left',3,375,290,24],['right','Right',4,591,286,24],
 ['down','Down',2,485,397,22],
];
const clips=[
 ['Brown','Right',4,'#795846',326],['White','Up',1,'#e3e2d2',355],
 ['Black','Common',8,'#2b2b2b',386],['Blue','Down',2,'#4373ad',412],
 ['Green','Left',3,'#42865d',440],['Orange','Fire',6,'#d97935',468],
];
// Centre-lines follow the exposed conductor shapes. Ends beneath the five
// domes are schematic-confirmed; widths and the small obscured ends are approximate.
const copper=[
 ['right',12,[[591,286],[580,305],[583,322],[596,326],[613,326]]],
 ['up',12,[[478,182],[484,213],[502,229],[517,243],[530,269],[541,311],[560,339],[578,353],[615,355]]],
 ['common-lower',19,[[612,386],[580,386],[536,365],[495,349],[454,328],[418,307],[375,290]]],
 ['common-upper',10,[[418,307],[440,288],[451,264],[455,231],[451,199],[458,185],[478,182]]],
 ['common-right',11,[[478,182],[491,210],[518,228],[542,247],[561,273],[579,286],[591,286]]],
 ['common-fire',17,[[386,300],[345,318],[321,305],[310,279],[314,250],[325,170],[325,94]]],
 ['common-down',11,[[485,397],[450,369],[443,345],[448,328],[454,326]]],
 ['down',16,[[485,397],[511,403],[542,390],[574,405],[599,412],[615,412]]],
 ['left',17,[[375,290],[378,354],[389,414],[415,450],[457,453],[508,449],[570,447],[615,440]]],
 ['fire-rim',15,[[325,94],[317,131],[312,205],[307,269],[300,296],[308,343],[331,409],[366,461],[393,478],[548,477],[615,468]]],
];
// Only include paths with unambiguous endpoints in the photo. A broad diagonal
// reflection/foil-like band was left out because it does not resolve to a pad.

// Board holes as 24-sided polygons in board (x,z) coordinates. Preserve the original circle tessellation.
// The same points cut the PCB
// outline and clip the copper strips, so foil never spans an opening.
const holePolys=[[482,285,.023],[393,68,.0062],[395,161,.0062],[592,187,.0058],[325,289,.0050],[421,422,.0063],[556,421,.0056]]
 .map(([x,y,r])=>{
  const n=24;
  const cx=u(x),cz=v(y),pts=[];
  for(let i=0;i<n;i++){const a=Math.PI*2*i/n;pts.push([cx+r*Math.cos(a),cz+r*Math.sin(a)]);}
  return pts;
 });

const polyArea=p=>{let s=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];s+=a[0]*b[1]-b[0]*a[1];}return s/2;};
const edgeSide=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
// Sutherland-Hodgman against one edge line; keeps the inside (area>0 polygon) or outside half.
const cutEdge=(poly,a,b,inside)=>{
 const k=inside?1:-1,out=[];
 for(let i=0;i<poly.length;i++){
  const c=poly[i],d=poly[(i+1)%poly.length],fc=k*edgeSide(a,b,c),fd=k*edgeSide(a,b,d);
  if(fc>=0)out.push(c);
  if((fc>=0)!==(fd>=0)){const t=fc/(fc-fd);out.push([c[0]+(d[0]-c[0])*t,c[1]+(d[1]-c[1])*t]);}
 }
 return out;
};
// Convex polygon minus convex hole -> convex pieces, original winding kept.
const subtractHole=(poly,hole)=>{
 const pieces=[];let rest=poly;
 for(let i=0;i<hole.length&&rest.length>=3;i++){
  const a=hole[i],b=hole[(i+1)%hole.length];
  const outside=cutEdge(rest,a,b,false);
  if(outside.length>=3&&Math.abs(polyArea(outside))>1e-10)pieces.push(outside);
  rest=cutEdge(rest,a,b,true);
 }
 if(rest.length<3||Math.abs(polyArea(rest))<1e-10)return [poly];
 return pieces;
};

export const ATARI_CX40_CHIPS=[
 ...switches.map(([id,label,pin])=>['cx40-'+id,label+' dome switch','Normally open · pin '+pin,
   id==='fire'?'The red button presses this metal dome. The switch connects fire to the common return.':
   'The handle presses this dome to connect the '+label.toLowerCase()+' line to common. Two direction switches can close for a diagonal.']),
 ['cx40-wires','Six slide-on terminals','Joystick harness','Five signal wires and one common return connect the board to the nine-pin plug. There is no powered chip in this joystick.'],
];

export function buildAtariCx40Board({parent,mesh,box,cylinder,mat}){
 const group=new THREE.Group();group.name='atari-cx40-open-case';parent.add(group);
 const dark=mat('#292827',{roughness:.76}),board=mat('#7b442c',{roughness:.75});
 const metal=mat('#b9b9a8',{metalness:.57,roughness:.48}),foil=mat('#b6a47e',{metalness:.52,roughness:.52});
 const black=mat('#242322',{roughness:.81});
 box(.30,.013,.30,0,.007,0,dark,group);
 for(const s of [-1,1]){
  box(.30,.020,.012,0,.021,.144*s,dark,group);
  box(.012,.020,.276,.144*s,.021,0,dark,group);
 }
 for(const sx of [-1,1])for(const sz of [-1,1])cylinder(.010,.017,.124*sx,.018,.125*sz,dark,group);
 const outline=new THREE.Shape();
 outline.moveTo(-width/2,depth/2);outline.lineTo(width/2,depth/2);outline.lineTo(width/2,-depth/2);outline.lineTo(-width/2,-depth/2);outline.closePath();
 for(const pts of holePolys){
  outline.holes.push(new THREE.Path(pts.map(([x,z])=>new THREE.Vector2(x,-z))));
 }
 // Orient clip holes so the interior is on the positive side of each edge.
 const clipHoles=holePolys.map(p=>polyArea(p)>0?p:[...p].reverse());
 const plate=mesh(new THREE.ExtrudeGeometry(outline,{depth:.003,bevelEnabled:false,curveSegments:12}),board,0,bottom,0,group);
 plate.name='atari-cx40-c017025-pcb';plate.rotation.x=-Math.PI/2;
 plate.userData.installedStudy=true;plate.userData.photoAspect=width/depth;
 cylinder(.011,.021,u(482),.027,v(285),dark,group).name='atari-cx40-pivot-post';

 const paths=[];
 for(const [_id,w,points] of copper){
  const half=w*.00026;
  for(let i=0;i<points.length-1;i++){
   const [ax,az]=points[i],[bx,bz]=points[i+1];
   const a=[u(ax),v(az)],b=[u(bx),v(bz)];
   const l=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])*half/l,nz=(b[0]-a[0])*half/l;
   const ay=top+.00018;
   let pieces=[[[a[0]+nx,a[1]+nz],[b[0]+nx,b[1]+nz],[b[0]-nx,b[1]-nz],[a[0]-nx,a[1]-nz]]];
   for(const hole of clipHoles)pieces=pieces.flatMap(pc=>subtractHole(pc,hole));
   for(const pc of pieces)for(let k=1;k<pc.length-1;k++)
    for(const t of [pc[0],pc[k],pc[k+1]])paths.push(t[0],ay,t[1]);
  }
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(paths,3));geo.computeVertexNormals();
 const art=mesh(geo,foil,0,0,0,group);art.name='atari-cx40-observed-copper';art.raycast=()=>{};

 const parts=new Map();
 const backing=(x,z,w,d)=>{const m=box(w,.001,d,x,top+.001,z,mat('#f8d796',{emissive:'#704013'}),group);m.visible=false;m.raycast=()=>{};return m;};
 for(const [id,_label,pin,x,y,r] of switches){
  const tag='cx40-'+id,ux=u(x),vz=v(y),radius=r*.00053;
  const pad=cylinder(radius,.0007,ux,top+.00018,vz,foil,group);pad.raycast=()=>{};
  const dome=mesh(new THREE.SphereGeometry(radius*.76,20,10,0,Math.PI*2,0,Math.PI/2),metal,ux,top+.001,vz,group);
  dome.scale.set(1,.33,1);dome.name='atari-cx40-switch-'+id;dome.userData.teardownChip=tag;dome.userData.pin=pin;
  parts.set(tag,{body:dome,backing:backing(ux,vz,radius*2.35,radius*2.35)});
 }
 const terminalBank=new THREE.Group();terminalBank.name='atari-cx40-terminal-bank';terminalBank.userData.teardownChip='cx40-wires';group.add(terminalBank);
 for(const [wire,_label,pin,color,y] of clips){
  const zv=v(y),x=.108;
  const lug=box(.021,.003,.008,x,top+.002,zv,metal,terminalBank);
  lug.name='atari-cx40-terminal-'+wire.toLowerCase();lug.userData.pin=pin;
  const curve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(x+.01,top+.002,zv),new THREE.Vector3(.158,.056,zv),new THREE.Vector3(.141,.035,.097));
  const lead=mesh(new THREE.TubeGeometry(curve,10,.0017,6,false),mat(color,{roughness:.69}),0,0,0,group);
  lead.raycast=()=>{};
 }
 const harness=mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
  new THREE.Vector3(.141,.035,.097),new THREE.Vector3(.15,.022,.12),new THREE.Vector3(.175,.010,.133)),12,.004,7,false),
 black,0,0,0,group);harness.raycast=()=>{};
 parts.set('cx40-wires',{body:terminalBank.children[0],backing:backing(.111,.066,.038,.10)});
 return {group,plate,parts,width,depth,frameWidth:.34,frameDepth:.35,
  center:new THREE.Vector3(0,top,0),cameraNormal:new THREE.Vector3(.07,1,.38)};
}
