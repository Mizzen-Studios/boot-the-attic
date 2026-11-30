import {IBM_MODEL_F_KEY} from './room-teardown-catalog.mjs';
import { buildTeardownTools } from './room-teardown-tools.mjs';
import * as THREE from './vendor/three.module.js';
import { createRoomPointerControls } from './room-pointer-controls.js';
import { C64_WIDTH, C64_HEIGHT, C64_KEYS } from './emulators/c64-format.mjs';
import { ATARI800_MACHINE_KEYS } from './emulators/atari800-media.mjs';
import { SPECTRUM_KEYS } from './emulators/spectrum-format.mjs';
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
export function createRoomScene(container, { onMachine = () => {}, onDisks = () => {}, onScreen = () => {}, onWorkbench = () => {}, onLayout = () => {}, onError = () => {}, onDecoration = () => {}, onTeardown = () => {}, onTeardownRequest = () => {}, onTeardownError = onError, initialTeardownBuilder = null, onBackgroundTap = () => {}, onPhysicalKey = () => {}, onPhysicalAction = () => {}, onControls = onScreen, initialMachine = 'dos' } = {}) {
  const compact = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const { renderer, reduced } = createCompatibleRenderer(THREE.WebGLRenderer, compact);
  const canvas = renderer.domElement, scene = new THREE.Scene();
  const materials = new Set(), textures = new Set(), releaseTeardownEffects = new Set();
  let observer = null, animation, pointerControls = null, disconnectMotion = () => {}, disconnectResize = () => {}, disconnectContext = () => {};
  let disposed = false;
  // Cancels the idle teardown preparation. Replaced once the teardown section is built.
  let cancelTeardownPrep = () => {}, hideSideControls = () => {};
  // Startup, frame failure and explicit disposal share one idempotent release
  // path. A broken resource must not strand the remaining independent owners.
  /** @returns {unknown[]} */
  function cleanup() {
    if (disposed) return [];
    disposed = true;
    /** @type {unknown[]} */ const errors = [];
    /** @param {()=>void} action */
    const attempt = action => { try { action(); } catch (error) { errors.push(error); } };
    attempt(() => cancelAnimationFrame(animation));
    attempt(() => cancelTeardownPrep());
    attempt(() => container.removeAttribute?.('aria-busy'));
    attempt(() => hideSideControls());
    attempt(disconnectResize); attempt(disconnectMotion); attempt(disconnectContext);
    attempt(() => pointerControls?.dispose());
    for(const release of releaseTeardownEffects)attempt(release);
    releaseTeardownEffects.clear();
    const geometries = new Set();
    attempt(() => scene.traverse(object => { if (object.geometry) geometries.add(object.geometry); }));
    for (const resource of [...geometries, ...materials, ...textures]) attempt(() => resource.dispose());
    materials.clear();textures.clear();
    attempt(() => renderer.dispose()); attempt(() => canvas.remove());
    return errors;
  }
  try {
  // Keep the ordinary mobile room lightweight. A close PCB inspection needs
  // denser edges and fine pads, but cap the extra buffer on large displays.
  let renderScale=0;
  function updateRenderScale(inspecting,w=container.clientWidth,h=container.clientHeight){
    const dpr=window.devicePixelRatio||1,normal=Math.min(dpr,reduced?1:1.7);
    const scale=inspecting&&compact?Math.min(dpr,2,Math.sqrt(1_800_000/Math.max(1,w*h))):normal;
    if(scale!==renderScale){renderer.setPixelRatio(scale);renderScale=scale;}
  }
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
  // Persistent PCB inspection, separate from the springing look: orbit holds yaw
  // and pitch in radians, pan a world-space target offset. Both are cleared by resetLook.
  const orbit = new THREE.Vector2(), orbitDesired = new THREE.Vector2(), pan = new THREE.Vector3(), panDesired = new THREE.Vector3();
  const lookOffset = new THREE.Vector3(), lookRight = new THREE.Vector3(), worldUp = new THREE.Vector3(0,1,0);
  // Teardown wheel zoom: 1 is the fitted shot, smaller moves the camera closer.
  const TEARDOWN_ZOOM_MIN=.3;
  // The IBM 5150 planar is large and dense, so its main board allows a much
  // closer inspection than the other boards. The fitted default is unchanged.
  const TEARDOWN_ZOOM_MIN_IBM_PLANAR=.16;
  // Even at the closest zoom the IBM planar's target stays this far (world units)
  // from the camera, which is six times the 0.05 near plane. Surfaces rise only a
  // little above the target, so the physical board never reaches the near plane.
  const TEARDOWN_IBM_MIN_TARGET_DISTANCE=.30;
  // The IBM planar's fitted view is solved against the real geometry of the view,
  // leaving this fraction of the viewport width and height. Never farther than the nominal fit.
  const TEARDOWN_IBM_FIT_WIDTH=.94,TEARDOWN_IBM_FIT_HEIGHT=.92,TEARDOWN_IBM_FIT_LIMIT=.85;
  let teardownZoom=1, desiredZoom=1, zoomKey='', teardownFitDistance=0, teardownPanLimit=0;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clickables = [];
  // Layout, machine visibility and tool seats change between rendered frames.
  // Raycasts must not use the previous frame's world matrices after such a change.
  let pickStale = true;
  function syncPickState() { if (pickStale) { scene.updateMatrixWorld(true); pickStale = false; } }
  let shelfHitBounds = [];
  let focusedScreen = null, physicalControlsEnabled = true;
  const gameboyButtons = [], controlRegions = [], joystickControls = [];
  const keyMeshes = { laptop: new Map(), machine: new Map() };
  const joystickPivots=[], dpadPivots=[], pressedMachineKeys=new Set();
  const actionPressVisual=Symbol('action press');
  const physicalRows = [['Escape','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','Backspace','Delete'],['Tab','KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP','BracketLeft','BracketRight','Backslash','Enter'],['CapsLock','KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon','Quote','Enter','ArrowUp','Home'],['ShiftLeft','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period','Slash','ShiftRight','ArrowLeft','ArrowDown','ArrowRight']];
  function registerKey(object, code, kind='machine', axis='y') {
    if (!code) return; object.userData.keyCodes=[...(object.userData.keyCodes||[]),code];object.userData.keyKind=kind; const entry={object,axis,rest:object.position[axis]};
    if (!keyMeshes[kind].has(code)) keyMeshes[kind].set(code,[]); keyMeshes[kind].get(code).push(entry);
  }
  function setKey(code, down, kind='machine') {
    if(kind==='machine') {
      if(down)pressedMachineKeys.add(code);else pressedMachineKeys.delete(code);
      for(const pivot of dpadPivots) {
        pivot.rotation.x=(Number(pressedMachineKeys.has('ArrowDown'))-Number(pressedMachineKeys.has('ArrowUp')))*.15;
        pivot.rotation.y=(Number(pressedMachineKeys.has('ArrowRight'))-Number(pressedMachineKeys.has('ArrowLeft')))*.15;
      }
      for(const pivot of joystickPivots) {
        pivot.userData.tiltX=(Number(pressedMachineKeys.has('ArrowDown'))-Number(pressedMachineKeys.has('ArrowUp')))*.18;
        pivot.userData.tiltZ=(Number(pressedMachineKeys.has('ArrowLeft'))-Number(pressedMachineKeys.has('ArrowRight')))*.18;
        if(reducedMotion.matches){pivot.rotation.x=pivot.userData.tiltX;pivot.rotation.z=pivot.userData.tiltZ;}
      }
    }
    paintKey(code,down,kind);
  }
  /** @param {string} code @param {boolean} down @param {'laptop'|'machine'} kind @param {string|symbol} [owner] */
  function paintKey(code,down,kind,owner=code) {
    for(const key of keyMeshes[kind]?.get(code)||[]) {
      const active=key.object.userData.pressedKeys||=new Set();
      if(down)active.add(owner);else active.delete(owner);
      if(!key.object.userData.rocker)key.object.position[key.axis]=key.rest-(active.size ? .016 : 0);
    }
  }
  function releaseKeys() { for(const code of [...pressedMachineKeys])setKey(code,false); for(const kind of Object.keys(keyMeshes)) for(const code of keyMeshes[kind].keys()) setKey(code,false,kind); }
  let ambientMotion=true,decorationTime=0;
  const decorationState={mug:false,ghost:false,lamp:true},decorationAge={mug:0,ghost:0};
  let presentationEnabled = true;
  let overview = false, machine = 'dos', lastTime = 0;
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
  // Original functional silkscreen. One shared atlas batches small markings on every device.
  const hardwareWords=['A','B','SELECT','START','POWER','RESET','BATTERY','DOT MATRIX','PHONES','VOLUME','CONTRAST','OFF  ON','1','2','COLOR','GAME SELECT','GAME RESET','OPTION','SYSTEM RESET','64K PERSONAL COMPUTER','8-BIT COMPUTER','48K PERSONAL COMPUTER','ENTERTAINMENT SYSTEM','DRIVE A','DRIVE B','PERSONAL COMPUTER','BRIGHT','DISPLAY','FIRE'];
  const printCanvas=document.createElement('canvas');printCanvas.width=1024;printCanvas.height=512;
  const printContext=printCanvas.getContext('2d');printContext.fillStyle='#ffffff';printContext.textAlign='center';printContext.textBaseline='middle';printContext.font='bold 22px sans-serif';
  hardwareWords.forEach((word,i)=>printContext.fillText(word,(i%4)*256+128,Math.floor(i/4)*64+32,244));
  const printSpans=hardwareWords.map(word=>Math.min(244,printContext.measureText?.(word).width||word.length*15)+8);
  const printTexture=new THREE.CanvasTexture(printCanvas);printTexture.name='original-hardware-silkscreen';printTexture.colorSpace=THREE.SRGBColorSpace;printTexture.anisotropy=4;textures.add(printTexture);
  const printMaterials=new Map();
  function hardwareMark(word,w,h,x,y,z,parent,color='#393b4d',top=false,angle=0) {
    color=['#393b4d','#33344f','#4e514d','#333c39','#383b2e','#514632','#73756b','#75766d'].includes(color)?'#393b4d':'#d2c9b6';
    if(!printMaterials.has(color)){const material=new THREE.MeshBasicMaterial({map:printTexture,color,transparent:true,alphaTest:.1,depthWrite:false,toneMapped:false});materials.add(material);printMaterials.set(color,material);}
    const index=hardwareWords.indexOf(word),col=index%4,row=Math.floor(index/4),geometry=new THREE.PlaneGeometry(w,h),uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(col*256+128+(uv.getX(i)-.5)*printSpans[index])/1024,1-(row*64+32+(.5-uv.getY(i))*34)/512);
    const mark=mesh(geometry,printMaterials.get(color),x,y,z,parent);mark.castShadow=mark.receiveShadow=false;
    if(top)mark.rotation.x=-Math.PI/2;mark.rotation.z=angle;
    parent.userData.hardwareMarks||=[];parent.userData.hardwareMarks.push(word);return mark;
  }
  function interactive(object, callback) {
    // A second tap on already focused hardware must not release held play keys.
    object.userData.action = callback===onScreen ? () => {if(focusedScreen!=='machine'&&!(focusedScreen==='controls'&&hasJoystick()))onScreen();}
      : callback===onControls ? () => {if(focusedScreen!=='controls'&&!(focusedScreen==='machine'&&hasJoystick()))onControls();}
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
  // Floorboards stop at the inside wall; they cannot extend through the window.
  const floor=new THREE.Group();floor.name='interior-floorboards';loft.add(floor);
  for (let i = 0; i < 21; i++) box(.36, .05, 5.70, -3.8 + i * .38, .01, 1.20, i%3?edgeWood:oakDark, floor);
  const floorBounds=new THREE.Box3().setFromObject(floor);floor.userData.bounds={back:floorBounds.min.z,front:floorBounds.max.z};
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
  beam([-5.30,5.28,-1.4],[-1.25,5.55,-1.4],.29,.48,rafters);
  beam([-5.30,5.43,.1],[-1.05,5.85,.1],.23,.42,rafters);
  rafters.userData.clearanceFloor=new THREE.Box3().setFromObject(rafters).min.y;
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
  box(1.13,.17,.018,0,.107,.374,caseMat,pcBase);
  for(const [i,x] of [[0,.02],[1,.36]]) {
    roundBox(.31,.13,.022,x,.11,.390,black,pcBase,.006);
    box(.27,.015,.013,x,.12,.406,black,pcBase);
    box(.08,.012,.017,x+.06,.091,.412,caseMat,pcBase);
    box(.012,.009,.009,x-.11,.073,.408,mat('#ab4934'),pcBase);
    hardwareMark(i?'DRIVE B':'DRIVE A',.14,.018,x,.157,.408,pcBase,'#c7c3ac');
  }
  for(let i=0;i<11;i++)box(.012,.11,.008,-.53+i*.026,.105,.389,black,pcBase);
  pcBase.userData.hardwareDesign={driveBays:2,arrangement:'side-by-side 5.25-inch',frontVentSlots:11};
  const crt = new THREE.Group(); crt.name = 'shared-crt'; mainComputer.add(crt);
  cylinder(.16, .09, 0, .25, -.04, black, crt);
  const monitorFoot=roundBox(.66,.09,.48,0,.165,-.04,caseMat,crt,.025);monitorFoot.name='crt-restoration-foot';monitorFoot.visible=false;
  roundBox(1.15, .89, .64, 0, .72, -.07, caseMat, crt, .07);
  roundBox(.86,.68,.18,0,.73,-.41,caseMat,crt,.045);
  for(let i=0;i<14;i++){box(.009,.005,.19,-.39+i*.06,1.169,-.12,black,crt);box(.007,.13,.012,.576,.78,-.30+i*.025,black,crt);}
  for(const x of [.38,.44])cylinder(.019,.015,x,.322,.272,black,crt).rotation.x=Math.PI/2;
  hardwareMark('BRIGHT',.09,.015,.40,.287,.278,crt,'#383b2e');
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
  const keyNames = ['',...new Set(physicalRows.flat()),'Space','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','ControlLeft','AltLeft','RUN STOP','SHIFT LOCK','RESTORE','CRSR ↑↓','CRSR ←→','CAPS SHIFT','SYMBOL SHIFT','BREAK SPACE','SYSTEM RESET','OPTION','SELECT','START'];
  const keyShort = code => ({Escape:'ESC',Backspace:'BACK',Delete:'DEL',CapsLock:'CAPS',ShiftLeft:'SHIFT',ShiftRight:'SHIFT',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',BracketLeft:'[',BracketRight:']',Backslash:'\\',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Minus:'−',Equal:'=',Enter:'RETURN',Tab:'TAB',Home:'HOME',ControlLeft:'CTRL',AltLeft:'ALT',Space:''}[code] ?? code.replace(/^(Key|Digit)/,''));
  function keyAtlas(dark) {
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
    const ctx=canvas.getContext('2d');ctx.fillStyle=dark==='amber'?'#c4a357':dark==='spectrum'?'#343943':dark==='mid'?'#aeb09c':dark?'#48443b':'#cbc4ad';ctx.fillRect(0,0,1024,512);
    ctx.fillStyle=dark==='amber'?'#423b28':dark==='mid'?'#3c4338':dark?'#e7ddc5':'#484337';ctx.font='bold 18px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    keyNames.forEach((code,i)=>{const text=keyShort(code),x=(i%16)*64+32,y=Math.floor(i/16)*64;
      if(text.includes(' ')){const words=text.split(' ');ctx.font='bold 11px monospace';words.forEach((w,j)=>ctx.fillText(w,x,y+18+j*12,57));ctx.font='bold 18px monospace';}else ctx.fillText(text,x,y+25,56);
    });
    if(dark==='spectrum'){
      const keywords={KeyQ:'PLOT',KeyW:'DRAW',KeyE:'REM',KeyR:'RUN',KeyT:'RAND',KeyY:'RETURN',KeyU:'IF',KeyI:'INPUT',KeyO:'POKE',KeyP:'PRINT',KeyA:'NEW',KeyS:'SAVE',KeyD:'DIM',KeyF:'FOR',KeyG:'GOTO',KeyH:'GOSUB',KeyJ:'LOAD',KeyK:'LIST',KeyL:'LET',KeyZ:'COPY',KeyX:'CLEAR',KeyC:'CONT',KeyV:'CLS',KeyB:'BORDER',KeyN:'NEXT',KeyM:'PAUSE'};
      ctx.font='bold 8px monospace';ctx.fillStyle='#a4be9b';for(const [code,word] of Object.entries(keywords)){const i=keyNames.indexOf(code);ctx.fillText(word,(i%16)*64+32,Math.floor(i/16)*64+46,58);}
    }
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;textures.add(map);
    const material=new THREE.MeshStandardMaterial({color:'#ffffff',map,roughness:.6});materials.add(material);return material;
  }
  const paleKeycap=keyAtlas(false),darkKeycap=keyAtlas(true),mutedKeycap=keyAtlas('mid'),amberKeycap=keyAtlas('amber'),rubberKeycap=keyAtlas('spectrum');
  function keycap(w,h,d,x,y,z,code,dark,parent) {
    const geometry=roundedBoxGeometry(w,h,d,.006),uv=geometry.attributes.uv,positions=geometry.attributes.position,normals=geometry.attributes.normal;
    const index=Math.max(0,keyNames.indexOf(code)),col=index%16,row=Math.floor(index/16);
    for(let i=0;i<uv.count;i++) {
      if(normals.getY(i)>.55)uv.setXY(i,(col+Math.max(.02,Math.min(.98,positions.getX(i)/w+.5)))/16,1-(row+Math.max(.02,Math.min(.98,positions.getZ(i)/d+.5)))/8);
      else uv.setXY(i,.01/16,1-.02/8);
    }
    const key=mesh(geometry,dark==='amber'?amberKeycap:dark==='spectrum'?rubberKeycap:dark==='mid'?mutedKeycap:dark?darkKeycap:paleKeycap,x,y,z,parent);key.userData.legend=keyShort(code);return key;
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
  function pcKeyboard(parent,x,y,z,scale=1,style=beige) {
    const g=new THREE.Group();g.position.set(x,y,z);g.scale.setScalar(scale);parent.add(g);
    roundBox(1.42,.075,.43,0,0,0,style,g,.018);box(1.33,.005,.35,0,.040,-.005,black,g);
    const rows=[['Escape','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','Backspace'],['Tab','KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP','BracketLeft','BracketRight'],['ControlLeft','KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon','Quote','Enter'],['ShiftLeft','Backslash','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period','Slash','ShiftRight']];
    const add=(code,w,d,x,z,style='mid')=>{const key=keycap(w,.028,d,x,.055,z,code,style,g);if(parent===scene)registerKey(key,code);return key;};
    rows.forEach((codes,row)=>{let cursor=-.43;const unit=(.84-(codes.length-1)*.005)/codes.reduce((n,c)=>n+(['ShiftLeft','ShiftRight','Enter','Backspace','ControlLeft'].includes(c)?1.5:1),0);for(const code of codes){const w=unit*(['ShiftLeft','ShiftRight','Enter','Backspace','ControlLeft'].includes(code)?1.5:1);add(code,w,.057,cursor+w/2,-.14+row*.074,false);cursor+=w+.005;}});
    for(let row=0;row<5;row++)for(let col=0;col<2;col++)add('F'+(row*2+col+1),.063,.056,-.611+col*.077,-.146+row*.072);
    const pad=[['Delete','Home','ArrowUp'],['Digit7','Digit8','Digit9'],['Digit4','Digit5','Digit6'],['Digit1','Digit2','Digit3'],['Digit0','Period','Enter']];
    pad.forEach((codes,row)=>codes.forEach((code,col)=>{const key=add(code,.060,.056,.47+col*.07,-.146+row*.072,false);key.userData.physicalCode=code.startsWith('Digit')?code.replace('Digit','Numpad'):code==='Period'?'NumpadDecimal':code==='Enter'?'NumpadEnter':code;const arrow={Digit4:'ArrowLeft',Digit2:'ArrowDown',Digit6:'ArrowRight',Digit8:'ArrowUp'}[code];if(arrow&&parent===scene)registerKey(key,arrow);}));
    add('AltLeft',.075,.049,-.37,.152);add('Space',.54,.049,-.035,.152,false);add('CapsLock',.095,.049,.325,.152);
    g.userData.hardwareDesign={functionBank:'left 2 by 5',numericPad:'right',layout:'early PC-style'};return g;
  }
  function pcMiniature(parent,style) {
    roundBox(.76,.135,.42,0,.067,0,style,parent,.010);
    for(const x of [.04,.25]){box(.19,.078,.013,x,.076,.217,black,parent);box(.15,.008,.009,x,.080,.226,style,parent);}
    for(let i=0;i<8;i++)box(.007,.065,.008,-.31+i*.025,.067,.216,black,parent);
    roundBox(.63,.45,.38,0,.37,-.035,style,parent,.026);roundBox(.50,.33,.018,-.02,.38,.164,black,parent,.012);
    label('PC',.24,.09,-.02,.38,.178,parent,'#a2b68a');
    for(const y of [.26,.31,.36])cylinder(.009,.008,.275,y,.162,black,parent).rotation.x=Math.PI/2;
    pcKeyboard(parent,0,.035,.31,.53,style);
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
    const rows=[['Escape','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Equal','Minus','Backslash','Home','Backspace'],['ControlLeft','KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP','BracketLeft','BracketRight','ArrowUp','RESTORE'],['RUN STOP','SHIFT LOCK','KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon','Quote','Equal','Enter'],['AltLeft','ShiftLeft','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period','Slash','ShiftRight','CRSR ↑↓','CRSR ←→']];
    const binding={'RUN STOP':'Escape','SHIFT LOCK':'C64ShiftLock',RESTORE:'Delete','CRSR ↑↓':'ArrowDown','CRSR ←→':'ArrowRight'};
    rows.forEach((codes,row)=>{
      const units=codes.map(code=>['ControlLeft','RESTORE','Enter','ShiftLeft','ShiftRight'].includes(code)?1.45:1),unit=(1.17-(codes.length-1)*.006)/units.reduce((a,b)=>a+b,0);let cursor=-.63;
      codes.forEach((code,col)=>{const width=unit*units[col],key=keycap(width,.027,.067,cursor+width/2,.166,-.095+row*.079,code,true,g);cursor+=width+.006;
        if(parent===scene){key.name='c64-key';registerKey(key,binding[code]||code);if(code==='CRSR ↑↓')registerKey(key,'ArrowUp');if(code==='CRSR ←→')registerKey(key,'ArrowLeft');}
      });
    });
    for(let row=0;row<4;row++) {
      const key=keycap(.09,.028,.069,.615,.166,-.095+row*.079,['F1','F3','F5','F7'][row],'mid',g);key.name='c64-function-key';if(parent===scene)registerKey(key,['F1','F3','F5','F7'][row]);
    }
    const space=keycap(.64,.027,.055,-.06,.166,.225,'Space',true,g);space.name='c64-spacebar';if(parent===scene)registerKey(space,'Space');
    for(let i=0;i<4;i++)box(1.28,.004,.007,0,.159,-.27+i*.013,mat('#83765e'),g);
    box(1.38,.006,.55,0,.06,0,mat('#877b63'),g);
    g.userData.hardwareDesign={keyboard:'four staggered rows',cursorPair:true,functionColumn:4};
    const badge = label('64K PERSONAL COMPUTER', .41, .041, -.38, .161, -.225, g, '#e5dec6', '#544b3c'); badge.rotation.x = -Math.PI / 2;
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
    box(1.29,.012,.40,-.065,.161,.12,black,g);
    // Keycaps slide around real dark switch guides. Batch the guides together
    // so seating the 57 keys does not add a draw call per key.
    const stemMat=mat('#2e2e2b',{roughness:.7});
    const guides=new THREE.Group();guides.name='atari800-key-guides';guides.position.y=.14;g.add(guides);
    const seatedKey=(w,h,d,x,y,z,code,style)=>{
      const key=keycap(w,h,d,x,y,z,code,style,g);
      const stem=box(Math.min(w*.5,.034),.040,Math.min(d*.5,.030),x,y-h/2-.020+.002-guides.position.y,z,stemMat,guides);
      stem.castShadow=false;
      return key;
    };
    const rows=[['Escape','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','Backspace'],['Tab','KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP','BracketLeft','BracketRight','Enter'],['ControlLeft','KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon','Quote','Backslash'],['ShiftLeft','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period','Slash','ShiftRight']];
    rows.forEach((codes,row)=>{let x=-.66;const unit=(1.18-(codes.length-1)*.008)/codes.reduce((n,c)=>n+(['ControlLeft','ShiftLeft','ShiftRight','Enter'].includes(c)?1.5:1),0);
      for(const code of codes){const w=unit*(['ControlLeft','ShiftLeft','ShiftRight','Enter'].includes(code)?1.5:1),key=seatedKey(w,.032,.071,x+w/2,.19,-.02+row*.082,code,true);x+=w+.008;if(live){registerKey(key,code);const arrow={Minus:'ArrowUp',Equal:'ArrowDown',BracketLeft:'ArrowLeft',BracketRight:'ArrowRight'}[code];if(arrow)registerKey(key,arrow);}}
    });
    const space=seatedKey(.65,.031,.05,-.08,.19,.305,'Space',true);if(live)registerKey(space,'Space');
    for(let i=0;i<22;i++)box(.011,.006,.20,-.65+i*.060,.299,-.235,trim,g);
    box(1.31,.006,.009,0,.302,-.115,trim,g);
    roundBox(.75,.008,.10,-.12,.301,-.08,shell,g,.012);
    for(const [i,text] of ['SYSTEM RESET','OPTION','SELECT','START'].entries()){
      const key=seatedKey(.13,.030,.066,.637,.191,-.02+i*.082,text,'amber');key.name='atari800-system-key';
      if(live)registerKey(key,['AtariSystemReset','F2','F3','F4'][i]);
    }
    batchStaticLoft(guides);guides.userData.staticBatch=true;guides.userData.keepUnbatched=true;
    hardwareMark('8-BIT COMPUTER',.40,.035,-.37,.315,-.09,g,'#514632',true);
    for(let i=0;i<4;i++)roundBox(.095,.030,.012,-.52+i*.15,.071,.391,black,g,.005);
    g.userData.hardwareDesign={systemKeyColumn:['SYSTEM RESET','OPTION','SELECT','START'],rearCover:'vented',controllerPorts:4};
    return g;
  }
  const deskAtari800=atari800Computer(scene,1.45,true);deskAtari800.name='atari800-keyboard';deskAtari800.position.set(1.60,.99,.78);deskAtari800.rotation.y=-.035;deskAtari800.visible=false;interactive(deskAtari800,onControls);
  const deskC64 = breadbin(scene); deskC64.name = 'c64-breadbin'; deskC64.position.set(1.60, 1.005, .78); deskC64.scale.setScalar(1.52); deskC64.rotation.y = -.035; deskC64.visible = false;
  const handheldCase = mat('#c4c3b7');
  const handheldBezel = mat('#58565e');
  const buttonRed = mat('#822547');
  const lcd = mat('#93a65f');
  // Front-facing portrait shell, inset LCD, cross pad, A/B and Start/Select.
  function handheld(parent, scale = 1, liveMaterial = null) {
    const g = new THREE.Group(); g.scale.setScalar(scale); parent.add(g);
    // 90:149:33 proportions; the lower-right corner has the characteristic broad sweep.
    const shape=new THREE.Shape();shape.moveTo(-.31,0);shape.lineTo(.19,0);shape.quadraticCurveTo(.35,0,.35,.16);shape.lineTo(.35,1.12);shape.quadraticCurveTo(.35,1.16,.31,1.16);shape.lineTo(-.31,1.16);shape.quadraticCurveTo(-.35,1.16,-.35,1.12);shape.lineTo(-.35,.04);shape.quadraticCurveTo(-.35,0,-.31,0);
    const shellGeometry=new THREE.ExtrudeGeometry(shape,{depth:.232,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.009,bevelThickness:.009,curveSegments:8});
    mesh(shellGeometry,handheldCase,0,0,-.116,g).name='gameboy-case-body';
    roundBox(.699,1.05,.006,0,.585,-.012,mat('#a8a99f'),g,.03);
    const face=new THREE.Group();face.name='gameboy-front-assembly';g.add(face);
    roundBox(.596,.458,.026,0,.846,.137,handheldBezel,face,.026);
    roundBox(.401,.362,.009,0,.851,.154,black,face,.003);
    const display=mesh(new THREE.PlaneGeometry(.382,.382*144/160),liveMaterial||lcd,0,.851,.161,face);display.castShadow=false;display.name='gameboy-lcd-glass';
    hardwareMark('DOT MATRIX',.205,.020,.052,1.047,.153,face,'#c9c9c5');
    for(const y of [1.049,1.039]){box(.11,.002,.002,-.19,y,.153,mat('#96747f'),face);box(.064,.002,.002,.246,y,.153,mat('#96747f'),face);}
    cylinder(.011,.006,-.247,.895,.156,mat('#be3a31',{emissive:'#7a211c',emissiveIntensity:.25}),face).rotation.x=Math.PI/2;
    hardwareMark('BATTERY',.072,.014,-.247,.866,.155,face,'#d2d0d0');
    hardwareMark('DOT MATRIX',.25,.034,-.18,.574,.129,face,'#33344f');
    const control=(object,code,point,size)=>{if(liveMaterial){registerKey(object,code,'machine','z');gameboyButtons.push({object,code,point,size});}};
    // Recesses sit behind the movable controls, so raycasts still strike the real keycap.
    roundBox(.068,.189,.004,-.205,.371,.129,mat('#a8a99f'),face,.006);roundBox(.189,.068,.004,-.205,.371,.129,mat('#a8a99f'),face,.006);
    const rocker=new THREE.Group();rocker.name='gameboy-dpad-rocker';rocker.position.set(-.205,.371,.150);face.add(rocker);if(liveMaterial)dpadPivots.push(rocker);
    const vertical=roundBox(.055,.177,.032,0,0,0,black,rocker,.006);vertical.userData.rocker=true;control(vertical,'ArrowUp',new THREE.Vector3(0,.063,.018),.033);control(vertical,'ArrowDown',new THREE.Vector3(0,-.063,.018),.033);
    const horizontal=roundBox(.177,.055,.034,0,0,.001,black,rocker,.006);horizontal.userData.rocker=true;control(horizontal,'ArrowLeft',new THREE.Vector3(-.063,0,.019),.033);control(horizontal,'ArrowRight',new THREE.Vector3(.063,0,.019),.033);
    for(const [x,y,code,text] of [[.145,.350,'KeyX','B'],[.263,.405,'KeyZ','A']]) {
      const recess=cylinder(.052,.006,x,y,.130,mat('#a8a99f'),face);recess.rotation.x=Math.PI/2;
      const button=cylinder(.043,.028,x,y,.150,buttonRed,face);button.rotation.x=Math.PI/2;button.name='gameboy-front-'+code;control(button,code,new THREE.Vector3(0,.016,0),.047);
      hardwareMark(text,.043,.032,x+.028,y-.067,.129,face,'#33344f',false,.40);
    }
    for(const [x,code,text] of [[-.095,'ShiftRight','SELECT'],[.026,'Enter','START']]) {
      const recess=roundBox(.100,.040,.006,x,.194,.129,mat('#a8a99f'),face,.014);recess.rotation.z=.40;
      const button=roundBox(.086,.025,.022,x,.194,.145,handheldBezel,face,.011);button.rotation.z=.40;button.name='gameboy-front-'+code;control(button,code,new THREE.Vector3(0,0,.014),.045);
      hardwareMark(text,.10,.022,x+.012,.152,.129,face,'#33344f',false,.40);
    }
    for(let i=0;i<6;i++){const vent=roundBox(.010,.106,.006,.108+i*.032,.068+i*.014,.129,handheldBezel,face,.004);vent.rotation.z=.43;}
    hardwareMark('PHONES',.075,.014,0,.019,.130,face,'#75766d');
    box(.061,.013,.10,-.20,1.166,-.012,black,g);hardwareMark('OFF  ON',.12,.014,-.20,1.127,.129,face,'#73756b');
    for(const x of [-.351,.351]){const dial=cylinder(.035,.012,x,.77,-.02,black,g);dial.rotation.z=Math.PI/2;}
    g.userData.hardwareDesign={dimensions:[90,149,33],screenCentered:true,dpadSpan:.177,buttonLabels:['A','B','SELECT','START'],speakerSlots:6};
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
    roundBox(.76,.16,.54,0,.08,0,consoleDark,g,.008);
    roundBox(.76,.1,.54,0,.21,0,consoleGrey,g,.008);
    box(.43,.002,.22,-.125,.262,.10,mat('#d0d0c9'),g);
    box(.45,.005,.006,-.12,.263,-.011,black,g);
    box(.47, .067, .02, -.1, .21, .28, consoleGrey, g);
    box(.23, .1, .014, .22, .21, .282, black, g);
    for(let i=0;i<12;i++)box(.18,.006,.008,.22,.264,-.20+i*.027,black,g);
    for (const x of [-.25, -.13]) box(.08, .025, .018, x, .055, .28, black, g);
    box(.014, .013, .018, -.31, .055, .28, consoleRed, g);
    hardwareMark('ENTERTAINMENT SYSTEM',.38,.025,-.12,.126,.283,g,'#a4312e');
    hardwareMark('POWER',.085,.016,-.25,.090,.292,g,'#4e514d');hardwareMark('RESET',.085,.016,-.13,.090,.292,g,'#4e514d');
    for(const [i,x] of [[0,.185],[1,.277]]){roundBox(.072,.036,.013,x,.05,.283,black,g,.006);hardwareMark(i?'2':'1',.018,.015,x,.081,.294,g,'#333c39');}
    g.userData.hardwareDesign={frontLoading:true,controllerPorts:2};
    return g;
  }
  function nesController(parent) {
    const liveKey=(object,code,point=new THREE.Vector3())=>{if(parent===deskNes){registerKey(object,code);controlRegions.push({object,code,point,size:.028});}};
    const g = new THREE.Group(); parent.add(g);
    roundBox(.64,.065,.26,0,.0325,0,consoleGrey,g,.012);
    box(.59, .012, .215, 0, .07, 0, consoleDark, g);
    // Put the NES pad in the same local face plane as Game Boy's rocker.
    // The mount turns that plane face-up without changing the shared tilt axes.
    const mount=new THREE.Group();mount.position.set(-.19,.085,0);mount.rotation.x=-Math.PI/2;g.add(mount);
    const rocker=new THREE.Group();rocker.name='nes-dpad-rocker';mount.add(rocker);
    if(parent===deskNes)dpadPivots.push(rocker);
    const vertical=box(.055,.15,.018,0,0,0,black,rocker);vertical.userData.rocker=true;
    liveKey(vertical,'ArrowUp',new THREE.Vector3(0,.055,.012));liveKey(vertical,'ArrowDown',new THREE.Vector3(0,-.055,.012));
    const horizontal=box(.15,.055,.018,0,0,.001,black,rocker);horizontal.userData.rocker=true;
    liveKey(horizontal,'ArrowLeft',new THREE.Vector3(-.055,0,.012));liveKey(horizontal,'ArrowRight',new THREE.Vector3(.055,0,.012));
    for(const x of [.14,.25])liveKey(cylinder(.038,.025,x,.088,.035,consoleRed,g),x===.14?'KeyX':'KeyZ');
    for(const x of [-.04,.045])liveKey(roundBox(.055,.015,.025,x,.084,.045,black,g,.009),x<0?'ShiftRight':'Enter');
    for(const z of [-.070,-.043,-.016])box(.20,.003,.017,0,.079,z,mat('#999b96'),g);
    for(const [word,x,w] of [['SELECT',-.043,.077],['START',.043,.068],['B',.14,.032],['A',.25,.032]])hardwareMark(word,w,.022,x,.080,word.length>1?.009:.100,g,'#e3ded0',true);
    g.userData.hardwareDesign={buttonLabels:['A','B','SELECT','START'],horizontalAB:true};
    return g;
  }
  const deskNes = new THREE.Group(); deskNes.name = 'nes-console-and-controller'; scene.add(deskNes); deskNes.visible = false;
  const consoleBody = nesConsole(deskNes); consoleBody.name = 'nes-console'; consoleBody.position.set(2.65, 1.0, .37); consoleBody.rotation.y=-.18;
  const controllerBody = nesController(deskNes); controllerBody.name = 'nes-controller'; controllerBody.position.set(1.35, 1.01, .85); controllerBody.scale.setScalar(1.6); controllerBody.rotation.y = -.09;interactive(controllerBody,onControls);
  // A genuine curved controller cord follows the responsive physical hardware.
  function nesCableGeometry() {
    const from=controllerBody.position.clone().add(new THREE.Vector3(0,.02,-.17)),to=consoleBody.position.clone().add(new THREE.Vector3(0,.02,.28));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from,from.clone().add(new THREE.Vector3(.28,0,-.16)),to.clone().add(new THREE.Vector3(-.24,0,.12)),to]),20,.008,6,false);
  }
  const nesCable=mesh(nesCableGeometry(),black,0,0,0,deskNes);nesCable.name='nes-controller-cable';
  function updateNesCable(){const next=nesCableGeometry();for(const name of ['position','normal','uv']){nesCable.geometry.attributes[name].array.set(next.attributes[name].array);nesCable.geometry.attributes[name].needsUpdate=true;}nesCable.geometry.computeBoundingSphere();nesCable.geometry.computeBoundingBox();next.dispose();}
  const mainKeyboard = pcKeyboard(scene, 1.50, 1.035, .85, 1.65);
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
  label('BOOT THE ATTIC',.31,.033,0,.345,.064,laptop,'#c8bc9f','#383d39');
  const editorKeyboard=keyboard(scene,-1.50,1.035,.86,1.92,beige,'laptop');editorKeyboard.name='editor-keyboard';editorKeyboard.rotation.y=.018;
  interactive(laptop,onWorkbench);interactive(editorKeyboard,onWorkbench);
  interactive(mainComputer,onScreen);interactive(mainKeyboard,onControls);interactive(deskC64,onControls);interactive(deskHandheld.group,onScreen);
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
    box(.84,.015,.13,0,.192,-.17,mat('#8f8c7f',{metalness:.5,roughness:.5}),g);
    roundBox(.27,.018,.12,0,.207,-.09,mat('#4b4740'),g,.009);
    box(.23,.015,.07,0,.218,-.09,black,g);
    for (let i=0;i<15;i++) box(.018,.009,.24,-.39+i*.055,.19,.06,mat('#393934'),g);
    for(const x of [-.36,-.25,.25,.36]){const toggle=box(.025,.045,.045,x,.21,-.17,brass,g);if(parent===deskAtari&&x>.2)registerKey(toggle,x===.36?'Enter':'ShiftRight');}
    box(.21,.15,.055,0,.26,-.09,black,g);
    hardwareMark('ENTERTAINMENT SYSTEM',.39,.035,0,.08,.302,g,'#dbc5a0');
    for(const [word,x] of [['POWER',-.36],['COLOR',-.25],['GAME SELECT',.25],['GAME RESET',.36]])hardwareMark(word,.10,.023,x,.224,-.222,g,'#eee9d9',true);
    hardwareMark('8-BIT COMPUTER',.17,.030,0,.285,-.060,g,'#c9bd9e');
    g.userData.hardwareDesign={switches:4,ribbedTop:true,woodFront:true};
    return g;
  }
  function atariJoystick(parent, live = parent===deskAtari) {
    const g = new THREE.Group(); parent.add(g);
    box(.30,.075,.30,0,.04,0,black,g); const pivot=new THREE.Group();pivot.position.y=.08;g.add(pivot);if(live)joystickPivots.push(pivot);cylinder(.035,.20,0,.09,0,black,pivot);const handle=cylinder(.07,.055,0,.21,0,black,pivot);if(live){handle.userData.dynamic=true;g.userData.physicalJoystick=true;handle.name='joystick-handle';joystickControls.push({group:g,handle,pivot});}
    cylinder(.082,.007,0,.083,0,mat('#64604d'),g);
    for(const [x,z] of [[-.11,.10],[.11,.10]])cylinder(.008,.003,x,.079,z,mat('#797b6f'),g);
    const fire=cylinder(.035,.018,-.09,.09,-.09,mat('#ad3527'),g);if(live)registerKey(fire,'Space'); return g;
  }
  const deskAtari = new THREE.Group(); deskAtari.name='atari2600-console-and-joystick'; scene.add(deskAtari); deskAtari.visible=false;
  const atariBody=atariConsole(deskAtari); atariBody.position.set(2.54,1.0,.60);atariBody.rotation.y=-.11;
  const atariStick=atariJoystick(deskAtari); atariStick.position.set(1.40,1.0,.86);atariStick.scale.setScalar(1.6);interactive(atariStick,onControls);interactive(atariBody,onControls);
  const computerStick=atariJoystick(scene,true);computerStick.name='computer-joystick';computerStick.position.set(3.08,1.0,1.18);computerStick.scale.setScalar(1.20);interactive(computerStick,onControls);

  // Original low-poly 48K rubber-key Spectrum; no branded artwork or ROM assets.
  function spectrumKeyboard(parent, scale = 1, live = false) {
    const g = new THREE.Group(); parent.add(g); g.scale.setScalar(scale);
    const charcoal = mat('#222329'), rubber = mat('#3c3d43');
    roundBox(.92,.065,.56,0,.04,0,charcoal,g,.018);
    roundBox(.90,.008,.535,0,.075,0,mat('#2d3035'),g,.015);
    box(.87,.004,.008,0,.035,.279,black,g);
    hardwareMark('48K PERSONAL COMPUTER',.31,.024,-.25,.081,-.228,g,'#c5c6bd',true);
    const rows=[['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0'],['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP'],['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Enter'],['ShiftLeft','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','ShiftRight','Space']];
    const arrows={Digit5:'ArrowLeft',Digit6:'ArrowDown',Digit7:'ArrowUp',Digit8:'ArrowRight'};
    for(let row=0;row<4;row++)for(let col=0;col<10;col++) {
      const code=rows[row][col],legend=code==='ShiftLeft'?'CAPS SHIFT':code==='ShiftRight'?'SYMBOL SHIFT':code==='Space'?'BREAK SPACE':code,key=keycap(.067,.024,.052,-.373+col*.083,.093,-.14+row*.085,legend,'spectrum',g);
      if(live){registerKey(key,code);if(arrows[code])registerKey(key,arrows[code]);}
    }
    g.userData.hardwareDesign={rubberKeys:40,layout:'four rows of ten',layeredLegends:true};
    ['#df3042','#e9ba3a','#36a861','#4682d6'].forEach((color,i)=>box(.018,.006,.14,.345+i*.022,.078,.19,mat(color),g));
    return g;
  }
  const deskSpectrum=spectrumKeyboard(scene,1.8,true);deskSpectrum.name='spectrum-48k-keyboard';deskSpectrum.position.set(1.50,1.005,.78);deskSpectrum.rotation.y=-.035;deskSpectrum.visible=false;interactive(deskSpectrum,onControls);
  // Physical keycaps use their machine's real keyboard input, not the desktop
  // shortcut that happens to animate the same mesh. Unsupported controls stay inert.
  /** @param {Record<string, 'action'|'toggle'>} actions */
  function keyboardRegions(group, allowed, remap = {}, actions = {}) {
    group.traverse(object => {
      const codes=object.userData.keyCodes;
      if(!codes)return;
      const code=object.userData.physicalCode ?? remap[object.userData.legend] ?? codes[0];
      const kind=Object.hasOwn(actions,code)?actions[code]:null;
      if(!code || (!kind && allowed && !Object.hasOwn(allowed,code)))return;
      const bounds=new THREE.Box3().setFromBufferAttribute(object.geometry.attributes.position);
      const point=new THREE.Vector3(0,bounds.max.y+.002,0);
      object.userData.physicalCode=code;
      if(!codes.includes(code))registerKey(object,code);
      controlRegions.push({object,code,point,...(kind?{kind}:{}),size:Math.min(bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z)/2});
    });
  }
  keyboardRegions(mainKeyboard,null);
  keyboardRegions(deskC64,C64_KEYS,{'RESTORE':'C64Restore','CRSR ↑↓':'C64CursorDown','CRSR ←→':'C64CursorRight','':'C64Space'},{C64ShiftLock:'toggle'});
  keyboardRegions(deskSpectrum,SPECTRUM_KEYS);
  keyboardRegions(deskAtari800,ATARI800_MACHINE_KEYS,{ESC:'Backquote'},{AtariSystemReset:'action'});
  for(const group of [atariBody,atariStick,computerStick])group.traverse(object=>{
    const code=object.userData.keyCodes?.[0];if(code)controlRegions.push({object,code,point:new THREE.Vector3(0,.02,0),size:.035});
  });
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
      pcMiniature(g,miniMat);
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
    model.rotation.x=({c64:.66,atari:.58,atari2600:.48,spectrum:.62,nes:.27}[spec.id]||0);
    g.updateMatrixWorld(true);const modelBounds=new THREE.Box3().setFromObject(model);model.position.y+=(g.position.y+.018*g.scale.y-modelBounds.min.y)/g.scale.y;
    if(['c64','atari','atari2600','spectrum'].includes(spec.id)){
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
    disk.name=i?'blank-floppy':'project-floppy';
    const shell=new THREE.Shape();shell.moveTo(-.15,-.16);shell.lineTo(.15,-.16);shell.lineTo(.15,.13);shell.lineTo(.12,.16);shell.lineTo(-.15,.16);shell.closePath();
    const plastic=mat(i?'#344c62':'#282c2a',{roughness:.66});
    mesh(new THREE.ExtrudeGeometry(shell,{depth:.030,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.003,bevelThickness:.002}),plastic,0,0,-.015,disk);
    disk.userData.form={width:.30,height:.32,chamfer:true,shutterOpening:true};
    // Sliding steel shutter has a genuine rectangular aperture, with dark media behind it.
    const shutter=new THREE.Shape();shutter.moveTo(-.095,-.055);shutter.lineTo(.095,-.055);shutter.lineTo(.095,.055);shutter.lineTo(-.095,.055);shutter.closePath();
    const aperture=new THREE.Path();aperture.moveTo(-.033,-.041);aperture.lineTo(-.033,.041);aperture.lineTo(.016,.041);aperture.lineTo(.016,-.041);aperture.closePath();shutter.holes.push(aperture);
    mesh(new THREE.ExtrudeGeometry(shutter,{depth:.005,bevelEnabled:false}),mat('#a1a39b',{metalness:.75,roughness:.38}),0,.101,.020,disk);
    box(.049,.082,.002,-.0085,.101,.019,black,disk);
    for(const x of [-.122,.122]){box(.026,.026,.004,x,-.134,.019,black,disk);box(.020,.010,.005,x,-.141,.022,plastic,disk);}
    for(const x of [-.137,.137])box(.004,.20,.004,x,-.035,.019,plastic,disk);
    for(const x of [-.077,.079])box(.007,.006,.002,x,.139,.026,black,disk);
    box(.265,.125,.002,0,-.056,.018,paper,disk);
    const labelCanvas=document.createElement('canvas'),labelScale=reduced?1:2;labelCanvas.width=448*labelScale;labelCanvas.height=208*labelScale;
    const labelContext=labelCanvas.getContext('2d');labelContext.fillStyle='#fff2d1';labelContext.fillRect(0,0,labelCanvas.width,labelCanvas.height);
    labelContext.fillStyle='#17231d';labelContext.font=`bold ${85*labelScale}px Arial, sans-serif`;labelContext.textAlign='center';labelContext.textBaseline='middle';labelContext.fillText(i?'NEW':'PROJECTS',labelCanvas.width/2,labelCanvas.height/2,410*labelScale);
    const labelTexture=new THREE.CanvasTexture(labelCanvas);labelTexture.name=i?'disk-new-label':'disk-projects-label';labelTexture.colorSpace=THREE.SRGBColorSpace;labelTexture.anisotropy=4;textures.add(labelTexture);
    const labelMaterial=new THREE.MeshBasicMaterial({map:labelTexture,toneMapped:false});materials.add(labelMaterial);
    const diskLabel=mesh(new THREE.PlaneGeometry(.258,.119785714),labelMaterial,0,-.056,.020,disk);diskLabel.name=i?'new-disk-label':'projects-disk-label';diskLabel.castShadow=false;diskLabel.userData.keepUnbatched=true;
  }
  for(const x of [-.30,.30])for(const y of [.045,.14])cylinder(.014,.01,x,y,.198,brass,disks).rotation.x=Math.PI/2;
  // Both floppies and their holder move together; merge their inert materials
  // across disk groups while keeping named labels and validation metadata intact.
  const diskBatch=batchStaticLoft(disks);disks.userData.staticBatch=true;
  interactive(disks,onDisks);
  const lampAssembly=buildLoftLamp({root:loft,mesh,box,cylinder,segment,mat,materials,loftMaterials}),lamp=lampAssembly.light;scene.add(lamp);
  interactive(lampAssembly.switchGroup,()=>triggerDecoration('lamp'));lampAssembly.switchGroup.userData.decoration='lamp';
  // The old cloth-bound repair manuals stood at the back right of the desk.
  // A pot of screwdrivers now takes that spot: it rests entirely on the desk top.
  const tools=buildTeardownTools({box,mat,parent:scene,batch:batchStaticLoft});
  // Keep the closed tool seat fixed through shelf selections. Open exhibits
  // can still move it as needed to clear the removed cover.
  tools.group.position.set(3.35,.99,.01);
  // The pot opens the teardown and, only on a direct solid hit on the pot or any
  // tool in it (see toolSolidHit), closes it again.
  // A repeat tap while the accepted open is still loading is ignored; it must
  // not cancel that open. Closing needs an open board (or a machine/view change).
  interactive(tools.tool,()=>{
    if(teardown){setTeardown(false);return;}
    if(pendingTeardown)return;
    onTeardownRequest();setTeardown(true);
  });
  const teardownOriginals={dos:pcBase,nes:consoleBody,gameboy:deskHandheld.group,c64:deskC64,spectrum:deskSpectrum,atari:deskAtari800,atari2600:atariBody};
  const teardownBoards=new Map();
  let teardown=null, teardownLevel='open', selectedChip=null, hoveredChip=null, teardownLift=0;
  // Hover and pin presentation hints. Anchors are CSS viewport client coordinates.
  let hoverAction=null, hoverView=null, hoverAnchor=null, selectedAnchor=null, appliedHighlight=null, flipBack=null;
  function emitTeardown(){
    syncSideControls();
    if(!teardown){onTeardown(null);return;}
    const activeKey=teardown.activeView.photo.key;
    const state={id:machine,level:teardownLevel,spec:teardown.spec,selected:selectedChip,hovered:hoveredChip,view:activeKey};
    const hoveredView=hoveredChip?teardown.chips.get(hoveredChip)?.view.photo.key:hoverView;
    if(hoveredView)state.hoveredView=hoveredView;
    if(hoverAction&&!hoveredChip)state.boardAction=hoverAction;
    if(hoverAnchor&&(hoveredChip||hoverAction))state.anchor={x:hoverAnchor.x,y:hoverAnchor.y};
    if(selectedChip&&selectedAnchor)state.selectedAnchor={x:selectedAnchor.x,y:selectedAnchor.y};
    // Parts without a catalog reference region carry their own short text. Send only that
    // text, never the chip meshes, and only when the entry names the part and explains it.
    const note=id=>{
      const chip=id?teardown.chips.get(id):null;
      if(typeof chip?.label!=='string'||typeof chip.info!=='string')return null;
      const label=chip.label.trim(),info=chip.info.trim();
      return label&&info?{id,label,info}:null;
    };
    const hoveredPart=note(hoveredChip),selectedPart=note(selectedChip);
    if(hoveredPart)state.hoveredPart=hoveredPart;
    if(selectedPart)state.selectedPart=selectedPart;
    onTeardown(state);
  }
  /** The glow lane owns highlight rendering; call it, never the old backing meshes. */
  function applyHighlight(force=false){
    const next=teardown?(hoveredChip||selectedChip||null):null;
    if(!force&&next===appliedHighlight)return;
    appliedHighlight=next;
    teardown?.setHighlight(next);
  }
  /** Forget hover state without notifying. Callers emit once afterwards. */
  function resetHover(){hoveredChip=null;hoverAction=null;hoverAnchor=null;hoverView=null;}
  /** Clear hover, pin and highlight without notifying. */
  function clearTeardownSelection(){
    selectedChip=null;selectedAnchor=null;resetHover();
    applyHighlight();
    if(teardown)syncChipReveal();
  }
  function syncChipReveal(){
    for(const [id,part] of teardown.chips){
      part.setRevealed?.(id===selectedChip&&part.view===teardown.activeView);
    }
  }
  // Keep the board data and mesh builders out of the cold room graph.
  // The loader fetches only the modules the requested machine needs, in parallel.
  // An injected builder (tests) is a complete synchronous builder for every machine.
  const teardownBuilders=new Map(), teardownImports=new Map();
  let teardownIntent=0, pendingTeardown=null;
  const builderFor=id=>initialTeardownBuilder||teardownBuilders.get(id)||null;
  function loadTeardownBuilder(id){
    const ready=builderFor(id);
    if(ready)return Promise.resolve(ready);
    if(!teardownImports.has(id)){
      // Compact Game Boy: the 322 KB Jack exhibit data is needed by both the installed
      // and detached Jack views, but the browser only discovers it after the builder
      // chunk has loaded. Request it now, alongside the builder. The module cache
      // coalesces this with the later static import. A failed warm-up is ignored here;
      // the builder's own import still surfaces any real rejection.
      if(compact&&id==='gameboy')import('./dmg-jack03-exhibit-data.mjs').catch(()=>{});
      teardownImports.set(id,
      // The dependency-free entry starts the machine modules and the builder shell together.
      (compact ? import('./room-teardown-load.mjs') : import('./room-teardown-entry.mjs'))
        .then(module=>module.loadTeardownBuilder(id)).then(
        builder=>{teardownBuilders.set(id,builder);return builder;},
        error=>{teardownImports.delete(id);throw error;},
      ));
    }
    return teardownImports.get(id);
  }
  function buildTeardownBoardFor(id){
    if(!teardownBoards.has(id)){
      const instance=builderFor(id)({
              id,original:teardownOriginals[id],controller:id==='atari2600'?atariStick:null,keyboardOriginal:id==='dos'?mainKeyboard:null,box,roundBox,cylinder,mesh,mat,materials,batch:batchStaticLoft
      });
      teardownBoards.set(id,instance);
      releaseTeardownEffects.add(instance.disposeHighlight);
    }
    return teardownBoards.get(id);
  }
  /** Let the browser paint the busy state before synchronous board construction. */
  function yieldToPaint(){
    return new Promise(resolve=>{
      let done=false;const finish=()=>{if(!done){done=true;resolve();}};
      // The timer also covers hidden tabs, where animation frames are paused.
      setTimeout(finish,80);
      if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>setTimeout(finish,0));else setTimeout(finish,0);
    });
  }
  function setTeardown(open) {
    if(disposed)return;
    if(!open){teardownIntent++;pendingTeardown=null;container.removeAttribute?.('aria-busy');return displayTeardown(false);}
    if(initialTeardownBuilder||teardownBoards.has(machine))return displayTeardown(true);
    if(pendingTeardown)return pendingTeardown;
    const intent=++teardownIntent,requested=machine;
    // Announce busy synchronously in the tap handler, before any import or build.
    container.setAttribute?.('aria-busy','true');
    pendingTeardown=loadTeardownBuilder(requested)
      .then(()=>teardownBoards.has(requested)?undefined:yieldToPaint())
      .then(()=>{
        if(disposed||intent!==teardownIntent)return;
        pendingTeardown=null;container.removeAttribute?.('aria-busy');
        // The user switched machines while loading: do not open an unrelated board.
        if(machine!==requested)return;
        displayTeardown(true);
      }).catch(error=>{
        if(disposed||intent!==teardownIntent)return;
        pendingTeardown=null;container.removeAttribute?.('aria-busy');onTeardownError(error);
      });
    return pendingTeardown;
  }
  // After the first frames, quietly fetch the module and build one hidden board
  // for the current machine. Never on hover, never for every machine, and never
  // while a tap, an open board, a switch or disposal is in progress.
  (()=>{
    if(initialTeardownBuilder||(typeof navigator!=='undefined'&&navigator.connection?.saveData))return;
    let cancelled=false,frame=0,idle=null,timer=null,frames=0;
    const cancelIdle=()=>{
      if(idle!==null&&typeof cancelIdleCallback==='function')cancelIdleCallback(idle);
      if(timer!==null)clearTimeout(timer);
      idle=timer=null;
    };
    const whenIdle=task=>{
      const run=()=>{idle=timer=null;if(!cancelled&&!disposed)task();};
      if(typeof requestIdleCallback==='function')idle=requestIdleCallback(run,{timeout:350});
      else timer=setTimeout(run,300);
    };
    const busy=()=>!!teardown||!!pendingTeardown;
    const buildStep=()=>{
      if(busy()||!builderFor(machine)||teardownBoards.has(machine)||!teardownOriginals[machine])return;
      const id=machine;
      try{
        const board=buildTeardownBoardFor(id);
        // Keep the speculative board invisible until the user opens it.
        if(board?.group)board.group.visible=false;
      }catch{teardownBoards.delete(id);}
    };
    const importStep=()=>{
      if(busy())return;
      loadTeardownBuilder(machine).then(()=>{if(!cancelled&&!disposed)whenIdle(buildStep);},()=>{});
    };
    const tick=()=>{
      frame=0;
      if(cancelled||disposed)return;
      if(++frames<3){frame=requestAnimationFrame(tick);return;}
      whenIdle(importStep);
    };
    if(typeof requestAnimationFrame==='function')frame=requestAnimationFrame(tick);
    else timer=setTimeout(()=>whenIdle(importStep),300);
    cancelTeardownPrep=()=>{
      cancelled=true;
      if(frame&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(frame);
      cancelIdle();
    };
  })();
  function displayTeardown(open){
    if(disposed||!!teardown===open)return;
    resetLook();
    if(open){
      buildTeardownBoardFor(machine);
      teardown=teardownBoards.get(machine);teardown.syncPose();
      teardownOriginals[machine].visible=false;
      if(machine==='atari2600')atariStick.visible=false;
      // The IBM monitor sits on the removable top cover. Set it aside before
      // exposing the planar, rather than leaving a CRT floating over the board.
      if(machine==='dos')crt.visible=brand.visible=false;
      teardown.group.visible=true;
      showTeardownView(teardown.views.keys().next().value,false);
      teardownLevel='open';teardownLift=0;
      appliedHighlight=null;clearTeardownSelection();applyHighlight(true);
      teardown.setLift(reducedMotion.matches?1:0);
    }else{
      clearTeardownSelection();
      teardown.group.visible=false;teardownOriginals[machine].visible=true;
      if(machine==='atari2600')atariStick.visible=true;
      if(machine==='dos')crt.visible=brand.visible=mainKeyboard.visible=true;
      teardown=null;
    }
    updateRenderScale(!!teardown);updateCamera();emitTeardown();
  }
  function focusTeardown(){
    if(!teardown||teardownLevel==='board')return;
    resetLook();resetHover();applyHighlight();teardownLevel='board';updateCamera();emitTeardown();
  }
  function showTeardownAssembly(){
    if(!teardown)return;
    showTeardownView(teardown.views.keys().next().value,false);
    clearTeardownSelection();
    resetLook();teardownLevel='open';updateCamera();emitTeardown();
  }
  function showTeardownView(key,notify=true,flipped=false){
    if(!flipped)flipBack=null;
    const view=teardown?.views.get(key);
    if(!view)return;
    if(view===teardown.activeView){
      if(notify)focusTeardown();
      return;
    }
    teardown.activeView=view;
    teardown.showView(view);
    if(machine==='dos')mainKeyboard.visible=view.photo.key!==IBM_MODEL_F_KEY;
    clearTeardownSelection();
    if(notify){resetLook();teardownLevel='board';updateCamera();emitTeardown();}
  }
  function highlightTeardownChip(id,pin=false,anchor=null){
    if(!teardown)return;
    const next=teardown.chips.has(id)?id:null;
    if(pin&&!next)return;
    if(pin){
      const nextAnchor=next&&anchor?{x:anchor.x,y:anchor.y}:null;
      if(next===selectedChip&&(selectedAnchor?.x===nextAnchor?.x&&selectedAnchor?.y===nextAnchor?.y))return;
      selectedChip=next;selectedAnchor=nextAnchor;syncChipReveal();
    }else{
      if(next===hoveredChip)return;
      hoveredChip=next;
    }
    applyHighlight();
    emitTeardown();
  }
  function selectTeardownPart(id,anchor=null){
    const view=teardown?.chips.get(id)?.view;if(!view)return;
    if(view!==teardown.activeView)showTeardownView(view.photo.key);
    else focusTeardown();
    highlightTeardownChip(id,true,anchor);
  }
  // Source-photo views that show the other face of the same board.
  const TEARDOWN_ALTERNATES=new Map();
  for(const [a,b] of [['nes','nes-cpu07-solder'],['c64','c64-replica-solder'],['atari2600','atari2600-rev16-solder'],['gameboy','dmg-cpu04-rear'],['gameboy-lcd','gameboy-lcd-rear'],['dmg-a2-front','dmg-a2-rear'],['dmg-jack03','dmg-jack03-rear'],['dmg-cpu06','dmg-cpu06-solder'],['nes-rf-optical','nes-rf-shield'],['nes-sw-02-fitted','nes-sw-02'],['nes-004-register','nes-004-contacts']]){
    TEARDOWN_ALTERNATES.set(a,b);TEARDOWN_ALTERNATES.set(b,a);
  }
  function teardownAlternate(view){
    // The seated A2 and JACK 03 boards are already solder side up, so their counterpart is the populated
    // component face. Pointing them at the solder study would offer the same face twice.
    const installedStudies={'nes-installed':'nes','dmg-lcd06-installed':'gameboy-lcd-rear','dmg-a2-installed':'dmg-a2-front','dmg-jack03-installed':'dmg-jack03','spectrum-rf-installed':'spectrum-rf-8438'};
    const key=flipBack?.view===view.photo.key?flipBack.from:TEARDOWN_ALTERNATES.get(view.photo.key)||installedStudies[view.photo.key];
    const other=key&&teardown.views.get(key);
    if(!other)return null;
    const label=other.photo.solderFace||/solder|rear/.test(key)?'View solder side':/shield/.test(key)?'View shield side':/comparison|8438/.test(key)?'View comparison board':'View component side';
    return {key,label};
  }
  const INSTALLED_BOARD_VIEWS=new Set(['nes-installed','dmg-lcd06-installed','dmg-a2-installed','dmg-jack03-installed','spectrum-rf-installed']);
  let sideDomKey='';
  /** Which face the view shows and the keys of both faces, or null with no true counterpart. */
  function teardownSides(view){
    if(!teardown||!view)return null;
    const alternate=teardownAlternate(view);
    // A comparison board is a different board, not the other face of this one.
    if(!alternate||alternate.label==='View comparison board')return null;
    const key=view.photo.key;
    // The seated NES-CPU-07 is solder side up. Its component face is the detached 'nes' view.
    // The seated DMG A2 and JACK 03 boards are solder side up too, with the populated face detached.
    for(const [installed,detached] of [['nes-installed','nes'],['dmg-a2-installed','dmg-a2-front'],['dmg-jack03-installed','dmg-jack03']]){
      if(key===installed||(key===detached&&alternate.key===installed))
        return {current:key===detached?'back':'front',front:installed,back:detached,alternate,labels:{front:'Solder side (installed)',back:'Components (detached)'}};
    }
    const back=!INSTALLED_BOARD_VIEWS.has(key)&&(!!view.photo.solderFace||/solder|rear|shield|contacts/.test(key));
    return {current:back?'back':'front',front:back?alternate.key:key,back:back?key:alternate.key,alternate};
  }
  // Native buttons are the only board-side controls, for pointer and keyboard alike.
  const sideDom=typeof document.getElementById==='function'?document.getElementById('teardownSides')||null:null;
  const sideDomButtons=sideDom&&typeof sideDom.querySelectorAll==='function'?[...sideDom.querySelectorAll('button[data-side]')]:[];
  const sideDomLabels=new Map(sideDomButtons.map(button=>[button,{text:button.textContent,aria:button.getAttribute('aria-label')}]));
  // The installed NES is physically solder-side up. Let users enter the
  // populated component view directly from that initial assembly.
  const canShowSideControls=()=>teardownLevel==='board'||teardown?.activeView.photo.key==='nes-installed';
  const onSideDomClick=event=>{
    const button=event.currentTarget,side=button?.getAttribute?.('data-side');
    const sides=teardown&&canShowSideControls()?teardownSides(teardown.activeView):null;
    if(sides&&side&&side!==sides.current)flipTo(sides.alternate);
  };
  hideSideControls=()=>syncSideDom(null);
  for(const button of sideDomButtons)button.addEventListener('click',onSideDomClick);
  if(sideDomButtons.length)releaseTeardownEffects.add(()=>{for(const button of sideDomButtons)button.removeEventListener('click',onSideDomClick);});
  function syncSideDom(sides){
    if(!sideDom)return;
    const key=sides?sides.current+':'+sides.front+':'+sides.back:'';
    if(key===sideDomKey)return;
    sideDomKey=key;sideDom.hidden=!sides;
    for(const button of sideDomButtons){
      const side=button.getAttribute('data-side');
      button.setAttribute('aria-pressed',String(!!sides&&sides.current===side));
      // Face-specific wording applies only while that pair is shown; otherwise restore the page's own text.
      const original=sideDomLabels.get(button);
      const custom=sides?.labels?.[side];
      button.textContent=custom||original.text;
      if(custom)button.setAttribute('aria-label',custom);
      else if(original.aria==null)button.removeAttribute('aria-label');else button.setAttribute('aria-label',original.aria);
    }
  }
  function flipTo(alternate){
    flipBack={view:alternate.key,from:teardown.activeView.photo.key};
    showTeardownView(alternate.key,true,true);
  }
  function syncSideControls(){
    syncSideDom(!disposed&&canShowSideControls()?teardownSides(teardown?.activeView):null);
  }
  /** Nearest visible solid under the pointer: the part, its board view and whether it is the lid. */
  function teardownTarget(event){
    if(!teardown)return null;
    const rect=canvas.getBoundingClientRect();
    if(!(rect.width>0&&rect.height>0))return null;
    pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    raycaster.setFromCamera(pointer,camera);
    // Resolve solid visible geometry, so a chip cannot be picked through the lid.
    for(const {object,instanceId} of raycaster.intersectObject(teardown.group,true)){
      if(!visible(object))continue;
      // Instanced hits resolve through their per-instance chip map; other hits keep the ancestor tag walk.
      // Instanced detail without its own per-instance map falls back to the ancestor tag walk.
      let chip=instanceId!=null?object.userData.teardownChipByInstance?.[instanceId]:null;
      if(!chip){
        let part=object;while(part&&part!==teardown.group&&!part.userData.teardownChip)part=part.parent;
        chip=part?.userData.teardownChip;
      }
      let group=object;while(group&&group!==teardown.group&&!group.userData.teardownView)group=group.parent;
      let lid=false;for(let parent=object;parent;parent=parent.parent)if(parent===teardown.lid){lid=true;break;}
      return {chip:teardown.chips.has(chip)?chip:null,key:group?.userData.teardownView||null,lid};
    }
    return null;
  }
  /** What a press here does and how it reads on hover: {chip, action, run}. */
  function resolveTeardown(event){
    // The tool is a real object on the bench. Only its own nearest opaque surface
    // closes the teardown; a chip, copper or lid in front of it keeps its meaning.
    if(toolSolidHit(event))return {run:()=>setTeardown(false)};
    // Activation takes the click point from the bound event, or from the pointer helper's argument.
    const tap=run=>activation=>{
      const source=activation&&typeof activation.clientX==='number'?activation:event;
      run({x:source.clientX,y:source.clientY});
    };
    const target=teardownTarget(event);
    if(!target)return null;
    const {chip,key,lid}=target,activeKey=teardown.activeView.photo.key;
    if(key&&key!==activeKey){
      // A visible companion board keeps its own press target.
      return chip?{chip,run:tap(anchor=>selectTeardownPart(chip,anchor))}
        :{view:key,action:teardownLevel==='open'?'Zoom in':'View this board',run:tap(()=>showTeardownView(key))};
    }
    if(teardownLevel==='open'){
      // The removed lid is not a PCB; leave its final parked position alone.
      if(lid)return {chip,run:()=>{}};
      return chip?{chip,run:tap(anchor=>selectTeardownPart(chip,anchor))}:{view:activeKey,action:'Zoom in',run:tap(()=>focusTeardown())};
    }
    if(chip)return {chip,run:tap(anchor=>selectTeardownPart(chip,anchor))};
    // Case or chassis with no recognized board group is empty background. The lid stays a no-op.
    if(!key&&!lid)return null;
    // Bare boards and traces are never side-switch targets.
    return {run:()=>{}};
  }
  function teardownHit(event){
    return resolveTeardown(event)?.run||null;
  }
  function updateHover(event){
    if(!teardown)return;
    const target=event?resolveTeardown(event):null;
    const chip=target?.chip||null,action=chip?null:target?.action||null;
    const anchor=event&&(chip||action)?{x:event.clientX,y:event.clientY}:null;
    const view=target?.view||null;
    if(chip===hoveredChip&&action===hoverAction&&view===hoverView&&anchor?.x===hoverAnchor?.x&&anchor?.y===hoverAnchor?.y)return;
    hoveredChip=chip;hoverAction=action;hoverView=view;hoverAnchor=anchor;
    applyHighlight();emitTeardown();
  }
  // The original mug is a real raycast target. A tap reveals two quiet steam wisps.
  const mug=new THREE.Group();mug.name='ghost-coffee-mug';mug.position.set(-2.92,.99,.81);scene.add(mug);
  const ceramic=mat('#d3bd92',{roughness:.29});
  const cupProfile=[[0,.017],[.092,.017],[.114,.024],[.124,.055],[.137,.225],[.139,.250],[.133,.257],[.122,.252],[.119,.230],[.108,.060],[.094,.040],[0,.040]];
  const mugShell=mesh(new THREE.LatheGeometry(cupProfile.map(p=>new THREE.Vector2(...p)),32),ceramic,0,0,0,mug);mugShell.name='hollow-ceramic-mug';mug.userData.hollow=true;
  const handleCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(.125,.215,0),new THREE.Vector3(.226,.213,0),new THREE.Vector3(.239,.123,0),new THREE.Vector3(.120,.075,0)]);
  mesh(new THREE.TubeGeometry(handleCurve,18,.022,8,false),ceramic,0,0,0,mug);
  const coffee=mesh(new THREE.CircleGeometry(.117,32),mat('#342217',{roughness:.16}),0,.228,0,mug);coffee.name='recessed-coffee-surface';coffee.rotation.x=-Math.PI/2;
  const crema=mat('#a47b4f',{roughness:.36});
  for(let i=0;i<9;i++){const a=i*.56,r=.102,bubble=mesh(new THREE.TorusGeometry(.0025+(i%3)*.001,.0008,4,8),crema,Math.cos(a)*r,.229,Math.sin(a)*r,mug);bubble.rotation.x=-Math.PI/2;}
  cylinder(.17,.014,0,.004,0,edgeWood,mug);cylinder(.091,.015,0,.015,0,ceramic,mug);
  const ghostInk=new THREE.MeshStandardMaterial({map:proceduralInk('ghost'),transparent:true,depthWrite:false,roughness:.8});materials.add(ghostInk);
  mesh(new THREE.CylinderGeometry(.139,.124,.175,28,1,true,-Math.PI/3,Math.PI*2/3),ghostInk,0,.13,0,mug);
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
  const roomFill=new THREE.HemisphereLight('#d6cdb7','#5f472f',1.55);roomFill.name='room-fill-light';scene.add(roomFill);
  const sunlight=new THREE.DirectionalLight('#ffe2b9',2.65);sunlight.name='room-warm-key-light';sunlight.position.set(-3,5,4);sunlight.castShadow=true;
  sunlight.shadow.mapSize.set(2048,2048);sunlight.shadow.camera.left=-4.5;sunlight.shadow.camera.right=4.5;sunlight.shadow.camera.top=4.8;sunlight.shadow.camera.bottom=-2;sunlight.shadow.normalBias=.025;sunlight.shadow.bias=-.00025;scene.add(sunlight);
  const windowLight=new THREE.DirectionalLight('#9dbbda',1.2);windowLight.name='window-moonlight';windowLight.position.set(-5,3.4,-.1);scene.add(windowLight);
  const screenGlow=new THREE.PointLight('#b5c994',.7,2.4,2);screenGlow.position.set(1.32,2.1,.65);scene.add(screenGlow);
  // A small ghost candle in a bell jar catches a restrained amber edge light.
  const lantern=new THREE.Group();lantern.name='ghost-candle-jar';lantern.position.set(3.12,.99,.88);scene.add(lantern);
  cylinder(.22,.025,0,.015,0,edgeWood,lantern);cylinder(.19,.015,0,.035,0,brass,lantern);
  // No clearcoat, sheen or transmission is used, so the standard BRDF renders the
  // same pixels and shares the already-linked standard program on the first frame.
  const glass=new THREE.MeshStandardMaterial({color:'#ddccb0',transparent:true,opacity:.19,roughness:.15,metalness:.12,side:THREE.DoubleSide,depthWrite:false});materials.add(glass);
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
    decorationState[id]=!decorationState[id];if(id==='lamp')updateRoomLighting();else decorationAge[id]=0;updateDecorations(0);
    const active=decorationState[id],message=id==='lamp'?(active?'Room lights on.':'Room lights off. The screens and moonlight stay visible.'):id==='mug'?(active?'The ghost mug is steaming.':'The ghost mug settles.'):(active?'The little jar ghost wakes up.':'The little jar ghost goes back to sleep.');
    onDecoration({id,active,message});return true;
  }
  const litEnvironment=new Map();
  function updateRoomLighting(){
    const on=decorationState.lamp;lampAssembly.setPowered(on);
    sunlight.intensity=on?2.65:0;roomFill.intensity=on?1.55:.12;windowLight.intensity=on?1.2:.34;
    // r160 has per-material environment intensity, not scene.environmentIntensity.
    for(const material of materials)if(material.isMeshStandardMaterial&&!litEnvironment.has(material))litEnvironment.set(material,material.envMapIntensity);
    for(const [material,intensity] of litEnvironment)material.envMapIntensity=on?intensity:intensity*.10;
    scene.background.set(on?'#242a20':'#0c1420');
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
  const vintageTableTop=3.135;
  roundBox(3.30,.13,1.90,0,vintageTableTop-.065,-.25,wood,portraitFurniture,.025).name='portrait-vintage-tabletop';
  for(const x of [-1.55,1.55]) {
    for(const z of [-.85,.45])box(.10,2.02,.12,x,2.00,z,edgeWood,portraitFurniture);
    box(.08,.08,1.42,x,1.36,-.20,edgeWood,portraitFurniture);
    box(.16,.06,.36,x,2.97,-.70,brass,portraitFurniture);
    for(const y of [3.04,3.10])cylinder(.013,.012,x,y,.759,brass,portraitFurniture).rotation.x=Math.PI/2;
  }
  roundBox(3.30,.10,.09,0,3.035,.70,wood,portraitFurniture,.015);
  box(2.90,.08,.08,0,1.48,-.86,edgeWood,portraitFurniture);
  for(const y of [5.10,5.85]) {roundBox(3.60,.12,.70,0,y,-1.13,wood,portraitFurniture,.02);box(3.64,.04,.08,0,y,-.75,oakLight,portraitFurniture);}
  const responsiveObjects=[mainComputer,mainKeyboard,laptop,editorKeyboard,deskC64,deskAtari800,deskHandheld.group,consoleBody,controllerBody,atariBody,atariStick,computerStick,deskSpectrum,disks,mug,lantern,tools.group,...Object.values(shelfMachines)];
  const desktopPoses=new Map(responsiveObjects.map(object=>[object,{position:object.position.clone(),scale:object.scale.clone()}]));
  let layoutProfile='desktop',layoutKey='',portraitStretch=1;
  const benchRest={tool:tools.group.position.clone(),jar:lantern.position.clone(),stick:computerStick.position.clone()};
  function applyBaseLayout(aspect) {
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
    consoleBody.position.set(1.05,raised(3.135),-.13);controllerBody.position.set(0,raised(3.15),.30);controllerBody.scale.setScalar(1.45);
    atariBody.position.set(1.07,raised(3.135),-.10);atariStick.position.set(0,raised(3.15),.30);atariStick.scale.setScalar(1.20);
    computerStick.position.set(-1.22,raised(3.15),.42);computerStick.scale.setScalar(.80);
    deskSpectrum.position.set(0,raised(3.123),.28);deskSpectrum.scale.setScalar(1.60);
    tools.group.position.set(1.26,raised(vintageTableTop),.44);tools.group.scale.setScalar(.83);
    disks.position.set(-1.12,.99,1.10);disks.scale.setScalar(.75);
    mug.position.set(-1.43,.99,1.35);mug.scale.setScalar(.68);lantern.position.set(1.43,.99,1.16);lantern.scale.setScalar(.68);
    Object.values(shelfMachines).forEach((group,index)=>{group.position.set(index<4?-1.35+index*.90:-1+(index-4),raised(index<4?5.18:5.93),-1.10);group.scale.setScalar(.84);});
    updateNesCable();return true;
  }
  // Seats were measured against the fitted shells, controllers and parked lids.
  // The pot is rotationally symmetric; it only needs a clear spot on the same table.
  const portraitTools={
    opened:{gameboy:[.45,.45,0],nes:[1.05,.45,0],dos:[1.22,.43,Math.PI/2],
      c64:[1.24,-.44,0],atari:[.88,-.59,0],spectrum:[1.36,-.65,0]},
  };
  const desktopTools={
    opened:{gameboy:[2.45,-.5,0],nes:[3.25,.25,0],dos:[3.19,-.35,0],c64:[3.32,-.32,0],atari:[3.25,-.89,0],
      spectrum:[3.25,-.89,0]},
  };
  function applyResponsiveLayout(aspect) {
    const changed=applyBaseLayout(aspect);
    if(changed){benchRest.tool.copy(tools.group.position);benchRest.jar.copy(lantern.position);benchRest.stick.copy(computerStick.position);}
    tools.group.position.copy(benchRest.tool);lantern.position.copy(benchRest.jar);computerStick.position.copy(benchRest.stick);
    if(teardown&&(machine==='c64'||machine==='atari')&&layoutProfile!=='portrait'){
      lantern.position.set(-3.44,benchRest.jar.y,.25);
      computerStick.position.set(2.70,benchRest.stick.y,-.12);
    }
    const seats=layoutProfile==='portrait'?portraitTools:desktopTools;
    const seat=teardown?seats.opened[machine]:null;
    tools.group.rotation.y=seat?.[2]??0;
    if(seat){tools.group.position.x=seat[0];tools.group.position.z=seat[1];}
    return changed;
  }
  const staticBatch=batchStaticLoft(loft);loft.userData.staticBatch=true;
  staticBatch.sourceMeshes+=rainWindow.userData.motionStats.sourceMeshes;staticBatch.drawCalls+=rainWindow.userData.motionStats.drawCalls;
  // The shelf's opaque untextured plastics share a tiny color-swatch map. Their
  // colors survive batching without a draw call for each painted detail. Live
  // desk hardware and all text/framebuffer textures keep their original materials.
  const shelfSolids=[],shelfColors=[];
  for(const group of Object.values(shelfMachines))group.traverse(object=>{
    const material=object.material;
    if(!object.isMesh||!material?.isMeshStandardMaterial||material.map||material.transparent||material.metalness>.05||material.emissive?.getHex())return;
    const color=material.color.getHexString();if(!shelfColors.includes(color))shelfColors.push(color);shelfSolids.push({object,color});
  });
  const shelfCanvas=document.createElement('canvas');shelfCanvas.width=shelfCanvas.height=128;
  const shelfContext=shelfCanvas.getContext('2d');shelfColors.forEach((color,i)=>{shelfContext.fillStyle='#'+color;shelfContext.fillRect(i%8*16,Math.floor(i/8)*16,16,16);});
  const shelfTexture=new THREE.CanvasTexture(shelfCanvas);shelfTexture.colorSpace=THREE.SRGBColorSpace;shelfTexture.name='shelf-plastic-color-swatches';textures.add(shelfTexture);
  const shelfPlastic=new THREE.MeshStandardMaterial({map:shelfTexture,roughness:.68});materials.add(shelfPlastic);
  for(const {object,color} of shelfSolids){const index=shelfColors.indexOf(color),uv=object.geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,(index%8+.5)/8,1-(Math.floor(index/8)+.5)/8);object.material=shelfPlastic;}
  // Shelf models never animate their keys. Merge across nested bodies while leaving
  // each shelf group and its separately interactive nameplate intact.
  const shelfBatch={sourceMeshes:0,drawCalls:0};
  for(const group of Object.values(shelfMachines)){
    group.userData.tag.userData.keepUnbatched=true;
    group.userData.plateBack.userData.keepUnbatched=true;
    const result=batchStaticLoft(group);group.userData.staticBatch=true;
    shelfBatch.sourceMeshes+=result.sourceMeshes;shelfBatch.drawCalls+=result.drawCalls;
  }
  const hardwareBatch=batchInertHardware(scene);
  hardwareBatch.sourceMeshes+=shelfBatch.sourceMeshes+diskBatch.sourceMeshes;hardwareBatch.drawCalls+=shelfBatch.drawCalls+diskBatch.drawCalls;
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
    pointerControls?.releaseKeys();
    if (disposed || !shelfMachines[id]) return;
    setTeardown(false);
    resetLook();
    mainComputer.visible = id !== 'gameboy';
    mainKeyboard.visible = !['gameboy', 'nes', 'c64', 'atari2600', 'spectrum', 'atari'].includes(id);
    deskAtari800.visible=id==='atari';computerStick.visible=['c64','atari'].includes(id);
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
    setScreenMessage(id === 'spectrum' ? 'ZX SPECTRUM 48K' : id === 'atari2600' ? 'ATARI 2600' : id === 'nes' ? 'NINTENDO NES' : id === 'gameboy' ? 'GAME BOY' : id === 'dos' ? 'SCREEN OFF' : id === 'c64' ? 'COMMODORE 64' : 'ATARI 800', id === 'spectrum' ? 'ROM-free homebrew / native .SNA' : id === 'atari2600' ? 'NTSC .A26 boards / ca65 4K source' : id === 'nes' ? 'Build or import a native .NES cartridge' : id === 'gameboy' ? 'Start a live Game Boy session' : id === 'dos' ? 'Start a live DOS session' : id === 'c64' ? 'Native .PRG / follow workbench availability' : 'ROM-free ANTIC 2-F / native .XEX');
    for (const [key, group] of Object.entries(shelfMachines)) group.userData.tag.material.color.set(key === id ? '#ffe3a6' : '#ffffff');
  }
  function hasJoystick() { return ['c64','atari','atari2600'].includes(machine); }
  function joystickInputVisible() { return physicalControlsEnabled&&hasJoystick()&&focusedScreen!=='laptop'&&focusedScreen!=='screen'; }
  function activeScreen() { return machine==='atari'?atari800Screen:machine==='gameboy'?deskHandheld.display:machine==='c64'?c64Screen:machine==='nes'?nesScreen:machine==='atari2600'?atariScreen:machine==='spectrum'?spectrumScreen:screen; }
  // Open-assembly camera fit. The point cloud holds the world-space corners of
  // every visible mesh's local bounds. It is gathered once per view/layout, with
  // the lid swing finished, and reused until the key changes. The parked lid and
  // the pot are never part of the required frame.
  const TEARDOWN_ORBIT_YAW=.30,TEARDOWN_ORBIT_PITCH=.20;
  // The focused PCB keeps its orbit after release: yaw up to +/-55 degrees, pitch
  // limited so the camera stays between 30 and 84 degrees above the board plane
  // (clear of the chassis rim and short of the pole, where "right" is undefined).
  const TEARDOWN_ORBIT_MAX_YAW=THREE.MathUtils.degToRad(55),TEARDOWN_ORBIT_MAX_PITCH=THREE.MathUtils.degToRad(35);
  const TEARDOWN_ELEVATION_MIN=THREE.MathUtils.degToRad(30),TEARDOWN_ELEVATION_MAX=THREE.MathUtils.degToRad(84);
  const TEARDOWN_ORBIT_YAW_RATE=.9,TEARDOWN_ORBIT_PITCH_RATE=.6;
  const orbitProbe=new THREE.Vector3(),panRight=new THREE.Vector3(),panUp=new THREE.Vector3(),lookTarget=new THREE.Vector3();
  const orbitBounds={low:0,high:0};
  /** Pitch limits for the current framing. Zero is always inside, whatever the fitted elevation. */
  function updateOrbitBounds() {
    orbitProbe.copy(basePosition).sub(target);
    const length=orbitProbe.length(),elevation=length>1e-6?Math.asin(THREE.MathUtils.clamp(orbitProbe.y/length,-1,1)):0;
    orbitBounds.low=Math.min(0,Math.max(-TEARDOWN_ORBIT_MAX_PITCH,TEARDOWN_ELEVATION_MIN-elevation));
    orbitBounds.high=Math.max(0,Math.min(TEARDOWN_ORBIT_MAX_PITCH,TEARDOWN_ELEVATION_MAX-elevation));
  }
  function clampOrbit(value) {
    updateOrbitBounds();
    value.x=THREE.MathUtils.clamp(value.x,-TEARDOWN_ORBIT_MAX_YAW,TEARDOWN_ORBIT_MAX_YAW);
    value.y=THREE.MathUtils.clamp(value.y,orbitBounds.low,orbitBounds.high);
  }
  function clampPan(value) {
    const limit=teardown&&teardownLevel==='board'?teardownPanLimit:0;
    if(value.length()>limit)value.setLength(limit);
  }
  /** Orbit and pan belong to the focused board only. The assembly and room keep their springing look. */
  function canOrbitTeardown() { return !disposed&&!!teardown&&teardownLevel==='board'; }
  function orbitTeardown(dx,dy,scale) {
    if(!canOrbitTeardown()||!(scale>0))return;
    orbitDesired.x+=dx/scale*TEARDOWN_ORBIT_YAW_RATE;orbitDesired.y+=dy/scale*TEARDOWN_ORBIT_PITCH_RATE;
    clampOrbit(orbitDesired);
  }
  /** Screen-space pan: the board follows the pointer, whatever the orbit or zoom. */
  function panTeardown(dx,dy) {
    if(!canOrbitTeardown()||!(container.clientHeight>0))return;
    camera.updateMatrixWorld(true);
    panRight.setFromMatrixColumn(camera.matrixWorld,0);panUp.setFromMatrixColumn(camera.matrixWorld,1);
    const distance=camera.position.distanceTo(lookTarget.copy(target).add(pan));
    const perPixel=2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/container.clientHeight;
    panDesired.addScaledVector(panRight,-dx*perPixel).addScaledVector(panUp,dy*perPixel);
    clampPan(panDesired);
  }
  let assemblyCache=null;
  const fitCorner=new THREE.Vector3();
  function collectFitPoints(root,skip,out) {
    if(!root||!visible(root))return out;
    const walk=object=>{
      if(!object.visible||object===skip)return;
      const geometry=object.geometry;
      if(geometry&&(object.isMesh||object.isLine||object.isPoints)){
        const list=Array.isArray(object.material)?object.material:[object.material];
        if(!list.every(m=>!m||m.visible===false||(m.transparent&&m.opacity<=.01))){
          let bounds=null;
          if(object.isInstancedMesh){object.computeBoundingBox?.();bounds=object.boundingBox;}
          if(!bounds){if(!geometry.boundingBox)geometry.computeBoundingBox();bounds=geometry.boundingBox;}
          if(bounds&&!bounds.isEmpty())for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
            fitCorner.set(x,y,z).applyMatrix4(object.matrixWorld);
            if(Number.isFinite(fitCorner.x+fitCorner.y+fitCorner.z))out.push(fitCorner.x,fitCorner.y,fitCorner.z);
          }
        }
      }
      for(const child of object.children)walk(child);
    };
    walk(root);return out;
  }
  function assemblyPoints() {
    const keyboardShown=machine==='dos'&&visible(mainKeyboard),toolShown=visible(tools.tool);
    const key=[machine,teardown.activeView.photo.key,layoutKey,keyboardShown,toolShown,tools.group.position.x.toFixed(3),tools.group.position.z.toFixed(3),tools.group.scale.x.toFixed(3)].join(':');
    if(assemblyCache?.owner===teardown&&assemblyCache.key===key)return assemblyCache;
    // Measure the finished pose. A lid still mid-swing is put back afterwards.
    const settled=reducedMotion.matches||teardownLift>=1;
    if(!settled){teardown.setLift(1);scene.updateMatrixWorld(true);}
    const parts=[],tool=[];
    collectFitPoints(teardown.group,teardown.lid,parts);
    // Covers can park outside the shot; circuit assemblies attached to them
    // are still part of the teardown (LCD, keyboard board, their fittings).
    for(const view of teardown.views.values()){
      let parent=view.group.parent;
      while(parent&&parent!==teardown.lid)parent=parent.parent;
      if(parent)collectFitPoints(view.group,null,parts);
    }
    if(machine==='spectrum')collectFitPoints(teardown.lid.getObjectByName('spectrum-keyboard-membrane'),null,parts);
    if(keyboardShown)collectFitPoints(mainKeyboard,null,parts);
    if(toolShown)collectFitPoints(tools.tool,null,tool);
    if(!settled){teardown.setLift(1-(1-teardownLift)**3);scene.updateMatrixWorld(true);}
    assemblyCache={owner:teardown,key,parts,tool,merged:null};
    return assemblyCache;
  }
  /** Smallest distance from target along direction that keeps every point inside the safe frustum. */
  function fitDistanceFrom(points,target,direction,tx,ty) {
    const right=new THREE.Vector3().crossVectors(worldUp,direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right);
    const clear=Math.max(.2,4*camera.near);
    let distance=0;
    for(let i=0;i<points.length;i+=3){
      const x=points[i]-target.x,y=points[i+1]-target.y,z=points[i+2]-target.z;
      const depth=x*direction.x+y*direction.y+z*direction.z;
      distance=Math.max(distance,depth+clear,depth+Math.abs(x*right.x+y*right.y+z*right.z)/tx,depth+Math.abs(x*up.x+y*up.y+z*up.z)/ty);
    }
    return distance;
  }
  /** Exact perspective fit: free pan in the view plane, then the same distance held through the full orbit range. */
  function fitAssembly(points,direction,tx,ty) {
    const right=new THREE.Vector3().crossVectors(worldUp,direction).normalize(),up=new THREE.Vector3().crossVectors(direction,right);
    let P=-Infinity,Q=-Infinity,R=-Infinity,S=-Infinity,low=Infinity,high=-Infinity;
    for(let i=0;i<points.length;i+=3){
      const x=points[i],y=points[i+1],z=points[i+2];
      const depth=x*direction.x+y*direction.y+z*direction.z,a=x*right.x+y*right.y+z*right.z,b=x*up.x+y*up.y+z*up.z;
      P=Math.max(P,depth+a/tx);Q=Math.max(Q,depth-a/tx);R=Math.max(R,depth+b/ty);S=Math.max(S,depth-b/ty);
      low=Math.min(low,depth);high=Math.max(high,depth);
    }
    const middle=(low+high)/2,target=new THREE.Vector3().addScaledVector(right,tx*(P-Q)/2).addScaledVector(up,ty*(R-S)/2).addScaledVector(direction,middle);
    let distance=fitDistanceFrom(points,target,direction,tx,ty);
    const pose=new THREE.Vector3(),pitchAxis=new THREE.Vector3();
    for(const yaw of [-1,0,1])for(const pitch of [-1,0,1]){
      if(!yaw&&!pitch)continue;
      pose.copy(direction).applyAxisAngle(worldUp,-yaw*TEARDOWN_ORBIT_YAW);
      pitchAxis.crossVectors(worldUp,pose).normalize();
      pose.applyAxisAngle(pitchAxis,-pitch*TEARDOWN_ORBIT_PITCH).normalize();
      distance=Math.max(distance,fitDistanceFrom(points,target,pose,tx,ty));
    }
    return {target,distance};
  }
  function fitOpenAssembly(normal,aspect,tangent) {
    const set=assemblyPoints();
    if(set.parts.length<3)return null;
    const direction=normal.clone().normalize(),tx=tangent*aspect*.90,ty=tangent*.84;
    const base=fitAssembly(set.parts,direction,tx,ty);
    // Keep the pot when it is near enough to cost little framing.
    if(set.tool.length){
      set.merged||=set.parts.concat(set.tool);
      const withTool=fitAssembly(set.merged,direction,tx,ty);
      if(withTool.distance<=base.distance*1.08)return withTool;
    }
    return base;
  }
  function updateCamera() {
    const aspect=Math.max(.3,container.clientWidth/Math.max(1,container.clientHeight));
    camera.fov=aspect<1 && !focusedScreen?43:38;camera.aspect=aspect;camera.updateProjectionMatrix();
    if(applyResponsiveLayout(aspect))refreshShelfHitBounds();
    pickStale=true;
    if(teardown){
      teardown.syncPose();scene.updateMatrixWorld(true);
      const board=teardown.board,center=teardown.activeView.center.clone().applyMatrix4(teardown.activeView.group.matrixWorld);
      const solderFace=teardown.activeView.photo.solderFace||teardown.activeView.photo.key==='nes-sw-02';
      // A steeper inspection angle keeps the close-up above the chassis rim.
      const focusNormal=teardownLevel==='board'&&teardown.activeView.cameraNormal;
      const normal=focusNormal
        ?focusNormal.clone().transformDirection(teardown.activeView.group.matrixWorld)
        :new THREE.Vector3(teardown.spec.vertical?.18:.06,1,solderFace?.18:teardown.spec.vertical?-.27:.75).transformDirection(board.matrixWorld);
      const scale=(teardownLevel==='board'&&teardown.activeView.photo.key==='atari2600-cx40'?teardown.activeView.group:board)
        .getWorldScale(new THREE.Vector3()).x;
      const w=teardownLevel==='open'?teardown.chassis.w:(teardown.activeView.frameWidth??teardown.activeView.width);
      const d=teardownLevel==='open'?teardown.chassis.d:(teardown.activeView.frameDepth??teardown.activeView.depth);
      const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      // No bottom panel: fill the viewport and keep the board centred. Width
      // dominates in portrait, depth in landscape, so large boards still fit.
      const board_=teardownLevel==='board';
      const priorityBoard=teardownLevel==='open'&&['nes','dos','atari2600'].includes(machine);
      let distance=Math.max(w/(aspect*(board_ ? .91 : .88)),d/(board_ ? .76 : .70))*scale/(2*tangent)*(board_?1:priorityBoard?1.04:1.38);
      if(board_&&isIbmPlanarView()){
        // The planar is the largest board, so the nominal frame leaves visible slack.
        // Solve the exact distance that keeps all of its visible geometry inside the
        // frustum (and clear of the near plane). Only ever closer than the nominal
        // fit, and never by more than TEARDOWN_IBM_FIT_LIMIT.
        const points=collectFitPoints(teardown.activeView.group,null,[]);
        if(points.length>=9){
          const exact=fitDistanceFrom(points,center,normal,tangent*aspect*TEARDOWN_IBM_FIT_WIDTH,tangent*TEARDOWN_IBM_FIT_HEIGHT);
          distance=Math.min(distance,Math.max(exact,distance*TEARDOWN_IBM_FIT_LIMIT));
        }
      }
      teardownFitDistance=distance;
      // Pan stays within the board's own footprint, and only on the focused board.
      const footprint=Math.max(w,d)*scale*.5;
      teardownPanLimit=board_&&Number.isFinite(footprint)?Math.max(0,footprint):0;
      // A new framing (board, view or level) starts from the fitted shot.
      const framingKey=machine+':'+teardown.activeView.photo.key+':'+teardownLevel;
      if(framingKey!==zoomKey){zoomKey=framingKey;teardownZoom=desiredZoom=1;}
      desiredTarget.copy(center);
      desiredPosition.copy(desiredTarget).addScaledVector(normal,distance);
      if(teardownLevel==='open'){
        // Fit the real assembly (parked lid and distant pot excluded) in camera space.
        const fit=fitOpenAssembly(normal,aspect,tangent);
        if(fit){desiredTarget.copy(fit.target);desiredPosition.copy(fit.target).addScaledVector(normal,fit.distance);}
      }
      return;
    }
    if((focusedScreen==='machine'||focusedScreen==='controls')&&machine!=='gameboy') {
      scene.updateMatrixWorld(true);
      const groups=machine==='dos'?[mainKeyboard]:machine==='c64'?[deskC64,computerStick]:machine==='atari'?[deskAtari800,computerStick]:machine==='nes'?[controllerBody]:machine==='atari2600'?[atariStick,atariBody]:[deskSpectrum];
      // The play view always fits both the display and the actual input hardware.
      // Room-handle grabs never enter this focus or move the camera.
      groups.push(activeScreen());
      const boxes=groups.map(group=>new THREE.Box3().setFromObject(group)),bounds=new THREE.Box3();for(const box of boxes)bounds.union(box);
      const center=bounds.getCenter(new THREE.Vector3()),normal=new THREE.Vector3(0,.45,1).normalize(),right=new THREE.Vector3().crossVectors(worldUp,normal).normalize(),up=new THREE.Vector3().crossVectors(normal,right);
      const viewportHeight=Math.max(1,container.clientHeight);
      const tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),safeWidth=.88;
      // Keep the room action rail clear without reserving a second toolbar's
      // worth of space above the hardware on a short landscape viewport.
      const top=Math.min(74,viewportHeight*.16),bottom=Math.min(70,Math.max(56,viewportHeight*.15),viewportHeight*.30);
      const safeHeight=1-(top+bottom)/viewportHeight;
      let distance=.5;
      for(const box of boxes)for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]) {
        const relative=new THREE.Vector3(x,y,z).sub(center),depth=relative.dot(normal);
        distance=Math.max(distance,depth+Math.max(.2,4*camera.near),depth+Math.abs(relative.dot(right))/(tangent*aspect*safeWidth),depth+Math.abs(relative.dot(up))/(tangent*safeHeight));
      }
      desiredTarget.copy(center).addScaledVector(up,(top-bottom)/container.clientHeight*distance*tangent);desiredPosition.copy(desiredTarget).addScaledVector(normal,distance);return;
    }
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
      const bottom=Math.min(28,viewportHeight*.08);
      const safeHeight=(viewportHeight-top-bottom)/viewportHeight,tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      const distance=Math.max(h*scale.y/safeHeight,w*scale.x/(aspect*safeWidth))/(2*tangent);
      const up=new THREE.Vector3(0,1,0).transformDirection(surface.matrixWorld);
      desiredTarget.copy(center).addScaledVector(up,(top-bottom)/viewportHeight*distance*tangent);desiredPosition.copy(desiredTarget).addScaledVector(normal,distance);return;
    }
    if(layoutProfile==='portrait'){const fitDistance=Math.max(7.80,3.90/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*aspect));desiredPosition.set(0,3.60*portraitStretch,fitDistance+(overview?.6:0));desiredTarget.set(0,3.30*portraitStretch,-.25);return;}
    const fitDistance=Math.max(5.70,7.55/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*aspect));
    desiredPosition.set(overview?.28:0,overview?2.92:2.62,fitDistance+(overview?1.15:0));
    desiredTarget.set(0,overview?2.35:2.30,-.35);
    if(computerStick.visible) {
      // Fit exposed foreground controls only when necessary. A fixed wider room
      // pose would disturb the shelf/lamp composition at other aspect ratios.
      scene.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(computerStick),corners=[];
      for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z])corners.push(new THREE.Vector3(x,y,z));
      const fitCamera=camera.clone();
      for(let attempt=0;attempt<24;attempt++) {
        fitCamera.position.copy(desiredPosition);fitCamera.lookAt(desiredTarget);fitCamera.updateMatrixWorld(true);
        if(corners.every(point=>{const p=point.clone().project(fitCamera);return Math.abs(p.x)<.98&&Math.abs(p.y)<.98;}))break;
        desiredPosition.z*=1.015;
      }
    }
  }
  function resetGesture() { pointerControls?.cancel(); look.set(0,0); desiredLook.set(0,0); }
  /** Back to the fitted shot: also clears the persistent PCB orbit and pan. */
  function resetLook() { resetGesture(); orbitDesired.set(0,0); panDesired.set(0,0); }
  function setOverview(value) { setTeardown(false); resetLook(); overview=!!value; focusedScreen=null; updateCamera(); }
  function focusScreen(value) { setTeardown(false); resetLook(); focusedScreen=['laptop','machine','controls','screen'].includes(value)?(value==='controls'&&machine==='gameboy'?'machine':value):null; overview=false; updateCamera(); }
  function screenCorners(surface) {
    const w=surface.geometry.parameters.width/2,h=surface.geometry.parameters.height/2;
    return [[-w,h],[w,h],[w,-h],[-w,-h]].map(([x,y])=>{
      const p=new THREE.Vector3(x,y,0).applyMatrix4(surface.matrixWorld).project(camera);
      return {x:(p.x+1)*container.clientWidth/2,y:(1-p.y)*container.clientHeight/2,z:p.z};
    });
  }
  const resize = () => { resetGesture(); const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; updateRenderScale(!!teardown,w,h); renderer.setSize(w, h, false); updateCamera(); };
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
  // resize() already measured them when the container had a size.
  if(!shelfHitBounds.length)refreshShelfHitBounds();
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
  /** Strict pick: the nearest visible opaque surface under the pointer belongs to the tool. No padding. */
  function toolSolidHit(event) {
    if(!tools.group.visible)return false;
    const rect=canvas.getBoundingClientRect();
    if(!(rect.width>0&&rect.height>0))return false;
    syncPickState();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    raycaster.setFromCamera(pointer,camera);
    return toolRayHit();
  }
  // Three's recursive raycast traverses invisible geometry too. Exclude hidden
  // console shells and cached PCBs before testing any of their meshes.
  function raycastVisible(root) {
    const hits=[];
    root.traverseVisible(object=>{if(object.layers.test(raycaster.layers))object.raycast(raycaster,hits);});
    return hits.sort((a,b)=>a.distance-b.distance);
  }
  const isOpaque=({object})=>object.material?.visible&&(!object.material.transparent||object.material.opacity>=.6);
  /** Screen-space box of the pot body, grown to a 44px touch target. Null when it is off screen. */
  function potTouchBox(rect) {
    const {radius,height}=tools.body,corners=[];
    tools.tool.updateWorldMatrix(true,false);
    for(const x of [-radius,radius])for(const y of [0,height])for(const z of [-radius,radius]){
      const p=new THREE.Vector3(x,y,z).applyMatrix4(tools.tool.matrixWorld).project(camera);
      if(p.z<=-1||p.z>=1)return null;
      corners.push([(p.x+1)*rect.width/2,(1-p.y)*rect.height/2]);
    }
    const xs=corners.map(c=>c[0]),ys=corners.map(c=>c[1]);
    const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
    return {cx,cy,halfWidth:Math.max(22,(Math.max(...xs)-Math.min(...xs))/2),halfHeight:Math.max(22,(Math.max(...ys)-Math.min(...ys))/2)};
  }
  /**
   * Room-scale pick of the pot or any tool in it. The nearest visible opaque
   * surface under the ray wins. With `touch` ({x,y,rect} in canvas pixels) a ray
   * that just misses also counts inside the padded pot box, provided only inert
   * background lies behind the pot there: a nearer occluder or another
   * interactive object keeps its own meaning.
   */
  function toolRayHit(touch=null) {
    if(!tools.group.visible)return false;
    const direct=raycaster.intersectObject(tools.tool,true).some(({object})=>visible(object));
    const box=touch&&!direct?potTouchBox(touch.rect):null;
    if(!direct&&(!box||Math.abs(touch.x-box.cx)>box.halfWidth||Math.abs(touch.y-box.cy)>box.halfHeight))return false;
    const first=raycastVisible(scene).find(isOpaque);
    if(direct){
      for(let ancestor=first?.object;ancestor;ancestor=ancestor.parent)if(ancestor===tools.tool)return true;
      return false;
    }
    if(!first)return true;
    const {radius,height}=tools.body,scale=tools.tool.getWorldScale(new THREE.Vector3()).x;
    const center=new THREE.Vector3(0,height/2,0).applyMatrix4(tools.tool.matrixWorld);
    // Anything nearer than the pot's front face is an occluder.
    if(first.distance<camera.position.distanceTo(center)-radius*scale)return false;
    for(let node=first.object;node;node=node.parent)if(node.userData.action)return false;
    return true;
  }
  function hit(event) {
    if(teardown)return teardownHit(event);
    const rect = canvas.getBoundingClientRect();
    if(!(rect.width>0&&rect.height>0))return null;
    syncPickState();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    if(toolRayHit(event.pointerType==='touch'?{x:event.clientX-rect.left,y:event.clientY-rect.top,rect}:null))return tools.tool.userData.action;
    // Three raycasts include invisible meshes; reject hidden devices explicitly.
    const intersections = raycaster.intersectObjects(clickables, true).filter(({ object }) => {
      for (let node = object; node; node = node.parent) if (!node.visible) return false;
      return true;
    });
    let object = intersections[0]?.object;
    while (object && !object.userData.action) object = object.parent;
    if(focusedScreen&&object?.userData.decoration)return null;
    if(object===tools.tool)return null; // Rejected by the solid-geometry target above.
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
  function visible(object) {for(let node=object;node;node=node.parent)if(!node.visible)return false;return true;}
  // Labels and control visibility change with machine selection, not camera motion.
  // Keep this catalogue stable so the RAF projection path does no catalogue work.
  /** @type {string | null} */
  let nativeControlMachine = null;
  /** @type {Array<{code: string, label: string, kind?: 'action'|'toggle'}>} */
  let nativeControlCatalogue = [];
  function nativeControlKeys() {
    if (nativeControlMachine === machine) return nativeControlCatalogue;
    const labels={C64Space:'SPACE',C64CursorDown:'CURSOR ↓ (SHIFT for ↑)',C64CursorRight:'CURSOR → (SHIFT for ←)',C64Restore:'RESTORE',KeyZ:'A',KeyX:'B',ShiftRight:'SELECT',Enter:'START',Space:'FIRE',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'};
    const keys=(machine==='gameboy'?gameboyButtons:controlRegions.filter(({object})=>visible(object))).map(({object,code,kind})=>({code,...(kind?{kind}:{}),label:(code.startsWith('Numpad')?'Keypad ':'')+(object.userData.legend==='SHIFT'?(code==='ShiftLeft'?'Left SHIFT':'Right SHIFT'):object.userData.legend||labels[code]||keyShort(code))}));
    if(joystickControls.some(({group})=>visible(group)))for(const code of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])keys.push({code,label:'Joystick '+labels[code]});
    nativeControlCatalogue = [...new Map(keys.map(key=>[key.code,key])).values()];
    nativeControlMachine = machine;
    return nativeControlCatalogue;
  }
  function physicalControlPoints() {
    if(machine==='gameboy')return gameboyControlPoints();
    if(!physicalControlsEnabled)return [];
    const all=focusedScreen==='controls'||focusedScreen==='machine';
    // Test the cheap condition first: the parent-chain visibility walk over every
    // key region would otherwise run on every room frame.
    const joystickOnly=!all&&joystickInputVisible();
    if(!all&&!joystickOnly)return [];
    return controlRegions.filter(({object})=>(all||joystickControls.some(({group})=>group===object.parent))&&visible(object)).map(({object,code,point,size,kind})=>{
      const center=point.clone().applyMatrix4(object.matrixWorld).project(camera);
      const scale=object.getWorldScale(new THREE.Vector3()),distance=camera.position.distanceTo(object.getWorldPosition(new THREE.Vector3()));
      const radius=Math.max(5,size*Math.max(scale.x,scale.y,scale.z)*container.clientHeight/(2*distance*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))));
      return {code,...(kind?{kind}:{}),label:object.userData.legend||({KeyZ:'A',KeyX:'B',ShiftRight:'SELECT',Enter:'START',Space:'FIRE'}[code])||keyShort(code),x:(center.x+1)*container.clientWidth/2,y:(1-center.y)*container.clientHeight/2,z:center.z,radius,object};
    });
  }
  function physicalKeyAt(event,control=null) {
    if(teardown||!physicalControlsEnabled)return null;
    const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;
    if(!(rect.width>0&&rect.height>0))return null;
    syncPickState();
    pointer.set(x/rect.width*2-1,1-y/rect.height*2);raycaster.setFromCamera(pointer,camera);
    // A tool directly under the pointer owns the press at room scale too, so a
    // freshly started machine's keys or joystick padding cannot take it.
    if(!control&&toolRayHit(event.pointerType==='touch'?{x,y,rect}:null))return null;
    // A tilted cap can cross its own fire button in projection. Preserve that
    // distinct button's target for a second finger, but never steal an already
    // captured stick's drag when it travels across fire.
    if(!control&&joystickInputVisible()) {
      const fire=physicalControlPoints().find(key=>key.object.parent.userData.physicalJoystick&&key.z>-1&&key.z<1&&Math.abs(x-key.x)<=key.radius&&Math.abs(y-key.y)<=key.radius);
      if(fire)return fire.code;
    }
    if(joystickInputVisible()) {
      // Capture the actual visible handle, with a 44px touch allowance where it
      // does not cover the CRT, a key, or other hardware. Never grab through it.
      const sticks=joystickControls.filter(({group,handle})=>{
        if(!visible(group))return false;
        const world=handle.getWorldPosition(new THREE.Vector3()),p=world.clone().project(camera),scale=group.getWorldScale(new THREE.Vector3());
        const radius=Math.max(22,.10*Math.max(scale.x,scale.y,scale.z)*rect.height/(2*camera.position.distanceTo(world)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))));
        return p.z>-1&&p.z<1&&Math.hypot(x-(p.x+1)*rect.width/2,y-(1-p.y)*rect.height/2)<=radius;
      });
      let stick=control?.stick;
      if(!stick&&sticks.length) {
        const firstHit=raycaster.intersectObjects(scene.children,true).find(({object})=>visible(object)&&(!object.material.transparent||object.material.opacity>.5)),front=firstHit?.object;
        stick=sticks.find(({handle})=>front===handle);
        if(!stick)for(const candidate of sticks) {
          const point=candidate.handle.getWorldPosition(new THREE.Vector3()).project(camera);
          if(point.z<=-1||point.z>=1)continue;
          const px=(point.x+1)*rect.width/2,py=(1-point.y)*rect.height/2;
          if(Math.hypot(x-px,y-py)>22)continue;
          // Reserve other controls' own padding, including the separate fire
          // button. Inert background behind the handle may share its touch area;
          // other interactive hardware and nearer occluders may not.
          if(physicalControlPoints().some(key=>Math.abs(x-key.x)<=key.radius&&Math.abs(y-key.y)<=key.radius))continue;
          let parent=front,interactiveParent=null;
          while(parent&&parent!==candidate.group){if(parent.userData.action)interactiveParent=parent;parent=parent.parent;}
          const world=candidate.handle.getWorldPosition(new THREE.Vector3()),scale=candidate.group.getWorldScale(new THREE.Vector3());
          if(front?.userData.keyCodes||(!parent&&(interactiveParent||firstHit?.distance<camera.position.distanceTo(world)-.10*Math.max(scale.x,scale.y,scale.z))))continue;
          const centerRay=new THREE.Raycaster();centerRay.setFromCamera(new THREE.Vector2(point.x,point.y),camera);
          const visibleHandle=centerRay.intersectObjects(scene.children,true).find(({object})=>visible(object)&&(!object.material.transparent||object.material.opacity>.5))?.object;
          if(visibleHandle===candidate.handle){stick=candidate;break;}
        }
      }
      if(stick) {
        // Screen-space displacement from the actual grab point avoids a jump
        // on the cap's edge and keeps up/down intuitive in every camera pose.
        const drag=control||{stick,x:event.clientX,y:event.clientY};
        const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
        const limit=Math.max(6,Math.max(Math.abs(dx),Math.abs(dy))*.42),codes=[];
        if(dx>limit)codes.push('ArrowRight');if(dx< -limit)codes.push('ArrowLeft');
        if(dy>limit)codes.push('ArrowDown');if(dy< -limit)codes.push('ArrowUp');
        return {codes,control:drag};
      }
    }
    if(focusedScreen===null) {
      // At room scale use the real frontmost mesh, not a padded projection
      // that could steal a tap from shelves, props or the screen above the keys.
      const front=raycaster.intersectObjects(scene.children,true).find(({object})=>visible(object)&&(!object.material.transparent||object.material.opacity>.5));
      if(!front)return null;
      const local=front.object.worldToLocal(front.point);
      let selected=null,closest=Infinity;
      // The two ends of a D-pad rocker share a single mesh.
      for(const region of machine==='gameboy'?gameboyButtons:controlRegions) {
        if(region.object!==front.object)continue;
        const distance=region.point.distanceToSquared(local);
        if(distance<closest){selected=region;closest=distance;}
      }
      return selected?.kind?{action:selected.code}:selected?.code??null;
    }
    let nearest=null,distance=Infinity;
    for(const key of physicalControlPoints()) {
      if(key.z<=-1||key.z>=1||key.x<0||key.x>rect.width||key.y<0||key.y>rect.height||Math.abs(x-key.x)>key.radius||Math.abs(y-key.y)>key.radius)continue;
      const d=(x-key.x)**2+(y-key.y)**2;if(d<distance){distance=d;nearest=key.kind?{action:key.code}:key.code;}
    }
    return nearest;
  }
  /** @returns {number} Smallest allowed zoom factor for the active teardown view. */
  function teardownZoomMin() {
    if(!isIbmPlanarView())return TEARDOWN_ZOOM_MIN;
    // The fixed fraction is a ceiling on closeness; the absolute floor keeps the
    // board clear of the near plane if the fitted distance is ever small.
    return Math.min(1,Math.max(TEARDOWN_ZOOM_MIN_IBM_PLANAR,teardownFitDistance>0?TEARDOWN_IBM_MIN_TARGET_DISTANCE/teardownFitDistance:0));
  }
  /** @returns {boolean} True while the IBM 5150 main planar (the first view) is shown. */
  function isIbmPlanarView() {
    return !!teardown&&machine==='dos'&&teardown.activeView.photo.key===teardown.views.keys().next().value;
  }
  /** One step out per empty-background tap: zoomed board, fitted board, assembly, closed. */
  function stepTeardownBack() {
    if(disposed||!teardown)return;
    if(teardownLevel==='board'){
      const displaced=desiredZoom<.999||orbitDesired.lengthSq()>1e-8||panDesired.lengthSq()>1e-10;
      if(displaced){
        desiredZoom=1;if(reducedMotion.matches)teardownZoom=1;
        resetLook();return;
      }
      showTeardownAssembly();return;
    }
    setTeardown(false);
  }
  function zoomTeardown(deltaY) {
    if(disposed||!teardown)return false;
    setDesiredZoom(desiredZoom*Math.exp(deltaY*.0012));
    return true;
  }
  function setDesiredZoom(value) {
    desiredZoom=Math.min(1,Math.max(teardownZoomMin(),value));
    if(reducedMotion.matches)teardownZoom=desiredZoom;
  }
  // Focused-board pinch: zoom is the zoom at pinch start divided by the span ratio,
  // so it follows the current finger span and never accumulates clamped steps.
  let pinchBaseZoom=1;
  function startTeardownPinch() { pinchBaseZoom=desiredZoom; }
  function scaleTeardownPinch(ratio) {
    if(disposed||!teardown||!(ratio>0)||!Number.isFinite(ratio))return false;
    setDesiredZoom(pinchBaseZoom*ratio);
    return true;
  }
  pointerControls = createRoomPointerControls(canvas, {
    hit, canDrag: () => !disposed && (!!teardown || !reducedMotion.matches),
    latchTouchAction: action => action===tools.tool.userData.action,
    protectTargetPress: () => !!teardown,
    canLookOverTarget: () => !disposed && !!teardown,
    onWheel: deltaY => zoomTeardown(deltaY),
    onHover:event=>{if(teardown)updateHover(event);},
    canBackgroundTap: () => !disposed && (!!teardown || !!focusedScreen),
    canOrbit: canOrbitTeardown, onOrbit: orbitTeardown, canPan: canOrbitTeardown, onPan: panTeardown,
    onPinchStart: startTeardownPinch, onPinchScale: scaleTeardownPinch,
    onBackgroundTap: () => {if(teardown)stepTeardownBack();else onBackgroundTap();},
    keyAt: physicalKeyAt, onKey: (code,down) => {
      const held=onPhysicalKey(code,down);
      // Mechanical feedback is independent of whether an emulator accepts input.
      setKey(code,down||held===true);
    },
    onActionPress:(code,down)=>paintKey(code,down,'machine',actionPressVisual),
    onAction:onPhysicalAction,onLook: (x,y) => desiredLook.set(x,y), document, window,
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
    if (disposed || !presentationEnabled) return;
    try {
      renderFrame(time);
      if (presentationEnabled && !disposed) animation = requestAnimationFrame(animate);
    } catch (error) { fail(error); }
  }
  // Camera, decorations, GPU rendering and DOM projection are one frame. Any
  // failure must release resources and notify the accessible fallback owner.
  function renderFrame(time) {
    const delta = lastTime ? Math.min((time - lastTime) / 1000, .1) : .016; lastTime = time;
    const alpha = reducedMotion.matches ? 1 : 1 - Math.exp(-5 * delta);
    basePosition.lerp(desiredPosition, alpha); target.lerp(desiredTarget, alpha);
    // A separate bounded offset never accumulates into the fitted camera pose.
    // Exponential spring return is frame-rate independent and does not overshoot.
    if(reducedMotion.matches&&!teardown)look.set(0,0);
    else if(reducedMotion.matches)look.copy(desiredLook); // Direct response, no easing.
    else look.lerp(desiredLook,1-Math.exp(-10*delta));
    if(look.lengthSq()<1e-10 && desiredLook.lengthSq()===0)look.set(0,0);
    if(!teardown){teardownZoom=desiredZoom=1;zoomKey='';}
    else if(reducedMotion.matches)teardownZoom=desiredZoom;
    else{teardownZoom+=(desiredZoom-teardownZoom)*(1-Math.exp(-12*delta));if(Math.abs(desiredZoom-teardownZoom)<1e-4)teardownZoom=desiredZoom;}
    // The focused board's orbit and pan persist after release and ease like zoom.
    if(teardown){
      clampOrbit(orbitDesired);clampPan(panDesired);
      if(reducedMotion.matches){orbit.copy(orbitDesired);pan.copy(panDesired);}
      else{
        const blend=1-Math.exp(-12*delta);
        orbit.lerp(orbitDesired,blend);pan.lerp(panDesired,blend);
        if(orbit.distanceToSquared(orbitDesired)<1e-10)orbit.copy(orbitDesired);
        if(pan.distanceToSquared(panDesired)<1e-10)pan.copy(panDesired);
      }
    }else{orbit.set(0,0);orbitDesired.set(0,0);pan.set(0,0);panDesired.set(0,0);}
    // PCB inspection allows a larger, still bounded, look-around than the room.
    lookOffset.copy(basePosition).sub(target).multiplyScalar(teardownZoom).applyAxisAngle(worldUp,-(look.x*(teardown?TEARDOWN_ORBIT_YAW:.04)+orbit.x));
    lookRight.crossVectors(worldUp,lookOffset).normalize();
    // Positive pointer Y means look down, matching the horizontal look direction.
    lookOffset.applyAxisAngle(lookRight,-(look.y*(teardown?TEARDOWN_ORBIT_PITCH:.025)+orbit.y));
    lookTarget.copy(target).add(pan);
    camera.position.copy(lookTarget).add(lookOffset);camera.lookAt(lookTarget);
    for(const pivot of joystickPivots){
      const alpha=reducedMotion.matches?1:1-Math.exp(-22*delta);
      for(const [axis,key] of [['x','tiltX'],['z','tiltZ']]){const target=pivot.userData[key]||0;pivot.rotation[axis]+=(target-pivot.rotation[axis])*alpha;if(Math.abs(target-pivot.rotation[axis])<1e-5)pivot.rotation[axis]=target;}
    }
    updateDecorations(delta);
    if(teardown&&teardownLift<1){
      teardownLift=reducedMotion.matches?1:Math.min(1,teardownLift+delta*2.8);
      teardown.setLift(1-(1-teardownLift)**3);
      if(teardownLevel==='board'&&teardown.activeView.followLift)updateCamera();
    }
    renderer.render(scene, camera);
    const active=activeScreen();
    const aspectOf=surface=>{const size=surface.getWorldScale(new THREE.Vector3());return surface.geometry.parameters.width*size.x/(surface.geometry.parameters.height*size.y);};
    if(teardown){onLayout({laptop:null,machine:null,nativeControls:[],gameboyControls:[],physicalControls:[]});return;}
    onLayout({laptop:screenCorners(laptopScreen),machine:screenCorners(active),laptopAspect:aspectOf(laptopScreen),machineAspect:aspectOf(active),gameboyControls:gameboyControlPoints(),physicalControls:physicalControlPoints().map(({object,...key})=>key),nativeControls:nativeControlKeys()});
  }
  /** Suspend only room presentation; emulator execution and frame input remain independent.
   * @param {boolean} enabled
   */
  function setPresentationEnabled(enabled) {
    if (disposed || presentationEnabled === enabled) return;
    presentationEnabled = enabled;
    cancelAnimationFrame(animation);
    lastTime = 0;
    if (enabled) animation = requestAnimationFrame(animate);
  }
  function fail(error) {
    if (disposed) return;
    cleanup(); // Preserve the original frame/context error even if release fails.
    onError(error);
  }
  const contextLost = event => {
    event.preventDefault();
    fail(new Error('The browser lost its WebGL context. The editor and emulator are still available.'));
  };
  canvas.addEventListener('webglcontextlost', contextLost);
  disconnectContext = () => canvas.removeEventListener('webglcontextlost', contextLost);
  setMachine(shelfMachines[initialMachine]?initialMachine:'dos');basePosition.copy(desiredPosition);camera.position.copy(desiredPosition);target.copy(desiredTarget);camera.lookAt(target);// Queue the initially visible programs together before the renderer waits for
  // any one of them. Use the real room as the lighting/environment target;
  // hidden devices and teardown materials still link only when opened.
  if(typeof renderer.compile==='function'){
    const visibleOnly=new THREE.Object3D();
    visibleOnly.traverse=visit=>scene.traverseVisible(node=>{
      if(node.material&&node.material.visible!==false)visit(node);
    });
    visibleOnly.traverseVisible=()=>{}; // avoid registering the room lights twice
    renderer.compile(visibleOnly,camera,scene);
  }
  animation=requestAnimationFrame(animate);
  return {
    setTeardown,focusTeardown,showTeardownAssembly,selectTeardownView:showTeardownView,selectTeardownChip:selectTeardownPart,
    setPresentationEnabled, setMachine, setOverview, setFrame, setScreenMessage, focusScreen, setKey, releaseKeys, triggerDecoration, setAmbientMotion,
    releasePointerKeys: () => pointerControls?.releaseKeys(),
    setPhysicalControlsEnabled(value) { physicalControlsEnabled=!!value; if(!physicalControlsEnabled)resetGesture(); },
    get stats() { return { machine, overview, focusedScreen, layoutProfile, reducedRendering:reduced, theme:'restoration-loft', decorations:{...decorationState}, ambientMotion, staticBatch, hardwareBatch, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, drawCalls: renderer.info.render.calls }; },
    dispose
  };
  function dispose() {
    const errors = cleanup();
    if (errors.length) throw new AggregateError(errors, 'Scene cleanup failed.');
  }
  } catch (error) {
    cleanup(); // Never replace an initialization failure with a cleanup error.
    throw error;
  }
}

