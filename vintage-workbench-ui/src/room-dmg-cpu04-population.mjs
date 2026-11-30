import * as THREE from './vendor/three.module.js';

const sourceWidth=886,sourceHeight=898;
const photoU=x=>x*.001115-.025;
const photoV=y=>y*.000670+.042;
// Package bodies observed on Gekkio's DMG-CPU-04 Unit #1. Positions
// are pixel centres, not pads. Dimensions and lead shapes are approximate.
const parts=[
 ['DA1','black',181,83,17,65],['DA2','black',211,82,21,65],
 ['DA3','black',238,82,20,63],['DA4','black',269,82,21,63],
 ['ceramic-near-DA1','disc',175,139,24,27],['ceramic-near-DA2','disc',207,138,23,30],
 ['ceramic-near-DA3','disc',229,137,27,30],['ceramic-near-DA4','disc',256,136,19,26],
 ['C12','disc',435,39,34,34],['C13','disc',591,39,34,34],
 ['C6','electro',516,101,30,60],
 ['upper-right-axial','resistor',630,64,16,36],
 ['R1','resistor',228,188,35,15],['R2','resistor',229,211,35,15],
 ['R3','resistor',228,232,35,15],['R4','resistor',458,88,36,15],
 ['C21','disc',249,264,33,17],['ceramic-under-link-port','disc',114,296,41,15],
 ['ceramic-at-volume-wheel','disc',108,320,63,14],
 ['small-axial-beside-crystal','diode',196,319,17,19],
 ['axial-beside-crystal','resistor',222,323,16,35],
 ['ceramic-under-crystal','disc',238,376,35,18],
 ['C3','electro',332,384,63,34],['C4','electro',338,455,74,41],
 ['lower-left-axial','resistor',206,440,15,37],['R6','resistor',226,440,16,39],
 ['left-edge-ceramic','disc',72,526,17,35],
 ['C14','disc',615,350,35,35],
 ['right-upper-ceramic','disc',721,111,18,34],['right-middle-ceramic','disc',718,163,15,34],
 ['right-lower-ceramic','disc',722,240,17,39],['right-axial','diode',693,136,20,37],
 ['C7','disc',779,264,42,18],['C5','electro',797,423,70,42],
];
const palette={black:'#242927',disc:'#aa572f',electro:'#242b29',resistor:'#ccbb8a',diode:'#864928'};
// Learning labels. Each title says what the part is and the first sentence says
// what it does (the visible tooltip shows only that sentence). The rendered shape
// is never the identity: boxes, bands and colours are photo-registered stand-ins.
// The marker names in `parts` locate bodies in the photograph; the only ones taught
// as identified parts are DA1-DA4, R1-R3 and C21, from these sources:
//  [map]  Silvestron DMG-CPU-04 board map (same author as the map of DMG-01):
//         https://boardmaps.silvestron.com/nintendo-game-boy/DMG-01
//         CPU board DA1-DA4 are DA216 parts; C21 is the crystal load capacitor
//         (the map lists 27 pF). The LCD assembly reuses some designators and carries
//         DAN215 joypad arrays; those are different parts and are not described here.
//  [tm]   Nintendo Game Boy Technical Manual, model 18404, CPU schematic and parts
//         list p2-9 (PDF page 20): four DA216, 32-pin cartridge connector, 4.194304 MHz
//         crystal X1, 6-pin external link connector.
//         https://markfixesstuff.com/wp-content/uploads/2026/11/Nintendo-Game-Boy-Technical-Manual-World-Class-Service.pdf#page=20
//  [g06]  Gekkio's measured DMG-CPU-06 schematic, sheet 4: link-port protection
//         arrays, series resistors R1-R4 (220 ohms) and suppression capacitors.
//         https://github.com/Gekkio/gb-schematics/blob/main/DMG-CPU-06/schematic/DMG-CPU-06.pdf
// R4 is only a likely resistor. CPU-06 places R4 in the link-port series group, but the
// photo location used for R4 here is not corroborated as that net on CPU-04, so R4 is not named as one.
// Revision limit: the photographed donor is DMG-CPU-04 (Gekkio's console #1,
// https://gbhwdb.gekkio.fi/consoles/dmg/gekkio-1.html). CPU-06 corroborates the
// circuit role only; its component values and pin mappings are not copied to CPU-04.
const daLesson=[
 'Limits voltage spikes from the Game Link cable before they reach the processor.',
 'The parts list shows four DA216 arrays; this model does not map which link-port line each one covers.',
 'These are not the DAN215 joypad arrays on the LCD assembly, and CPU-06 pin mappings are not copied.',
].join(' ');
const seriesLesson=[
 'Sits in series with a Game Link signal to limit transient current and help tame the signal.',
 'The measured DMG-CPU-06 uses 220 ohms for R1 to R4; this CPU-04 value was not read and is not assumed.',
].join(' ');
const identified={
 ...Object.fromEntries(['DA1','DA2','DA3','DA4'].map(ref=>[ref,[ref+' · DA216 protection array',daLesson]])),
 ...Object.fromEntries(['R1','R2','R3'].map(ref=>[ref,[ref+' · Link-port series resistor',seriesLesson]])),
 C21:['C21 · Crystal load capacitor',
  'Loads the 4.194304 MHz crystal with a small capacitance so it oscillates at its intended frequency. The board map lists 27 pF; the donor’s marking was not read.'],
};
// Placements whose circuit role is not verified: name the likely part family and
// teach what that family does in general, without naming a signal or a value.
const unverified={
 disc:['ceramic capacitor','Small capacitors like this shunt fast electrical noise; the exact signal this one filters hasn’t been verified.',
  'The model draws this body from the photograph and does not read its marking, so the value is unknown.'],
 electro:['electrolytic capacitor','Larger capacitors like this smooth supply voltage or pass changing signals while blocking steady DC; the exact circuit this one serves hasn’t been verified.',
  'The band on the model is a visual cue only; polarity and value are not read from it.'],
 resistor:['resistor','Resistors like this limit current or set a voltage level; the exact job of this one hasn’t been verified.',
  'The three red bands on the model are decoration, not a decoded value.'],
 diode:['diode','Diodes like this pass current in one direction and block it in the other, which protects circuits or steers signals; the exact job of this one hasn’t been verified.',
  'Diode is the likely family from the photograph; the marking was not read.'],
};
const where={
 'ceramic-near-DA1':'near DA1','ceramic-near-DA2':'near DA2','ceramic-near-DA3':'near DA3','ceramic-near-DA4':'near DA4',
 'upper-right-axial':'upper right','ceramic-under-link-port':'under link port','ceramic-at-volume-wheel':'at volume wheel',
 'small-axial-beside-crystal':'beside crystal','axial-beside-crystal':'beside crystal','ceramic-under-crystal':'under crystal',
 'R4':'upper middle','lower-left-axial':'lower left','left-edge-ceramic':'left edge','right-upper-ceramic':'upper right edge',
 'right-middle-ceramic':'right middle','right-lower-ceramic':'right lower','right-axial':'right side',
};
function describePart(ref,kind){
 if(identified[ref])return identified[ref];
 const family=unverified[kind];
 if(!family)throw new Error('DMG-CPU-04 body '+ref+' has no verified identity or likely part family');
 const place=where[ref]??(/^[CR]\d+$/.test(ref)?ref+' position':'');
 return ['Likely '+family[0]+(place?', '+place:''),family[1]+' '+family[2]];
}
let opticalTexture;
function loadArtwork(){
 if(typeof document==='undefined')return;
 if(!opticalTexture){
  opticalTexture=new THREE.TextureLoader().load('/teardown-pcb/dmg-cpu04-observed-front.png');
  opticalTexture.colorSpace=THREE.SRGBColorSpace;
  opticalTexture.anisotropy=4;
 }
 return opticalTexture;
}
export function addDmgCpu04Population({shape,width,depth,boardTop,parent,box,mesh,mat,batch}){
 const group=new THREE.Group();group.name='dmg-cpu04-source-registered-population';parent.add(group);
 const leads=mat('#b6af98',{metalness:.57,roughness:.46}),stripe=mat('#873738'),capEnd=mat('#a6a9a8',{metalness:.53});
 const finishes=Object.fromEntries(Object.entries(palette).map(([kind,color])=>[kind,mat(color,{roughness:.51})]));
 const worldScale=Math.min(width,depth);
 const details=new THREE.Group();group.add(details);
 const chips=new Map();
 for(const [ref,kind,px,py,pw,pd] of parts){
  const x=(photoU(px)-.5)*width,z=(photoV(py)-.5)*depth;
  const w=pw*.001115*width,d=pd*.000670*depth;
  const y=worldScale*(kind==='black'?.045:kind==='electro'?.027:kind==='disc'?.023:.015);
  const envelope=box(w,y,d,x,boardTop+y/2,z,finishes[kind],group);
  envelope.name='dmg-cpu04-fitted-'+ref;envelope.userData.photoBodyCentre=[px,py];
  const id='dmg-cpu04-fitted-'+ref.toLowerCase();
  if(chips.has(id))throw new Error('Duplicate DMG-CPU-04 fitted body id: '+id);
  envelope.userData.teardownChip=id;
  const [label,info]=describePart(ref,kind);
  chips.set(id,{body:envelope,backing:null,label,info});
  const longX=w>=d;
  if(kind!=='black'){
   for(const side of [-1,1]){
    const leadW=longX?w*.17:w*.22,leadD=longX?d*.20:d*.15;
    box(leadW,y*.24,leadD,x+(longX?side*w*.56:0),boardTop+y*.12,z+(longX?0:side*d*.56),leads,details);
   }
  }
  if(kind==='resistor'){
   for(const bx of [-.24,0,.24])box(longX?w*.10:w*.91,y*.20,longX?d*.91:d*.10,
     x+(longX?bx*w:0),boardTop+y,z+(longX?0:bx*d),stripe,details);
  }
  if(kind==='electro')box(longX?w*.10:w*.91,y*.21,longX?d*.91:d*.10,
    x+(longX?w*.44:0),boardTop+y*.9,z+(longX?0:d*.44),capEnd,details);
 }
 // The Unit #1 bottom edge has two different stamped clips: a conical
 // spring at battery negative and a formed, slightly raised tongue at
 // positive. Each uses the three photo-visible straps into the PCB edge.
 const battery=new THREE.Group();battery.name='dmg-cpu04-battery-assembly';group.add(battery);
 const bright=mat('#a6a395',{roughness:.37,metalness:.67});
 const brass=mat('#a69162',{roughness:.44,metalness:.62,side:THREE.DoubleSide});
 const coord=(x,z,y)=>new THREE.Vector3((photoU(x)-.5)*width,boardTop+y,(photoV(z)-.5)*depth);
 function strap(cx,points){
  const vertices=[],indices=[];
  for(const [z,y,pixelWidth] of points){
   for(const side of [-1,1])vertices.push(...coord(cx+side*pixelWidth/2,z,y).toArray());
   if(vertices.length>6){
    const n=vertices.length/3-2;indices.push(n-2,n-1,n,n-1,n+1,n);
   }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const strip=mesh(geometry,brass,0,0,0,battery);
  strip.name='dmg-cpu04-battery-strap';
 }
 for(const cx of [193,241,283,624,669,721]){
  strap(cx,[[731,.005,21],[779,.004,19],[791,.013,16],[804,.014,16]]);
 }
 for(const [cx,z,ww,terminal] of [[225,801,135,'minus'],[687,801,147,'plus']]){
  const center=coord(cx,z,.014);
  const lug=box(ww*.001115*width,.003,30*.000670*depth,center.x,center.y,center.z,brass,battery);
  lug.name='dmg-cpu04-battery-base-'+terminal;
 }
 const windings=Array.from({length:101},(_,i)=>{
  const t=i/100,angle=t*Math.PI*8;
  const x=224+(36-13*t)*Math.cos(angle);
  const y=.018+(.014-.005*t)*Math.sin(angle);
  return coord(x,803+79*t,y);
 });
 const coil=new THREE.CatmullRomCurve3(windings);
 mesh(new THREE.TubeGeometry(coil,100,.0016,6),bright,0,0,0,battery).name='dmg-cpu04-battery-negative-spring';
 const pad=coord(689,799,.017);
 const tongue=mesh(new THREE.CylinderGeometry(.018,.019,.006,20),bright,pad.x,pad.y,pad.z,battery);
 tongue.scale.z=.43;
 tongue.name='dmg-cpu04-battery-positive-tongue';
 battery.traverse(o=>{if(o.isMesh){o.raycast=()=>{};o.castShadow=false;}});
 // Front-facing solder/test lands visible above the CPU in the same
 // photograph; leave each centre isolated rather than assigning a net.
 const lands=new THREE.Group();lands.name='dmg-cpu04-front-observed-lands';group.add(lands);
 const pads=[
  [315,59,9],[337,59,9],[359,59,9],[315,80,8],[337,80,8],[359,80,8],
  [286,77,3],[297,81,3],[301,107,4],[315,108,4],[330,112,4],[347,101,4],
 ];
 const tin=mat('#b7b3a0',{metalness:.55,roughness:.40});
 for(const [px,py,r] of pads){
  const x=(photoU(px)-.5)*width,z=(photoV(py)-.5)*depth;
  const radius=r*.00094*width;
  const geo=new THREE.SphereGeometry(radius,9,6,0,Math.PI*2,0,Math.PI*.58);
  const relief=mesh(geo,tin,x,boardTop+.0004,z,lands);
  relief.name='dmg-cpu04-front-land-solder';
  relief.userData.photoCentre=[px,py];
  relief.scale.set(1,.57,1);
  relief.raycast=()=>{};relief.castShadow=false;
 }
 batch(details);
 const art=new THREE.ShapeGeometry(shape,12),{position,uv}=art.attributes;
 for(let i=0;i<position.count;i++){
  const u=position.getX(i)/width+.5,v=.5-position.getY(i)/depth;
  uv.setXY(i,(u-photoU(0))/(photoU(sourceWidth)-photoU(0)),1-(v-photoV(0))/(photoV(sourceHeight)-photoV(0)));
 }
 const map=loadArtwork();
 const routes=mesh(art,mat('#ffffff',{map:map??null,visible:Boolean(map),alphaTest:.45,polygonOffset:true,polygonOffsetFactor:-1}),0,boardTop+.0001,0,group);
 routes.name='dmg-cpu04-visible-optical-routes';routes.userData.routeArtwork=true;routes.rotation.x=-Math.PI/2;routes.raycast=()=>{};routes.castShadow=false;routes.receiveShadow=false;
 Object.defineProperty(chips,'group',{value:group});
 return chips;
}
