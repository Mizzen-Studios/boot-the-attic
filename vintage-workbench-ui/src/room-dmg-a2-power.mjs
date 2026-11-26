import * as THREE from './vendor/three.module.js';

export const DMG_A2_ASPECT=.084/.458;
export const DMG_A2_CHIPS=[
 ['dmg-a2-j1','J1 · four-wire harness','Power conversion interconnect','The Type A2 board has four leads at +, −, G and Vcc. They connect the battery input, return and power outputs to the mainboard.'],
 ['dmg-a2-coil-back','223 transformer · solder joints','Transformer pins','These solder joints belong to the transformer. Its windings transfer energy into the regulated logic and negative LCD supply circuits.'],
 ['dmg-a2-coil','223 / H09 transformer','Flyback transformer','The marked round transformer is the largest component on this board. Its windings transfer energy into the converter outputs.'],
 ['dmg-a2-cap','Aluminium electrolytic capacitor','Power filtering','The aluminium can smooths a supply on the power board. Its capacitance is not legible in the reference photograph.'],
];

const W=.084,D=.458,T=.006;
const perimeter=[[31,23],[274,21],[282,117],[278,955],[166,957],[164,1086],[43,1086],[40,909],[37,604],[33,330],[24,71]];
const joints=[[105,70],[223,69],[177,176],[212,194],[108,222],[235,236],[109,260],[232,269],[129,293],[208,305],[171,313],
 [74,432],[74,464],[117,454],[234,454],[76,512],[140,541],[224,534],[77,564],[76,593],[120,613],[237,619],[79,683],[122,691],[243,694],
 [79,717],[80,747],[145,777],[230,778],[80,780],[81,812],[81,843],
 [105,942],[100,984],[103,1024],[103,1064]];
const routes=[
 [5,[[105,70],[58,116],[58,161],[87,161]]],
 [5,[[223,69],[252,69],[252,109],[220,109]]],
 [7,[[111,187],[112,219],[109,260]]],
 [8,[[112,263],[128,293],[171,313]]],
 [7,[[172,180],[172,213],[210,246],[233,246],[232,269]]],
 [6,[[207,302],[233,280]]],
 [11,[[114,460],[111,494],[143,525],[140,541]]],
 [8,[[141,543],[110,569],[110,591],[120,613]]],
 [7,[[120,613],[148,635],[181,635]]],
 [7,[[122,691],[168,689],[187,677]]],
 [7,[[243,694],[247,654],[236,622]]],
 [7,[[121,695],[107,721],[106,752],[80,752]]],
 [9,[[242,699],[199,715],[178,756],[179,810]]],
 [8,[[228,780],[244,756],[244,717]]],
 [7,[[145,777],[136,799],[121,807],[121,862],[106,913],[105,942]]],
 [7,[[100,984],[144,980],[144,900],[129,884]]],
 [8,[[103,1024],[127,1023],[127,1005]]],
 [5,[[103,1064],[144,1064]]],
 // Additional unobscured optical fragments from Unit #1 (rear, 308×1104).
 // Stop before the neighbouring pads and body shadows; do not join nets.
 [6,[[73,242],[69,247],[69,331]]],
 [6,[[105,361],[105,391],[107,415]]],
 [6,[[201,364],[201,411],[196,423],[186,435]]],
 [6,[[199,755],[200,732],[208,722],[243,721]]],
 // Exact-donor follow-up, registered from dark copper-shaped corridors on
 // the exposed solder face. Gaps at package shadows are intentional.
 [7,[[56,153],[56,202],[67,221],[90,221]]],
 [7,[[70,273],[70,311],[76,330]]],
 [6,[[124,266],[149,282],[162,296]]],
 [6,[[146,306],[155,314],[156,327]]],
 [8,[[210,327],[210,315],[225,302],[244,286],[246,246]]],
 [6,[[111,365],[111,432],[116,437]]],
 [7,[[205,361],[205,434],[197,451],[196,467]]],
 [7,[[220,471],[231,485],[245,503],[249,518]]],
 [7,[[81,514],[102,514],[118,521],[132,526]]],
 [7,[[204,527],[204,556],[196,575]]],
 [7,[[124,655],[135,644],[147,636]]],
 [8,[[102,710],[127,712],[144,706],[156,693],[160,679],[161,659]]],
 [8,[[128,731],[145,726],[160,714],[167,700],[171,679]]],
 [7,[[98,854],[110,878],[109,917]]],
 [8,[[64,946],[64,1029],[77,1047],[92,1047]]],
];
// Exposed ends read directly from Gekkio's Type A2 solder-face photo
// (308 × 1104 px). Tuples contain base and visible tip, not a net map.
const leadEnds=[
 [105,70,118,63],[223,69,217,75],[108,222,109,213],[109,260,113,253],
 [129,293,132,287],[117,454,136,451],[224,534,239,516],
 [120,613,136,608],[122,691,139,687],[230,778,246,760],
];
const looseLands=[[213,859],[182,891],[215,888]];
const p=(x,z)=>[W*((x-24)/258-.5),D*((z-20)/1067-.5)];
const front=(x,z)=>p(282-(x-7)*258/230,20+(z-10)*1067/845);

