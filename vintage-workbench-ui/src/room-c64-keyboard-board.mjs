import * as THREE from './vendor/three.module.js';
import {C64_KEYBOARD_ASPECT} from './room-board-metadata.mjs';

export {C64_KEYBOARD_ASPECT};
export const C64_KEYBOARD_CHIPS=[
 ['c64-key-matrix','Mitsumi key contacts','Conductive rubber and carbon pads','A plunger bridges a pair of contacts when pressed. The CIA scans the keyboard matrix. The separate Shift Lock switch has two hard-wired leads.'],
 ['c64-key-cable','Keyboard cable · CN1','20 positions, 18 wired','The loose keyboard plug fits the single-row CN1 header. Eighteen wires serve the keyboard; pin 2 is the key and the keyboard does not use the +5 V position. The plug stays disconnected in this teardown.'],
];
const dead=()=>{};

export function mountC64Keyboard({lid,box,mesh,cylinder,mat,batch}){
 const group=new THREE.Group();group.name='c64-keyboard-mounted';lid.add(group);
 group.position.set(-.022,.053,.044);
 const brown=mat('#684c33',{roughness:.73}),plastic=mat('#242623',{roughness:.77});
 const metal=mat('#ada89c',{metalness:.45,roughness:.48}),solder=mat('#bfb098',{metalness:.53,roughness:.54});
 const body=mat('#35322a',{roughness:.68}),wire=mat('#a8a08b',{roughness:.77});
 const width=1.30,depth=.415;
 // Representative KSR-A66YF dimensions in the installed case datum. The
 // rectangular cutout accommodates the separate mechanical locking switch.
 const shape=new THREE.Shape();
 [[-.65,-.2075],[.65,-.2075],[.65,.115],[.579,.115],[.579,.2075],
  [-.65,.2075]].forEach(([x,z],i)=>shape[i?'lineTo':'moveTo'](x,-z));
 shape.closePath();
 // 23 screws hold the board to the carrier on the reference specimen, plus
 // eight larger screws outside the PCB that retain the carrier in the case.
 const screws=[...Array.from({length:11},(_,i)=>[-.61+.12*i,-.186]),
  ...Array.from({length:11},(_,i)=>[-.61+.115*i,.176]),[.563,.026]];
 for(const [x,z] of screws){
  const hole=new THREE.Path();hole.absarc(x,-z,.0028,0,2*Math.PI,true);shape.holes.push(hole);
 }
 const shiftX=-.51,shiftZ=.014;
 const hole=new THREE.Path();
 [[-.027,-.019],[.027,-.019],[.027,.019],[-.027,.019]].forEach(([x,z],i)=>hole[i?'lineTo':'moveTo'](shiftX+x,-(shiftZ+z)));
 hole.closePath();shape.holes.push(hole);
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:.0055,bevelEnabled:false}),brown,0,0,0,group);
 plate.name='c64-keyboard-pcb';plate.rotation.x=-Math.PI/2;
 Object.assign(plate.userData,{installedStudy:true,photoAspect:C64_KEYBOARD_ASPECT,teardownChip:'c64-key-matrix'});
 const partsGroup=new THREE.Group();partsGroup.name='c64-keyboard-fittings';group.add(partsGroup);
 for(const [x,z] of screws)cylinder(.0051,.003,x,-.0012,z,metal,partsGroup).name='c64-keyboard-pcb-screw';
 for(const z of [-.219,.216])for(const x of [-.592,-.190,.208,.609]){
  cylinder(.0068,.036,x,.027,z,plastic,partsGroup);
  cylinder(.009,.004,x,.007,z,metal,partsGroup).name='c64-keyboard-carrier-screw';
 }
 const plunger=(x,z)=>{
  const key=new THREE.Group();key.name='c64-keyboard-plunger';key.position.set(x,0,z);partsGroup.add(key);
  box(.032,.041,.032,0,.026,0,plastic,key);
  cylinder(.008,.008,0,.009,0,body,key);
 };
 // 65 plungers plus the separately wired shift lock make 66 physical keys.
 const rows=[16,15,15,15];
 rows.forEach((count,row)=>{
  for(let k=0;k<count;k++){
   if(row===2&&k===1)continue;
   plunger(-.595+(k+.5)*1.135/count,-.139+row*.079);
  }
 });
 for(let row=0;row<4;row++)plunger(.605,-.139+row*.079);
 plunger(-.035,.180);
 box(.049,.041,.034,shiftX,.009,shiftZ,plastic,partsGroup).name='c64-keyboard-shift-lock';
 const curve=(p,r,m,owner,name)=>{
  const path=new THREE.CatmullRomCurve3(p.map(v=>new THREE.Vector3(...v)));
  const o=mesh(new THREE.TubeGeometry(path,12,r,7,false),m,0,0,0,owner);
  o.name=name;o.raycast=dead;return o;
 };
 for(const sign of [-1,1]){
  const z=shiftZ+sign*.011;
  cylinder(.004,.002,shiftX+.042,-.0007,z,solder,partsGroup);
  curve([[shiftX+.008,-.006,z],[shiftX+.028,-.007,z],[shiftX+.042,-.001,z]],
   .0013,metal,group,'c64-shift-lock-lead');
 }
 batch(partsGroup);partsGroup.traverse(o=>{if(o.isMesh)o.raycast=dead;});
 // The connector carries a single line with one blocked position. Contact
 // numbering is deliberately not copied onto the perspective model.
 const plug=new THREE.Group();plug.name='c64-keyboard-unplugged-cn1';group.add(plug);
 plug.position.set(-.24,-.113,-.137);
 const contour=new THREE.Shape();
 contour.moveTo(-.101,-.0105);contour.lineTo(.101,-.0105);contour.lineTo(.101,.0105);
 contour.lineTo(-.101,.0105);contour.closePath();
 for(let i=0;i<20;i++){
  if(i===18)continue;
  const x=(i-9.5)*.0094,y=.0008,r=.00255,h=.0034;
  const slot=new THREE.Path();
  slot.moveTo(x-r,y-h);slot.lineTo(x-r,y+h);slot.lineTo(x+r,y+h);slot.lineTo(x+r,y-h);slot.closePath();
  contour.holes.push(slot);
  const contact=box(.0043,.005,.001,x,y,-.0077,solder,plug);
  contact.name='c64-keyboard-contact-aperture';contact.raycast=dead;
 }
 const shell=mesh(new THREE.ExtrudeGeometry(contour,{depth:.006,bevelEnabled:false}),body,0,0,-.014,plug);
 shell.name='c64-keyboard-plug-body';shell.userData.teardownChip='c64-key-cable';
 shell.userData.keyedPosition=18;
 const back=box(.202,.021,.017,0,0,.003,body,plug);back.userData.teardownChip='c64-key-cable';
 const harness=new THREE.Group();harness.name='c64-keyboard-harness';group.add(harness);
 const terminations=new THREE.Group();terminations.name='c64-keyboard-harness-terminations';group.add(terminations);
 const end=plug.position.clone(),activePositions=[];
 // There are 16 matrix lines, the RESTORE line and ground. The plus-five
 // position (4) is not wired on this representative passive keyboard and
 // pin 2 is the physical key. Pin 1 is the positive-X end of the plug.
 for(let i=0;i<20;i++){
  const pin=20-i;
  if(pin===2||pin===4)continue;
  activePositions.push(pin);
  const separation=(activePositions.length-9.5)*.0054;
  const plugX=(i-9.5)*.0094;
  const startX=-.436+separation;
  cylinder(.003,.0015,startX,-.0008,-.146,solder,terminations);
  curve([[startX,-.001,-.146],[-.407+separation,-.049,-.169],
   [-.337+separation,-.113,-.086],[end.x+plugX,end.y+.0008,end.z+.0115]],
   .0018,wire,harness,'c64-keyboard-harness-strand');
 }
 harness.userData.wiredPins=activePositions;
 terminations.userData.solderLands=activePositions.length;
 for(const assembly of [harness,terminations]){
  batch(assembly);assembly.traverse(o=>{if(o.isMesh)o.raycast=dead;});
 }
 const highlight=part=>{
  const backing=new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry),new THREE.LineBasicMaterial({color:'#fbc97f'}));
  backing.visible=false;backing.name='c64-keyboard-selection';backing.raycast=dead;part.add(backing);
  return {body:part,backing};
 };
 return {group,plate,width,depth,center:new THREE.Vector3(0,-.021,0),cameraNormal:new THREE.Vector3(.12,-1,-.14),
  parts:new Map([['c64-key-matrix',highlight(plate)],['c64-key-cable',highlight(shell)]])};
}
