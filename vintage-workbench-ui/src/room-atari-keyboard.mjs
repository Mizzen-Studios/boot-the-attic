import * as THREE from './vendor/three.module.js';

export const ATARI_KEYBOARD_CHIPS=[
 ['a8-key-matrix','Keyboard matrix','57 mechanical switches','The main keyboard is scanned in rows and columns by POKEY and the motherboard decoders. The four console buttons are separate and actuate switches on the power and I/O board.'],
 ['a8-key-plug','Keyboard cable · J106','Keyboard connector','The harness carries the keyboard signals to the 18-position J106 header on the motherboard. The cable is unplugged here so the upper cover can be set aside.'],
];

const width=1.29,depth=.455;
export const ATARI_J106=Object.freeze({positions:18,donorBodyFraction:.187});
const rowKeys=[15,14,14,13];
const plugAt=[.24,-.132,.028];

export function attachAtariKeyboardToLid({lid,mesh,box,cylinder,mat,batch,mainboardWidth}){
 const group=new THREE.Group();group.name='atari800-keyboard-assembly';lid.add(group);
 group.position.set(-.061,.053,.141);
 group.userData={keyboardVariant:'representative Hi-Tek',keyCount:57,cableState:'disconnected'};
 const laminate=mat('#946c43',{roughness:.81}),mount=mat('#9a9d94',{roughness:.57,metalness:.42});
 const switchBody=mat('#373735',{roughness:.76}),slider=mat('#b0a38a',{roughness:.78});
 const solder=mat('#b3a17a',{metalness:.58,roughness:.56}),copper=mat('#ae8045',{metalness:.45,roughness:.62});
 const plugBody=mat('#bda579',{roughness:.8}),sheath=mat('#8a8172',{roughness:.74});
 const zHalf=depth/2,xHalf=width/2,bracket=.028;
 const shape=new THREE.Shape();
 for(const [i,[x,z]] of [[-xHalf+bracket,-zHalf],[xHalf-bracket,-zHalf],[xHalf,-zHalf+bracket],[xHalf,zHalf-bracket],[xHalf-bracket,zHalf],[-xHalf+bracket,zHalf],[-xHalf,zHalf-bracket],[-xHalf,-zHalf+bracket]].entries())
  shape[i?'lineTo':'moveTo'](x,-z);
 shape.closePath();
 const mounts=[];
 for(const xSign of [-1,1])for(const zSign of [-1,1]){
  const at=[xSign*(xHalf-.020),zSign*(zHalf-.022)];mounts.push(at);
  const hole=new THREE.Path();hole.absarc(at[0],-at[1],.0047,0,Math.PI*2,true);shape.holes.push(hole);
 }
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:.008,bevelEnabled:false}),laminate,0,0,0,group);
 plate.rotation.x=-Math.PI/2;plate.name='atari800-keyboard-pcb';plate.userData.teardownChip='a8-key-matrix';
 plate.userData.installedStudy=true;plate.userData.photoAspect=width/depth;
 const details=new THREE.Group();details.name='atari800-keyboard-fittings';group.add(details);
 for(const [x,z] of mounts){
  const n=new THREE.Group();n.name='atari800-keyboard-mount';n.position.set(x,0,z);details.add(n);
  cylinder(.0044,.061,0,.028,0,mount,n);
  cylinder(.011,.006,0,-.0028,0,mount,n);
 }
 function switchAt(x,z){
  const n=new THREE.Group();n.name='atari800-key-switch';n.position.set(x,0,z);details.add(n);
  box(.031,.033,.033,0,.024,0,switchBody,n);
  // Slider reaches the keycap plunger (bottom at group-local y .083 at rest).
  box(.020,.046,.020,0,.062,0,slider,n);
  // Short terminal relief only; no undocumented inter-switch PCB tracks.
  for(const sign of [-1,1]){
   cylinder(.0061,.0006,sign*.014,-.0005,0,copper,n);
   cylinder(.0038,.003,sign*.014,-.0013,0,solder,n);
  }
 }
 rowKeys.forEach((count,row)=>{
  for(let i=0;i<count;i++)
   switchAt(((i+.5)/count-.5)*1.17+(row===1?.013:row===2?.021:0),-.160+row*.079);
 });
 switchAt(-.015,.163);
 for(const x of [-.252,.221])box(.029,.047,.031,x,.033,.163,switchBody,details);
 batch(details);
 details.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 const plug=new THREE.Group();plug.name='atari800-keyboard-unplugged-j106';plug.position.set(...plugAt);group.add(plug);
 const plugWidth=mainboardWidth*ATARI_J106.donorBodyFraction;
 plug.userData.contactPitch=plugWidth/ATARI_J106.positions;
 const body=box(plugWidth,.023,.024,0,0,0,plugBody,plug);
 body.name='atari800-keyboard-plug-body';body.userData.teardownChip='a8-key-plug';
 for(let i=0;i<ATARI_J106.positions;i++){
  const slot=box(plug.userData.contactPitch*.48,.008,.002,(i-(ATARI_J106.positions-1)/2)*plug.userData.contactPitch,0,-.012, switchBody,plug);
  slot.name='atari800-keyboard-plug-position';slot.raycast=()=>{};
 }
 const relief=box(plugWidth*.85,.018,.011,0,.004,.014,plugBody,plug);relief.raycast=()=>{};
 const start=new THREE.Vector3(.325,.012,-.204),end=plug.position.clone().add(new THREE.Vector3(0,0,.016));
 const points=[start,new THREE.Vector3(.325,-.055,-.187),new THREE.Vector3(.291,-.095,-.105),
  new THREE.Vector3(end.x,-.116,end.z+.023),end];
 const curve=new THREE.CatmullRomCurve3(points);
 const harness=mesh(new THREE.TubeGeometry(curve,20,.009,8,false),sheath,0,0,0,group);
 harness.name='atari800-keyboard-disconnected-harness';harness.raycast=()=>{};
 const outline=(part)=>{
  const material=new THREE.LineBasicMaterial({color:'#fbc97f'});
  const edges=new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry),material);
  part.add(edges);edges.name='atari800-keyboard-selection';edges.visible=false;edges.raycast=()=>{};
  return {body:part,backing:edges};
 };
 // During board focus, look at the solder face of the separately parked lid.
 return {group,plate,width,depth,center:new THREE.Vector3(0,-.016,0),cameraNormal:new THREE.Vector3(.12,-1,-.15),
  parts:new Map([['a8-key-matrix',outline(plate)],['a8-key-plug',outline(body)]])};
}
