import * as THREE from './vendor/three.module.js';
import {C64_RF_ASPECT} from './room-board-metadata.mjs';
export {C64_RF_ASPECT};

// Independent positions in the downsampled reference frame; no pixels shipped.
// Photo shows an open PAL comparator, not the selected WG A 47284 board.
export const C64_RF_BOUNDS = Object.freeze([96, 145, 733, 748]);
export const C64_RF_FIT = Object.freeze([
 ['air-coil','coil',200,178,38,30],['upper-r1','axial',185,205,47,13],
 ['upper-r2','axial',182,257,47,13],['upper-r3','axial',230,238,14,36],
 ['upper-r4','axial',236,330,14,36],['upper-q','green',319,237,22,43],
 ['upper-green','green',243,275,22,34],['upper-diode','diode',301,275,41,10],
 ['upper-disc','disc',394,305,37,63],['upper-disc-2','disc',398,262,29,30],
 ['upper-disc-3','disc',398,344,30,38],['upper-green-2','green',200,343,43,22],
 ['upper-link','link',0,0,0,0],['upper-r5','axial',170,370,44,13],
 ['audio-can','trimmer',173,422,83,96],['audio-disc','disc',230,402,24,68],
 ['audio-r1','axial',252,387,13,35],['audio-r2','axial',294,392,47,16],
 ['audio-r3','axial',300,436,14,36],['audio-transistor','transistor',258,456,35,43],
 ['audio-r4','axial',286,470,13,33],['blue-trimmer','tuner',363,402,65,66],
 ['internal-shield','shield',541,333,232,318],
 ['electrolytic-upper','electrolytic',338,469,54,57],
 ['lower-diode','diode',179,488,38,10],['lower-green-1','green',132,505,38,24],
 ['lower-green-2','green',210,502,25,45],['lower-green-3','green',196,551,22,50],
 ['silver-trimmer','tuner',165,552,55,55],['lower-r01','axial',247,518,13,42],
 ['lower-r02','axial',221,576,13,39],['lower-r03','axial',328,509,33,12],
 ['lower-r04','axial',354,533,83,23],['lower-r05','axial',326,559,77,22],
 ['lower-r06','axial',244,625,95,23],['lower-r07','axial',178,719,44,16],
 ['lower-r08','axial',269,664,31,14],['lower-r09','axial',289,689,16,27],
 ['lower-r10','axial',329,684,18,39],['lower-r11','axial',354,659,24,77],
 ['lower-r12','axial',383,674,19,44],['lower-r13','axial',409,690,17,30],
 ['lower-green-4','green',292,599,58,24],['lower-green-5','green',335,582,63,26],
 ['lower-disc-1','disc',158,638,34,75],['lower-disc-2','disc',339,730,47,22],
 ['lower-disc-3','disc',465,697,66,20],['lower-disc-4','disc',477,719,54,20],
 ['lower-disc-5','disc',488,536,41,15],['lower-disc-6','disc',599,639,34,74],
 ['lower-coil','coil',433,729,52,25],['lower-transistor-1','transistor',328,639,38,48],
 ['lower-transistor-2','transistor',539,563,42,53],['lower-transistor-3','transistor',505,651,46,46],
 ['lower-transistor-4','transistor',682,605,54,52],
 ['lower-r14','axial',506,523,63,19],['lower-r15','axial',470,546,34,10],
 ['lower-r16','axial',510,602,49,15],['lower-r17','axial',577,560,20,59],
 ['lower-r18','axial',612,588,17,46],['lower-r19','axial',635,615,17,38],
 ['lower-r20','axial',536,725,38,15],['lower-diode-2','diode',562,618,15,36],
 ['lower-diode-3','diode',541,658,29,28],['lower-diode-4','diode',681,665,22,22],
 ['electrolytic-main','electrolytic',433,612,113,112],
 ['electrolytic-right','electrolytic',683,539,103,73],
 ['electrolytic-lower','electrolytic',655,697,93,78],
 ['edge-block-left','block',240,725,107,42],['edge-block-right','block',565,725,108,42],
].map(Object.freeze));

