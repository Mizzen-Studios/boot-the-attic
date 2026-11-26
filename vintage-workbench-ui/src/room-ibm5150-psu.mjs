import * as THREE from './vendor/three.module.js';
import {ibmPsuPowerPopulation,ibmPsuAcPopulation,ibmPsuSolderCorridors} from './room-ibm5150-psu-data.mjs';

const source='https://www.minuszerodegrees.net/5150/psu/5150_psu_from_sams_computerfacts.pdf';
const credit={source,author:'Howard W. Sams Computerfacts',license:'reference only · original 3D study',regions:{}};
export const IBM_PSU_PHOTOS=[
 {...credit,key:'ibm-psu-main',aspect:467/709,title:'PSU power board (comparison)',heading:'IBM 5150 PSU · power board',
  note:'Detached comparison of one documented 63.5 W supply variant. Large bodies follow the fitted view; less distinct parts are located approximately by the service guide. Not the PSU fitted to this 3D chassis.'},
 {...credit,key:'ibm-psu-solder',aspect:616/932,title:'PSU solder side (comparison)',heading:'IBM 5150 PSU · power board solder side',
  note:'Detached comparison: selected visible copper corridors from the power board’s solder face. Not a complete track map or verified circuit connectivity.'},
 {...credit,key:'ibm-psu-ac',aspect:561/810,title:'PSU AC input board (comparison)',heading:'IBM 5150 PSU · AC input board 204-1067C',
  note:'Detached comparison: the visible AC filter board and parts from one documented supply variant. Occluded parts are approximate. Its underside and concealed routes are not shown.'},
];

