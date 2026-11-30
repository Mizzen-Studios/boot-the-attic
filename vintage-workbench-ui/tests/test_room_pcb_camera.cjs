'use strict';
const test=require('node:test'),assert=require('node:assert/strict');

test('the PCB camera zooms closer and background drags never close the assembly',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const reducedMotion of [true,false]){
  let state=null;
  const e=environment(390,844,{initialMachine:'gameboy',compact:true,reducedMotion,onTeardown:value=>{state=value;}});
  try{
   let time=1;
   const settle=(frames=55)=>{for(let i=0;i<frames;i++)e.step(time+=16);};
   e.api.setTeardown(true);settle();
   const scene=e.renderer.scene;
   const center=scene.getObjectByName('teardown-gameboy').getObjectByName('teardown-pcb').getWorldPosition(new THREE.Vector3());
   const assemblyDistance=e.renderer.camera.position.distanceTo(center);
   e.api.focusTeardown();settle();
   const distance=e.renderer.camera.position.distanceTo(center);
   assert.ok(distance<assemblyDistance*.8,'inspection closes in on the board');
   const camera=e.renderer.camera,before=camera.position.clone();
   const canvas=e.renderer.domElement.listeners;
   const finger={clientX:10,clientY:15,button:0,buttons:1,pointerId:13,pointerType:'mouse',
    isPrimary:true,detail:1,cancelable:true,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
   canvas.pointerdown({...finger});canvas.pointermove({...finger,clientX:89,clientY:42});settle(8);
   assert.ok(camera.position.distanceTo(before)>.015,'holding a drag rotates the real camera');
   canvas.pointerup({...finger,clientX:89,clientY:42,buttons:0});canvas.click({...finger,clientX:89,clientY:42,buttons:0});
   assert.equal(state?.level,'board','a drag is not a background click');
   settle();
   // A drag now leaves the board orbited, so compare the wheel against the pose just before it.
   const beforeWheel=camera.position.distanceTo(center);
   const wheel={...finger,clientX:195,clientY:422,deltaY:-160,deltaMode:0};
   canvas.wheel(wheel);settle();
   assert.ok(camera.position.distanceTo(center)<beforeWheel*.96,'wheel input can move even closer');
   assert.equal(wheel.defaultPrevented,true,'wheel does not scroll the surrounding room');
  }finally{e.api.dispose();}
 }
});

/**
 * @typedef {{clientX:number,clientY:number,button:number,buttons:number,pointerId:number,pointerType:string,isPrimary:boolean,detail:number,cancelable:boolean,deltaY?:number,deltaMode?:number,defaultPrevented?:boolean,preventDefault():void,stopImmediatePropagation():void}} FakePointer
 */

