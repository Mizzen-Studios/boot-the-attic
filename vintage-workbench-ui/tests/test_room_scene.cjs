'use strict';
// Real bundled Three.js geometry, matrices, materials, textures and raycasting.
// WebGLRenderer and browser primitives are doubles: NOT GPU/browser rendering QA.
const assert = require('node:assert/strict');
let assertions = 0;
function check(condition, message) { assertions++; assert.ok(condition, message); }
(async () => {
  const {THREE,surfaceModule,environment}=await require('./fixtures/room-scene-harness.cjs')(check);
  const startup=environment(390,844,{initialMachine:'gameboy'});
  check(startup.api.stats.machine==='gameboy','Scene first frame uses the selected machine, never a transient DOS PC');
  check(startup.layoutCount===1&&startup.layouts.length===1&&startup.layouts[0].machine.every(p=>Number.isFinite(p.x+p.y+p.z)),'First frame publishes a valid final-machine projection');
  const firstLayout=startup.layouts[0];
  startup.step(32);
  check(startup.layoutCount===2&&startup.layouts.length===1&&startup.layouts[0]!==firstLayout,'Harness counts each publication but replaces the previous frame projection');
  startup.api.dispose();check(startup.mediaListeners.size===0,'Disposal removes reduced-motion preference listener');
  const legacyMotion=environment(390,844,{legacyMedia:true,reducedMotion:false});
  check(legacyMotion.mediaListeners.size===1,'Legacy media query addListener registers reduced-motion updates');
  legacyMotion.media.matches=true;for(const fn of legacyMotion.mediaListeners)fn();legacyMotion.step(32);
  legacyMotion.api.dispose();check(legacyMotion.mediaListeners.size===0,'Legacy media query removeListener cleans up');
  environment(900, 675, {canvasFailure:true});
  environment(900, 675, {resizeFailure:true});
  const legacyResize = environment(390, 844, {compact:true,noResizeObserver:true});
  check(!legacyResize.observer && legacyResize.windowListeners.has('resize'), 'Missing ResizeObserver uses the normal window resize event');
  legacyResize.container.clientWidth=844;legacyResize.container.clientHeight=390;legacyResize.windowListeners.get('resize')();legacyResize.step();
  check(legacyResize.renderer.size[0]===844&&legacyResize.renderer.size[1]===390, 'Resize-event fallback updates renderer and projection after orientation changes');
  legacyResize.api.dispose();check(!legacyResize.windowListeners.has('resize'), 'Disposal removes fallback resize listener');
  const phone = environment(390, 844, {compact:true});
  check(phone.renderer.options.antialias === false && phone.renderer.options.powerPreference === 'default', 'Small/touch viewport does not require MSAA or high-performance GPU');
  check(phone.renderer.ratio === 1 && !phone.renderer.shadowMap.enabled, 'Phone rendering caps DPR at one and omits shadow maps');
  check(phone.api.stats.reducedRendering, 'Reduced rendering profile is inspectable');
  const lost = phone.renderer.domElement.listeners.webglcontextlost;
  let prevented = false;
  lost({preventDefault(){prevented=true;}});
  check(prevented && phone.errors.length === 1 && phone.renderer.disposed && phone.callbacks.size === 0, 'Context loss reports once and disposes the scene and animation');
  lost({preventDefault(){}});
  check(phone.errors.length === 1, 'Repeated lost-context notification is harmless');
  const broken = environment(900, 675, {renderFailure:true});
  check(broken.errors[0]?.message === 'GPU render failed' && broken.renderer.disposed && broken.callbacks.size === 0, 'First-frame exception reports exact cause and stops rendering');
  const e = environment();
  check(e.renderer.scene instanceof THREE.Scene, 'Constructs a genuine Three scene');
  check(e.renderer.camera instanceof THREE.PerspectiveCamera, 'Uses genuine perspective camera');
  check(e.renderer.ratio === 1.7, 'DPR cap limits high-density rendering');
  check(e.renderer.size[0] === 900 && e.renderer.size[1] === 675, 'Renderer receives container dimensions');
  check(e.renderer.shadowMap.enabled, 'Shadows enabled');
  check(e.api.stats.theme==='restoration-loft','Restoration Loft is the implemented scene theme');
  check(Math.abs(e.layouts.at(-1).laptopAspect-2.50/1.52)<1e-12,'Editor DOM receives exact physical plane aspect');
  check(e.api.stats.staticBatch.sourceMeshes>400&&e.api.stats.staticBatch.drawCalls<60,'Inert room dressing is batched by material');
  check(e.api.stats.hardwareBatch.sourceMeshes>300&&e.api.stats.hardwareBatch.drawCalls<120,'Inert hardware is batched without moving keys');
  check(e.container.children.length === 1 && e.renderer.domElement.attributes['aria-hidden'] === 'true', 'Owned canvas is attached and redundant visual content hidden from assistive technology');
  const meshes = [], geometry = new Set(), materials = new Set(), textures = new Set(), interactive = [];
  e.renderer.scene.traverse(object => {
    if (object.isMesh) { meshes.push(object); geometry.add(object.geometry); materials.add(object.material); if (object.material.map) textures.add(object.material.map); }
    if (object.userData.action) interactive.push(object);
  });
  check(meshes.length > 300, 'Detailed room contains real mesh geometry');
  check([...geometry].every(g => g instanceof THREE.BufferGeometry && g.attributes.position.count > 0), 'Every mesh has real vertex geometry');
  check([...materials].every(m => m instanceof THREE.Material), 'Actual Three materials');
  check([...textures].every(t => t instanceof THREE.CanvasTexture), 'Local canvas textures only');
  check(interactive.length === 31, 'Shelf, disks, native displays, physical controls, screwdriver and three decorations are interactive');
  const screen = interactive.find(o => o.isMesh && o.material.map?.image.width === 640);
  check(!!screen, 'CRT uses actual 640×400 canvas texture');
  const handheld = interactive.find(o => o.isMesh && o.material.map?.image.width === 160 && o.material.map?.image.height === 144);
  check(!!handheld && handheld.material.map.image.height === 144, 'Handheld owns a native 160×144 texture');
  check(handheld.geometry.parameters.width / handheld.geometry.parameters.height === 160 / 144, 'Handheld screen has authentic pixel aspect');
  const gbBody=handheld.parent.parent,gbKeys=[];gbBody.traverse(o=>{if(o.userData.keyCodes)gbKeys.push(o);});
  const gbKey=code=>gbKeys.find(o=>o.userData.keyCodes.includes(code));
  check(handheld.position.x===0,'Reference-led Game Boy LCD is centered on the housing');
  check(gbKey('KeyZ').position.x>gbKey('KeyX').position.x&&gbKey('KeyZ').position.y>gbKey('KeyX').position.y,'Game Boy A is above and right of B');
  check(gbKey('ArrowUp').parent.position.x<0&&gbKey('ArrowUp').geometry.attributes.position.count>0,'Game Boy cross remains real independently registered geometry');
  check(gbKey('ShiftRight').position.x<0&&gbKey('Enter').position.x>0&&gbKey('Enter').position.x<.04,'Start/Select pair retains the asymmetric reference placement');
  check(['A','B','SELECT','START','BATTERY','PHONES'].every(word=>handheld.parent.userData.hardwareMarks.includes(word)),'Game Boy has functional silkscreen without copied brand artwork');
  const print=[...textures].find(t=>t.name==='original-hardware-silkscreen');
  check(!!print&&print.image.width===1024&&print.image.height===512,'Functional markings share a single bounded atlas');
  check(e.contexts.some(ctx=>['A','B','SELECT','START'].every(word=>ctx.calls.some(c=>c[0]==='fillText'&&c[1]===word))),'Button markings are genuinely drawn into a texture');
  const shelfPalette=[...textures].find(t=>t.name==='shelf-plastic-color-swatches');
  check(shelfPalette?.image.width===128&&shelfPalette.image.height===128,'Shelf plastic details share a small swatch texture rather than many material draws');
  check(Math.abs(screen.geometry.parameters.width / screen.geometry.parameters.height - 640 / 400) < 1e-12, 'CRT screen has DOS pixel aspect');
  check(handheld.material.map.minFilter === THREE.NearestFilter && handheld.material.map.magFilter === THREE.NearestFilter, 'Handheld texture is pixelated at both scales');
  const nesScreen = interactive.find(o => o.isMesh && o.material.map?.image.width === 256);
  check(!!nesScreen && nesScreen.material.map.image.height === 240, 'NES owns a separate native 256×240 CRT texture');
  check(Math.abs(nesScreen.geometry.parameters.width / nesScreen.geometry.parameters.height - 256 / 240) < 1e-12, 'NES screen has authentic framebuffer pixel aspect');
  check(nesScreen.material.map.minFilter === THREE.NearestFilter && nesScreen.material.map.magFilter === THREE.NearestFilter, 'NES texture is pixelated at both scales');
  const c64Screen = interactive.find(o => o.isMesh && o.material.map?.image.width === 392);
  check(!!c64Screen && c64Screen.material.map.image.height === 272, 'C64 owns full native PAL 392×272 framebuffer including border');
  check(Math.abs(c64Screen.geometry.parameters.width / c64Screen.geometry.parameters.height - 392 / 272) < 1e-12, 'C64 surface retains framebuffer aspect');
  check(c64Screen.material.map.minFilter === THREE.NearestFilter && c64Screen.material.map.magFilter === THREE.NearestFilter, 'C64 texture pixelated at both scales');
  const c64Hardware = e.renderer.scene.getObjectByName('c64-breadbin');
  check(!!c64Hardware?.getObjectByName('breadbin-rounded-shell') && !!c64Hardware.getObjectByName('c64-spacebar'), 'C64 has a separate rounded breadbin housing and wide spacebar');
  const functionKeys=[];c64Hardware.traverse(o=>{if(o.name==='c64-function-key')functionKeys.push(o);});
  check(functionKeys.length===4, 'Breadbin has separate four-key function column');
  check(!!e.renderer.scene.getObjectByName('c64-shelf-breadbin'), 'Shelf repeats distinct breadbin instead of generic PC keyboard');
  check(!c64Hardware.visible, 'C64 desk hardware hidden while DOS selected');
  const c64Context = c64Screen.material.map.image.getContext('2d');
  const pcBase = e.renderer.scene.getObjectByName('pc-system-unit');
  const nesHardware = e.renderer.scene.getObjectByName('nes-console-and-controller');
  check(!!nesHardware?.getObjectByName('nes-console') && !!nesHardware.getObjectByName('nes-controller'), 'NES has separate console and controller meshes in actual scene');
  check(!nesHardware.visible, 'NES hardware hidden while DOS selected');
  const nesContext = nesScreen.material.map.image.getContext('2d');
  const gbContext = handheld.material.map.image.getContext('2d');
  const screenContext = screen.material.map.image.getContext('2d');
  check(screenContext.calls.some(c => c[0] === 'fillText' && c[1] === 'SCREEN OFF'), 'Initial CRT truthfully shows screen off');
  const frame = { width: 320, height: 200 };
  const version = screen.material.map.version;
  e.api.setFrame(frame);
  check(screenContext.calls.some(c => c[0] === 'drawImage' && c[1] === frame), 'Live frame copied synchronously into owned canvas');
  check(screen.material.map.version > version, 'Frame updates GPU texture version');
  check(screenContext.imageSmoothingEnabled === false, 'Framebuffer drawing disables interpolation');
  const dosTexture = screen.material.map;
  for (const [width, height, expected] of [[640,400,[0,0,640,400]], [720,400,[0,200/9,640,3200/9]], [320,240,[160/3,0,1600/3,400]]]) {
    for (const focus of [null,'laptop']) {
      e.api.focusScreen(focus);
      const start = screenContext.calls.length, oldVersion = dosTexture.version;
      const native = {width,height}; e.api.setFrame(native);
      const calls = screenContext.calls.slice(start), draw = calls[1];
      check(calls[0].join(',') === 'fillRect,0,0,640,400', `${width}×${height} DOS clears old letterbox/pillarbox bars before drawing`);
      check(draw[0] === 'drawImage' && draw[1] === native && draw.slice(2).every((value,i)=>Math.abs(value-expected[i])<1e-9), `${width}×${height} DOS is centered without stretching with ${focus || 'room'} focus`);
      check(Math.abs(draw[4]/width-draw[5]/height)<1e-12, 'DOS texture retains square pixels across VGA mode changes');
      check(screen.material.map===dosTexture && dosTexture.version>oldVersion && screenContext.imageSmoothingEnabled===false, 'Background DOS updates retain owned texture identity and nearest-neighbor drawing');
    }
  }
  e.api.focusScreen(null);
  for (const id of ['atari']) {
    e.api.setMachine(id);
    const n = screenContext.calls.filter(c => c[0] === 'drawImage').length;
    e.api.setFrame(frame);
    check(screenContext.calls.filter(c => c[0] === 'drawImage').length === n, `${id} cannot display a misleading DOS frame`);
    const ownScreen=e.renderer.scene.getObjectByName('atari800-native-display');
    check(ownScreen.visible&&!screen.visible&&ownScreen.material.map.image.width===384&&ownScreen.material.map.image.height===240,'Atari 800 owns native 384x240 texture');
    check(ownScreen.material.map.image.getContext('2d').calls.some(c=>c[0]==='fillText'&&c[1]==='ROM-free ANTIC 2-F / native .XEX'),'Atari 800 states its ROM-free native lane');
    const ownContext=ownScreen.material.map.image.getContext('2d'),native={width:384,height:240},ownVersion=ownScreen.material.map.version;
    const otherCounts=[screenContext,nesContext,gbContext,c64Context].map(context=>context.calls.length);
    e.api.setFrame(native);
    const nativeDraw=ownContext.calls.find(c=>c[0]==='drawImage'&&c[1]===native);
    check(nativeDraw&&nativeDraw.slice(2).join(',')==='0,0,384,240','Atari 800 frame copies synchronously at full native dimensions');
    check(ownContext.imageSmoothingEnabled===false&&ownScreen.material.map.version>ownVersion,'Atari 800 texture updates without interpolation');
    check([screenContext,nesContext,gbContext,c64Context].every((context,i)=>context.calls.length===otherCounts[i]),'Atari 800 frame leaves other machine textures untouched');
    const ownCalls=ownContext.calls.length,rejectedVersion=ownScreen.material.map.version;
    for(const [width,height] of [[320,240],[384,192],[256,240],[640,400]])e.api.setFrame({width,height});
    check(ownContext.calls.length===ownCalls&&ownScreen.material.map.version===rejectedVersion,'Atari 800 rejects incorrect framebuffer width or height without changing its texture');
    check(Math.abs(ownScreen.geometry.parameters.width/ownScreen.geometry.parameters.height-4/3)<1e-12,'Atari 800 maps non-square native pixels to a 4:3 physical plane');
    check(e.api.stats.machine === id, `${id} selected in scene state`);
  }
  e.api.setMachine('c64');
  check(c64Hardware.visible && c64Screen.visible && !pcBase.visible, 'C64 selection reveals breadbin and C64 screen without IBM system unit');
  check(!screen.visible && !nesScreen.visible && !nesHardware.visible, 'C64 hides other native CRT surfaces and NES hardware');
  const c64Frame = {width:392,height:272}, c64Version = c64Screen.material.map.version;
  const dosBeforeC64=screenContext.calls.length, nesBeforeC64=nesContext.calls.length, gbBeforeC64=gbContext.calls.length;
  e.api.setFrame(c64Frame);
  const c64Draw=c64Context.calls.find(c=>c[0]==='drawImage');
  check(c64Draw[1]===c64Frame && c64Draw.slice(2).join(',')==='0,0,392,272', 'C64 frame copies synchronously at full native dimensions');
  check(c64Context.imageSmoothingEnabled===false && c64Screen.material.map.version>c64Version, 'C64 texture advances without smoothing');
  check(screenContext.calls.length===dosBeforeC64 && nesContext.calls.length===nesBeforeC64 && gbContext.calls.length===gbBeforeC64, 'C64 frame cannot modify another native surface');
  const c64Count=c64Context.calls.length;e.api.setFrame({width:256,height:240});e.api.setFrame({width:320,height:200});
  check(c64Context.calls.length===c64Count, 'C64 refuses a wrong-size NES or cropped framebuffer');
  e.api.setScreenMessage('C64 PAUSED', 'Resume session');
  check(c64Context.calls.some(c=>c[0]==='fillText' && c[1]==='C64 PAUSED'), 'C64 status routes to its owned native surface');
  e.api.setMachine('gameboy');
  check(!c64Hardware.visible && !c64Screen.visible, 'Leaving C64 hides its physical computer and screen');
  check(handheld.parent.parent.visible && !screen.parent.parent.visible, 'Handheld physically replaces CRT rather than recoloring it');
  const gbFrame = { width: 160, height: 144 };
  const gbVersion = handheld.material.map.version, dosCalls = screenContext.calls.length;
  e.api.setFrame(gbFrame);
  const gbDraw = gbContext.calls.find(c => c[0] === 'drawImage');
  check(gbDraw[1] === gbFrame && gbDraw.slice(2).join(',') === '0,0,160,144', 'Genuine Game Boy frame copied synchronously at native dimensions');
  check(gbContext.imageSmoothingEnabled === false && handheld.material.map.version > gbVersion, 'Game Boy texture version advances without smoothing');
  check(screenContext.calls.length === dosCalls, 'Game Boy frames do not update hidden DOS surface');
  check(handheld.material.map.image !== gbFrame, 'Texture retains owned canvas rather than caller frame');
  e.api.setScreenMessage('GB PAUSED', 'Resume session');
  check(gbContext.calls.some(c => c[0] === 'fillText' && c[1] === 'GB PAUSED'), 'Status is routed to handheld');
  e.api.setMachine('nes');
  check(nesHardware.visible, 'NES selection reveals physical console and controller beside CRT');
  check(nesScreen.visible && nesScreen.parent.visible && !screen.visible && !handheld.parent.parent.visible, 'NES uses CRT with its own surface, hiding DOS and handheld');
  const nesFrame = { width: 256, height: 240 }, nesVersion = nesScreen.material.map.version;
  const oldDosCalls = screenContext.calls.length, oldGbCalls = gbContext.calls.length;
  e.api.setFrame(nesFrame);
  const nesDraw = nesContext.calls.find(c => c[0] === 'drawImage');
  check(nesDraw[1] === nesFrame && nesDraw.slice(2).join(',') === '0,0,256,240', 'NES frame copied synchronously at native dimensions');
  check(nesContext.imageSmoothingEnabled === false && nesScreen.material.map.version > nesVersion, 'NES texture advances without smoothing');
  check(screenContext.calls.length === oldDosCalls && gbContext.calls.length === oldGbCalls, 'NES frame cannot corrupt DOS or handheld surface');
  e.api.setScreenMessage('NES PAUSED', 'Resume session');
  check(nesContext.calls.some(c => c[0] === 'fillText' && c[1] === 'NES PAUSED'), 'NES status routes to its own surface');
  for (const id of ['atari']) {
    e.api.setMachine(id); const beforeNes = nesContext.calls.length; e.api.setFrame(nesFrame);
    check(nesContext.calls.length === beforeNes, id + ' cannot update NES texture');
    const calls = gbContext.calls.length; e.api.setFrame(gbFrame);
    check(gbContext.calls.length === calls, id + ' cannot update handheld texture');
  }
  e.api.setMachine('invalid'); check(e.api.stats.machine === 'atari', 'Invalid machine selection ignored');
  const atari800Hardware=e.renderer.scene.getObjectByName('atari800-keyboard');
  check(!!atari800Hardware&&!!e.renderer.scene.getObjectByName('atari800-shelf-computer'),'Atari 800 has a distinct desk case and shelf silhouette');
  check(atari800Hardware.visible&&!pcBase.visible&&!e.renderer.scene.getObjectByName('dos-keyboard').visible,'Atari 800 uses its own keyboard computer rather than a generic IBM system unit');

  const systemKeys=[];atari800Hardware.traverse(o=>{if(['SYSTEM RESET','OPTION','SELECT','START'].includes(o.userData.legend))systemKeys.push(o);});
  check(systemKeys.length===4&&systemKeys.every(o=>Math.abs(o.position.x-.637)<1e-9),'Atari 800 has four amber system keys in a right-hand column');
  check(systemKeys[1].position.z<systemKeys[3].position.z,'Atari system buttons run from RESET at back to START at front');
  check(atari800Hardware.userData.hardwareDesign.controllerPorts===4,'Atari 800 has a four-port front panel');
  const pcKeyboard=e.renderer.scene.getObjectByName('dos-keyboard'),pcKeys=[];pcKeyboard.traverse(o=>{if(o.userData.keyCodes)pcKeys.push(o);});
  const fKeys=pcKeys.filter(o=>/^F[0-9]+$/.test(o.userData.legend));
  check(fKeys.length===10&&fKeys.every(o=>o.position.x<-.5),'Early PC keyboard has a separate left two-column F1–F10 bank');
  check(pcKeys.some(o=>o.position.x>.4&&o.userData.keyCodes.includes('ArrowLeft')),'PC numeric pad retains directional key animation');
  check(e.renderer.scene.getObjectByName('pc-system-unit').userData.hardwareDesign.arrangement==='side-by-side 5.25-inch','PC disk drives are side-by-side rather than stacked slots');
  check(c64Hardware.userData.hardwareDesign.cursorPair&&functionKeys.length===4,'C64 cursor pair and four function keys stay machine-specific');
  for(const id of ['dos','gameboy','nes','c64','atari2600','spectrum']) {
    e.api.setMachine(id);
    check(!atari800Hardware.visible&&!e.renderer.scene.getObjectByName('atari800-native-display').visible,`Leaving Atari 800 for ${id} hides its keyboard and native raster`);
    check(pcBase.visible===(id==='dos'),`${id} shows the IBM system unit only for DOS`);
    e.api.setMachine('atari');
    check(atari800Hardware.visible&&e.renderer.scene.getObjectByName('atari800-native-display').visible&&!pcBase.visible&&!e.renderer.scene.getObjectByName('dos-keyboard').visible,`Returning from ${id} restores only Atari 800-specific hardware`);
  }
  e.api.setMachine('dos'); e.api.setScreenMessage('CUSTOM STATUS', 'Connection pending');
  check(screenContext.calls.some(c => c[0] === 'fillText' && c[1] === 'CUSTOM STATUS'), 'Controller can set truthful custom status');
  const atariScreen=e.renderer.scene.getObjectByName('atari2600-native-display');
  const atariHardware=e.renderer.scene.getObjectByName('atari2600-console-and-joystick');
  check(!!atariScreen && !!atariHardware,'Atari 2600 has distinct console, joystick and television surface');
  check(atariScreen.material.map.image.width===160 && atariScreen.material.map.image.height===192,'Atari texture has native 160x192 pixels');
  check(Math.abs(atariScreen.geometry.parameters.width / atariScreen.geometry.parameters.height - 4/3)<1e-12,'Atari television uses 4:3 display aspect, not square native pixels');
  e.api.setMachine('atari2600');check(atariHardware.visible && atariScreen.visible && !nesScreen.visible && !c64Screen.visible && !screen.visible,'Atari selection shows only its own hardware and raster');
  const atariContext=atariScreen.material.map.image.getContext('2d');const atariFrame={width:160,height:192};
  e.api.setFrame(atariFrame);check(atariContext.calls.some(c=>c[0]==='drawImage'&&c[1]===atariFrame),'Atari native frame reaches its own texture');
  const calls=atariContext.calls.length;e.api.setFrame({width:256,height:240});check(calls===atariContext.calls.length,'Atari rejects wrong-size frames');
  e.api.setMachine('dos');check(!atariHardware.visible && !atariScreen.visible,'Leaving Atari hides console and raster');
  const spectrumScreen=e.renderer.scene.getObjectByName('spectrum-native-display'),spectrumHardware=e.renderer.scene.getObjectByName('spectrum-48k-keyboard');
  check(!!spectrumScreen&&!!spectrumHardware,'Spectrum has separate rubber keyboard and native screen');
  check(spectrumScreen.material.map.image.width===320&&spectrumScreen.material.map.image.height===240,'Spectrum texture has 320x240 full bitmap/border');
  e.api.setMachine('spectrum');check(spectrumHardware.visible&&spectrumScreen.visible&&!screen.visible&&!c64Screen.visible&&!atariScreen.visible&&!pcBase.visible,'Spectrum selects only its own display and keyboard');
  check(spectrumScreen.position.z===atariScreen.position.z&&spectrumScreen.position.z>.329,'Spectrum pixels sit in front of the loft bezel, not behind it');
  check(Math.abs(spectrumScreen.geometry.parameters.width/spectrumScreen.geometry.parameters.height-4/3)<1e-12,'Spectrum physical plane retains the full 320x240 aspect');
  check(spectrumScreen.material.toneMapped===false,'Spectrum live pixels bypass loft tone mapping');
  const spectrumKeys=[];spectrumHardware.traverse(o=>{if(o.userData.keyCodes)spectrumKeys.push(o);});
  check(spectrumKeys.length===40,'Spectrum has forty independently animated rubber keys');
  for(const code of ['KeyA','ShiftLeft','ShiftRight','Space','ArrowLeft','ArrowDown','ArrowUp','ArrowRight']) {
    const key=spectrumKeys.find(o=>o.userData.keyCodes.includes(code)),rest=key.position.y;
    e.api.setKey(code,true);check(key.position.y<rest,code+' physically depresses a Spectrum key');
    e.api.setKey(code,false);check(key.position.y===rest,code+' releases Spectrum key');
  }
  const aliasedKey=spectrumKeys.find(o=>o.userData.keyCodes.includes('ArrowRight')),aliasRest=aliasedKey.position.y;
  e.api.setKey('Digit8',true);e.api.setKey('ArrowRight',true);e.api.setKey('ArrowRight',false);
  check(aliasedKey.position.y<aliasRest,'Releasing arrow alias does not release a still-held numeric Spectrum key');
  e.api.releaseKeys();check(aliasedKey.position.y===aliasRest,'Global release restores all Spectrum key aliases');
  const spectrumContext=spectrumScreen.material.map.image.getContext('2d'),spectrumFrame={width:320,height:240};e.api.setFrame(spectrumFrame);
  check(spectrumContext.calls.some(c=>c[0]==='drawImage'&&c[1]===spectrumFrame),'Actual Spectrum frame updates Spectrum texture');
  const spectrumCalls=spectrumContext.calls.length;e.api.setFrame({width:256,height:240});check(spectrumContext.calls.length===spectrumCalls,'Spectrum rejects wrong-size frames');
  e.api.setMachine('dos');check(!spectrumHardware.visible&&!spectrumScreen.visible,'Leaving Spectrum hides keyboard and raster');
  function project(object, local = new THREE.Vector3()) { return object.localToWorld(local.clone()).project(e.renderer.camera); }
  function clickAt(object, local = new THREE.Vector3()) {
    const p = project(object, local);
    e.renderer.domElement.listeners.click({ button: 0, clientX: (p.x + 1) * e.container.clientWidth / 2, clientY: (1 - p.y) * e.container.clientHeight / 2 });
  }
  const lampSwitch=e.renderer.scene.getObjectByName('lamp-light-switch'),warmLight=e.renderer.scene.getObjectByName('room-warm-key-light'),taskLight=e.renderer.scene.getObjectByName('task-lamp-warm-light');
  const lampPoint=project(lampSwitch);check(lampPoint.x>-1&&lampPoint.x<1&&lampPoint.y>-1&&lampPoint.y<1,'Physical base switch is inside the desktop viewport');
  const sceneMaterials=[];e.renderer.scene.traverse(o=>{if(o.material?.isMeshStandardMaterial&&!sceneMaterials.includes(o.material))sceneMaterials.push(o.material);});const litIntensities=sceneMaterials.map(m=>m.envMapIntensity);
  clickAt(lampSwitch,new THREE.Vector3(0,0,.06));check(!e.api.stats.decorations.lamp&&taskLight.intensity===0&&warmLight.intensity===0,'Projected lamp switch turns off room and lamp light even under Reduce Motion');
  check(e.renderer.scene.getObjectByName('window-moonlight').intensity>.1&&e.renderer.scene.getObjectByName('room-fill-light').intensity<.2,'Cool moonlight keeps dark room navigable');
  check(sceneMaterials.every((m,i)=>m.envMapIntensity===litIntensities[i]*.10),'All standard materials including batched shelf plastic dim environment reflections');
  e.api.setAmbientMotion(false);e.api.setMachine('c64');check(!e.api.stats.decorations.lamp,'Lighting state survives motion preference and machine switches');
  e.api.triggerDecoration('lamp');check(taskLight.intensity===6.5&&warmLight.intensity===2.65&&sceneMaterials.every((m,i)=>m.envMapIntensity===litIntensities[i]),'Second lamp action restores exact light and material intensities');
  e.api.setAmbientMotion(true);e.api.setMachine('dos');e.decorations.length=0;
  check(e.renderer.scene.getObjectByName('interior-floorboards').userData.bounds.back>-1.651,'Interior floor terminates before the back wall rather than protruding outside');
  const shelfC64=e.renderer.scene.children.find(o=>o.userData.machineId==='c64');check(shelfC64.userData.model.rotation.x>=.65,'C64 shelf cradle tilts farther forward to expose its keyboard');
  const mug=e.renderer.scene.getObjectByName('ghost-coffee-mug'),jar=e.renderer.scene.getObjectByName('ghost-candle-jar'),steam=e.renderer.scene.getObjectByName('mug-steam'),spirit=e.renderer.scene.getObjectByName('jar-spirit');
  check(mug.userData.hollow&&mug.getObjectByName('hollow-ceramic-mug').geometry.type==='LatheGeometry'&&mug.getObjectByName('recessed-coffee-surface').position.y<.25,'Mug has an actual open ceramic shell and recessed coffee');
  check(e.renderer.scene.getObjectByName('teardown-tool-pot')?.children.filter(o=>o.name==='teardown-screwdriver').length===5,'Five screwdrivers sit in the tool pot');
  check(!e.renderer.scene.getObjectByName('cloth-repair-manuals'),'The pot replaces the books');
  for(const name of ['project-floppy','blank-floppy']){const form=e.renderer.scene.getObjectByName(name).userData.form;check(form.chamfer&&form.shutterOpening&&form.width/form.height>.90,'Floppy has near-square body, clipped corner and real shutter aperture');}
  check(!!mug&&!!jar&&!!steam&&!!spirit,'Two real physical easter eggs retain independent movable geometry');
  clickAt(mug,new THREE.Vector3(0,.15,.1));check(e.api.stats.decorations.mug&&steam.visible,'Real projected mug hit reveals steam');
  clickAt(jar,new THREE.Vector3(0,.25,.1));check(e.api.stats.decorations.ghost&&spirit.position.y===.06,'Real projected jar hit wakes a static ghost with reduced motion');
  check(e.decorations.length===2&&e.decorations[1].id==='ghost','Physical effects announce through one native-accessibility callback each');
  e.api.triggerDecoration('mug');e.api.triggerDecoration('ghost');check(!steam.visible&&spirit.position.y===0,'Repeated interaction restores both resting states');
  check(!e.api.triggerDecoration('unknown'),'Unknown decoration IDs cannot invoke an action');
  const diskLabel=e.renderer.scene.getObjectByName('projects-disk-label');
  check(diskLabel.material.map.image.width===896&&diskLabel.material.map.image.height===416,'Desktop project label has a high-resolution aspect-matched texture');
  check(diskLabel.material.map.anisotropy===4&&diskLabel.material.toneMapped===false,'Disk lettering stays sharp and high contrast under scene lighting');
  e.media.matches=false;e.api.triggerDecoration('ghost');e.api.triggerDecoration('mug');for(let i=1;i<20;i++)e.step(32+i*16);
  const weather=e.renderer.scene.getObjectByName('rain-window'),branches=e.renderer.scene.getObjectByName('window-wind-branches');
  let skyBackdrop;e.renderer.scene.traverse(o=>{if(o.material?.map?.name==='rainy-blue-evening')skyBackdrop=o;});
  for(const x of [-.80,0,.80])for(const y of [-1.70,-.8,0,.9,1.70]){const origin=weather.localToWorld(new THREE.Vector3(x,y,.06)),direction=origin.clone().sub(e.renderer.camera.position).normalize();check(new THREE.Raycaster(origin,direction,0,4).intersectObject(skyBackdrop).length>0,'Wider exterior sky fully covers oblique glass sightlines without interior floor leaking through');}
  check(weather.rotation.z===0&&weather.rotation.y===0&&e.renderer.scene.getObjectByName('attic-rafters').userData.clearanceFloor>weather.position.y+1.96,'Plumb window lies below overhead rafters instead of intersecting diagonal beams');
  check(branches.rotation.z!==0&&steam.rotation.y!==0&&spirit.position.y>0,'Normal-motion window steam and ghost use physical transforms');
  e.api.setAmbientMotion(false);e.step(400);check(branches.rotation.z===0&&steam.rotation.y===0&&spirit.position.y===.06,'User pause keeps optional effects still without undoing their toggles');
  e.api.setAmbientMotion(true);e.media.matches=true;e.step(416);check(branches.rotation.z===0&&steam.rotation.y===0,'Reduced motion overrides the enabled ambient setting');
  e.api.triggerDecoration('mug');e.api.triggerDecoration('ghost');
  const shelves = interactive.filter(o => o.isGroup && o.userData.tag);
  for(const shelf of shelves){check(Math.abs(shelf.userData.tag.getWorldQuaternion(new THREE.Quaternion()).x)<1e-9,'Shelf nameplate stays upright independently of its device');check(Math.min(...shelf.userData.modelCorners.map(p=>p.y))>.01,'Display model sits above, not through, its supporting shelf');}
  for(const id of ['atari','atari2600','spectrum'])check(shelves.find(g=>g.userData.machineId===id).userData.model.rotation.x>=.48,id+' exposes its recognizable top face on an inclined cradle');
  check(e.renderer.scene.getObjectByName('original-loft-ghost-body').geometry.type==='LatheGeometry'&&!e.renderer.scene.getObjectByName('jar-flame'),'Jar uses original rounded ghost sculpture rather than a candle with a flame');
  for(const name of ['jar-ghost-eye-left','jar-ghost-eye-right']){const eye=e.renderer.scene.getObjectByName(name);check(eye.scale.y>eye.scale.x*2,'Ghost has two tall oval eyes');}

  for (const [index, shelf] of shelves.entries()) { clickAt(shelf.userData.tag); check(e.selected.at(-1) === ['dos', 'c64', 'atari', 'gameboy', 'nes', 'atari2600', 'spectrum'][index], 'Actual projected raycast activates shelf ' + index); }
  function opensScreen(object, message) {const before=e.screens.length;clickAt(object);check(e.screens.length===before+1,message);}
  function ignoresHidden(object, local, message) {let count=0;const action=object.userData.action;object.userData.action=()=>count++;clickAt(object,local);object.userData.action=action;check(count===0,message);}
  opensScreen(screen,'Actual projected raycast opens CRT');
  e.api.setMachine('gameboy'); e.step(24);
  opensScreen(handheld,'Actual projected raycast opens active handheld');
  ignoresHidden(screen,new THREE.Vector3(-.4,.24,0),'Hidden CRT callback is excluded even when visible computer overlaps');
  e.api.setMachine('nes'); e.step(26);
  opensScreen(nesScreen,'Actual projected raycast opens active NES CRT');
  ignoresHidden(handheld,new THREE.Vector3(0,.18,0),'Hidden handheld callback is excluded for NES');
  e.api.setMachine('c64'); e.step(27);
  opensScreen(c64Screen,'Actual projected raycast opens active C64 CRT');
  ignoresHidden(handheld,new THREE.Vector3(0,.18,0),'Hidden handheld callback is excluded for C64');
  e.api.setMachine('spectrum'); e.step(27.5);
  opensScreen(spectrumScreen,'Actual projected raycast opens active Spectrum CRT');
  const controlsBefore=e.controls.length;clickAt(spectrumHardware);check(e.controls.length===controlsBefore+1,'Clicking physical Spectrum keyboard opens its controls close-up without a keypress');
  ignoresHidden(screen,new THREE.Vector3(-.4,.24,0),'Hidden DOS screen cannot intercept Spectrum input');
  e.api.setMachine('atari');e.step(27.8);clickAt(atari800Hardware);check(e.controls.length===controlsBefore+2,'Clicking Atari 800 keyboard opens genuine supported controls close-up');
  e.api.setMachine('dos'); e.step(28);
  check(!nesHardware.visible && !nesScreen.visible, 'Returning to DOS hides NES hardware and surface');
  check(!handheld.parent.parent.visible && screen.parent.parent.visible, 'Returning to DOS hides handheld and restores CRT');
  const disks = interactive.find(o => o.name==='project-disks');
  clickAt(disks, new THREE.Vector3(0, .11, .247)); check(e.disks.length === 1, 'Actual projected raycast opens disk box');
  const p = project(screen);
  e.renderer.domElement.listeners.pointermove({ clientX: (p.x + 1) * 450, clientY: (1 - p.y) * 337.5 });
  check(e.renderer.domElement.style.cursor === 'pointer', 'Raycast hover advertises interaction');
  function checkBounds(mode) {
    const targets = [screen, handheld, nesScreen, nesHardware, c64Screen, c64Hardware, spectrumScreen, spectrumHardware, atari800Hardware, ...shelves, disks];
    for (const object of targets) {
      const bounds = new THREE.Box3().setFromObject(object);
      for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
        const p = new THREE.Vector3(x, y, z).project(e.renderer.camera);
        check(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && p.z > -1 && p.z < 1, `${mode}: ${object.name||object.type} bounding-box corner visible (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
      }
    }
  }
  checkBounds('Desktop desk');
  const deskPosition = e.renderer.camera.position.clone();
  e.api.setOverview(true); e.step(32);
  check(e.api.stats.overview && e.renderer.camera.position.z > deskPosition.z, 'Reduced-motion overview immediately zooms out');
  checkBounds('Desktop overview');
  e.media.matches = false; e.api.setOverview(false); const initial = e.renderer.camera.position.clone(); e.step(48);
  check(e.renderer.camera.position.distanceTo(initial) > 0 && e.renderer.camera.position.distanceTo(deskPosition) > .1, 'Normal-motion camera interpolates rather than jumping');
  e.media.matches = true;
  for (const [w, h] of [[320, 565], [390, 565], [540, 675]]) {
    e.container.clientWidth = w; e.container.clientHeight = h; e.observer.callback();
    check(e.renderer.camera.aspect === w / h && e.renderer.size[0] === w, 'Resize updates camera and renderer');
    for (const overview of [false, true]) { e.api.setOverview(overview); e.step(64); checkBounds(`${w}px ${overview ? 'overview' : 'desk'}`); }
    e.api.setOverview(false);e.step(65);
    for(const shelf of shelves) {
      const bounds=new THREE.Box3().setFromObject(shelf),points=[];
      for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])points.push(new THREE.Vector3(x,y,z).project(e.renderer.camera));
      const xs=points.map(p=>(p.x+1)*w/2),ys=points.map(p=>(1-p.y)*h/2);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys),cx=(left+right)/2,cy=(top+bottom)/2;
      if(bottom-top<44) {
        e.renderer.domElement.listeners.click({button:0,clientX:cx,clientY:cy+21});
        check(e.selected.at(-1)===shelf.userData.machineId,w+'px padded shelf target selects '+shelf.userData.machineId+' below its small physical silhouette');
      }
    }
  }
  e.container.clientWidth=1440;e.container.clientHeight=900;e.observer.callback();e.api.setOverview(false);e.step(80);
  const roomPosition=e.renderer.camera.position.clone(),roomMachine=e.api.stats.machine;
  const laptopScreen=e.renderer.scene.getObjectByName('interactive-laptop-screen');
  clickAt(laptopScreen);check(e.workbenches.length===1,'Clicking actual laptop geometry activates its interactive screen');
  e.api.focusScreen('laptop');e.step(96);
  check(e.renderer.camera.position.distanceTo(roomPosition)>.5,'Focusing laptop changes genuine 3D camera');
  let corners=e.layouts.at(-1).laptop;
  check(corners.length===4 && corners.every(p=>p.x>0&&p.x<1440&&p.y>0&&p.y<900),'Focused laptop projection fits desktop');
  check(Math.max(...corners.map(p=>p.y))-Math.min(...corners.map(p=>p.y))>500,'Focused laptop screen is large enough for native editor UI');
  const laptopKey=meshes.find(m=>m.userData.keyKind==='laptop'&&m.userData.keyCodes?.includes('KeyA'));
  const rest=laptopKey.position.y;e.api.setKey('KeyA',true,'laptop');check(laptopKey.position.y<rest,'Actual laptop key depresses when editor receives KeyA');
  e.api.setKey('KeyA',false,'laptop');check(laptopKey.position.y===rest,'Laptop key returns after keyup');
  const pcKey=meshes.find(m=>m.userData.keyKind==='machine'&&m.userData.keyCodes?.includes('KeyA'));const pcRest=pcKey.position.y;
  e.api.setKey('KeyA',true);check(pcKey.position.y<pcRest,'Emulator keyboard key depresses from accepted input');e.api.releaseKeys();check(pcKey.position.y===pcRest,'Global release restores physical keys');
  for(const id of ['dos','gameboy','nes','c64','atari2600','spectrum','atari']){
    e.api.setMachine(id);e.api.focusScreen('machine');e.step(112);
    corners=e.layouts.at(-1).machine;
    const expectedAspect={dos:640/400,gameboy:160/144,nes:256/240,c64:392/272,atari2600:4/3,spectrum:4/3,atari:4/3}[id];
    check(Math.abs(e.layouts.at(-1).machineAspect-expectedAspect)<1e-12,id+' exposes physical display aspect to prevent DOM stretch');
    let visibleMeshes=0,visibleTriangles=0;e.renderer.scene.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;visibleMeshes++;visibleTriangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;});
    check(visibleMeshes<310&&visibleTriangles<125000,id+' stays within the static geometry budget (not a GPU benchmark)');
    check(corners.every(p=>p.x>=0&&p.x<=1440&&p.y>=0&&p.y<=900),id+' focused live screen fits viewport');
    const heightOf=points=>Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y));
    check(heightOf(corners)>200,id+' play view keeps a usable display while fitting physical controls');
    const input=e.layouts.at(-1).physicalControls;
    check(input.length>0&&input.every(p=>p.x>=0&&p.x<=1440&&p.y>=0&&p.y<=900&&Math.abs(p.z)<1),id+' play view keeps actual physical controls in the viewport');
    e.api.focusScreen('screen');e.step(112);
    const closeUp=e.layouts.at(-1).machine;
    check(closeUp.every(p=>p.x>=0&&p.x<=1440&&p.y>=0&&p.y<=900&&Math.abs(p.z)<1),id+' readability close-up fits actual display');
    check(heightOf(closeUp)>500&&heightOf(closeUp)>heightOf(corners),id+' readability close-up preserves the large display requirement');
  }
  e.api.setMachine(roomMachine);e.api.focusScreen(null);e.step(128);check(e.renderer.camera.position.distanceTo(roomPosition)<.001,'Back restores the same machine’s fitted desk camera');
  // Room-scale interaction deliberately uses the frontmost actual key mesh; it
  // does not enlarge invisible controls over shelves, props, or another screen.
  for(const id of ['dos','nes','c64','atari','spectrum','gameboy']) {
    e.api.setMachine(id);e.api.focusScreen(null);e.step(128);
    const code=['nes','gameboy'].includes(id)?'KeyZ':'KeyA';
    const candidates=[];
    e.renderer.scene.traverse(object=>{
      if(isVisible(object)&&object.userData.keyKind==='machine'&&object.userData.keyCodes?.includes(code))candidates.push(object);
    });
    const target=candidates.map(object=>{
      const box=new THREE.Box3().setFromBufferAttribute(object.geometry.attributes.position);
      const point=(id==='gameboy'?new THREE.Vector3(0,.016,0):new THREE.Vector3(0,box.max.y+.002,0)).applyMatrix4(object.matrixWorld).project(e.renderer.camera);
      const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(point.x,point.y),e.renderer.camera);
      const front=ray.intersectObjects(e.renderer.scene.children,true).find(({object})=>isVisible(object)&&(!object.material.transparent||object.material.opacity>.5))?.object;
      return {object,point,front};
    }).find(({object,point,front})=>front===object&&Math.abs(point.x)<1&&Math.abs(point.y)<1);
    check(!!target,id+' has a visible room-scale input target');
    const {object,point}=target,rest=object.position.clone();
    const event={pointerId:641,button:0,isPrimary:true,pointerType:'touch',clientX:(point.x+1)*e.container.clientWidth/2,clientY:(1-point.y)*e.container.clientHeight/2,preventDefault(){},stopPropagation(){}};
    e.renderer.domElement.listeners.pointerdown(event);
    check(e.physicalKeys.at(-1).join(':')===code+':true'&&object.position.distanceTo(rest)>0,id+' room-scale tap sends input and depresses the 3D mesh');
    e.renderer.domElement.listeners.pointerup(event);
    check(e.physicalKeys.at(-1).join(':')===code+':false'&&object.position.distanceTo(rest)===0,id+' room-scale release restores the 3D mesh');
  }
  e.api.setMachine(roomMachine);e.api.focusScreen(null);e.step(128);
  // Pair the actual scene projection with the production CSS homography. This
  // bridges the scene and DOM suites without pretending to test browser layout.
  const screenFor = {dos:screen, atari:e.renderer.scene.getObjectByName('atari800-native-display'), gameboy:handheld, nes:nesScreen, c64:c64Screen, atari2600:atariScreen, spectrum:spectrumScreen};
  function checkNativeProjection(focus, id, description) {
    const layout=e.layouts.at(-1),surface=focus==='laptop'?laptopScreen:screenFor[id];
    const aspect=layout[focus+'Aspect'];
    const width=focus==='laptop'?surfaceModule.editorSurfaceWidth(e.api.stats.focusedScreen==='laptop',e.container.clientWidth,e.container.clientHeight,aspect):800;
    const size=surfaceModule.surfaceDimensions(width,aspect);
    const transform=surfaceModule.screenTransform(layout[focus],size.width,size.height);
    check(!!transform,description+' produces a valid native CSS perspective matrix');
    const m=transform.slice(9,-1).split(',').map(Number);
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1],[.2,.3],[.5,.5],[.8,.7]]) {
      const x=u*size.width,y=v*size.height,d=m[3]*x+m[7]*y+m[15];
      const cssX=(m[0]*x+m[4]*y+m[12])/d,cssY=(m[1]*x+m[5]*y+m[13])/d;
      const point=new THREE.Vector3((u-.5)*surface.geometry.parameters.width,(.5-v)*surface.geometry.parameters.height,0).applyMatrix4(surface.matrixWorld).project(e.renderer.camera);
      check(Math.abs(cssX-(point.x+1)*e.container.clientWidth/2)<1e-7&&Math.abs(cssY-(1-point.y)*e.container.clientHeight/2)<1e-7,description+' native point '+u+','+v+' stays exactly on its real glass');
    }
  }
  function isVisible(object) {for(let p=object;p;p=p.parent)if(!p.visible)return false;return true;}
  function checkGlassClear(surface,description) {
    const ray=new THREE.Raycaster();
    for(const [u,v] of [[.12,.12],[.88,.12],[.12,.88],[.88,.88],[.5,.5]]) {
      const point=new THREE.Vector3((u-.5)*surface.geometry.parameters.width,(.5-v)*surface.geometry.parameters.height,0).applyMatrix4(surface.matrixWorld).project(e.renderer.camera);
      ray.setFromCamera(new THREE.Vector2(point.x,point.y),e.renderer.camera);
      const front=ray.intersectObjects(e.renderer.scene.children,true).find(hit=>isVisible(hit.object)&&!hit.object.material.transparent);
      check(front?.object===surface,description+' glass '+u+','+v+' is not obscured by furniture or another computer');
    }
  }
  // Also exercise both active easter eggs against every viewport/system budget.
  e.api.triggerDecoration('mug');e.api.triggerDecoration('ghost');
  // Room composition itself reflows in portrait, rather than zooming out a wide desk.
  for(const [width,height] of [[320,565],[390,700],[390,844],[430,932],[540,675],[844,390],[1024,768]]) {
    e.container.clientWidth=width;e.container.clientHeight=height;e.observer.callback();
    for(const id of Object.keys(screenFor)) {
      e.api.setMachine(id);e.api.focusScreen(null);e.step(144);
      const portrait=width/height<.90,layout=e.layouts.at(-1),points=[...layout.laptop,...layout.machine];
      if(width<=760||height<=520)for(const shelf of shelves){const tag=project(shelf.userData.tag),y=(1-tag.y)*height/2;check(y+22<height-56,`${width}×${height} ${id} shelf target stays above the 44px bottom action rail`);}
      const rectOf=points=>({left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),bottom:Math.min(...points.map(p=>p.y)),top:Math.max(...points.map(p=>p.y))});
      const plates=shelves.map(g=>{const face=g.userData.tag,w=face.geometry.parameters.width/2,h=face.geometry.parameters.height/2;return rectOf([[-w,-h],[w,-h],[w,h],[-w,h]].map(([x,y])=>project(face,new THREE.Vector3(x,y,0))));});
      check(plates.every((a,i)=>plates.every((b,j)=>i===j||a.right<b.left||b.right<a.left||a.top<b.bottom||b.top<a.bottom)),`${width}×${height} all seven nameplates have separate non-overlapping faces`);
      if(!portrait){const pc=shelves.find(g=>g.userData.machineId==='dos'),pcRect=rectOf(pc.userData.modelCorners.map(p=>project(pc,p))),lampRect=rectOf(e.renderer.scene.getObjectByName('brass-task-lamp').userData.shadeCorners.map(p=>p.clone().project(e.renderer.camera)));check(lampRect.right<pcRect.left||lampRect.top<pcRect.bottom||pcRect.top<lampRect.bottom,`${width}×${height} lamp shade clears first PC: shade ${JSON.stringify(lampRect)} pc ${JSON.stringify(pcRect)}`);}
      check(e.api.stats.layoutProfile===(portrait?'portrait':'desktop'),`${width}×${height} ${id} chooses a physical responsive room layout`);
      check(points.every(p=>p.x>0&&p.x<width&&p.y>0&&p.y<height),`${width}×${height} ${id} keeps both real screens visible`);
      let draws=0,triangles=0;e.renderer.scene.traverse(o=>{if(o.isMesh&&isVisible(o)){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
      check(draws<310&&triangles<125000,`${width}×${height} ${id} stays inside the scene geometry budget (${draws} calls, ${triangles} triangles)`);
      checkNativeProjection('laptop',id,`${width}×${height} ${id} room editor`);
      checkNativeProjection('machine',id,`${width}×${height} ${id} room vintage`);
      if(portrait) {
        check(Math.max(...layout.machine.map(p=>p.y))<Math.min(...layout.laptop.map(p=>p.y)),`${width}×${height} ${id} keeps vintage glass above the modern editor on the main desk`);
        checkGlassClear(laptopScreen,`${width}×${height} modern lower desk`);
        checkGlassClear(screenFor[id],`${width}×${height} ${id} raised desk`);
        for(const item of [mug,jar]){const point=project(item,new THREE.Vector3(0,.22,0));check(point.x>-1&&point.x<1&&point.y>-1&&point.y<1,`${width}×${height} physical decoration stays on the lower desk in view`);const bounds=new THREE.Box3().setFromObject(item),edgePoints=[];for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])edgePoints.push(new THREE.Vector3(x,y,z).project(e.renderer.camera));check(edgePoints.every(p=>p.x>-1&&p.x<1&&p.y>-1&&p.y<1),`${width}×${height} ${item.name} complete silhouette fits inside portrait viewport: ${edgePoints.map(p=>p.x.toFixed(3)+","+p.y.toFixed(3)).join(";")}`);const id=item.userData.decoration,before=e.api.stats.decorations[id];clickAt(item,new THREE.Vector3(0,.20,.08));check(e.api.stats.decorations[id]!==before,`${width}×${height} ${id} remains physically clickable beside the lower keyboard`);e.api.triggerDecoration(id);}
        const editorBody=e.renderer.scene.getObjectByName('editor-monitor'),editorKeys=e.renderer.scene.getObjectByName('editor-keyboard');
        check(editorBody.position.y===.99&&editorKeys.position.y<1.10,`${width}×${height} modern monitor and keyboard stay on the primary desk`);
        const code={gameboy:'KeyZ',nes:'KeyZ',atari2600:'Space'}[id]||'KeyA';
        const activeKey=meshes.find(m=>m.userData.keyKind==='machine'&&m.userData.keyCodes?.includes(code)&&isVisible(m));
        check(!!activeKey,`${width}×${height} ${id} has a visible physical input control`);
        const initial=activeKey.position.clone(),world=activeKey.getWorldPosition(new THREE.Vector3());
        check(world.y>3,`${width}×${height} ${id} physical controls are on the raised desk`);
        e.api.setKey(code,true);check(activeKey.position.distanceTo(initial)>0,`${width}×${height} ${id} control still moves after station swap`);
        e.api.releaseKeys();check(activeKey.position.distanceTo(initial)===0,`${width}×${height} ${id} control releases after station swap`);

        // The handheld's glass is intentionally smaller than the desktop CRT.
        check(Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y))>height*(id==='gameboy'?.30:.35),`${width}×${height} ${id} fills portrait with work surfaces instead of a tiny landscape strip`);
        for(const shelf of shelves){const before=e.selected.length;clickAt(shelf.userData.tag);check(e.selected.length===before+1&&e.selected.at(-1)===shelf.userData.machineId,`${width}×${height} ${id} reflowed shelf hit bounds remain accurate`);}
      }
    }
  }
  // Actual model geometry, projected hit regions and independent pointer input.
  // The renderer is still a test double; these are not browser/device claims.
  for(const [width,height] of [[320,565],[390,844],[844,390],[900,500],[1440,900],[1920,1080]]) {
    e.container.clientWidth=width;e.container.clientHeight=height;e.observer.callback();
    for(const id of ['dos','nes','c64','atari','atari2600','spectrum']) {
      e.api.setMachine(id);e.api.focusScreen('controls');e.step(160);
      const keys=e.layouts.at(-1).physicalControls;
      check(keys.length>0,`${width}×${height} ${id} exposes actual physical controls`);
      check(e.layouts.at(-1).nativeControls.length>=keys.length||id==='dos'||id==='c64',`${width}×${height} ${id} provides native accessible equivalents`);
      if(id==='atari'){
        for(const code of ['KeyA','Enter','Space','F2','F3','F4','Backquote'])check(keys.some(key=>key.code===code), 'Mature Atari physical keyboard exposes '+code);
        check(keys.some(key=>key.code==='AtariSystemReset'&&key.kind==='action')&&!keys.some(key=>key.code==='Escape'), 'Atari Reset is a discrete action; Atari Escape uses Backquote');
        for(const [label,code] of [['OPTION','F2'],['SELECT','F3'],['START','F4']])check(keys.find(key=>key.label===label)?.code===code, 'Atari '+label+' console maps independently of input mode');
        check(e.layouts.at(-1).nativeControls.some(key=>key.code==='KeyA'),'Atari typing has native accessible equivalents');
      }
      for(const [index,key] of keys.entries()) {
        check(key.x>0&&key.x<width&&key.y>Math.min(74,height*.16)&&key.y<height-50&&key.z>-1&&key.z<1,`${width}×${height} ${id} ${key.code} fitted physical key stays visible`);
        const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(key.x/width*2-1,1-key.y/height*2),e.renderer.camera);
        const first=ray.intersectObjects(e.renderer.scene.children,true).find(h=>isVisible(h.object)&&(!h.object.material.transparent||h.object.material.opacity>.5));
        check(first?.object.userData.keyCodes?.includes(key.code),`${width}×${height} ${id} ${key.code} hits unoccluded real key geometry (${first?.object.name})`);
        const event={pointerId:index+500,button:0,pointerType:'touch',isPrimary:true,clientX:key.x,clientY:key.y,preventDefault(){},stopPropagation(){}};
        const count=e.physicalKeys.length,rest=first.object.position.clone();e.renderer.domElement.listeners.pointerdown(event);
        if(key.kind) {
          const before=e.physicalActions.length;
          check(first.object.position.distanceTo(rest)>0,'An action key has mechanical down feedback before activation');
          e.renderer.domElement.listeners.pointercancel(event);
          check(e.physicalActions.length===before&&first.object.position.distanceTo(rest)===0,'Cancelling an action key releases feedback and does not execute it');
          e.renderer.domElement.listeners.pointerdown(event);
          e.renderer.domElement.listeners.pointerup(event);
          check(e.physicalActions.length===before+1&&e.physicalActions.at(-1)===key.code&&e.physicalKeys.length===count,'Action activates once with no emulator key events');
          e.renderer.domElement.listeners.pointerdown(event);
          e.renderer.domElement.listeners.pointerup({...event,clientX:key.x+7});
          check(e.physicalActions.length===before+1&&first.object.position.distanceTo(rest)===0,'Dragging outside action slop does not activate it or leave it depressed');
          if(key.kind==='toggle'){
            e.api.setKey(key.code,true);
            e.renderer.domElement.listeners.pointerdown(event);
            e.renderer.domElement.listeners.pointercancel(event);
            check(first.object.position.distanceTo(rest)>0,'Cancelling a preview cannot clear a persistent lock');
            e.api.setKey(key.code,false);
            check(first.object.position.distanceTo(rest)===0,'Clearing the lock restores its keycap');
          }
          continue;
        }
        check(e.physicalKeys.length===count+1&&e.physicalKeys.at(-1).join(':')===key.code+':true',`${width}×${height} ${id} ${key.code} presses correct native input`);
        e.renderer.domElement.listeners.pointercancel(event);
        check(e.physicalKeys.at(-1).join(':')===key.code+':false',`${width}×${height} ${id} ${key.code} cancellation releases input`);
      }
      const sticks=[];e.renderer.scene.traverse(o=>{if(o.userData.physicalJoystick&&isVisible(o))sticks.push(o);});
      for(const stick of sticks){
        const point=(x,z)=>{const p=new THREE.Vector3(x,.29,z).applyMatrix4(stick.matrixWorld).project(e.renderer.camera);return {clientX:(p.x+1)*width/2,clientY:(1-p.y)*height/2};};
        const event={pointerId:900,button:0,buttons:1,pointerType:'touch',isPrimary:true,preventDefault(){},stopPropagation(){},...point(0,0)};
        const before=e.physicalKeys.length;e.renderer.domElement.listeners.pointerdown(event);
        check(e.physicalKeys.length===before,`${width}×${height} ${id} stick center is neutral`);
        e.renderer.domElement.listeners.pointermove({...event,clientX:event.clientX+24,clientY:event.clientY-24});
        check(e.physicalKeys.slice(-2).some(k=>k.join(':')==='ArrowRight:true')&&e.physicalKeys.slice(-2).some(k=>k.join(':')==='ArrowUp:true'),`${width}×${height} ${id} diagonal joystick hold sends both directions`);
        const fire=keys.find(key=>key.code==='Space'),fireEvent={...event,pointerId:901,isPrimary:false,clientX:fire.x,clientY:fire.y};e.renderer.domElement.listeners.pointerdown(fireEvent);
        check(e.physicalKeys.at(-1).join(':')==='Space:true',`${width}×${height} ${id} fire is simultaneous with joystick`);
        e.renderer.domElement.listeners.pointermove({...event,clientX:event.clientX-24,clientY:event.clientY+24});
        check(e.physicalKeys.slice(-2).some(k=>k.join(':')==='ArrowLeft:true')&&e.physicalKeys.slice(-2).some(k=>k.join(':')==='ArrowDown:true'),`${width}×${height} ${id} joystick can reverse while captured`);
        e.renderer.domElement.listeners.pointerup(event);check(!e.physicalKeys.slice(-2).some(k=>k[0]==='Space'),`${width}×${height} ${id} joystick release retains other finger's fire`);
        e.api.focusScreen('laptop');check(e.physicalKeys.at(-1).join(':')==='Space:false',`${width}×${height} ${id} leaving controls releases fire`);
        e.api.focusScreen('controls');e.step(160);
      }
      const key=e.layouts.at(-1).physicalControls[0],event={pointerId:990,button:0,isPrimary:true,pointerType:'touch',clientX:key.x,clientY:key.y,preventDefault(){}};
      e.renderer.domElement.listeners.pointerdown(event);e.api.setPhysicalControlsEnabled(false);e.step(160);
      check(e.physicalKeys.at(-1).join(':')===key.code+':false'&&e.layouts.at(-1).physicalControls.length===0,`${width}×${height} ${id} readable view releases and removes canvas input`);
      e.api.setPhysicalControlsEnabled(true);
    }
  }
  e.api.setMachine('gameboy');e.api.focusScreen('machine');e.step(160);
  const rocker=gbKey('ArrowUp').parent,rockerRest=gbKey('ArrowUp').position.clone();
  e.api.setKey('ArrowUp',true);check(rocker===gbKey('ArrowRight').parent&&rocker.rotation.x<0&&gbKey('ArrowUp').position.equals(rockerRest),'Game Boy D-pad tilts as one connected rocker without depressing either bar');
  e.api.setKey('ArrowRight',true);check(rocker.rotation.x<0&&rocker.rotation.y>0,'Game Boy diagonal hold combines both axes on the same rocker');
  e.api.setKey('ArrowUp',false);check(rocker.rotation.x===0&&rocker.rotation.y>0,'Releasing one D-pad direction leaves the other direction tilted');
  e.api.releaseKeys();check(rocker.rotation.x===0&&rocker.rotation.y===0,'D-pad cancellation returns whole rocker to rest');
  e.api.setMachine('nes');e.api.focusScreen('machine');e.step(160);
  const nesPad=e.renderer.scene.getObjectByName('nes-dpad-rocker');
  const mount=nesPad.parent;
  const tips={ArrowUp:[0,.055,.012],ArrowDown:[0,-.055,.012],ArrowLeft:[-.055,0,.012],ArrowRight:[.055,0,.012]};
  const tipY=(point)=>mount.localToWorld(new THREE.Vector3(...point).applyQuaternion(nesPad.quaternion)).y;
  for(const [code,point] of Object.entries(tips)){
    const restY=tipY(point),key=nesPad.children.find(obj=>obj.userData.keyCodes?.includes(code)),rest=key.position.clone();
    e.api.setKey(code,true);
    check(tipY(point)<restY-.005&&key.position.equals(rest),code+' lowers the NES tip via shared pivot, not translated keycap');
    e.api.setKey(code,false);
    check(Math.abs(tipY(point)-restY)<1e-8,code+' restores the NES pad to neutral');
  }
  e.api.setKey('ArrowUp',true);e.api.setKey('ArrowRight',true);
  check(nesPad.rotation.x<0&&nesPad.rotation.y>0,'NES shares combined diagonal tilt with Game Boy');
  e.api.releaseKeys();check(nesPad.rotation.x===0&&nesPad.rotation.y===0,'NES cancellation restores both axes');
  // Real projection math keeps native DOM on glass on phones, without a detached view.
  for(const [width,height] of [[320,565],[390,700],[390,844],[844,390],[900,500],[1440,900]]) {
    e.container.clientWidth=width;e.container.clientHeight=height;e.observer.callback();
    for(const focus of ['laptop','machine'])for(const id of focus==='laptop'?['dos']:Object.keys(screenFor)) {
      e.api.setMachine(id);e.api.focusScreen(focus);e.step(160);
      const points=e.layouts.at(-1)[focus],top=Math.min(74,height*.16);
      const bottom=focus==='machine'&&!['c64','atari','atari2600'].includes(id)?(width/height<1?Math.min(190,height*.30):Math.min(150,height*.24)):Math.min(28,height*.08);
      check(points.every(p=>p.x>=width*.045&&p.x<=width*.955&&p.y>=top-.1&&p.y<=height-bottom+.1&&p.z>-1&&p.z<1),`${width}×${height} ${focus} ${id} fits glass within navigation/control clearance`);
      const projectedWidth=points=>Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x));
      const minPlayWidth=id==='gameboy'?Math.min(width,height)*.22:Math.min(width*.25,height*.4);
      check(projectedWidth(points)>(focus==='machine'?minPlayWidth:width*.25),`${width}×${height} focused ${id} remains a useful projected screen`);
      if(focus==='machine') {
        // The previous 25%-of-viewport requirement belongs to the screen-only
        // camera; a wide and short play view is constrained by vertical fit.
        e.api.focusScreen('screen');e.step(160);
        const close=e.layouts.at(-1).machine;
        check(projectedWidth(close)>width*.25&&projectedWidth(close)>projectedWidth(points),`${width}×${height} ${id} close-up keeps a larger, readable display`);
        check(close.every(p=>p.x>=0&&p.x<=width&&p.y>=top-.1&&p.y<=height-Math.min(28,height*.08)+.1&&Math.abs(p.z)<1),`${width}×${height} ${id} close-up clears room navigation`);
        e.api.focusScreen('machine');e.step(160);
      }
      checkNativeProjection(focus,id,`${width}×${height} focused ${focus} ${id}`);
      if(focus==='machine'&&id==='gameboy') {
        const keys=e.layouts.at(-1).gameboyControls,body=e.renderer.scene.getObjectByName('desk-gameboy');
        check(keys.length===8&&new Set(keys.map(k=>k.code)).size===8,`${width}×${height} exposes all eight physical Game Boy controls`);
        const housing=[[-.35,0],[.35,0],[-.35,1.16],[.35,1.16]].map(([x,y])=>new THREE.Vector3(x,y,.10).applyMatrix4(body.matrixWorld).project(e.renderer.camera));
        check(housing.every(p=>Math.abs(p.x)<.96&&p.y<1-top/height*2&&p.y>-1+28/height*2),`${width}×${height} whole Game Boy housing and buttons fit instead of zooming only to LCD`);
        for(const [index,key] of keys.entries()) {
          check(key.x>=22&&key.x<=width-22&&key.y>=top&&key.y<=height-28&&key.radius>=22,`${width}×${height} ${key.code} has a visible padded physical hit target`);
          const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(key.x/width*2-1,1-key.y/height*2),e.renderer.camera);
          const first=ray.intersectObjects(e.renderer.scene.children,true).find(h=>isVisible(h.object)&&(!h.object.material.transparent||h.object.material.opacity>.5));
          check(first?.object.userData.keyCodes?.includes(key.code),`${width}×${height} ${key.code} physical geometry is not occluded`);
          const event={pointerId:100+index,pointerType:'touch',button:0,buttons:1,isPrimary:true,clientX:key.x,clientY:key.y,preventDefault(){},stopPropagation(){}};
          const before=e.physicalKeys.length;e.renderer.domElement.listeners.pointerdown(event);
          check(e.physicalKeys.length===before+1&&e.physicalKeys.at(-1)[0]===key.code&&e.physicalKeys.at(-1)[1],`${width}×${height} touching ${key.code} presses that real machine key`);
          e.renderer.domElement.listeners.pointerup(event);
          check(e.physicalKeys.at(-1)[0]===key.code&&!e.physicalKeys.at(-1)[1],`${width}×${height} releasing ${key.code} releases machine input`);
        }
        e.api.setPhysicalControlsEnabled(false);e.step(160);
        check(e.layouts.at(-1).gameboyControls.length===0,`${width}×${height} readable fallback disables hidden physical button targets`);
        e.api.setPhysicalControlsEnabled(true);e.step(160);
        const action=e.layouts.at(-1).gameboyControls.find(k=>k.code==='KeyZ');
        const press={pointerId:800,button:0,isPrimary:true,pointerType:'touch',clientX:action.x,clientY:action.y,preventDefault(){}};
        e.renderer.domElement.listeners.pointerdown(press);e.api.focusScreen('laptop');
        check(e.physicalKeys.at(-1)[0]==='KeyZ'&&!e.physicalKeys.at(-1)[1],`${width}×${height} leaving handheld releases its held physical key`);
        e.api.focusScreen('machine');e.step(160);
        const opens=e.screens.length;clickAt(handheld);
        check(e.screens.length===opens,`${width}×${height} tapping focused handheld does not restart focus or release keys`);
        const canvas=e.renderer.domElement;let empty=null;
        for(const x of [10,width-10])for(const y of [height*.4,height*.7]){canvas.listeners.pointermove({clientX:x,clientY:y});if(canvas.style.cursor==='default')empty={clientX:x,clientY:y};}
        check(!!empty,`${width}×${height} focused handheld leaves an empty background return target`);
        const tap={...empty,pointerId:900,button:0,isPrimary:true,pointerType:'touch',detail:1,preventDefault(){},stopImmediatePropagation(){}};
        const backs=e.backgrounds.length;canvas.listeners.pointerdown(tap);canvas.listeners.pointerup(tap);canvas.listeners.click(tap);
        check(e.backgrounds.length===backs+1,`${width}×${height} a true empty-background tap invokes room return`);
      }

    }
  }
  // Repeated focus/back/orientation changes preserve the same physical mapping
  // at intermediate camera positions, not just when reduced motion snaps to rest.
  e.media.matches=false;
  let frameTime=180;
  for(const [width,height] of [[390,844],[844,390],[1440,900],[320,565]]) {
    e.container.clientWidth=width;e.container.clientHeight=height;e.observer.callback();e.api.setMachine('spectrum');
    for(const focus of ['laptop','machine',null,'machine',null]) {
      e.api.focusScreen(focus);
      for(let step=0;step<5;step++) {
        e.step(frameTime+=32);
        const target=focus||'laptop',corners=e.layouts.at(-1)[target];
        if(corners.every(p=>p.z>-1&&p.z<1))checkNativeProjection(target,'spectrum',`${width}×${height} camera transition ${focus||'back'} frame ${step}`);
      }
    }
  }
  // Actual Three projection and camera tests, with deterministic pointer events.
  // No WebGL/browser input pipeline is claimed by this test.
  const canvas=e.renderer.domElement;
  const pointerEvent=(x,y,extra={})=>({pointerId:31,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:x,clientY:y,cancelable:true,preventDefault(){this.defaultPrevented=true;},...extra});
  const emit=(type,x,y,extra={})=>canvas.listeners[type](pointerEvent(x,y,extra));
  function settle(){for(let i=0;i<240;i++)e.step(frameTime+=16);}
  for(const [width,height] of [[320,565],[390,844],[844,390],[900,500],[1440,900]]) for(const id of Object.keys(screenFor)) {
    e.container.clientWidth=width;e.container.clientHeight=height;e.observer.callback();e.api.setMachine(id);e.api.focusScreen(null);settle();
    const rest=e.renderer.camera.position.clone(),restQuaternion=e.renderer.camera.quaternion.clone();
    let start=null;
    for(const y of [.4,.6,.8])for(const x of [.02,.98,.3,.7]) {
      emit('pointermove',width*x,height*y);
      if(canvas.style.cursor==='grab')start={x:width*x,y:height*y};
    }
    check(!!start,`${width}×${height} ${id} exposes empty background to drag without covering native screens`);
    // Direction is an explicit contract, not merely a bounded-motion check.
    // Dragging down looks down; dragging right looks right. Camera orbit position
    // moves oppositely because it keeps looking at the same room target.
    const restDirection=e.renderer.camera.getWorldDirection(new THREE.Vector3());
    for(const [label,dx,dy,axis,sign] of [['down',0,100,'y',-1],['up',0,-100,'y',1],['right',100,0,'x',1],['left',-100,0,'x',-1]]) {
      emit('pointerdown',start.x,start.y);emit('pointermove',start.x+dx,start.y+dy);
      for(let i=0;i<32;i++)e.step(frameTime+=16);
      const direction=e.renderer.camera.getWorldDirection(new THREE.Vector3());
      check((direction[axis]-restDirection[axis])*sign>.005,`${width}×${height} ${id} drag ${label} looks ${label}, never inverted`);
      const other=axis==='x'?'y':'x';
      check(Math.abs(direction[other]-restDirection[other])<1e-5,`${width}×${height} ${id} pure ${label} drag does not steer the other axis`);
      checkNativeProjection('laptop',id,`${width}×${height} ${id} ${label}-drag editor`);
      checkNativeProjection('machine',id,`${width}×${height} ${id} ${label}-drag vintage`);
      emit('pointerup',start.x+dx,start.y+dy);settle();
      check(rest.distanceTo(e.renderer.camera.position)<1e-5,`${width}×${height} ${id} ${label}-drag returns to its neutral pose`);
    }
    emit('pointerdown',start.x,start.y);emit('pointermove',start.x+width*10,start.y-height*10);
    for(let i=0;i<28;i++){
      e.step(frameTime+=16);
      checkNativeProjection('laptop',id,`${width}×${height} ${id} dragged editor frame ${i}`);
      checkNativeProjection('machine',id,`${width}×${height} ${id} dragged vintage frame ${i}`);
    }
    checkGlassClear(laptopScreen,`${width}×${height} ${id} positive-drag editor`);
    checkGlassClear(screenFor[id],`${width}×${height} ${id} positive-drag vintage`);
    const excursion=rest.distanceTo(e.renderer.camera.position);
    check(excursion>.02&&excursion<1.2,`${width}×${height} ${id} drag creates subtle bounded real perspective motion`);
    check(restQuaternion.angleTo(e.renderer.camera.quaternion)<.06,`${width}×${height} ${id} huge drag cannot exceed 3.5 degrees of camera tilt`);
    emit('pointermove',start.x-width*10,start.y+height*10);
    for(let i=0;i<56;i++)e.step(frameTime+=16);
    checkNativeProjection('laptop',id,`${width}×${height} ${id} opposite-drag editor`);
    checkNativeProjection('machine',id,`${width}×${height} ${id} opposite-drag vintage`);
    checkGlassClear(laptopScreen,`${width}×${height} ${id} opposite-drag editor`);
    checkGlassClear(screenFor[id],`${width}×${height} ${id} opposite-drag vintage`);
    check(restQuaternion.angleTo(e.renderer.camera.quaternion)<.06,`${width}×${height} ${id} opposite extreme remains bounded`);
    emit('pointerup',start.x-width*10,start.y+height*10);
    e.step(frameTime+=16);check(rest.distanceTo(e.renderer.camera.position)>0,`${width}×${height} ${id} release eases back instead of jumping`);
    settle();check(rest.distanceTo(e.renderer.camera.position)<1e-5,`${width}×${height} ${id} spring settles exactly at its fitted rest pose`);
    emit('pointerdown',start.x,start.y);emit('pointermove',start.x+100,start.y+100);e.step(frameTime+=32);
    for(const focus of ['laptop','machine','controls']) {
      e.api.focusScreen(focus);settle();const focused=e.renderer.camera.position.clone();let empty=null;
      for(const y of [.04,.12,.25,.5,.75,.9,.96])for(const x of [.01,.03,.97,.99]){emit('pointermove',width*x,height*y);if(canvas.style.cursor==='grab')empty={x:width*x,y:height*y};}
      check(!!empty,`${width}×${height} ${id} ${focus} leaves background accessible`);
      emit('pointerdown',empty.x,empty.y);emit('pointermove',empty.x+100,empty.y+100);for(let i=0;i<70;i++)e.step(frameTime+=16);
      check(focused.distanceTo(e.renderer.camera.position)>1e-5,`${width}×${height} ${id} ${focus} supports background-only spring drag`);
      emit('pointerup',empty.x+100,empty.y+100);settle();check(focused.distanceTo(e.renderer.camera.position)<1e-5,`${width}×${height} ${id} ${focus} spring returns to its exact close-up`);
      const active=focus==='controls'?'machine':focus,corners=e.layouts.at(-1)[active];
      if(corners.every(p=>p.z>-1&&p.z<1))checkNativeProjection(active,id,`${width}×${height} ${id} ${focus} returns DOM to matching glass`);
    }
    e.api.focusScreen(null);settle();
    const neutral=e.renderer.camera.position.clone();emit('pointerdown',start.x,start.y);emit('pointermove',start.x+100,start.y+100);e.step(frameTime+=32);
    e.media.matches=true;for(const fn of e.mediaListeners)fn();e.step(frameTime+=16);
    check(neutral.distanceTo(e.renderer.camera.position)<1e-5,`${width}×${height} ${id} reduced-motion preference immediately resets camera and active input`);
    emit('pointerdown',start.x,start.y);emit('pointermove',start.x+100,start.y+100);e.step(frameTime+=32);
    check(neutral.distanceTo(e.renderer.camera.position)<1e-5,`${width}×${height} ${id} reduced motion prevents background parallax`);
    e.media.matches=false;
  }
  check(e.layoutCount>50000&&e.layouts.length===1,'All long-running spring frames publish layouts without retaining obsolete control projections');
  const effects=environment(900,675,{reducedMotion:false}),effectScene=effects.renderer.scene;
  effects.api.triggerDecoration('mug');effects.api.triggerDecoration('ghost');const actor=effectScene.getObjectByName('jar-spirit'),puff=effectScene.getObjectByName('mug-steam-spirit'),eye=effectScene.getObjectByName('jar-ghost-eye-left');let turnMax=0,blinkMin=1.65,puffMin=Infinity,puffMax=-Infinity;
  for(let i=1;i<=60;i++){effects.step(i*100);turnMax=Math.max(turnMax,actor.rotation.y);blinkMin=Math.min(blinkMin,eye.scale.y);puffMin=Math.min(puffMin,puff.position.y);puffMax=Math.max(puffMax,puff.position.y);}
  check(turnMax>5,'Awakened ghost performs one playful full turn');check(blinkMin<.8,'Awakened ghost blinks rather than remaining a static face');check(puffMax-puffMin>.18,'Mug releases a rising little steam spirit');
  effects.api.setAmbientMotion(false);check(actor.rotation.y===0&&actor.position.y===.06&&eye.scale.y===1.65,'User motion pause removes spin bob and blink while keeping the ghost awake');effects.api.dispose();
  let geometryDisposed = 0, materialsDisposed = 0, texturesDisposed = 0;
  for (const g of geometry) g.addEventListener('dispose', () => geometryDisposed++);
  for (const m of materials) m.addEventListener('dispose', () => materialsDisposed++);
  for (const t of textures) t.addEventListener('dispose', () => texturesDisposed++);
  e.api.dispose();
  check(geometryDisposed === geometry.size, 'All attached geometry disposed');
  check(materialsDisposed === materials.size, 'All attached materials disposed');
  check(texturesDisposed === textures.size, 'All textures disposed');
  check(e.renderer.disposed && e.observer.disconnected && e.callbacks.size === 0, 'Renderer, observer and animation cleaned up');
  check(e.container.children.length === 0 && Object.keys(e.renderer.domElement.listeners).length === 0, 'Canvas and pointer handlers removed');
  const gbCount = gbContext.calls.length, nesCount = nesContext.calls.length, finalC64Count = c64Context.calls.length;
  const count = screenContext.calls.length; e.api.setFrame(frame); e.api.dispose();
  check(screenContext.calls.length === count && gbContext.calls.length === gbCount && nesContext.calls.length === nesCount && c64Context.calls.length === finalC64Count, 'Dispose is idempotent and later frames ignored');
  console.log(`Room scene: ${assertions} assertions passed (${meshes.length} real meshes, ${textures.size} textures). Renderer/DOM are doubles; no browser/GPU visual claim.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
