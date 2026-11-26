import * as THREE from './vendor/three.module.js';

// Original motherboard donor, 1000 × 1342 frame. J114's separate four-conductor
// harness is shown unplugged, as photographed; the curves are not PCB foil.
const starts=[[846,1010],[846,1021],[846,1032],[846,1043]];
const paths=[
 [[813,1027],[786,1054],[774,1093],[780,1132],[804,1159],[857,1170],[912,1169],[935,1175]],
 [[819,1036],[791,1062],[778,1097],[785,1133],[808,1160],[858,1172],[912,1168],[938,1169]],
 [[822,1045],[798,1074],[783,1100],[791,1137],[815,1164],[860,1175],[916,1169],[941,1163]],
 [[825,1053],[805,1080],[789,1105],[796,1139],[821,1160],[864,1168],[918,1165],[944,1157]],
];
const colors=['#8b689f','#d6d0b8','#3f8655','#3c6298'];
export const ATARI_J115_CONTACTS=22;

export function addAtariMainboardJ115({node,s,box,mat,finish}){
 node.name='atari800-mainboard-j115';
 node.userData.positionCount=ATARI_J115_CONTACTS;
 node.userData.pin22AtRear=true;
 // The 22 contacts are grouped along the side facing the power board.
 box(221*s,15*s,17*s,0,7.5*s,0,finish.connector,node);
 box(220*s,6*s,5*s,0,15*s,7*s,finish.connector,node);
 const contact=mat('#a78b63',{metalness:.48,roughness:.47});
 for(const [name,w,h,d,y,z,material] of [
  ['recesses',6,5,1.4,11,9,finish.inset],['contacts',2.4,2,1.6,10.8,9.5,contact],
 ]){
  const row=new THREE.InstancedMesh(new THREE.BoxGeometry(w*s,h*s,d*s),material,ATARI_J115_CONTACTS);
  const transform=new THREE.Matrix4();
  row.name='atari800-j115-'+name;row.raycast=()=>{};
  for(let i=0;i<row.count;i++)row.setMatrixAt(i,transform.makeTranslation((i-10.5)*10*s,y*s,z*s));
  node.add(row);
 }
}

export function addAtariMainboardJ114({parent,width,depth,boardTop,mesh,box,mat}){
 const group=new THREE.Group();group.name='atari800-mainboard-j114';
 group.userData={positionCount:4,plugState:'unplugged as photographed'};
 parent.add(group);
 const s=width/1000,point=(x,z,h)=>new THREE.Vector3((x/1000-.5)*width,boardTop+h*s,(z/1342-.5)*depth);
 const body=mat('#733d2b',{roughness:.72});
 const pin=mat('#aea180',{roughness:.49,metalness:.52});
 const plug=new THREE.Group();plug.name='atari800-j114-unplugged-housing';
 plug.position.copy(point(954,1175,25));plug.rotation.y=-Math.PI*.23;
 group.add(plug);
 for(let i=0;i<starts.length;i++){
  const [x,z]=starts[i];
  box(11*s,2*s,5*s,...point(x+1,z,1.2).toArray(),pin,group).name='atari800-j114-board-terminal';
  const route=[point(x,z,3),...paths[i].map(([px,pz],j)=>point(px,pz,[7,14,18,23,25,25,25,25][j]))];
  const seat=new THREE.Vector3(-10*s,0,(12-i*6.5)*s).applyEuler(plug.rotation).add(plug.position);
  route.push(seat);
  const curve=new THREE.CatmullRomCurve3(route);
  mesh(new THREE.TubeGeometry(curve,28,2.4*s,7,false),mat(colors[i],{roughness:.67}),0,0,0,group).name='atari800-j114-conductor';
 }
 box(22*s,17*s,37*s,0,0,0,body,plug);
 box(15*s,4*s,31*s,1*s,8.5*s,0,body,plug);
 group.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 return group;
}