test('empty-background taps step out one level at a time and never skip the fitted board',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 let exercisedZoomedTaps=0;
 for(const [width,height,compact] of [[390,844,true],[1440,850,false]])for(const reducedMotion of [true,false]){
  /** @type {{level?:string,selected?:string|null}|null} */let state=null;
  const e=environment(width,height,{initialMachine:'dos',compact,reducedMotion,onTeardown:value=>{state=value;}});
  try{
   let time=1;
   const settle=(frames=70)=>{for(let i=0;i<frames;i++)e.step(time+=16);};
   const camera=e.renderer.camera,scene=e.renderer.scene,canvas=e.renderer.domElement.listeners;
   /** @type {FakePointer} */
   const finger={clientX:6,clientY:8,button:0,buttons:1,pointerId:21,pointerType:'mouse',
    isPrimary:true,detail:1,cancelable:true,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){}};
   e.api.setTeardown(true);settle();
   e.api.focusTeardown();settle();
   assert.equal(state?.level,'board');
   const assembly=scene.getObjectByName('teardown-dos'),pot=scene.getObjectByName('teardown-tool-pot');
   assert.ok(assembly&&pot,'the teardown assembly and the tool pot exist');
   const pcb=assembly.getObjectByName('teardown-pcb')||assembly;
   const center=new THREE.Box3().setFromObject(pcb).getCenter(new THREE.Vector3());
   const fitted=camera.position.distanceTo(center);
   // A point is occupied when a visible mesh of the assembly (board, chip, lid) or
   // the tool pot lies under it. The scene's own pick resolves nothing else, so an
   // unoccupied point is a pure background tap and cannot be a tool, lid or board press.
   const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
   const shown=object=>{for(let node=object;node;node=node.parent)if(!node.visible)return false;return true;};
   const occupied=(x,y)=>{
    ndc.set(x/width*2-1,1-y/height*2);raycaster.setFromCamera(ndc,camera);
    return [assembly,pot].some(root=>raycaster.intersectObject(root,true).some(({object})=>shown(object)));
   };
   /** @returns {{x:number,y:number}|null} Empty viewport point with a 10px clear halo, farthest from the centre first. */
   const findEmpty=()=>{
    const grid=[];
    for(let i=0;i<=16;i++)for(let j=0;j<=16;j++)grid.push([width*(.03+.94*i/16),height*(.03+.94*j/16)]);
    grid.sort((a,b)=>Math.hypot(b[0]-width/2,b[1]-height/2)-Math.hypot(a[0]-width/2,a[1]-height/2));
    const halo=[[0,0],[10,0],[-10,0],[0,10],[0,-10],[10,10],[-10,-10],[10,-10],[-10,10]];
    const found=grid.find(([x,y])=>halo.every(([dx,dy])=>!occupied(x+dx,y+dy)));
    return found?{x:found[0],y:found[1]}:null;
   };
   /** Empty-background tap: press, release and click on a point proven to hold no hardware. */
   const tap=spot=>{
    assert.equal(occupied(spot.x,spot.y),false,'the tap point holds no board, lid, chip or tool');
    const at={...finger,clientX:spot.x,clientY:spot.y};
    canvas.pointerdown({...at});canvas.pointerup({...at,buttons:0});canvas.click({...at,buttons:0});settle();
   };
   const tapEmpty=label=>{
    const spot=findEmpty();
    assert.ok(spot,width+'x'+height+': '+label+': the view leaves an empty point to tap');
    tap(spot);
   };
   /**
    * Step back to the fitted board from a zoom. At deep zoom the board can fill the
    * whole viewport, so no empty point exists and the user pinches out instead.
    */
   const returnToFitted=label=>{
    const spot=findEmpty();
    if(spot){
     tap(spot);
     exercisedZoomedTaps++;
     assert.equal(state?.level,'board',label+': an empty tap is not read as the tool and stays in the board view');
     assert.equal(state?.selected??null,null,label+': an empty tap does not select a part');
    }else{
     for(let i=0;i<40;i++)canvas.wheel({...finger,clientX:width/2,clientY:height/2,deltaY:400,deltaMode:0});
     settle();
    }
    assert.ok(Math.abs(camera.position.distanceTo(center)-fitted)<fitted*.02,width+'x'+height+' '+label+': '+(spot?'the first empty tap':'zooming out')+' returns to the fitted board view');
    return !!spot;
   };
   // A moderate zoom keeps empty margins on most viewports; the deepest zoom may fill the screen.
   canvas.wheel({...finger,clientX:width/2,clientY:height/2,deltaY:-400,deltaMode:0});settle();
   assert.ok(camera.position.distanceTo(center)<fitted*.85,'one wheel step closes in on the board');
   returnToFitted('moderate zoom');
   for(let i=0;i<40;i++)canvas.wheel({...finger,clientX:width/2,clientY:height/2,deltaY:-400,deltaMode:0});
   settle();
   assert.ok(camera.position.distanceTo(center)<fitted*.5,'the wheel closes in on the board');
   returnToFitted('maximum zoom');
   assert.equal(state?.level,'board','still on the fitted board');
   tapEmpty('fitted board');
   assert.equal(state?.level,'open','a tap on the fitted board steps to the assembly, not the room');
   tapEmpty('assembly');
   assert.equal(state,null,'a tap on the assembly closes the teardown');
  }finally{e.api.dispose();}
 }
 assert.ok(exercisedZoomedTaps>0,'at least one zoomed-in empty tap was exercised on a real empty point');
});

