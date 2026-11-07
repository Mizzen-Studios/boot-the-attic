'use strict';
// Actual scene geometry/raycast -> production pointer controller -> actual emulator
// cores. Renderer, DOM and events are doubles. This is not browser/device evidence.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const load=require('./fixtures/room-scene-harness.cjs');
const visible=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};
const root=path.resolve(__dirname,'..');
function controls(e,THREE){
 let handle,fire;
 e.renderer.scene.traverse(o=>{if(o.name==='joystick-handle'&&visible(o))handle=o;});
 handle.parent.parent.traverse(o=>{if(o.userData.keyCodes?.includes('Space'))fire=o;});
 const point=o=>{const p=o.getWorldPosition(new THREE.Vector3()).project(e.renderer.camera);return {clientX:(p.x+1)*e.container.clientWidth/2,clientY:(1-p.y)*e.container.clientHeight/2};};
 const event=(o,extra={})=>({pointerId:11,pointerType:'touch',button:0,buttons:1,isPrimary:true,cancelable:true,preventDefault(){this.defaultPrevented=true;},stopPropagation(){},stopImmediatePropagation(){},...point(o),...extra});
 return {handle,fire,point,event,send:(type,event)=>e.renderer.domElement.listeners[type](event)};
}
function assertScreen(e,THREE,id,focus){
 const {clientWidth:w,clientHeight:h}=e.container,quad=e.layouts.at(-1).machine;
 assert.ok(quad.every(p=>p.x>0&&p.x<w&&p.y>0&&p.y<h&&p.z>-1&&p.z<1),`${w}x${h} ${id} ${focus} whole glass remains in view`);
 const screen=e.renderer.scene.getObjectByName({c64:'c64-native-display',atari:'atari800-native-display',atari2600:'atari2600-native-display'}[id]);
 assert.ok(screen,`${id} named real screen`);
 const ray=new THREE.Raycaster();
 for(const [u,v] of [[.1,.1],[.9,.1],[.5,.5],[.1,.9],[.9,.9]]){
  const p=new THREE.Vector3((u-.5)*screen.geometry.parameters.width,(.5-v)*screen.geometry.parameters.height,0).applyMatrix4(screen.matrixWorld).project(e.renderer.camera);
  ray.setFromCamera(new THREE.Vector2(p.x,p.y),e.renderer.camera);
  const front=ray.intersectObjects(e.renderer.scene.children,true).find(h=>visible(h.object)&&(!h.object.material.transparent||h.object.material.opacity>.5));
  assert.ok(front?.object===screen,`${w}x${h} ${id} glass unobstructed at ${u},${v}`);
 }
}
test('direct room and shared-screen joystick input preserves glass, camera, independent fire and accessibility',async()=>{
 const {THREE,environment}=await load(),projectedSizes=[];
 for(const [w,h] of [[320,565],[390,844],[844,390],[900,500],[1440,900],[1920,1080]]){
  const e=environment(w,h);
  try {for(const id of ['c64','atari','atari2600'])for(const focus of [null,'machine','controls']){
   e.api.setMachine(id);e.api.focusScreen(focus);e.step(160);
   const c=controls(e,THREE),camera=e.renderer.camera.position.clone(),quad=e.layouts.at(-1).machine,pressed=new Set();
   let consumed=e.physicalKeys.length;const held=()=>{for(const [code,down] of e.physicalKeys.slice(consumed)){if(down)pressed.add(code);else pressed.delete(code);}consumed=e.physicalKeys.length;return [...pressed].sort();};
   assertScreen(e,THREE,id,focus);
   const width=Math.max(...quad.map(p=>p.x))-Math.min(...quad.map(p=>p.x)),height=Math.max(...quad.map(p=>p.y))-Math.min(...quad.map(p=>p.y));
   const bounds=new THREE.Box3().setFromObject(c.handle),cap=[];
   for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){const p=new THREE.Vector3(x,y,z).project(e.renderer.camera);cap.push({x:(p.x+1)*w/2,y:(1-p.y)*h/2});}
   assert.ok(cap.every(p=>p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h),`${w}x${h} ${id} ${focus} entire handle is physically on canvas`);
   const baseBounds=new THREE.Box3().setFromObject(c.handle.parent.parent);
   for(const x of [baseBounds.min.x,baseBounds.max.x])for(const y of [baseBounds.min.y,baseBounds.max.y])for(const z of [baseBounds.min.z,baseBounds.max.z]){
    const p=new THREE.Vector3(x,y,z).project(e.renderer.camera);assert.ok(Math.abs(p.x)<=1&&Math.abs(p.y)<=1,`${w}x${h} ${id} ${focus} whole joystick/base fits viewport`);
   }
   projectedSizes.push({viewport:[w,h],machine:id,focus,screen:[width,height],handle:[Math.max(...cap.map(p=>p.x))-Math.min(...cap.map(p=>p.x)),Math.max(...cap.map(p=>p.y))-Math.min(...cap.map(p=>p.y))],handlePaddingDiameter:44,limits:'Padding excludes other geometry and fire; it is not a guaranteed full 44px circle. Native accessible alternatives remain 44px.'});
   if(focus)assert.ok(width>=Math.min(w*.25,h*.4),'shared view keeps a useful screen alongside hardware');
   const frontAt=o=>{const p=c.point(o),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(p.clientX/w*2-1,1-p.clientY/h*2),e.renderer.camera);return ray.intersectObjects(e.renderer.scene.children,true).find(hit=>visible(hit.object)&&(!hit.object.material.transparent||hit.object.material.opacity>.5))?.object;};
   assert.ok(frontAt(c.handle)===c.handle,`${w}x${h} ${id} ${focus}: handle is not hidden behind ${frontAt(c.handle)?.name}`);
   assert.ok(frontAt(c.fire)===c.fire,`${w}x${h} ${id} ${focus}: fire has distinct geometry, hit ${frontAt(c.fire)?.name}`);
   assert.ok(e.layouts.at(-1).nativeControls.some(k=>k.code==='Space'));
   for(const code of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])assert.ok(e.layouts.at(-1).nativeControls.some(k=>k.code===code));
   const grab=c.event(c.handle);assert.ok(grab.clientX>=0&&grab.clientX<=w&&grab.clientY>=0&&grab.clientY<=h,'test sends a reachable real pointer');c.send('pointerdown',grab);
   assert.ok(grab.defaultPrevented&&e.renderer.domElement.captured.has(11),'handle captures immediately, without a preliminary focus click');
   assert.deepEqual(held(),[],'initial handle grab is neutral');
   for(const [x,y,codes] of [[0,-24,['ArrowUp']],[0,24,['ArrowDown']],[-24,0,['ArrowLeft']],[24,0,['ArrowRight']],[24,-24,['ArrowRight','ArrowUp']],[-24,24,['ArrowDown','ArrowLeft']],[2,2,[]]]){
    c.send('pointermove',{...grab,clientX:grab.clientX+x,clientY:grab.clientY+y});e.step(176);
    assert.deepEqual(held(),codes.sort(),`screen-space ${x},${y} yields the actual requested directions`);
    assert.ok(e.renderer.camera.position.distanceTo(camera)<1e-10,'drag never moves camera');
    assert.ok(e.layouts.at(-1).machine.every((p,i)=>Math.hypot(p.x-quad[i].x,p.y-quad[i].y)<1e-8),'drag never replaces or moves vintage glass');
    assert.equal(e.api.stats.focusedScreen,focus,'direct input never enters a controls close-up');
   }
   c.send('pointermove',{...grab,clientX:grab.clientX+24,clientY:grab.clientY-24});
   e.step(184); // Update tilted cap matrices before the second finger arrives.
   const fire=c.event(c.fire,{pointerId:12,isPrimary:false});c.send('pointerdown',fire);
   assert.deepEqual(held(),['ArrowRight','ArrowUp','Space'],'fire wins its own real target and coexists with joystick');
   c.send('pointerup',grab);assert.deepEqual(held(),['Space'],'stick release leaves second-finger fire held');
   c.send('pointercancel',fire);assert.deepEqual(held(),[]);
   c.send('click',{...grab,defaultPrevented:false,detail:1});assert.equal(e.controls.length,0,'post-drag click does not open controls');
   e.step(192);assert.equal(c.handle.parent.rotation.x,0);assert.equal(c.handle.parent.rotation.z,0);
   // Readable and editor/full-window state never leaves invisible play targets.
   e.api.setPhysicalControlsEnabled(false);c.send('pointerdown',{...grab,defaultPrevented:false});assert.equal(e.renderer.domElement.captured.size,0);e.api.setPhysicalControlsEnabled(true);
   e.api.focusScreen('laptop');e.step(208);const editorGrab=c.event(c.handle);c.send('pointerdown',editorGrab);assert.deepEqual(held(),[]);assert.equal(e.renderer.domElement.captured.size,0);
  }}finally{e.api.dispose();}
 }
 if(process.env.JOYSTICK_WRITE_EVIDENCE==='1'){const directory=path.join(root,'artifacts/joystick-screen');await fs.mkdir(directory,{recursive:true});await fs.writeFile(path.join(directory,'projected-sizes.json'),JSON.stringify({scope:'Real Three geometry with renderer/event doubles; not browser or device evidence',projectedSizes},null,2)+'\n');}
});
test('rendered handle tilt never steals second-finger fire, including Atari2600 down-left overlap',async()=>{
 const {THREE,environment}=await load(),e=environment(1440,900);
 try{for(const [w,h] of [[320,565],[390,844],[844,390],[900,500],[1440,900],[1920,1080]])for(const id of ['c64','atari','atari2600'])for(const [x,y] of [[0,-24],[0,24],[-24,0],[24,0],[-24,-24],[-24,24],[24,-24],[24,24]]){
  e.container.clientWidth=w;e.container.clientHeight=h;e.observer.callback();e.api.setMachine(id);e.api.focusScreen('machine');e.step(160);const c=controls(e,THREE),grab=c.event(c.handle);
  c.send('pointerdown',grab);c.send('pointermove',{...grab,clientX:grab.clientX+x,clientY:grab.clientY+y});e.step(176);
  const fire=c.event(c.fire,{pointerId:12,isPrimary:false}),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(fire.clientX/w*2-1,1-fire.clientY/h*2),e.renderer.camera);
  const front=ray.intersectObjects(e.renderer.scene.children,true).find(hit=>visible(hit.object)&&(!hit.object.material.transparent||hit.object.material.opacity>.5));
  assert.ok(front?.object===c.fire,`${w}x${h} ${id} tilted ${x},${y} fire remains genuinely visible`);c.send('pointerdown',fire);
  assert.deepEqual(e.physicalKeys.at(-1),['Space',true],`${id} rendered ${x},${y} keeps independent fire`);
  c.send('pointerup',grab);assert.ok(e.renderer.domElement.captured.has(12),'joystick release retains fire');
  c.send('pointerup',fire);assert.deepEqual(e.physicalKeys.at(-1),['Space',false]);
 }}finally{e.api.dispose();}
});
test('small-screen handle padding accepts inert background, preserves fire and never steals the glass',async()=>{
 const {THREE,environment}=await load();
 for(const id of ['c64','atari'])for(const focus of [null,'machine']){
  const e=environment(320,565,{initialMachine:id});
  try{
   e.api.focusScreen(focus);e.step(160);const c=controls(e,THREE),origin=c.point(c.handle),firePoint=c.point(c.fire);
   for(const [x,y] of [[21,0],[-21,0],[0,-21],[0,21],[15,15],[-15,-15]]){
    if(Math.abs(origin.clientX+x-firePoint.clientX)<=5&&Math.abs(origin.clientY+y-firePoint.clientY)<=5)continue;
    const grab=c.event(c.handle,{clientX:origin.clientX+x,clientY:origin.clientY+y,pointerType:'mouse'}),before=e.physicalKeys.length;
    c.send('pointerdown',grab);assert.ok(e.renderer.domElement.captured.has(11),`${id} ${focus} accepts padded handle at ${x},${y}`);assert.equal(e.physicalKeys.length,before,'edge grab starts neutral');
    c.send('pointermove',{...grab,clientX:grab.clientX+24});assert.deepEqual(e.physicalKeys.at(-1),['ArrowRight',true]);c.send('pointerup',grab);
   }
   const fire=c.event(c.fire);c.send('pointerdown',fire);assert.deepEqual(e.physicalKeys.at(-1),['Space',true]);c.send('pointerup',fire);
   const screen=e.renderer.scene.getObjectByName(id==='c64'?'c64-native-display':'atari800-native-display'),glass=c.event(screen),before=e.physicalKeys.length;
   c.send('pointerdown',glass);assert.equal(e.renderer.domElement.captured.size,0,'glass never becomes joystick capture');assert.equal(e.physicalKeys.length,before);
  }finally{e.api.dispose();}
 }
});
test('joystick spring releases immediately at input boundary and settles visually; cancel and focus changes cannot stick',async()=>{
 const {THREE,environment}=await load(),e=environment(390,844,{initialMachine:'atari',reducedMotion:false});
 try{
  const c=controls(e,THREE);let time=32;
  for(const cancel of ['pointerup','pointercancel','lostpointercapture','blur','pagehide','release','switch','resize','readable']){
   e.container.clientWidth=390;e.container.clientHeight=844;e.observer.callback();e.api.setMachine('atari');e.step(time+=100);const grab=c.event(c.handle);c.send('pointerdown',grab);c.send('pointermove',{...grab,clientX:grab.clientX+30});e.step(time+=100);
   assert.ok(c.handle.parent.rotation.z<-.15,'accepted right movement tilts actual handle');
   if(cancel==='blur'||cancel==='pagehide')e.windowListeners.get(cancel)();
   else if(cancel==='release')e.api.releasePointerKeys();
   else if(cancel==='switch')e.api.setMachine('c64');
   else if(cancel==='resize'){e.container.clientWidth=844;e.container.clientHeight=390;e.observer.callback();}
   else if(cancel==='readable')e.api.setPhysicalControlsEnabled(false);
   else c.send(cancel,grab);
   assert.deepEqual(e.physicalKeys.at(-1),['ArrowRight',false],`${cancel} releases runtime before animation`);
   for(let n=0;n<10;n++)e.step(time+=100);
   assert.equal(c.handle.parent.rotation.z,0,`${cancel} springs back to rest`);
   assert.equal(e.renderer.domElement.captured.size,0);
   c.send('pointerup',grab);e.api.setPhysicalControlsEnabled(true);
  }
 }finally{e.api.dispose();}
});
test('actual dragged scene inputs reach mature Atari800 PIA/GTIA, C64 CIA and Atari2600 RIOT/TIA and release',async()=>{
 const {THREE,environment}=await load();
 const readAsset=async url=>new Uint8Array(await fs.readFile(url));
 const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async n=>[n,await fs.readFile(path.join(root,`src/vendor/cc65/${n}.wasm`))])));
 const {compileC64InWorker}=await import('../src/compilers/c64-compiler-core.mjs');
 const {createC64Core}=await import('../src/emulators/c64-core.mjs');
 const {compileAtari2600InWorker}=await import('../src/compilers/atari2600-compiler-core.mjs');
 const {createAtari2600Core}=await import('../src/emulators/atari2600-core.mjs');
 const {createAtari800Machine}=await import('../src/emulators/atari800-machine.mjs');
 const c64=await compileC64InWorker('.segment "CODE"\nsei\nlda #$35\nsta $01\nlda #0\nsta $dc02\nloop: lda $dc00\nsta $c000\njmp loop\n',{wasmBinary});
 const a26=await compileAtari2600InWorker(await fs.readFile(path.join(root,'src/examples/signal-garden.asm'),'utf8'),{wasmBinary});
 const code=[0x78,0xd8,0xa9,0,0x8d,0x0e,0xd4,0xa9,0x38,0x8d,2,0xd3,0xa9,0,0x8d,0,0xd3,0xa9,0x3c,0x8d,2,0xd3];
 const loop=0x2000+code.length;for(const [i,address] of [0xd300,0xd010].entries())code.push(0xad,address&255,address>>8,0x8d,i,0x31);code.push(0x4c,loop&255,loop>>8);
 const end=0x2000+code.length-1,xex=Uint8Array.from([255,255,0,32,end&255,end>>8,...code,0xe0,2,0xe1,2,0,32]);
 for(const id of ['c64','atari','atari2600']){
  const core=id==='c64'?await createC64Core(c64.program,{readAsset}):id==='atari'?await createAtari800Machine(xex,{wasmBinary:await fs.readFile(path.join(root,'src/vendor/atari800/atari800.wasm'))}):createAtari2600Core(a26.program);
  const e=environment(390,844,{initialMachine:id,onPhysicalKey:(code,down)=>core.key(code,down)});
  const bits=()=>{core.frame(2);return id==='c64'?[core.inspect(0xc000).ram[0]&31]:id==='atari'?Array.from(core.inspect().memory.subarray(0x3100,0x3102)):[core.read(0x280),core.read(0x0c)&128];};
  try{
   const c=controls(e,THREE),grab=c.event(c.handle),neutral=bits();
   c.send('pointerdown',grab);assert.deepEqual(bits(),neutral);
   c.send('pointermove',{...grab,clientX:grab.clientX+24,clientY:grab.clientY-24});
   const fire=c.event(c.fire,{pointerId:12,isPrimary:false});c.send('pointerdown',fire);
   assert.deepEqual(bits(),id==='c64'?[6]:id==='atari'?[246,0]:[0x6f,0],`${id} genuine hardware sees up/right/fire`);
   c.send('pointerup',grab);assert.deepEqual(bits(),id==='c64'?[15]:id==='atari'?[255,0]:[255,0]);
   c.send('lostpointercapture',fire);assert.deepEqual(bits(),neutral,`${id} actual hardware returns to neutral`);
   if(id==='atari'){
    core.setInputMode('keyboard');c.send('pointerdown',{...grab,defaultPrevented:false});assert.ok(e.renderer.domElement.captured.has(11),'Keyboard-mode test actually captures the stick');c.send('pointermove',{...grab,clientX:grab.clientX-24});assert.equal(bits()[0],255,'drag respects Keyboard mode, never forces Joystick mode');e.api.releasePointerKeys();core.setInputMode('joystick');assert.deepEqual(bits(),neutral);
   }
  }finally{e.api.dispose();core.dispose();}
 }
});
