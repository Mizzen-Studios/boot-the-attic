import * as THREE from './vendor/three.module.js';
import { buildBoardSurface } from "./room-board-surface.mjs";
import { regionPolygon } from './room-board-photos.mjs';
import { describeDiscretePart } from './room-board-metadata.mjs';

// Machine-specific mesh builders load on demand and in parallel, so opening one
// machine's teardown never fetches the other machines' modules. Callers must
// await prepareBoardMesh(key) (or prepareAllBoardMeshes()) before buildBoardMesh(key).
const deps=Object.create(null);
const boardGroups={
 c64:()=>[import('./room-c64-connector-panel.mjs'),import('./room-c64-fitted-hardware.mjs'),import('./room-c64-replica.mjs'),import('./room-c64-edge-contacts.mjs'),import('./room-c64-cassette-tails.mjs')],
 atari2600:()=>[import('./room-atari2600-optical.mjs'),import('./room-atari2600-population.mjs'),import('./room-atari2600-rear-tracks.mjs')],
 nes:()=>[import('./room-nes-cpu07-optical-surface.mjs'),import('./room-nes-cpu07-components.mjs')],
 gameboy:()=>[import('./room-dmg-cpu04-population.mjs')],
 atari:()=>[import('./room-atari-mainboard-optical.mjs'),import('./room-atari-memory-guide.mjs')],
 'atari-cpu':()=>[import('./room-atari-cpu-optical.mjs'),import('./atari800-cpu-optical-data.mjs')],
 'atari-os':()=>[import('./room-atari-cpu-optical.mjs'),import('./atari800-os-optical-data.mjs')],
 'atari-ram':()=>[import('./room-atari-cpu-optical.mjs'),import('./room-atari-ram-optical.mjs')],
 dos:()=>[import('./room-ibm5150-fittings.mjs'),import('./room-ibm5150-population.mjs'),import('./room-ibm5150-optical.mjs')],
 spectrum:()=>[import('./room-spectrum-photo-trunk-data.mjs'),import('./room-spectrum-observed-passives-data.mjs'),import('./room-spectrum-observed-passives.mjs'),
  import('./room-spectrum-optical-front.mjs'),import('./room-spectrum-major-ics.mjs'),import('./room-spectrum-observed-support.mjs'),
  import('./room-spectrum-fitted-hardware.mjs'),import('./room-spectrum-front-copper.mjs')],
};
// Tables whose entries come from machine-specific data modules.
const boardTables={
 c64(){holes.c64=deps.c64ObservedCaseMounts.map(([,x,y,r])=>[x/4460,y/2332,r*.72/4460]);},
 'atari-cpu'(){outlines['atari-cpu']=deps.atariCpuOutline;},
 'atari-os'(){
  outlines['atari-os']=deps.atariOsOutline;holes['atari-os']=deps.atariOsHoles;
  atariOsAppearance={key:'atari-os',size:deps.atariOsSize,bits:deps.atariOsCopperBits,parts:deps.atariOsParts,fingers:deps.atariOsFingers};
 },
 dos(){logic.dos=deps.ibmSupportPackages;ibmBodyPlacements.isa=deps.ibmIsaSlots;},
};
const boardReady=new Map();
export function prepareBoardMesh(key){
  if(!boardReady.has(key)){
    const load=Object.hasOwn(boardGroups,key)?boardGroups[key]:null;
    boardReady.set(key,load?Promise.all(load()).then(modules=>{
      Object.assign(deps,...modules);boardTables[key]?.();boardReady.set(key,true);
    }).catch(error=>{boardReady.delete(key);throw error;}):true);
  }
  const state=boardReady.get(key);
  return state===true?Promise.resolve():state;
}
export const prepareAllBoardMeshes=()=>Promise.all(Object.keys(boardGroups).map(prepareBoardMesh));