test('the IBM 5150 main board zooms materially closer without changing the fitted view or other boards',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const [width,height,compact] of [[390,844,true],[1440,850,false]]){
  /** @type {{view?:string}|null} */let state=null;
  const e=environment(width,height,{initialMachine:'dos',compact,reducedMotion:true,onTeardown:value=>{state=value;}});
  try{
   let time=1;
   const settle=(frames=6)=>{for(let i=0;i<frames;i++)e.step(time+=16);};
   const camera=e.renderer.camera,canvas=e.renderer.domElement.listeners;
   const finger={clientX:width/2,clientY:height/2,button:0,buttons:0,pointerId:5,pointerType:'mouse',
    isPrimary:true,detail:1,cancelable:true,deltaMode:0,preventDefault(){},stopImmediatePropagation(){}};
   const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
   const shown=object=>{for(let node=object;node;node=node.parent)if(!node.visible)return false;return true;};
   const inLid=(object,lid)=>{for(let node=object;node;node=node.parent)if(node===lid)return true;return false;};
   /** Owning board view key of a mesh, or null. */
   const viewOf=object=>{for(let node=object;node;node=node.parent)if(node.userData.teardownView)return node.userData.teardownView;return null;};
   /**
    * Nearest camera-space depth of the active board's own visible surface, sampled
    * across the viewport. Parked covers and other boards are not witnesses.
    */
   const surfaceDepth=(group,lid,viewKey)=>{
    let nearest=Infinity,samples=0;
    for(let i=0;i<=14;i++)for(let j=0;j<=14;j++){
     ndc.set(-1+2*i/14,-1+2*j/14);raycaster.setFromCamera(ndc,camera);
     for(const hit of raycaster.intersectObject(group,true)){
      if(!shown(hit.object)||(lid&&inLid(hit.object,lid)))continue;
      if(viewOf(hit.object)!==viewKey)break;
      nearest=Math.min(nearest,-hit.point.clone().applyMatrix4(camera.matrixWorldInverse).z);samples++;break;
     }
    }
    return {nearest,samples};
   };
   /** Projected extent (normalised device units) of the board's own visible meshes. */
   const boardExtent=pcb=>{
    let x=0,y=0;
    pcb.updateWorldMatrix(true,true);
    pcb.traverse(o=>{
     if(!o.isMesh||!shown(o))return;
     if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
     const b=o.geometry.boundingBox;
     for(const cx of [b.min.x,b.max.x])for(const cy of [b.min.y,b.max.y])for(const cz of [b.min.z,b.max.z]){
      const p=new THREE.Vector3(cx,cy,cz).applyMatrix4(o.matrixWorld).project(camera);
      x=Math.max(x,Math.abs(p.x));y=Math.max(y,Math.abs(p.y));
     }
    });
    return {x,y};
   };
   /** @param {string} id @returns {number} closest/fitted camera distance to the board */
   const zoomRatio=id=>{
    e.api.setMachine(id);settle();e.api.setTeardown(true);settle();e.api.focusTeardown();settle();
    const group=e.renderer.scene.getObjectByName('teardown-'+id);
    const lid=group.getObjectByName('teardown-lifted-shell');
    const mainView=state?.view;
    const pcb=group.getObjectByName('teardown-pcb')||group;
    const center=new THREE.Box3().setFromObject(pcb).getCenter(new THREE.Vector3());
    const fitted=camera.position.distanceTo(center);
    if(id==='dos'){
     // The fitted IBM planar must sit entirely inside the viewport.
     const extent=boardExtent(pcb);
     assert.ok(extent.x<=1&&extent.y<=1,width+'x'+height+': the fitted IBM board is not clipped ('+extent.x.toFixed(3)+','+extent.y.toFixed(3)+')');
    }
    for(let i=0;i<60;i++)canvas.wheel({...finger,deltaY:-400});
    settle();
    const closest=camera.position.distanceTo(center);
    assert.equal(state?.view,mainView,id+': zooming stays on the same board view');
    // Witness: the nearest point of this machine's own active board surface, not the
    // parked lid, the NES-style console shell or a hidden assembly.
    const {nearest,samples}=surfaceDepth(group,lid,mainView);
    assert.ok(samples>0,id+': the closest view still shows the active board surface');
    assert.ok(nearest>camera.near*2,id+': the board surface at closest zoom stays clear of the near plane ('+nearest.toFixed(3)+' vs near '+camera.near+')');
    for(let i=0;i<60;i++)canvas.wheel({...finger,deltaY:400});
    settle();
    assert.ok(Math.abs(camera.position.distanceTo(center)-fitted)<fitted*.01,id+': zooming back out restores the fitted default');
    e.api.setTeardown(false);settle();
    return closest/fitted;
   };
   const ibm=zoomRatio('dos');
   assert.ok(ibm<.2,width+'x'+height+': IBM main board reaches a materially closer zoom ('+ibm.toFixed(3)+')');
   for(const id of ['nes','gameboy','c64'])assert.ok(zoomRatio(id)>.27,width+'x'+height+': '+id+' keeps its existing zoom limit');
  }finally{e.api.dispose();}
 }
});

