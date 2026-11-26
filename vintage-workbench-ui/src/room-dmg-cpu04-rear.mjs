import * as THREE from './vendor/three.module.js';

const W=.514,D=.503,PHOTO_W=966,PHOTO_H=996;
const BOARD=[[70,58],[888,61],[900,687],[869,691],[858,715],[870,735],[908,742],[912,891],[40,898],[42,741],[70,737],[88,715],[72,690],[47,686]];
const HOLES=[[94,181,15],[854,185,15],[128,441,17],[136,789,23],[809,789,25],[88,839,24],[858,835,22]];
const SHIELD=[[267,256],[274,240],[291,237],[322,237],[537,384],[592,386],[624,350],[664,368],[664,414],[624,461],[633,607],[793,618],[799,486],[870,478],[875,563],[856,615],[862,662],[805,755],[124,757],[103,737],[104,623],[148,598],[153,443],[320,433],[355,406],[327,392],[271,394],[266,379]];
const shieldHoles=[[282,517,6],[170,600,17],[167,718,15],[774,716,15]];
const leftJoints=[[87,102,12],[128,92,11],[170,96,11],[164,118,11],[211,117,11],[250,106,12],[279,78,10],[300,112,11],[96,251,11],[93,302,15],[128,284,11],[93,348,9],[74,401,10],[74,459,8],[77,516,10],[88,546,9],[90,570,9],[86,597,11],[87,623,10],[88,649,12]];
const topJoints=[[359,114,10],[385,114,9],[436,114,9],[477,114,10],[526,114,10],[682,111,9],[718,113,10],[749,112,9],[785,114,10]];
const rightJoints=[[685,271,8],[693,288,8],[700,344,10],[728,351,10],[741,369,10],[767,369,10],[717,438,10],[735,482,10],[760,503,9],[766,538,10],[730,586,10],[872,238,15],[875,359,15],[889,382,9],[886,416,9],[885,469,11],[879,510,22],[881,568,12],[887,611,10],[880,656,12]];
let overlay;
function map(){
 if(typeof document==='undefined')return null;
 if(!overlay){
  overlay=new THREE.TextureLoader().load('/teardown-pcb/dmg-cpu04-observed-rear.png');
  overlay.colorSpace=THREE.SRGBColorSpace;overlay.anisotropy=4;
 }
 return overlay;
}
export function buildDmgCpu04Rear({parent,mesh,box,mat,batch,floor}){
 const top=floor+.060;
 const xy=(x,y)=>[(x-477)*W/872,(477-y)*D/840];
 const point=(x,y)=>{const [a,b]=xy(x,y);return [a,-b];};
 function profile(outline,holes){
  const result=new THREE.Shape();
  outline.forEach(([x,y],i)=>result[i?'lineTo':'moveTo'](...xy(x,y)));result.closePath();
  for(const [x,y,r] of holes){
   const hole=new THREE.Path();hole.absarc(...xy(x,y),r*W/872,0,Math.PI*2,true);result.holes.push(hole);
  }
  return result;
 }
 const shape=profile(BOARD,HOLES);
 const extrude=(contour,finish,height,name,y)=>{
  const part=mesh(new THREE.ExtrudeGeometry(contour,{depth:height,bevelEnabled:false,curveSegments:16}),finish,0,y,0,parent);
  part.rotation.x=-Math.PI/2;part.name=name;return part;
 };
 const plate=extrude(shape,mat('#64977a'),.008,'teardown-pcb',top-.008);
 plate.userData.detachedStudy=true;plate.userData.photoAspect=W/D;
 const traceData=new THREE.ShapeGeometry(shape,16),{position,uv}=traceData.attributes;
 for(let i=0;i<position.count;i++)uv.setXY(i,(position.getX(i)*872/W+477)/PHOTO_W,1-(477-position.getY(i)*840/D)/PHOTO_H);
 const routeMap=map();
 const artwork=mesh(traceData,mat('#ffffff',{map:routeMap,visible:!!routeMap,alphaTest:.45,polygonOffset:true,polygonOffsetFactor:-1}),0,top+.0001,0,parent);
 artwork.name='dmg-cpu04-rear-optical-routes';artwork.rotation.x=-Math.PI/2;artwork.raycast=()=>{};
 artwork.castShadow=false;artwork.receiveShadow=false;artwork.userData.routeArtwork=true;
 const backing=extrude(profile(SHIELD,shieldHoles),mat('#b2694c',{metalness:.51,roughness:.54}),.004,'dmg-cpu04-fitted-copper-shield',top+.001);
 const caseBase=mat('#252628');
 box(.351,.051,.349,0,floor+.0255,0,caseBase,parent).name='dmg-cpu04-rear-detached-plinth';
 const ivory=mat('#b7ab91',{roughness:.72}),pin=mat('#a7a99e',{metalness:.55,roughness:.49}),solder=mat('#aba89c',{metalness:.51,roughness:.44});
 const details=new THREE.Group();details.name='dmg-cpu04-rear-metal';parent.add(details);
 const [cx,cz]=point(529,262);
 const connector=box(.177,.025,.032,cx,top+.0125,cz,ivory,parent);
 connector.name='dmg-cpu04-rear-ribbon-socket';
 for(let i=0;i<21;i++){
  const [x,z]=point(405+i*12,216);
  box(.0032,.004,.023,x,top+.003,z,pin,details);
 }
 const solderBody=new THREE.SphereGeometry(1,8,6);
 const placements=[...leftJoints,...topJoints,...rightJoints, ...Array.from({length:32},(_,i)=>[218+i*16.4,i%2?824:801,8]),[321,265,21],[374,409,22],[628,358,26],[810,514,23],[764,670,31],[239,684,32]];
 for(const [i,[x,y,r]] of placements.entries()){
  const [xx,z]=point(x,y);
  const intoShield=i>=placements.length-6;
  const joint=mesh(solderBody,solder,xx,top+(intoShield?.006:.002),z,details);
  joint.scale.set(r*W/872,r*.00027,r*D/840);
 }
 batch(details);
 backing.userData.observedPart='010-0007 stamped plate';
 return {plate,width:W,depth:D,center:new THREE.Vector3(0,top,0),parts:new Map()};
}
