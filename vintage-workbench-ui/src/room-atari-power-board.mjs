import * as THREE from './vendor/three.module.js';
import {addAtariPowerOpticalSpans} from './room-atari-power-copper.mjs';

import {buildAtariRfBView} from './room-atari-rf-b.mjs';

export const ATARI_POWER_CHIPS=[
 ['a8-rf','A203 · RF modulator','TV signal','Blends the Atari’s picture and sound into a TV antenna signal. This cutaway uses the documented CA012174 service module; the factory-fitted subrevision is unverified.'],
 ['a8-j201','J201 · 22-pin mainboard connector','Mainboard interconnect','Takes the regulated supplies and other signals between the right-hand power/I/O board and the Atari 800 motherboard.'],
 ['a8-j202','J202 · four-pin connector','Separate four-pin interconnect','This connector and its cable are separate from J201; the sideboard is connected to the motherboard by both.'],
 ['a8-s204','S204 · Reset','Reset switch','The uppermost of the four board-mounted switches under the front-right console keys requests a system reset.'],
 ['a8-s205','S205 · Option','Option switch','Sends the state of the console Option key to the game or operating system.'],
 ['a8-s206','S206 · Select','Select switch','Sends the state of the console Select key to the game or operating system.'],
 ['a8-s207','S207 · Start','Start switch','Sends the state of the console Start key, which many games use to begin play.'],
];

// Photo coordinates from the 850px-wide view of Evan-Amos's original board.
// One model-space affine approximation preserves the board's shape and
// component order. No values or trajectories are inferred from the photo.
const perimeter=[[557,62],[750,62],[754,470],[751,714],[600,714],[600,626],[468,624],[468,451],[555,448]];
const screws=[[574,78],[575,168],[574,415]];
const switchRows=[['a8-s204',672,521],['a8-s205',671,565],['a8-s206',672,608],['a8-s207',672,652]];
const visibleAxials=[
 [629,184,31,'black'],[683,183,29,'black'],[626,201,29,'black'],[683,200,28,'black'],
 [554,469,17,'amber'],[558,478,18,'cream'],[561,492,22,'amber'],[584,517,17,'blue'],[606,467,21,'cream'],
 [630,688,23,'cream',true],[620,688,20,'cream',true],[642,688,20,'amber',true],
 [724,660,13,'cream',true],[650,395,13,'cream',true],[671,406,23,'black'],[673,417,19,'black'],
 [594,581,14,'cream'],[714,289,18,'cream',true],[712,305,14,'cream',true],
 [619,74,30,'red'],[621,411,24,'amber',true],
];