export function buildIbmPsuStudy({key,parent,mat,mesh,box,cylinder,batch,floor}){
 const ac=key==='ibm-psu-ac',rear=key==='ibm-psu-solder';
 const aspect=ac?561/810:rear?616/932:467/709;
 const width=ac?.39:.53,depth=width/aspect,bottom=floor+.035,top=bottom+.008;
 const bx=u=>(u-.5)*width,bz=v=>(v-.5)*depth;
 const colors={
  pcb:mat(ac?'#8d7148':'#59674d',{roughness:.85}), dark:mat('#292d29'), can:mat('#39413c'),
  metal:mat('#aeb1a6',{roughness:.55,metalness:.38}), warm:mat('#85736a'),
  glass:mat('#847c67',{roughness:.22,transparent:true,opacity:.64,depthWrite:false}),
  cream:mat('#d6c9a4'), coil:mat('#a46d4b',{roughness:.74,metalness:.22}), cap:mat('#aa7545'),
  trace:mat('#ac8657',{roughness:.64,metalness:.32}),
 };
 const boardShape=new THREE.Shape();
 boardShape.moveTo(bx(0),-bz(0));boardShape.lineTo(bx(0),-bz(1));boardShape.lineTo(bx(1),-bz(1));
 boardShape.lineTo(bx(1),-bz(0));boardShape.closePath();
 const holes=ac?[[.067,.047,.013],[.183,.503,.025],[.911,.203,.018],[.905,.818,.027]]
  :[[.043,.019,.015],[.942,.02,.015],[.033,.979,.015],[.942,.975,.015]];
 for(const [u,v,r] of holes){
  const hole=new THREE.Path();
  hole.absarc(bx(u),-bz(v),r*width,0,Math.PI*2,true);boardShape.holes.push(hole);
 }
 const plate=mesh(new THREE.ExtrudeGeometry(boardShape,{depth:top-bottom,bevelEnabled:false}),colors.pcb,0,bottom,0,parent);
 plate.rotation.x=-Math.PI/2;plate.name='teardown-pcb';plate.userData.photoAspect=aspect;
 parent.userData.ibmPsuStudy={key,detached:true,surface:rear?'solder':'component'};
 const details=new THREE.Group();details.name='ibm-psu-opaque';parent.add(details);
 const glassPieces=new THREE.Group();parent.add(glassPieces);
 const selected=[...(rear?[]:ac?ibmPsuAcPopulation:ibmPsuPowerPopulation)];
 for(const entry of selected){
  const {u,v,ref,kind,basis,longitudinal}=entry;
  const datum=new THREE.Group();datum.name='ibm-psu-part-'+ref;
  datum.userData.ibmPsuPart={ref,kind,basis};
  const limited=Math.max(.022,Math.min(.977,u));datum.position.set(bx(limited),top,bz(v));parent.add(datum);
  const part=new THREE.Group();part.position.copy(datum.position);
  if(longitudinal||kind==='dip-z')part.rotation.y=Math.PI/2;
  details.add(part);
  const B=(w,h,d,x,y,z,c)=>box(w,h,d,x,y,z,colors[c],part);
  const C=(r,h,x,y,z,c)=>cylinder(r,h,x,y,z,colors[c],part);
  const axle=(r,h,x,y,z,c)=>{const o=C(r,h,x,y,z,c);o.rotation.z=Math.PI/2;return o;};
  if(kind==='can'||kind==='can-big'){
   const r=width*(kind==='can-big'?.066:.041),h=width*(kind==='can-big'?.150:.073);
   C(r,h,0,h/2,0,'can');C(r*.87,.0017,0,h+.0007,0,'metal');C(r*.91,.0025,0,.0013,0,'dark');
  }else if(kind==='can-laid'){
   const r=width*.071,span=width*.45;
   axle(r,span,0,r,0,'can');
   for(const sign of [-1,1])axle(r*.89,.004,sign*span/2,r,0,'metal');
  }else if(kind==='dip'||kind==='dip-z'){
   const w=width*.12,d=width*.045;
   B(w,.011,d,0,.008,0,'dark');
   for(const side of [-1,1])for(let i=0;i<7;i++)B(w*.07,.005,.006,(i-3)*w*.126,.0026,side*d*.53,'metal');
  }else if(kind==='transformer'||kind==='transformer-small'||kind==='choke'){
   const w=width*(kind==='transformer'?.30:kind==='choke'?.44:.13),d=w*.83,h=w*.66;
   B(w,h*.17,d,0,h*.085,0,'dark');
   B(w*.75,h*.67,d*.69,0,h*.42,0,'coil');
   for(const sign of [-1,1])B(w*.13,h*.84,d*.94,sign*w*.44,h*.42,0,'metal');
   B(w*.68,h*.13,d*.82,0,h*.77,0,'dark');
   if(kind==='choke')for(const x of [-.24,.24])B(w*.12,h*.53,d*.72,x*w,h*.39,0,'cream');
  }else if(kind==='toroid'){
   const shape=new THREE.TorusGeometry(width*.032,width*.009,8,22);
   const toroid=mesh(shape,colors.coil,0,width*.012,0,part);toroid.rotation.x=-Math.PI/2;
   B(width*.038,width*.009,width*.038,0,width*.0045,0,'dark');
  }else if(kind==='plug'){
   const w=ac?width*.25:width*.10,d=width*.10,h=width*.039;
   B(w,h*.31,d,0,h*.155,0,'cream');
   for(const side of [-1,1])B(w,h*.75,d*.16,0,h*.62,side*d*.42,'cream');
   for(const i of [-1.5,-.5,.5,1.5])B(w*.07,h*.53,d*.27,i*w*.20,h*.46,0,'metal');
  }else if(kind==='transistor'){
   B(width*.037,.016,width*.022,0,.009,0,'dark');
   for(const x of [-.009,0,.009])C(.0012,.008,x,.004,.002,'metal');
  }else if(kind==='fuse'){
   const w=width*.40,r=width*.025;
   for(const s of [-1,1]){
    B(width*.065,.018,width*.11,s*w*.44,.009,0,'dark');
    axle(r*1.13,width*.073,s*w*.44,r+.006,0,'metal');
   }
   const tube=cylinder(r,w*.78,part.position.x,part.position.y+r+.006,part.position.z,colors.glass,glassPieces);
   tube.rotation.z=Math.PI/2;
   axle(.0015,w*.78,0,r+.006,0,'metal');
  }else if(kind==='wound'){
   const r=width*.045,span=width*.23;
   axle(r,span,0,r,0,'coil');
   for(const side of [-1,1])for(const i of [0,1,2])axle(r*(1.05-i*.02),width*.014,side*span*(.29+i*.092),r,0,'dark');
   axle(r*1.04,span*.48,0,r,0,'cream');
  }else{
   const r=width*(kind==='cap'?.013:.006),span=width*(kind==='cap'?.041:.052);
   axle(r*.31,span*1.53,0,r,0,'metal');
   axle(r,span,0,r,0,kind==='diode'?'dark':kind==='cap'?'cap':'warm');
   for(const sign of [-1,1])C(r*.27,r,sign*span*.74,r/2,0,'metal');
  }
 }
 if(rear){
  const routes=new THREE.Group();routes.name='ibm-psu-inert-copper';parent.add(routes);
  const points=[];
  const y=top+.0003;
  for(const {width:w,path} of ibmPsuSolderCorridors){
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],x0=bx(a[0]),z0=bz(a[1]),x1=bx(b[0]),z1=bz(b[1]);
    const dd=Math.hypot(x1-x0,z1-z0),half=w*width*.29,dx=(z1-z0)*half/dd,dz=(x0-x1)*half/dd;
    const p=[x0+dx,y,z0+dz],q=[x0-dx,y,z0-dz],r=[x1+dx,y,z1+dz],s=[x1-dx,y,z1-dz];
    points.push(...p,...q,...r,...r,...q,...s);
   }
  }
  const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geom.computeVertexNormals();
  const copper=mesh(geom,colors.trace,0,0,0,routes);
  copper.name='ibm-psu-selected-visible-solder-corridors';
  copper.userData.visibleSpanCount=ibmPsuSolderCorridors.length;
  copper.castShadow=copper.receiveShadow=false;
 }
 batch(details);
 parent.traverse(item=>{if(item.isMesh&&item!==plate)item.raycast=()=>{};});
 return {plate,width,depth,top,center:new THREE.Vector3(0,top,0)};
}