const DEG=Math.PI/180;
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const azimuthOf=v=>Math.atan2(v.x,v.z);
/** Elevation in radians above the horizon of a camera looking along v. */
const elevationOf=v=>Math.asin(-v.y/v.length());
/**
 * Turn between two view directions as the distance between their unit vectors. For small
 * turns this equals the angle (2 sin(a/2)), without acos amplifying rounding near zero.
 */
const turn=(a,b)=>a.clone().normalize().distanceTo(b.clone().normalize());

/** Mouse-event doubles and frame stepping for the persistent orbit tests. Not browser QA. */
function orbitRig(THREE,e){
 const camera=e.renderer.camera,canvas=e.renderer.domElement.listeners;
 let time=1;
 const rig={camera,canvas,
  step:()=>e.step(time+=16),
  settle:(frames=70)=>{for(let i=0;i<frames;i++)e.step(time+=16);},
  forward:()=>camera.getWorldDirection(new THREE.Vector3()),
  axis:index=>new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,index),
  pointer:(x,y,extra={})=>({clientX:x,clientY:y,button:0,buttons:1,pointerId:13,pointerType:'mouse',isPrimary:true,detail:1,cancelable:true,
   preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){},...extra}),
 };
 rig.touch=(id,x,y)=>rig.pointer(x,y,{pointerId:id,pointerType:'touch',isPrimary:id%10===1});
 rig.press=(from,to,extra={})=>{canvas.pointerdown(rig.pointer(from.x,from.y,extra));canvas.pointermove(rig.pointer(to.x,to.y,extra));};
 rig.release=(to,extra={})=>{
  canvas.pointerup(rig.pointer(to.x,to.y,{...extra,buttons:0}));canvas.click(rig.pointer(to.x,to.y,{...extra,buttons:0}));
 };
 rig.drag=(from,to,extra={})=>{rig.press(from,to,extra);rig.release(to,extra);};
 return rig;
}