export function buildAtariPowerBoard({parent,mesh,box,cylinder,mat,batch,floor}){
 const px=x=>.311+(x-556)*.00135,pz=y=>(y-387)*.001;
 const top=floor+.031,thickness=.007;
 const C={green:mat('#276643'),dark:mat('#252c2a'),black:mat('#151a19'),blue:mat('#275e96'),
  silver:mat('#9e9c8e',{metalness:.51,roughness:.49}),brass:mat('#bd9550',{metalness:.44,roughness:.43}),
  greenDisc:mat('#4d6834'),red:mat('#9a3028'),cream:mat('#c7b68b'),amber:mat('#c3973c'),rubber:mat('#353e37')};
 const shape=new THREE.Shape();perimeter.forEach(([x,y],i)=>shape[i?'lineTo':'moveTo'](px(x),-pz(y)));shape.closePath();
 for(const [x,y] of screws){const hole=new THREE.Path();hole.absarc(px(x),-pz(y),.0052,0,2*Math.PI,true);shape.holes.push(hole);}
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:12}),C.green,0,top-thickness,0,parent);
 plate.name='atari-power-installed-pcb';plate.rotateX(-Math.PI/2);
 plate.userData.installedStudy=true;plate.userData.photoAspect=282/652;
 addAtariPowerOpticalSpans({THREE,parent,px,pz,top,mat,mesh});
 const staticParts=new THREE.Group();parent.add(staticParts);
 const B=(x,y,w,d,h,m,dy=h/2,owner=staticParts)=>box(w*.00135,h,d*.001,px(x),top+dy,pz(y),C[m],owner);
 const cylinderAt=(x,y,r,h,m,dy=h/2,owner=staticParts)=>cylinder(r,h,px(x),top+dy,pz(y),C[m],owner);
 const parts=new Map();
 function target(id,x,y,w,d,h,body){
  body.name='teardown-chip-'+id;body.userData.teardownChip=id;
  const hit=box(w*.00122,.002,d*.00094,px(x),top+h+.002,pz(y),mat('#000',{visible:false}),parent);
  hit.name='teardown-region-'+id;hit.userData.teardownChip=id;hit.castShadow=hit.receiveShadow=false;
  const xx=w*.00075,zz=d*.00057,X=px(x),Z=pz(y),Y=top+h+.004;
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
   [[X-xx,Y,Z-zz],[X+xx,Y,Z-zz],[X+xx,Y,Z+zz],[X-xx,Y,Z+zz]].map(p=>new THREE.Vector3(...p))),
   new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false}));
  backing.visible=false;backing.raycast=()=>{};parent.add(backing);parts.set(id,{backing,body});
 }
 for(const [x,y] of screws){
  const h=top-floor-thickness;
  cylinderAt(x,y,.010,h,'silver',floor-top+h/2).name='atari-power-mount-boss';
  cylinderAt(x,y,.008,.004,'silver',.002).name='atari-power-screw';
 }
 // Folded metal rail and shielded RF can, separate from the board itself.
 B(781,290,10,416,.050,'silver').name='atari-power-side-rail';
 B(570,240,13,327,.044,'silver');
 // Leave the can's footprint and walls in place with its lid removed.
 // This is the service-listed module, not an identification of the closed
 // photo donor's exact internal variant.
 const rfX=635,rfZ=324,rfW=63,rfD=113,rfWall=3,rfH=.026;
 const rfCan=new THREE.Group();rfCan.name='atari-power-rf-can';parent.add(rfCan);
 B(rfX,rfZ,rfW,rfD,.004,'silver',.002,rfCan);
 for(const sign of [-1,1]){
  B(rfX+sign*(rfW-rfWall)/2,rfZ,rfWall,rfD,rfH,'silver',rfH/2,rfCan);
  B(rfX,rfZ+sign*(rfD-rfWall)/2,rfW-2*rfWall,rfWall,rfH,'silver',rfH/2,rfCan);
 }
 const rf=new THREE.Group();rfCan.add(rf);
 const rfScale=.25;
 const {plate:rfPlate,top:rfTop}=buildAtariRfBView({parent:rf,mesh,box,cylinder,mat,floor:0,mounted:true});
 rf.position.set(px(rfX),top+.006-rfTop*rfScale,pz(rfZ));
 rf.rotation.y=Math.PI/2;rf.scale.setScalar(rfScale);
 const rfParts=rf.getObjectByName('atari-ca012174-fitted-components');
 batch(rfParts);rfParts.traverse(o=>{if(o.isMesh)o.raycast=()=>{}});
 target('a8-rf',rfX,rfZ,rfW-2*rfWall,rfD-2*rfWall,rfH,rfPlate);
 rfPlate.name='atari-ca012174-installed-pcb';
 for(const [x,y,r,h,m] of [[629,128,.037,.043,'black'],[697,140,.039,.045,'dark']]){
  cylinderAt(x,y,r,h,m);cylinderAt(x,y,r*.90,.002,x===697?'silver':'dark',h);
 }
 for(const [x,y,w,d,axis] of [[679,244,98,26,'x'],[690,333,86,27,'z'],[626,617,46,23,'z'],[706,641,46,23,'z'],[577,506,27,15,'x'],[570,575,24,13,'x']]){
  const o=cylinderAt(x,y,d*.00055,w*(axis==='x'?.00135:.001),'blue',d*.00065);o.rotation[axis==='x'?'z':'x']=Math.PI/2;
 }
 for(const [x,y,w,colour,vertical] of visibleAxials){
  const o=cylinderAt(x,y,.0048,w*.001,colour,.0058);o.rotation[vertical?'x':'z']=Math.PI/2;
  for(const sign of [-1,1])B(x+(vertical?0:sign*w*.49),y+(vertical?sign*w*.49:0),.003/.00135,3,.004,'silver',.003);
 }
 for(const [x,y,w,d,h,m] of [[737,115,27,32,.035,'black'],[737,191,22,31,.023,'red'],[742,278,23,41,.033,'black'],[742,361,46,64,.033,'black'],[742,458,38,44,.037,'black'],[735,508,20,18,.029,'dark'],[595,430,12,24,.023,'silver']])B(x,y,w,d,h,m);
 // Additional individually visible fitted packages, not a schematic population.
 const axialPackage=(x,y,length,r,height,colour,vertical=false)=>{
  const body=cylinderAt(x,y,r,length*(vertical?.001:.00135),colour,height);
  body.rotation[vertical?'x':'z']=Math.PI/2;
  body.name='atari-power-fitted-detail';
  for(const sign of [-1,1]) B(x+(vertical?0:sign*(length/2+1.5)),y+(vertical?sign*(length/2+1.5):0),
   vertical?2:4,vertical?4:2,.003,'silver',.003);
 };
 for(const [x,y,length,r,height,colour,vertical] of [
  [575,193,10,.005,.006,'dark',true], [574,226,10,.004,.005,'amber',true],
  [572,266,21,.007,.009,'greenDisc',true], [706,77,21,.005,.006,'greenDisc'],
  [729,219,24,.008,.009,'greenDisc'], [580,490,15,.0035,.0045,'amber'],
  [552,514,12,.0025,.004,'greenDisc'], [658,404,12,.003,.004,'black'],
  [580,481,15,.0035,.005,'dark'], [533,494,15,.003,.006,'dark',true],
 ])axialPackage(x,y,length,r,height,colour,vertical);
 for(const [x,y,w,d,h,colour] of [
  [630,80,44,7,.008,'black'],[706,86,50,7,.007,'black'],[727,191,12,26,.010,'cream'],
  [625,405,7,23,.012,'amber'],
 ])B(x,y,w,d,h,colour).name='atari-power-fitted-detail';
 // Exposed socket solder-leg row, visible on the component face where it
 // meets the internal edge of the external I/O connector housing.
 for(let i=0;i<13;i++) B(729,348+i*4,13,1.8,.004,'brass',.009).name='atari-power-io-contact';
 for(const x of [660,678])cylinderAt(x,693,.008,.012,'red');
 const interconnects=[['a8-j201',517,529,22,132],['a8-j202',593,602,4,25]];
 for(const [id,x,y,pins,length] of interconnects){
  const body=B(x,y,23,length,.017,'red',.0085,parent);
  body.userData.contactCount=pins;
  for(let i=0;i<pins;i++)B(x,y+(i-(pins-1)/2)*length/pins,9,2.2,.006,'brass',.019);
  if(id==='a8-j202')for(let i=0;i<4;i++)
   B(x-13,y+(i-1.5)*5.8,18,1.3,.002,'silver',.005).name='atari-power-j202-lead';
  target(id,x,y,23,length,.023,body);
 }
 for(const [id,x,y] of switchRows){
  const body=B(x,y,34,32,.016,'black',.008,parent);
  cylinderAt(x,y,.017,.012,'brass',.021);
  cylinderAt(x,y,.009,.009,'cream',.030);
  target(id,x,y,34,32,.034,body);
 }
 batch(staticParts);
 return {plate,width:.40,depth:.66,center:new THREE.Vector3(.423,top+.012,0),parts,
  cameraNormal:new THREE.Vector3(.15,1,.48)};
}
