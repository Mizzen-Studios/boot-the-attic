'use strict';
// Real Three scene math with renderer and browser primitives replaced, not browser QA.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
module.exports=async function loadSceneHarness(check=assert.ok){
  const THREE = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(root, 'src/vendor/three.module.js')).toString('base64'));
  const assetSource=fs.readFileSync(path.join(root,'src/loft-assets.js'),'utf8').replace(/^import .*;\n/gm,'').replace(/export function /g,'function ');
  const pointerSource=fs.readFileSync(path.join(root,'src/room-pointer-controls.js'),'utf8').replace(/export function /g,'function ');
  const photoSource=fs.readFileSync(path.join(root,'src/room-board-photos.mjs'),'utf8').replace(/^import\s+(?!\()[\s\S]*?;\n/gm,'').replace(/^export /gm,'');
  const boardSurface=fs.readFileSync(path.join(root,'src/room-board-surface.mjs'),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
  const loadModule=rel=>import(require('node:url').pathToFileURL(path.join(root,rel)).href);
  // The composite script strips imports, so names the core takes from the
  // metadata module must be supplied as globals. Use the real module instance
  // (the same one room-board-photos.mjs and the exhibit builders import).
  const boardMetadata=await loadModule('src/room-board-metadata.mjs');
  const boardMetadataNames=['BOARD_DISCRETE_PARTS','BOARD_DISCRETE_UNRENDERED_KEYS','describeDiscretePart','findDiscretePart','auditDiscretePartMetadata'];
  for(const name of boardMetadataNames)assert.ok(Object.hasOwn(boardMetadata,name),'room-board-metadata.mjs exports '+name);
  const {addSpectrumMajorIc,spectrumMajorIcs}=await loadModule('src/room-spectrum-major-ics.mjs');
  const {buildNes004,NES_004_CHIPS,NES_004_ASPECT}=await loadModule('src/room-nes-004.mjs');
  const {buildC64RfStudy,C64_RF_ASPECT}=await loadModule('src/room-c64-rf-study.mjs');
  const {mountC64Keyboard,C64_KEYBOARD_CHIPS,C64_KEYBOARD_ASPECT}=await loadModule('src/room-c64-keyboard-board.mjs');
  const {addC64ObservedTopContacts}=await loadModule('src/room-c64-edge-contacts.mjs');
  const {addC64ObservedCassetteTails}=await loadModule('src/room-c64-cassette-tails.mjs');
  const {addSpectrumOpticalFront}=await loadModule('src/room-spectrum-optical-front.mjs');
  const {addSpectrumObservedSupport}=await loadModule('src/room-spectrum-observed-support.mjs');
  const {buildSpectrumKeyboardMembrane}=await loadModule('src/room-spectrum-keyboard-membrane.mjs');
  const {addSpectrumFittedHardware}=await loadModule('src/room-spectrum-fitted-hardware.mjs');
  const {addDmgCpu04Population}=await loadModule('src/room-dmg-cpu04-population.mjs');
  const {addSpectrumObservedFrontCopper}=await loadModule('src/room-spectrum-front-copper.mjs');
  const {buildAtariMemoryGuide}=await loadModule('src/room-atari-memory-guide.mjs');
  const {addAtari2600ObservedRearTracks}=await loadModule('src/room-atari2600-rear-tracks.mjs');
  const {buildNesCpu07RearView}=await loadModule('src/room-nes-cpu07-rear.mjs');
  const {buildNesInstalled}=await loadModule('src/room-nes-installed.mjs');
  const {addC64PackageSockets,buildC64HardwareShell,addC64ObservedCaseMounts,c64ObservedCaseMounts}=await loadModule('src/room-c64-fitted-hardware.mjs');
  const {mountIbm5150Adapter,mountIbm5150Planar}=await loadModule('src/room-ibm5150-installed.mjs');
  const ibmPsu=await loadModule('src/room-ibm5150-psu.mjs');
  const {IBM_MODEL_F_CHIPS,IBM_MODEL_F_KEY,IBM_MODEL_F_PHOTO,mountIbmModelF}=await loadModule('src/room-ibm-model-f.mjs');
  const {IBM_TANDON_CHIPS,IBM_TANDON_PHOTOS,mountIbmTandonDrives}=await loadModule('src/room-ibm-tandon-drive.mjs');
  const {IBM_FDC_CHIPS,buildIbmFdc}=await loadModule('src/room-ibm-fdc.mjs');
  const {IBM_MDA_CHIPS,buildIbmMda}=await loadModule('src/room-ibm-mda.mjs');
  const {SPECTRUM_RF_CHIPS,buildSpectrumRf,SpectrumRfInstalledAspect,SpectrumRfStudyAspect}=await loadModule('src/room-spectrum-rf.mjs');
  const {ATARI_POWER_CHIPS,buildAtariPowerBoard}=await loadModule('src/room-atari-power-board.mjs');
  const {mountAtariInstalledBoards,atariDuplicateMemoryPhotos}=await loadModule('src/room-atari-installed.mjs');
  const {ATARI_CX40_CHIPS,buildAtariCx40Board}=await loadModule('src/room-atari-cx40-board.mjs');
  const {buildAtariRfBView}=await loadModule('src/room-atari-rf-b.mjs');
  const {addAtari2600OpticalSurface,buildAtari2600RearView}=await loadModule('src/room-atari2600-optical.mjs');
  const {addIbm5150Fittings,ibmIsaSlots,ibmIsaWidthPx,ibmIsaFingersPerSide,ibmIsaHeight}=await loadModule('src/room-ibm5150-fittings.mjs');
  const {addIbm5150Optical}=await loadModule('src/room-ibm5150-optical.mjs');
  const {attachAtariKeyboardToLid,ATARI_KEYBOARD_CHIPS}=await loadModule('src/room-atari-keyboard.mjs');
  const {addAtariMainboardOptical}=await loadModule('src/room-atari-mainboard-optical.mjs');
  const {addAtariCpuOptical,addAtariCardOptical,addAtariRamOpticalCopper}=await loadModule('src/room-atari-cpu-optical.mjs');
  const {atariOsOutline,atariOsHoles,atariOsSize,atariOsCopperBits,atariOsParts,atariOsFingers}=await loadModule('src/atari800-os-optical-data.mjs');
  const {atariCpuOutline}=await loadModule('src/atari800-cpu-optical-data.mjs');
  const {ibmSupportPackages,ibmObservedPassives,ibmIsaCopper}=await loadModule('src/room-ibm5150-population.mjs');
  const {buildAtariRamOptical}=await loadModule('src/room-atari-ram-optical.mjs');
  const {buildDmgLcd06Exhibit,attachDmgLcd06ToLid,DMG_LCD06_CHIPS,DMG_LCD06_INSTALLED_CHIPS}=await loadModule('src/room-dmg-lcd06.mjs');
  const {DMG_A2_CHIPS,buildDmgA2Power}=await loadModule('src/room-dmg-a2-power.mjs');
  const {buildDmgCpu04Rear}=await loadModule('src/room-dmg-cpu04-rear.mjs');
  const {buildDmgCpu06Exhibit,DMG_CPU06_CHIPS}=await loadModule('src/room-dmg-cpu06.mjs');
  const {buildDmgJack03Exhibit,buildDmgJack03Installed,JACK03_CHIPS,JACK03_INSTALLED_CHIP}=await loadModule('src/room-dmg-jack03.mjs');
  const {addC64ConnectorPanel}=await loadModule('src/room-c64-connector-panel.mjs');
  const {addAtari2600Population,addAtari2600BroadCopper}=await loadModule('src/room-atari2600-population.mjs');
  const {addSpectrumObservedPassives}=await loadModule('src/room-spectrum-observed-passives.mjs');
  const {buildNesCpu07Components}=await loadModule('src/room-nes-cpu07-components.mjs');
  const {addC64ReplicaScene,buildC64ReplicaRearView}=await loadModule('src/room-c64-replica.mjs');
  const {addNesCpu07OpticalSurface}=await loadModule('src/room-nes-cpu07-optical-surface.mjs');
  const {spectrumObservedPassives}=await loadModule('src/room-spectrum-observed-passives-data.mjs');
  const {spectrumPhotoTrunk}=await loadModule('src/room-spectrum-photo-trunk-data.mjs');
  const {addNesSwitchPopulation,NES_SWITCH_CHIPS}=await loadModule('src/room-nes-switch-fitted.mjs');
  const {buildNesAlpsRF,NES_RF_CHIPS}=await loadModule('src/room-nes-rf-optical.mjs');
  const core=fs.readFileSync(path.join(root,'src/room-board-mesh-core.mjs'),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
  const coreNames=core.match(/const \{(addC64ConnectorPanel[\s\S]*?)\}=deps;/)[1];
  const boardMesh=core+'\nObject.assign(deps,{'+coreNames+',addAtari2600BroadCopper,addIbm5150Optical,ibmObservedPassives,ibmIsaCopper,addC64ObservedCassetteTails,c64ObservedCaseMounts,atariCpuOutline,atariOsOutline,atariOsHoles,atariOsSize,atariOsCopperBits,atariOsParts,atariOsFingers,ibmSupportPackages,ibmIsaSlots});\nfor(const key of Object.keys(boardGroups)){boardTables[key]?.();boardReady.set(key,true);}';

  const switchShape=fs.readFileSync(path.join(root,'src/nes-switch-shape.mjs'),'utf8').replace(/^export /gm,'');
  const switchBoard=fs.readFileSync(path.join(root,'src/room-nes-switch.mjs'),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
  const caseSource=fs.readFileSync(path.join(root,'src/room-teardown-case.mjs'),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
  const teardownToolSource=fs.readFileSync(path.join(root,'src/room-teardown-tools.mjs'),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
  const entry=fs.readFileSync(path.join(root,'src/room-teardown-entry.mjs'),'utf8').split('/** Static dependencies')[0].replace(/^export /gm,'');
  const loader=fs.readFileSync(path.join(root,'src/room-teardown-load.mjs'),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
  const builders=loader.match(/const \{(buildAtariCx40Board[\s\S]*?)\}=m;/)[1];
  const specNames=[...new Set([...loader.matchAll(/\bm\.([A-Z][A-Z_0-9]+)/g)].map(m=>m[1]))];
  const teardownSource=entry+'\n'+loader.replace(/^export \{ MACHINE_MODULES \};\n/gm,'').replace(/^\{ MACHINE_MODULES \};\n/gm,'')+'\nconst fullFixtureExports={'+builders+','+specNames.join(',')+'};\n'+
    'const TEARDOWNS=Object.fromEntries(Object.entries(TEARDOWN_SPECS).map(([id,factory])=>[id,factory(fullFixtureExports)]));\n'+
    'const fullFixtureBuilder=createTeardownBuilder(TEARDOWNS,fullFixtureExports);\nfunction buildTeardownBoard(args){return fullFixtureBuilder(args);}';

  const source = fs.readFileSync(path.join(root, 'src/room-scene.js'), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace('export function createRoomScene', 'function createRoomScene');
  // A top-level declaration in any composed script would shadow the injected metadata global.
  for(const [label,text] of Object.entries({assetSource,pointerSource,photoSource,boardSurface,boardMesh,caseSource,switchShape,switchBoard,teardownToolSource,teardownSource,source})){
    for(const name of boardMetadataNames){
      assert.ok(!new RegExp('^\\s*(?:async\\s+)?(?:const|let|var|function\\*?|class)\\s+'+name+'\\b','m').test(text),
        label+' redeclares '+name+', which the fixture takes from room-board-metadata.mjs');
    }
  }
  const surfaceModule = await import(require('node:url').pathToFileURL(path.join(root, 'src/room-surfaces.js')).href);
  const c64Format = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(root, 'src/emulators/c64-format.mjs')).toString('base64'));
  const spectrumFormat = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(root, 'src/emulators/spectrum-format.mjs')).toString('base64'));
  const atariMedia = await import('data:text/javascript;base64,' + fs.readFileSync(path.join(root, 'src/emulators/atari800-media.mjs')).toString('base64'));
  function environment(width = 900, height = 675, options = {}) {
    const contexts = [], created = [], callbacks = new Map(), windowListeners = new Map();
    const mediaListeners=new Set();
    const media = { matches: options.reducedMotion !== false, addEventListener:(type,fn)=>mediaListeners.add(fn), removeEventListener:(type,fn)=>mediaListeners.delete(fn) };
    if(options.legacyMedia){
      delete media.addEventListener;delete media.removeEventListener;
      media.addListener=fn=>mediaListeners.add(fn);media.removeListener=fn=>mediaListeners.delete(fn);
    }
    let rafId = 0, renderer, observer;
    function canvas() {
      const context = { calls: [], createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4),width:w,height:h}; }, putImageData(){}, fillRect(...a) { this.calls.push(['fillRect', ...a]); }, strokeRect(...a) { this.calls.push(['strokeRect', ...a]); }, fillText(...a) { this.calls.push(['fillText', ...a]); }, drawImage(...a) { this.calls.push(['drawImage', ...a]); } };
      contexts.push(context);
      const c = { width: 300, height: 150, style: {}, attributes: {}, listeners: {}, removed: false, captured: new Set(),
        setPointerCapture(id){this.captured.add(id);},hasPointerCapture(id){return this.captured.has(id);},releasePointerCapture(id){this.captured.delete(id);},
        getContext: () => {if(options.canvasFailure)throw new Error('Canvas initialization failed');return context;}, setAttribute(k, v) { this.attributes[k] = v; },
        addEventListener(k, v) { this.listeners[k] = v; }, removeEventListener(k, v) { if (this.listeners[k] === v) delete this.listeners[k]; },
        getBoundingClientRect() { return { left: 0, top: 0, width: container.clientWidth, height: container.clientHeight }; },
        remove() { this.removed = true; container.children = container.children.filter(n => n !== this); }
      }; created.push(c); return c;
    }
    class Renderer {
      constructor(options) { this.options = options; this.domElement = options.canvas; this.shadowMap = {}; this.info = { memory: { geometries: 1, textures: 1 }, render: { calls: 1 } }; renderer = this; }
      setPixelRatio(ratio) { this.ratio = ratio; }
      setSize(w, h) { if(options.resizeFailure)throw new Error('Renderer sizing failed');this.size = [w, h]; }
      render(scene, camera) { if(options.renderFailure)throw new Error('GPU render failed'); this.scene = scene; this.camera = camera; scene.updateMatrixWorld(true); camera.updateMatrixWorld(true); }
      dispose() { this.disposed = true; if(options.disposeFailure)throw new Error("Renderer cleanup failed"); }
    }
    const container = { clientWidth: width, clientHeight: height, children: [], appendChild(c) { this.children.push(c); } };
    const queuedPhotos=[];
    const document = { getElementById:id=>id==='teardownSides'?options.sideControls:null, createElement(tag) { if(tag==='img')return {set src(value){this.loaded=value;if(options.delayPhotos)queuedPhotos.push(this);else this.onload?.();}}; assert.equal(tag, 'canvas'); return canvas(); } };
    const context = vm.createContext({ addSpectrumMajorIc,spectrumMajorIcs, IBM_MODEL_F_CHIPS,IBM_MODEL_F_KEY,IBM_MODEL_F_PHOTO,mountIbmModelF, IBM_TANDON_CHIPS,IBM_TANDON_PHOTOS,mountIbmTandonDrives, addAtariRamOpticalCopper, mountC64Keyboard,C64_KEYBOARD_CHIPS,C64_KEYBOARD_ASPECT, addC64ObservedCaseMounts,c64ObservedCaseMounts, attachAtariKeyboardToLid,ATARI_KEYBOARD_CHIPS, addC64ConnectorPanel, atob,buildSpectrumKeyboardMembrane,IBM_FDC_CHIPS,buildIbmFdc,SPECTRUM_RF_CHIPS,buildSpectrumRf,SpectrumRfInstalledAspect,SpectrumRfStudyAspect,DMG_A2_CHIPS,buildDmgA2Power,buildNesInstalled,addC64PackageSockets,buildC64HardwareShell,IBM_MDA_CHIPS,buildIbmMda,ATARI_POWER_CHIPS,buildAtariPowerBoard,mountAtariInstalledBoards,atariDuplicateMemoryPhotos,buildAtariRfBView,ATARI_CX40_CHIPS,buildAtariCx40Board,buildC64RfStudy,C64_RF_ASPECT,buildNes004,NES_004_CHIPS,NES_004_ASPECT,addAtariCardOptical,atariOsOutline,atariOsHoles,atariOsSize,atariOsCopperBits,atariOsParts,atariOsFingers,mountIbm5150Adapter,mountIbm5150Planar,ibmIsaSlots,ibmIsaWidthPx,ibmIsaFingersPerSide,ibmIsaHeight,addIbm5150Fittings, buildNesAlpsRF, NES_RF_CHIPS,addAtariMainboardOptical,buildDmgCpu04Rear,buildDmgCpu06Exhibit,DMG_CPU06_CHIPS,buildDmgLcd06Exhibit,attachDmgLcd06ToLid,DMG_LCD06_CHIPS,DMG_LCD06_INSTALLED_CHIPS,addNesSwitchPopulation,NES_SWITCH_CHIPS,addAtari2600OpticalSurface,buildAtari2600RearView,addAtariCpuOptical,atariCpuOutline, addSpectrumOpticalFront, addSpectrumObservedSupport, addSpectrumFittedHardware, spectrumPhotoTrunk, spectrumObservedPassives, addNesCpu07OpticalSurface, addC64ReplicaScene, buildC64ReplicaRearView, buildNesCpu07Components, addSpectrumObservedPassives, addAtari2600Population, addAtari2600BroadCopper, buildAtariRamOptical, buildDmgJack03Exhibit, buildDmgJack03Installed, JACK03_CHIPS, JACK03_INSTALLED_CHIP, addIbm5150Optical, ibmSupportPackages, ibmObservedPassives, ibmIsaCopper, buildNesCpu07RearView, buildAtariMemoryGuide, addAtari2600ObservedRearTracks, addC64ObservedTopContacts, addC64ObservedCassetteTails, addSpectrumObservedFrontCopper, addDmgCpu04Population, ATARI800_MACHINE_KEYS:atariMedia.ATARI800_MACHINE_KEYS,C64_KEYS:c64Format.C64_KEYS,SPECTRUM_KEYS:spectrumFormat.SPECTRUM_KEYS,C64_WIDTH:c64Format.C64_WIDTH, C64_HEIGHT:c64Format.C64_HEIGHT, THREE: { ...THREE, WebGLRenderer: Renderer }, document,
      window: { devicePixelRatio: 3, matchMedia: query => query.includes('prefers-reduced-motion') ? media : {matches:!!options.compact}, addEventListener:(type,fn)=>windowListeners.set(type,fn), removeEventListener:(type,fn)=>{if(windowListeners.get(type)===fn)windowListeners.delete(type);} },
      ResizeObserver: options.noResizeObserver ? undefined : class { constructor(fn) { this.callback = fn; observer = this; } observe(c) { this.target = c; } disconnect() { this.disconnected = true; } },
      requestAnimationFrame(fn) { const id = ++rafId; callbacks.set(id, fn); return id; },
      cancelAnimationFrame(id) { callbacks.delete(id); }, console });
    for(const name of boardMetadataNames){
      assert.ok(!(name in context)||context[name]===boardMetadata[name],'context already defines a different '+name);
      context[name]=boardMetadata[name];
    }
    context.IBM_PSU_PHOTOS=ibmPsu.IBM_PSU_PHOTOS;
    context.buildIbmPsuStudy=ibmPsu.buildIbmPsuStudy;
    vm.runInContext(assetSource+'\n'+pointerSource+'\n'+photoSource+'\n'+boardSurface+'\n'+boardMesh+'\n'+caseSource+'\n'+switchShape+'\n'+switchBoard+'\n'+teardownToolSource+'\n'+teardownSource+'\n'+source, context, { filename: 'src/room-scene.js' });
    const selected = [], disks = [], screens = [], layouts=[], workbenches=[], errors=[], physicalKeys=[], physicalActions=[], backgrounds=[], decorations=[], controls=[];
    // The application consumes a projection for the current frame, not a replay.
    // Keeping every native-control array across spring-settle frames makes this
    // test double an unbounded owner of otherwise short-lived frame data.
    let layoutCount = 0;
    function recordLayout(layout) { options.onLayout?.(layout); layoutCount++; layouts[0] = layout; }
    let api;
    try { api = context.createRoomScene(container, { initialTeardownBuilder:context.buildTeardownBoard, initialMachine:options.initialMachine, onControls:()=>controls.push(true), onPhysicalKey:(code,down)=>{physicalKeys.push([code,down]);return options.onPhysicalKey?.(code,down);},onPhysicalAction:code=>physicalActions.push(code),onBackgroundTap:()=>backgrounds.push(true), onMachine: id => selected.push(id), onDisks: () => disks.push(true), onScreen: () => screens.push(true),onWorkbench:()=>workbenches.push(true),onLayout:recordLayout,onError:error=>errors.push(error),onDecoration:event=>decorations.push(event),onTeardown:options.onTeardown }); } catch(error) {
      if (!options.canvasFailure && !options.resizeFailure) throw error;
      const expected = options.canvasFailure ? 'Canvas initialization failed' : 'Renderer sizing failed';
      check(error.message === expected && renderer.disposed && container.children.length === 0, 'Synchronous initialization failure releases renderer and partial canvas');
      if(options.resizeFailure)check(observer.disconnected, 'Resize initialization failure disconnects already observed container');
      return {};
    }
    function step(time = 16) { const pending = [...callbacks.values()]; callbacks.clear(); pending.forEach(fn => fn(time)); }
    step();
    return { api, renderer, container, contexts, created, queuedPhotos, callbacks, media, observer, step, selected, disks, screens, layouts, get layoutCount() { return layoutCount; }, workbenches, errors, windowListeners, mediaListeners, physicalKeys, physicalActions, backgrounds, decorations, controls };
  }
  return {THREE,surfaceModule,environment};
};
