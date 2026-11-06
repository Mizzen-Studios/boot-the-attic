import * as THREE from './vendor/three.module.js';
import { C64_WIDTH, C64_HEIGHT } from './emulators/c64-format.mjs';

/** Local geometry and canvas textures only. Frame input remains owned by the caller. */
export function createRoomScene(container, { onMachine = () => {}, onDisks = () => {}, onScreen = () => {}, onWorkbench = () => {}, onLayout = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#263228');
  scene.fog = new THREE.Fog('#263228', 10, 20);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 40);
  const target = new THREE.Vector3(0, 1.23, 0);
  const desiredTarget = target.clone();
  const desiredPosition = new THREE.Vector3(4.25, 3.35, 6.1);
  camera.position.copy(desiredPosition);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clickables = [];
  const materials = new Set();
  const textures = new Set();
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
  let disposed = false, overview = false, machine = 'dos', animation, lastTime = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mat = (color, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: .77, ...extra }); materials.add(m); return m; };
  const wood = mat('#68452c');
  const edgeWood = mat('#392b1d');
  const beige = mat('#c6bb98');
  const keyMat = mat('#9f9982');
  const black = mat('#242a25');
  const brass = mat('#a38448', { metalness: .65, roughness: .35 });
  const green = mat('#374839');
  const paper = mat('#d4c5a3');
  const mesh = (geo, material, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const box = (w, h, d, x, y, z, material, parent = scene) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);
  const cylinder = (r, h, x, y, z, material, parent = scene, r2 = r) => mesh(new THREE.CylinderGeometry(r, r2, h, 32), material, x, y, z, parent);
  function label(text, w, h, x, y, z, parent = scene, color = '#d4cfb1', bg = '#29352a') {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const ctx = c.getContext('2d'); ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '24px monospace'; ctx.fillText(text, 256, 48, 480);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; textures.add(t);
    const m = new THREE.MeshBasicMaterial({ map: t }); materials.add(m);
    const p = mesh(new THREE.PlaneGeometry(w, h), m, x, y, z, parent); p.castShadow = false; return p;
  }
  function interactive(object, callback) { object.userData.action = callback; clickables.push(object); }
  // Paneled study walls and floorboards form a genuine enclosed room.
  box(9, .12, 7, 0, -.08, .1, edgeWood);
  for (let i = 0; i < 21; i++) box(.31, .035, 5.5, -3.3 + i * .33, 0, .2, mat(i % 3 ? '#5c4430' : '#644b35'));
  box(9, 5.5, .14, 0, 2.5, -1.82, green);
  box(.12, 5.5, 7, -3.55, 2.5, 0, mat('#28382e'));
  box(8, .055, .06, 0, .35, -1.71, brass);
  for (let i = 0; i < 11; i++) box(.035, 2.1, .055, -3.3 + i * .66, 1.42, -1.71, mat('#42513b'));
  box(7.6, .08, .09, 0, 2.48, -1.69, edgeWood);
  // A little framed circuit diagram above the desk, with drawn traces.
  box(.69, .9, .06, 2.42, 2.27, -1.65, brass);
  box(.61, .82, .035, 2.42, 2.27, -1.60, paper);
  for (let i = 0; i < 6; i++) { box(.32, .009, .008, 2.42, 2.04 + i * .08, -1.577, green); box(.008, .11, .008, 2.3 + (i % 3) * .1, 2.07 + i * .08, -1.57, green); }
  // Heavy desk, inset leather blotter, joinery and drawers.
  box(4.95, .14, 2.13, 0, .82, .08, wood);
  box(5, .045, 2.17, 0, .895, .08, mat('#805a36'));
  for (let i = 0; i < 13; i++) box(4.92, .003, .006, 0, .92, -.9 + i * .16, edgeWood);
  for (const x of [-2.15, 2.15]) for (const z of [-.68, .88]) box(.14, .83, .14, x, .39, z, edgeWood);
  box(4.25, .27, .12, 0, .64, -.73, edgeWood);
  for (const x of [-1.5, 1.5]) { box(1.04, .2, .08, x, .65, 1.12, wood); box(.22, .035, .045, x, .65, 1.18, brass); }
  box(2.05, .012, 1.08, .48, .927, .32, mat('#344235'));
  // Every live machine owns an aspect-correct native framebuffer surface.
  const mainComputer = new THREE.Group(); mainComputer.position.set(.62, .94, -.37); scene.add(mainComputer);
  const caseMat = mat('#c6bb98');
  const pcBase = new THREE.Group(); pcBase.name = 'pc-system-unit'; mainComputer.add(pcBase);
  box(1.21, .21, .73, 0, .105, 0, caseMat, pcBase);
  box(.45, .028, .015, .25, .14, .374, black, pcBase);
  box(.42, .025, .015, .25, .075, .374, black, pcBase);
  const crt = new THREE.Group(); crt.name = 'shared-crt'; mainComputer.add(crt);
  cylinder(.16, .09, 0, .25, -.04, black, crt);
  box(1.15, .89, .64, 0, .72, -.07, caseMat, crt);
  box(1.02, .76, .042, 0, .75, .269, mat('#aaa388'), crt);
  box(.91, .63, .037, 0, .78, .296, black, crt);
  for (let i = 0; i < 7; i++) box(.055, .012, .008, -.39 + i * .065, .39, .296, black, crt);
  cylinder(.024, .018, .47, .41, .292, brass, crt).rotation.x = Math.PI / 2;
  const led = mat('#8ea66c', { emissive: '#6c9551', emissiveIntensity: .6 });
  box(.018, .014, .012, .4, .41, .3, led, crt);
  const screenCanvas = document.createElement('canvas'); screenCanvas.width = 640; screenCanvas.height = 400;
  const screenContext = screenCanvas.getContext('2d', { alpha: false });
  const screenTexture = new THREE.CanvasTexture(screenCanvas); screenTexture.colorSpace = THREE.SRGBColorSpace;
  screenTexture.minFilter = THREE.NearestFilter; screenTexture.magFilter = THREE.NearestFilter; textures.add(screenTexture);
  const screenMaterial = new THREE.MeshBasicMaterial({ map: screenTexture }); materials.add(screenMaterial);
  const screen = mesh(new THREE.PlaneGeometry(.85, .85 * 400 / 640), screenMaterial, 0, .78, .319, crt);
  screen.castShadow = false; interactive(screen, onScreen);
  // NES shares the physical CRT, but not DOS's framebuffer or aspect ratio.
  const nesCanvas = document.createElement('canvas'); nesCanvas.width = 256; nesCanvas.height = 240;
  const nesContext = nesCanvas.getContext('2d', { alpha: false });
  const nesTexture = new THREE.CanvasTexture(nesCanvas); nesTexture.colorSpace = THREE.SRGBColorSpace;
  nesTexture.minFilter = THREE.NearestFilter; nesTexture.magFilter = THREE.NearestFilter; textures.add(nesTexture);
  const nesMaterial = new THREE.MeshBasicMaterial({ map: nesTexture }); materials.add(nesMaterial);
  const nesScreen = mesh(new THREE.PlaneGeometry(.62, .62 * 240 / 256), nesMaterial, 0, .78, .32, crt);
  nesScreen.castShadow = false; nesScreen.visible = false; interactive(nesScreen, onScreen);
  // PAL C64 output includes the core's visible border; never crop to 320×200.
  const c64Canvas = document.createElement('canvas'); c64Canvas.width = C64_WIDTH; c64Canvas.height = C64_HEIGHT;
  const c64Context = c64Canvas.getContext('2d', { alpha: false });
  const c64Texture = new THREE.CanvasTexture(c64Canvas); c64Texture.colorSpace = THREE.SRGBColorSpace;
  c64Texture.minFilter = THREE.NearestFilter; c64Texture.magFilter = THREE.NearestFilter; textures.add(c64Texture);
  const c64Material = new THREE.MeshBasicMaterial({ map: c64Texture }); materials.add(c64Material);
  const c64Screen = mesh(new THREE.PlaneGeometry(.85, .85 * C64_HEIGHT / C64_WIDTH), c64Material, 0, .78, .32, crt);
  c64Screen.name = 'c64-native-display'; c64Screen.castShadow = false; c64Screen.visible = false; interactive(c64Screen, onScreen);
  const brand = label('PERSONAL COMPUTER / 01', .56, .044, 0, .32, .369, mainComputer, '#34392e', '#c6bb98');
  function keyboard(parent, x, y, z, scale = 1, style = beige) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(scale); parent.add(g);
    box(1.26, .075, .43, 0, 0, 0, style, g);
    for (let row = 0; row < 4; row++) for (let col = 0; col < 15; col++) { const key=box(.062, .025, .061, -.55 + col * .078, .047, -.15 + row * .079, row === 0 ? black : keyMat, g); if(parent===scene)registerKey(key,physicalRows[row][col]); }
    const space=box(.5, .025, .053, -.05, .047, .171, keyMat, g); if(parent===scene)registerKey(space,'Space');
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
      const key = box(.077, .027, .069, -.58 + col * .087 + (row % 2) * .009, .166, -.095 + row * .079, breadbinKeys, g);
      key.name = 'c64-key'; registerKey(key,physicalRows[row][col]);if(row===3&&col===11){registerKey(key,'ArrowUp');registerKey(key,'ArrowDown');}if(row===3&&col===12)registerKey(key,'ArrowRight');
      // A short light mark reads as a key legend even on the small shelf model.
      box(.021, .001, .006, key.position.x, .180, key.position.z - .012, breadbinLegend, g);
    }
    for (let row = 0; row < 4; row++) {
      const key = box(.09, .028, .069, .615, .166, -.095 + row * .079, keyMat, g); key.name = 'c64-function-key';
    }
    const space = box(.60, .027, .055, -.06, .166, .225, breadbinKeys, g); space.name = 'c64-spacebar'; registerKey(space,'Space');
    for (const x of [-.53, -.40, .40, .52]) box(.09, .027, .055, x, .166, .225, breadbinKeys, g);
    const badge = label('commodore 64', .41, .041, -.38, .161, -.225, g, '#e5dec6', '#544b3c'); badge.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 4; i++) box(.014, .004, .035, -.615 + i * .018, .163, -.224, mat(['#bc3a32','#ca7f36','#d6b652','#839a70'][i]), g);
    for (let i = 0; i < 18; i++) box(.009, .005, .053, -.09 + i * .029, .159, -.224, black, g);
    box(.028, .009, .019, .60, .163, -.22, mat('#af3b2c', {emissive:'#6f1e17', emissiveIntensity:.35}), g);
    return g;
  }
  const deskC64 = breadbin(scene); deskC64.name = 'c64-breadbin'; deskC64.position.set(.59, .945, .60); deskC64.rotation.y = -.035; deskC64.visible = false;
  const handheldCase = mat('#c4c3b7');
  const handheldBezel = mat('#58565e');
  const buttonRed = mat('#822547');
  const lcd = mat('#93a65f');
  // Front-facing portrait shell, inset LCD, cross pad, A/B and Start/Select.
  function handheld(parent, scale = 1, liveMaterial = null) {
    const g = new THREE.Group(); g.scale.setScalar(scale); parent.add(g);
    box(.7, 1.16, .17, 0, .58, 0, handheldCase, g);
    box(.6, .51, .025, 0, .85, .095, handheldBezel, g);
    const display = mesh(new THREE.PlaneGeometry(.43, .43 * 144 / 160), liveMaterial || lcd, .025, .85, .111, g);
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
  const gbMaterial = new THREE.MeshBasicMaterial({ map: gbTexture }); materials.add(gbMaterial);
  const deskHandheld = handheld(scene, 1.15, gbMaterial);
  deskHandheld.group.position.set(.62, .95, .05);
  deskHandheld.group.rotation.x = -.12;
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
    const g = new THREE.Group(); parent.add(g);
    box(.64, .065, .26, 0, .0325, 0, consoleGrey, g);
    box(.59, .012, .215, 0, .07, 0, consoleDark, g);
    const vertical=box(.055,.018,.15,-.19,.085,0,black,g);registerKey(vertical,'ArrowUp');registerKey(vertical,'ArrowDown');
    const horizontal=box(.15,.018,.055,-.19,.086,0,black,g);registerKey(horizontal,'ArrowLeft');registerKey(horizontal,'ArrowRight');
    for(const x of [.14,.25])registerKey(cylinder(.038,.025,x,.088,.035,consoleRed,g),x===.14?'KeyX':'KeyZ');
    for(const x of [-.04,.045])registerKey(box(.055,.015,.025,x,.084,.045,black,g),x<0?'ShiftRight':'Enter');
    return g;
  }
  const deskNes = new THREE.Group(); deskNes.name = 'nes-console-and-controller'; scene.add(deskNes); deskNes.visible = false;
  const consoleBody = nesConsole(deskNes); consoleBody.name = 'nes-console'; consoleBody.position.set(1.66, .94, -.28);
  const controllerBody = nesController(deskNes); controllerBody.name = 'nes-controller'; controllerBody.position.set(.63, .94, .64); controllerBody.rotation.y = -.09;
  // A segmented cable uses ordinary owned/disposable geometry, no external assets.
  const cablePoints = [[.63, .96, .5], [.91, .96, .3], [1.34, .96, .26], [1.53, .97, 0]];
  for (let i = 1; i < cablePoints.length; i++) {
    const from = new THREE.Vector3(...cablePoints[i - 1]), to = new THREE.Vector3(...cablePoints[i]);
    const middle = from.clone().add(to).multiplyScalar(.5), direction = to.clone().sub(from);
    const cable = cylinder(.008, direction.length(), middle.x, middle.y, middle.z, black, deskNes);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  }
  const mainKeyboard = keyboard(scene, .56, .98, .61);
  mainKeyboard.rotation.y = -.045;
  // Modern laptop, slightly angled toward the vintage machine.
  const laptop = new THREE.Group(); laptop.position.set(-1.14, .95, .32); laptop.rotation.y = .06; laptop.scale.setScalar(1.38); scene.add(laptop);
  const metal = mat('#5a6459', { metalness: .65, roughness: .38 });
  box(1.02, .035, .67, 0, 0, 0, metal, laptop);
  box(.28, .003, .17, 0, .02, .19, black, laptop);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 15; c++) {const key=box(.049,.012,.055,-.44+c*.063,.026,-.26+r*.067,black,laptop);registerKey(key,physicalRows[r][c],'laptop');}
  registerKey(box(.35,.012,.045,0,.026,.025,black,laptop),'Space','laptop');
  interactive(laptop,onWorkbench); interactive(mainComputer,onScreen); interactive(mainKeyboard,onScreen); interactive(deskC64,onScreen); interactive(deskHandheld.group,onScreen);
  const lid = new THREE.Group(); lid.position.set(0, .025, -.32); lid.rotation.x = -.14; laptop.add(lid);
  box(1.02, .65, .035, 0, .31, 0, metal, lid);
  box(.94, .56, .006, 0, .32, .022, black, lid);
  const laptopScreen=mesh(new THREE.PlaneGeometry(.94,.56),black,0,.32,.027,lid);
  laptopScreen.name='interactive-laptop-screen';
  // Archive shelf: each device has a distinct silhouette and raycast target.
  box(4.85, .11, .69, -.02, 2.55, -1.33, wood);
  for (const x of [-1.86, 1.65]) { box(.055, .38, .055, x, 2.31, -1.62, brass); box(.055, .055, .48, x, 2.45, -1.4, brass); }
  // Native 160x192 Atari pixels displayed at a 4:3 television aspect ratio.
  const atariCanvas = document.createElement('canvas'); atariCanvas.width = 160; atariCanvas.height = 192;
  const atariContext = atariCanvas.getContext('2d', {alpha:false});
  const atariTexture = new THREE.CanvasTexture(atariCanvas); atariTexture.colorSpace = THREE.SRGBColorSpace;
  atariTexture.minFilter = THREE.NearestFilter; atariTexture.magFilter = THREE.NearestFilter; textures.add(atariTexture);
  const atariMaterial = new THREE.MeshBasicMaterial({map:atariTexture}); materials.add(atariMaterial);
  const atariScreen = mesh(new THREE.PlaneGeometry(.8,.6),atariMaterial,0,.78,.32,crt);
  atariScreen.name = 'atari2600-native-display'; atariScreen.castShadow = false; atariScreen.visible = false; interactive(atariScreen,onScreen);
  function atariConsole(parent, scale=1) {
    const g = new THREE.Group(); parent.add(g); g.scale.setScalar(scale);
    box(.92,.17,.53,0,.1,0,black,g); box(.92,.10,.035,0,.08,.28,wood,g);
    box(.62,.025,.11,0,.202,-.08,black,g);
    for (let i=0;i<15;i++) box(.018,.009,.24,-.39+i*.055,.19,.06,edgeWood,g);
    for(const x of [-.36,-.25,.25,.36]){const toggle=box(.025,.045,.045,x,.21,-.17,brass,g);if(x>.2)registerKey(toggle,x===.36?'Enter':'ShiftRight');}
    box(.21,.15,.055,0,.26,-.09,black,g);
    label('ATARI 2600',.38,.045,0,.08,.300,g,'#d7c29c','#49331e');
    return g;
  }
  function atariJoystick(parent) {
    const g = new THREE.Group(); parent.add(g);
    box(.30,.075,.30,0,.04,0,black,g); const pivot=new THREE.Group();pivot.position.y=.08;g.add(pivot);joystickPivots.push(pivot);cylinder(.035,.20,0,.09,0,black,pivot);cylinder(.07,.055,0,.21,0,black,pivot);
    registerKey(cylinder(.035,.018,-.09,.09,-.09,mat('#ad3527'),g),'Space'); return g;
  }
  const deskAtari = new THREE.Group(); deskAtari.name='atari2600-console-and-joystick'; scene.add(deskAtari); deskAtari.visible=false;
  const atariBody=atariConsole(deskAtari); atariBody.position.set(1.55,.94,-.14);
  const atariStick=atariJoystick(deskAtari); atariStick.position.set(.60,.94,.66);

  const shelfMachines = {};
  const specs = [{id:'dos',x:-2.08,text:'01 IBM PC'},{id:'c64',x:-1.25,text:'02 COMMODORE 64'},{id:'atari',x:-.42,text:'03 ATARI 800'},{id:'gameboy',x:.42,text:'04 GAME BOY'},{id:'nes',x:1.25,text:'05 NINTENDO NES'},{id:'atari2600',x:2.08,text:'06 ATARI 2600'}];
  for (const spec of specs) {
    const g = new THREE.Group(); g.position.set(spec.x, 2.62, -1.21); scene.add(g); shelfMachines[spec.id] = g; g.userData.machineId = spec.id;
    const miniMat = mat(spec.id === 'atari' ? '#bbaa88' : spec.id === 'c64' ? '#a69675' : '#cac2a7');
    if (spec.id === 'dos') {
      box(.7, .12, .39, 0, .06, 0, miniMat, g); box(.5, .4, .32, 0, .31, -.06, miniMat, g);
      box(.39, .28, .01, 0, .33, .107, black, g); label('PC', .27, .075, 0, .33, .116, g, '#a2b68a');
      keyboard(g, 0, .03, .29, .48, miniMat);
    } else if (spec.id === 'atari2600') {
      atariConsole(g,.72);
      const stick=atariJoystick(g); stick.scale.setScalar(.55); stick.position.set(0,.02,.36);
    } else if (spec.id === 'nes') {
      nesConsole(g, .9);
      const pad = nesController(g); pad.scale.setScalar(.65); pad.position.set(0, .015, .37);
    } else if (spec.id === 'gameboy') {
      handheld(g, .5);
    } else if (spec.id === 'c64') {
      const computer = breadbin(g, .58); computer.name = 'c64-shelf-breadbin';
    } else {
      const body = box(.85, .14, .42, 0, .08, .05, miniMat, g);
      keyboard(g, 0, .14, .13, .6, miniMat);
      if (spec.id === 'atari') { box(.85, .14, .2, 0, .19, -.13, miniMat, g); for (let i = 0; i < 9; i++) box(.012, .006, .15, -.32 + i * .08, .264, -.13, black, g); }
      else box(.61, .018, .035, 0, .16, -.09, black, g);
      body.userData.machine = spec.id;
    }
    const tag = label(spec.text, .90, .1, 0, -.07, .285, g); interactive(g, () => onMachine(spec.id));
    g.userData.tag = tag;
  }
  // Project disks, a small indexed box. Every part clicks through to projects.
  const disks = new THREE.Group(); disks.name='project-disks'; disks.position.set(1.83, .94, .47); disks.rotation.y = -.17; scene.add(disks);
  box(.49, .21, .48, 0, .105, 0, wood, disks);
  box(.43, .08, .42, 0, .21, 0, black, disks);
  for (let i = 0; i < 4; i++) {
    const disk = box(.36, .35, .025, 0, .27 + i * .018, -.13 + i * .085, mat(['#414f4b', '#73513a', '#8b815a', '#35443c'][i]), disks);
    disk.rotation.x = -.12;
    box(.25, .12, .008, 0, .34 + i * .018, -.111 + i * .085, paper, disks);
    box(.14, .055, .009, 0, .16 + i * .018, -.11 + i * .085, brass, disks);
  }
  label('PROJECTS', .37, .065, 0, .11, .247, disks); interactive(disks, onDisks);
  // Brass reading lamp with warm inner shade and desk pool.
  cylinder(.2, .045, -1.95, .96, -.55, brass);
  cylinder(.026, .83, -1.95, 1.39, -.55, brass);
  const arm = cylinder(.025, .51, -1.76, 1.8, -.55, brass); arm.rotation.z = -1.05;
  cylinder(.24, .22, -1.54, 1.78, -.55, mat('#b4793b', { metalness: .35 }), scene, .34);
  cylinder(.3, .012, -1.54, 1.666, -.55, mat('#ffdda2', { emissive: '#ffc984', emissiveIntensity: .9 }));
  const lamp = new THREE.PointLight('#ffcb83', 7, 4, 2); lamp.position.set(-1.54, 1.61, -.51); scene.add(lamp);
  // Books, pencil jar and a ceramic cup add lived-in scale without external assets.
  for (let i = 0; i < 4; i++) { box(.57 + (i % 2) * .08, .075, .43, -2.02, .965 + i * .08, .43, mat(['#745039', '#53604a', '#ad9368', '#404c42'][i])); box(.51, .047, .435, -2.02, .965 + i * .08, .43, paper); }
  const mug = cylinder(.105, .19, 1.72, 1.02, -.64, mat('#797f56'));
  cylinder(.087, .005, 1.72, 1.118, -.64, mat('#302b1d'));
  const handle = mesh(new THREE.TorusGeometry(.075, .018, 8, 16), mat('#797f56'), 1.83, 1.03, -.64); handle.rotation.y = .3;
  cylinder(.072, .19, -2.02, 1.03, -.05, brass);
  for (let i = 0; i < 5; i++) { const pencil = cylinder(.009, .35, -2.06 + i * .019, 1.18, -.05 + (i % 2) * .03, mat('#ba9152')); pencil.rotation.z = (i - 2) * .12; }
  scene.add(new THREE.HemisphereLight('#d5dec1', '#473324', 2.4));
  const sunlight = new THREE.DirectionalLight('#ffe2b1', 3.1); sunlight.position.set(-3, 6, 4); sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048); sunlight.shadow.camera.left = -4; sunlight.shadow.camera.right = 4; sunlight.shadow.camera.top = 4; sunlight.shadow.camera.bottom = -4; sunlight.shadow.normalBias = .025; scene.add(sunlight);
  const fill = new THREE.DirectionalLight('#a9bd9c', .7); fill.position.set(3, 3, -1); scene.add(fill);
  function setScreenMessage(title = 'SCREEN OFF', subtitle = 'Start a live DOS session') {
    if (disposed) return;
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
    if (disposed || !['dos', 'gameboy', 'nes', 'c64', 'atari2600'].includes(machine) || !frame) return;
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
    screenContext.fillStyle = '#000'; screenContext.fillRect(0, 0, 640, 400);
    screenContext.imageSmoothingEnabled = false; screenContext.drawImage(frame, 0, 0, 640, 400); screenTexture.needsUpdate = true;
  }
  function setMachine(id) {
    if (disposed || !shelfMachines[id]) return;
    mainComputer.visible = id !== 'gameboy';
    mainKeyboard.visible = !['gameboy', 'nes', 'c64', 'atari2600'].includes(id);
    deskC64.visible = c64Screen.visible = id === 'c64';
    pcBase.visible = id !== 'c64'; crt.position.y = id === 'c64' ? -.21 : 0; brand.visible = id !== 'c64';
    deskAtari.visible = atariScreen.visible = id === 'atari2600';
    deskNes.visible = nesScreen.visible = id === 'nes';
    screen.visible = !['nes','c64','atari2600'].includes(id);
    deskHandheld.group.visible = id === 'gameboy';
    releaseKeys(); machine = id; updateCamera(); caseMat.color.set(id === 'atari' ? '#bbaa88' : '#c6bb98');
    mainKeyboard.scale.setScalar(id === 'dos' ? 1 : .9);
    setScreenMessage(id === 'atari2600' ? 'ATARI 2600' : id === 'nes' ? 'NINTENDO NES' : id === 'gameboy' ? 'GAME BOY' : id === 'dos' ? 'SCREEN OFF' : id === 'c64' ? 'COMMODORE 64' : 'ATARI 800', id === 'atari2600' ? 'NTSC 4 KiB .A26 / ca65 source' : id === 'nes' ? 'Build or import a native .NES cartridge' : id === 'gameboy' ? 'Start a live Game Boy session' : id === 'dos' ? 'Start a live DOS session' : id === 'c64' ? 'Native .PRG / follow workbench availability' : 'Archive preview / runtime unavailable');
    for (const [key, group] of Object.entries(shelfMachines)) group.userData.tag.material.color.set(key === id ? '#ffe3a6' : '#ffffff');
  }
  function activeScreen() { return machine==='gameboy'?deskHandheld.display:machine==='c64'?c64Screen:machine==='nes'?nesScreen:machine==='atari2600'?atariScreen:screen; }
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
      const distance=Math.max(h*scale.y,w*scale.x/aspect)/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))*1.45;
      desiredTarget.copy(center); desiredPosition.copy(center).addScaledVector(normal,distance); return;
    }
    desiredPosition.set(overview?4.7:.4,overview?3.8:2.4,overview?7.1:5.5);
    if(aspect<1)desiredPosition.multiplyScalar(Math.min(2.4,1.16/aspect));
    desiredTarget.set(0,overview?1.75:1.7,overview?-.35:-.3);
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
  const observer = new ResizeObserver(resize); observer.observe(container); resize();
  function hit(event) {
    const rect = canvas.getBoundingClientRect(); pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    // Three raycasts include invisible meshes; reject hidden devices explicitly.
    const intersections = raycaster.intersectObjects(clickables, true).filter(({ object }) => {
      for (let node = object; node; node = node.parent) if (!node.visible) return false;
      return true;
    });
    if (!intersections.length) return null;
    let object = intersections[0].object;
    while (object && !object.userData.action) object = object.parent;
    return object?.userData.action || null;
  }
  const click = event => { if (event.button === 0) hit(event)?.(); };
  const move = event => { canvas.style.cursor = hit(event) ? 'pointer' : 'default'; };
  canvas.addEventListener('click', click); canvas.addEventListener('pointermove', move);
  function animate(time) {
    if (disposed) return;
    const delta = lastTime ? Math.min((time - lastTime) / 1000, .1) : .016; lastTime = time;
    const alpha = reducedMotion.matches ? 1 : 1 - Math.exp(-5 * delta);
    camera.position.lerp(desiredPosition, alpha); target.lerp(desiredTarget, alpha); camera.lookAt(target);
    renderer.render(scene, camera);
    onLayout({laptop:screenCorners(laptopScreen),machine:screenCorners(activeScreen())});
    animation = requestAnimationFrame(animate);
  }
  setMachine('dos'); animation = requestAnimationFrame(animate);
  return {
    setMachine, setOverview, setFrame, setScreenMessage, focusScreen, setKey, releaseKeys,
    get stats() { return { machine, overview, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, drawCalls: renderer.info.render.calls }; },
    dispose() {
      if (disposed) return; disposed = true; cancelAnimationFrame(animation); observer.disconnect();
      canvas.removeEventListener('click', click); canvas.removeEventListener('pointermove', move);
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      for (const material of materials) material.dispose(); for (const texture of textures) texture.dispose();
      renderer.dispose(); canvas.remove();
    }
  };
}