/** Viewport point with a 10px clear halo that holds no assembly mesh or tool. */
function emptyPoint(THREE,e,width,height,machine){
 const {scene,camera}=e.renderer;
 const assembly=scene.getObjectByName('teardown-'+machine),pot=scene.getObjectByName('teardown-tool-pot');
 const raycaster=new THREE.Raycaster(),ndc=new THREE.Vector2();
 const shown=object=>{for(let node=object;node;node=node.parent)if(!node.visible)return false;return true;};
 const occupied=(x,y)=>{
  ndc.set(x/width*2-1,1-y/height*2);raycaster.setFromCamera(ndc,camera);
  return [assembly,pot].some(root=>raycaster.intersectObject(root,true).some(({object})=>shown(object)));
 };
 const grid=[];
 for(let i=0;i<=16;i++)for(let j=0;j<=16;j++)grid.push([width*(.03+.94*i/16),height*(.03+.94*j/16)]);
 grid.sort((a,b)=>Math.hypot(b[0]-width/2,b[1]-height/2)-Math.hypot(a[0]-width/2,a[1]-height/2));
 const halo=[[0,0],[10,0],[-10,0],[0,10],[0,-10],[10,10],[-10,-10],[10,-10],[-10,10]];
 const found=grid.find(([x,y])=>halo.every(([dx,dy])=>!occupied(x+dx,y+dy)));
 return found?{x:found[0],y:found[1]}:null;
}

test('a drag on the focused PCB orbits up to 55 degrees yaw and the pose persists after release',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const reducedMotion of [true,false]){
  /** @type {{level?:string}|null} */let state=null;
  const e=environment(390,844,{initialMachine:'gameboy',compact:true,reducedMotion,onTeardown:value=>{state=value;}});
  try{
   const rig=orbitRig(THREE,e);
   e.api.setTeardown(true);rig.settle();e.api.focusTeardown();rig.settle();
   assert.equal(state?.level,'board');
   const restPosition=rig.camera.position.clone(),rest=rig.forward();
   const restAzimuth=azimuthOf(rest),restElevation=elevationOf(rest);
   const yawNow=()=>wrap(azimuthOf(rig.forward())-restAzimuth);
   // 79px of a 156px gesture scale turns the camera 79/156*0.9 radians (26 degrees).
   rig.drag({x:10,y:15},{x:89,y:15});
   rig.step();
   const firstFrame=Math.abs(yawNow());
   if(reducedMotion)assert.ok(firstFrame>.40&&firstFrame<.52,'reduced motion turns the camera directly ('+firstFrame+')');
   else assert.ok(firstFrame<.25,'otherwise the orbit eases in ('+firstFrame+')');
   rig.settle();
   const turned=yawNow();
   assert.ok(Math.abs(turned)>.40&&Math.abs(turned)<.52,'the drag orbits by its length ('+turned+')');
   assert.ok(rig.camera.position.distanceTo(restPosition)>.05,'the camera really moved');
   rig.settle();
   assert.ok(Math.abs(yawNow()-turned)<1e-6,'releasing the drag keeps the orbit');
   assert.equal(state?.level,'board','a drag is not a background click');
   // Huge drags stop at 55 degrees on both sides.
   rig.drag({x:10,y:15},{x:5000,y:15});rig.settle();
   const one=yawNow();
   rig.drag({x:10,y:15},{x:-5000,y:15});rig.settle();
   const other=yawNow();
   assert.ok(Math.abs(Math.abs(one)/DEG-55)<.1&&Math.abs(Math.abs(other)/DEG-55)<.1,'yaw is limited to 55 degrees ('+one/DEG+', '+other/DEG+')');
   assert.ok(one*other<0,'opposite drags orbit opposite ways');
   // Pitch keeps the camera 30 to 84 degrees above the board plane, never past the fitted pose's own side.
   const low=Math.min(restElevation,Math.max(restElevation-35*DEG,30*DEG)),high=Math.max(restElevation,Math.min(restElevation+35*DEG,84*DEG));
   rig.drag({x:10,y:15},{x:10,y:5000});rig.settle();
   const first=elevationOf(rig.forward());
   rig.drag({x:10,y:15},{x:10,y:-5000});rig.settle();
   const second=elevationOf(rig.forward());
   assert.ok(Math.abs(Math.max(first,second)-high)<.01&&Math.abs(Math.min(first,second)-low)<.01,
    'pitch reaches but never passes its bounds ('+first/DEG+', '+second/DEG+' vs '+low/DEG+'..'+high/DEG+')');
   assert.ok(Math.min(first,second)>=Math.min(restElevation,30*DEG)-.01&&Math.max(first,second)<=Math.max(restElevation,84*DEG)+.01,'the camera stays above the board and short of the pole');
  }finally{e.api.dispose();}
 }
});

