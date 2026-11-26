import * as THREE from './vendor/three.module.js';
import {buildIbmTandonLogic} from './room-ibm-tandon-logic.mjs';

const manual='https://www.minuszerodegrees.net/manuals/Tandon/Tandon%20TM100-1%2C%20TM100-2%20-%20OEM%20Operating%20and%20Service%20Manual%20-%20Manual%20part%20number%20179022-001B.pdf';
const driveKeys=['a','b'];
const logicParts=[
 ['j1','34-contact signal connector','Signals between the drive and the IBM diskette adapter pass through this edge connector.'],
 ['j2','Four-position power connector','Separate from the signal ribbon, this connector supplies the drive’s 5 V and 12 V power.'],
 ['shunt','Removable option shunt','The link block configures hardware options. This is a representative service configuration, not a record of an individual IBM drive.'],
];
const servoParts=[
 ['r4','R4 · Spindle speed trim','This trimmer calibrates the belt-driven spindle to 300 rpm. The servo uses the motor’s tachometer signal to hold speed.'],
 ['q1','Q1 · Servo power transistor','The spindle servo drives the motor through this chassis-mounted power transistor and its heat spreader.'],
 ['j1','J1 · Servo connections','The drive motor and its tachometer, plus the control connection from the logic board, meet at this service header.'],
];
const logicPrefix=side=>side==='a'?'tandon-logic':'tandon-logic-b';
const servoPrefix=side=>'tandon-servo-'+side;
const chipEntries=(prefix,rows)=>rows.map(([id,name,text])=>[prefix+'-'+id,name,name,text]);
export const IBM_TANDON_CHIPS=driveKeys.flatMap(side=>[
 ...chipEntries(logicPrefix(side),logicParts),...chipEntries(servoPrefix(side),servoParts),
]);
export const IBM_TANDON_PHOTOS=driveKeys.flatMap(side=>{
 const drive=side.toUpperCase();
 return [{
  key:'ibm-tandon-logic-'+side,title:'Drive '+drive+' · Logic PCB',aspect:.281/.225,heading:'Tandon TM100-1 · Drive '+drive+' logic PCB',
  source:manual,author:'Tandon Corp. · 1983 assembly drawing B-3',license:'Reference drawing; redrawn in 3D',regions:Object.fromEntries(logicParts.map(([k])=>[logicPrefix(side)+'-'+k,[]])),
  note:'Representative early IBM two-drive configuration. The logic board sits across the top rails. Fitted bodies are approximate; the exact shipped board revision and hidden copper are not established.',
 },{
  key:'ibm-tandon-servo-'+side,title:'Drive '+drive+' · Servo PCB',aspect:1037/374,heading:'Tandon 180000-002 · Drive '+drive+' servo PCB',
  source:manual,author:'Tandon Corp. · 1983 assembly drawing B-7',license:'Reference drawing; redrawn in 3D',regions:Object.fromEntries(servoParts.map(([k])=>[servoPrefix(side)+'-'+k,[]])),
  note:'Representative standard Rev G servo assembly mounted upright on rear spacers. The ribbon is faded in this view so the fitted board stays visible. Original copper routing is not shown.',
 }];
});
const servoOutline=[[30,70],[355,70],[361,84],[496,84],[496,229],[903,229],[912,220],[912,166],[1067,166],[1067,444],[30,444]];
// Coordinates read from the component-side drawing 180000-XXX Rev G, B-7,
// registered to the original outline, not to the perspective sketch in 6-3.
const axial=[
 ['R15',118,254,66,17],['R7',118,278,66,17],['R14',119,390,66,17],['R6',119,415,66,17],
 ['C5',153,309,38,17],['C3',153,337,38,17],['C6',153,365,38,17],['CR1',237,216,52,19],
 ['CR2',392,231,52,19],['CR3',210,310,18,62],['C8',389,206,31,18],['C10',435,160,17,39],
 ['R9',350,320,17,64],['R1',379,320,17,64],['R2',402,320,17,64],['R5',425,320,17,64],['R3',448,320,17,64],
 ['R12',544,357,17,68],['R13',567,357,17,68],['R10',593,357,17,68],['R11',625,357,17,68],
 ['R8',704,358,16,66],['R16',838,355,16,65],['C9',866,321,14,29],
];
const mountedY=.161, w=.281, d=.225, centerZ=.224, rearZ=.092;
function passive(object){object.raycast=()=>{};return object;}
function buildServo({parent,box,mesh,cylinder,mat,keyPrefix}){
 const width=.245,height=width*374/1037, x=p=>(p-548.5)/1037*width, y=p=>(257-p)/374*height;
 const shape=new THREE.Shape();
 servoOutline.forEach(([a,b],i)=>i?shape.lineTo(x(a),y(b)):shape.moveTo(x(a),y(b)));
 shape.closePath();
 for(const [a,b] of [[145,135],[939,195]]){
  const hole=new THREE.Path();hole.absarc(x(a),y(b),.0035,0,Math.PI*2,true);shape.holes.push(hole);
 }
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:.0024,bevelEnabled:false}),mat('#667741'),0,0,0,parent);
 plate.name='ibm-tandon-servo-laminate';plate.userData.installedStudy=true;plate.userData.photoAspect=width/height;
 const black=mat('#292b29'),silver=mat('#aaa99e',{metalness:.48}),tan=mat('#c39d6b'),dark=mat('#646055'),red=mat('#90482e'),gold=mat('#c48a4a'),blue=mat('#38565c');
 const parts=new Map();
 const solid=(a,b,ww,hh,d,z,m)=>box(ww*width/1037,hh*height/374,d,x(a),y(b),z,m,parent);
 function tag(ref,a,b,w,h,body){
  const id=keyPrefix+'-'+ref;
  body.userData.teardownChip=id;
  body.name='teardown-chip-'+id;
  const hit=solid(a,b,w,h,.001,.013,mat('#000',{visible:false}));
  hit.name='teardown-region-'+id;hit.userData.teardownChip=id;
  const aw=w*width/2074,ah=h*height/748,X=x(a),Y=y(b);
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[X-aw,Y-ah],[X+aw,Y-ah],[X+aw,Y+ah],[X-aw,Y+ah]].map(([xx,yy])=>new THREE.Vector3(xx,yy,.014))),
   new THREE.LineBasicMaterial({color:'#ffdc87',depthTest:false,toneMapped:false}));
  backing.visible=false;passive(backing);parent.add(backing);parts.set(id,{body,backing});
 }
 for(const [ref,a,b,ww,hh] of axial){
  const horizont=ww>hh, long=ref.startsWith('R')?.00155:.00175;
  const body=cylinder(long,Math.max(ww,hh)*width/1037,x(a),y(b),.0042,ref.startsWith('R')?tan:ref.startsWith('CR')?dark:red,parent);
  if(horizont)body.rotation.z=Math.PI/2;
  body.name='ibm-tandon-servo-part-'+ref;passive(body);
  for(const sign of [-1,1]){
   const len=Math.max(ww,hh), lead=solid(a+(horizont?sign*(len*.5+4):0),b+(horizont?0:sign*(len*.5+4)),horizont?10:3,horizont?3:10,.002,.0033,silver);
   passive(lead);
  }
 }
 for(const [ref,a,b,r,h,m] of [
  ['C7',96,194,.004,.007,blue],['C4',400,417,.004,.006,blue],['C1',794,298,.004,.007,blue],['C2',798,392,.004,.007,blue],
  ['Q2',670,323,.003,.006,black],
 ]){
  const body=cylinder(r,h,x(a),y(b),.0024+h/2,m,parent);body.rotation.x=Math.PI/2;
  body.name='ibm-tandon-servo-part-'+ref;passive(body);
 }
 const ic=solid(279,345,62,183,.008,.006,black);ic.name='ibm-tandon-servo-part-U1';
 for(const side of [-1,1])for(let pin=0;pin<8;pin++)passive(solid(279+side*34,276+pin*20,15,4,.004,.004,silver));
 solid(741,347,36,97,.009,.007,dark).name='ibm-tandon-servo-part-L1';
 for(const side of [-1,1])passive(solid(741,347+side*50,5,15,.003,.004,silver));
 const trim=solid(498,338,48,183,.010,.007,dark);
 const slot=solid(498,259,26,6,.002,.013,silver);passive(slot);
 tag('r4',497,338,48,178,trim);
 const heat=solid(248,129,178,107,.004,.004,silver);
 for(const b of [88,170])solid(248,b,179,20,.011,.009,silver);
 const q1=solid(253,134,110,68,.007,.010,black);
 const bolt=cylinder(.0032,.003,x(231),y(137),.015,silver,parent);bolt.rotation.x=Math.PI/2;passive(bolt);
 for(let j=0;j<3;j++)passive(solid(360,115+j*23,52,4,.002,.005,silver));
 tag('q1',253,134,112,75,q1);passive(heat);
 const header=solid(982,312,25,245,.007,.006,black);tag('j1',982,309,28,231,header);
 for(let pin=0;pin<10;pin++){
  if(pin===4)continue; // Pin 6 removed, numbering is top to bottom 10…1.
  passive(solid(1018,178+pin*27,47,5,.002,.009,gold));
 }
 const topHeader=solid(72,136,69,22,.008,.007,black);topHeader.name='ibm-tandon-servo-part-J14';
 for(let pin=0;pin<3;pin++)passive(solid(49+24*pin,96,6,50,.002,.006,gold));
 for(const [a,b] of [[145,135],[939,195]]){
  const spacer=cylinder(.004,.008,x(a),y(b),-.004,silver,parent);spacer.rotation.x=Math.PI/2;
  const screw=cylinder(.0045,.002,x(a),y(b),.004,silver,parent);screw.rotation.x=Math.PI/2;
 }
 return {plate,parts,width,depth:height,center:new THREE.Vector3(0,0,0),cameraNormal:new THREE.Vector3(-.05,1,.34),frameWidth:.27,frameDepth:.14};
}

