import * as THREE from './vendor/three.module.js';
import { createRoomPointerControls } from './room-pointer-controls.js';
import { C64_WIDTH, C64_HEIGHT } from './emulators/c64-format.mjs';
import { createLoftMaterials, roundedBoxGeometry, batchStaticLoft, batchInertHardware, buildLoftWall, buildLoftWindow, buildLoftLamp, softSpiritGeometry } from './loft-assets.js';

/** Try ordinary WebGL configurations, never browser flags or security changes. */
function createCompatibleRenderer(Renderer, compact) {
  const attempts = [
    { antialias: !compact, powerPreference: 'default' },
    { antialias: false, powerPreference: 'low-power' },
  ];
  const failures = [];
  for (const options of attempts) {
    const canvas = document.createElement('canvas');
    let reason = '';
    const creationError = event => { reason = event.statusMessage || ''; };
    canvas.addEventListener('webglcontextcreationerror', creationError);
    try {
      return { renderer: new Renderer({ canvas, alpha: false, ...options }), reduced: compact || failures.length > 0 };
    } catch (error) {
      failures.push([error?.message || String(error), reason].filter(Boolean).join(': '));
      canvas.remove();
    } finally {
      canvas.removeEventListener('webglcontextcreationerror', creationError);
    }
  }
  const error = new Error('WebGL context could not start. ' + [...new Set(failures)].join(' / '));
  error.name = 'WebGLContextError';
  throw error;
}