test('the open assembly keeps its small springing look and keeps no orbit',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 let state=null;
 const e=environment(390,844,{initialMachine:'gameboy',compact:true,reducedMotion:true,onTeardown:value=>{state=value;}});
 try{
  const rig=orbitRig(THREE,e);
  e.api.setTeardown(true);rig.settle();
  assert.equal(state?.level,'open');
  const restPosition=rig.camera.position.clone(),rest=rig.forward();
  rig.press({x:10,y:15},{x:5000,y:15});rig.step();
  const held=Math.abs(wrap(azimuthOf(rig.forward())-azimuthOf(rest)));
  assert.ok(held>10*DEG&&held<17.5*DEG,'the assembly look stays within its own small range ('+held/DEG+' degrees)');
  rig.release({x:5000,y:15});rig.step();
  assert.ok(rig.camera.position.distanceTo(restPosition)<1e-6,'releasing returns the assembly view to its fitted pose');
  // Shift never pans the assembly either.
  rig.press({x:10,y:15},{x:80,y:15},{shiftKey:true});rig.release({x:80,y:15},{shiftKey:true});rig.step();
  assert.ok(rig.camera.position.distanceTo(restPosition)<1e-6,'Shift+drag on the assembly leaves nothing behind');
 }finally{e.api.dispose();}
});

test('Shift+drag pans the focused PCB in screen space and stays bounded',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const reducedMotion of [true,false]){
  const e=environment(390,844,{initialMachine:'gameboy',compact:true,reducedMotion});
  try{
   const rig=orbitRig(THREE,e);
   e.api.setTeardown(true);rig.settle();e.api.focusTeardown();
   // Normal motion leaves ~0.4% of the fitted-pose ease after 70 frames, which would read as turning. Settle fully first.
   rig.settle(240);
   const center=e.renderer.scene.getObjectByName('teardown-gameboy').getObjectByName('teardown-pcb').getWorldPosition(new THREE.Vector3());
   const rest=rig.camera.position.clone(),restForward=rig.forward(),right=rig.axis(0),up=rig.axis(1);
   rig.drag({x:200,y:400},{x:230,y:390},{shiftKey:true});rig.settle();
   const moved=rig.camera.position.clone().sub(rest);
   assert.ok(moved.length()>.01,'Shift+drag moves the view');
   assert.ok(rig.forward().angleTo(restForward)<1e-6,'panning never turns the camera');
   assert.ok(Math.abs(moved.dot(restForward))<1e-3,'the pan stays in the screen plane');
   assert.ok(moved.dot(right)<0&&moved.dot(up)<0,'the board follows the pointer: right and up');
   assert.ok(Math.abs(moved.dot(right)/moved.dot(up)-3)<.05,'a 30 by 10 pixel drag pans 3 to 1');
   const still=rig.camera.position.clone();
   rig.settle();
   assert.ok(rig.camera.position.distanceTo(still)<1e-6,'the pan persists after release');
   // Far past the bound, further input changes nothing. The limit is radial: it caps the
   // pan's length, so a drag in another direction would legitimately land elsewhere on the
   // limit circle. Repeat the same drag vector, scaled, so only the magnitude can differ.
   rig.drag({x:200,y:400},{x:1e5,y:-1e5},{shiftKey:true});rig.settle();
   const far=rig.camera.position.clone();
   rig.drag({x:200,y:400},{x:199800,y:-200400},{shiftKey:true});rig.settle();
   const farther=rig.camera.position.clone();
   assert.ok(Math.abs(farther.distanceTo(rest)-far.distanceTo(rest))<1e-6,'the pan has a hard limit');
   assert.ok(farther.distanceTo(far)<1e-4,'a drag in the same direction stays at the same limit point');
   assert.ok(far.distanceTo(rest)>moved.length()&&far.distanceTo(rest)<rest.distanceTo(center),'the limit stays inside the board footprint');
   assert.ok(turn(rig.forward(),restForward)<1e-6,'a clamped pan still never turns the camera');
  }finally{e.api.dispose();}
 }
});