function cable({mesh,material,parent,points,width,axis,stripe}){
 const curve=new THREE.CatmullRomCurve3(points);
 const steps=24, strip=(a,b,mat)=>{
  const p=[],ind=[];
  for(let i=0;i<=steps;i++){
   const t=i/steps;
   const at=curve.getPoint(t), tangent=curve.getTangent(t);
   // Project the preferred ribbon axis onto the cross section, so the
   // opened fan can turn without flipping or tapering at the end fittings.
   const direction=axis.clone().addScaledVector(tangent,-axis.dot(tangent)).normalize();
   for(const f of [a,b])p.push(...at.clone().addScaledVector(direction,width*f).toArray());
   if(i<steps){const n=i*2;ind.push(n,n+1,n+2,n+1,n+3,n+2);}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setIndex(ind);geo.computeVertexNormals();
  return passive(mesh(geo,mat,0,0,0,parent));
 };
 const ribbon=strip(-.5,.46,material);ribbon.name='ibm-tandon-signal-ribbon';
 strip(.46,.5,stripe).name='ibm-tandon-signal-pin1-stripe';
}

export function mountIbmTandonDrives({board,views,photos,mesh,box,cylinder,mat,batch,fdcBody}){
 const shell=mat('#343432'),steel=mat('#a3a397',{metalness:.38,roughness:.55}),dark=mat('#4e514d'),
 cream=mat('#c0bba6'),red=mat('#b34939'), cables=mat('#77756b',{side:THREE.DoubleSide}),stripe=mat('#a45142',{side:THREE.DoubleSide});
 const mounts=photos.filter(photo=>photo.key.startsWith('ibm-tandon-'));
 const find=key=>mounts.find(photo=>photo.key===key);
 const parts=new Map(), driveJacks=[];
 for(const [i,side] of driveKeys.entries()){
  const cx=i===0?.02:.36;
  const logic=new THREE.Group(),mechanical=new THREE.Group(),servo=new THREE.Group();
  logic.position.set(cx,0,centerZ);logic.add(mechanical);board.add(logic);
  const key='ibm-tandon-logic-'+side;
  const top=buildIbmTandonLogic({parent:logic,width:w,depth:d,boardTop:mountedY,mesh,box,cylinder,mat,batch,keyPrefix:logicPrefix(side)});
  const view={photo:find(key),group:logic,width:w,depth:d,surface:top.plate,
   center:new THREE.Vector3(0,mountedY,0),cameraNormal:new THREE.Vector3(-.05,1,.20),installed:true};
  for(const [id,part] of top.parts)parts.set(id,{...part,view});
  views.set(key,view);
  box(.30,.123,.021,0,.111,.159,shell,mechanical).name='ibm-tandon-faceplate';
  box(.252,.014,.008,0,.122,.172,dark,mechanical).name='ibm-tandon-diskette-slot';
  box(.074,.014,.014,.056,.097,.178,cream,mechanical).name='ibm-tandon-door-latch';
  box(.011,.007,.009,-.107,.078,.174,red,mechanical).name='ibm-tandon-activity-lamp';
  box(.287,.012,.239,0,.066,.01,steel,mechanical).name='ibm-tandon-cast-bed';
  for(const x of [-.149,.149]){
   box(.012,.078,.23,x,.108,.009,steel,mechanical).name='ibm-tandon-frame-rail';
   box(.027,.007,.219,x*.94,.149,.007,dark,mechanical).name='ibm-tandon-board-rail';
   for(const z of [-.071,.093]){
    const screw=cylinder(.0062,.003,x,.151,z,steel,mechanical);screw.name='ibm-tandon-rail-fastener';
   }
  }
  cylinder(.054,.012,0,.090,.026,dark,mechanical).name='ibm-tandon-spindle-pulley';
  cylinder(.026,.020,0,.106,.026,steel,mechanical).name='ibm-tandon-clamping-hub';
  const motor=cylinder(.028,.062,-.081,.111,-.095,dark,mechanical);motor.name='ibm-tandon-spindle-motor';
  cylinder(.018,.010,-.081,.077,-.095,steel,mechanical).name='ibm-tandon-motor-pulley';
  servo.position.set(cx,.111,rearZ);servo.rotation.y=Math.PI;board.add(servo);
  const s=buildServo({parent:servo,box,mesh,cylinder,mat,keyPrefix:servoPrefix(side)});
  const servoKey='ibm-tandon-servo-'+side;
  const servoView={...s,photo:find(servoKey),group:servo,surface:s.plate,installed:true};
  for(const [id,part] of s.parts)parts.set(id,{...part,view:servoView});
  views.set(servoKey,servoView);
  // J1 and J2 registration comes from B-3; cable bends are illustrative.
  const j1=new THREE.Vector3(cx+.318*w,mountedY+.006,centerZ-.442*d);
  passive(box(.087,.014,.022,j1.x-cx,j1.y,j1.z-centerZ-.013,shell,logic)).name='ibm-tandon-ribbon-socket';
  driveJacks.push(j1.clone().add(new THREE.Vector3(0,0,-.021)));
  const j2=new THREE.Vector3(cx-.40*w,mountedY+.010,centerZ-.481*d);
  const j2Plug=box(.036,.018,.022,j2.x-cx,j2.y,j2.z-centerZ-.012,cream,logic);
  j2Plug.name='ibm-tandon-power-plug';passive(j2Plug);
  for(const [wire,color] of [red,shell,shell,mat('#c0a750')].entries()){
   const dx=wire*.005-.0075;
   const curve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(j2.x-cx+dx,j2.y,j2.z-centerZ-.022),
    new THREE.Vector3(j2.x-cx+dx,j2.y-.007,-.178-.002*wire),
    new THREE.Vector3(.305-cx+dx,.115+wire*.002,-.250),
   ]);
   passive(mesh(new THREE.TubeGeometry(curve,12,.0018,5,false),color,0,0,0,mechanical)).name='ibm-tandon-power-lead';
  }
  batch(mechanical);
 }
 if(fdcBody){
  board.updateWorldMatrix(true,true);
  const edge=board.worldToLocal(fdcBody.getWorldPosition(new THREE.Vector3()));
  const socket=box(.012,.077,.015,edge.x,edge.y,edge.z+.006,shell,board);
  socket.name='ibm-tandon-adapter-cable-socket';passive(socket);
  const [a,b]=driveJacks, vec=(x,y,z)=>new THREE.Vector3(x,y,z);
  // One daisy-chained ribbon. The first span climbs from the upright adapter
  // and folds toward the rear of bay B before continuing to the end at A.
  // Each upright servo board stands directly behind its J1 socket (z .077 to
  // .100), with its top edge at y .155. Both ribbons therefore leave the
  // seated ends upward and cross over the board instead of through it.
  cable({mesh,material:cables,parent:board,points:[vec(edge.x+.005,edge.y,edge.z+.008),
   vec(edge.x+.025,.142,edge.z+.032),vec(.035,.173,.025),vec(.257,.157,.003),
   vec(b.x,.205,.050),vec(b.x,.205,.088),b],width:.064,axis:vec(.65,.70,.02),stripe});
  cable({mesh,material:cables,parent:board,points:[b,vec(b.x,.185,.090),vec(b.x,.185,.060),vec(.265,.149,.024),vec(a.x,.185,.062),vec(a.x,.188,.090),a],
   width:.064,axis:vec(.82,.23,.30),stripe});
 }
 // Keep the ribbon in the routed position but ghost it during servo
 // inspection, where a fully opaque cable can hide the components.
 return {parts,showView(key){
  const inspect=key.startsWith('ibm-tandon-servo-');
  for(const material of [cables,stripe]){
   material.transparent=inspect;material.opacity=inspect?.16:1;material.depthWrite=!inspect;
  }
 }};
}
