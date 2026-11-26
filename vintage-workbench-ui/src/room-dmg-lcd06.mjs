import * as THREE from './vendor/three.module.js';
import {LCD06_FRONT,LCD06_REAR} from './dmg-lcd06-placement-data.mjs';

export const DMG_LCD06_CHIPS=[
 ['dmg-lcd06-display','LCD panel','Dot-matrix display','The film and glass form the 160 × 144-pixel display. The board also carries the physical controls.'],
 ['dmg-lcd06-column-driver','LH5077 AF','LCD column driver','Drives the vertical columns of pixels in the LCD matrix.'],
 ['dmg-lcd06-row-driver','LH5076 AF','LCD row driver','Selects one horizontal row of pixels at a time for the LCD matrix.'],
 ['dmg-lcd06-main-flex','Main flex ribbon','Motherboard connection','Carries display data, system power, controller signals and speaker audio between the two boards.'],
 ['dmg-lcd06-contrast','VR1 · 30 kΩ','Contrast adjustment','Changes the LCD bias reference to make pixels more or less visible.'],
 ['dmg-lcd06-button-dpad','D-pad contacts','Directional controls','The conductive rubber closes these contact pairs when you press a direction.'],
];
const W=.435,D=.638;
const OUTLINE=[[23,95],[383,102],[383,144],[357,144],[357,198],[383,201],[383,228],[357,228],[357,249],[383,251],[383,564],[323,565],[289,575],[271,603],[257,623],[115,623],[115,593],[104,573],[69,575],[46,562],[25,534]];
const HOLES=[[41,133,8.4],[369,139,9.4],[43,356,9.3],[365,359,8.5],[43,455,4],[373,433,4.2],[372,530,4.1],[44,419,4],[323,548,9.5],[136,548,4.8],[203,521,4.5],[98,565,3.2]];
let copper;
function optical(){
 if(typeof document==='undefined')return null;
 if(!copper){
  copper=new THREE.TextureLoader().load('/teardown-pcb/dmg-lcd06-observed-front.png');
  copper.colorSpace=THREE.SRGBColorSpace;copper.anisotropy=4;
 }
 return copper;
}
export function buildDmgLcd06Exhibit({parent,mat,mesh,box,cylinder,floor,solderFace,mounted=false,chipPrefix=''}){
 const group=new THREE.Group();
 group.name='dmg-lcd06-'+(solderFace?'rear':'front');parent.add(group);
 const pcbTop=floor+.056;
 const shape=new THREE.Shape();
 const xy=(x,y)=>[(solderFace?-1:1)*((x-23)/360-.5)*W,(.5-(y-95)/528)*D];
 OUTLINE.forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](...xy(x,y)));shape.closePath();
 for(const [x,y,r] of HOLES){
  const p=new THREE.Path();p.absarc(...xy(x,y),r*W/360,0,Math.PI*2,true);shape.holes.push(p);
 }
 const board=mesh(new THREE.ExtrudeGeometry(shape,{depth:.008,bevelEnabled:false,curveSegments:12}),mat('#2e6747'),0,pcbTop-.008,0,group);
 board.name='teardown-pcb';board.rotateX(-Math.PI/2);
 board.userData.photoAspect=W/D;board.userData.detachedStudy=true;
 if(!mounted)box(.284,.045,.38,0,floor+.0225,-.06,mat('#28272a'),parent).name='dmg-lcd06-display-plinth';
 if(!solderFace){
  const artwork=new THREE.ShapeGeometry(shape,12),{position,uv}=artwork.attributes;
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/W+.5,position.getY(i)/D+.5);
  const map=optical();
  const visible=mesh(artwork,mat(map?'#fff0bd':'#376549',{...map&&{map,alphaTest:.4},polygonOffset:true,polygonOffsetFactor:-1}),0,pcbTop+.00008,0,group);
  visible.name='dmg-lcd06-optical-routes';visible.rotateX(-Math.PI/2);visible.raycast=()=>{};visible.castShadow=false;
 }
 const parts=new Map(),hotspots=new Set(['bias','speaker',...DMG_LCD06_CHIPS.map(x=>x[0])]);
 const black=mat('#252724'),silk=mat('#b6ad84'),glass=mat('#69662b',{roughness:.26,metalness:.21}),rim=mat('#826942'),metal=mat('#c5bdab',{roughness:.35,metalness:.51}),graphite=mat('#1c302a'),amber=mat('#985a36'),gold=mat('#ba9853'),pin=mat('#abaf83'),invisible=mat('#000000',{visible:false});
 function wire(container,points,radius,material){
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(x=>new THREE.Vector3(...x))),18,radius,6),material,0,0,0,container);
 }
 // Approximate SP1/SP2 coordinates from the exposed ends in the donor
 // photos, not an assumed PCB route. The fitted speaker is shifted from
 // the loose photo position to sit directly behind the case grille.
 if(solderFace){
  // Same fitted LCD as the selected Unit #1: the folded 21-way tail exits
  // the top edge. Show its free end, not an invented motherboard connection.
  const tail=new THREE.Group();tail.name='dmg-lcd06-rear-flex';group.add(tail);
  const fold=[[-.314,.002],[-.34,.012],[-.359,.035],[-.355,.061],[-.346,.079]];
  const strips=(width,offsets,color,lift=0)=>{
   const geometry=new THREE.BufferGeometry(),points=[],indices=[];
   for(const offset of offsets){
    const start=points.length/3;
    for(const [z,y] of fold)points.push(offset-width/2,pcbTop+y+lift,z,offset+width/2,pcbTop+y+lift,z);
    for(let i=0;i<fold.length-1;i++){
     const j=start+i*2;indices.push(j,j+1,j+2,j+1,j+3,j+2);
    }
   }
   geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
   geometry.setIndex(indices);geometry.computeVertexNormals();
   const skin=mesh(geometry,mat(color,{side:THREE.DoubleSide}),0,0,0,tail);
   skin.raycast=()=>{};skin.castShadow=false;return skin;
  };
  strips(.183,[-.025],'#e0dac2').name='dmg-lcd06-flex-film';
  const conductorOffsets=Array.from({length:21},(_,i)=>-.025+(i-10)*.0083);
  strips(.0036,conductorOffsets,'#aaa184',.00065).name='dmg-lcd06-flex-conductors';
  const stiffener=box(.183,.0025,.029,-.025,pcbTop+.08,-.345,mat('#4c93af'),tail);
  stiffener.rotation.x=-1.12;stiffener.name='dmg-lcd06-flex-stiffener';
  stiffener.raycast=()=>{};stiffener.castShadow=false;

  const relief=new THREE.Group();relief.name='dmg-lcd06-rear-fitted-relief';group.add(relief);
  const rearXY=(x,y)=>[((x-26)/360-.5)*W,((y-103)/528-.5)*D];
  // LED legs on the rear are visible even though the lens is on the front.
  for(const [i,[x,y]] of [[350,204],[350,222]].entries()){
   const [px,pz]=rearXY(x,y);
   const pad=box(.017,.0012,.014,px,pcbTop+.00065,pz,metal,relief);
   pad.name='dmg-lcd06-led-pad-'+(i+1);
   const joint=cylinder(.0048,.0028,px,pcbTop+.0023,pz,metal,relief);
   joint.name='dmg-lcd06-led-joint-'+(i+1);
  }
  relief.traverse(o=>{if(o.isMesh){o.raycast=()=>{};o.castShadow=false;}});

  const audio=new THREE.Group();audio.name='dmg-lcd06-speaker-assembly';
  audio.userData.fittedUnderGrille=mounted;
  group.add(audio);
  const [sx,sz]=mounted?[-.173,.484]:[-.145,.385],r=.060;
  const shroud=cylinder(r,.014,sx,pcbTop+.002,sz,black,audio);
  shroud.name='dmg-lcd06-speaker-back-frame';
  cylinder(r*.73,.005,sx,pcbTop+.010,sz,graphite,audio);
  cylinder(r*.55,.016,sx,pcbTop+.018,sz,metal,audio).name='dmg-lcd06-speaker-magnet';
  const terminalPlate=box(.014,.003,.039,sx-r*.70,pcbTop+.010,sz,graphite,audio);
  terminalPlate.name='dmg-lcd06-speaker-terminal-carrier';
  const insulation=mat('#c7a94d',{roughness:.72});
  for(const [i,label] of ['SP1','SP2'].entries()){
   const [px,pz]=i===0?[-.192,.236]:[-.172,.231];
   const terminalX=sx-r*.70,terminalZ=sz+(i===0?-.015:.015);
   const pad=cylinder(.0038,.0013,px,pcbTop+.0007,pz,metal,audio);
   pad.name='dmg-lcd06-board-'+label;
   const lug=box(.009,.002,.007,terminalX,pcbTop+.012,terminalZ,metal,audio);
   lug.name='dmg-lcd06-speaker-'+label;
   const slack=mounted?-.022:-.031;
   const lead=wire(audio,[
    [px,pcbTop+.002,pz],[px-.013,pcbTop+.007,pz+.021],
    [terminalX+slack,pcbTop+.008,(pz+terminalZ)/2],
    [terminalX+slack*.53,pcbTop+.012,terminalZ-.009],
    [terminalX,pcbTop+.013,terminalZ],
   ],.0018,insulation);
   lead.name='dmg-lcd06-harness-'+label;
   lead.userData.endpoints=[pad.name,lug.name];
  }
  // Two raised clipped wire ends next to E3 are visible on both donors.
  // They stop at their exposed tips, not at an imagined second pad.
  for(const [[x1,z1],[x2,z2]] of [
   [[-.111,.017],[-.148,.024]],
   [[-.120,.106],[-.140,.065]],
  ]){
   const lead=wire(audio,[[x1,pcbTop+.001,z1],[(x1+x2)/2,pcbTop+.004,(z1+z2)/2],[x2,pcbTop+.004,z2]],.0015,metal);
   lead.name='dmg-lcd06-observed-clipped-lead';
  }
  audio.traverse(o=>{if(o.isMesh){o.raycast=()=>{};o.castShadow=false;}});
 }
 for(const [ref,kind,x,y,wPx,dPx] of solderFace?LCD06_REAR:LCD06_FRONT){
  const originalId=['bias','speaker'].includes(ref)?ref:'dmg-lcd06-'+ref;
  const id=chipPrefix+originalId;
  const body=new THREE.Group();body.name='dmg-lcd06-part-'+ref;body.userData.componentRef=ref;group.add(body);
  const x0=solderFace?26:23,y0=solderFace?103:95;
  body.position.set(((x-x0)/360-.5)*W,pcbTop,((y-y0)/528-.5)*D);
  const w=wPx/360*W,d=dPx/528*D;
  let h=.014,hot;
  const add=(a,b,c,x,y,z,m)=>box(a,b,c,x,y,z,m,body);
  const cyl=(r,h,x,y,z,m)=>cylinder(r,h,x,y,z,m,body);
  const solid=(a,b,c,m)=>add(a,b,c,0,b/2,0,m);
  if(kind==='screen'){
   h=.043;hot=solid(w,h*.51,d,silk);
   add(w*.93,h*.47,d*.91,0,h*.55,0,rim);
   add(w*.884,h*.18,d*.859,0,h*.85,0,glass);
   for(const [px,pz] of [[-.45,-.45],[.45,-.45],[-.46,.36],[.46,.36]])cyl(.007,.004,w*px,h*.6,d*pz,metal);
  }else if(kind==='film'||kind==='ribbon'){
   h=.003;hot=solid(w,h,d,kind==='film'?rim:silk);
   const n=kind==='ribbon'?21:40;
   for(let i=0;i<n;i++)add(w/n*.48,.001,d*.93,w*((i+.5)/n-.5),h,0,kind==='film'?amber:pin);
  }else if(kind==='speaker'){
   h=.025;const radius=Math.min(w,d)*.496;
   hot=cyl(radius,h,0,h/2,0,black);
   cyl(radius*.94,h*.47,0,h*.86,0,metal);
   cyl(radius*.78,h*.19,0,h*1.10,0,graphite);
   cyl(radius*.30,h*.22,0,h*1.23,0,rim);
   wire(body,[[-radius*.24,.006,-radius*.79],[-radius*.62,.009,-radius*1.25],[-radius*.8,.008,-radius*1.46]],.0021,gold);
  }else if(kind==='cap'||kind==='disc'){
   const r=Math.min(w,d)*.38;
   h=kind==='cap'?.024:.012;
   hot=cyl(r,h,0,h*.51,0,kind==='cap'?black:amber);
   if(kind==='cap')cyl(r*.86,.0015,0,h*1.025,0,metal);
   for(const t of [-1,1])cyl(.003,.002,t*w*.47,.002,0,metal);
  }else if(kind==='contact'||kind==='dpad'||kind==='start'){
   h=.0018;const a=kind==='dpad'?[[.29,0],[-.29,0],[0,.29],[0,-.29]]:[[0,0]];
   for(const [dx,dz] of a){
    const n=7,q=kind==='dpad'?3:1;
    const plate=cyl(Math.min(w,d)*.46/q,h,dx*w,.001,dz*d,graphite);
    hot??=plate;
    for(let i=0;i<n;i++)add(w*.077/q,.0008,d*((i%2?.28:.38)/q),dx*w+((i+.5)/n-.5)*w*.73/q,.0022,dz*d+((i%2?1:-1)*.09*d/q),gold);
   }
  }else if(kind==='ic'||kind==='array'||kind==='transistor'){
   const n=kind==='array'?3:kind==='transistor'?3:ref==='bias'?18:ref==='row-driver'?40:45;
   h=kind==='ic'?.012:.008;
   hot=solid(w*.82,h,d*.82,black);
   for(let i=0;i<n;i++){
    const a=(i>>1)/Math.ceil(n/2)-.5, side=i%2?1:-1;
    add(.005,.002,Math.max(.0008,d*.6/(n/2)),w*.48*side,.002,d*a*.84,metal);
   }
  }else if(kind==='knob'){
   h=.024;hot=cyl(Math.min(w,d)*.49,h,0,h/2,0,black);
   const r=Math.min(w,d)*.49;
   add(w*.66,h*.31,d*.89,-w*.18,h*.155,0,graphite).name='dmg-lcd06-vr1-carrier';
   const teeth=new THREE.InstancedMesh(new THREE.BoxGeometry(.0032,h*.74,.0048),black,32);
   teeth.name='dmg-lcd06-vr1-knurl';
   const tooth=new THREE.Object3D();
   for(let i=0;i<teeth.count;i++){
    const a=i*Math.PI/16;
    tooth.position.set(Math.cos(a)*r,h*.51,Math.sin(a)*r);
    tooth.rotation.y=-a;tooth.updateMatrix();teeth.setMatrixAt(i,tooth.matrix);
   }
   teeth.instanceMatrix.needsUpdate=true;teeth.raycast=()=>{};body.add(teeth);
   cyl(r*.20,.0009,0,h+.0005,0,graphite).name='dmg-lcd06-vr1-hub';
   cyl(r*.081,.0013,0,h+.001,0,metal).name='dmg-lcd06-vr1-spindle';
  }else if(kind==='link'||kind==='wire'||kind==='resistor'||kind==='diode'){
   const inline=w>=d;
   const ends=inline?[[-w/2,.002,0],[0,.004,0],[w/2,.002,0]]:[[0,.002,-d/2],[0,.004,0],[0,.002,d/2]];
   hot=wire(body,ends,.0018,kind==='wire'?gold:metal);
   if(kind==='diode'||kind==='resistor'){
    const piece=cyl(.004,Math.max(w,d)*.57,0,.005,0,kind==='diode'?amber:silk);piece.rotation[inline?'z':'x']=Math.PI/2;
    for(const x of [-1,1]){
     const band=cyl(.0041,.0014,inline?x*w*.12:0,.005,inline?0:x*d*.12,rim);band.rotation[inline?'z':'x']=Math.PI/2;
    }
   }else hot.raycast=()=>{};
  }else{
   h=kind==='led'?.017:.010;hot=solid(w,h,d,kind==='led'?amber:silk);
   if(kind==='clip'){add(w*.72,.003,d*.72,0,h+.001,0,metal);add(w*.24,.012,d*.58,0,h+.006,.001,metal);}
  }
  if(hotspots.has(originalId) && hot){
   const target=add(w*.43,.003,d*.43,0,h+.007,0,invisible);
   target.name='teardown-region-'+id;target.userData.teardownChip=id;target.castShadow=target.receiveShadow=false;
   hot.name='teardown-chip-'+id;hot.userData.teardownChip=id;
   const {x:cx,z:cz}=body.position;
   const p=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([a,b])=>new THREE.Vector3(cx+a*w,pcbTop+h+.009,cz+b*d));
   const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(p),new THREE.LineBasicMaterial({color:'#ffd77d',toneMapped:false,depthTest:false}));
   backing.raycast=()=>{};backing.visible=false;group.add(backing);parts.set(id,{body:hot,backing});
  }
 }
 return {plate:board,width:W,depth:D,parts,center:new THREE.Vector3(0,pcbTop+.015,0)};
}


