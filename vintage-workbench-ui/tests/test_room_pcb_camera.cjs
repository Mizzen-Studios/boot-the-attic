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
   const wheel={...finger,clientX:195,clientY:422,deltaY:-160,deltaMode:0};
   canvas.wheel(wheel);settle();
   assert.ok(camera.position.distanceTo(center)<distance*.96,'wheel input can move even closer');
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