/** Local geometry and canvas textures only. Frame input remains owned by the caller. */
export function createRoomScene(container, { onMachine = () => {}, onDisks = () => {}, onScreen = () => {}, onWorkbench = () => {}, onLayout = () => {}, onError = () => {}, onDecoration = () => {}, onBackgroundTap = () => {}, onPhysicalKey = () => {}, initialMachine = 'dos' } = {}) {
  const compact = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const { renderer, reduced } = createCompatibleRenderer(THREE.WebGLRenderer, compact);
  const canvas = renderer.domElement, scene = new THREE.Scene();
  const materials = new Set(), textures = new Set();
  let observer = null, animation, pointerControls = null, disconnectMotion = () => {}, disconnectResize = () => {};
  try {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, reduced ? 1 : 1.7));
  renderer.shadowMap.enabled = !reduced;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);
  scene.background = new THREE.Color('#242a20');
  scene.fog = new THREE.Fog('#242a20', 15, 29);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 40);
  const target = new THREE.Vector3(0, 2.30, -.35);
  const desiredTarget = target.clone();
  const desiredPosition = new THREE.Vector3(0, 2.65, 6.8);
  camera.position.copy(desiredPosition);
  const basePosition = desiredPosition.clone(), look = new THREE.Vector2(), desiredLook = new THREE.Vector2();
  const lookOffset = new THREE.Vector3(), lookRight = new THREE.Vector3(), worldUp = new THREE.Vector3(0,1,0);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clickables = [];
  let shelfHitBounds = [];
  let focusedScreen = null, physicalControlsEnabled = true;
  const gameboyButtons = [];
  const keyMeshes = { laptop: new Map(), machine: new Map() };
  const joystickPivots=[], pressedMachineKeys=new Set();
  const physicalRows = [['Escape','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','Backspace','Delete'],['Tab','KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP','BracketLeft','BracketRight','Backslash','Enter'],['CapsLock','KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon','Quote','Enter','ArrowUp','Home'],['ShiftLeft','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period','Slash','ShiftRight','ArrowLeft','ArrowDown','ArrowRight']];
  function registerKey(object, code, kind='machine', axis='y') {
    if (!code) return; object.userData.keyCodes=[...(object.userData.keyCodes||[]),code];object.userData.keyKind=kind; const entry={object,axis,rest:object.position[axis]};
    if (!keyMeshes[kind].has(code)) keyMeshes[kind].set(code,[]); keyMeshes[kind].get(code).push(entry);
  }
  function setKey(code, down, kind='machine') { if(kind==='machine'){if(down)pressedMachineKeys.add(code);else pressedMachineKeys.delete(code);for(const pivot of joystickPivots){pivot.rotation.x=(Number(pressedMachineKeys.has('ArrowDown'))-Number(pressedMachineKeys.has('ArrowUp')))*.18;pivot.rotation.z=(Number(pressedMachineKeys.has('ArrowLeft'))-Number(pressedMachineKeys.has('ArrowRight')))*.18;}} for(const key of keyMeshes[kind]?.get(code)||[]) {const active=key.object.userData.pressedKeys||=new Set();if(down)active.add(code);else active.delete(code);key.object.position[key.axis]=key.rest-(active.size ? .016 : 0);} }
  function releaseKeys() { for(const code of [...pressedMachineKeys])setKey(code,false); for(const kind of Object.keys(keyMeshes)) for(const code of keyMeshes[kind].keys()) setKey(code,false,kind); }
  let ambientMotion=true,decorationTime=0;
  const decorationState={mug:false,ghost:false},decorationAge={mug:0,ghost:0};
  let disposed = false, overview = false, machine = 'dos', lastTime = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const materialCache = new Map();
  const mat = (color, extra = {}) => {
    const cacheable=Object.values(extra).every(value=>typeof value!=='object');
    const key=cacheable?color+JSON.stringify(extra):null;
    if(key&&materialCache.has(key))return materialCache.get(key);
    const m=new THREE.MeshStandardMaterial({color,roughness:.77,...extra});materials.add(m);
    if(key)materialCache.set(key,m);return m;
  };
  const loftMaterials = createLoftMaterials(materials, textures);
  scene.environment = loftMaterials.environment;
  const wood = loftMaterials.oak, edgeWood = loftMaterials.darkOak;
  const beige = loftMaterials.plastic, keyMat = mat('#b4b09b', {roughness:.58});
  const black = mat('#232523', {roughness:.64});
  const brass = loftMaterials.brass, paper = loftMaterials.paper;
  const mesh = (geo, material, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const box = (w, h, d, x, y, z, material, parent = scene) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);
  const cylinder = (r, h, x, y, z, material, parent = scene, r2 = r) => mesh(new THREE.CylinderGeometry(r, r2, h, 32), material, x, y, z, parent);
  const roundBox = (w, h, d, x, y, z, material, parent = scene, r = .025) => mesh(roundedBoxGeometry(w, h, d, r), material, x, y, z, parent);
  function label(text, w, h, x, y, z, parent = scene, color = '#d4cfb1', bg = '#29352a') {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const ctx = c.getContext('2d'); ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '42px Georgia, serif'; ctx.fillText(text, 256, 48, 480);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; textures.add(t);
    const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); materials.add(m);
    const p = mesh(new THREE.PlaneGeometry(w, h), m, x, y, z, parent); p.castShadow = false; return p;
  }
  function interactive(object, callback) {
    // A second tap on already focused hardware must not release held play keys.
    object.userData.action = callback===onScreen ? () => {if(focusedScreen!=='machine')onScreen();}
      : callback===onWorkbench ? () => {if(focusedScreen!=='laptop')onWorkbench();} : callback;
    clickables.push(object);
  }
  // Original ghost line art and soft contact textures, mapped onto genuine geometry.
  function proceduralInk(kind) {
    const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(128,128);
    const inside=(u,v)=>{const x=(u-.5)/.27;return Math.abs(x)<1&&v>.43-.29*Math.sqrt(1-x*x)&&v<.79+.045*Math.cos((u-.23)/.54*Math.PI*6);};
    for(let y=0;y<128;y++)for(let x=0;x<128;x++) {
      const u=x/127,v=y/127,index=(y*128+x)*4;let alpha=0;
      if(kind==='shadow')alpha=120*Math.max(0,1-((u-.5)/.5)**2-((v-.5)/.5)**2)**2;
      else {
        const fill=inside(u,v),edge=fill&&[[.013,0],[-.013,0],[0,.013],[0,-.013]].some(([dx,dy])=>!inside(u+dx,v+dy));
        const eyes=(((u-.44)/.025)**2+((v-.43)/.055)**2<1)||(((u-.56)/.025)**2+((v-.43)/.055)**2<1);
        alpha=edge||eyes?235:0;
      }
      pixels.data[index]=kind==='shadow'?28:77;pixels.data[index+1]=kind==='shadow'?20:64;pixels.data[index+2]=kind==='shadow'?12:43;pixels.data[index+3]=alpha;
    }
    ctx.putImageData(pixels,0,0);const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;textures.add(map);return map;
  }
  const contactMaterial=new THREE.MeshBasicMaterial({map:proceduralInk('shadow'),transparent:true,depthWrite:false,toneMapped:false});materials.add(contactMaterial);
  const contact=(parent,width,depth,x,y,z)=>{const value=mesh(new THREE.PlaneGeometry(width,depth),contactMaterial,x,y,z,parent);value.rotation.x=-Math.PI/2;value.castShadow=value.receiveShadow=false;value.name='contact-shadow';return value;};
  // Restoration Loft: front-facing workbench, cool rain at left, warm task light.
  // Inert room dressing is batched later; functional hardware stays independently owned.
  const loft = new THREE.Group(); loft.name = 'restoration-loft-architecture'; scene.add(loft);
  const oakLight = mat('#d8ac77', {map:wood.map,roughness:.7});
  const oakDark = mat('#9b6b42', {map:wood.map,roughness:.8});
  buildLoftWall({root:loft,box,mat,materials,textures});
  box(9.6, .16, .11, 0, .48, -1.59, edgeWood, loft);
  box(9.6, .055, .12, 0, .59, -1.58, wood, loft);
  for (let i = 0; i < 21; i++) box(.36, .05, 7, -3.8 + i * .38, .01, .6, i%3?edgeWood:oakDark, loft);
  const segment = (from, to, radius, material, parent=loft) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a), m = a.add(b).multiplyScalar(.5);
    const value = cylinder(radius, d.length(), m.x, m.y, m.z, material, parent);
    value.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), d.normalize()); return value;
  };
  const beam = (from, to, width, depth, parent=loft) => {
    const a=new THREE.Vector3(...from), b=new THREE.Vector3(...to), d=b.clone().sub(a), c=a.add(b).multiplyScalar(.5);
    const object=box(width,d.length(),depth,c.x,c.y,c.z,edgeWood,parent);
    object.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());return object;
  };
  const rafters=new THREE.Group();rafters.name='attic-rafters';scene.add(rafters);
  beam([-4.6,3.15,-1.4],[-1.25,5.35,-1.4],.29,.48,rafters);
  beam([-4.35,3.35,.1],[-1.05,5.55,.1],.23,.42,rafters);
  box(9,.22,.38,0,5.25,-1.55,edgeWood,rafters);
  // Deep timber desk with separate planks and rubbed front edge, rather than a flat slab.
  box(7.45,.21,2.95,0,.80,.02,edgeWood,loft);
  for(let i=0;i<9;i++){const plank=roundBox(7.44,.095,.318,0,.936,-1.29+i*.327,[wood,oakLight,wood,oakDark][i%4],loft,.014),uv=plank.geometry.attributes.uv;for(let v=0;v<uv.count;v++)uv.setXY(v,uv.getX(v)+i*.137,uv.getY(v)+i*.217);}
  roundBox(7.51,.105,.11,0,.91,1.51,oakLight,loft,.016);
  for(const x of [-3.28,3.28]) for(const z of [-1.1,1.16]) box(.22,.8,.22,x,.39,z,edgeWood,loft);
  for(const x of [-2.3,2.3]) {
    box(1.72,.28,.12,x,.64,1.43,wood,loft);
    for(const dx of [-.16,.16]) cylinder(.027,.026,x+dx,.65,1.51,brass,loft).rotation.x=Math.PI/2;
    box(.34,.035,.035,x,.65,1.54,brass,loft);
  }
  // Foreground scratches are actual restrained, deterministic geometry.
  for(let i=0;i<36;i++) {
    const scratch=box(.08+(i%5)*.035,.0015,.004,-3.4+(i*.731)%6.8,.986,1.02+(i*.127)% .41,oakDark,loft);
    scratch.rotation.y=(i%7-.3)*.1;
  }
  // Original layered exterior and rain glazing, kept outside the interactive hardware.
  const rainWindow=buildLoftWindow({root:loft,mesh,box,roundBox,mat,wood,edgeWood,materials,textures,reduced,animated:true});
  // Every live machine owns an aspect-correct native framebuffer surface.
  const mainComputer = new THREE.Group(); mainComputer.name='vintage-workstation';mainComputer.position.set(1.60, .99, -.45); mainComputer.scale.setScalar(2.0); scene.add(mainComputer);
  const caseMat = loftMaterials.plastic.clone(); materials.add(caseMat);
  const pcBase = new THREE.Group(); pcBase.name = 'pc-system-unit'; mainComputer.add(pcBase);
  roundBox(1.21, .21, .73, 0, .105, 0, caseMat, pcBase, .025);
  box(.45, .028, .015, .25, .14, .374, black, pcBase);
  box(.42, .025, .015, .25, .075, .374, black, pcBase);
  const crt = new THREE.Group(); crt.name = 'shared-crt'; mainComputer.add(crt);
  cylinder(.16, .09, 0, .25, -.04, black, crt);
  const monitorFoot=roundBox(.66,.09,.48,0,.165,-.04,caseMat,crt,.025);monitorFoot.name='crt-restoration-foot';monitorFoot.visible=false;
  roundBox(1.15, .89, .64, 0, .72, -.07, caseMat, crt, .07);
  roundBox(1.02, .76, .08, 0, .75, .269, mat('#796b54', {roughness:.48}), crt, .022);
  roundBox(.92, .64, .066, 0, .78, .296, black, crt, .021);
  for(let i=0;i<20;i++)box(.007,.045,.008,.10+i*.017,.321,.263,black,crt);
  cylinder(.024, .018, -.44, .322, .264, brass, crt).rotation.x = Math.PI / 2;
  const led = mat('#8ea66c', { emissive: '#6c9551', emissiveIntensity: .6 });
  box(.018, .014, .012, -.35, .322, .264, led, crt);
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 640; screenCanvas.height = 400;
  const screenContext = screenCanvas.getContext('2d', { alpha: false });
  const screenTexture = new THREE.CanvasTexture(screenCanvas); screenTexture.colorSpace = THREE.SRGBColorSpace;
  screenTexture.minFilter = THREE.NearestFilter; screenTexture.magFilter = THREE.NearestFilter; textures.add(screenTexture);
  const screenMaterial = new THREE.MeshBasicMaterial({ map: screenTexture, toneMapped:false }); materials.add(screenMaterial);
  const screen = mesh(new THREE.PlaneGeometry(.85, .85 * 400 / 640), screenMaterial, 0, .78, .337, crt);
  screen.castShadow = false; interactive(screen, onScreen);
  // NES shares the physical CRT, but not DOS's framebuffer or aspect ratio.
  const nesCanvas = document.createElement('canvas'); nesCanvas.width = 256; nesCanvas.height = 240;
  const nesContext = nesCanvas.getContext('2d', { alpha: false });
  const nesTexture = new THREE.CanvasTexture(nesCanvas); nesTexture.colorSpace = THREE.SRGBColorSpace;
  nesTexture.minFilter = THREE.NearestFilter; nesTexture.magFilter = THREE.NearestFilter; textures.add(nesTexture);
  const nesMaterial = new THREE.MeshBasicMaterial({ map: nesTexture, toneMapped:false }); materials.add(nesMaterial);
  const nesScreen = mesh(new THREE.PlaneGeometry(.62, .62 * 240 / 256), nesMaterial, 0, .78, .337, crt);
  nesScreen.castShadow = false; nesScreen.visible = false; interactive(nesScreen, onScreen);
  // PAL C64 output includes the core's visible border; never crop to 320×200.
  const c64Canvas = document.createElement('canvas'); c64Canvas.width = C64_WIDTH; c64Canvas.height = C64_HEIGHT;
  const c64Context = c64Canvas.getContext('2d', { alpha: false });
  const c64Texture = new THREE.CanvasTexture(c64Canvas); c64Texture.colorSpace = THREE.SRGBColorSpace;
  c64Texture.minFilter = THREE.NearestFilter; c64Texture.magFilter = THREE.NearestFilter; textures.add(c64Texture);
  const c64Material = new THREE.MeshBasicMaterial({ map: c64Texture, toneMapped:false }); materials.add(c64Material);
  const c64Screen = mesh(new THREE.PlaneGeometry(.85, .85 * C64_HEIGHT / C64_WIDTH), c64Material, 0, .78, .337, crt);
  c64Screen.name = 'c64-native-display'; c64Screen.castShadow = false; c64Screen.visible = false; interactive(c64Screen, onScreen);
  const brand = label('PERSONAL COMPUTER / 01', .56, .044, 0, .32, .369, mainComputer, '#34392e', '#c6bb98'); brand.userData.dynamic=true;
  // Shared legend atlases keep readable keycaps to one draw call per moving key.
  const keyNames = ['',...new Set(physicalRows.flat()),'Space','F1','F3','F5','F7'];
  const keyShort = code => ({Escape:'ESC',Backspace:'BACK',Delete:'DEL',CapsLock:'CAPS',ShiftLeft:'SHIFT',ShiftRight:'SHIFT',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Minus:'−',Equal:'=',Enter:'RETURN',Tab:'TAB',Home:'HOME',Space:''}[code] ?? code.replace(/^(Key|Digit)/,''));
  function keyAtlas(dark) {
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
    const ctx=canvas.getContext('2d');ctx.fillStyle=dark==='mid'?'#aeb09c':dark?'#48443b':'#cbc4ad';ctx.fillRect(0,0,1024,512);
    ctx.fillStyle=dark==='mid'?'#3c4338':dark?'#e7ddc5':'#484337';ctx.font='bold 17px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    keyNames.forEach((code,i)=>ctx.fillText(keyShort(code),(i%16)*64+32,Math.floor(i/16)*64+25,56));
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;textures.add(map);
    const material=new THREE.MeshStandardMaterial({color:'#ffffff',map,roughness:.6});materials.add(material);return material;
  }
  const paleKeycap=keyAtlas(false),darkKeycap=keyAtlas(true),mutedKeycap=keyAtlas('mid');
  function keycap(w,h,d,x,y,z,code,dark,parent) {
    const geometry=roundedBoxGeometry(w,h,d,.006),uv=geometry.attributes.uv,positions=geometry.attributes.position,normals=geometry.attributes.normal;
    const index=Math.max(0,keyNames.indexOf(code)),col=index%16,row=Math.floor(index/16);
    for(let i=0;i<uv.count;i++) {
      if(normals.getY(i)>.55)uv.setXY(i,(col+Math.max(.02,Math.min(.98,positions.getX(i)/w+.5)))/16,1-(row+Math.max(.02,Math.min(.98,positions.getZ(i)/d+.5)))/8);
      else uv.setXY(i,.01/16,1-.02/8);
    }
    return mesh(geometry,dark==='mid'?mutedKeycap:dark?darkKeycap:paleKeycap,x,y,z,parent);
  }
  function keyboard(parent, x, y, z, scale = 1, style = beige, kind = 'machine', keyStyle = 'restored') {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(scale); parent.add(g);
    roundBox(1.26, .075, .43, 0, 0, 0, style, g, .018);
    for(let row=0;row<4;row++) {
      const codes=physicalRows[row],units=codes.map(code=>({Tab:1.4,CapsLock:1.7,ShiftLeft:1.9,ShiftRight:1.5,Backspace:1.6,Enter:1.4}[code]||1));
      const unit=(1.14-(codes.length-1)*.008)/units.reduce((a,b)=>a+b,0);let cursor=-.57;
      codes.forEach((code,col)=>{const width=units[col]*unit,modifier=['Escape','Tab','CapsLock','ShiftLeft','ShiftRight','Backspace','Enter','Delete'].includes(code);const key=keycap(width,.028,.061,cursor+width/2,.047,-.15+row*.079,code,keyStyle==='atari'?true:modifier?'mid':false,g);cursor+=width+.008;if(parent===scene)registerKey(key,code,kind);});
    }
    for(const [x,code] of [[-.50,'ControlLeft'],[-.38,'AltLeft'],[.33,'AltRight'],[.47,'ControlRight']]) {const key=keycap(.095,.028,.053,x,.047,.171,'',keyStyle==='atari'?true:'mid',g);if(parent===scene)registerKey(key,code,kind);}
    const space=keycap(.5, .025, .053, -.05, .047, .171,'Space',keyStyle==='atari',g); if(parent===scene)registerKey(space,'Space',kind);
    return g;
  }
  const breadbinPlastic = mat('#b4a385'), breadbinKeys = mat('#494039'), breadbinLegend = mat('#d9cfb2');
  function breadbin(parent, scale = 1) {
    const g = new THREE.Group(); g.scale.setScalar(scale); parent.add(g);
    // Bevelled low, wide housing with rounded corners: the original breadbin silhouette.
    const w = 1.43, d = .57, r = .07, shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -d / 2); shape.lineTo(w / 2 - r, -d / 2);
    shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    shape.lineTo(w / 2, d / 2 - r); shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    shape.lineTo(-w / 2 + r, d / 2); shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    shape.lineTo(-w / 2, -d / 2 + r); shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    const shell = mesh(new THREE.ExtrudeGeometry(shape, {depth:.105, bevelEnabled:true, bevelSegments:3, steps:1, bevelSize:.025, bevelThickness:.025}), breadbinPlastic, 0, .025, 0, g);
    shell.rotation.x = -Math.PI / 2; shell.name = 'breadbin-rounded-shell';
    box(1.23, .012, .365, -.045, .146, .045, black, g);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 13; col++) {
      const key = keycap(.077, .027, .069, -.58 + col * .087 + (row % 2) * .009, .166, -.095 + row * .079,physicalRows[row][col],true,g);
      key.name = parent===scene?'c64-key':''; if(parent===scene){registerKey(key,physicalRows[row][col]);if(row===3&&col===11){registerKey(key,'ArrowUp');registerKey(key,'ArrowDown');}if(row===3&&col===12)registerKey(key,'ArrowRight');}

    }
    for (let row = 0; row < 4; row++) {
      const key = keycap(.09,.028,.069,.615,.166,-.095+row*.079,['F1','F3','F5','F7'][row],true,g);key.name='c64-function-key';if(parent===scene)registerKey(key,['F1','F3','F5','F7'][row]);
    }
    const space=keycap(.60,.027,.055,-.06,.166,.225,'Space',true,g); space.name = 'c64-spacebar'; if(parent===scene)registerKey(space,'Space');
    for (const x of [-.53, -.40, .40, .52]) box(.09, .027, .055, x, .166, .225, breadbinKeys, g);
    const badge = label('commodore 64', .41, .041, -.38, .161, -.225, g, '#e5dec6', '#544b3c'); badge.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 4; i++) box(.014, .004, .035, -.615 + i * .018, .163, -.224, mat(['#bc3a32','#ca7f36','#d6b652','#839a70'][i]), g);
    for (let i = 0; i < 18; i++) box(.009, .005, .053, -.09 + i * .029, .159, -.224, black, g);
    box(.028, .009, .019, .60, .163, -.22, mat('#af3b2c', {emissive:'#6f1e17', emissiveIntensity:.35}), g);
    return g;
  }
  // Distinct Atari 800 hardware; runtime availability is still owned by the catalog.
  function atari800Computer(parent, scale=1, live=false) {
    const g=new THREE.Group();g.scale.setScalar(scale);parent.add(g);
    const shell=mat('#c8b58f',{roughness:.67}),trim=mat('#776544',{roughness:.71});
    roundBox(1.48,.13,.76,0,.065,0,shell,g,.035);
    roundBox(1.48,.20,.32,0,.195,-.22,shell,g,.035);
    box(1.37,.018,.025,0,.13,.378,trim,g);
    const keys=keyboard(live?scene:g,0,.155,.115,1.0,shell,'machine','atari');g.add(keys);
    for(const x of [-.30,.03]) {
      roundBox(.28,.012,.15,x,.303,-.225,trim,g,.003);
      box(.21,.014,.023,x,.311,-.225,black,g);
    }
    for(let i=0;i<13;i++)box(.010,.005,.10,-.60+i*.047,.302,-.30,black,g);
    for(let i=0;i<4;i++)keycap(.075,.025,.062,.42+i*.078,.293,-.15,'',i===3?'mid':false,g);
    label('ATARI 800',.37,.042,-.38,.085,.388,g,'#403726','#c8b58f');
    return g;
  }
  const deskAtari800=atari800Computer(scene,1.45,true);deskAtari800.name='atari800-keyboard';deskAtari800.position.set(1.60,.99,.78);deskAtari800.rotation.y=-.035;deskAtari800.visible=false;interactive(deskAtari800,onScreen);
  const deskC64 = breadbin(scene); deskC64.name = 'c64-breadbin'; deskC64.position.set(1.60, 1.005, .78); deskC64.scale.setScalar(1.52); deskC64.rotation.y = -.035; deskC64.visible = false;
  const handheldCase = mat('#c4c3b7');
  const handheldBezel = mat('#58565e');
  const buttonRed = mat('#822547');
  const lcd = mat('#93a65f');
  // Front-facing portrait shell, inset LCD, cross pad, A/B and Start/Select.
  function handheld(parent, scale = 1, liveMaterial = null) {
    const g = new THREE.Group(); g.scale.setScalar(scale); parent.add(g);
    roundBox(.7, 1.16, .17, 0, .58, 0, handheldCase, g, .042);
    roundBox(.6, .51, .032, 0, .85, .095, handheldBezel, g, .008);
    const display = mesh(new THREE.PlaneGeometry(.43, .43 * 144 / 160), liveMaterial || lcd, .025, .85, .115, g);
    display.castShadow = false;
    const vertical=box(.065, .23, .045, -.19, .38, .108, black, g); if(liveMaterial){registerKey(vertical,'ArrowUp','machine','z');registerKey(vertical,'ArrowDown','machine','z');for(const [code,y] of [['ArrowUp',.082],['ArrowDown',-.082]])gameboyButtons.push({object:vertical,code,point:new THREE.Vector3(0,y,.025),size:.04});}
    const horizontal=box(.23, .065, .046, -.19, .38, .109, black, g); if(liveMaterial){registerKey(horizontal,'ArrowLeft','machine','z');registerKey(horizontal,'ArrowRight','machine','z');for(const [code,x] of [['ArrowLeft',-.082],['ArrowRight',.082]])gameboyButtons.push({object:horizontal,code,point:new THREE.Vector3(x,0,.025),size:.04});}
    for (const [x, y, code] of [[.15, .34,'KeyX'], [.27, .4,'KeyZ']]) {const button=cylinder(.047,.032,x,y,.116,buttonRed,g);button.rotation.x=Math.PI/2;if(liveMaterial){registerKey(button,code,'machine','z');gameboyButtons.push({object:button,code,point:new THREE.Vector3(0,.018,0),size:.05});}}
    for (const x of [-.065, .065]) { const button = box(.09, .025, .026, x, .19, .103, handheldBezel, g); button.rotation.z = .25; if(liveMaterial){const code=x<0?'ShiftRight':'Enter';registerKey(button,code,'machine','z');gameboyButtons.push({object:button,code,point:new THREE.Vector3(0,0,.016),size:.05});} }
    for (let i = 0; i < 5; i++) { const vent = box(.012, .11, .008, .14 + i * .035, .12, .09, handheldBezel, g); vent.rotation.z = .3; }
    label('GAME BOY', .28, .042, -.1, .56, .091, g, '#242746', '#c4c3b7');
    return { group: g, display };
  }
  const gbCanvas = document.createElement('canvas'); gbCanvas.width = 160; gbCanvas.height = 144;
  const gbContext = gbCanvas.getContext('2d', { alpha: false });
  const gbTexture = new THREE.CanvasTexture(gbCanvas); gbTexture.colorSpace = THREE.SRGBColorSpace;
  gbTexture.minFilter = THREE.NearestFilter; gbTexture.magFilter = THREE.NearestFilter; textures.add(gbTexture);
  const gbMaterial = new THREE.MeshBasicMaterial({ map: gbTexture, toneMapped:false }); materials.add(gbMaterial);
  const deskHandheld = handheld(scene, 1.8, gbMaterial);
  deskHandheld.group.name='desk-gameboy';deskHandheld.group.position.set(1.38, 1.01, -.08);
  deskHandheld.group.rotation.x = -.04;
  deskHandheld.group.visible = false;
  interactive(deskHandheld.display, onScreen);
  // Original front-loading console silhouette with a separate wired controller.
  const consoleGrey = mat('#b9bab6'), consoleDark = mat('#5d6060'), consoleRed = mat('#b93530');
  function nesConsole(parent, scale = 1) {
    const g = new THREE.Group(); g.scale.setScalar(scale); parent.add(g);
    box(.76, .16, .54, 0, .08, 0, consoleDark, g);
    box(.76, .1, .54, 0, .21, 0, consoleGrey, g);
    box(.47, .067, .02, -.1, .21, .28, consoleGrey, g);
    box(.23, .1, .014, .22, .21, .282, black, g);
    for (let i = 0; i < 7; i++) box(.012, .006, .34, .13 + i * .025, .264, -.06, black, g);
    for (const x of [-.25, -.13]) box(.08, .025, .018, x, .055, .28, black, g);
    box(.014, .013, .018, -.31, .055, .28, consoleRed, g);
    label('ENTERTAINMENT SYSTEM', .38, .032, -.12, .126, .278, g, '#a4312e', '#b9bab6');
    return g;
  }
  function nesController(parent) {
    const liveKey=(object,code)=>{if(parent===deskNes)registerKey(object,code);};
    const g = new THREE.Group(); parent.add(g);
    box(.64, .065, .26, 0, .0325, 0, consoleGrey, g);
    box(.59, .012, .215, 0, .07, 0, consoleDark, g);
    const vertical=box(.055,.018,.15,-.19,.085,0,black,g);liveKey(vertical,'ArrowUp');liveKey(vertical,'ArrowDown');
    const horizontal=box(.15,.018,.055,-.19,.086,0,black,g);liveKey(horizontal,'ArrowLeft');liveKey(horizontal,'ArrowRight');
    for(const x of [.14,.25])liveKey(cylinder(.038,.025,x,.088,.035,consoleRed,g),x===.14?'KeyX':'KeyZ');
    for(const x of [-.04,.045])liveKey(box(.055,.015,.025,x,.084,.045,black,g),x<0?'ShiftRight':'Enter');
    return g;
  }
  const deskNes = new THREE.Group(); deskNes.name = 'nes-console-and-controller'; scene.add(deskNes); deskNes.visible = false;
  const consoleBody = nesConsole(deskNes); consoleBody.name = 'nes-console'; consoleBody.position.set(2.65, 1.0, .37); consoleBody.rotation.y=-.18;
  const controllerBody = nesController(deskNes); controllerBody.name = 'nes-controller'; controllerBody.position.set(1.35, 1.01, .85); controllerBody.scale.setScalar(1.6); controllerBody.rotation.y = -.09;
  // A genuine curved controller cord follows the responsive physical hardware.
  function nesCableGeometry() {
    const from=controllerBody.position.clone().add(new THREE.Vector3(0,.02,-.17)),to=consoleBody.position.clone().add(new THREE.Vector3(0,.02,.28));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from,from.clone().add(new THREE.Vector3(.28,0,-.16)),to.clone().add(new THREE.Vector3(-.24,0,.12)),to]),20,.008,6,false);
  }
  const nesCable=mesh(nesCableGeometry(),black,0,0,0,deskNes);nesCable.name='nes-controller-cable';
  function updateNesCable(){const next=nesCableGeometry();for(const name of ['position','normal','uv']){nesCable.geometry.attributes[name].array.set(next.attributes[name].array);nesCable.geometry.attributes[name].needsUpdate=true;}nesCable.geometry.computeBoundingSphere();nesCable.geometry.computeBoundingBox();next.dispose();}
  const mainKeyboard = keyboard(scene, 1.50, 1.035, .85, 1.65);
  mainKeyboard.name='dos-keyboard';mainKeyboard.rotation.y = -.045;
  // The editor is a real monitor plane. The UI layer projects editable native DOM here.
  // The historical "laptop" API name remains stable for the surface controller.
  const laptop = new THREE.Group(); laptop.name='editor-monitor';laptop.position.set(-1.45,.99,-.12);scene.add(laptop);
  const metal=mat('#383d39',{metalness:.68,roughness:.36});
  roundBox(.73,.055,.44,0,.035,.10,metal,laptop,.015);
  roundBox(.16,.35,.12,0,.21,-.045,metal,laptop,.02);
  roundBox(3.03,1.92,.10,0,1.29,0,metal,laptop,.028);
  roundBox(2.94,1.83,.022,0,1.29,.058,brass,laptop,.007);
  const laptopScreen=mesh(new THREE.PlaneGeometry(2.86,1.73888),black,0,1.29,.073,laptop);
  laptopScreen.name='interactive-laptop-screen';laptopScreen.castShadow=false;
  label('SECOND LIFE',.31,.033,0,.345,.064,laptop,'#c8bc9f','#383d39');
  const editorKeyboard=keyboard(scene,-1.50,1.035,.86,1.92,beige,'laptop');editorKeyboard.name='editor-keyboard';editorKeyboard.rotation.y=.018;
  interactive(laptop,onWorkbench);interactive(editorKeyboard,onWorkbench);
  interactive(mainComputer,onScreen);interactive(mainKeyboard,onScreen);interactive(deskC64,onScreen);interactive(deskHandheld.group,onScreen);
  // Shelf sits above both screens; its labels remain direct interaction targets.
  const archiveShelf=new THREE.Group();archiveShelf.name='desktop-archive-shelf';scene.add(archiveShelf);
  roundBox(7.38,.15,.83,.05,3.69,-1.18,wood,archiveShelf,.025);
  roundBox(7.47,.065,.09,.05,3.68,-.735,oakLight,archiveShelf,.015);
  for(const x of [-2.4,2.4]) {
    box(.055,.43,.055,x,3.43,-1.59,brass,archiveShelf);
    box(.055,.055,.57,x,3.49,-1.33,brass,archiveShelf);
    segment([x,3.25,-1.57],[x,3.49,-1.03],.024,brass,archiveShelf);
  }
  // Native 160x192 Atari pixels displayed at a 4:3 television aspect ratio.
  const atariCanvas = document.createElement('canvas'); atariCanvas.width = 160; atariCanvas.height = 192;
  const atariContext = atariCanvas.getContext('2d', {alpha:false});
  const atariTexture = new THREE.CanvasTexture(atariCanvas); atariTexture.colorSpace = THREE.SRGBColorSpace;
  atariTexture.minFilter = THREE.NearestFilter; atariTexture.magFilter = THREE.NearestFilter; textures.add(atariTexture);
  const atariMaterial = new THREE.MeshBasicMaterial({map:atariTexture,toneMapped:false}); materials.add(atariMaterial);
  const atariScreen = mesh(new THREE.PlaneGeometry(.8,.6),atariMaterial,0,.78,.337,crt);
  atariScreen.name = 'atari2600-native-display'; atariScreen.castShadow = false; atariScreen.visible = false; interactive(atariScreen,onScreen);
  function atariConsole(parent, scale=1) {
    const g = new THREE.Group(); parent.add(g); g.scale.setScalar(scale);
    box(.92,.17,.53,0,.1,0,black,g); box(.92,.10,.035,0,.08,.28,wood,g);
    box(.62,.025,.11,0,.202,-.08,black,g);
    for (let i=0;i<15;i++) box(.018,.009,.24,-.39+i*.055,.19,.06,edgeWood,g);
    for(const x of [-.36,-.25,.25,.36]){const toggle=box(.025,.045,.045,x,.21,-.17,brass,g);if(parent===deskAtari&&x>.2)registerKey(toggle,x===.36?'Enter':'ShiftRight');}
    box(.21,.15,.055,0,.26,-.09,black,g);
    label('ATARI 2600',.38,.045,0,.08,.300,g,'#d7c29c','#49331e');
    return g;
  }
  function atariJoystick(parent) {
    const g = new THREE.Group(); parent.add(g);
    box(.30,.075,.30,0,.04,0,black,g); const pivot=new THREE.Group();pivot.position.y=.08;g.add(pivot);if(parent===deskAtari)joystickPivots.push(pivot);cylinder(.035,.20,0,.09,0,black,pivot);cylinder(.07,.055,0,.21,0,black,pivot);
    const fire=cylinder(.035,.018,-.09,.09,-.09,mat('#ad3527'),g);if(parent===deskAtari)registerKey(fire,'Space'); return g;
  }
  const deskAtari = new THREE.Group(); deskAtari.name='atari2600-console-and-joystick'; scene.add(deskAtari); deskAtari.visible=false;
  const atariBody=atariConsole(deskAtari); atariBody.position.set(2.54,1.0,.24);atariBody.rotation.y=-.11;
  const atariStick=atariJoystick(deskAtari); atariStick.position.set(1.40,1.0,.86);atariStick.scale.setScalar(1.6);

  // Original low-poly 48K rubber-key Spectrum; no branded artwork or ROM assets.
  function spectrumKeyboard(parent, scale = 1, live = false) {
    const g = new THREE.Group(); parent.add(g); g.scale.setScalar(scale);
    const charcoal = mat('#222329'), rubber = mat('#3c3d43');
    roundBox(.92,.065,.56,0,.04,0,charcoal,g,.018);
    const rows=[['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0'],['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP'],['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Enter'],['ShiftLeft','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','ShiftRight','Space']];
    const arrows={Digit5:'ArrowLeft',Digit6:'ArrowDown',Digit7:'ArrowUp',Digit8:'ArrowRight'};
    for(let row=0;row<4;row++)for(let col=0;col<10;col++) {
      const code=rows[row][col],key=keycap(.067,.024,.065,-.373+col*.083,.082,-.14+row*.085,code,true,g);
      if(live){registerKey(key,code);if(arrows[code])registerKey(key,arrows[code]);}
    }
    ['#df3042','#e9ba3a','#36a861','#4682d6'].forEach((color,i)=>box(.018,.006,.14,.345+i*.022,.078,.19,mat(color),g));
    return g;
  }
  const deskSpectrum=spectrumKeyboard(scene,1.8,true);deskSpectrum.name='spectrum-48k-keyboard';deskSpectrum.position.set(1.50,1.005,.78);deskSpectrum.rotation.y=-.035;deskSpectrum.visible=false;interactive(deskSpectrum,onScreen);
  const spectrumCanvas=document.createElement('canvas');spectrumCanvas.width=320;spectrumCanvas.height=240;
  const spectrumContext=spectrumCanvas.getContext('2d',{alpha:false});
  const spectrumTexture=new THREE.CanvasTexture(spectrumCanvas);spectrumTexture.colorSpace=THREE.SRGBColorSpace;spectrumTexture.minFilter=THREE.NearestFilter;spectrumTexture.magFilter=THREE.NearestFilter;textures.add(spectrumTexture);
  const spectrumMaterial=new THREE.MeshBasicMaterial({map:spectrumTexture,toneMapped:false});materials.add(spectrumMaterial);
  const spectrumScreen=mesh(new THREE.PlaneGeometry(.8,.6),spectrumMaterial,0,.78,.337,crt);spectrumScreen.name='spectrum-native-display';spectrumScreen.castShadow=false;spectrumScreen.visible=false;interactive(spectrumScreen,onScreen);
  const shelfMachines = {};
  const atari800Canvas=document.createElement('canvas');atari800Canvas.width=384;atari800Canvas.height=240;
  const atari800Context=atari800Canvas.getContext('2d',{alpha:false});
  const atari800Texture=new THREE.CanvasTexture(atari800Canvas);atari800Texture.colorSpace=THREE.SRGBColorSpace;atari800Texture.minFilter=THREE.NearestFilter;atari800Texture.magFilter=THREE.NearestFilter;textures.add(atari800Texture);
  const atari800Material=new THREE.MeshBasicMaterial({map:atari800Texture,toneMapped:false});materials.add(atari800Material);
  const atari800Screen=mesh(new THREE.PlaneGeometry(.8,.6),atari800Material,0,.78,.337,crt);atari800Screen.name='atari800-native-display';atari800Screen.castShadow=false;atari800Screen.visible=false;interactive(atari800Screen,onScreen);

  const specs = [{id:'dos',x:-2.60,text:'IBM PC'},{id:'c64',x:-1.75,text:'COMMODORE 64'},{id:'atari',x:-.90,text:'ATARI 800'},{id:'gameboy',x:0,text:'GAME BOY'},{id:'nes',x:.90,text:'NES'},{id:'atari2600',x:1.80,text:'ATARI 2600'},{id:'spectrum',x:2.70,text:'ZX SPECTRUM'}];
  for (const spec of specs) {
    const g = new THREE.Group(); g.position.set(spec.x, 3.78, -1.10); g.scale.setScalar(.96); scene.add(g); shelfMachines[spec.id] = g; g.userData.machineId = spec.id;
    const miniMat = mat(spec.id === 'atari' ? '#bbaa88' : spec.id === 'c64' ? '#a69675' : '#cac2a7');
    if (spec.id === 'dos') {
      roundBox(.7,.12,.39,0,.06,0,miniMat,g,.012);roundBox(.51,.60,.35,0,.43,-.06,miniMat,g,.035);
      roundBox(.41,.34,.018,0,.49,.122,black,g,.005);label('PC',.28,.095,0,.49,.134,g,'#a2b68a');box(.26,.014,.012,0,.24,.123,black,g);
      keyboard(g, 0, .03, .29, .48, miniMat);
    } else if (spec.id === 'spectrum') {
      spectrumKeyboard(g,.96);
    } else if (spec.id === 'atari2600') {
      atariConsole(g,.88);
      const stick=atariJoystick(g); stick.scale.setScalar(.55); stick.position.set(0,.02,.36);
    } else if (spec.id === 'nes') {
      nesConsole(g, .9);
      const pad = nesController(g); pad.scale.setScalar(.65); pad.position.set(0, .015, .37);
    } else if (spec.id === 'gameboy') {
      handheld(g, .65);
    } else if (spec.id === 'c64') {
      const computer = breadbin(g, .63); computer.name = 'c64-shelf-breadbin';
    } else {
      const computer=atari800Computer(g,.57);computer.name='atari800-shelf-computer';
    }
    // Hardware sits on an angled display cradle; nameplates never inherit its tilt.
    const model=new THREE.Group();model.name='shelf-device-model';for(const child of [...g.children])model.add(child);g.add(model);g.userData.model=model;
    model.rotation.x=({c64:.40,atari:.58,atari2600:.48,spectrum:.62,nes:.27}[spec.id]||0);
    g.updateMatrixWorld(true);const modelBounds=new THREE.Box3().setFromObject(model);model.position.y+=(g.position.y+.018*g.scale.y-modelBounds.min.y)/g.scale.y;
    if(['atari','atari2600','spectrum'].includes(spec.id)){
      for(const x of [-.22,.22])segment([x,.025,.20],[x,.21,-.20],.014,brass,g);
      box(.55,.025,.43,0,.012,0,black,g);
    }
    g.updateMatrixWorld(true);const supportedBounds=new THREE.Box3().setFromObject(model);g.userData.modelCorners=[];for(const x of [supportedBounds.min.x,supportedBounds.max.x])for(const y of [supportedBounds.min.y,supportedBounds.max.y])for(const z of [supportedBounds.min.z,supportedBounds.max.z])g.userData.modelCorners.push(g.worldToLocal(new THREE.Vector3(x,y,z)));
    const plateCanvas=document.createElement('canvas'),plateScale=reduced?1:2;plateCanvas.width=384*plateScale;plateCanvas.height=84*plateScale;
    const pc=plateCanvas.getContext('2d');pc.fillStyle='#f2e1b9';pc.fillRect(0,0,plateCanvas.width,plateCanvas.height);pc.fillStyle='#242d24';pc.font=`bold ${37*plateScale}px sans-serif`;pc.textAlign='center';pc.textBaseline='middle';pc.fillText(spec.text,plateCanvas.width/2,plateCanvas.height/2,356*plateScale);
    const plateMap=new THREE.CanvasTexture(plateCanvas);plateMap.name='shelf-label-'+spec.id;plateMap.colorSpace=THREE.SRGBColorSpace;plateMap.anisotropy=4;textures.add(plateMap);
    const plateMaterial=new THREE.MeshBasicMaterial({map:plateMap,toneMapped:false});materials.add(plateMaterial);
    const plateBack=roundBox(.82,.19,.025,0,-.085,.441,edgeWood,g,.007);plateBack.name='shelf-nameplate-backing';g.userData.plateBack=plateBack;
    const tag=mesh(new THREE.PlaneGeometry(.79,.1728125),plateMaterial,0,-.085,.457,g);tag.name='shelf-nameplate';tag.castShadow=false;interactive(g,()=>onMachine(spec.id));g.userData.tag=tag;

  }
  // Centered project tray, two readable disk faces, metal shutters and paper labels.
  const disks = new THREE.Group();disks.name='project-disks';disks.position.set(.11,.99,1.02);scene.add(disks);
  roundBox(.70,.19,.38,0,.095,0,edgeWood,disks,.015);
  box(.63,.02,.32,0,.20,0,black,disks);
  for(const [i,x] of [[0,-.165],[1,.165]]) {
    const disk=new THREE.Group();disk.position.set(x,.30,-.005);disk.rotation.x=-.10;disks.add(disk);
    roundBox(.30,.38,.035,0,0,0,mat(i?'#344c62':'#282c2a'),disk,.01);
    roundBox(.19,.14,.008,0,.11,.024,mat('#8b8d85',{metalness:.65,roughness:.4}),disk,.002);
    box(.052,.095,.009,-.012,.11,.031,black,disk);
    const labelCanvas=document.createElement('canvas'),labelScale=reduced?1:2;labelCanvas.width=448*labelScale;labelCanvas.height=208*labelScale;
    const labelContext=labelCanvas.getContext('2d');labelContext.fillStyle='#fff2d1';labelContext.fillRect(0,0,labelCanvas.width,labelCanvas.height);
    labelContext.fillStyle='#17231d';labelContext.font=`bold ${85*labelScale}px Arial, sans-serif`;labelContext.textAlign='center';labelContext.textBaseline='middle';labelContext.fillText(i?'NEW':'PROJECTS',labelCanvas.width/2,labelCanvas.height/2,410*labelScale);
    const labelTexture=new THREE.CanvasTexture(labelCanvas);labelTexture.name=i?'disk-new-label':'disk-projects-label';labelTexture.colorSpace=THREE.SRGBColorSpace;labelTexture.anisotropy=4;textures.add(labelTexture);
    const labelMaterial=new THREE.MeshBasicMaterial({map:labelTexture,toneMapped:false});materials.add(labelMaterial);
    const diskLabel=mesh(new THREE.PlaneGeometry(.28,.13),labelMaterial,0,-.063,.031,disk);diskLabel.name=i?'new-disk-label':'projects-disk-label';diskLabel.castShadow=false;
  }
  for(const x of [-.30,.30])for(const y of [.045,.14])cylinder(.014,.01,x,y,.198,brass,disks).rotation.x=Math.PI/2;
  interactive(disks,onDisks);
  const {light:lamp}=buildLoftLamp({root:loft,mesh,box,cylinder,segment,mat,materials,loftMaterials});scene.add(lamp);
  // Leather-bound manuals at the edge; their uneven heights lend human scale.
  const bookColors=['#4d3428','#645039','#394b3e','#795b36'];
  for(let i=0;i<4;i++) {
    const x=2.93+i*.14,h=.69+(i%3)*.14;
    roundBox(.12,h,.42,x,1+h/2,-.90,mat(bookColors[i]),loft,.008);
    for(const dy of [.10,h-.11])box(.116,.014,.006,x,1+dy,-.682,brass,loft);
    label(['6502','FIELD','NOTES','1989'][i],.085,.14,x,1+h*.55,-.681,loft,'#bba371',bookColors[i]);
  }
  // The original mug is a real raycast target. A tap reveals two quiet steam wisps.
  const mug=new THREE.Group();mug.name='ghost-coffee-mug';mug.position.set(-2.92,.99,.81);scene.add(mug);
  const ceramic=mat('#c8b28c',{roughness:.48});
  cylinder(.125,.24,0,.12,0,ceramic,mug);cylinder(.108,.008,0,.244,0,mat('#35251a',{roughness:.21}),mug);
  const mugHandle=mesh(new THREE.TorusGeometry(.087,.021,8,20),ceramic,.16,.13,0,mug);mugHandle.rotation.y=.1;
  cylinder(.17,.014,0,.004,0,edgeWood,mug);
  const ghostInk=new THREE.MeshStandardMaterial({map:proceduralInk('ghost'),transparent:true,depthWrite:false,roughness:.8});materials.add(ghostInk);
  mesh(new THREE.CylinderGeometry(.126,.126,.175,28,1,true,-Math.PI/3,Math.PI*2/3),ghostInk,0,.13,0,mug);
  const steam=new THREE.Group();steam.name='mug-steam';steam.visible=false;steam.userData.staticBatch=true;mug.add(steam);
  const steamMaterial=mat('#e8d9bc',{transparent:true,opacity:.24,depthWrite:false,roughness:1});
  for(const side of [-1,1]){const points=[];for(let i=0;i<7;i++)points.push(new THREE.Vector3(side*.035+Math.sin(i*.85+side)*.018,.26+i*.040,0));const wisp=mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),18,.004,4,false),steamMaterial,0,0,0,steam);wisp.castShadow=false;}
  const steamPet=new THREE.Group();steamPet.name='mug-steam-spirit';steamPet.userData.keepUnbatched=true;steamPet.userData.staticBatch=true;steamPet.scale.setScalar(.30);steamPet.position.y=.34;steam.add(steamPet);
  const puffMaterial=mat('#f3eee4',{transparent:true,opacity:.24,depthWrite:false,roughness:1}),puffEyes=mat('#575367',{transparent:true,opacity:.24,depthWrite:false,roughness:1});
  mesh(softSpiritGeometry(),puffMaterial,0,0,0,steamPet).castShadow=false;
  for(const x of [-.030,.030]){const eye=mesh(new THREE.SphereGeometry(.013,8,6),puffEyes,x,.251,.098,steamPet);eye.scale.set(.72,1.65,.35);eye.castShadow=false;}
  batchStaticLoft(steamPet);
  batchStaticLoft(steam);interactive(mug,()=>triggerDecoration('mug'));mug.userData.decoration='mug';
  const ghostLine=mat('#b4a58a',{transparent:true,opacity:.42,roughness:1});
  const ghostPoints=[];for(let i=0;i<=12;i++){const a=Math.PI-i*Math.PI/12;ghostPoints.push([2.98+Math.cos(a)*.12,2.29+Math.sin(a)*.14,-1.63]);}
  ghostPoints.push([3.12,2.09,-1.63],[3.04,2.15,-1.63],[2.98,2.09,-1.63],[2.91,2.15,-1.63],[2.85,2.09,-1.63],[2.86,2.29,-1.63]);
  for(let i=1;i<ghostPoints.length;i++)segment(ghostPoints[i-1],ghostPoints[i],.009,ghostLine);
  for(const x of [2.94,3.02])mesh(new THREE.SphereGeometry(.013,8,6),ghostLine,x,2.30,-1.62,loft);
  // Trailing ivy in the upper-right corner, hand-built leaf silhouettes and veins.
  const ivy=new THREE.Group();ivy.name='trailing-ivy';ivy.position.set(.42,.23,0);loft.add(ivy);
  cylinder(.28,.38,3.30,3.73,-1.22,mat('#78513a'),ivy,.21);
  const leafMaterials=[mat('#536c36',{side:THREE.DoubleSide,roughness:.48}),mat('#829252',{side:THREE.DoubleSide,roughness:.46}),mat('#39532e',{side:THREE.DoubleSide,roughness:.55})];
  const leafShape=new THREE.Shape();leafShape.moveTo(0,-.13);leafShape.bezierCurveTo(-.18,-.02,-.16,.11,-.06,.13);leafShape.quadraticCurveTo(-.015,.15,0,.08);leafShape.quadraticCurveTo(.09,.18,.14,.08);leafShape.bezierCurveTo(.18,-.03,.04,-.07,0,-.13);
  const leafGeometry=new THREE.ShapeGeometry(leafShape,7);const leafPositions=leafGeometry.attributes.position;for(let i=0;i<leafPositions.count;i++){const x=leafPositions.getX(i),y=leafPositions.getY(i);leafPositions.setZ(i,.32*x*x+.12*y*y-.012*Math.cos(y*10));}leafGeometry.computeVertexNormals();
  for(let vine=0;vine<3;vine++)for(let i=0;i<[11,8,6][vine];i++) {
    const x=3.2+Math.sin(i*.7+vine)*.15+vine*.09,y=4.17-i*.19,z=-.82+vine*.05;
    if(i)segment([x,y,z],[3.2+Math.sin((i-1)*.7+vine)*.15+vine*.09,y+.19,z],.01,leafMaterials[0],ivy);
    for(const side of [-1,1]){const leaf=mesh(leafGeometry.clone(),leafMaterials[(i+vine)%3],x+side*.12,y,z,ivy);leaf.rotation.z=side*.65+(i%3)*.13;leaf.rotation.y=side*.35+(i%3-1)*.12;leaf.scale.setScalar(.68+(i%4)*.08);segment([0,-.09,.002],[0,.065,.002],.0025,leafMaterials[1],leaf);}
  }
  leafGeometry.dispose();
  // Cable ties both computers together visually, with a small warm data-light collar.
  const cableMaterial=mat('#292c26',{roughness:.62});
  const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(-.28,1.08,-.16),new THREE.Vector3(-.1,1.04,.20),new THREE.Vector3(.35,1.04,.32),new THREE.Vector3(.49,1.13,-.03)]);
  mesh(new THREE.TubeGeometry(curve,24,.019,7,false),cableMaterial,0,0,0,loft);
  const collar=box(.055,.036,.05,.21,1.047,.31,mat('#d4db8a',{emissive:'#b8cb63',emissiveIntensity:.9}),loft);
  scene.add(new THREE.HemisphereLight('#d6cdb7','#5f472f',1.55));
  const sunlight=new THREE.DirectionalLight('#ffe2b9',2.65);sunlight.position.set(-3,5,4);sunlight.castShadow=true;
  sunlight.shadow.mapSize.set(2048,2048);sunlight.shadow.camera.left=-4.5;sunlight.shadow.camera.right=4.5;sunlight.shadow.camera.top=4.8;sunlight.shadow.camera.bottom=-2;sunlight.shadow.normalBias=.025;sunlight.shadow.bias=-.00025;scene.add(sunlight);
  const windowLight=new THREE.DirectionalLight('#9dbbda',1.2);windowLight.position.set(-5,3.4,-.1);scene.add(windowLight);
  const screenGlow=new THREE.PointLight('#b5c994',.7,2.4,2);screenGlow.position.set(1.32,2.1,.65);scene.add(screenGlow);
  // A small ghost candle in a bell jar catches a restrained amber edge light.
  const lantern=new THREE.Group();lantern.name='ghost-candle-jar';lantern.position.set(3.12,.99,.88);scene.add(lantern);
  cylinder(.22,.025,0,.015,0,edgeWood,lantern);cylinder(.19,.015,0,.035,0,brass,lantern);
  const glass=new THREE.MeshPhysicalMaterial({color:'#ddccb0',transparent:true,opacity:.19,roughness:.15,metalness:.12,side:THREE.DoubleSide,depthWrite:false});materials.add(glass);
  const glassBody=mesh(new THREE.CylinderGeometry(.18,.19,.40,28,1,true),glass,0,.245,0,lantern);glassBody.name='bell-jar-glass';glassBody.castShadow=false;
  const glassDome=mesh(new THREE.SphereGeometry(.18,24,12,0,Math.PI*2,0,Math.PI/2),glass,0,.445,0,lantern);glassDome.name='bell-jar-dome';glassDome.castShadow=false;
  const ghostMaterial=mat('#f5f2ee',{emissive:'#aba0cf',emissiveIntensity:.06,roughness:.61});
  const spirit=new THREE.Group();spirit.name='jar-spirit';spirit.userData.originalDesign=true;lantern.add(spirit);
  const ghostBody=mesh(softSpiritGeometry(),ghostMaterial,0,0,0,spirit);ghostBody.name='original-loft-ghost-body';
  const ghostEyes=[];for(const [i,x] of [-.030,.030].entries()){const eye=mesh(new THREE.SphereGeometry(.0135,10,8),black,x,.253,.098,spirit);eye.scale.set(.72,1.65,.34);eye.rotation.z=i?-.07:.06;eye.name=i?'jar-ghost-eye-right':'jar-ghost-eye-left';ghostEyes.push(eye);}
  const ghostFin=mesh(new THREE.SphereGeometry(.026,10,8),ghostMaterial,.103,.181,.001,spirit);ghostFin.scale.set(.55,1,.72);ghostFin.name='ghost-wave-fin';
  const fireflies=new THREE.Group();fireflies.name='jar-fireflies';fireflies.userData.staticBatch=true;spirit.add(fireflies);
  const mote=mat('#e3d9ff',{emissive:'#c3a6ef',emissiveIntensity:.8,roughness:.5});
  for(const [x,y,z] of [[.13,.13,.025],[-.11,.33,.05],[.04,.40,-.06]])mesh(new THREE.SphereGeometry(.006,8,6),mote,x,y,z,fireflies).castShadow=false;
  batchStaticLoft(fireflies);fireflies.visible=false;
  const spiritLight=new THREE.PointLight('#e2d5ff',.45,1.6,2);spiritLight.position.set(0,.33,0);lantern.add(spiritLight);
  interactive(lantern,()=>triggerDecoration('ghost'));lantern.userData.decoration='ghost';
  function triggerDecoration(id) {
    if(disposed||!Object.prototype.hasOwnProperty.call(decorationState,id))return false;
    decorationState[id]=!decorationState[id];decorationAge[id]=0;updateDecorations(0);
    const active=decorationState[id],message=id==='mug'?(active?'The ghost mug is steaming.':'The ghost mug settles.'):(active?'The little jar ghost wakes up.':'The little jar ghost goes back to sleep.');
    onDecoration({id,active,message});return true;
  }
  function setAmbientMotion(value){if(disposed)return false;ambientMotion=!!value;updateDecorations(0);return ambientMotion;}
  function updateDecorations(delta) {
    const moving=ambientMotion&&!reducedMotion.matches&&!focusedScreen&&!document.hidden;
    if(moving)decorationTime+=Math.max(0,Math.min(delta,.1));
    rainWindow.userData.updateWeather(delta,moving,look?.x||0,look?.y||0);
    if(moving)for(const id of ['mug','ghost'])if(decorationState[id])decorationAge[id]+=Math.max(0,Math.min(delta,.1));
    const mugAge=decorationAge.mug,ghostAge=decorationAge.ghost;
    steam.visible=decorationState.mug;steam.rotation.y=moving?Math.sin(decorationTime*.8)*.18:0;
    steam.scale.y=moving?1+Math.sin(decorationTime*.65)*.035:1;
    mug.rotation.z=decorationState.mug&&moving?Math.sin(mugAge*11)*.022*Math.exp(-mugAge*1.6):0;
    const puffPhase=(mugAge%4.4)/4.4;steamPet.position.y=moving ? .23+puffPhase*.24:.34;steamPet.position.x=moving?Math.sin(puffPhase*Math.PI)*.018:0;steamPet.rotation.z=moving?Math.sin(puffPhase*Math.PI*2)*.18:0;
    puffMaterial.opacity=puffEyes.opacity=moving ? .38*Math.sin(puffPhase*Math.PI):.24;
    const turn=Math.min(ghostAge/2.4,1),ease=turn*turn*(3-2*turn);
    const lift=decorationState.ghost ? .060 : 0,targetLift=lift+(decorationState.ghost&&moving?Math.sin(turn*Math.PI)*.055+Math.sin(ghostAge*1.8)*.009:0);
    spirit.position.y=moving?spirit.position.y+(targetLift-spirit.position.y)*(1-Math.exp(-7*delta)):lift;
    const targetTurn=decorationState.ghost&&moving?Math.PI*2*ease+Math.sin(ghostAge*1.1)*.12:0;
    spirit.rotation.y=moving?spirit.rotation.y+Math.atan2(Math.sin(targetTurn-spirit.rotation.y),Math.cos(targetTurn-spirit.rotation.y))*(1-Math.exp(-12*delta)):0;
    ghostFin.rotation.z=decorationState.ghost&&moving?Math.sin(ghostAge*4.2)*.33:0;
    const blink=decorationState.ghost&&moving?1-.91*Math.exp(-((((ghostAge%4.8)-3.8)/.09)**2)):1;
    for(const eye of ghostEyes)eye.scale.y=1.65*blink;
    fireflies.visible=decorationState.ghost;fireflies.rotation.y=moving?ghostAge*.6:0;
    ghostMaterial.emissiveIntensity=decorationState.ghost ? .18 : .06;spiritLight.intensity=decorationState.ghost ? .70 : .45;

  }
  contact(scene,1.0,.65,-1.45,.989,.05);contact(scene,2.55,.88,-1.50,.989,.86);contact(scene,.83,.52,.11,.989,1.02);contact(mug,.43,.43,0,.001,0);contact(lantern,.50,.50,0,.001,0);
  contact(mainComputer,1.36,.90,0,.001,0);contact(deskC64,1.5,.63,0,.001,0);contact(deskAtari800,1.55,.80,0,.001,0);contact(deskSpectrum,1.0,.61,0,.001,0);
  // Portrait keeps the modern workstation on the main desk and vintage hardware
  // on its own raised desk. Both are real geometry, never detached app panels.
  const portraitFurniture=new THREE.Group();portraitFurniture.name='portrait-two-tier-workbench';portraitFurniture.visible=false;scene.add(portraitFurniture);
  roundBox(3.30,.13,1.90,0,3.07,-.25,wood,portraitFurniture,.025);
  for(const x of [-1.55,1.55]) {
    for(const z of [-.85,.45])box(.10,2.02,.12,x,2.00,z,edgeWood,portraitFurniture);
    box(.08,.08,1.42,x,1.36,-.20,edgeWood,portraitFurniture);
    box(.16,.06,.36,x,2.97,-.70,brass,portraitFurniture);
    for(const y of [3.04,3.10])cylinder(.013,.012,x,y,.759,brass,portraitFurniture).rotation.x=Math.PI/2;
  }
  roundBox(3.30,.10,.09,0,3.035,.70,wood,portraitFurniture,.015);
  box(2.90,.08,.08,0,1.48,-.86,edgeWood,portraitFurniture);
  for(const y of [5.10,5.85]) {roundBox(3.60,.12,.70,0,y,-1.13,wood,portraitFurniture,.02);box(3.64,.04,.08,0,y,-.75,oakLight,portraitFurniture);}
  const responsiveObjects=[mainComputer,mainKeyboard,laptop,editorKeyboard,deskC64,deskAtari800,deskHandheld.group,consoleBody,controllerBody,atariBody,atariStick,deskSpectrum,disks,mug,lantern,...Object.values(shelfMachines)];
  const desktopPoses=new Map(responsiveObjects.map(object=>[object,{position:object.position.clone(),scale:object.scale.clone()}]));
  let layoutProfile='desktop',layoutKey='',portraitStretch=1;
  function applyResponsiveLayout(aspect) {
    const portrait=aspect<.90,stretch=portrait?Math.min(1.30,Math.max(1,.5/aspect)):1,key=portrait?'portrait:'+stretch.toFixed(3):'desktop';
    mainKeyboard.scale.setScalar(portrait?1.45:machine==='dos'?1.65:1.5);
    if(key===layoutKey)return false;
    layoutKey=key;layoutProfile=portrait?'portrait':'desktop';portraitStretch=stretch;
    for(const [object,pose] of desktopPoses){object.position.copy(pose.position);object.scale.copy(pose.scale);}
    archiveShelf.visible=rafters.visible=!portrait;portraitFurniture.visible=portrait;
    for(const group of Object.values(shelfMachines)){group.userData.tag.position.set(0,-.085,portrait?.515:.457);group.userData.plateBack.position.set(0,-.085,portrait?.499:.441);}
    if(!portrait){mainKeyboard.scale.setScalar(machine==='dos'?1.65:1.5);updateNesCable();return true;}
    const raised=y=>.99+(y-.99)*stretch;
    portraitFurniture.scale.y=stretch;portraitFurniture.position.y=.99*(1-stretch);
    mainComputer.position.set(0,raised(3.15),-.70);mainComputer.scale.setScalar(1.55);
    laptop.position.set(.12,.99,.32);laptop.scale.setScalar(.88);
    editorKeyboard.position.set(.20,1.055,1.18);editorKeyboard.scale.setScalar(1.60);
    mainKeyboard.position.set(0,raised(3.19),.28);mainKeyboard.scale.setScalar(1.45);
    deskC64.position.set(0,raised(3.136),.28);deskC64.scale.setScalar(1.24);
    deskAtari800.position.set(0,raised(3.136),.20);deskAtari800.scale.setScalar(1.24);
    deskHandheld.group.position.set(0,raised(3.14),-.45);deskHandheld.group.scale.setScalar(1.52);
    consoleBody.position.set(1.05,raised(3.135),.12);controllerBody.position.set(0,raised(3.15),.30);controllerBody.scale.setScalar(1.45);
    atariBody.position.set(1.07,raised(3.135),.15);atariStick.position.set(0,raised(3.15),.30);atariStick.scale.setScalar(1.20);
    deskSpectrum.position.set(0,raised(3.123),.28);deskSpectrum.scale.setScalar(1.60);
    disks.position.set(-1.12,.99,1.10);disks.scale.setScalar(.75);
    mug.position.set(-1.43,.99,1.35);mug.scale.setScalar(.68);lantern.position.set(1.43,.99,1.16);lantern.scale.setScalar(.68);
    Object.values(shelfMachines).forEach((group,index)=>{group.position.set(index<4?-1.35+index*.90:-1+(index-4),raised(index<4?5.18:5.93),-1.10);group.scale.setScalar(.84);});
    updateNesCable();return true;
  }
  const staticBatch=batchStaticLoft(loft);loft.userData.staticBatch=true;
  staticBatch.sourceMeshes+=rainWindow.userData.motionStats.sourceMeshes;staticBatch.drawCalls+=rainWindow.userData.motionStats.drawCalls;
  // Shelf models never animate independently. Bake each display once, while
  // keeping the upright plaque and backing available to the portrait layout.
  const shelfBatch={sourceMeshes:0,drawCalls:0};
  for(const group of Object.values(shelfMachines)){group.userData.tag.userData.keepUnbatched=true;group.userData.plateBack.userData.keepUnbatched=true;const stats=batchStaticLoft(group);group.userData.staticBatch=true;shelfBatch.sourceMeshes+=stats.sourceMeshes;shelfBatch.drawCalls+=stats.drawCalls;}
  const hardwareBatch=batchInertHardware(scene);hardwareBatch.sourceMeshes+=shelfBatch.sourceMeshes;hardwareBatch.drawCalls+=shelfBatch.drawCalls;
  function setScreenMessage(title = 'SCREEN OFF', subtitle = 'Start a live DOS session') {
    if (disposed) return;
    if (machine === 'atari') {
      atari800Context.fillStyle='#10141b';atari800Context.fillRect(0,0,384,240);atari800Context.fillStyle='#ddd';atari800Context.textAlign='center';atari800Context.font='16px monospace';atari800Context.fillText(String(title).slice(0,30),192,105,364);atari800Context.font='11px monospace';atari800Context.fillText(String(subtitle).slice(0,65),192,135,364);atari800Texture.needsUpdate=true;return;
    }
    if (machine === 'spectrum') {
      spectrumContext.fillStyle='#111';spectrumContext.fillRect(0,0,320,240);spectrumContext.fillStyle='#ddd';spectrumContext.textAlign='center';spectrumContext.font='16px monospace';spectrumContext.fillText(String(title).slice(0,30),160,105,300);spectrumContext.font='11px monospace';spectrumContext.fillText(String(subtitle).slice(0,65),160,135,300);spectrumTexture.needsUpdate=true;return;
    }
    if (machine === 'atari2600') {
      atariContext.fillStyle='#11150f'; atariContext.fillRect(0,0,160,192); atariContext.fillStyle='#d7c29c'; atariContext.textAlign='center'; atariContext.font='10px monospace'; atariContext.fillText(String(title).slice(0,30),80,88,150); atariContext.font='8px monospace'; atariContext.fillText(String(subtitle).slice(0,65),80,110,150); atariTexture.needsUpdate=true; return;
    }
    if (machine === 'c64') {
      c64Context.fillStyle = '#292647'; c64Context.fillRect(0, 0, C64_WIDTH, C64_HEIGHT);
      c64Context.fillStyle = '#aaa3d2'; c64Context.textAlign = 'center'; c64Context.font = '18px monospace';
      c64Context.fillText(String(title).slice(0, 30), 196, 122, 365);
      c64Context.font = '12px monospace'; c64Context.fillText(String(subtitle).slice(0, 65), 196, 154, 365);
      c64Texture.needsUpdate = true; return;
    }
    if (machine === 'nes') {
      nesContext.fillStyle = '#10141b'; nesContext.fillRect(0, 0, 256, 240);
      nesContext.fillStyle = '#d0d5d9'; nesContext.textAlign = 'center'; nesContext.font = '14px monospace';
      nesContext.fillText(String(title).slice(0, 30), 128, 108, 236);
      nesContext.font = '10px monospace'; nesContext.fillText(String(subtitle).slice(0, 65), 128, 137, 236);
      nesTexture.needsUpdate = true;
      return;
    }
    if (machine === 'gameboy') {
      gbContext.fillStyle = '#9bac73'; gbContext.fillRect(0, 0, 160, 144);
      gbContext.fillStyle = '#263b25'; gbContext.textAlign = 'center'; gbContext.font = '10px monospace';
      gbContext.fillText(String(title).slice(0, 30), 80, 63, 148);
      gbContext.font = '8px monospace'; gbContext.fillText(String(subtitle).slice(0, 65), 80, 85, 148);
      gbTexture.needsUpdate = true;
      return;
    }
    screenContext.fillStyle = '#0c1710'; screenContext.fillRect(0, 0, 640, 400);
    screenContext.strokeStyle = '#334c32'; screenContext.strokeRect(26, 26, 588, 348);
    screenContext.fillStyle = '#b4c79a'; screenContext.textAlign = 'center'; screenContext.font = '24px monospace'; screenContext.fillText(String(title).slice(0, 38), 320, 184, 560);
    screenContext.fillStyle = '#839570'; screenContext.font = '16px monospace'; screenContext.fillText(String(subtitle).slice(0, 65), 320, 224, 560);
    screenTexture.needsUpdate = true;
  }
  function setFrame(frame) {
    if (disposed || !['dos', 'gameboy', 'nes', 'c64', 'atari2600', 'spectrum', 'atari'].includes(machine) || !frame) return;
    if (machine === 'atari') {
      if(frame.width!==384||frame.height!==240)return;atari800Context.imageSmoothingEnabled=false;atari800Context.drawImage(frame,0,0,384,240);atari800Texture.needsUpdate=true;return;
    }
    if (machine === 'spectrum') {
      if(frame.width!==320||frame.height!==240)return;spectrumContext.imageSmoothingEnabled=false;spectrumContext.drawImage(frame,0,0,320,240);spectrumTexture.needsUpdate=true;return;
    }
    if (machine === 'atari2600') {
      if(frame.width!==160 || frame.height!==192)return; atariContext.imageSmoothingEnabled=false; atariContext.drawImage(frame,0,0,160,192); atariTexture.needsUpdate=true; return;
    }
    if (machine === 'c64') {
      if (frame.width !== C64_WIDTH || frame.height !== C64_HEIGHT) return;
      c64Context.imageSmoothingEnabled = false; c64Context.drawImage(frame, 0, 0, C64_WIDTH, C64_HEIGHT); c64Texture.needsUpdate = true; return;
    }
    if (machine === 'nes') {
      nesContext.imageSmoothingEnabled = false;
      nesContext.drawImage(frame, 0, 0, 256, 240); nesTexture.needsUpdate = true;
      return;
    }
    if (machine === 'gameboy') {
      gbContext.imageSmoothingEnabled = false;
      gbContext.drawImage(frame, 0, 0, 160, 144); gbTexture.needsUpdate = true;
      return;
    }
    if (!(frame.width > 0 && frame.height > 0)) return;
    screenContext.fillStyle = '#000'; screenContext.fillRect(0, 0, 640, 400);
    // VGA mode dimensions can differ from this physical CRT plane. Match the
    // native DOM framebuffer's square-pixel policy even while its UI is hidden.
    const scale = Math.min(640 / frame.width, 400 / frame.height);
    const width = frame.width * scale, height = frame.height * scale;
    screenContext.imageSmoothingEnabled = false;
    screenContext.drawImage(frame, (640 - width) / 2, (400 - height) / 2, width, height);
    screenTexture.needsUpdate = true;
  }
  function setMachine(id) {
    if (disposed || !shelfMachines[id]) return;
    resetLook();
    mainComputer.visible = id !== 'gameboy';
    mainKeyboard.visible = !['gameboy', 'nes', 'c64', 'atari2600', 'spectrum', 'atari'].includes(id);
    deskAtari800.visible=id==='atari';
    deskC64.visible = c64Screen.visible = id === 'c64';
    pcBase.visible = id==='dos';monitorFoot.visible=!pcBase.visible;crt.position.y=pcBase.visible?0:-.12;brand.visible=pcBase.visible;
    atari800Screen.visible = id === 'atari';
    deskSpectrum.visible = spectrumScreen.visible = id === 'spectrum';
    deskAtari.visible = atariScreen.visible = id === 'atari2600';
    deskNes.visible = nesScreen.visible = id === 'nes';
    screen.visible = !['nes','c64','atari2600','spectrum','atari'].includes(id);
    deskHandheld.group.visible = id === 'gameboy';
    releaseKeys(); machine = id; caseMat.color.set(id === 'atari' ? '#dfccaa' : '#fff1d3');
    mainKeyboard.scale.setScalar(id === 'dos' ? 1.65 : 1.5);updateCamera();
    setScreenMessage(id === 'spectrum' ? 'ZX SPECTRUM 48K' : id === 'atari2600' ? 'ATARI 2600' : id === 'nes' ? 'NINTENDO NES' : id === 'gameboy' ? 'GAME BOY' : id === 'dos' ? 'SCREEN OFF' : id === 'c64' ? 'COMMODORE 64' : 'ATARI 800', id === 'spectrum' ? 'ROM-free homebrew / native .SNA' : id === 'atari2600' ? 'NTSC 4 KiB .A26 / ca65 source' : id === 'nes' ? 'Build or import a native .NES cartridge' : id === 'gameboy' ? 'Start a live Game Boy session' : id === 'dos' ? 'Start a live DOS session' : id === 'c64' ? 'Native .PRG / follow workbench availability' : 'ROM-free ANTIC E/F / native .XEX');
    for (const [key, group] of Object.entries(shelfMachines)) group.userData.tag.material.color.set(key === id ? '#ffe3a6' : '#ffffff');
  }
  function activeScreen() { return machine==='atari'?atari800Screen:machine==='gameboy'?deskHandheld.display:machine==='c64'?c64Screen:machine==='nes'?nesScreen:machine==='atari2600'?atariScreen:machine==='spectrum'?spectrumScreen:screen; }
  function updateCamera() {
    const aspect=Math.max(.3,container.clientWidth/Math.max(1,container.clientHeight));
    camera.fov=aspect<1 && !focusedScreen?43:38;camera.aspect=aspect;camera.updateProjectionMatrix();
    if(applyResponsiveLayout(aspect))refreshShelfHitBounds();
    if(focusedScreen) {
      scene.updateMatrixWorld(true);
      const surface=focusedScreen==='laptop'?laptopScreen:activeScreen();
      const handheldFocus=focusedScreen==='machine'&&machine==='gameboy';
      const center=handheldFocus?new THREE.Vector3(0,.58,.10).applyMatrix4(deskHandheld.group.matrixWorld):surface.getWorldPosition(new THREE.Vector3());
      const normal=new THREE.Vector3(0,0,1).transformDirection(surface.matrixWorld);
      const w=handheldFocus?.78:surface.geometry.parameters.width, h=handheldFocus?1.26:surface.geometry.parameters.height;
      const scale=surface.getWorldScale(new THREE.Vector3());
      const viewportHeight=Math.max(1,container.clientHeight),safeWidth=aspect<1?.90:.88;
      const top=Math.min(74,viewportHeight*.16);
      const bottom=focusedScreen==='machine'&&!handheldFocus?(aspect<1?Math.min(190,viewportHeight*.30):Math.min(150,viewportHeight*.24)):Math.min(28,viewportHeight*.08);
      const safeHeight=(viewportHeight-top-bottom)/viewportHeight,tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      const distance=Math.max(h*scale.y/safeHeight,w*scale.x/(aspect*safeWidth))/(2*tangent);
      const up=new THREE.Vector3(0,1,0).transformDirection(surface.matrixWorld);
      desiredTarget.copy(center).addScaledVector(up,(top-bottom)/viewportHeight*distance*tangent);desiredPosition.copy(desiredTarget).addScaledVector(normal,distance);return;
    }
    if(layoutProfile==='portrait'){const fitDistance=Math.max(7.80,3.90/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*aspect));desiredPosition.set(0,3.60*portraitStretch,fitDistance+(overview?.6:0));desiredTarget.set(0,3.30*portraitStretch,-.25);return;}
    const fitDistance=Math.max(5.70,7.55/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*aspect));
    desiredPosition.set(overview?.28:0,overview?2.92:2.62,fitDistance+(overview?1.15:0));
    desiredTarget.set(0,overview?2.35:2.30,-.35);
  }
  function resetLook() { pointerControls?.cancel(); look.set(0,0); desiredLook.set(0,0); }
  function setOverview(value) { resetLook(); overview=!!value; focusedScreen=null; updateCamera(); }
  function focusScreen(value) { resetLook(); focusedScreen=['laptop','machine'].includes(value)?value:null; overview=false; updateCamera(); }
  function screenCorners(surface) {
    const w=surface.geometry.parameters.width/2,h=surface.geometry.parameters.height/2;
    return [[-w,h],[w,h],[w,-h],[-w,-h]].map(([x,y])=>{
      const p=new THREE.Vector3(x,y,0).applyMatrix4(surface.matrixWorld).project(camera);
      return {x:(p.x+1)*container.clientWidth/2,y:(1-p.y)*container.clientHeight/2,z:p.z};
    });
  }
  const resize = () => { resetLook(); const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); updateCamera(); };
  observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  disconnectResize = () => { if (observer) observer.disconnect(); else window.removeEventListener('resize', resize); };
  if (observer) observer.observe(container); else window.addEventListener('resize', resize);
  resize();
  // The shelf remains the pointer selector on small screens. Pad its projected
  // silhouettes to a 44px target where space allows; resolve overlapping padding
  // by nearest model center rather than adding a visible device-button row.
  // Shelf transforms are static, so cache world bounds rather than traversing
  // their meshes on every pointer movement.
  function refreshShelfHitBounds() {
    scene.updateMatrixWorld(true);
    shelfHitBounds=Object.values(shelfMachines).map(group=>{
      const box=new THREE.Box3().setFromObject(group),corners=[];
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])corners.push(new THREE.Vector3(x,y,z));
      return {group,corners};
    });
  }
  refreshShelfHitBounds();
  function paddedShelfHit(event,rect) {
    if(focusedScreen)return null;
    const x=event.clientX-rect.left,y=event.clientY-rect.top;
    let nearest=null,distance=Infinity;
    for(const {group,corners} of shelfHitBounds) {
      const points=corners.map(point=>point.clone().project(camera));
      if(points.some(p=>p.z<=-1||p.z>=1))continue;
      const xs=points.map(p=>(p.x+1)*rect.width/2),ys=points.map(p=>(1-p.y)*rect.height/2);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
      const cx=(left+right)/2,cy=(top+bottom)/2,halfWidth=Math.max(22,(right-left)/2),halfHeight=Math.max(22,(bottom-top)/2);
      if(cx<0||cx>rect.width||cy<0||cy>rect.height||Math.abs(x-cx)>halfWidth||Math.abs(y-cy)>halfHeight)continue;
      const squared=(x-cx)**2+(y-cy)**2;
      if(squared<distance){distance=squared;nearest=group.userData.action;}
    }
    return nearest;
  }
  function hit(event) {
    const rect = canvas.getBoundingClientRect();
    if(!(rect.width>0&&rect.height>0))return null;
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // Three raycasts include invisible meshes; reject hidden devices explicitly.
    const intersections = raycaster.intersectObjects(clickables, true).filter(({ object }) => {
      for (let node = object; node; node = node.parent) if (!node.visible) return false;
      return true;
    });
    let object = intersections[0]?.object;
    while (object && !object.userData.action) object = object.parent;
    if(focusedScreen&&object?.userData.decoration)return null;
    if(object?.userData.machineId)return object.userData.action;
    return paddedShelfHit(event,rect)||object?.userData.action||null;
  }
  function gameboyControlPoints() {
    if(machine!=='gameboy'||focusedScreen!=='machine'||!physicalControlsEnabled)return [];
    return gameboyButtons.map(({object,code,point,size})=>{
      const center=point.clone().applyMatrix4(object.matrixWorld).project(camera);
      const worldSize=object.getWorldScale(new THREE.Vector3());
      const distance=camera.position.distanceTo(object.getWorldPosition(new THREE.Vector3()));
      const radius=Math.max(22,size*Math.max(worldSize.x,worldSize.y,worldSize.z)*container.clientHeight/(2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))));
      return {code,x:(center.x+1)*container.clientWidth/2,y:(1-center.y)*container.clientHeight/2,z:center.z,radius};
    });
  }
  function gameboyKeyAt(event) {
    const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    let nearest=null,distance=Infinity;
    for(const key of gameboyControlPoints()) {
      if(key.z<=-1||key.z>=1||key.x<0||key.x>rect.width||key.y<0||key.y>rect.height||Math.abs(x-key.x)>key.radius||Math.abs(y-key.y)>key.radius)continue;
      const d=(x-key.x)**2+(y-key.y)**2;if(d<distance){distance=d;nearest=key.code;}
    }
    return nearest;
  }
  pointerControls = createRoomPointerControls(canvas, {
    hit, canDrag: () => !disposed && !focusedScreen && !reducedMotion.matches,
    canBackgroundTap: () => !disposed && !!focusedScreen, onBackgroundTap,
    keyAt: gameboyKeyAt, onKey: (code,down) => {const active=onPhysicalKey(code,down);setKey(code,typeof active==='boolean'?active:down);},
    onLook: (x,y) => desiredLook.set(x,y), document, window,
  });
  const motionChanged = () => { if(reducedMotion.matches)resetLook(); };
  if(reducedMotion.addEventListener) {
    reducedMotion.addEventListener('change',motionChanged);
    disconnectMotion = () => reducedMotion.removeEventListener('change',motionChanged);
  } else if(reducedMotion.addListener) {
    reducedMotion.addListener(motionChanged);
    disconnectMotion = () => reducedMotion.removeListener(motionChanged);
  }
  function animate(time) {
    if (disposed) return;
    const delta = lastTime ? Math.min((time - lastTime) / 1000, .1) : .016; lastTime = time;
    const alpha = reducedMotion.matches ? 1 : 1 - Math.exp(-5 * delta);
    basePosition.lerp(desiredPosition, alpha); target.lerp(desiredTarget, alpha);
    // A separate bounded offset never accumulates into the fitted camera pose.
    // Exponential spring return is frame-rate independent and does not overshoot.
    if(reducedMotion.matches || focusedScreen)look.set(0,0);
    else look.lerp(desiredLook,1-Math.exp(-10*delta));
    if(look.lengthSq()<1e-10 && desiredLook.lengthSq()===0)look.set(0,0);
    lookOffset.copy(basePosition).sub(target).applyAxisAngle(worldUp,-look.x*.04);
    lookRight.crossVectors(worldUp,lookOffset).normalize();
    // Positive pointer Y means look down, matching the horizontal look direction.
    lookOffset.applyAxisAngle(lookRight,-look.y*.025);
    camera.position.copy(target).add(lookOffset);camera.lookAt(target);
    updateDecorations(delta);
    try { renderer.render(scene, camera); } catch (error) { fail(error); return; }
    const active=activeScreen();
    const aspectOf=surface=>{const size=surface.getWorldScale(new THREE.Vector3());return surface.geometry.parameters.width*size.x/(surface.geometry.parameters.height*size.y);};
    onLayout({laptop:screenCorners(laptopScreen),machine:screenCorners(active),laptopAspect:aspectOf(laptopScreen),machineAspect:aspectOf(active),gameboyControls:gameboyControlPoints()});
    animation = requestAnimationFrame(animate);
  }
  function fail(error) {
    if (disposed) return;
    dispose();
    onError(error);
  }
  const contextLost = event => {
    event.preventDefault();
    fail(new Error('The browser lost its WebGL context. The editor and emulator are still available.'));
  };
  canvas.addEventListener('webglcontextlost', contextLost);
  setMachine(shelfMachines[initialMachine]?initialMachine:'dos');basePosition.copy(desiredPosition);camera.position.copy(desiredPosition);target.copy(desiredTarget);camera.lookAt(target);animation=requestAnimationFrame(animate);
  return {
    setMachine, setOverview, setFrame, setScreenMessage, focusScreen, setKey, releaseKeys, triggerDecoration, setAmbientMotion,
    releasePointerKeys: () => pointerControls?.releaseKeys(),
    setPhysicalControlsEnabled(value) { physicalControlsEnabled=!!value; if(!physicalControlsEnabled)pointerControls?.releaseKeys(); },
    get stats() { return { machine, overview, focusedScreen, layoutProfile, reducedRendering:reduced, theme:'restoration-loft', decorations:{...decorationState}, ambientMotion, staticBatch, hardwareBatch, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, drawCalls: renderer.info.render.calls }; },
    dispose
  };
  function dispose() {
      if (disposed) return; disposed = true; cancelAnimationFrame(animation);
      disconnectResize(); disconnectMotion(); pointerControls?.dispose();
      canvas.removeEventListener('webglcontextlost', contextLost);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      for (const material of materials) material.dispose(); for (const texture of textures) texture.dispose();
      renderer.dispose(); canvas.remove();
  }
  } catch (error) {
    cancelAnimationFrame(animation); disconnectResize(); disconnectMotion(); pointerControls?.dispose();
    scene.traverse(object => { if (object.geometry) object.geometry.dispose(); });
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    renderer.dispose(); canvas.remove();
    throw error;
  }
}
