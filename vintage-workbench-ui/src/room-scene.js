import * as THREE from './vendor/three.module.js';
import { C64_WIDTH, C64_HEIGHT } from './emulators/c64-format.mjs';
import { createLoftMaterials, roundedBoxGeometry, batchStaticLoft, batchInertHardware } from './loft-assets.js';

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
export function createRoomScene(container, { onMachine = () => {}, onDisks = () => {}, onScreen = () => {}, onWorkbench = () => {}, onLayout = () => {}, onError = () => {} } = {}) {
  const compact = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
  const { renderer, reduced } = createCompatibleRenderer(THREE.WebGLRenderer, compact);
  const canvas = renderer.domElement, scene = new THREE.Scene();
  const materials = new Set(), textures = new Set();
  let observer = null, animation, disconnectResize = () => {};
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
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clickables = [];
  let focusedScreen = null;
  const keyMeshes = { laptop: new Map(), machine: new Map() };
  const joystickPivots=[], pressedMachineKeys=new Set();
  const physicalRows = [['Escape','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','Minus','Equal','Backspace','Delete'],['Tab','KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP','BracketLeft','BracketRight','Backslash','Enter'],['CapsLock','KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon','Quote','Enter','ArrowUp','Home'],['ShiftLeft','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','Comma','Period','Slash','ShiftRight','ArrowLeft','ArrowDown','ArrowRight']];
  function registerKey(object, code, kind='machine', axis='y') {
    if (!code) return; object.userData.keyCodes=[...(object.userData.keyCodes||[]),code];object.userData.keyKind=kind; const entry={object,axis,rest:object.position[axis]};
    if (!keyMeshes[kind].has(code)) keyMeshes[kind].set(code,[]); keyMeshes[kind].get(code).push(entry);
  }
  function setKey(code, down, kind='machine') { if(kind==='machine'){if(down)pressedMachineKeys.add(code);else pressedMachineKeys.delete(code);for(const pivot of joystickPivots){pivot.rotation.x=(Number(pressedMachineKeys.has('ArrowDown'))-Number(pressedMachineKeys.has('ArrowUp')))*.18;pivot.rotation.z=(Number(pressedMachineKeys.has('ArrowLeft'))-Number(pressedMachineKeys.has('ArrowRight')))*.18;}} for(const key of keyMeshes[kind]?.get(code)||[]) {const active=key.object.userData.pressedKeys||=new Set();if(down)active.add(code);else active.delete(code);key.object.position[key.axis]=key.rest-(active.size ? .016 : 0);} }
  function releaseKeys() { for(const code of [...pressedMachineKeys])setKey(code,false); for(const kind of Object.keys(keyMeshes)) for(const code of keyMeshes[kind].keys()) setKey(code,false,kind); }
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
  const brass = loftMaterials.brass, green = loftMaterials.panel, paper = loftMaterials.paper;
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
  function interactive(object, callback) { object.userData.action = callback; clickables.push(object); }
  // Restoration Loft: front-facing workbench, cool rain at left, warm task light.
  // Inert room dressing is batched later; functional hardware stays independently owned.
  const loft = new THREE.Group(); loft.name = 'restoration-loft-architecture'; scene.add(loft);
  const oakLight = mat('#d8ac77', {map:wood.map,roughness:.7});
  const oakDark = mat('#9b6b42', {map:wood.map,roughness:.8});
  const panelLight = mat('#a6a779', {map:green.map,bumpMap:green.map,bumpScale:.009});
  const panelDark = mat('#78835d', {map:green.map,bumpMap:green.map,bumpScale:.009});
  box(11, 6, .16, 0, 2.4, -1.84, loftMaterials.panelEdge, loft);
  for (let i = 0; i < 24; i++) {
    box(.365, 5.4, .075, -4.37 + i * .38, 2.43, -1.72, [green,panelDark,green,panelLight][i%4], loft);
    box(.012, 5.4, .019, -4.18 + i * .38, 2.43, -1.67, loftMaterials.panelEdge, loft);
  }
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
  beam([-4.6,3.15,-1.4],[-1.25,5.35,-1.4],.29,.48);
  beam([-4.35,3.35,.1],[-1.05,5.55,.1],.23,.42);
  box(9,.22,.38,0,5.25,-1.55,edgeWood,loft);
  // Deep timber desk with separate planks and rubbed front edge, rather than a flat slab.
  box(7.45,.21,2.95,0,.80,.02,edgeWood,loft);
  for(let i=0;i<9;i++) roundBox(7.44,.095,.318,0,.936,-1.29+i*.327,[wood,oakLight,wood,oakDark][i%4],loft,.014);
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
  // Rainy attic casement. Everything is geometry and local material, not a backdrop photo.
  const windowGroup=new THREE.Group(); windowGroup.name='rain-window';windowGroup.position.set(-3.72,2.73,-.75);windowGroup.rotation.y=.52;loft.add(windowGroup);
  const sky=mat('#59728c',{emissive:'#405b79',emissiveIntensity:.48,roughness:.22});
  box(1.7,3.5,.045,0,0,-.035,sky,windowGroup);
  const distant=mat('#202f3e',{roughness:1});
  for(let i=0;i<8;i++) {
    const x=-.8+i*.21;box(.16,.22+(i%3)*.13,.016,x,-1.48+(i%3)*.065,0,distant,windowGroup);
    for(let j=0;j<3;j++) box(.016,.029,.008,x-.05+j*.046,-1.44+(i%2)*.06,.013,mat(i%2?'#ae9974':'#596b7c'),windowGroup);
  }
  segment([-.4,-1.65,.025],[-.23,1.65,.025],.025,distant,windowGroup);
  for(let i=0;i<9;i++) {
    const y=-1.2+i*.32, side=i%2?1:-1;
    segment([-.25,y,.026],[-.25+side*.54,y+.45,.027],.012,distant,windowGroup);
    segment([-.25+side*.32,y+.27,.027],[-.25+side*.38,y+.67,.027],.006,distant,windowGroup);
  }
  const rain=mat('#a9becb',{transparent:true,opacity:.34,roughness:.18,metalness:.25});
  for(let i=0;i<63;i++) {
    const x=-.78+(i*.297)%1.55,y=-1.6+(i*.419)%3.2;
    const drop=box(.004,.05+(i%4)*.028,.003,x,y,.065,rain,windowGroup);drop.rotation.z=-.14;
  }
  for(const x of [-.91,0,.91]) box(.075,3.65,.16,x,0,.095,edgeWood,windowGroup);
  for(const y of [-1.82,-.6,.6,1.82]) box(1.88,.085,.16,0,y,.095,edgeWood,windowGroup);
  box(2.02,.13,.39,0,-1.87,.16,wood,windowGroup);
  // Every live machine owns an aspect-correct native framebuffer surface.
  const mainComputer = new THREE.Group(); mainComputer.position.set(1.60, .99, -.45); mainComputer.scale.setScalar(2.0); scene.add(mainComputer);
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
    const ctx=canvas.getContext('2d');ctx.fillStyle=dark?'#48443b':'#cbc4ad';ctx.fillRect(0,0,1024,512);
    ctx.fillStyle=dark?'#e7ddc5':'#484337';ctx.font='bold 15px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    keyNames.forEach((code,i)=>ctx.fillText(keyShort(code),(i%16)*64+32,Math.floor(i/16)*64+25,56));
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;textures.add(map);
    const material=new THREE.MeshStandardMaterial({color:'#ffffff',map,roughness:.6});materials.add(material);return material;
  }
  const paleKeycap=keyAtlas(false),darkKeycap=keyAtlas(true);
  function keycap(w,h,d,x,y,z,code,dark,parent) {
    const geometry=roundedBoxGeometry(w,h,d,.006),uv=geometry.attributes.uv,positions=geometry.attributes.position,normals=geometry.attributes.normal;
    const index=Math.max(0,keyNames.indexOf(code)),col=index%16,row=Math.floor(index/16);
    for(let i=0;i<uv.count;i++) {
      if(normals.getY(i)>.55)uv.setXY(i,(col+Math.max(.02,Math.min(.98,positions.getX(i)/w+.5)))/16,1-(row+Math.max(.02,Math.min(.98,positions.getZ(i)/d+.5)))/8);
      else uv.setXY(i,.01/16,1-.02/8);
    }
    return mesh(geometry,dark?darkKeycap:paleKeycap,x,y,z,parent);
  }
  function keyboard(parent, x, y, z, scale = 1, style = beige, kind = 'machine') {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(scale); parent.add(g);
    roundBox(1.26, .075, .43, 0, 0, 0, style, g, .018);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 15; col++) { const key=keycap(.062, .025, .061, -.55 + col * .078, .047, -.15 + row * .079,physicalRows[row][col],row===0,g); if(parent===scene)registerKey(key,physicalRows[row][col],kind); }
    const space=keycap(.5, .025, .053, -.05, .047, .171,'Space',false,g); if(parent===scene)registerKey(space,'Space',kind);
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
    const vertical=box(.065, .23, .045, -.19, .38, .108, black, g); if(liveMaterial){registerKey(vertical,'ArrowUp','machine','z');registerKey(vertical,'ArrowDown','machine','z');}
    const horizontal=box(.23, .065, .046, -.19, .38, .109, black, g); if(liveMaterial){registerKey(horizontal,'ArrowLeft','machine','z');registerKey(horizontal,'ArrowRight','machine','z');}
    for (const [x, y, code] of [[.15, .34,'KeyX'], [.27, .4,'KeyZ']]) {const button=cylinder(.047,.032,x,y,.116,buttonRed,g);button.rotation.x=Math.PI/2;if(liveMaterial)registerKey(button,code,'machine','z');}
    for (const x of [-.065, .065]) { const button = box(.09, .025, .026, x, .19, .103, handheldBezel, g); button.rotation.z = .25; if(liveMaterial)registerKey(button,x<0?'ShiftRight':'Enter','machine','z'); }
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
  deskHandheld.group.position.set(1.38, 1.01, -.08);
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
  // A segmented cable uses ordinary owned/disposable geometry, no external assets.
  const cablePoints = [[1.35, 1.0, .65], [1.71, 1.0, .46], [2.16, 1.0, .52], [2.64, 1.01, .67]];
  for (let i = 1; i < cablePoints.length; i++) {
    const from = new THREE.Vector3(...cablePoints[i - 1]), to = new THREE.Vector3(...cablePoints[i]);
    const middle = from.clone().add(to).multiplyScalar(.5), direction = to.clone().sub(from);
    const cable = cylinder(.008, direction.length(), middle.x, middle.y, middle.z, black, deskNes);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  }
  const mainKeyboard = keyboard(scene, 1.50, 1.035, .85, 1.65);
  mainKeyboard.rotation.y = -.045;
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
  roundBox(7.38,.15,.83,.05,3.69,-1.18,wood,loft,.025);
  roundBox(7.47,.065,.09,.05,3.68,-.735,oakLight,loft,.015);
  for(const x of [-2.4,2.4]) {
    box(.055,.43,.055,x,3.43,-1.59,brass,loft);
    box(.055,.055,.57,x,3.49,-1.33,brass,loft);
    segment([x,3.25,-1.57],[x,3.49,-1.03],.024,brass);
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
    box(.92,.065,.56,0,.04,0,charcoal,g);
    const rows=[['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0'],['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY','KeyU','KeyI','KeyO','KeyP'],['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Enter'],['ShiftLeft','KeyZ','KeyX','KeyC','KeyV','KeyB','KeyN','KeyM','ShiftRight','Space']];
    const arrows={Digit5:'ArrowLeft',Digit6:'ArrowDown',Digit7:'ArrowUp',Digit8:'ArrowRight'};
    for(let row=0;row<4;row++)for(let col=0;col<10;col++) {
      const key=box(.067,.024,.065,-.373+col*.083,.082,-.14+row*.085,rubber,g),code=rows[row][col];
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
  const specs = [{id:'dos',x:-2.85,text:'01 IBM PC'},{id:'c64',x:-1.90,text:'02 COMMODORE 64'},{id:'atari',x:-.95,text:'03 ATARI 800'},{id:'gameboy',x:0,text:'04 GAME BOY'},{id:'nes',x:.95,text:'05 NINTENDO NES'},{id:'atari2600',x:1.90,text:'06 ATARI 2600'},{id:'spectrum',x:2.85,text:'07 ZX SPECTRUM'}];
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
      const body = box(.85, .14, .42, 0, .08, .05, miniMat, g);
      keyboard(g, 0, .14, .13, .6, miniMat);
      if (spec.id === 'atari') { box(.85, .14, .2, 0, .19, -.13, miniMat, g); for (let i = 0; i < 9; i++) box(.012, .006, .15, -.32 + i * .08, .264, -.13, black, g); }
      else box(.61, .018, .035, 0, .16, -.09, black, g);
      body.userData.machine = spec.id;
    }
    if(['c64','atari','atari2600','nes'].includes(spec.id))g.rotation.x=spec.id==='c64'?.42:.27;
    const tag = label(spec.text, .91, .11, 0, -.075, .375, g, '#302b21', '#cbb993'); interactive(g, () => onMachine(spec.id));
    tag.position.copy(new THREE.Vector3(0,-.105,.435).applyQuaternion(g.quaternion.clone().invert()));tag.rotation.x=-g.rotation.x;
    g.userData.tag = tag;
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
    label(i?'NEW':'PROJECTS',.26,.105,0,-.07,.026,disk,'#302b21','#ddcda9');
  }
  for(const x of [-.30,.30])for(const y of [.045,.14])cylinder(.014,.01,x,y,.198,brass,disks).rotation.x=Math.PI/2;
  interactive(disks,onDisks);
  // Articulated brass architect's lamp with pivots, paired arms and warm enamel shade.
  const lampGroup=new THREE.Group();lampGroup.name='brass-task-lamp';loft.add(lampGroup);
  cylinder(.25,.045,-3.30,1.015,-.14,brass,lampGroup);
  cylinder(.19,.037,-3.30,1.051,-.14,loftMaterials.bronze,lampGroup);
  const joints=[[-3.30,1.10,-.14],[-3.44,2.38,-.14],[-2.98,3.70,-.14]];
  for(let i=1;i<joints.length;i++) for(const dz of [-.045,.045])segment(joints[i-1].map((v,k)=>k===2?v+dz:v),joints[i].map((v,k)=>k===2?v+dz:v),.022,brass,lampGroup);
  for(const [x,y,z] of joints){const joint=cylinder(.073,.14,x,y,z,brass,lampGroup);joint.rotation.x=Math.PI/2;const screw=cylinder(.029,.145,x,y,z,loftMaterials.bronze,lampGroup);screw.rotation.x=Math.PI/2;}
  segment([-2.98,3.70,-.14],[-2.92,3.52,-.10],.045,brass,lampGroup);
  const shade=new THREE.Group();shade.position.set(-2.90,3.43,-.10);shade.rotation.z=-.22;lampGroup.add(shade);
  cylinder(.11,.10,0,.18,0,brass,shade);
  const shadeProfile=[new THREE.Vector2(.10,.21),new THREE.Vector2(.16,.17),new THREE.Vector2(.27,.09),new THREE.Vector2(.36,-.11),new THREE.Vector2(.37,-.14)];
  mesh(new THREE.LatheGeometry(shadeProfile,32),brass,0,0,0,shade);
  cylinder(.345,.012,0,-.137,0,mat('#ffcf80',{emissive:'#ffc273',emissiveIntensity:1.15,roughness:1}),shade);
  mesh(new THREE.SphereGeometry(.075,16,12),mat('#fff0b3',{emissive:'#ffd18b',emissiveIntensity:2}),0,-.16,0,shade);
  const lamp=new THREE.PointLight('#ffd092',14,6,2);lamp.position.set(-2.85,3.21,.02);scene.add(lamp);
  // Leather-bound manuals at the edge; their uneven heights lend human scale.
  const bookColors=['#4d3428','#645039','#394b3e','#795b36'];
  for(let i=0;i<4;i++) {
    const x=2.93+i*.14,h=.69+(i%3)*.14;
    roundBox(.12,h,.42,x,1+h/2,-.90,mat(bookColors[i]),loft,.008);
    for(const dy of [.10,h-.11])box(.116,.014,.006,x,1+dy,-.682,brass,loft);
    label(['6502','FIELD','NOTES','1989'][i],.085,.14,x,1+h*.55,-.681,loft,'#bba371',bookColors[i]);
  }
  // A ghost-marked ceramic mug and coffee surface, echoing the approved reference.
  const ceramic=mat('#c8b28c',{roughness:.48});
  cylinder(.125,.24,-2.92,1.11,.81,ceramic,loft);
  cylinder(.108,.008,-2.92,1.234,.81,mat('#35251a',{roughness:.21}),loft);
  const mugHandle=mesh(new THREE.TorusGeometry(.087,.021,8,20),ceramic,-2.76,1.12,.81,loft);mugHandle.rotation.y=.1;
  cylinder(.17,.014,-2.92,.994,.81,edgeWood,loft);
  label('BOO',.12,.057,-2.92,1.12,.938,loft,'#534630','#c8b28c');
  const ghostLine=mat('#b4a58a',{transparent:true,opacity:.42,roughness:1});
  const ghostPoints=[];for(let i=0;i<=12;i++){const a=Math.PI-i*Math.PI/12;ghostPoints.push([2.98+Math.cos(a)*.12,2.29+Math.sin(a)*.14,-1.63]);}
  ghostPoints.push([3.12,2.09,-1.63],[3.04,2.15,-1.63],[2.98,2.09,-1.63],[2.91,2.15,-1.63],[2.85,2.09,-1.63],[2.86,2.29,-1.63]);
  for(let i=1;i<ghostPoints.length;i++)segment(ghostPoints[i-1],ghostPoints[i],.009,ghostLine);
  for(const x of [2.94,3.02])mesh(new THREE.SphereGeometry(.013,8,6),ghostLine,x,2.30,-1.62,loft);
  // Trailing ivy in the upper-right corner, hand-built leaf silhouettes and veins.
  const ivy=new THREE.Group();ivy.name='trailing-ivy';ivy.position.set(.42,.23,0);loft.add(ivy);
  cylinder(.28,.38,3.30,3.73,-1.22,mat('#78513a'),ivy,.21);
  const leafMaterials=[mat('#556a32',{side:THREE.DoubleSide}),mat('#70803d',{side:THREE.DoubleSide}),mat('#3e542c',{side:THREE.DoubleSide})];
  const leafShape=new THREE.Shape();leafShape.moveTo(0,-.13);leafShape.bezierCurveTo(-.18,-.02,-.16,.11,-.06,.13);leafShape.quadraticCurveTo(-.015,.15,0,.08);leafShape.quadraticCurveTo(.09,.18,.14,.08);leafShape.bezierCurveTo(.18,-.03,.04,-.07,0,-.13);
  const leafGeometry=new THREE.ShapeGeometry(leafShape,5);
  for(let vine=0;vine<4;vine++)for(let i=0;i<10;i++) {
    const x=3.2+Math.sin(i*.7+vine)*.15+vine*.09,y=4.17-i*.19,z=-.82+vine*.05;
    if(i)segment([x,y,z],[3.2+Math.sin((i-1)*.7+vine)*.15+vine*.09,y+.19,z],.01,leafMaterials[0],ivy);
    for(const side of [-1,1]){const leaf=mesh(leafGeometry.clone(),leafMaterials[(i+vine)%3],x+side*.12,y,z,ivy);leaf.rotation.z=side*.65+(i%3)*.13;leaf.rotation.y=side*.35;}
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
  const staticBatch=batchStaticLoft(loft);loft.userData.staticBatch=true;
  const hardwareBatch=batchInertHardware(scene);
  function setScreenMessage(title = 'SCREEN OFF', subtitle = 'Start a live DOS session') {
    if (disposed) return;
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
    if (disposed || !['dos', 'gameboy', 'nes', 'c64', 'atari2600', 'spectrum'].includes(machine) || !frame) return;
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
    mainComputer.visible = id !== 'gameboy';
    mainKeyboard.visible = !['gameboy', 'nes', 'c64', 'atari2600', 'spectrum'].includes(id);
    deskC64.visible = c64Screen.visible = id === 'c64';
    pcBase.visible = ['dos','atari'].includes(id);monitorFoot.visible=!pcBase.visible;crt.position.y=pcBase.visible?0:-.12;brand.visible=pcBase.visible;
    deskSpectrum.visible = spectrumScreen.visible = id === 'spectrum';
    deskAtari.visible = atariScreen.visible = id === 'atari2600';
    deskNes.visible = nesScreen.visible = id === 'nes';
    screen.visible = !['nes','c64','atari2600','spectrum'].includes(id);
    deskHandheld.group.visible = id === 'gameboy';
    releaseKeys(); machine = id; updateCamera(); caseMat.color.set(id === 'atari' ? '#dfccaa' : '#fff1d3');
    mainKeyboard.scale.setScalar(id === 'dos' ? 1.65 : 1.5);
    setScreenMessage(id === 'spectrum' ? 'ZX SPECTRUM 48K' : id === 'atari2600' ? 'ATARI 2600' : id === 'nes' ? 'NINTENDO NES' : id === 'gameboy' ? 'GAME BOY' : id === 'dos' ? 'SCREEN OFF' : id === 'c64' ? 'COMMODORE 64' : 'ATARI 800', id === 'spectrum' ? 'ROM-free homebrew / native .SNA' : id === 'atari2600' ? 'NTSC 4 KiB .A26 / ca65 source' : id === 'nes' ? 'Build or import a native .NES cartridge' : id === 'gameboy' ? 'Start a live Game Boy session' : id === 'dos' ? 'Start a live DOS session' : id === 'c64' ? 'Native .PRG / follow workbench availability' : 'Archive preview / runtime unavailable');
    for (const [key, group] of Object.entries(shelfMachines)) group.userData.tag.material.color.set(key === id ? '#ffe3a6' : '#ffffff');
  }
  function activeScreen() { return machine==='gameboy'?deskHandheld.display:machine==='c64'?c64Screen:machine==='nes'?nesScreen:machine==='atari2600'?atariScreen:machine==='spectrum'?spectrumScreen:screen; }
  function updateCamera() {
    const aspect=Math.max(.3,container.clientWidth/Math.max(1,container.clientHeight));
    camera.fov=aspect<1 && !focusedScreen?43:38; camera.aspect=aspect; camera.updateProjectionMatrix();
    if(focusedScreen) {
      scene.updateMatrixWorld(true);
      const surface=focusedScreen==='laptop'?laptopScreen:activeScreen();
      const center=surface.getWorldPosition(new THREE.Vector3());
      const normal=new THREE.Vector3(0,0,1).transformDirection(surface.matrixWorld);
      const w=surface.geometry.parameters.width, h=surface.geometry.parameters.height;
      const scale=surface.getWorldScale(new THREE.Vector3());
      const viewportHeight=Math.max(1,container.clientHeight),safeWidth=aspect<1?.90:.88;
      const top=Math.min(74,viewportHeight*.16);
      const bottom=focusedScreen==='machine'?(aspect<1?Math.min(190,viewportHeight*.30):Math.min(150,viewportHeight*.24)):Math.min(28,viewportHeight*.08);
      const safeHeight=(viewportHeight-top-bottom)/viewportHeight,tangent=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      const distance=Math.max(h*scale.y/safeHeight,w*scale.x/(aspect*safeWidth))/(2*tangent);
      const up=new THREE.Vector3(0,1,0).transformDirection(surface.matrixWorld);
      desiredTarget.copy(center).addScaledVector(up,(top-bottom)/viewportHeight*distance*tangent);desiredPosition.copy(desiredTarget).addScaledVector(normal,distance);return;
    }
    const fitDistance=Math.max(5.70,7.55/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*aspect));
    desiredPosition.set(overview?.28:0,overview?2.92:2.62,fitDistance+(overview?1.15:0));
    desiredTarget.set(0,overview?2.35:2.30,-.35);
  }
  function setOverview(value) { overview=!!value; focusedScreen=null; updateCamera(); }
  function focusScreen(value) { focusedScreen=['laptop','machine'].includes(value)?value:null; overview=false; updateCamera(); }
  function screenCorners(surface) {
    const w=surface.geometry.parameters.width/2,h=surface.geometry.parameters.height/2;
    return [[-w,h],[w,h],[w,-h],[-w,-h]].map(([x,y])=>{
      const p=new THREE.Vector3(x,y,.001).applyMatrix4(surface.matrixWorld).project(camera);
      return {x:(p.x+1)*container.clientWidth/2,y:(1-p.y)*container.clientHeight/2,z:p.z};
    });
  }
  const resize = () => { const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); updateCamera(); };
  observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  disconnectResize = () => { if (observer) observer.disconnect(); else window.removeEventListener('resize', resize); };
  if (observer) observer.observe(container); else window.addEventListener('resize', resize);
  resize();
  // The shelf remains the pointer selector on small screens. Pad its projected
  // silhouettes to a 44px target where space allows; resolve overlapping padding
  // by nearest model center rather than adding a visible device-button row.
  // Shelf transforms are static, so cache world bounds rather than traversing
  // their meshes on every pointer movement.
  scene.updateMatrixWorld(true);
  const shelfHitBounds=Object.values(shelfMachines).map(group=>{
    const box=new THREE.Box3().setFromObject(group),corners=[];
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])corners.push(new THREE.Vector3(x,y,z));
    return {group,corners};
  });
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
    const rect = canvas.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // Three raycasts include invisible meshes; reject hidden devices explicitly.
    const intersections = raycaster.intersectObjects(clickables, true).filter(({ object }) => {
      for (let node = object; node; node = node.parent) if (!node.visible) return false;
      return true;
    });
    let object = intersections[0]?.object;
    while (object && !object.userData.action) object = object.parent;
    if(object?.userData.machineId)return object.userData.action;
    return paddedShelfHit(event,rect)||object?.userData.action||null;
  }
  const click = event => { if (event.button === 0) hit(event)?.(); };
  const move = event => { canvas.style.cursor = hit(event) ? 'pointer' : 'default'; };
  canvas.addEventListener('click', click); canvas.addEventListener('pointermove', move);
  function animate(time) {
    if (disposed) return;
    const delta = lastTime ? Math.min((time - lastTime) / 1000, .1) : .016; lastTime = time;
    const alpha = reducedMotion.matches ? 1 : 1 - Math.exp(-5 * delta);
    camera.position.lerp(desiredPosition, alpha); target.lerp(desiredTarget, alpha); camera.lookAt(target);
    try { renderer.render(scene, camera); } catch (error) { fail(error); return; }
    const active=activeScreen();
    const aspectOf=surface=>{const size=surface.getWorldScale(new THREE.Vector3());return surface.geometry.parameters.width*size.x/(surface.geometry.parameters.height*size.y);};
    onLayout({laptop:screenCorners(laptopScreen),machine:screenCorners(active),laptopAspect:aspectOf(laptopScreen),machineAspect:aspectOf(active)});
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
  setMachine('dos');camera.position.copy(desiredPosition);target.copy(desiredTarget);camera.lookAt(target);animation=requestAnimationFrame(animate);
  return {
    setMachine, setOverview, setFrame, setScreenMessage, focusScreen, setKey, releaseKeys,
    get stats() { return { machine, overview, focusedScreen, reducedRendering:reduced, theme:'restoration-loft', staticBatch, hardwareBatch, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, drawCalls: renderer.info.render.calls }; },
    dispose
  };
  function dispose() {
      if (disposed) return; disposed = true; cancelAnimationFrame(animation);
      disconnectResize();
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.removeEventListener('click', click); canvas.removeEventListener('pointermove', move);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      for (const material of materials) material.dispose(); for (const texture of textures) texture.dispose();
      renderer.dispose(); canvas.remove();
  }
  } catch (error) {
    cancelAnimationFrame(animation); disconnectResize();
    scene.traverse(object => { if (object.geometry) object.geometry.dispose(); });
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
    renderer.dispose(); canvas.remove();
    throw error;
  }
}