test('two fingers pan by their midpoint while pinch still zooms',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const reducedMotion of [true,false]){
  const e=environment(390,844,{initialMachine:'gameboy',compact:true,reducedMotion});
  try{
   const rig=orbitRig(THREE,e);
   e.api.setTeardown(true);rig.settle();e.api.focusTeardown();
   // Normal motion leaves ~0.4% of the fitted-pose ease after 70 frames, which would read as turning. Settle fully first.
   rig.settle(240);
   const center=e.renderer.scene.getObjectByName('teardown-gameboy').getObjectByName('teardown-pcb').getWorldPosition(new THREE.Vector3());
   const rest=rig.camera.position.clone(),restForward=rig.forward(),up=rig.axis(1);
   const {canvas,touch}=rig;
   canvas.pointerdown(touch(41,150,420));canvas.pointerdown(touch(42,250,420));
   canvas.pointermove(touch(41,150,360));canvas.pointermove(touch(42,250,360));
   rig.settle();
   const moved=rig.camera.position.clone().sub(rest);
   assert.ok(moved.length()>.01,'moving both fingers together pans');
   assert.ok(moved.dot(up)<0,'the board follows the fingers upward');
   assert.ok(turn(rig.forward(),restForward)<1e-6,'a two-finger pan never turns the camera');
   assert.ok(Math.abs(moved.dot(restForward))<1e-3,'fingers moving together do not zoom');
   canvas.pointerup(touch(41,150,360));canvas.pointerup(touch(42,250,360));
   rig.settle();
   assert.ok(rig.camera.position.distanceTo(rest.clone().add(moved))<1e-6,'the pan persists after the fingers lift');
   // Spreading still zooms toward the board.
   const before=rig.camera.position.distanceTo(center);
   canvas.pointerdown(touch(51,150,420));canvas.pointerdown(touch(52,250,420));
   canvas.pointermove(touch(51,50,420));canvas.pointermove(touch(52,350,420));
   rig.settle();
   assert.ok(rig.camera.position.distanceTo(center)<before*.8,'spreading fingers zooms closer');
   canvas.pointerup(touch(51,50,420));canvas.pointerup(touch(52,350,420));
  }finally{e.api.dispose();}
 }
});

test('two fingers translating together do not zoom even when the first finger moves toward the other',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const reducedMotion of [true,false]){
  const e=environment(390,844,{initialMachine:'gameboy',compact:true,reducedMotion});
  try{
   const rig=orbitRig(THREE,e);
   e.api.setTeardown(true);rig.settle();e.api.focusTeardown();
   // Normal motion leaves ~0.4% of the fitted-pose ease after 70 frames, which would read as turning. Settle fully first.
   rig.settle(240);
   const rest=rig.camera.position.clone(),restForward=rig.forward();
   const {canvas,touch}=rig;
   // The board starts at its fitted zoom, the upper clamp. Moving the first finger toward
   // the second shrinks the span (a zoom out that cannot go further), then the second finger
   // follows. An event-by-event pinch would keep only the zoom-in half and end up closer.
   canvas.pointerdown(touch(41,150,420));canvas.pointerdown(touch(42,250,420));
   canvas.pointermove(touch(41,200,420));canvas.pointermove(touch(42,300,420));
   rig.settle();
   const moved=rig.camera.position.clone().sub(rest);
   assert.ok(moved.length()>.01,'moving both fingers together pans');
   assert.ok(turn(rig.forward(),restForward)<1e-6,'an equal two-finger translation never turns the camera');
   assert.ok(Math.abs(moved.dot(restForward))<1e-3,'an equal two-finger translation does not zoom ('+moved.dot(restForward)+')');
   canvas.pointerup(touch(41,200,420));canvas.pointerup(touch(42,300,420));
  }finally{e.api.dispose();}
 }
});