const link = [[266,313],[318,314],[340,333],[354,333],[367,317],[369,258]];
// Only clearly visible green lanes between fitted parts. Occluded ends break here.
export const C64_RF_VISIBLE_ROUTES = Object.freeze([
 [[256,364],[260,345],[267,332],[284,330],[309,329]],
 [[348,350],[345,369],[342,391]], [[364,437],[365,455],[374,489],[394,504],[432,520],[478,518]],
 [[454,499],[485,506],[552,507],[585,503],[613,506],[624,522]],
 [[128,516],[165,517],[190,507]], [[185,565],[195,605],[204,636],[208,694]],
 [[213,600],[228,606],[247,611]], [[240,642],[250,675],[268,693]],
 [[258,536],[265,550],[275,557],[285,560]], [[255,573],[258,592],[275,615]],
 [[379,705],[410,707],[438,702]], [[482,703],[506,700],[520,687],[543,676]],
 [[564,649],[572,671],[575,697]], [[625,572],[650,580],[669,578]],
 [[617,651],[620,671],[623,681]], [[634,641],[659,633],[679,637]],
].map(route=>Object.freeze(route.map(Object.freeze))));
export function buildC64RfStudy({parent,mesh,box,cylinder,mat,batch,floor}){
 const width=.51,depth=width/C64_RF_ASPECT,top=floor+.019;
 const [l,t,r,b]=C64_RF_BOUNDS;
 const x=u=>(u-(l+r)/2)*width/(r-l),z=v=>(v-(t+b)/2)*depth/(b-t);
 const fr4=mat('#8c784d',{roughness:.78}),silver=mat('#b4b6b4',{roughness:.45,metalness:.55});
 const green=mat('#456c53'),tan=mat('#b18b60'),line=mat('#71452d'),black=mat('#252527');
 const blue=mat('#2161a2'),purple=mat('#30224d'),beige=mat('#b7a85d'),ivory=mat('#dbd5be');
 const copper=mat('#996135',{metalness:.5}),routeGreen=mat('#365f51',{roughness:.78});
 parent.name='c64-md6-ue3603-comparison';
 const plate=box(width,.008,depth,0,top-.004,0,fr4,parent);
 plate.name='teardown-pcb';plate.userData.photoAspect=C64_RF_ASPECT;
 const passive=new THREE.Group();passive.name='c64-md6-ue3603-moulded-relief';parent.add(passive);
 for(const s of [-1,1]){
  box(.004,.037,depth+.02,s*(width/2+.009),top+.007,0,silver,passive);
  box(width+.022,.037,.004,0,top+.007,s*(depth/2+.009),silver,passive);
 }
 const rod=(a,b,r,material,group=passive)=>{
  const delta=b.clone().sub(a),p=a.clone().addScaledVector(delta,.5);
  const o=cylinder(r,delta.length(),p.x,p.y,p.z,material,group);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  return o;
 };
 const point=(u,v,y)=>new THREE.Vector3(x(u),y,z(v));
 rod(point(264,144,top+.017),point(264,110,top+.017),.019,silver);
 rod(point(530,149,top+.012),point(530,127,top+.012),.010,silver);
 const traces=new THREE.Group();traces.name='c64-md6-ue3603-passive-visible-copper';parent.add(traces);
 for(const points of C64_RF_VISIBLE_ROUTES){
  for(let j=1;j<points.length;j++){
   const a=point(...points[j-1],top+.0006),b=point(...points[j],top+.0006),d=b.clone().sub(a),p=a.clone().lerp(b,.5);
   box(.0029,.0008,d.length()+.0007,p.x,p.y,p.z,routeGreen,traces).rotation.y=Math.atan2(d.x,d.z);
  }
 }
 for(const [id,kind,u,v,pw,pd] of C64_RF_FIT){
  const g=new THREE.Group();g.name='c64-md6-ue3603-'+id;passive.add(g);
  if(kind==='link'){
   for(let j=1;j<link.length;j++)rod(point(...link[j-1],top+.011),point(...link[j],top+.011),.004,blue,g);
   continue;
  }
  g.position.set(x(u),top,z(v));const w=x(l+pw)-x(l),d=z(t+pd)-z(t);
  const block=(w,h,d,x,y,z,m)=>box(w,h,d,x,y,z,m,g);
  const round=(r,h,x,y,z,m)=>cylinder(r,h,x,y,z,m,g);
  const v3=(x,y,z)=>new THREE.Vector3(x,y,z);
  if(kind==='axial'||kind==='diode'){
   const length=Math.max(w,d),r=Math.min(w,d)*.43,y=r+.0015;
   if(w<d)g.rotation.y=Math.PI/2;
   rod(v3(-length*.34,y,0),v3(length*.34,y,0),r,kind==='diode'?line:tan,g);
   for(const s of [-1,1]){
    rod(v3(s*length*.30,y,0),v3(s*length*.50,y,0),.0014,silver,g);
    rod(v3(s*length*.5,y,0),v3(s*length*.5,0,0),.0014,silver,g);
   }
   for(const s of kind==='diode'?[.18]:[-.20,-.05,.14]) rod(v3(length*s,y,0),v3(length*(s+.045),y,0),r*1.06,kind==='diode'?ivory:line,g);
  }else if(kind==='electrolytic'){
   const r=Math.min(w,d)*.47,h=r*.75+.009;
   round(r,h,0,h/2,0,purple);round(r*.83,.0012,0,h+.0006,0,silver);
   block(r*.85,.0008,.001,0,h+.0016,0,black);
  }else if(kind==='disc'||kind==='green'){
   const o=mesh(new THREE.SphereGeometry(1,10,8),kind==='disc'?beige:green,0,.009,0,g);
   o.scale.set(w*.49,.009,d*.49);
   round(.001,.006,-w*.20,.003,0,silver);round(.001,.006,w*.20,.003,0,silver);
  }else if(kind==='coil'){
   const r=Math.min(w,d)*.36,vertical=id==='air-coil';
   for(let i=0;i<7;i++){
    const coil=mesh(new THREE.TorusGeometry(r,.0009,5,14),id==='air-coil'?copper:beige,0,vertical?.005+i*.0017:r+.002,0,g);
    coil.rotation.x=vertical?Math.PI/2:0;
    if(!vertical){coil.rotation.y=Math.PI/2;coil.position.x=(i-3)*w*.10;}
   }
  }else if(kind==='transistor'){
   const r=Math.min(w,d)*.45;
   round(r,.013,0,.010,0,black);
   for(let i=-1;i<=1;i++)round(.001,.004,i*r*.55,.002,0,silver);
  }else if(kind==='tuner'||kind==='trimmer'){
   if(kind==='trimmer')block(w,.021,d,0,.0105,0,silver);
   const r=Math.min(w,d)*.46;
   round(r,.006,0,kind==='trimmer'?.024:.011,0,id==='blue-trimmer'?blue:silver);
   block(r*1.30,.001,.0011,0,kind==='trimmer'?.0275:.0145,0,black).rotation.y=.59;
  }else if(kind==='shield'){
   block(w,.030,d,0,.015,0,silver);
   round(w*.17,.007,0,.033,d*.17,silver);
   round(w*.12,.001,0,.037,d*.17,black);
   block(w*.12,.001,.003,0,.039,d*.17,silver).rotation.y=.42;
  }else{
   block(w,.009,d,0,.0045,0,ivory);
   for(let i=0;i<4;i++)block(.0015,.002,.003,(i-1.5)*w*.21,.009,0,beige);
  }
 }
 for(const group of [passive,traces]){
  group.userData.batchStats=batch(group);
  group.userData.staticBatch=true;
  group.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 }
 return {plate,width,depth,top};
}
