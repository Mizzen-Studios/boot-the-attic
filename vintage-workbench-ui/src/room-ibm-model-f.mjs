import * as THREE from './vendor/three.module.js';
import {maskFrame,outline,holes,opticalPixels,solderXY,opticalBits} from './ibm-model-f-type2-data.mjs';

const width=1.29,depth=.387,boardTop=.040,thickness=.004;
const [x0,y0,x1,y1]=maskFrame,tilesX=x1-x0,tilesY=y1-y0;
const x=p=>((p-x0)/tilesX-.5)*width;
const z=p=>((p-y0)/tilesY-.5)*depth;
const dead=()=>{};
const photoAspect=width/depth;
import {IBM_MODEL_F_KEY} from './room-teardown-catalog.mjs';
export {IBM_MODEL_F_KEY};
export const IBM_MODEL_F_CHIPS=[
 ['ibm-f-key-matrix','Capacitive key matrix','Capacitive key matrix','A buckling spring tips a plastic flipper toward the paired electrodes. The electronics read the change in capacitance; the flipper does not short contacts.'],
 ['ibm-f-key-logic','Controller peninsula','Type 2 controller','The controller scans the rows and columns, then sends make and break codes to the IBM PC. The model shows visible solder joints; the package side is not photographed.'],
 ['ibm-f-key-harness','Cable lands','Keyboard data and power','This cable carries power, ground, clock and data to the system unit. On the common Type 2 configuration the DIN reset contact is not used.'],
];
export const IBM_MODEL_F_PHOTO={
 key:IBM_MODEL_F_KEY,aspect:photoAspect,title:'Model F keyboard PCB',heading:'IBM Model F · Type 2 · 6173520',
 source:'https://commons.wikimedia.org/wiki/File:IBM_Model_F_XT_PCB.png',author:'Wodan',license:'CC BY-SA 4.0',
 regions:Object.fromEntries(IBM_MODEL_F_CHIPS.map(([key])=>[key,[]])),
 note:'An original 83-key PC/XT pad card, opened in its desk position. Optical marks and solder relief follow the 6173520 donor. This common Type 2 is not the very first 5150’s Type 1 keyboard.',
};
export function modelFSolderRGBA(){
 const rgba=new Uint8Array(tilesX*tilesY*4).fill(255);
 const data=atob(opticalBits);
 let encoded=0,position=0,pixels=0;
 while(encoded<data.length){
  let value=0,shift=0,byte;
  do{
   if(encoded>=data.length||shift>21)throw Error('Invalid Model F artwork');
   byte=data.charCodeAt(encoded++);value+=(byte&127)*2**shift;shift+=7;
  }while(byte&128);
  const run=value>>1,end=position+run;
  if(run<1||end>tilesX*tilesY)throw Error('Invalid Model F artwork span');
  if(value&1)pixels+=run;
  else for(let p=position;p<end;p++)rgba[p*4+3]=0;
  position=end;
 }
 if(position!==tilesX*tilesY||pixels!==opticalPixels)throw Error('Incomplete Model F artwork');
 return {rgba,pixels};
}
export function mountIbmModelF({board,original,mesh,box,roundBox,mat}){
 const group=new THREE.Group();group.name='ibm-model-f-open-keyboard';group.visible=false;board.add(group);
 const shape=new THREE.Shape();
 outline.forEach(([a,b],i)=>shape[i?'lineTo':'moveTo'](x(a),-z(b)));
 shape.closePath();
 for(const [a,b,r] of holes){
  const path=new THREE.Path();path.absellipse(x(a),-z(b),r*width/tilesX,r*depth/tilesY,0,Math.PI*2,true);shape.holes.push(path);
 }
 const slot=new THREE.Path();
 [[934,155],[988,155],[988,177],[934,177]].forEach(([a,b],i)=>slot[i?'lineTo':'moveTo'](x(a),-z(b)));
 slot.closePath();shape.holes.push(slot);
 const shell=mat('#b7a986',{roughness:.74}),steel=mat('#b9b49f',{metalness:.34,roughness:.62}),
  boardMat=mat('#266357',{roughness:.66}),silver=mat('#bdc9b9',{metalness:.42,roughness:.53});
 // Park the omitted barrel/key assembly off-screen, but keep the board and
 // metal backing nested over the lower keyboard housing in desk coordinates.
 roundBox(1.42,.075,.43,0,0,0,shell,group,.018).name='ibm-model-f-lower-housing';
 roundBox(1.34,.013,.397,0,.023,.007,steel,group,.010).name='ibm-model-f-steel-carrier';
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false}),boardMat,0,boardTop-thickness,0,group);
 plate.name='ibm-model-f-pad-card';plate.rotation.x=-Math.PI/2;
 Object.assign(plate.userData,{installedStudy:true,photoAspect});
 const {rgba}=modelFSolderRGBA();
 const map=new THREE.DataTexture(rgba,tilesX,tilesY,THREE.RGBAFormat);map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearFilter;map.needsUpdate=true;
 const plane=new THREE.PlaneGeometry(width,depth),uv=plane.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
 const ink=mat('#7bae90',{map,alphaTest:.44,roughness:.73,metalness:.13});
 ink.addEventListener('dispose',()=>map.dispose());
 const copper=mesh(plane,ink,0,boardTop+.00016,0,group);
 copper.name='ibm-model-f-matrix-optical';copper.rotation.x=-Math.PI/2;copper.castShadow=false;copper.raycast=dead;
 // Source-side conductive relief is measured as highlight islands, not as
 // an inferred component-board map. Bundle this static detail into one draw.
 const bumpShape=new THREE.SphereGeometry(.00158,6,4);
 const joints=new THREE.InstancedMesh(bumpShape,silver,solderXY.length),dummy=new THREE.Object3D();
 for(const [i,[a,b]] of solderXY.entries()){
  dummy.position.set(x(a),boardTop+.00025,z(b));dummy.scale.set(1,.54,1);dummy.updateMatrix();
  joints.setMatrixAt(i,dummy.matrix);
 }
 joints.name='ibm-model-f-solder-landmarks';joints.raycast=dead;group.add(joints);
 for(const row of [61,72])for(let col=0;col<5;col++){
  const datum=box(.009,.001,.007,x(765+col*13),boardTop+.001,z(row),silver,group);
  datum.name='ibm-model-f-cable-land';datum.raycast=dead;
 }
 for(const a of [720,776,1055,223]){
  const hole=holes.find(([u])=>Math.abs(u-a)<3);
  if(!hole)continue;
  const [u,v,r]=hole;
  const ring=mesh(new THREE.TorusGeometry(r*width/tilesX,.001,6,10),steel,x(u),boardTop+.0006,z(v),group);
  ring.name='ibm-model-f-registered-fastener';ring.rotation.x=-Math.PI/2;ring.raycast=dead;
 }
 const parts=new Map();
 function region(id,a,b,c,d){
  const key='ibm-f-key-'+id,left=x(a),right=x(c),back=z(b),front=z(d),h=boardTop+.006;
  const body=box(right-left,.001,front-back,(left+right)/2,h,(back+front)/2,mat('#000',{visible:false}),group);
  body.name='teardown-chip-'+key;body.userData.teardownChip=key;
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
   [[left,back],[right,back],[right,front],[left,front]].map(([X,Z])=>new THREE.Vector3(X,h+.002,Z))),
   new THREE.LineBasicMaterial({color:'#ffdc87',depthTest:false,toneMapped:false}));
  backing.visible=false;backing.raycast=dead;group.add(backing);parts.set(key,{body,backing});
 }
 region('matrix',90,226,1304,529);region('logic',837,55,1196,154);region('harness',750,51,830,83);
 const from=new THREE.Matrix4(),to=new THREE.Matrix4();
 return {group,surface:plate,width,depth,parts,center:new THREE.Vector3(0,boardTop,.006),cameraNormal:new THREE.Vector3(.04,1,.27),
  installed:true,onlyWhenFocused:true,sync(){
   board.updateWorldMatrix(true,false);original.updateWorldMatrix(true,false);
   from.copy(board.matrixWorld).invert();to.multiplyMatrices(from,original.matrixWorld);
   to.decompose(group.position,group.quaternion,group.scale);
  }};
}