// Outlines traced in the same normalized first-hand photo frame as the parts.
// Reconstructed visible side only: no inferred reverse routes or hidden parts.
const outlines={
 nes:[[.003,.012],[.079,.012],[.085,.027],[.655,.027],[.663,.008],[.857,.008],[.857,.455],[.818,.459],[.818,.725],[.67,.725],[.67,.666],[.010,.724]],
 gameboy:[[.082,.052],[.913,.052],[.913,.409],[.885,.417],[.918,.436],[.918,.527],[.883,.552],[.083,.552],[.083,.455],[.057,.429],[.083,.411]],
 'gameboy-lcd':[[.101,.088],[.90,.088],[.905,.30],[.858,.326],[.874,.727],[.745,.808],[.232,.811],[.16,.779],[.11,.674]],
 c64:[[.037,.046],[.945,.046],[.965,.083],[.965,.847],[.9,.868],[.035,.862]],
 spectrum:[[.073,.097],[.181,.097],[.211,.063],[.892,.070],[.915,.123],[.927,.882],[.887,.927],[.083,.912],[.061,.867]],
 dos:[[.015,.025],[.985,.025],[.985,.948],[.015,.948]],
 atari:[[.128,.084],[.859,.084],[.859,.503],[.842,.526],[.873,.558],[.873,.915],[.165,.915],[.165,.741],[.129,.721]],
 'atari-ram':[[.189,.066],[.898,.419],[.838,.910],[.763,.882],[.748,.918],[.120,.596],[.118,.513],[.051,.476]],
 atari2600:[[.04,.086],[.969,.083],[.964,.774],[.885,.915],[.038,.919]],
};
const holes={
 nes:[[.051,.041,.010],[.833,.04,.009],[.023,.698,.010],[.665,.705,.010]],
 gameboy:[[.120,.072,.022],[.882,.118,.022],[.105,.516,.022],[.875,.511,.018]],
 'gameboy-lcd':[[.174,.125,.015],[.845,.132,.014],[.195,.754,.015],[.721,.75,.012]],
 c64:[],
 spectrum:[[.099,.862,.008],[.909,.873,.008],[.094,.355,.008],[.903,.532,.008]],
 dos:[[.055,.043,.010],[.033,.553,.007],[.038,.918,.007],[.959,.934,.008],[.959,.068,.008]],
 atari:[[.236,.066,.010],[.831,.077,.011],[.887,.188,.011],[.886,.50,.009]],
 'atari-cpu':[],
 'atari-os':[],
 'atari-ram':[[0.3483368, 0.4530372, 0.0169643], [0.7537384, 0.6668471, 0.0178571]],
 atari2600:[[.057,.166,.009],[.946,.196,.008],[.055,.855,.009]],
};
// Package family and total pins. Bank arrays represent the photographed row only.
const packages={
 nes:{cpu:40,ppu:40,ram:24,vram:24,cart:'nes72',expansion:'nes48'},
 gameboy:{cpu:'qfp80',vram:28,wram:28,amp:18},
 'gameboy-lcd':{bias:'qfp16',speaker:'speaker'},
 c64:{cpu:40,vic:'shield',sid:28,cia:[2,40],ram:[8,16],rom:[3,24]},
 spectrum:{cpu:40,ula:40,lowram:[8,16],highram:[4,16],rom:28},
 dos:{cpu:40,pic:28,timer:24,ram:'banks',rom:'roms',slots:'isa'},
 atari:{pokey:40,pia:40,slots:'atariInstalledGuide',cart:'twoslots'},
 'atari-cpu':{antic:40,gtia:40,cpu:40},
 'atari-os':{atariOs1:24,atariOs2:24,atariFp:24},
 'atari-ram':{ram:'atariRamOptical'},
 atari2600:{cpu:28,tia:40,riot:40,r234:'r234',cart:'vcs24'},
};
let atariOsAppearance=null;
const boardColor={nes:'#256b4d',gameboy:'#326747','gameboy-lcd':'#507347',c64:'#255443',spectrum:'#3b4940',dos:'#2c674e',atari:'#256855','atari-cpu':'#46774e','atari-ram':'#537749','atari-os':'#647d4e',atari2600:'#1e8e77'};
// Additional landmarks traced directly from the photo. Format: [family, bounds].
const extra={
 nes:[['rf',[.700,.553,.955,.931]],['plug',[.709,.004,.771,.041]],['cap',[.298,.09,.345,.16]],['jack',[.949,.576,.993,.788]]],
 gameboy:[['slot',[.106,.389,.885,.517]],['knob',[.041,.317,.182,.406]],['jack',[.034,.215,.172,.273]],['jack',[.833,.214,.978,.258]],['switch',[.733,.047,.922,.092]],['crystal',[.211,.273,.260,.341]],['cap',[.863,.291,.924,.34]]],
 'gameboy-lcd':[['plug',[.404,.066,.657,.128]],['knob',[.83,.304,.964,.395]],['cap',[.68,.50,.753,.56]]],


 dos:[['crystal',[.329,.039,.367,.123]]],
 atari:[['edge',[.29,.069,.736,.10]]],
};
// Hand-traced package footprints, separate from the interactive named parts.
const logic={
 nes:[[14,.151,.123,.203,.150],[16,.582,.104,.654,.152],[16,.582,.195,.655,.237],[20,.407,.443,.520,.487],[16,.562,.476,.665,.525],[16,.684,.373,.767,.405]],
 dos:[],
 atari:[[14,.44,.524,.535,.556],[16,.446,.565,.539,.598],[16,.407,.677,.446,.734],[16,.447,.670,.49,.734]],
};
const visibleMetal={
 nes:[['shield',[.014,.013,.855,.063]],['shield',[.007,.06,.066,.702]],['crystal',[.295,.097,.352,.137]]],
 gameboy:[['spring',[.213,.514,.272,.616]],['plug',[.665,.498,.806,.563]],['cap',[.089,.052,.155,.093]]],
 dos:[],
};
/** Generator rows for one board, for metadata audits. @param {string} key */
export const boardDiscreteSources=key=>({extra:extra[key]||[],visibleMetal:visibleMetal[key]||[],logic:logic[key]||[]});
// Body centres traced on the 960×687 crop of German's 16–64 KiB 5150 specimen.
// Package envelopes, pin pitch, heights and hidden layers are not measured here.
// Keep banks 1–3 socketed and U28 empty as shown on the photographed specimen.
const ibmBodyPlacements={
 banks:[
  [[650,326],[650,356],[650,385],[650,415],[650,445],[651,475],[651,504],[652,534],[646,611]],
  [[726,328],[726,358],[726,388],[726,418],[726,447],[726,477],[726,507],[726,537],[724,614]],
  [[806,329],[806,358],[806,388],[806,417],[806,447],[805,477],[805,506],[805,536],[802,614]],
  [[881,328],[881,357],[881,386],[881,415],[881,444],[880,474],[880,506],[879,535],[879,614]],
 ],
 roms:[[552,609],[550,530],[551,469],[552,413],[553,357],[552,303]],
 isa:[],
};
export function buildBoardMesh({key,width,depth,regions,parent,mesh,box,cylinder,mat,materials,batch,boardTop=.067,floor=null}){
 if(Object.hasOwn(boardGroups,key)&&boardReady.get(key)!==true)throw new Error('Board mesh modules for "'+key+'" are not loaded. Await prepareBoardMesh(key) first.');
 const {addC64ConnectorPanel,addC64PackageSockets,buildC64HardwareShell,addC64ObservedCaseMounts,addAtari2600OpticalSurface,addAtari2600Population,
  addNesCpu07OpticalSurface,buildNesCpu07Components,addC64ReplicaScene,addC64ObservedTopContacts,buildAtariMemoryGuide,addAtariMainboardOptical,
  addAtariCpuOptical,addAtariCardOptical,addAtariRamOpticalCopper,buildAtariRamOptical,addAtari2600ObservedRearTracks,addIbm5150Fittings,
  ibmIsaWidthPx,ibmIsaFingersPerSide,ibmIsaHeight,spectrumPhotoTrunk,spectrumObservedPassives,addSpectrumObservedPassives,addDmgCpu04Population,
  addSpectrumOpticalFront,addSpectrumMajorIc,spectrumMajorIcs,addSpectrumObservedSupport,addSpectrumFittedHardware,addSpectrumObservedFrontCopper}=deps;
 const thickness=Math.min(width,depth)*.027;
 const point=(u,v)=>[(u-.5)*width,(v-.5)*depth];
 function path(shape,polygon){
  polygon.forEach(([u,v],i)=>{const [x,z]=point(u,v);if(i)shape.lineTo(x,-z);else shape.moveTo(x,-z);});
  shape.closePath();
 }
 const shape=new THREE.Shape();path(shape,outlines[key]);
 for(const [u,v,r] of holes[key]||[]){
  const hole=new THREE.Path(),[x,z]=point(u,v);hole.absarc(x,-z,r*width,0,Math.PI*2,true);shape.holes.push(hole);
 }
 const plate=mesh(new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,curveSegments:12}),mat(boardColor[key],{roughness:.57}),0,boardTop-thickness,0,parent);
 plate.rotation.x=-Math.PI/2;plate.name='teardown-pcb';plate.userData.photoAspect=width/depth;
 // Registry returned to the caller. Fitted-hardware builders below add to it
 // before the named regions are built.
 const result=new Map();
 if(key==='gameboy'){
  for(const [id,entry] of addDmgCpu04Population({shape,width,depth,boardTop,parent,box,mesh,mat,batch})||[])result.set(id,entry);
 }
 else if(key!=='spectrum'&&key!=='nes'&&key!=='atari-cpu'&&key!=='atari-os'&&key!=='atari')buildBoardSurface({key,width,depth,boardTop,parent,mesh,box,cylinder,mat,batch,deps});
 else if(key==='spectrum'){
  addSpectrumOpticalFront({width,depth,plate,parent,mesh,mat});
  addSpectrumObservedPassives({width,depth,boardTop,parent,mat,teardownChip:result});
  addSpectrumObservedSupport({width,depth,boardTop,parent,box,cylinder,mat,batch});
  addSpectrumFittedHardware({width,depth,boardTop,parent,box,cylinder,mesh,mat,batch,teardownChip:result});
 }
 if(key==='dos')addIbm5150Fittings({width,depth,boardTop,parent,box,cylinder,mat,batch,teardownChips:result});
 if(key==='atari')addAtariMainboardOptical({plate,width,depth,boardTop,parent,mesh,box,cylinder,mat,batch,deps,teardownChips:result});
 if(key==='atari-os')addAtariCardOptical({plate,width,depth,boardTop,parent,mesh,box,cylinder,mat,batch,teardownChips:result},atariOsAppearance);
 if(key==='atari-ram')addAtariRamOpticalCopper({plate,width,depth,boardTop,parent,mesh,mat});
 if(key==='atari-cpu')addAtariCpuOptical({plate,width,depth,boardTop,parent,mesh,box,cylinder,mat,batch,deps,teardownChips:result});
 if(key==='c64'){
  addC64ReplicaScene({width,depth,boardTop,parent,materials,teardownChip:result});
  addC64PackageSockets({width,depth,boardTop,parent,box,mat,batch});
  addC64ConnectorPanel({width,depth,boardTop,parent,mesh,box,cylinder,mat,teardownChip:result});
  const enclosure=new THREE.Group();enclosure.name='c64-rear-connector-and-rf';parent.add(enclosure);
  enclosure.position.y=boardTop;
  for(const kind of ['c64-rf-can','c64-expansion-can'])buildC64HardwareShell({kind,width,depth,parent:enclosure,mesh,box,mat});
 }
 if(key==='atari2600'){
  addAtari2600Population({width,depth,boardTop,parent,box,cylinder,mat,batch,discreteParts:(id,record)=>result.set(id,record)});
  addAtari2600OpticalSurface({face:'front',plate,width,depth,parent,mesh,mat});
 }
 if(key==='atari2600')addAtari2600ObservedRearTracks({width,depth,boardBottom:boardTop-thickness,parent,mat});
 const details=new THREE.Group();parent.add(details);
 if(floor!==null&&key==='c64')addC64ObservedCaseMounts({width,depth,boardTop,thickness,floor,parent,mesh,box,cylinder,mat});
 else if(floor!==null){
  const mounts=new THREE.Group();mounts.name='teardown-pcb-mounts';parent.add(mounts);
  const stem=mat('#474747',{roughness:.73}),head=mat('#aaa99e',{metalness:.62,roughness:.45});
  const stand=boardTop-thickness-floor;
  for(const [u,v,r] of holes[key]||[]){
   const [x,z]=point(u,v);
   cylinder(r*width*1.23,stand,x,floor+stand/2,z,stem,mounts).name='teardown-standoff';
   cylinder(r*width*.91,thickness+.003,x,boardTop-thickness/2+.0015,z,head,mounts).name='teardown-board-screw';
   box(r*width*1.30,.0015,r*width*.29,x,boardTop+.003,z,stem,mounts);
  }
 }
 const metal=mat('#b0a99a',{roughness:.37,metalness:.58}),pin=mat('#bfbba5',{roughness:.31,metalness:.45});
 const black=mat('#242523',{roughness:.46}),gold=mat('#caa24f',{metalness:.42,roughness:.32}),shield=mat('#92989a',{metalness:.38,roughness:.42});
 if(key==='c64')addC64ObservedTopContacts({width,depth,boardTop,parent:details,mesh,
  materials:{'gold-toned':gold,'silver-toned':metal}});
 if(key==='spectrum'){
  addSpectrumObservedFrontCopper({width,depth,boardTop,parent:details,mesh,material:metal});
  addSpectrumObservedFrontCopper({width,depth,boardTop,parent:details,mesh,material:metal,
   study:spectrumPhotoTrunk,name:'teardown-spectrum-observed-front-trunk'});
 }
 if(key==='nes'){
  addNesCpu07OpticalSurface({face:'front',plate,width,depth,parent,mesh,mat});
  const named=buildNesCpu07Components({width,depth,boardTop,parent,mesh,box,cylinder,mat,materials,batch,
   discreteParts:(id,record)=>result.set(id,record)});
  for(const [id,entry] of named)result.set(id,entry);
  return {plate,chips:result};
 }
 function fit(region){
  const points=regionPolygon(region).map(([u,v])=>point(u,v));
  const edge=(a,b)=>[b[0]-a[0],b[1]-a[1]],len=a=>Math.hypot(...a);
  const e=edge(points[0],points[1]),f=edge(points[1],points[2]);
  return {x:points.reduce((s,p)=>s+p[0],0)/4,z:points.reduce((s,p)=>s+p[1],0)/4,w:len(e),d:len(f),angle:-Math.atan2(e[1],e[0])};
 }
 function buildPart(descriptor,region,id,discreteInfo=null){
  const f=fit(region),a=new THREE.Group();if(id)a.userData.teardownChip=id;parent.add(a);a.position.set(f.x,boardTop,f.z);a.rotation.y=f.angle;
  const unit=Math.min(width,depth),b=f.w,c=f.d;let top=unit*.045;
  const detail=new THREE.Group();a.add(detail);
  let body,setRevealed;
  if(key==='c64'&&id==='vic'){
   const posed=new THREE.Group();a.add(posed);posed.position.set(-f.x,0,-f.z);
   const fitted=buildC64HardwareShell({kind:'c64-vic-shield',width,depth,parent:posed,mesh,box,mat});
   body=fitted.cover;top=fitted.top;setRevealed=fitted.setRevealed;
  }else if(key==='spectrum'&&Object.hasOwn(spectrumMajorIcs,id)){
   ({body,top}=addSpectrumMajorIc({id,point,f,unit,parent:a,detail,box,mat,black,pin}));
  }else if(key==='spectrum'&&spectrumObservedPassives.memoryBodies[id]){
   top=unit*.034;
   for(const [ref,px,py,pw,pd] of spectrumObservedPassives.memoryBodies[id]){
    const [wx,wz]=point(px/960,py/578),x=wx-f.x,z=wz-f.z,ww=pw*width/960,dd=pd*depth/578;
    const part=box(ww,top,dd,x,top/2,z,black,a);
    part.name='spectrum-observed-'+ref;
    part.userData.teardownChip=id;
    part.userData.observedPackage=ref;
    body??=part;
   }
  }else if(key==='dos'&&Object.hasOwn(ibmBodyPlacements,descriptor)){
   const contact=mat('#343637',{roughness:.84});
   const positions=descriptor==='banks'?ibmBodyPlacements.banks.flat():ibmBodyPlacements[descriptor];
   const [pixelW,pixelD]=descriptor==='banks'?[62,20]:descriptor==='roms'?[94,39]:[ibmIsaWidthPx,31];
   const bw=pixelW*width/960,bd=pixelD*depth/687,isa=descriptor==='isa';
   const pins=descriptor==='banks'?8:descriptor==='roms'?14:ibmIsaFingersPerSide;
   const socketHeight=unit*.012,packageHeight=unit*.024,connectorHeight=unit*ibmIsaHeight;
   top=isa?connectorHeight:socketHeight+packageHeight;
   for(const [i,[px,py]] of positions.entries()){
    const [wx,wz]=point(px/960,py/687),x=wx-f.x,z=wz-f.z;
    const mounted=isa||descriptor==='roms'||i>=9,empty=descriptor==='roms'&&i===0;
    const bottom=mounted?socketHeight:0;
    let part;
    if(isa||empty){
     const tall=isa?connectorHeight:socketHeight;
     for(const side of [-1,1]){
      const sideWall=box(bw,tall,bd*.19,x,tall/2,z+side*bd*.39,black,a);
      part??=sideWall;
     }
     box(bw,tall*.22,bd*.75,x,tall*.11,z,contact,detail);
    }else{
     if(mounted)box(bw*1.05,socketHeight,bd*1.17,x,socketHeight/2,z,contact,detail);
     part=box(bw,packageHeight,bd,x,bottom+packageHeight/2,z,black,a);
    }
    part.name='ibm-5150-'+descriptor+'-'+i;
    part.userData.ibmPart={kind:descriptor,index:i,socketed:mounted,fitted:!empty};
    if(id)part.userData.teardownChip=id;
    body??=part;
    for(const side of [-1,1])for(let j=0;j<pins;j++){
     const dx=((j+.5)/pins-.5)*bw*.91;
     box(bw*.42/pins,unit*.006,bd*(isa||empty?.16:.15),x+dx,isa?top*.40:bottom+unit*.003,z+side*bd*(isa||empty?.28:.54),isa?gold:pin,detail);
    }
   }
  }else if(descriptor==='atariRamOptical'){
   const card=buildAtariRamOptical({group:a,detail,box,cylinder,mesh,mat,batch,
    register:(partId,entry)=>result.set(partId,entry),
    point:([u,v])=>{const [x,z]=point(u,v),dx=x-f.x,dz=z-f.z;
     return [Math.cos(f.angle)*dx-Math.sin(f.angle)*dz,Math.sin(f.angle)*dx+Math.cos(f.angle)*dz];},
    pixel:width/1120});
   body=card.body;top=card.top;
  }else if(descriptor==='atariInstalledGuide'){
   const guide=buildAtariMemoryGuide({group:a,detail,box,mat,batch,
    screenPoint:(px,py)=>{const [x,z]=point(px/500,py/671);return [x-f.x,z-f.z];}});
   body=guide.body;top=guide.top;
  }else if(descriptor==='r234'){
   const radius=b*.37, length=c*.52;
   top=radius*2.25;
   const lay=(object)=>{object.rotation.x=Math.PI/2;return object;};
   for(const sign of [-1,1]){
    const z=sign*c*.424;
    cylinder(b*.27,.0008,0,.0004,z,pin,detail);
    lay(cylinder(radius*.18,c*.22,0,top*.52,sign*c*.34,pin,detail));
    cylinder(radius*.18,top*.50,0,top*.26,z,pin,detail);
   }
   body=lay(cylinder(radius,length,0,top*.53,0,mat('#ddbd8c',{roughness:.67}),a));
   for(const [i,color] of ['#747783','#bd3038','#794020','#aa8a42'].entries()){
    const z=[-.31,-.12,.07,.34][i]*length;
    lay(cylinder(radius*1.015,length*.085,0,top*.53,z,mat(color),detail));
   }
  }else if(descriptor==='speaker'||descriptor==='knob'||descriptor==='cap'){
   const radius=Math.min(b,c)*.48;top=unit*(descriptor==='cap'?.09:.067);
   body=cylinder(radius,top,0,top/2,0,descriptor==='cap'?shield:black,a);
   cylinder(radius*.62,top*.07,0,top*1.02,0,descriptor==='speaker'?metal:black,detail);
  }else if(typeof descriptor==='number'||String(descriptor).startsWith('qfp')||Array.isArray(descriptor)){
   const bank=Array.isArray(descriptor)?descriptor:null;
   const longX=b>=c,qfp=typeof descriptor==='string'&&descriptor.startsWith('qfp');
   top=unit*(qfp?.026:.039);
   const count=bank?.[0]||1,pins=bank?.[1]||(qfp?Number(descriptor.slice(3)):descriptor);
   const spreadX=!!bank&&longX;
   const columns=spreadX?count:1, rows=count/columns;
   const bw=b/columns*(bank?.78:.84),bd=c/rows*(bank?.79:.84);
   for(let i=0;i<count;i++){
    const x=((i%columns+.5)/columns-.5)*b,z=((Math.floor(i/columns)+.5)/rows-.5)*c;
    const row=Math.max(2,Math.round(pins/(qfp?4:2))),alongX=bw>=bd||qfp;
    if(key==='atari-cpu'){
     const socketHeight=top*.24, chipHeight=top-socketHeight;
     const socket=mat('#151a17',{roughness:.75});
     box(bw*1.06,socketHeight,bd*1.06,x,socketHeight/2,z,socket,detail)
      .name='atari-processor-socket-'+id;
     const processor=box(bw,chipHeight,bd,x,socketHeight+chipHeight/2,z,black,a);
     body??=processor;
     if(id)processor.userData.teardownChip=id;
     processor.userData.atariProcessorSocket={height:socketHeight,contacts:row*2};
     for(const side of [-1,1])for(let n=0;n<row;n++){
      const k=(n+.5)/row-.5;
      const [lx,lz]=alongX?[x+k*bw,z+side*bd*.54]:[x+side*bw*.54,z+k*bd];
      const [lw,ld]=alongX?[bw*.025,bd*.105]:[bw*.105,bd*.025];
      const leg=box(lw,top*.42,ld,lx,top*.29,lz,pin,detail);
      leg.name='atari-processor-contact-'+id;
      // A separately raised shoulder traces the visible bend into the
      // package wall; the darker socket remains beneath the row.
      const [sx,sz]=alongX?[lx,z+side*bd*.495]:[x+side*bw*.495,lz];
      box(alongX?lw:lw*1.35,top*.11,alongX?ld*1.35:ld,sx,top*.54,sz,pin,detail);
     }
     continue;
    }
    const packageMesh=box(bw,top,bd,x,top/2,z,black,a);body??=packageMesh;
    if(id)packageMesh.userData.teardownChip=id;
    if(row<=40)for(const side of [-1,1])for(let n=0;n<row;n++){
     const k=(n+.5)/row-.5;
     if(alongX)box(bw/row*.56,unit*.010,bd*.16,x+k*bw,top*.26,z+side*bd*.55,pin,detail);
     else box(bw*.16,unit*.010,bd/row*.56,x+side*bw*.55,top*.26,z+k*bd,pin,detail);
     if(qfp)box(bw*.13,unit*.010,bd/row*.56,x+side*bw*.55,top*.26,z+k*bd,pin,detail);
    }
    if(qfp)cylinder(Math.min(bw,bd)*.055,unit*.005,x-bw*.38,top+.001,z+bd*.35,shield,detail);
   }
  }else if(descriptor==='vcs24'){
   // Donor shows an outer guide, a narrower raised carrier and three
   // distinct apertures. Register them in the original 1250×748 frame.
   top=unit*.116;
   const px=x=>(x-619)*b/442,pz=z=>(z-303)*c/166;
   const poly=(Contour,points)=>{
    const shape=new Contour();
    points.forEach(([u,v],i)=>shape[i?'lineTo':'moveTo'](px(u),-pz(v)));
    shape.closePath();return shape;
   };
   const rectangle=(l,n,r,f)=>[[l,n],[r,n],[r,f],[l,f]];
   const mould=(outline,windows,start,height,finish,name)=>{
    const shape=poly(THREE.Shape,outline);
    for(const window of windows)shape.holes.push(poly(THREE.Path,window));
    const result=mesh(new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}),finish,0,start,0,a);
    result.rotation.x=-Math.PI/2;result.name=name;
    result.userData.teardownChip=id;return result;
   };
   const frame=[[444,220],[790,220],[817,232],[839,261],[840,344],[819,370],[789,385],[448,385],[414,372],[398,344],[398,261],[415,235]];
   const window=[[449,238],[786,238],[813,256],[820,276],[819,337],[806,354],[782,367],[451,367],[426,350],[416,333],[416,271],[427,251]];
   const carrier=rectangle(441,265,795,343);
   const entrances=[rectangle(448,303,480,322),rectangle(532,302,707,323),rectangle(754,303,790,322)];
   mould(frame,[window],0,top*.68,mat('#171a1b',{roughness:.64}),'atari2600-j200-outer-guide');
   body=mould(carrier,entrances,top*.24,top*.76,black,'atari2600-j200-carrier');
   body.userData.fittedApertures=3;
   // The cartridge has 24 contacts. Show the two recessed spring rows
   // without labelling a pinout or claiming the unseen spring profile.
   const contacts=new THREE.Group();contacts.name='atari2600-j200-contact-rows';a.add(contacts);
   const spring=mat('#897353',{roughness:.47,metalness:.51});
   for(const side of [-1,1])for(let pinIndex=0;pinIndex<12;pinIndex++){
    const x=px(542+14.22*pinIndex),z=pz(312.5+side*7.2);
    const springEnd=box(b*4/442,top*.48,c*3.0/166,x,top*.48,z,spring,contacts);
    springEnd.rotation.x=side*.17;springEnd.raycast=()=>{};
   }
  }else if(['slot','isa','twoslots','plug','nes72','nes48'].includes(descriptor)){
   top=unit*(descriptor==='isa'?.066:.073);
   const rows=descriptor==='isa'?5:descriptor==='twoslots'?2:1;
   for(let r=0;r<rows;r++){
    const split=descriptor==='twoslots',rw=split?b*.44:b,rd=!split?c/rows*.58:c;
    const z=split?0:((r+.5)/rows-.5)*c,x=split?((r+.5)/rows-.5)*b:0;
    for(const side of [-1,1]){const wall=box(rw,top,rd*.19,x,top/2,z+side*rd*.375,black,a);if(id)wall.userData.teardownChip=id;body??=wall;}
    box(rw*.96,top*.2,rd*.7,x,top*.10,z,black,detail);
    const receptacle={nes72:36,nes48:24,isa:31}[descriptor];
    if(receptacle){
     for(const side of [-1,1])for(let j=0;j<receptacle;j++){
      const offset=((j+.5)/receptacle-.5)*rw*.90;
      box(rw*.44/receptacle,top*.11,rd*.2,x+offset,top*.42,z+side*rd*.15,gold,detail);
     }
    }else for(let j=0;j<20;j++)box(rw*.020,top*.11,rd*.37,x+(j/20-.48)*rw,top*.27,z,gold,detail);
   }
  }else{
   if(descriptor==='spring'){
    const turns=5,r=Math.min(b,c)*.35;
    const helix=Array.from({length:61},(_,i)=>{
     const a=i/60*turns*2*Math.PI;return new THREE.Vector3(r*Math.cos(a),r+r*Math.sin(a),(i/60-.5)*c*.87);
    });
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),60,r*.15,5,false),pin,0,0,0,detail);
   }else if(descriptor==='fuse'){
    const alongX=b>=c,len=(alongX?b:c)*.96,r=Math.min(b,c)*.36;
    const tube=cylinder(r,len,0,r,0,black,detail);if(alongX)tube.rotation.z=Math.PI/2;else tube.rotation.x=Math.PI/2;
    for(const sign of [-1,1]){
     const p=sign*len*.425,cap=cylinder(r*1.05,len*.14,alongX?p:0,r,alongX?0:p,pin,detail);
     cap.rotation.copy(tube.rotation);
    }
   }else if(descriptor==='edge'){
    top=unit*.006;
    for(let i=0;i<28;i++)box(b*.024,top,c,(i/28-.482)*b,top/2,0,gold,detail);
   }else{
    top=unit*(descriptor==='shield'||descriptor==='rf'?.11:descriptor==='jack'?.084:.047);
    const finish=descriptor==='jackboard'?mat('#816333'):['switch','jack'].includes(descriptor)?black:shield;
    body=box(b*.97,top,c*.97,0,top/2,0,finish,a);
    if(['shield','rf'].includes(descriptor))box(b,top*.085,c,0,top,0,metal,detail);
   }
  }
  if(id){
   let target;
   if(discreteInfo){
    // One named pick shape covers the whole component; the fine legs and pads
    // stay in the batched detail group. Parts with no body mesh use this shape.
    const hitHeight=Math.max(top,unit*.012);
    target=box(b,hitHeight,c,0,hitHeight/2,0,mat('#000',{visible:false}),a);
    target.name='teardown-part-hit-'+id;a.name='teardown-part-'+id;
    body??=target;
   }
   if(body&&body!==target){body.name='teardown-chip-'+id;}
   if(body&&descriptor!=='atariRamOptical')body.userData.teardownChip=id;
   const points=regionPolygon(region).map(([u,v])=>{const [x,z]=point(u,v);return new THREE.Vector3(x,boardTop+top+.004,z);});
   const material=new THREE.LineBasicMaterial({color:'#ffd77d',depthTest:false,toneMapped:false});materials.add(material);
   const backing=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),material);backing.visible=false;
   backing.raycast=()=>{};parent.add(backing);
   result.set(id,discreteInfo?{body,backing,setRevealed,label:discreteInfo.label,info:discreteInfo.info}:{body,backing,setRevealed});
   if(!discreteInfo){
    // Invisible top hit area is only used for verified multi-package bank regions.
    // On the RAM card it is a thin slab at board level, below every component
    // pick, so it only answers where no individual part is under the pointer.
    const slab=descriptor==='atariRamOptical';
    target=box(b,slab?unit*.0015:unit*.002,c,0,slab?unit*.00075:top+.002,0,mat('#000',{visible:false}),a);
    target.name='teardown-region-'+id;
   }
   target.userData.teardownChip=id;target.castShadow=target.receiveShadow=false;
  }
  if(!['atariInstalledGuide','atariRamOptical'].includes(descriptor))batch(detail);
  if(key==='spectrum'&&Object.hasOwn(spectrumMajorIcs,id))detail.traverse(o=>{if(o.isMesh)o.raycast=()=>{};});
  if(!id)batch(a);
 }
 for(const [id,region] of Object.entries(regions))buildPart(packages[key][id],region,id);
 for(const [source,rows] of [['extra',extra[key]],['visibleMetal',visibleMetal[key]]]){
  (rows||[]).forEach(([kind,region],index)=>{
   const info=describeDiscretePart(key,source,index);buildPart(kind,region,info?.id,info||null);
  });
 }
 (logic[key]||[]).forEach(([pins,...region],index)=>{
  const info=describeDiscretePart(key,'logic',index);buildPart(pins,region,info?.id,info||null);
 });
 // The four headphone leads are drawn once, from the JACK 03 J1 pins to the
 // anchors in room-dmg-jack03.mjs, so this board no longer carries loose copies.
 batch(details);
 return {plate,chips:result};
}