export function buildDmgA2Power({parent,mesh,box,cylinder,mat,batch,floor,w,d,mode}){
 const installed=mode==='installed',rear=mode==='rear';
 if(installed){
  parent.position.set(-w*.389,floor+.049,d*.145);
  parent.rotation.z=Math.PI/2;
 }else{
  parent.position.y=floor+.040;
  if(rear)parent.rotation.z=Math.PI;
 }
 const g=new THREE.Group();g.name='dmg-a2-fitted-geometry';parent.add(g);
 const m={board:mat('#534722'),rear:mat('#30562c',{side:THREE.BackSide}),trace:mat('#234423'),brown:mat('#8d592b'),
  tin:mat('#bcb8a6',{metalness:.60,roughness:.35}),dark:mat('#282c25'),green:mat('#659a37'),red:mat('#933122'),
  grey:mat('#6c7166'),cream:mat('#cbb981'),amber:mat('#b16631'),silk:mat('#d0cda8')};
 const shape=new THREE.Shape();
 perimeter.forEach(([x,z],i)=>{const [a,b]=p(x,z);shape[i?'lineTo':'moveTo'](a,-b);});shape.closePath();
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:T,bevelEnabled:false}),m.board,0,-T/2,0,parent);
 plate.name=installed?'dmg-a2-power-pcb':'teardown-pcb';plate.rotation.x=-Math.PI/2;
 plate.userData.installedStudy=installed;plate.userData.detachedStudy=!installed;plate.userData.photoAspect=DMG_A2_ASPECT;
 // Keep the uniquely drawn rear mask out of the fitted-hardware batch so
 // batching cannot replace its no-op raycast with a pickable default mesh.
 const mask=mesh(new THREE.ShapeGeometry(shape),m.rear,0,-T/2-.0002,0,parent);
 mask.name='dmg-a2-rear-solder-mask';
 // Use the front-oriented outline on the rear with reversed culling, not a second mirrored layout.
 mask.rotation.x=-Math.PI/2;mask.raycast=()=>{};
 function b(x,z,ww,h,dd,y,c,owner=g){
  return box(ww,h,dd,x,y,z,m[c],owner);
 }
 function cyl(x,z,r,h,y,c,owner=g){
  return cylinder(r,h,x,y,z,m[c],owner);
 }
 function bar(a,bv,width,y,colour,owner=g){
  const dx=bv[0]-a[0],dz=bv[1]-a[1];
  const o=b((a[0]+bv[0])/2,(a[1]+bv[1])/2,width,.0007,Math.hypot(dx,dz),y,colour,owner);
  o.rotation.y=Math.atan2(dx,dz);return o;
 }
 const copper=new THREE.Group();copper.name='dmg-a2-observed-rear-copper';copper.userData.segmentCount=routes.length;parent.add(copper);
 for(const [width,points] of routes){
  for(let i=1;i<points.length;i++)bar(p(...points[i-1]),p(...points[i]),width*.00036,-T/2-.00056,'trace',copper);
 }
 batch(copper);copper.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 for(const [x,z] of joints){
  const [a,bv]=p(x,z);
  cyl(a,bv,.0044,.0022,-T/2-.0010,'tin');
 }
 // Tin relief projects out of the solder face, preserving both the
 // calibrated pad location and the direction of the remaining bent leads.
 const relief=new THREE.Group();relief.name='dmg-a2-solder-relief';parent.add(relief);
 for(const [x,z,tx,tz] of leadEnds){
  const [sx,sz]=p(x,z),[ex,ez]=p(tx,tz);
  const from=new THREE.Vector3(sx,-T/2-.0008,sz);
  const to=new THREE.Vector3(ex,-T/2-.004,ez);
  const delta=to.clone().sub(from),mid=from.clone().lerp(to,.5);
  const pin=cyl(mid.x,mid.z,.00095,delta.length(),mid.y,'tin',relief);
  pin.name='dmg-a2-observed-lead-end';
  pin.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
 }
 for(const [x,z] of looseLands){
  const [u,v]=p(x,z);
  const ring=mesh(new THREE.RingGeometry(.0015,.0029,14),m.tin,u,-T/2-.00064,v,relief);
  ring.rotation.x=Math.PI/2;
  ring.name='dmg-a2-observed-open-land';
 }
 relief.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
 const backChips=[[108,144,28,55],[188,493,26,33],[194,663,26,29]];
 for(const [x,z,ww,dd] of backChips){
  const [a,bv]=p(x,z);
  b(a,bv,ww*.00032,.004,dd*.00037,-T/2-.002,'dark');
  for(const [dx,dz] of [[-.006,0],[.006,-.006],[.006,.006]])b(a+dx,bv+dz,.004,.0015,.003,-T/2-.0008,'tin');
 }
 for(const [x,z,ww] of [[173,231,40],[104,344,48],[191,345,48],[91,494,38],[165,582,43],[98,658,46],[187,828,46],[197,111,52]]){
  const [a,bv]=p(x,z),span=ww*.00030;
  b(a,bv,span,.0026,.008,-T/2-.0013,'dark');
  for(const sign of [-1,1])b(a+sign*span*.40,bv,span*.25,.003,.0082,-T/2-.0015,'tin');
 }
 const [tx,tz]=front(101,175);
 const [cx,cz]=front(108,622);
 const coil=cyl(tx,tz,.027,.021,T/2+.0105,'dark',parent);
 cyl(tx,tz,.023,.002,T/2+.022,'grey');
 cyl(tx,tz,.020,.0012,T/2+.0236,'dark');
 const cap=cyl(cx,cz,.019,.023,T/2+.0115,'dark',parent);
 cyl(cx,cz,.016,.002,T/2+.024,'tin');
 // Shape the five individually observed front bodies, not just their
 // centres. Colour bands reproduce appearance, not component value.
 const fired=mat('#9c1829',{roughness:.26});
 const glass=mat('#ad502e',{roughness:.32});
 const bands={purple:mat('#674c57'),black:mat('#222925'),gold:mat('#c4a264',{metalness:.43}),blue:mat('#557e9a')};
 function axial(x,z,r,span,kind,marks=[]){
  const [a,bv]=front(x,z);
  const centre=T/2+r;
  const material=kind==='resistor'?m.green:kind==='bead'?fired:glass;
  const profile=kind==='bead'?[[0,-.50],[.65,-.48],[.94,-.26],[1,0],[.94,.25],[.66,.47],[0,.50]]:
    [[0,-.50],[.52,-.50],[.82,-.42],[1,-.28],[1,.28],[.82,.42],[.52,.50],[0,.50]];
  const part=mesh(new THREE.LatheGeometry(profile.map(([radius,p])=>new THREE.Vector2(radius*r,p*span)),16),material,a,centre,bv,g);
  part.rotation.z=Math.PI/2;
  part.name='dmg-a2-observed-front-'+kind;
  part.userData.photoCentre=[x,z];
  for(const [offset,colour] of marks){
   const ring=mesh(new THREE.CylinderGeometry(r*1.018,r*1.018,.0019,16,1,true),bands[colour],a+offset*span,centre,bv,g);
   ring.rotation.z=Math.PI/2;ring.name='dmg-a2-front-band';
  }
  for(const sign of [-1,1]) {
   const from=new THREE.Vector3(a+sign*span*.45,centre,bv),to=new THREE.Vector3(a+sign*(span*.50+.010),T/2+.0006,bv+.0012);
   const control=from.clone().lerp(to,.72);control.y=centre-.0005;
   mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from,control,to]),8,.001,5),m.tin,0,0,0,g).name='dmg-a2-front-lead';
  }
 }
 axial(107,47,.0065,.020,'resistor',[[-.27,'purple'],[-.08,'black'],[.08,'black'],[.26,'gold']]);
 axial(110,352,.0051,.013,'diode',[[-.21,'blue']]);
 axial(113,407,.0068,.016,'bead');
 axial(115,481,.0042,.019,'diode',[[-.23,'black']]);
 axial(116,542,.0035,.012,'diode',[[-.20,'black']]);
 const j1=new THREE.Group(); j1.name='dmg-a2-j1-harness';parent.add(j1);
 for(const [i,colour] of [0x99382d,0x53564c,0x4b6849,0x587f5d].entries()){
  const [a,bv]=p(102,942+i*40);
  const left=installed?-.020:-.017;
  const points=[[a,-.004,bv],[a+left,-.009,bv+.007],[a+left-.007,-.009,bv+.013],[a+left-.010,-.004,bv+.020]];
  const tube=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(q=>new THREE.Vector3(...q))),12,.0015,6);
  mesh(tube,mat(colour),0,0,0,j1).name='dmg-a2-wire-'+i;
 }
 if(!installed){
  for(const z of [-.180,.152])box(W*.86,.008,.019,0,floor-parent.position.y+.006,z,m.grey,parent).name='dmg-a2-study-cradle';
 }
 batch(g);
 const parts=new Map();
 function target(id,x,z,ww,dd,yy,body){
  const hit=box(ww,.003,dd,x,yy,z,mat('#000',{visible:false}),parent);
  hit.name='teardown-region-'+id;hit.userData.teardownChip=id;
  if(body){body.name='teardown-chip-'+id;body.userData.teardownChip=id;}
  const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
   [[x-ww/2,yy,z-dd/2],[x+ww/2,yy,z-dd/2],[x+ww/2,yy,z+dd/2],[x-ww/2,yy,z+dd/2]].map(q=>new THREE.Vector3(...q))),
   new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false}));
  backing.visible=false;backing.raycast=()=>{};parent.add(backing);parts.set(id,{backing,body:body??hit});
 }
 if(installed){
  const [jx,jz]=p(103,1001),[kx,kz]=p(169,228);
  target('dmg-a2-j1',jx,jz,.026,.075,-.009,cyl(jx,jz+.008,.005,.002,-.004,'tin',parent));
  target('dmg-a2-coil-back',kx,kz,.053,.104,-.008,cyl(kx,kz,.004,.002,-.004,'tin',parent));
 }else if(!rear){
  target('dmg-a2-coil',tx,tz,.058,.061,.028,coil);
  target('dmg-a2-cap',cx,cz,.049,.044,.031,cap);
 }
 return {plate,width:W*(installed?1.7:1),depth:D,center:new THREE.Vector3(0,0,0),parts,
  cameraNormal:installed?new THREE.Vector3(.62,-1,.15):rear?new THREE.Vector3(.08,-1,.17):new THREE.Vector3(-.08,1,.19)};
}
