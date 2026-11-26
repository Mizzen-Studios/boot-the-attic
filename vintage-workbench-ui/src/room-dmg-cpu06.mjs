import * as THREE from './vendor/three.module.js';
import {DMG_CPU06_PARSED_PARTS,DMG_CPU06_REAR_PARTS} from './dmg-cpu06-placement-data.mjs';

export const DMG_CPU06_CHIPS=[
 ['dmg06-u1','DMG-CPU B · U1','System chip','Runs games and generates the picture, sound and timings.'],
 ['dmg06-u2','LH5264N4 · U2','Video RAM','8 KiB holds the graphics tiles and tile maps read by the display logic.'],
 ['dmg06-u3','LH5264N4 · U3','Work RAM','8 KiB holds temporary game data.'],
 ['dmg06-u4','IR3R40 · U4','Audio amplifier','Amplifies the Game Boy audio for the speaker and headphone circuit.'],
 ['dmg06-x1','D419A2 · X1','Crystal oscillator','The 4.194304 MHz crystal sets the machine timing.'],
 ['dmg06-p1','P1','Cartridge connector','Connects cartridges to the system buses and power.'],
 ['dmg06-p2','P2','Link port','Connects an external link cable for serial communication.'],
 ['dmg06-p4','P4','LCD ribbon socket','Connects the display and controls in the front case to the motherboard.'],
];
const W=.514,D=.503;
const outline=[[0,0],[1,0],[1,.255],[.988,.255],[.988,.347],[1,.349],[1,.771],[.971,.771],[.956,.783],[.954,.803],[.966,.818],[1,.822],[1,1],[0,1],[0,.825],[.037,.821],[.054,.801],[.056,.781],[.038,.765],[0,.764],[0,.391],[.008,.389],[.008,.145],[0,.143]];
// Large optical apertures. Ordinary vias/drill plating are represented by copper art only.
const holes=[[.046,.161,.018],[.968,.161,.018],[.123,.884,.031],[.898,.883,.031],[.062,.945,.023],[.953,.944,.023],[.436,.332,.016],[.726,.27,.015],[.737,.570,.017],[.931,.492,.015],[.854,.798,.017],[.158,.797,.018]];
const tex=new Map();
function copperMap(side){
 if(typeof document==='undefined')return null;
 if(!tex.has(side)){
  const map=new THREE.TextureLoader().load('/teardown-pcb/dmg-cpu06-'+side+'-copper.png');
  map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;tex.set(side,map);
 }
 return tex.get(side);
}
/** Detached CPU-06; separate optical donor and vector reconstruction sources. */
export function buildDmgCpu06Exhibit({parent,mat,mesh,box,cylinder,floor,solderFace}){
 const circuit=new THREE.Group();parent.add(circuit);
 circuit.name='dmg06-'+(solderFace?'solder':'component');
 const top=floor+.054;
 const shape=new THREE.Shape();
 const coords=(u,v)=>[(u-.5)*W,(.5-v)*D];
 outline.forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](...coords(solderFace?1-x:x,y)));
 shape.closePath();
 for(const [x,y,r] of holes){
  const path=new THREE.Path();
  path.absarc(...coords(solderFace?1-x:x,y),r*W,0,Math.PI*2,true);
  shape.holes.push(path);
 }
 const board=mesh(new THREE.ExtrudeGeometry(shape,{depth:.009,bevelEnabled:false,curveSegments:10}),mat('#45623a'),0,top-.009,0,circuit);
 board.rotateX(-Math.PI/2);board.name='teardown-pcb';board.userData.photoAspect=W/D;board.userData.detachedStudy=true;
 const artwork=new THREE.ShapeGeometry(shape,10);
 const position=artwork.attributes.position,uv=artwork.attributes.uv;
 for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/W+.5,position.getY(i)/D+.5);
 const map=copperMap(solderFace?'solder':'component');
 const copper=mesh(artwork,mat(map?'#f9dfad':'#556742',{...map&&{map,alphaTest:.13},polygonOffset:true,polygonOffsetFactor:-2,roughness:.76,metalness:.06}),0,top+.00008,0,circuit);
 copper.rotateX(-Math.PI/2);copper.raycast=()=>{};copper.castShadow=false;copper.name='dmg06-source-copper';
 box(W*.85,.03,D*.84,0,floor+.015,0,mat('#252627',{roughness:.87}),parent).name='dmg06-display-plinth';
 const parts=new Map();
 const shell=mat('#1e2120'), tin=mat('#c2c4b8',{metalness:.48}), ceramic=mat('#a76239'), cream=mat('#b9a37a'), bodymat=mat('#39423f'), capmat=mat('#283432'), band=mat('#7c3026');
 const data=solderFace?DMG_CPU06_REAR_PARTS:DMG_CPU06_PARSED_PARTS;
 const invisible=mat('#000000',{visible:false});
 const hotspotIds=new Set(DMG_CPU06_CHIPS.map(x=>x[0]));
 for(const [ref,kind,px,py,long,short,n,turn] of data){
  const id='dmg06-'+ref.toLowerCase();
  const group=new THREE.Group();group.name='dmg06-part-'+ref;group.userData.componentRef=ref;
  const [left,upper,right,lower]=solderFace?[44,32,706,692]:[59,43,705,664];
  group.position.set(((px-left)/(right-left)-.5)*W, top,( (py-upper)/(lower-upper)-.5)*D);
  group.rotation.y=turn?Math.PI/2:0;circuit.add(group);
  const w=long*W/(right-left),d=short*D/(lower-upper);
  const h=({qfp:.013,sop:.012,cart:.029,link:.070,dc:.048,switch:.043,wheel:.028,ribbon:.021,spring:.013,terminal:.015,harness:.023,filter:.018,disc:.014,crystal:.018,electrolytic:.026,resistor:.008,diode:.008})[kind];
  let visible;
  const pin=(x,z,dx,dz)=>box(dx,.003,dz,x,.003,z,tin,group);
  if(kind==='resistor'||kind==='diode'||kind==='crystal'){
   pin(0,0,w,d*.22);
   if(kind==='crystal')visible=box(w*.76,h,d,0,h*.55,0,tin,group);
   else{
    visible=cylinder(d*.43,w*.57,0,h*.7,0,kind==='diode'?ceramic:cream,group);visible.rotation.z=Math.PI/2;
    for(let i=-1;i<=1;i++){
     const mark=cylinder(d*.45,w*.036,i*w*.13,h*.7,0,band,group);mark.rotation.z=Math.PI/2;
    }
   }
  }else if(kind==='wheel'||kind==='electrolytic'||kind==='disc'){
   visible=cylinder(Math.min(w,d)*.47,h,0,h*.52,0,kind==='wheel'?shell:kind==='disc'?ceramic:capmat,group);
   if(kind==='disc')visible.rotation.x=Math.PI*.39;
   else cylinder(Math.min(w,d)*.36,.002,0,h+.001,0,kind==='wheel'?bodymat:tin,group);
  }else{
   const contact=kind==='ribbon'||kind==='link'||kind==='switch'||kind==='terminal'||kind==='spring';
   visible=box(w,h,d,0,h*.52,0,kind==='ribbon'?cream:contact?tin:shell,group);
   if(kind==='qfp'||kind==='sop'){
    const m=n/(kind==='qfp'?4:2);
    for(let i=0;i<m;i++){
     const x=w*.92*((i+.5)/m-.5),z=d*.92*((i+.5)/m-.5);
     pin(x,d*.55,w*.65/m,.012);pin(x,-d*.55,w*.65/m,.012);
     if(kind==='qfp'){pin(w*.55,z,.012,d*.65/m);pin(-w*.55,z,.012,d*.65/m);}
    }
    cylinder(.0026,.001,-w*.4,h*1.05,-d*.37,bodymat,group);
   }
   if(kind==='cart'||kind==='ribbon'||kind==='dc'||kind==='link'){
    box(w*.84,.004,d*.17,0,h+.002,-d*.25,shell,group);
    if(kind==='cart'||kind==='ribbon'){
     for(let i=0;i<n;i++)box(w*.37/n,.003,d*.15,w*.79*((i+.5)/n-.5),h+.004,-d*.25,tin,group);
    }
   }
   if(kind==='spring'){
    const pts=Array.from({length:81},(_,i)=>new THREE.Vector3(.015*Math.cos(i/80*Math.PI*8),.01+.033*i/80,.015*Math.sin(i/80*Math.PI*8)));
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),48,.0015,5),tin,0,0,0,group);
   }
  }
  if(hotspotIds.has(id)){
   const x=group.position.x,z=group.position.z,dx=(turn?d:w)/2,dz=(turn?w:d)/2;
   const pts=[[x-dx,z-dz],[x+dx,z-dz],[x+dx,z+dz],[x-dx,z+dz]].map(([xx,zz])=>new THREE.Vector3(xx,top+h+.005,zz));
   const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({color:'#ffd77d',toneMapped:false,depthTest:false}));
   backing.visible=false;backing.raycast=()=>{};circuit.add(backing);
   const target=box(w,.004,d,0,h*1.12,0,invisible,group);
   target.name='teardown-region-'+id;target.userData.teardownChip=id;
   target.castShadow=target.receiveShadow=false;
   visible.name='teardown-chip-'+id;visible.userData.teardownChip=id;
   parts.set(id,{body:visible,backing});
  }
 }
 return {plate:board,width:W,depth:D,parts,center:new THREE.Vector3(0,top+.012,0)};
}