test('an empty-background tap first recentres an orbited board, then steps out',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 /** @type {{level?:string}|null} */let state=null;
 const width=1440,height=850;
 const e=environment(width,height,{initialMachine:'dos',compact:false,reducedMotion:true,onTeardown:value=>{state=value;}});
 try{
  const rig=orbitRig(THREE,e);
  e.api.setTeardown(true);rig.settle();e.api.focusTeardown();rig.settle();
  assert.equal(state?.level,'board');
  const rest=rig.forward();
  const tap=spot=>{
   rig.canvas.pointerdown(rig.pointer(spot.x,spot.y));
   rig.canvas.pointerup(rig.pointer(spot.x,spot.y,{buttons:0}));
   rig.canvas.click(rig.pointer(spot.x,spot.y,{buttons:0}));
   rig.settle(4);
  };
  rig.drag({x:6,y:8},{x:46,y:8});rig.settle(4);
  assert.ok(rig.forward().angleTo(rest)>.01,'the board is orbited');
  assert.equal(state?.level,'board','the drag did not leave the board');
  const spot=emptyPoint(THREE,e,width,height,'dos');
  assert.ok(spot,'an orbited board still leaves an empty point to tap');
  tap(spot);
  assert.equal(state?.level,'board','the first tap recentres without leaving the board');
  assert.ok(rig.forward().angleTo(rest)<1e-6,'the tap returned to the fitted shot');
  const next=emptyPoint(THREE,e,width,height,'dos');
  assert.ok(next,'the fitted board leaves an empty point to tap');
  tap(next);
  assert.equal(state?.level,'open','the next tap steps out to the assembly');
 }finally{e.api.dispose();}
});

test('whole installed hardware stays in the viewport on all seven machines',async()=>{
 const {THREE,environment}=await require('./fixtures/room-scene-harness.cjs')();
 for(const [width,height] of [[390,738],[844,390],[1440,850]]){
  const e=environment(width,height,{initialMachine:'gameboy',compact:width/height<.90});
  try{
   const {scene,camera}=e.renderer;
   for(const id of ['nes','dos','atari2600','spectrum','c64','atari','gameboy']){
    e.api.setMachine(id);e.step();e.api.setTeardown(true);e.step();
    const assembly=scene.getObjectByName('teardown-'+id);
    const lid=assembly.getObjectByName('teardown-lifted-shell');
    let seen=0,minX=1,maxX=-1;
    const inspect=o=>{
     if(!o.visible)return;
     if(o===lid){
      // A parked empty cover is not required, but its mounted PCBs are.
      for(const n of lid.children)if(n.userData.teardownView)inspect(n);
      if(id==='spectrum')inspect(lid.getObjectByName('spectrum-keyboard-membrane'));
      return;
     }
     const materials=Array.isArray(o.material)?o.material:[o.material];
     if(o.isMesh&&materials.some(m=>m?.visible!==false&&(!m?.transparent||m.opacity>.01))){
      if(o.isInstancedMesh)o.computeBoundingBox();else if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
      const b=o.isInstancedMesh?o.boundingBox:o.geometry.boundingBox;
      for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
       const p=new THREE.Vector3(x,y,z).applyMatrix4(o.matrixWorld).project(camera);
       assert.ok(Math.abs(p.x)<=1.001&&Math.abs(p.y)<=1.001,width+'x'+height+' '+id+': '+o.name+' '+p.x+','+p.y);
       seen++;minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
      }
     }
     for(const child of o.children)inspect(child);
    };
    inspect(assembly);
    if(id==='dos'){assert.equal(lid.visible,false,'the parked empty cover cannot occlude the fitted hardware');inspect(scene.getObjectByName('dos-keyboard'));}
    assert.ok(seen>30&&maxX-minX>.55,'assembly occupies useful screen width: '+id);
    e.api.setTeardown(false);e.step();
   }
  }finally{e.api.dispose();}
 }
});