export const DMG_LCD06_INSTALLED_CHIPS=[
 ['dmg-mounted-bias','Sharp IR3E02 · U1','LCD bias generator','Supplies the LCD bias voltages. This rear-facing board travels with the removed front shell.'],
 ['dmg-mounted-dmg-lcd06-contrast','VR1 · 30 kΩ','Contrast adjustment','Varies the LCD bias reference. The edge of the dial reaches through the side of the closed housing.'],
];

/** Same original LCD-06 revision as Unit #1. Mount heights/clearance are scene-scale. */
export function attachDmgLcd06ToLid({lid,mat,mesh,box,cylinder}){
 const rear=new THREE.Group();
 rear.name='dmg-lcd06-mounted-to-lid';
 // The room lid wraps the exterior clone. Its flat rear surface is local
 // Y=.069; align the underside of the laminate close to that plane and
 // face the components away from the clone's glass and controls.
 rear.rotation.z=Math.PI;
 rear.position.set(0,.068,-.083);
 rear.scale.setScalar(1.12);
 lid.add(rear);
 const model=buildDmgLcd06Exhibit({
  parent:rear,mat,mesh,box,cylinder,floor:-.046,solderFace:true,mounted:true,chipPrefix:'dmg-mounted-'
 });
 model.plate.name='dmg-lcd06-installed-pcb';
 model.plate.userData.detachedStudy=false;
 model.plate.userData.installedStudy=true;
 return {group:rear,...model,cameraNormal:new THREE.Vector3(-.12,1,.1)};
}
