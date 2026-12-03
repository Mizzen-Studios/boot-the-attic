'use strict';
// Executes actual room/controller/project sources with a deterministic DOM and scene double.
// These are integration/state tests, NOT a browser, WebGL, or emulator rendering test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const {ProtocolIDB}=require('./fixtures/document-idb.cjs');
const {BOARD_PHOTOS,BOARD_REFERENCES}=require('../src/room-board-photos.mjs');
let TEARDOWNS;
const {hasTeardown}=require('../src/room-teardown-catalog.mjs');
const read = name => fs.readFileSync(path.join(root, 'src', name), 'utf8');
const strip = text => text.replace(/^import .*;\n/gm, '').replace(/^export default .*;\n/gm, '').replace(/^export /gm, '');
// Faithful element/event primitives needed by the embedded Library as well as
// the existing room integration tests. This is not a rendered browser fixture.
function inlineStyle() {
  return {
    setProperty(name,value){this[name]=String(value);},
    removeProperty(name){const old=this[name]??'';delete this[name];return old;},
  };
}
class Element {
  constructor(id='', attrs='', tag='div') {
    this.id=id;this.tagName=tag.toUpperCase();this.checked=false;this.listeners={};this.children=[];this.dataset={};this.attrs={};this.value='';this.textContent='';this.hidden=/\bhidden\b/.test(attrs);this.disabled=/\bdisabled\b/.test(attrs);this.open=false;this.style=inlineStyle();this.parentNode=null;this.scrollTop=0;this.scrollLeft=0;
    for(const m of attrs.matchAll(/([\w-]+)="([^"]*)"/g))this.attrs[m[1]]=m[2];
    for(const m of attrs.matchAll(/data-([a-z-]+)="([^"]*)"/g))this.dataset[m[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=m[2];
    this.className=this.attrs.class||'';this.nextElementSibling={textContent:''};
    this.classList={add:(...names)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...names])].join(' ');},remove:(...names)=>{this.className=this.className.split(/\s+/).filter(x=>!names.includes(x)).join(' ');},contains:name=>this.className.split(/\s+/).includes(name),toggle:(name,force)=>{const add=force??!this.classList.contains(name);this.classList[add?'add':'remove'](name);return add;}};
  }
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  removeEventListener(type,fn){this.listeners[type]=(this.listeners[type]||[]).filter(x=>x!==fn);}
  dispatchEvent(event){for(const fn of this.listeners[event.type]||[])fn(event);return !event.defaultPrevented;}
  fire(type,extra={}){const e={type,target:this,key:'',prevented:false,preventDefault(){this.prevented=true;this.defaultPrevented=true;},stopPropagation(){},...extra};this.dispatchEvent(e);return e;}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='hidden')this.hidden=true;if(k==='class')this.className=String(v);}
  getAttribute(k){return k==='class'?this.className:(this.attrs[k]??null);}
  removeAttribute(k){delete this.attrs[k];if(k==='href')delete this.href;if(k==='hidden')this.hidden=false;}
  setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}
  append(...nodes){for(const node of nodes){node.remove?.();node.parentNode=this;this.children.push(node);}}
  appendChild(node){this.append(node);return node;}
  insertBefore(node,before){node.remove?.();const i=this.children.indexOf(before);node.parentNode=this;if(i<0)this.children.push(node);else this.children.splice(i,0,node);return node;}
  replaceChildren(...nodes){for(const old of this.children)old.parentNode=null;this.children=[];this.append(...nodes);}
  remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null;}}
  get parentElement(){return this.parentNode;}
  get firstChild(){return this.children[0]||null;}
  get nextSibling(){const a=this.parentNode?.children||[];return a[a.indexOf(this)+1]||null;}
  contains(node){return this===node||this.children.some(n=>n.contains?.(node));}
  matches(selector){
    return selector.split(',').some(part=>{part=part.trim();const attrs=[...part.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];const base=part.replace(/\[[^\]]+\]/g,'');
      if(base.startsWith('#')&&this.id!==base.slice(1))return false;
      if(base.startsWith('.')&&!base.slice(1).split('.').every(c=>this.classList.contains(c)))return false;
      if(base&&!/^[.#]/.test(base)&&this.tagName!==base.toUpperCase())return false;
      return attrs.every(([,k,v])=>{const actual=k.startsWith('data-')?this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]:this.getAttribute(k);return v===undefined?actual!==null&&actual!==undefined:actual===v;});});
  }
  querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches?.(selector)?[child]:[]),...(child.querySelectorAll?.(selector)||[])]);}
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  closest(selector){return this.matches(selector)?this:this.parentNode?.closest?.(selector)||null;}
  focus(){this.owner.activeElement=this;this.owner.fire('focusin',{target:this});}
  scrollIntoView(){}
  click(){if(this.tagName==='A'&&this.download)(this.owner.downloads??=[]).push(this);this.fire('click');}
  showModal(){this.open=true;this.owner.activeElement=this;this.owner.fire('focusin',{target:this});}
  close(){this.open=false;this.style=inlineStyle();this.fire('close');}
}

const settle=async()=>{for(let i=0;i<25;i++)await Promise.resolve();};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function environment({worldPlaybackPrepare,worldNativeProofRunner,coordinateProofRunner,foundryProofRunner,nesReady,c64Ready=false,atariReady=true,sceneFailure=null,storageAccessError=null,indexedDBAccessError=null,indexedDB=new ProtocolIDB(),learningStorageFactory=null,projectStorageFactory=null,atariStorageFactory=null,locks=undefined,pageURL='http://127.0.0.1:8779/room.html'}={}){
 // Retain the legacy lock injection for unrelated fixtures. Document persistence
 // uses the actual IndexedDB helper with ProtocolIDB, never a Web Locks fallback.
 if(locks===undefined){let queue=Promise.resolve();locks={request(_name,_options,work){const result=queue.then(work);queue=result.catch(()=>{});return result;}};}
 const html=read('room.html'),elements={},all=[];
 const validateAtari800Media=vm.runInNewContext(`${strip(read('emulators/atari800-media.mjs'))};validateAtari800Media`,{Uint8Array});
 const validateSpectrumSnapshot=vm.runInNewContext(`${strip(read('emulators/spectrum-format.mjs'))};validateSpectrumSnapshot`,{Uint8Array});
 const validateAtari2600ROM=vm.runInNewContext(`${strip(read('emulators/atari2600-format.mjs'))};validateAtari2600ROM`,{Uint8Array});
 const validateNesROM=vm.runInNewContext(`${strip(read('emulators/nes-format.mjs'))};validateNesROM`,{Uint8Array});
 const validateC64NativePRG=vm.runInNewContext(`${strip(read('emulators/c64-media.mjs'))};validateC64NativePRG`,{Uint8Array});
 const validateC64PRG=vm.runInNewContext(`${strip(read('emulators/c64-format.mjs'))};validateC64PRG`,{Uint8Array});
 for(const m of html.matchAll(/<[^>]+(?:id|data-machine|data-key|data-close)="[^"]*"[^>]*>/g)){
  const id=m[0].match(/\bid="([^"]+)"/)?.[1];const e=new Element(id,m[0],m[0].match(/^<([a-z0-9-]+)/i)[1]);all.push(e);if(id)elements[id]=e;
 }
 elements.kiroMode.value='build';
 for(const id of ['libraryMachine','libraryKind','libraryOriginFilter'])elements[id].value='all';
 const document=new Element('document');document.activeElement=null;document.hidden=false;document.downloads=[];document.location=new URL(pageURL);
 // The real HTML deliberately omits these optional machine-specific Pause buttons; the
 // debugger falls back to shared #pauseBtn, and a real DOM returns null for them.
 const optionalDebugPauseIds=new Set(['dosDebugPause','atariDebugPause','atari800DebugPause']);
 document.getElementById=id=>{if(optionalDebugPauseIds.has(id)&&!elements[id])return null;assert.ok(elements[id],`HTML has #${id}`);return elements[id];};
 document.querySelectorAll=selector=>selector==='dialog'?all.filter(e=>e.id.endsWith('Dialog')):all.filter(e=>selector.match(/^\[data-(\w+)\]$/)&&e.dataset[selector.slice(6,-1)]!==undefined);
 document.querySelector=selector=>selector==='dialog[open]'?all.find(e=>e.tagName==='DIALOG'&&e.open):null;
 document.createElement=tag=>{const e=new Element('', '', tag);e.owner=document;return e;};document.createElementNS=(namespace,tag)=>{const e=document.createElement(tag);e.namespaceURI=namespace;return e;};document.createTextNode=text=>({textContent:text});document.body=new Element('body');
 for(const e of all)e.owner=document;
 // Retain the actual Library subtree and its workbench ancestry. Other legacy
 // room nodes keep their established deterministic fixture representation.
 const htmlStack=[],voidTags=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
 for(const match of html.matchAll(/<\/?[a-zA-Z][^>]*>/g)){
  const token=match[0],tag=token.match(/^<\/?([a-zA-Z0-9-]+)/)[1].toLowerCase();
  if(token.startsWith('</')){const index=htmlStack.map(x=>x.tag).lastIndexOf(tag);if(index>=0)htmlStack.length=index;continue;}
  const id=token.match(/\bid="([^"]+)"/)?.[1],isLibrary=id==='gameLibraryPanel'||htmlStack.some(x=>x.library);
  let node=id&&elements[id];
  if(isLibrary){node??=new Element('',token,tag);node.owner=document;const parent=htmlStack.at(-1)?.node;if(parent)parent.append(node);}
  if(!voidTags.has(tag)&&!token.endsWith('/>'))htmlStack.push({tag,node,library:isLibrary});
 }

 const draws=[],frames=[],bitmaps=[],requests=[],timers=new Map(),storage=new Map();let tick=0,storageError=false,confirm=true;
 elements.flatScreen.getContext=()=>({fillRect(){},fillText(){},clearRect(){},drawImage(b){draws.push(b);}});
 const window=new Element('window');window.confirm=()=>confirm;window.location=document.location;
 let sceneCallbacks;
 const scene={machine:null,overview:false,disposed:false,setMachine(id){this.machine=id;},setScreenMessage(){},setOverview(v){this.overview=v;},setFrame:b=>frames.push(b),dispose(){this.disposed=true;}};
 const instances=[],builds=[],validatedNes=[],validatedC64=[],diskRecords=new Map(),diskSaves=[];
 let diskStoreError=null,diskReadGate=null,diskCaptureGate=null,diskNextId=0,c64StateStartError=null,c64StateStartGate=null;
 const diskStore={
   async list(){if(diskStoreError)throw diskStoreError;return [...diskRecords.values()].map(({bytes,...record})=>record);},
   async read(id){if(diskReadGate)await diskReadGate.promise;if(diskStoreError)throw diskStoreError;const record=diskRecords.get(id);return record?{...record,bytes:record.bytes.slice()}:null;},
   async save({id,expectedRevision,filename,bytes}){if(diskStoreError)throw diskStoreError;validateAtari800Media(bytes,{format:'atr'});const old=id&&diskRecords.get(id);if(id&&old?.revision!==expectedRevision)throw new Error('Disk changed in another tab (CONFLICT)');const record={id:id||'disk-'+(++diskNextId),revision:old?old.revision+1:1,filename,bytes:bytes.slice(),byteLength:bytes.length,sha256:require('node:crypto').createHash('sha256').update(bytes).digest('hex'),updatedAt:new Date().toISOString()};diskRecords.set(record.id,record);diskSaves.push(record);return record;},async remove({id,expectedRevision}){if(diskStoreError)throw diskStoreError;const old=diskRecords.get(id);if(!old || old.revision!==expectedRevision)throw new Error('Disk changed in another tab (CONFLICT)');diskRecords.delete(id);},close(){}};
 const makeAdapter=callbacks=>{const a={status:{state:'idle',muted:true},keys:[],stops:0,start:async function(args){this.args=args;if(args.state&&c64StateStartGate)await c64StateStartGate.promise;if(args.state&&c64StateStartError)throw new Error(c64StateStartError);this.disk=args.filename?.toLowerCase().endsWith('.atr')?{bytes:args.program.slice(),writable:args.diskWritable&&args.program[15]===0}:null;this.status.inputMode=args.inputMode;this.status.joystickPort=args.joystickPort;this.status.state=args.state?'paused':'running';callbacks.onStatus(this.status);},async captureDisk(){if(diskCaptureGate)await diskCaptureGate.promise;return this.disk?{bytes:this.disk.bytes.slice(),writable:this.disk.writable}:null;},setJoystickPort(port){this.status.joystickPort=port;callbacks.onStatus(this.status);return true;},setInputMode(mode){this.status.inputMode=mode;callbacks.onStatus(this.status);return true;},async setMuted(muted){this.status.muted=muted;callbacks.onStatus(this.status);return true;},stop:async function(){this.stops++;this.status.state='idle';},pause(v){if(['running','paused'].includes(this.status.state))this.status.state=v?'paused':'running';},key(code,down){this.keys.push([code,down]);return true;},frame:v=>callbacks.onFrame(v),emitStatus:()=>callbacks.onStatus(a.status)};instances.push(a);return a;};
 const compile=(source,options)=>{const d=deferred();builds.push({source,options,...d});return d.promise;};
 const LocalURL=URL;LocalURL.createObjectURL=()=> 'blob:test';LocalURL.revokeObjectURL=()=>{};
 const ctx=vm.createContext({BOARD_PHOTOS,BOARD_REFERENCES,TEARDOWNS,hasTeardown,worldNativeProofRunner,prepareWorldNativeCartridge:worldPlaybackPrepare||(()=>{throw Error("Native playback validator not supplied to deterministic test harness");}),coordinateProofRunner,indexedDB,learningStorageFactory,projectStorageFactory,navigator:{locks},foundryProofRunner,createAtari800DiskStore:atariStorageFactory||(()=>diskStore),document,window,location:document.location,CustomEvent:class {constructor(type,options={}){this.type=type;this.detail=options.detail;}},TextEncoder,TextDecoder,Uint8Array,Uint8ClampedArray,console,Blob,AbortSignal,AbortController,queueMicrotask,URL:LocalURL,URLSearchParams,crypto:require('node:crypto').webcrypto,validators:{atari:validateAtari800Media,spectrum:validateSpectrumSnapshot,atari2600:validateAtari2600ROM,gameboy:program=>{if(program.length!==32768)throw new Error('Invalid cartridge');},nes:program=>{validatedNes.push(program);return validateNesROM(program);},c64:program=>{validatedC64.push(program);return validateC64NativePRG(program);}},adapters:{atari:makeAdapter,spectrum:makeAdapter,atari2600:makeAdapter,gameboy:makeAdapter,dos:makeAdapter,nes:makeAdapter,c64:makeAdapter},DEFAULT_DOS_ASM:'bits 16\ncpu 8086\norg 0x100\nint 0x20',compilers:{atari:compile,spectrum:compile,atari2600:compile,gameboy:compile,dos:compile,nes:compile,c64:compile},
  localStorage:{getItem:k=>storage.get(k)??null,removeItem(k){if(storageError)throw new Error('Storage unavailable');storage.delete(k);},setItem(k,v){if(storageError)throw new Error('Storage full');storage.set(k,v);}},
  fetch:(url,options)=>{const d=deferred();requests.push({url,options,...d});return d.promise;},
  createImageBitmap:()=>{const d=deferred();bitmaps.push(d);return d.promise;},
  setTimeout:(fn,ms)=>{timers.set(++tick,{fn,ms});return tick;},clearTimeout:id=>timers.delete(id),
  createRoomScene:(_container,callbacks)=>{sceneCallbacks=callbacks;if(sceneFailure)throw new Error(sceneFailure);return scene;}});
 ctx.adapterLoaders=Object.fromEntries(Object.keys(ctx.adapters).map(id=>[id,()=>Promise.resolve(ctx.adapters[id])]));
 if(indexedDBAccessError)vm.runInContext(`Object.defineProperty(globalThis,'indexedDB',{configurable:true,get(){throw Object.assign(new Error(${JSON.stringify(indexedDBAccessError)}),{name:'SecurityError'});}});`,ctx);
 if(storageAccessError)vm.runInContext(`Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Object.assign(new Error(${JSON.stringify(storageAccessError)}),{name:'SecurityError'});}});`,ctx);
 vm.runInContext(`${strip(read('emulators/c64-media.mjs'))}\nconst {validateViceFirmware,validateViceMedia,inspectT64Entries,C64_VICE_MAX_MEDIA_BYTES,C64_VICE_DISK_WRITES_SUPPORTED}=(()=>{${strip(read('emulators/c64-vice-media.mjs'))};return {validateViceFirmware,validateViceMedia,inspectT64Entries,C64_VICE_MAX_MEDIA_BYTES,C64_VICE_DISK_WRITES_SUPPORTED};})();\n${strip(read('emulators/c64-state.mjs'))}\nconst {C64_VICE_MAX_STATE_BYTES,decodeViceState}=(()=>{${strip(read('emulators/c64-vice-state.mjs'))};return {C64_VICE_MAX_STATE_BYTES,decodeViceState};})();\n${strip(read('runtime-release.mjs'))}\n${strip(read('c64-workbench.mjs'))}\nconst {ATARI2600_MAX_ROM_BYTES,ATARI2600_BOARDS}=(()=>{${strip(read('emulators/atari2600-format.mjs'))};return {ATARI2600_MAX_ROM_BYTES,ATARI2600_BOARDS};})();\nconst {ATARI800_MAX_MEDIA_BYTES,ATARI800_MAX_ATR_BYTES,parseAtari800ATR}=(()=>{${strip(read('emulators/atari800-media.mjs'))};return {ATARI800_MAX_MEDIA_BYTES,ATARI800_MAX_ATR_BYTES,parseAtari800ATR};})();\nconst {SPECTRUM_MAX_SNAPSHOT_BYTES,validateSpectrumROM,SPECTRUM_SCREEN_START,SPECTRUM_SCREEN_BYTES,spectrumBitmapOffset,spectrumAttributeOffset,drawSpectrumScreen,spectrumChangedCells}=(()=>{${strip(read('emulators/spectrum-format.mjs'))};return {SPECTRUM_MAX_SNAPSHOT_BYTES,validateSpectrumROM,SPECTRUM_SCREEN_START,SPECTRUM_SCREEN_BYTES,spectrumBitmapOffset,spectrumAttributeOffset,drawSpectrumScreen,spectrumChangedCells};})();\nconst {NES_MAX_ROM_BYTES}=(()=>{${strip(read('emulators/nes-format.mjs'))};return {NES_MAX_ROM_BYTES};})();\nconst {DOS_MAX_ISO_BYTES,isDosIsoSize,inspectDosIso}=(()=>{${strip(read('emulators/dos-iso.mjs'))};return {DOS_MAX_ISO_BYTES,isDosIsoSize,inspectDosIso};})();\nconst {C64_WIDTH,C64_HEIGHT,C64_MAX_PRG_BYTES,validateC64InputMode,validateC64JoystickPort}=(()=>{${strip(read('emulators/c64-format.mjs'))};return {C64_WIDTH,C64_HEIGHT,C64_MAX_PRG_BYTES,validateC64InputMode,validateC64JoystickPort};})();\nconst {MAX_PROJECT_BYTES,createProject,ProjectStore,parseProject,serializeProject,workspaceFiles,workspaceEntry,projectContentIdentity,validWorkspacePath,replaceActiveSource}=(()=>{${strip(read('project-state.js'))};return {MAX_PROJECT_BYTES,createProject,ProjectStore,parseProject,serializeProject,workspaceFiles,workspaceEntry,projectContentIdentity,validWorkspacePath,replaceActiveSource};})();\nconst {captureMountedDisk,saveMountedDisk,sameDiskBytes}=(()=>{${strip(read('atari-disk-session.mjs'))};return {captureMountedDisk,saveMountedDisk,sameDiskBytes};})();\nconst {createSupportWindowCoordinator}=(()=>{${strip(read('ide-support-windows.mjs'))};return {createSupportWindowCoordinator};})();\nconst {createRoomController}=(()=>{${strip(read('room-controller.js'))};return {createRoomController};})();\nconst {createDocumentStorage,DocumentStorageError}=(()=>{${strip(read('document-storage.mjs'))};return {createDocumentStorage,DocumentStorageError};})();\nconst {createProjectStorage:actualProjectStorage,PROJECT_STORAGE_KEY}=(()=>{${strip(read('project-storage.mjs'))};return {createProjectStorage,PROJECT_STORAGE_KEY};})();\nconst createProjectStorage=projectStorageFactory?projectStorageFactory(actualProjectStorage):actualProjectStorage;\n${strip(read('machine-catalog.js')).split('// Add a compiler')[0].replace(/const NES_READY = (true|false);/, nesReady===undefined?'$&':`const NES_READY = ${nesReady};`).replace(/const C64_READY = (true|false);/, `const C64_READY = ${c64Ready};`).replace(/const ATARI2600_READY = (true|false);/, `const ATARI2600_READY = ${atariReady};`)}\nconst {prepareWorkspaceBuild,mapWorkspaceDiagnostics,workspaceBuildCurrent,sourceTokens,firstWorkspaceDiagnosticLocation,workspaceDiagnosticProblems,workspaceDiagnosticReport,MAX_BUILD_PROBLEMS}=(()=>{${strip(read('workspace-source.mjs'))};return {prepareWorkspaceBuild,mapWorkspaceDiagnostics,workspaceBuildCurrent,sourceTokens,firstWorkspaceDiagnosticLocation,workspaceDiagnosticProblems,workspaceDiagnosticReport,MAX_BUILD_PROBLEMS};})();\nconst {prepareKiroRequest,requestIsCurrent,parseKiroProposal,approvedProposalSource}=(()=>{${strip(read('kiro-proposals.mjs'))};return {prepareKiroRequest,requestIsCurrent,parseKiroProposal,approvedProposalSource};})();\nconst {createKiroHandoff,parseKiroHandoffReply}=(()=>{${strip(read('kiro-handoff.mjs'))};return {createKiroHandoff,parseKiroHandoffReply};})();\nconst {createKiroWorkbench}=(()=>{${strip(read('source-line-diff.mjs'))}\n${strip(read('kiro-transport.mjs'))}\n${strip(read('kiro-workbench.js'))};return {createKiroWorkbench};})();\nconst {buildRepairQuestion,failureIsCurrent,pixelExplanationQuestion,challengeEvidence}=(()=>{${strip(read('kiro-grounding.mjs'))};return {buildRepairQuestion,failureIsCurrent,pixelExplanationQuestion,challengeEvidence};})();\n${strip(read('native-tap.mjs'))}\n${strip(read('room-controls.mjs'))}\n${strip(read('workspace-workbench.mjs'))}\n${strip(read('source-search.mjs'))}\n${strip(read('modern-workbench.mjs'))}\n${strip(read('first-creation-state.mjs'))}\n${strip(read('ghost-byte-lens.mjs'))}\n${strip(read('first-creation-guide.mjs'))}\n${strip(read('library-remix-state.mjs'))}\n${strip(read('library-remix-guide.mjs'))}\n${strip(read('learning-catalog.mjs'))}\n${strip(read('learning-state.mjs'))}\nif(learningStorageFactory)createLearningStorage=learningStorageFactory(createLearningStorage);\n${strip(read('coordinate-transfer-goals.mjs'))}\n${strip(read('coordinate-transfer-view.mjs'))}\nconst originalTransferView=createCoordinateTransferView;if(coordinateProofRunner)createCoordinateTransferView=options=>originalTransferView({...options,runProof:coordinateProofRunner});\n${strip(read('learning-workbench.mjs'))}\nconst {validateFoundryPixels,createFoundryPixels,encodeFoundryTile,formatFoundryAssembly,generateFoundrySource,serializeFoundryDrawing,parseFoundryDrawing}=(()=>{${strip(read('sprite-foundry-core.mjs'))};return {validateFoundryPixels,createFoundryPixels,encodeFoundryTile,formatFoundryAssembly,generateFoundrySource,serializeFoundryDrawing,parseFoundryDrawing};})();\n${strip(read('foundry-pixel-view.mjs'))}\nconst originalPixelView=createFoundryPixelView;if(foundryProofRunner)createFoundryPixelView=options=>originalPixelView({...options,runProof:foundryProofRunner});\nconst {generateDOSWorld}=(()=>{${strip(read('world-foundry-dos.mjs'))};return {generateDOSWorld};})();\nconst {generateAtariWorld}=(()=>{${strip(read('world-foundry-atari.mjs'))};return {generateAtariWorld};})();\nconst {generateVCSWorld}=(()=>{${strip(read('world-foundry-vcs.mjs'))};return {generateVCSWorld};})();\nconst {WORLD_NATIVE_TARGETS,WORLD_NATIVE_DETAILS,generateTargetWorld}=(()=>{${strip(read('world-foundry-platforms.mjs'))};return {WORLD_NATIVE_TARGETS,WORLD_NATIVE_DETAILS,generateTargetWorld};})();\nconst {createWorld,validateWorld,WORLD_TILES,WORLD_TARGETS,WORLD_DETAILS,generateWorldSource,serializeWorldDrawing,parseWorldDrawing}=(()=>{${strip(read('world-foundry-core.mjs'))};return {createWorld,validateWorld,WORLD_TILES,WORLD_TARGETS,WORLD_DETAILS,generateWorldSource,serializeWorldDrawing,parseWorldDrawing};})();\nconst {bindSignalLesson}=(()=>{${strip(read('signal-lesson.mjs'))};return {bindSignalLesson};})();\n${strip(read('world-playtest.mjs'))}\nconst {createWorldChallenge,serializeWorldChallenge,parseWorldChallenge,summarizeWorldChallenge,WORLD_CHALLENGE_FORMAT,WORLD_CHALLENGE_MAX_BYTES,WORLD_CHALLENGE_TRUST_NOTICE}=(()=>{${strip(read('world-challenge.mjs'))};return {createWorldChallenge,serializeWorldChallenge,parseWorldChallenge,summarizeWorldChallenge,WORLD_CHALLENGE_FORMAT,WORLD_CHALLENGE_MAX_BYTES,WORLD_CHALLENGE_TRUST_NOTICE};})();\nconst {describeWorldChallengePreview,createWorldChallengePreview}=(()=>{${strip(read('world-challenge-preview.mjs'))};return {describeWorldChallengePreview,createWorldChallengePreview};})();\nconst {createWorldChallengeView}=(()=>{${strip(read('world-challenge-view.mjs'))};return {createWorldChallengeView};})();\nconst {captureCellPrediction,evaluateCellPrediction,CELL_PREDICTION_SCOPE}=(()=>{${strip(read('cell-prediction.mjs'))};return {captureCellPrediction,evaluateCellPrediction,CELL_PREDICTION_SCOPE};})();\nconst {chooseCellTransfer}=(()=>{${strip(read('cell-transfer.mjs'))};return {chooseCellTransfer};})();\n${strip(read('world-cell-trace-view.mjs'))}\n${strip(read('world-native-proof-view.mjs'))}\nconst originalWorldNativeView=createWorldNativeProofView;if(worldNativeProofRunner)createWorldNativeProofView=options=>originalWorldNativeView({...options,runProof:worldNativeProofRunner});\nconst {createWorldReplayView}=(()=>{${strip(read('world-replay-contract.mjs'))}\nconst {DEFAULT_PAIR_TARGETS,evidenceLabel,runWorldReplayPair}=(()=>{${strip(read('world-replay-pair.mjs'))};return {DEFAULT_PAIR_TARGETS,evidenceLabel,runWorldReplayPair};})();\n${strip(read('world-replay-sample.mjs'))}\n${strip(read('world-replay-view.mjs'))};return {createWorldReplayView};})();\n${strip(read('world-playtest-view.mjs'))}\nconst {createWorldRepairChallenge,assessWorldRepair}=(()=>{${strip(read('world-repair-challenge.mjs'))};return {createWorldRepairChallenge,assessWorldRepair};})();\nconst {createWorldRepairView}=(()=>{${strip(read('world-repair-view.mjs'))};return {createWorldRepairView};})();\n${strip(read('snapshot-history.mjs'))}\n${strip(read('world-foundry-view.mjs'))}\n${strip(read('sprite-foundry.mjs'))}\n${strip(read('game-library-bridge.mjs'))}\nconst {createGameLibrary}=(()=>{${strip(read('game-library/nes-snek-entry.mjs'))}\n${strip(read('game-library/hockey-entry.mjs'))}\n${strip(read('game-library/dos-paddle-blocks-entry.mjs'))}\n${strip(read('game-library/unbricked-entry.mjs'))}\n${strip(read('original-library-catalog.mjs'))}\n${strip(read('existing-library-catalog.mjs'))}\n${strip(read('game-library-catalog.mjs'))}\n${strip(read('game-library-core.mjs'))}\n${strip(read('game-library-art.mjs'))}\n${strip(read('library-filter-disclosure.mjs'))}\n${strip(read('game-library.mjs'))};return {createGameLibrary};})();\nconst {createLiveGameBoyLineMap}=(()=>{${strip(read('compilers/rgbds-symbols.mjs'))}\n${strip(read('live-gameboy-debug.mjs'))};return {createLiveGameBoyLineMap};})();\n${strip(read('compilers/cc65-debug.mjs'))}\nconst DOS_DEBUG_FORMAT='nasm-com-lines-v1';\n${strip(read('live-debug-source.mjs'))}\nconst {bindConsoleInspector}=(()=>{${strip(read('console-inspector-core.mjs'))}\n${strip(read('console-inspector.mjs'))};return {bindConsoleInspector};})();\nconst {bindC64Debug}=(()=>{${strip(read('live-c64-debug.mjs'))};return {bindC64Debug};})();\nconst {bindViceDebug,viceProbeIdentity}=(()=>{${strip(read('live-c64-vice-debug.mjs'))};return {bindViceDebug,viceProbeIdentity};})();\n${strip(read('live-atari2600-debug.mjs'))}\nconst {bindIdeDebug}=(()=>{${strip(read('ide-debug-workspace.mjs'))};return {bindIdeDebug};})();\n${strip(read('live-nes-debug.mjs'))}\nconst {bindSpectrumDebug}=(()=>{\n${strip(read('emulators/spectrum-format.mjs'))}\n${strip(read('compilers/spectrum-compiler-core.mjs'))}\n${strip(read('live-spectrum-debug.mjs'))};return {bindSpectrumDebug};})();\nconst {WORKSPACE_META,discoverSyncPath,safeFolderSegment,safeSyncPath,decodeWorkspaceText,exportWorkspace,importWorkspace,validateReadMap,planWorkspaceWrite,managedRemovalCandidates}=(()=>{${strip(read('workspace-sync-model.mjs'))};return {WORKSPACE_META,discoverSyncPath,safeFolderSegment,safeSyncPath,decodeWorkspaceText,exportWorkspace,importWorkspace,validateReadMap,planWorkspaceWrite,managedRemovalCandidates};})();\nconst {readDesktopFolder,previewDesktopWrite,applyDesktopWrite}=(()=>{${strip(read('workspace-local-folder.mjs'))};return {readDesktopFolder,previewDesktopWrite,applyDesktopWrite};})();\nconst {githubTarget,createGithubWorkspace}=(()=>{${strip(read('workspace-github.mjs'))};return {githubTarget,createGithubWorkspace};})();\nconst {bindWorkspaceSync}=(()=>{${strip(read('workspace-sync-ui.mjs'))};return {bindWorkspaceSync};})();\nconst {bindWorkspaceSourceControl}=(()=>{${strip(read('workspace-github-app.mjs'))}\n${strip(read('source-line-diff.mjs'))}\n${strip(read('workspace-source-control.mjs'))}\n${strip(read('workspace-source-control-ui.mjs'))};return {bindWorkspaceSourceControl};})();\nconst roomFixtureModules = new Map(Object.entries({
 './compilers/nasm-com-debug.mjs':{DOS_DEBUG_FORMAT},
 './compilers/cc65-debug.mjs':{ATARI800_DEBUG_FORMAT},
 './live-debug-source.mjs':{createDebugSourceMap},
 './live-nes-debug.mjs':{createNesDebugSourceMap,resolveNesBreakpoints},
 './live-gameboy-debug.mjs':{createLiveGameBoyLineMap},
 './world-native-playback.mjs':{prepareWorldNativeCartridge},
 './game-library.mjs':{createGameLibrary},
 './learning-workbench.mjs':{createLearningWorkbench},
}));\nasync function loadRoomFixtureModule(spec){if(!roomFixtureModules.has(spec))throw new Error('Unexpected deferred room module: '+spec);return roomFixtureModules.get(spec);}\n${strip(read('room-teardown-ui.mjs'))+'\nconst actualBindTeardown=bindRoomTeardown; bindRoomTeardown=opts=>actualBindTeardown({...opts,initialCatalog:{BOARD_PHOTOS,BOARD_REFERENCES,TEARDOWNS}});\n'+strip(read('room.js')).replaceAll('import.meta.url', '"http://local/room.js"').replaceAll('import(', 'loadRoomFixtureModule(')}`,ctx,{filename:'room-ui-combined.js'});
 return {indexedDB,authority:key=>indexedDB.document(key)?.value,setC64StateStartError:value=>c64StateStartError=value,setC64StateStartGate:value=>c64StateStartGate=value,diskRecords,diskSaves,setDiskStoreError:error=>diskStoreError=error,setDiskReadGate:gate=>diskReadGate=gate,setDiskCaptureGate:gate=>diskCaptureGate=gate,e:elements,document,window,requests,frames,draws,bitmaps,storage,timers,ctx,instances,builds,scene,validatedNes,validatedC64,
  setConfirmHandler:fn=>window.confirm=fn,machine:id=>all.find(e=>e.dataset.machine===id),setStorageError:v=>{storageError=v;indexedDB.failure=v?{stage:'request',name:'QuotaExceededError'}:null;},setConfirm:v=>confirm=v,failScene:error=>sceneCallbacks.onError(error),physicalKey:(code,down)=>sceneCallbacks.onPhysicalKey(code,down),backgroundTap:()=>sceneCallbacks.onBackgroundTap(),emitDecoration:event=>sceneCallbacks.onDecoration(event),
  value:expression=>vm.runInContext(expression,ctx)};
}

function respond(request,data='example source',binary=false){assert.ok(request);request.resolve({ok:true,status:200,text:async()=>data,arrayBuffer:async()=>binary?new Uint8Array(data).buffer:new ArrayBuffer(0)});}
const flush=async()=>{await settle();for(let i=0;i<25;i++)await new Promise(r=>setImmediate(r));await new Promise(r=>setTimeout(r,2));await settle();};
async function ready(dirty=true,options){const e=environment(options);respond(e.requests[0]);await flush();if(dirty)e.value("controller.edit({name:'Garden'})");return e;}
function edit(env,text){env.e.source.value=text;env.e.source.fire('input');}
const tests=[];function test(name,fn){tests.push({name,fn});}
test('Output and Debug tabs live in the window header, separate from the scrolling body',()=>{
 const output=read('room.html').split('<section id="ideOutput"')[1];
 const header=output.match(/^.*?\n<header\b[^>]+>([\s\S]*?)<\/header>\s*<div class="ide-pane-body">/);
 assert.ok(header,'the header and scroll body must be adjacent grid children');
 assert.match(header[1],/role="tablist"[\s\S]*id="ideOutputLogTab"[\s\S]*id="ideOutputDebugTab"[\s\S]*data-ide-window-close/);
});
test('Debug tab accepts clicks and keyboard navigation without hiding Output permanently',async()=>{
 const env=await ready(false),e=env.e;
 e.ideOutputToggle.click();
 e.ideOutputDebugTab.click();
 assert.equal(e.ideOutputDebugBody.hidden,false);
 e.ideOutputDebugTab.fire('keydown',{key:'Home'});
 assert.equal(e.ideOutputLogBody.hidden,false);
 assert.equal(env.document.activeElement,e.ideOutputLogTab);
 e.ideOutputLogTab.fire('keydown',{key:'ArrowRight'});
 assert.equal(e.ideOutputDebugTab.getAttribute('aria-selected'),'true');
 assert.equal(e.ideOutputLogBody.hidden,true);
 assert.equal(e.ideOutputDebugBody.hidden,false);
 assert.equal(env.document.activeElement,e.ideOutputDebugTab);
 e.ideOutputLogTab.click();
 assert.equal(e.ideOutputLogBody.hidden,false);
 assert.equal(e.ideOutputDebugBody.hidden,true);
});
test('F9 arms a mapped native instruction, follows a real stop location payload, and unbinds stale source',async()=>{
 const env=await ready(false,{nesReady:true}),e=env.e;
 await env.value("requestMachine('nes',{keepEditor:true})");
 edit(env,'NOP\nJMP loop');
 env.value(`{
   let lastPoints;
   const proof=new Map([[0x8000,{fileId:'main',path:'LANTERN.ASM',line:1}],[0x8001,{fileId:'main',path:'LANTERN.ASM',line:2}]]);
   const snapshot=prepareWorkspaceBuild(controller.project,MACHINES.nes.file);
   nesDebugBuild=snapshot;nesDebugLines=proof;
   globalThis.capturedDebugPoints=()=>lastPoints;
   adapter={status:{state:'running',debugSupported:true},setDebugBreakpoints(points){lastPoints=[...points];return true;},releaseKeys(){}};
   renderRuntime();
 }`);
 e.source.setSelectionRange(0,0);
 assert.ok(e.source.fire('keydown',{key:'F9'}).prevented);
 assert.deepEqual(Array.from(env.value('capturedDebugPoints()')),[0x8000]);
 assert.equal(e.ideDebugBreakpointList.children.length,1);
 e.ideOutputToggle.click();e.ideOutputDebugTab.click();e.ideDebugFollow.checked=true;
 env.value("adapter.status={state:'paused',debugSupported:true,debug:{pc:0x8000}};ideDebug.render()");
 assert.equal(e.idePrimaryDebugLine.hidden,false);
 assert.equal(e.ideDebugLocation.textContent,'LANTERN.ASM:1');
 edit(env,'DI\nJMP loop');
 assert.deepEqual(Array.from(env.value('capturedDebugPoints()')),[]);
 assert.equal(e.idePrimaryDebugLine.hidden,true);
 assert.equal(e.ideDebugBreakpointList.children[0].children[0].dataset.bound,"false");
});
test('Atari 2600 shares the source gutter, F11, and real CPU/RAM display',async()=>{
 const env=await ready(false),e=env.e;
 await env.value("requestMachine('atari2600',{keepEditor:true})");
 edit(env,'NOP\nJMP loop');
 env.value(`{
   const snapshot=prepareWorkspaceBuild(controller.project,MACHINES.atari2600.file);
   atari2600Debug.reset({...snapshot,kind:'compiled',debugInfo:{format:'ld65-a26-lines-v1',locations:[[0xf000,1],[0xf001,2]]}});
   globalThis.atariDebugCalls=[];
   adapter={status:{state:'running',debugSupported:true},setDebugBreakpoints(points){atariDebugCalls.push([...points]);return true;},
     debugCommand(mode,address){atariDebugCalls.push([mode,address]);return true;},releaseKeys(){}};
   renderRuntime();
 }`);
 e.source.setSelectionRange(0,0);
 assert.ok(e.source.fire('keydown',{key:'F9'}).prevented);
 assert.deepEqual(Array.from(env.value('atariDebugCalls.at(-1)')),[0xf000]);
 e.ideOutputToggle.click();e.ideOutputDebugTab.click();e.ideDebugFollow.checked=true;
 env.value("adapter.status={state:'paused',debugSupported:true,debug:{reason:'breakpoint',atInstruction:true,pc:0xf000,a:5,x:2,y:0,sp:253,flags:34,address:128,bytes:new Uint8Array(16)}};renderRuntime()");
 assert.equal(e.liveAtari2600Debug.hidden,false);
 assert.equal(e.idePrimaryDebugLine.hidden,false);
 assert.match(e.atari2600DebugMemory.textContent,/PC F000.+SP FD/);
 e.atari2600DebugAddress.value='80';
 assert.ok(e.ideOutputDebugBody.fire('keydown',{key:'F11'}).prevented);
 await settle();
 assert.deepEqual(Array.from(env.value('atariDebugCalls.at(-1)')),['step',0x80]);
 edit(env,'CLC\nJMP loop');
 assert.deepEqual(Array.from(env.value('atariDebugCalls.at(-1)')),[]);
 assert.equal(e.idePrimaryDebugLine.hidden,true);
});
test('editor can source-step over unmapped instructions and run to cursor without opening Debug',async()=>{
 const env=await ready(false),e=env.e;
 await env.value("requestMachine('atari2600',{keepEditor:true})");
 edit(env,'LDA #5\n; comment\nSTA $80\nINX');
 env.document.defaultView={getComputedStyle:()=>({lineHeight:'20px',paddingTop:'10px'})};
 e.idePrimaryDebugGutter.getBoundingClientRect=()=>({top:0,height:200});
 e.idePrimaryDebugGutter.clientHeight=200;
 env.value(`{
   const snap=prepareWorkspaceBuild(controller.project,MACHINES.atari2600.file);
   atari2600Debug.reset({...snap,kind:'compiled',debugInfo:{format:'ld65-a26-lines-v1',locations:[[0xf000,1],[0xf003,3],[0xf005,4]]}});
   globalThis.sentStep=0;globalThis.sentPoints=[];
   let samplePC=0xf000;
   const sample=(pc,reason)=>({pc,reason,atInstruction:true,a:5,x:0,y:0,sp:253, flags:2,address:0x80,bytes:new Uint8Array(16)});
   globalThis.setDebugStop=(pc,reason)=>{adapter.status={state:'paused',debugSupported:true,debug:sample(pc,reason)};renderRuntime();};
   adapter={status:{state:'paused',debugSupported:true,debug:sample(samplePC,'pause')},releaseKeys(){},
     pause(flag){if(!flag)this.status={state:'running',debugSupported:true};},
     setDebugBreakpoints(points){sentPoints.push([...points]);return true;},
     debugCommand(){
       sentStep++;this.status={...this.status,debugBusy:true};renderRuntime();
       queueMicrotask(()=>{samplePC=sentStep===1?0xf002:0xf003;setDebugStop(samplePC,'step');});
       return true;
     }};
   renderRuntime();
 }`);
 e.ideDebugFollow.checked=true;
 assert.equal(e.ideOutput.hidden,true);
 assert.equal(e.ideEditorDebug.hidden,false);
 assert.equal(e.ideEditorDebugLine.disabled,false);
 assert.ok(e.source.fire('keydown',{key:'F11'}).prevented);
 await settle();
 assert.equal(env.value('sentStep'),2);
 assert.match(e.ideDebugLocation.textContent,/:3$/);
 assert.match(e.ideEditorDebugRegisters.textContent,/PC \$F003/);
 assert.equal(e.ideOutput.hidden,true);
 // One double-click means one change, both with and without the output panel.
 for(const detail of [1,2]){
  const row=e.idePrimaryDebugGutter.children.find(el=>el.dataset.debugLine==='1');
  assert.ok(row);e.idePrimaryDebugGutter.fire('click',{target:row,detail});
 }
 assert.deepEqual(Array.from(env.value('sentPoints.at(-1)')),[0xf000]);
 e.source.setSelectionRange(e.source.value.indexOf('INX'),e.source.value.indexOf('INX'));
 e.source.fire('keyup',{key:'ArrowDown'});
 e.ideEditorDebugCursor.click();
 assert.deepEqual(Array.from(env.value('sentPoints.at(-1)')),[0xf000,0xf005]);
 assert.equal(env.value('adapter.status.state'),'running');
 env.value("setDebugStop(0xf005,'breakpoint')");
 assert.deepEqual(Array.from(env.value('sentPoints.at(-1)')),[0xf000]);
 assert.equal(e.ideEditorDebugMessage.textContent,'Reached cursor.');
 assert.match(e.ideDebugLocation.textContent,/:4$/);
});
test('editor bar registers use each CPU\'s own fields, widths and labels, and never invent missing ones',async()=>{
 const {formatDebugRegisters,DEBUG_REGISTER_FIELDS}=await import(require('node:url').pathToFileURL(path.join(root,'src','ide-debug-workspace.mjs')).href);
 assert.deepEqual(Object.keys(DEBUG_REGISTER_FIELDS).sort(),['atari','atari2600','c64','dos','gameboy','nes','spectrum']);
 const cases=[
  ['nes',{pc:0x8000,a:1,x:2,y:3,sp:0xfd,p:0x24,flags:0x99},'PC $8000  A $01  X $02  Y $03  SP $FD  P $24'],
  ['atari2600',{pc:0xf000,a:5,x:2,y:0,sp:253,flags:34},'PC $F000  A $05  X $02  Y $00  SP $FD  FLAGS $22'],
  ['atari',{pc:0x2000,a:0xff,x:0,y:0x80,sp:0xff,flags:0x30},'PC $2000  A $FF  X $00  Y $80  SP $FF  FLAGS $30'],
  ['c64',{pc:0x080d,a:1,x:2,y:3,sp:0xf6},'PC $080D  A $01  X $02  Y $03  SP $F6'],
  ['c64',{pc:0x080d,a:1,x:2,y:3,sp:0xf6,flags:0x34},'PC $080D  A $01  X $02  Y $03  SP $F6  FLAGS $34'],
  ['gameboy',{pc:0x0150,a:0x12,bc:0x3456,de:0x789a,hl:0xdef0,sp:0xdffe,flags:0xb0},'PC $0150  A $12  BC $3456  DE $789A  HL $DEF0  SP $DFFE  FLAGS $B0'],
  ['gameboy',{pc:0x0100,a:1,b:2,c:3,d:4,e:5,h:6,l:7,sp:0xfffe,f:0x80},'PC $0100  A $01  BC $0203  DE $0405  HL $0607  SP $FFFE  FLAGS $80'],
  ['gameboy',{pc:0x0100,a:1,h:6,sp:0xfffe},'PC $0100  A $01  SP $FFFE'],
  ['spectrum',{pc:0x8000,a:1,b:2,c:3,d:4,e:5,h:6,l:7,ix:0x1234,iy:0x5678,sp:0xff40,flags:0x44},'PC $8000  A $01  B $02  C $03  D $04  E $05  H $06  L $07  IX $1234  IY $5678  SP $FF40  FLAGS $44'],
  ['spectrum',{pc:0x8000,a:1,sp:0xff40},'PC $8000  A $01  SP $FF40'],
  ['dos',{pc:0x0100,cs:0x1234,ax:1,bx:2,cx:3,dx:4,sp:0xfffe,bp:5,si:6,di:7,ds:0x1234,ss:0x1234,flags:0x202},'PC $0100  CS $1234  AX $0001  BX $0002  CX $0003  DX $0004  SP $FFFE  BP $0005  SI $0006  DI $0007  DS $1234  SS $1234  FLAGS $0202'],
  ['dos',{pc:0x0100,cs:0x1234,ax:1},'PC $0100  CS $1234  AX $0001'],
  // Values outside a register's width, fractions, strings and fields of another CPU are omitted, not clamped or coerced.
  ['nes',{pc:0x8000,a:256,x:-1,y:1.5,sp:'2',flags:1,ax:1},'PC $8000'],
  ['dos',{pc:0x0100,ax:0x10000,ds:'0',es:1},'PC $0100'],
  ['unknown',{pc:0x1234,a:1,sp:2},'PC $1234'],
 ];
 for(const [machine,sample,expected] of cases)assert.equal(formatDebugRegisters(machine,sample),expected,machine+' '+JSON.stringify(sample));
 assert.equal(formatDebugRegisters('dos',null),'');
 assert.equal(formatDebugRegisters('gameboy',undefined),'');
});
// One fresh harness per machine. A paused sample belongs to the adapter that produced it, and
// the room renders every machine's debug panel from the shared adapter slot. Reusing one
// harness across a switch would render the previous machine's sample through the next
// machine's renderer before the controller drops the old adapter. Each sample carries every
// field its own renderer reads, so a real missing-field regression is not masked here.
const NATIVE_REGISTER_CASES=[
 {machine:'gameboy',
  debug:{reason:'pause',atInstruction:true,pc:0x0150,a:0x12,bc:0x3456,de:0x789a,hl:0xdef0,sp:0xdffe,flags:0xb0,address:0xc000},
  expected:'PC $0150  A $12  BC $3456  DE $789A  HL $DEF0  SP $DFFE  FLAGS $B0',
  title:'CPU registers: PC is the next instruction address'},
 {machine:'nes',
  // renderNesDebug reads pc, a, x, y, sp, p, address, ram[] and watches[] from the live sample.
  debug:{reason:'pause',atInstruction:true,pc:0x8000,a:1,x:2,y:3,sp:0xfd,p:0x24,address:0,ram:new Array(16).fill(0),watches:[]},
  expected:'PC $8000  A $01  X $02  Y $03  SP $FD  P $24'},
 {machine:'atari2600',
  prepare:env=>{
   edit(env,'NOP\nJMP loop');
   env.value(`{
     const snapshot=prepareWorkspaceBuild(controller.project,MACHINES.atari2600.file);
     atari2600Debug.reset({...snapshot,kind:'compiled',debugInfo:{format:'ld65-a26-lines-v1',locations:[[0xf000,1],[0xf001,2]]}});
   }`);
  },
  // The Atari 2600 memory panel reads bytes, so it is a real Uint8Array rather than a JSON copy.
  debug:{reason:'pause',atInstruction:true,pc:0xf000,a:5,x:2,y:0,sp:253,flags:34,address:128,bytes:new Uint8Array(16)},
  expected:'PC $F000  A $05  X $02  Y $00  SP $FD  FLAGS $22'},
];
for(const {machine,prepare,debug,expected,title} of NATIVE_REGISTER_CASES)
 test(`editor bar shows native ${machine} registers from the live paused sample`,async()=>{
  const env=await ready(false,{nesReady:true}),e=env.e;
  // The room starts on Game Boy. Switch before any adapter exists, so no stale sample is in play.
  if(machine!=='gameboy')await env.value(`requestMachine('${machine}',{keepEditor:true})`);
  assert.equal(env.value('controller.current'),machine);
  prepare?.(env);
  // Hand the sample over by reference: JSON would turn a Uint8Array into a plain object.
  env.ctx.registerFixture=debug;
  env.value("adapter={status:{state:'paused',debugSupported:true,debug:registerFixture},releaseKeys(){}};renderRuntime()");
  assert.equal(e.ideEditorDebugRegisters.textContent,expected);
  if(title)assert.equal(e.ideEditorDebugRegisters.title,title);
  env.value("adapter.status={state:'running',debugSupported:true};renderRuntime()");
  assert.equal(e.ideEditorDebugRegisters.textContent,'');
 });
test('Game Boy exposes Start debugging and editable pending markers before running',async()=>{
 const env=await ready(false),e=env.e;
 env.document.defaultView={getComputedStyle:()=>({lineHeight:'20px',paddingTop:'10px'})};
 e.idePrimaryDebugGutter.clientHeight=160;
 edit(env,'NOP\nLD A, 1');
 env.value('renderRuntime()');
 assert.equal(e.ideEditorDebug.hidden,false);
 assert.match(e.ideEditorDebugCapability.textContent,/Ready to debug/);
 assert.equal(e.ideEditorDebugToggle.disabled,false);
 assert.equal(e.ideEditorDebugPick.hidden,true);
 const row=()=>e.idePrimaryDebugGutter.children.find(el=>el.dataset.debugLine==='1');
 assert.equal(row().dataset.mark,'none');
 const initialRow=row();
 e.idePrimaryDebugGutter.fire('click',{target:row(),detail:1});
 assert.equal(row(),initialRow,'the browser must see the same click target twice for a double-click');
 assert.equal(row().dataset.mark,'unbound');
 assert.equal(row().getAttribute('aria-pressed'),'true');
 e.idePrimaryDebugGutter.fire('click',{target:row(),detail:1});
 assert.equal(row().dataset.mark,'none');
 e.ideEditorDebugMarker.click();
 assert.equal(row().dataset.mark,'unbound');
});
test('workspace sync opens from Files without reaching out or requesting permissions',async()=>{
 const env=await ready(false), e=env.e;
 const requests=env.requests.length;
 e.ideSyncOpen.click();assert.equal(e.ideSyncDialog.open,true);
 assert.equal(e.ideSyncChooseFolder.hidden,true);
 assert.equal(e.ideSyncFallbackLabel.hidden,false);
 assert.equal(env.requests.length,requests);
 assert.equal(e.ideSyncGithubToken,undefined);
 e.ideSyncClose.click();assert.equal(e.ideSyncDialog.open,false);
 assert.equal(env.document.activeElement,e.ideSyncOpen);
});
test('Source Control sidebar stages a frozen revision, reviews a diff and separates commit from push',async()=>{
 const env=await ready(false),e=env.e;
 const A='a'.repeat(40),B='b'.repeat(40),C='c'.repeat(40),D='d'.repeat(40);
 const prior=env.requests.length;
 const next=async(index,path,data,method='GET')=>{
  await until(()=>env.requests.length>prior+index);const req=env.requests[prior+index];
  assert.ok(req.url.endsWith(path),req.url);assert.equal(req.options.method,method);respond(req,JSON.stringify(data));await flush();return req;
 };
 e.ideScmToggle.click();assert.equal(e.scmPanel.hidden,false);assert.equal(e.scmConnected.hidden,true);assert.equal(e.ideFilesToggle.getAttribute('aria-expanded'),'false');
 await next(0,'?action=status',{configured:true,signedIn:false});
 assert.equal(e.scmSignIn.hidden,false);assert.equal(e.scmPicker.hidden,true);
 e.scmReload.click();
 await next(1,'?action=status',{configured:true,signedIn:true,login:'testing',installURL:'https://github.com/apps/attic-test/installations/new'});
 await next(2,'?action=installations',{installations:[{id:'11',login:'testing'}]});
 await next(3,'?action=repos&installation=11',{repos:[{name:'testing/workspace',branch:'trunk',private:true}]});
 await next(4,'?action=branches&repo=testing%2Fworkspace',{branches:['main','trunk']});
 assert.equal(e.scmBranch.value,'trunk');assert.equal(e.scmPicker.hidden,false);assert.equal(e.scmSignIn.hidden,true);
 e.scmFolder.value='retro';e.scmConnect.click();
 const read=await next(5,'?action=read',{root:B,commit:A,files:[]},'POST');
 assert.equal(read.options.credentials,'same-origin');assert.equal(read.options.headers.Authorization,undefined);
 assert.deepEqual(JSON.parse(read.options.body).target,{repo:'testing/workspace',branch:'trunk',folder:'retro'});
 assert.equal(e.scmConnected.hidden,false);e.scmMore.click();assert.equal(e.scmActions.hidden,false);e.scmMore.click();assert.equal(e.scmActions.hidden,true);
 assert.equal(e.scmChangesList.children.length,2,e.scmStatus.textContent+' '+e.scmModelError.textContent);
 e.scmChangesList.children[0].children[0].click();
 assert.equal(e.scmReview.hidden,false);
 assert.equal(e.scmChangesList.children[0].dataset.selected,'true');
 assert.equal(e.scmChangesList.children[0].children[2].textContent,'U');
 assert.ok(e.scmDiff.children.some(n=>n.dataset.change==='add'));
 const source=e.scmChangesList.children.find(item=>item.children[0].title!=='Workspace Settings'),path=source.dataset.path;source.children[0].click();
 const rowIn=(group)=>e[group].children.find(item=>item.dataset.path===path);
 e.scmChangesGroup.open=true;e.scmStagedGroup.open=true;
 source.children[1].focus();source.children[1].click();
 let stagedRow=rowIn('scmStagedList');
 assert.equal(stagedRow.dataset.selected,'true');
 assert.match(e.scmDiffPath.textContent,/^Staged/);
 assert.equal(stagedRow.children[0].owner.activeElement,stagedRow.children[0]);
 stagedRow.children[1].focus();stagedRow.children[1].click();
 let workingRow=rowIn('scmChangesList');
 assert.equal(workingRow.dataset.selected,'true');
 assert.match(e.scmDiffPath.textContent,/^Working tree/);
 assert.equal(workingRow.children[0].owner.activeElement,workingRow.children[0]);
 e.scmStagedGroup.open=false;
 workingRow.children[1].focus();workingRow.children[1].click();
 assert.equal(workingRow.children[1].owner.activeElement,e.scmStagedHeading);
 assert.match(e.scmDiffPath.textContent,/^Staged/);
 assert.equal(e.scmStagedGroup.open,false);
 e.scmStagedGroup.open=true;
 assert.ok(e.scmChangesList.children.some(n=>n.children[0].title==='Workspace Settings'));
 e.scmStageAll.click();assert.equal(e.scmStagedList.children.length,2);
 edit(env,'changed after staging');
 assert.equal(e.scmChangesList.children.length,1);
 e.scmMessage.value='Commit the staged revision';e.scmCommit.click();
 const commit=await next(6,'?action=commit',{sha:D,proof:'opaque-server-proof'},'POST');
 const stagedBody=JSON.parse(commit.options.body);
 assert.equal(stagedBody.message,'Commit the staged revision');
 assert.ok(stagedBody.changes.some(x=>x.text==='example source'));
 assert.ok(!stagedBody.changes.some(x=>x.text==='changed after staging'));
 assert.equal(e.scmOutgoing.hidden,false);
 assert.ok(env.requests.every(x=>!String(x.url).includes('action=publish')));
 e.scmPush.click();
 const push=await next(7,'?action=publish',{sha:D},'POST');
 assert.equal(JSON.parse(push.options.body).proof,'opaque-server-proof');
 await next(8,'?action=read',{root:C,commit:D,files:stagedBody.changes.map(x=>[x.path,x.text])},'POST');
 assert.match(e.scmStatus.textContent,/Pushed ddddddd/);
 e.ideFilesToggle.click();assert.equal(e.scmPanel.hidden,true);
});

test('reconnecting to an advanced GitHub branch cannot stage incoming edits as local reversals',async()=>{
 const env=await ready(false),e=env.e,prior=env.requests.length;
 const A='a'.repeat(40),B='b'.repeat(40),R='f'.repeat(40),meta='attic-workspace.json';
 const pick={repo:'tester/archive',branch:'next',folder:'saved-source'};
 const key='attic-github-link-v1:'+JSON.stringify(['tester',env.value('projectSlot(controller.project)')]);
 const record=new Map([[key,JSON.stringify({installation:'41',target:pick,head:A})]]);
 env.document.defaultView={localStorage:{getItem:k=>record.get(k),setItem:(k,v)=>record.set(k,v)}};
 const next=async(i,action,data)=>{
  await until(()=>env.requests.length>prior+i);
  const req=env.requests[prior+i];assert.equal(new URL(req.url,'http://local').searchParams.get('action'),action);
  respond(req,JSON.stringify(data));await flush();return req;
 };
 const project=env.value('controller.project'),entry=env.value('MACHINES[controller.current].file');
 const remote={commit:B,root:R,files:[[entry,'updated main'],['helper.inc','new upstream'],['bonus.inc','upstream addition'],
  [meta,JSON.stringify({version:1,machineId:project.machineId,name:project.name,input:project.input,entry,paths:[entry,'helper.inc','bonus.inc']})]]};
 e.ideScmToggle.click();
 await next(0,'status',{configured:true,signedIn:true,login:'tester'});
 await next(1,'installations',{installations:[{id:'8',login:'other'},{id:'41',login:'tester'}]});
 await next(2,'repos',{repos:[{name:'tester/other',branch:'main'},{name:pick.repo,branch:'main'}]});
 await next(3,'branches',{branches:['main',pick.branch]});
 assert.equal(e.scmInstallation.value,'41');assert.equal(e.scmRepo.value,pick.repo);assert.equal(e.scmBranch.value,pick.branch);
 assert.equal(e.scmFolder.value,pick.folder);
 e.scmConnect.click();const read=await next(4,'read',remote);
 assert.deepEqual(JSON.parse(read.options.body).target,pick);
 assert.equal(e.scmBaseline.hidden,false);assert.equal(e.scmCompare.hidden,true);assert.match(e.scmBaselineStatus.textContent,/incoming/);
 assert.equal(e.scmChangesList.children.length,0);
 e.scmStageAll.click();e.scmCommit.click();await flush();
 assert.equal(e.scmStagedList.children.length,0);
 assert.equal(JSON.parse(record.get(key)).head,A);
 assert.ok(env.requests.slice(prior).every(req=>!String(req.url).includes('action=commit')));
 e.scmDisconnect.click();record.clear();
 e.scmConnect.click();await next(5,'read',remote);
 assert.equal(e.scmCompare.hidden,false);assert.equal(e.scmStageAll.disabled,true);
 e.scmCompare.click();
 assert.equal(e.scmBaseline.hidden,true);assert.equal(e.scmStageAll.disabled,true);
 e.scmStageAll.click();assert.equal(e.scmStagedList.children.length,0);
 e.scmChangesList.children[0].children[1].click();assert.equal(e.scmStagedList.children.length,1);
 assert.equal(JSON.parse(record.get(key)).head,B);
});

test('Source Control creates a private repo and guides installation without publishing workspace files',async()=>{
 const env=await ready(false),e=env.e,prior=env.requests.length;
 const next=async(i,action,data)=>{
  await until(()=>env.requests.length>prior+i);
  const req=env.requests[prior+i];assert.equal(new URL(req.url,'http://local').searchParams.get('action'),action);
  respond(req,JSON.stringify(data));await flush();return req;
 };
 e.ideScmToggle.click();
 await next(0,'status',{configured:true,signedIn:true,login:'tester',installURL:'https://github.com/apps/attic-test/installations/new'});
 await next(1,'installations',{installations:[]});
 assert.equal(e.scmCreateRepoPanel.hidden,false);
 e.scmCreateRepoName.value='my-new-game';e.scmCreateRepo.click();
 const req=await next(2,'createRepo',{name:'tester/my-new-game',branch:'main',private:true});
 assert.deepEqual(JSON.parse(req.options.body),{name:'my-new-game',installation:null});
 assert.match(e.scmAccountStatus.textContent,/Add it under Install or manage GitHub App/);
 assert.match(e.scmAccountStatus.textContent,/No files were uploaded/);
 assert.equal(env.requests.length,prior+3);
});
test('Explorer creates a real folder with source, moves it, imports files and protects the entry',async()=>{
 const env=await ready(false),e=env.e;
 e.ideNewFolder.click();e.ideFilePath.value='lib/utils';e.ideFileConfirm.click();
 assert.ok(env.value("controller.project.files.some(x=>x.path==='lib/utils/main.inc')"));
 const folder=e.ideWorkspaceFiles.querySelectorAll('[data-ide-folder]').find(x=>x.dataset.ideFolder==='lib/utils');
 folder.children[0].children[0].fire('keydown',{key:'F2'});e.ideFilePath.value='shared';e.ideFileConfirm.click();
 assert.ok(env.value("controller.project.files.some(x=>x.path==='shared/main.inc')"));
 const item={name:'extra.inc',size:3,arrayBuffer:async()=>new Uint8Array([78,79,80]).buffer};
 e.ideSourceImport.fire('change',{target:{files:[item],value:'fakepath'}});await flush();
 assert.ok(env.value("controller.project.files.some(x=>x.path==='extra.inc'&&x.source==='NOP')"));
 const existing=env.value('controller.project.files.length');
 e.ideSourceImport.fire('change',{target:{files:[item],value:'fakepath'}});await flush();
 assert.equal(env.value('controller.project.files.length'),existing);
 const root=e.ideWorkspaceFiles.querySelectorAll('[data-ide-folder]').find(x=>x.dataset.ideFolder==='shared');
 root.children[0].children[0].fire('keydown',{key:'Delete'});assert.equal(e.ideFileDialog.open,true);e.ideFileConfirm.click();
 assert.ok(!env.value("controller.project.files.some(x=>x.path.startsWith('shared/'))"));
 assert.equal(env.value('controller.project.entryFileId'),'main');
});

test('Explorer shows the workspace tree first, collapses folders and exposes contextual actions',async()=>{
 const env=await ready(false),e=env.e,tree=e.ideWorkspaceFiles;
 env.value("controller.updateWorkspace([{id:'main',path:'main.asm',source:'NOP'},{id:'helper',path:'lib/parts/helper.inc',source:'RET'}],{entryFileId:'main',activeFileId:'main'});workspaceWorkbench.openFile('main');");
 const rootFolder=()=>tree.querySelectorAll('[data-ide-folder]').find(x=>x.dataset.ideFolder==='lib');
 const folderButton=()=>rootFolder().children[0].children[0];
 assert.ok(e.ideExplorerName.textContent);
 assert.ok(tree.querySelector('[data-glyph=assembly]'));
 assert.equal(tree.querySelector('[data-file-action="open:main"]').getAttribute('aria-current'),'true');
 e.ideCollapseFolders.click();assert.equal(folderButton().getAttribute('aria-expanded'),'false');assert.equal(rootFolder().children[2].hidden,true);
 e.ideExplorerRefresh.click();assert.equal(folderButton().getAttribute('aria-expanded'),'false');
 assert.equal(tree.fire('keydown',{key:'ArrowRight',target:folderButton()}).prevented,true);
 assert.equal(folderButton().getAttribute('aria-expanded'),'true');
 assert.equal(folderButton().fire('contextmenu').prevented,true);
 const menu=rootFolder().children[1];assert.equal(menu.hidden,false);
 menu.children[0].click();assert.equal(e.ideFileDialog.open,true);assert.match(e.ideFilePath.value,/^lib\//);
 e.ideFileCancel.click();assert.equal(menu.hidden,true);
 e.ideExplorerRoot.click();assert.equal(tree.hidden,true);
 e.ideExplorerRoot.click();assert.equal(tree.hidden,false);
 e.ideExplorerMore.click();assert.equal(e.ideExplorerActions.hidden,false);
 assert.equal(e.ideFilesPane.fire('keydown',{key:'Escape'}).prevented,true);
 assert.equal(e.ideExplorerActions.hidden,true);
});

test('file tabs own their close button and preserve the workspace when one is closed',async()=>{
 const env=await ready(false), e=env.e;
 env.value("controller.updateWorkspace([{id:'main',path:'main.asm',source:'NOP'},{id:'lib',path:'lib.inc',source:'RET'}],{entryFileId:'main',activeFileId:'main'});workspaceWorkbench.openFile('lib');");
 const tab=id=>e.ideFileTabs.children.find(wrap=>wrap.children[0].dataset.tabFile===id);
 assert.equal(tab('lib').dataset.active,'true');
 assert.equal(tab('main').dataset.active,'false');
 const close=tab('main').children[1];
 assert.ok(close.classList.contains('ide-tab-close'));
 assert.equal(close.getAttribute('aria-label'),'Close main.asm');
 close.click();
 assert.equal(e.ideFileTabs.children.length,1);
 assert.equal(tab('lib').dataset.active,'true');
 assert.equal(env.value("controller.project.files.length"),2);
 tab('lib').children[0].fire('keydown',{key:'Delete'});
 assert.equal(e.ideFileTabs.children.length,0);
 assert.equal(env.document.activeElement,e.ideReopenFile);
 assert.equal(env.value("controller.project.files.length"),2);
});
test('C64 debugger is an explicit source launch on chips and keeps normal play separate',async()=>{
 const env=await ready(false,{c64Ready:true}),e=env.e;
 await env.value("requestMachine('c64',{keepEditor:true})");
 if(env.requests.length>1){respond(env.requests.at(-1),'.segment "CODE"\nNOP');await flush();}
 edit(env,'.segment "CODE"\nNOP\nRTS');
 assert.equal(e.ideEditorDebugToggle.disabled,false);
 assert.equal(e.ideEditorDebugToggle.getAttribute('aria-label'),'Start debugging');
 e.ideEditorDebugToggle.click();
 await until(()=>env.builds.length>0);
 env.builds.at(-1).resolve({program:new Uint8Array(32),diagnostics:[],debugInfo:{format:'ld65-prg-c64-lines-v1',locations:[[0x080d,2]]}});
 await until(()=>env.instances.at(-1)?.args?.debug===true);
 assert.equal(env.instances.at(-1).args.launch,'run');
 assert.equal(e.liveC64Debug.hidden,false);
});
test('DOS debug launch arms the source gutter only for its current COM program',async()=>{
 const env=await ready(false),e=env.e;
 await env.value("requestMachine('dos',{keepEditor:true})");
 edit(env,'org 100h\nmov ax,3\ninc ax');
 e.ideEditorDebugToggle.click();
 await until(()=>env.builds.length>0);
 const program=Uint8Array.from([0xb8,3,0,0x40]);
 env.builds.at(-1).resolve({program,diagnostics:[],debugInfo:{format:'nasm-com-lines-v1',locations:[[0x100,2,3],[0x103,3,1]]}});
 await until(()=>env.instances.at(-1)?.args?.debug===true&&!env.value('starting'));
 assert.equal(e.liveDosDebug.hidden,false);
 env.value(`{
  const debug={reason:'entry',atInstruction:true,pc:0x100,cs:0x1234,code:true,instruction:[0xb8,3,0],
   ax:0,bx:0,cx:0,dx:0,si:0,di:0,bp:0,sp:0xfffe,ds:0x1234,ss:0x1234,flags:0x200,
   address:0x100,memory:[0xb8,3,0,0x40]};
  adapter.status={state:'paused',debugSupported:true,debug};renderRuntime();
 }`);
 e.ideOutputToggle.click();e.ideOutputDebugTab.click();
 assert.match(e.ideDebugLocation.textContent,/:2$/);
 assert.match(e.dosDebugMemory.textContent,/0100  B8 03 00 40/);
 env.value("adapter.status.debug.code=false;renderRuntime()");
 assert.equal(e.idePrimaryDebugLine.hidden,true,'The same IP in a different segment has no source marker');
 env.value("adapter.status.debug.code=true;adapter.status.debug.instruction[0]=0x90;renderRuntime()");
 assert.equal(e.idePrimaryDebugLine.hidden,true,'Self-modified opcodes have no stale source marker');
});
test('console inspector opens without leaving the editor and shows real paused deltas and PC',async()=>{
 const env=await ready(false),e=env.e;
 await env.value("requestMachine('nes',{keepEditor:true})");
 env.value(`{
  const fetchBytes=[0xA9,0x2A,0x85,0x20,0xEA];
  globalThis.inspectorRequests=[];
  adapter={status:{state:'paused',debugSupported:true,debug:{reason:'paused',pc:0x8000,a:0,x:0,y:0,sp:253,p:36,watches:[],address:0x20,ram:Array(16).fill(0),fetchBytes,patternBytes:Array(8192).fill(0)}},
    setDebugBreakpoints(){return true;},debugCommand(mode,address){inspectorRequests.push([mode,address]);return true;},releaseKeys(){}};
  renderRuntime();
 }`);
 e.ideEditorDebugInspector.click();
 e.inspectorFollowTile.checked=true;
 assert.equal(e.ideOutput.hidden,false);
 assert.equal(e.ideOutputInspectorTab.getAttribute('aria-selected'),'true');
 assert.equal(e.ideEditorDebugInspector.getAttribute('aria-expanded'),'true');
 env.value("adapter.status={...adapter.status,debug:{...adapter.status.debug,reason:'step',pc:0x8002,fetchBytes:[0x85,0x20,0xEA],ram:[42,...Array(15).fill(0)],patternBytes:Array.from({length:8192},(_,i)=>i===16?128:0)}};renderRuntime()");
 const memory=e.inspectorMemoryTable.children[0].children[1].children[0].children;
 assert.equal(memory[1].dataset.delta,'true');
 assert.equal(memory[1].textContent,'2A');
 assert.equal(memory[2].dataset.delta,undefined);
 e.inspectorAddress.value='0030';e.inspectorRead.click();
 assert.deepEqual(Array.from(env.value('inspectorRequests.at(-1)')),['inspect',0x30]);
 e.inspectorCodeBtn.click();
 const pc=e.inspectorCodeTable.children[0].children[1].children[0];
 assert.equal(pc.getAttribute('aria-current'),'step');
 assert.equal(pc.children[0].textContent,'8002');assert.equal(pc.children[2].textContent,'STA $20');
 e.inspectorTilesBtn.click();
 assert.match(e.inspectorTilesHint.textContent,/tile 1.*1 changed/);
 e.ideOutputClose.click();await flush();
 assert.equal(e.ideEditorDebugInspector.getAttribute('aria-expanded'),'false');
});
test('Spectrum Screen inspector follows changed cells and opens the exact colour or bitmap address',async()=>{
 const env=await ready(false),e=env.e;
 await env.value("requestMachine('spectrum',{keepEditor:true})");
 env.value(`{
  globalThis.spectrumInspectorReads=[];
  adapter={status:{state:'paused',debugSupported:true,debug:{reason:'paused',atInstruction:true,pc:0x8000,address:0x4000,
    a:0,b:0,c:0,d:0,e:0,h:0,l:0,ix:0,iy:0,sp:0xfffe,ram:new Uint8Array(16),fetchBytes:[0x76],screenBytes:new Uint8Array(6912),screenFlash:false}},
    debugCommand(mode,address){spectrumInspectorReads.push([mode,address]);return true;},releaseKeys(){}};
  renderRuntime();
 }`);
 e.ideEditorDebugInspector.click();e.inspectorFollowScreen.checked=true;e.inspectorScreenBtn.click();
 assert.equal(e.inspectorScreen.hidden,false);assert.equal(e.inspectorTilesBtn.hidden,true);
 env.value("const changedScreen=new Uint8Array(6912);changedScreen[0x1821]=0x20;adapter.status.debug={...adapter.status.debug,reason:'step',screenBytes:changedScreen};renderRuntime()");
 assert.match(e.inspectorScreenHint.textContent,/1 changed/);
 assert.equal(e.inspectorScreenCol.value,'1');assert.equal(e.inspectorScreenRow.value,'1');
 assert.equal(e.inspectorScreenAddress.value,'5821');
 assert.equal(e.inspectorScreenAddress.children.length,9);
 e.inspectorScreenAddress.value=e.inspectorScreenAddress.children[1].value;
 e.inspectorScreenRead.click();
 assert.equal(e.inspectorMemory.hidden,false);
 assert.deepEqual(Array.from(env.value('spectrumInspectorReads.at(-1)')),['inspect',0x4021]);
 env.value("adapter.status.debug={...adapter.status.debug,reason:'paused',atInstruction:false};renderRuntime()");
 e.inspectorCodeBtn.click();assert.equal(e.inspectorCodeTable.children.length,0);
});
test('fresh desk starts only the built-in example and forwards keyboard without zoom',async()=>{
 const e=environment();
 e.value('roomSurfaces={atDesk:true,focused:null,refresh(){},releaseControls(){},refitFrame(){}}');
 respond(e.requests[0],'original built-in sample');await flush();
 assert.equal(e.builds.length,1);
 e.builds[0].resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});
 await until(()=>e.instances.at(-1)?.status.state==='running'&&!e.value('starting'));
 assert.equal(e.e.idePrimaryAction.textContent,'Build & run');
 assert.equal(e.value('keyboard'),false);
 const a=e.instances.at(-1);
 assert.equal(e.document.fire('keydown',{code:'ArrowRight'}).prevented,true);
 e.document.fire('keyup',{code:'ArrowRight'});
 assert.deepEqual(a.keys.slice(-2),[['ArrowRight',true],['ArrowRight',false]]);
 e.document.fire('keydown',{code:'Escape'});
 assert.equal(e.document.fire('keydown',{code:'KeyZ'}).prevented,false);
 assert.equal(e.value('roomSurfaces.focused'),null);
});

test('zoomed-out shelf routes vintage keyboard and 3D presses without stealing editor input',async()=>{
 const e=await ready(false),runtime=await start(e);
 e.value(`{
  roomSurfaces={atDesk:true,focused:null,refresh(){},releaseControls(){},refitFrame(){}};
  globalThis.hardwareVisuals=[];
  scene.setKey=(code,down,kind='machine')=>hardwareVisuals.push([code,down,kind]);
  setOverview(true);
 }`);
 const key=(type,code,target,extra={})=>e.document.fire(type,{code,target,...extra});
 const plane=e.e.viewport;
 assert.equal(e.scene.overview,true);
 assert.ok(key('keydown','ArrowLeft',plane).prevented);
 assert.ok(key('keydown','KeyZ',plane).prevented);
 assert.ok(key('keyup','ArrowLeft',plane).prevented);
 assert.deepEqual(runtime.keys.slice(-3),[['ArrowLeft',true],['KeyZ',true],['ArrowLeft',false]]);
 e.e.source.focus();
 assert.deepEqual(runtime.keys.at(-1),['KeyZ',false]);
 assert.equal(key('keydown','KeyZ',e.e.source).prevented,false);
 assert.equal(key('keydown','KeyZ',plane,{ctrlKey:true}).prevented,false);
 assert.equal(key('keydown','Space',e.e.viewBtn).prevented,false);
 assert.ok(key('keydown','ArrowRight',e.e.viewBtn).prevented);
 assert.ok(key('keyup','ArrowRight',e.e.viewBtn).prevented);
 assert.ok(key('keydown','Escape',plane).prevented);
 assert.equal(key('keydown','KeyX',plane).prevented,false);
 e.e.viewBtn.fire('click',{detail:1});
 assert.equal(e.document.activeElement,plane);
 assert.ok(key('keydown','KeyX',plane).prevented);
 assert.ok(key('keyup','KeyX',plane).prevented);
 assert.deepEqual(JSON.parse(e.value('JSON.stringify(hardwareVisuals.filter(([code])=>["ArrowLeft","KeyZ","ArrowRight","KeyX"].includes(code)))')),[
  ['ArrowLeft',true,'machine'],['KeyZ',true,'machine'],['ArrowLeft',false,'machine'],['KeyZ',false,'machine'],
  ['ArrowRight',true,'machine'],['ArrowRight',false,'machine'],['KeyX',true,'machine'],['KeyX',false,'machine']
 ]);
 assert.equal(e.value('roomSurfaces.focused'),null);
});

test('switch autoboot waits for runtime disposal before fetching the next built-in demo',async()=>{
 const e=await ready(false);const old=await start(e),gate=deferred();
 old.dispose=old.stop=async()=>gate.promise;
 e.value('roomSurfaces={atDesk:true,focused:null,refresh(){},releaseControls(){},refitFrame(){}}');
 const count=e.requests.length;e.machine('spectrum').click();await flush();
 assert.equal(e.requests.length,count);assert.equal(e.value('stopping'),true);
 gate.resolve();await until(()=>e.requests.length>count);
 respond(e.requests.at(-1),'built-in spectrum source');await until(()=>e.builds.length===2);
 e.builds[1].resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});
 await until(()=>e.instances.length===2&&e.instances.at(-1).status.state==='running');
 assert.equal(e.e.source.value,'built-in spectrum source');
 assert.equal(e.e.idePrimaryAction.textContent,'Build & run');
});

test('cancelled switch does not replace runtime or boot another demo',async()=>{
 const e=await ready();const old=await start(e);edit(e,'unsaved project');
 e.value('roomSurfaces={atDesk:true,focused:null,refresh(){},releaseControls(){},refitFrame(){}}');
 const count=e.requests.length;e.machine('spectrum').click();
 assert.equal(e.e.switchDialog.open,true);assert.equal(e.requests.length,count);
 e.e.cancelSwitch.click();await flush();
 assert.equal(e.e.source.value,'unsaved project');assert.equal(old.stops,0);assert.equal(e.requests.length,count);
});

async function start(env){const count=env.instances.length;env.e.startBtn.fire('click');await flush();const b=env.builds.at(-1);b.resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});await until(()=>env.instances.length>count&&env.instances.at(-1)?.status.state==='running');await flush();return env.instances.at(-1);}

test('IDE sidebar marks only the selected explorer view',async()=>{const e=await ready();e.e.ideFindToggle.click();assert.equal(e.e.ideFilesToggle.getAttribute('aria-expanded'),'false');assert.equal(e.e.ideFindToggle.getAttribute('aria-expanded'),'true');e.e.ideRunToggle.click();assert.equal(e.e.ideFilesToggle.getAttribute('aria-expanded'),'false');assert.equal(e.e.ideFindToggle.getAttribute('aria-expanded'),'false');assert.equal(e.e.ideRunToggle.getAttribute('aria-expanded'),'true');e.e.ideFilesToggle.click();assert.equal(e.e.ideFilesToggle.getAttribute('aria-expanded'),'true');assert.equal(e.e.ideRunToggle.getAttribute('aria-expanded'),'false');});
test('Kiro navigation label is not rewritten while toggling',async()=>{const e=await ready();e.e.kiroToggle.textContent='Kiro';e.e.kiroToggle.click();assert.equal(e.e.kiroToggle.textContent,'Kiro');e.e.kiroToggle.click();assert.equal(e.e.kiroToggle.textContent,'Kiro');});

test('unavailable machines explain scope and return through the save/cancel switch flow',async()=>{
 const e=await ready(false,{c64Ready:false});
 assert.equal(e.e.availableMachineBtn.hidden,true);
 e.machine('c64').click();
 assert.equal(e.e.availableMachineBtn.hidden,false);
 assert.equal(e.e.availableMachineBtn.textContent,'Use Nintendo Game Boy');
 assert.match(e.e.screenRole.textContent,/NOT IN THIS BUILD/);
 assert.match(e.e.status.textContent,/not included in this build/);
 assert.equal(e.e.startBtn.disabled,true);
 const before=e.builds.length;e.e.startBtn.click();assert.equal(e.builds.length,before);
 edit(e,'keep these C64 notes');e.e.availableMachineBtn.click();
 assert.equal(e.e.switchDialog.open,true);e.e.cancelSwitch.click();await flush();
 assert.equal(e.value('controller.current'),'c64');assert.equal(e.e.source.value,'keep these C64 notes');
 e.e.availableMachineBtn.click();e.e.saveSwitch.click();await flush();
 assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.availableMachineBtn.hidden,true);
 assert.equal(e.authority('second-life.project-disks.v1')[0].source,'keep these C64 notes');
 assert.equal(e.builds.length,before);
});
test('scene failure survives sample load and leaves native controls available',async()=>{
 const e=await ready(false,{sceneFailure:'Context creation was rejected'});
 assert.equal(e.e.webglFallback.hidden,false);
 assert.equal(e.e.webglError.textContent,'Error: Context creation was rejected');
 assert.equal(e.document.body.classList.contains('scene-ready'),false);
 assert.equal(e.e.viewBtn.disabled,true);
 assert.equal(e.e.startBtn.disabled,false);
 assert.equal(e.e.source.value,'example source');
 e.machine('atari').click();
 assert.equal(e.value('controller.current'),'atari');
 assert.equal(e.e.webglError.textContent,'Error: Context creation was rejected');
});
test('successful scene visually hides selector while keeping native keyboard controls',async()=>{
 const e=await ready(false);
 assert.equal(e.document.body.classList.contains('scene-ready'),true);
 assert.equal(e.e.webglFallback.hidden,true);
 assert.equal(e.machine('gameboy').hidden,false);
});
test('Spectrum keeps source and live native frames after GPU failure, releasing held input',async()=>{
 const e=await readySpectrum();edit(e,'kept Spectrum source');const a=await start(e);
 e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowRight'});e.document.fire('keydown',{code:'Space'});
 e.failScene(new Error('GPU context was lost'));
 assert.equal(e.scene.disposed,true);assert.equal(e.document.body.classList.contains('scene-ready'),false);
 assert.equal(e.value('keyboard'),false);assert.equal(e.value('held.size'),0);
 assert.ok(a.keys.some(([code,down])=>code==='ArrowRight'&&!down));assert.ok(a.keys.some(([code,down])=>code==='Space'&&!down));
 assert.equal(e.e.source.value,'kept Spectrum source');assert.equal(e.value('controller.current'),'spectrum');assert.equal(a.stops,0);
 const before=e.frames.length,frame={width:320,height:240};a.frame(frame);
 assert.equal(e.draws.at(-1),frame);assert.equal(e.frames.length,before);assert.equal(e.e.flatScreen.style.aspectRatio,'320 / 240');
 e.e.saveBtn.click();await flush();assert.equal(e.e.webglError.textContent,'Error: GPU context was lost');
 const saved=e.authority('second-life.project-disks.v1');assert.equal(saved[0].source,'kept Spectrum source');assert.equal(saved[0].machineId,'spectrum');
});
test('Spectrum build may finish after scene failure without losing diagnostics or native export',async()=>{
 const e=await readySpectrum();e.e.startBtn.click();const b=e.builds[0];
 e.failScene(new Error('First render failed'));const program=spectrumProgram();b.resolve({program,diagnostics:[]});
 await until(()=>e.instances.length===1);assert.equal(e.instances[0].status.state,'running');assert.deepEqual([...e.instances[0].args.program],[...program]);
 assert.equal(e.e.webglError.textContent,'Error: First render failed');assert.equal(e.e.binaryBtn.disabled,false);
 assert.equal(e.e.source.value,'ORG $8000\nloop: JP loop');
});
test('default Game Boy fetches only local example and enables real build',async()=>{const e=await ready(false);assert.equal(e.value('controller.dirty'),false);assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.scene.machine,'gameboy');assert.equal(e.e.source.value,'example source');assert.equal(e.e.startBtn.disabled,false);assert.equal(e.requests.length,1);assert.match(String(e.requests[0].url),/examples\/ghost-garden.asm$/);});
test('late default example cannot overwrite user edits',async()=>{const e=environment();edit(e,'my code');respond(e.requests[0]);await flush();assert.equal(e.e.source.value,'my code');});
test('real adapter frame reaches both screens and key codes reach adapter',async()=>{const e=await ready(),a=await start(e);const canvas={width:160,height:144};a.frame(canvas);assert.equal(e.frames.at(-1),canvas);assert.equal(e.draws.at(-1),canvas);e.e.focusBtn.click();e.document.fire('keydown',{code:'KeyZ'});assert.deepEqual(a.keys.at(-1),['KeyZ',true]);e.document.fire('keyup',{code:'KeyZ'});assert.deepEqual(a.keys.at(-1),['KeyZ',false]);});
for(const code of ['ArrowDown','Space'])test(`captured ${code} repeats prevent browser scrolling without duplicate emulator presses`,async()=>{
 const e=await readyC64(),a=await start(e);e.e.focusBtn.click();
 assert.equal(e.document.fire('keydown',{code}).prevented,true);
 assert.equal(e.document.fire('keydown',{code,repeat:true}).prevented,true);
 assert.equal(e.document.fire('keydown',{code,repeat:false}).prevented,true);
 assert.deepEqual(a.keys,[[code,true]]);assert.equal(e.value('held.size'),1);
 assert.equal(e.document.fire('keyup',{code}).prevented,true);
 assert.deepEqual(a.keys,[[code,true],[code,false]]);assert.equal(e.value('held.size'),0);
 assert.equal(e.document.fire('keydown',{code,repeat:true}).prevented,false);
 assert.equal(a.keys.length,2);
});
test('unknown captured keys preserve browser defaults for initial, repeated and release events',async()=>{
 const e=await readyC64(),a=await start(e),forward=a.key.bind(a);e.e.focusBtn.click();
 a.key=(code,down)=>{if(code==='F12'){a.keys.push([code,down]);return false;}return forward(code,down);};
 assert.equal(e.document.fire('keydown',{code:'F12'}).prevented,false);
 assert.equal(e.document.fire('keydown',{code:'F12',repeat:true}).prevented,false);
 assert.equal(e.document.fire('keyup',{code:'F12'}).prevented,false);
 assert.deepEqual(a.keys,[['F12',true]]);assert.equal(e.value('held.size'),0);
});
test('keyboard release and pause release held scrolling keys and stop suppressing their repeats',async()=>{
 const e=await readyC64(),a=await start(e),codes=['ArrowDown','Space'];e.e.focusBtn.click();
 for(const code of codes)e.document.fire('keydown',{code});
 e.e.focusBtn.click();assert.equal(e.value('held.size'),0);assert.equal(e.value('keyboard'),false);
 for(const code of codes)assert.ok(a.keys.some(([key,down])=>key===code&&!down));
 const releasedCalls=a.keys.length;
 for(const code of codes)assert.equal(e.document.fire('keydown',{code,repeat:true}).prevented,false);
 assert.equal(a.keys.length,releasedCalls);
 e.e.focusBtn.click();for(const code of codes)e.document.fire('keydown',{code});
 e.e.pauseBtn.click();assert.equal(a.status.state,'paused');assert.equal(e.value('held.size'),0);
 assert.equal(e.value('keyboard'),false);const pausedCalls=a.keys.length;
 for(const code of codes){assert.equal(e.document.fire('keydown',{code,repeat:true}).prevented,false);assert.equal(a.keys.filter(([key,down])=>key===code&&!down).length,2);}
 assert.equal(a.keys.length,pausedCalls);e.e.pauseBtn.click();assert.equal(a.status.state,'running');
 assert.equal(e.document.fire('keydown',{code:'ArrowDown',repeat:true}).prevented,false);
 e.e.focusBtn.click();assert.equal(e.document.fire('keydown',{code:'ArrowDown'}).prevented,true);
 assert.equal(e.document.fire('keydown',{code:'ArrowDown',repeat:true}).prevented,true);
 assert.equal(a.keys.length,pausedCalls+1);
});
test('cancel retains adapter, frame, camera and keyboard capture',async()=>{const e=await ready(),a=await start(e);e.e.viewBtn.click();e.e.focusBtn.click();a.frame({width:160,height:144});const frame=e.frames.at(-1);e.machine('dos').click();assert.equal(a.stops,0);assert.equal(e.e.switchDialog.open,true);e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(a.stops,0);assert.equal(e.frames.at(-1),frame);assert.equal(e.scene.overview,true);assert.equal(e.value('keyboard'),true);});
test('discard stops active adapter only after confirmation',async()=>{const e=await ready(),a=await start(e);e.machine('dos').click();assert.equal(a.stops,0);e.e.discardSwitch.click();await flush();assert.equal(e.value('controller.current'),'dos');assert.equal(a.stops,1);assert.match(e.e.source.value,/bits 16/);});
test('save failure keeps current runtime and dialog open',async()=>{const e=await ready(),a=await start(e);e.setStorageError(true);e.machine('dos').click();e.e.saveSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(a.stops,0);assert.equal(e.e.switchDialog.open,true);assert.match(e.e.switchError.textContent,/storage is full/);});
test('save and switch keeps machine-tagged source baseline',async()=>{const e=await ready();e.machine('dos').click();e.e.saveSwitch.click();await flush();assert.equal(e.value('controller.current'),'dos');const disk=e.authority('second-life.project-disks.v1')[0];assert.equal(disk.machineId,'gameboy');assert.equal(disk.source,'example source');e.machine('gameboy').click();assert.equal(e.value('controller.dirty'),false);edit(e,'later edits');e.machine('c64').click();e.e.discardSwitch.click();await flush();e.machine('gameboy').click();assert.equal(e.e.source.value,'example source');});
test('edits during build preserve source and label older output',async()=>{const e=await ready();e.e.startBtn.click();edit(e,'new source');e.builds[0].resolve({program:new Uint8Array([1,2]),diagnostics:[]});for(let i=0;i<10&&!e.instances.length;i++)await flush();assert.equal(e.e.source.value,'new source');assert.match(e.e.binaryBtn.textContent,/older source/);assert.equal(e.instances[0].status.state,'running');});
test('switch during compile prevents late output and session creation',async()=>{const e=await ready();e.e.startBtn.click();e.machine('dos').click();e.e.discardSwitch.click();await flush();e.builds[0].resolve({program:new Uint8Array([1,2]),diagnostics:[]});for(let i=0;i<10;i++)await flush();assert.equal(e.instances.length,0);assert.equal(e.value('lastBuild'),null);assert.equal(e.value('controller.current'),'dos');});
test('stop during compile prevents late output',async()=>{const e=await ready();e.e.startBtn.click();e.e.stopBtn.click();e.builds[0].resolve({program:new Uint8Array([1]),diagnostics:[]});for(let i=0;i<10;i++)await flush();assert.equal(e.instances.length,0);assert.equal(e.e.startBtn.disabled,false);});
test('hidden tab releases held keys and pauses',async()=>{const e=await ready(),a=await start(e);e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowLeft'});e.document.hidden=true;e.document.fire('visibilitychange');assert.equal(a.status.state,'paused');assert.deepEqual(a.keys.at(-1),['ArrowLeft',false]);assert.equal(e.value('keyboard'),false);});
test('planned machines never invoke compiler or runtime',async()=>{const e=await ready();e.machine('c64').click();e.e.discardSwitch.click();await flush();e.e.startBtn.click();assert.equal(e.e.startBtn.disabled,true);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.match(e.e.modeNote.textContent,/Planned/);});
test('native DOS starts bundled bytes, never claims editor was compiled',async()=>{const e=await ready();e.machine('dos').click();e.e.discardSwitch.click();await flush();edit(e,'notes only');e.e.nativeRunBtn.click();respond(e.requests.at(-1),[0xcd,0x20],true);for(let i=0;i<10&&!e.instances.length;i++)await flush();assert.equal(e.builds.length,0);assert.deepEqual([...e.instances[0].args.program],[0xcd,0x20]);assert.match(e.e.diagnostics.textContent,/prebuilt/);assert.equal(e.value('lastBuild.sourceSha256'),null);});
test('large valid escaped workspace export imports through the actual file handler',async()=>{
 const e=await ready(false);
 const text=e.value(`serializeProject({...controller.project,version:2,name:'Large backup',source:'\\t'.repeat(32768),files:Array.from({length:24},(_,i)=>({id:'f'+i,path:'x'.repeat(110)+i+'.asm',source:i===0?'\\t'.repeat(32768):i===1?'\\n'.repeat(32768):''})),entryFileId:'f0',activeFileId:'f0'})`);
 const bytes=Buffer.byteLength(text);assert.ok(bytes>200000);assert.ok(bytes<=e.value('MAX_PROJECT_BYTES'));
 e.e.importFile.fire('change',{target:{files:[{size:bytes,text:async()=>text}],value:'backup'}});await flush();
 assert.equal(e.value('controller.project.name'),'Large backup');assert.equal(e.value('controller.project.files.length'),24);assert.equal(e.e.source.value,'\t'.repeat(32768));assert.equal(e.value('controller.dirty'),false);
});
test('oversized source file is rejected before reading and preserves dirty edits',async()=>{
 const e=await ready();edit(e,'keep unsaved source');const before=e.value('serializeProject(controller.project)');let reads=0;
 e.e.importFile.fire('change',{target:{files:[{size:e.value('MAX_PROJECT_BYTES')+1,text:async()=>{reads++;return '{}';}}],value:'oversized'}});await flush();
 assert.equal(reads,0);assert.equal(e.value('serializeProject(controller.project)'),before);assert.equal(e.value('controller.dirty'),true);assert.match(e.e.diskError.textContent,/too large/);
});
test('source document import refuses stale file read',async()=>{const e=await ready();const d=deferred();e.e.importFile.fire('change',{target:{files:[{size:10,text:()=>d.promise}],value:'file'}});edit(e,'kept');d.resolve(e.value('serializeProject(controller.project)'));await flush();assert.equal(e.e.source.value,'kept');assert.match(e.e.diskError.textContent,/changed while/);});
test('native import refuses stale bytes without stopping live runtime',async()=>{const e=await ready(),a=await start(e),d=deferred();e.e.programFile.fire('change',{target:{files:[{name:'TEST.gb',size:32768,arrayBuffer:()=>d.promise}],value:'file'}});edit(e,'kept');d.resolve(new Uint8Array(32768).buffer);for(let i=0;i<10;i++)await flush();assert.equal(a.stops,0);assert.match(e.e.status.textContent,/changed during/);});
test('rapid switch destination follows newest intent',async()=>{const e=await ready();e.machine('dos').click();e.machine('atari').click();e.e.discardSwitch.click();await flush();assert.equal(e.value('controller.current'),'atari');});
test('touch controls hold through pointer lifetime and release on cancel',async()=>{const e=await ready(),a=await start(e);const key=e.document.querySelectorAll('[data-key]')[0];key.fire('pointerdown',{pointerId:1});assert.deepEqual(a.keys.at(-1),['ArrowLeft',true]);key.fire('pointercancel',{pointerId:1});assert.deepEqual(a.keys.at(-1),['ArrowLeft',false]);});
test('page hides cleanly stop runtime',async()=>{const e=await ready(),a=await start(e);e.window.fire('pagehide');await flush();assert.equal(a.stops,1);});
test('native Game Boy import is separate from source build and preserves source baseline',async()=>{const e=await ready();const source=e.e.source.value;e.e.programFile.fire('change',{target:{files:[{name:'IMPORTED.gb',size:32768,arrayBuffer:async()=>new Uint8Array(32768).buffer}],value:'file'}});for(let i=0;i<10;i++)await flush();assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.match(e.e.diagnostics.textContent,/binarySha256/);e.e.nativeRunBtn.click();for(let i=0;i<10&&!e.instances.length;i++)await flush();assert.equal(e.instances[0].args.program.length,32768);assert.equal(e.builds.length,0);assert.equal(e.value('lastBuild.sourceSha256'),null);});
test('invalid imported cartridge keeps the running session',async()=>{const e=await ready(),a=await start(e);e.e.programFile.fire('change',{target:{files:[{name:'BAD.gb',size:5,arrayBuffer:async()=>new Uint8Array(5).buffer}],value:'file'}});for(let i=0;i<10;i++)await flush();assert.equal(a.stops,0);assert.match(e.e.status.textContent,/Invalid cartridge/);});
test('native export refuses mutated bytes after hashing',async()=>{const e=await ready();await start(e);e.value('lastBuild.program[0]=255');e.e.binaryBtn.click();for(let i=0;i<10;i++)await flush();assert.match(e.e.status.textContent,/hash mismatch/);});
test('runtime finishing startup in a hidden tab immediately pauses',async()=>{const e=await ready();e.e.startBtn.click();e.document.hidden=true;e.document.fire('visibilitychange');e.builds[0].resolve({program:new Uint8Array([1]),diagnostics:[]});for(let i=0;i<10&&!e.instances.length;i++)await flush();assert.equal(e.instances[0].status.state,'paused');assert.equal(e.value('keyboard'),false);});
test('navigation during export hash prevents stale download',async()=>{const e=await ready();await start(e);e.e.binaryBtn.click();e.machine('dos').click();e.e.discardSwitch.click();for(let i=0;i<10;i++)await flush();assert.equal(e.document.downloads.length,0);assert.doesNotMatch(e.e.status.textContent,/download started/);});
test('stop during native import teardown supersedes import',async()=>{const e=await ready(),a=await start(e),d=deferred();a.stop=()=>{a.stops++;return d.promise;};e.e.programFile.fire('change',{target:{files:[{name:'NEW.gb',size:32768,arrayBuffer:async()=>new Uint8Array(32768).buffer}],value:'file'}});for(let i=0;i<10&&!a.stops;i++)await flush();assert.equal(a.stops,1);e.e.stopBtn.click();d.resolve();await flush();assert.equal(e.value('nativePrograms.has("gameboy")'),false);assert.notEqual(e.value('lastBuild?.kind'),'imported');});
test('fresh sample is clean, first user edit dirty, discard restores sample',async()=>{const e=await ready(false);assert.equal(e.value('controller.dirty'),false);edit(e,'my changes');assert.equal(e.value('controller.dirty'),true);e.machine('dos').click();e.e.discardSwitch.click();await flush();e.machine('gameboy').click();assert.equal(e.e.source.value,'example source');assert.equal(e.value('controller.dirty'),false);});
test('manual sample load remains dirty and respects replace cancellation',async()=>{const e=await ready(false);e.e.sampleBtn.click();respond(e.requests.at(-1),'manual example');await flush();assert.equal(e.e.source.value,'manual example');assert.equal(e.value('controller.dirty'),true);e.setConfirm(false);e.e.sampleBtn.click();respond(e.requests.at(-1),'rejected example');await flush();assert.equal(e.e.source.value,'manual example');});
test('DOS default source builds via shared browser compiler and exports native bytes',async()=>{const e=await ready(false);e.machine('dos').click();assert.match(e.e.source.value,/bits 16/);assert.equal(e.value('controller.dirty'),false);assert.match(e.e.modeNote.textContent,/NASM/);const a=await start(e);assert.match(e.builds[0].source,/bits 16/);assert.equal(a.args.filename,'PROGRAM.COM');assert.deepEqual([...a.args.program],[1,2,3]);assert.equal(e.value('lastBuild.kind'),'compiled');assert.equal(e.value('lastBuild.sourceSha256.length'),64);});
test('legacy GNU source loads unchanged and cannot be claimed as NASM compilation',async()=>{const e=await ready(false);const legacy='.code16\n.arch i8086\nmov $3, %ax';const p=e.value('JSON.stringify({...controller.project,machineId:"dos",source:".code16\\n.arch i8086\\nmov $3, %ax"})');e.value(`controller.load(${JSON.stringify(p)})`);assert.equal(e.e.source.value,legacy);assert.equal(e.value('controller.dirty'),false);assert.match(e.e.modeNote.textContent,/legacy GNU AS/);assert.equal(e.e.startBtn.disabled,true);e.e.startBtn.click();assert.equal(e.builds.length,0);assert.match(e.e.diagnostics.textContent,/cannot compile/);assert.equal(e.e.sampleBtn.textContent,'Load NASM example');e.setConfirm(false);e.e.sampleBtn.click();respond(e.requests.at(-1),'bits 16\nint 0x20');await flush();assert.equal(e.e.source.value,legacy);e.setConfirm(true);e.e.sampleBtn.click();respond(e.requests.at(-1),'bits 16\nint 0x20');await flush();assert.equal(e.e.source.value,'bits 16\nint 0x20');assert.equal(e.value('controller.dirty'),true);assert.equal(e.e.startBtn.disabled,false);});

async function readyC64() {
 const e=await ready(false,{c64Ready:true});e.machine('c64').click();
 respond(e.requests.at(-1),'.segment "CODE"\nstart: sei');await flush();
 assert.equal(e.value('controller.dirty'),false);return e;
}
const c64Program=()=>new Uint8Array([1,8,11,8,10,0,158,50,48,54,49,0,0,0,120,76,13,8]);
test('C64 stays planned with no build or native import until the readiness gate passes',async()=>{
 const e=await ready(false,{c64Ready:false});e.machine('c64').click();
 assert.equal(e.e.startBtn.disabled,true);assert.equal(e.e.nativeImport.hidden,true);assert.match(e.e.modeNote.textContent,/Planned/);assert.match(e.e.c64Availability.textContent,/gated/);
 assert.equal(e.requests.length,1);assert.match(e.e.source.value,/project notes/);
 e.e.startBtn.click();assert.equal(e.builds.length,0);e.e.programFile.fire('change',{target:{files:[{name:'GATED.prg',size:18,arrayBuffer:async()=>c64Program().buffer}],value:'file'}});
 await flush();assert.match(e.e.status.textContent,/planned machine/);assert.equal(e.instances.length,0);
});
test('C64 first visit initializes clean source and preserves old notes and intentional empty imports',async()=>{
 const e=await readyC64();assert.equal(e.requests.length,2);assert.match(String(e.requests[1].url),/examples\/firefly-field.asm$/);
 e.machine('dos').click();e.machine('c64').click();assert.equal(e.requests.length,2);assert.equal(e.value('controller.dirty'),false);
 for(const source of ['', 'Commodore 64 project notes\n\nMy original notes', 'Old C64 source: lda #1']){
  const loaded=await ready(false,{c64Ready:true});loaded.value(`controller.load({...controller.project,machineId:"c64",source:${JSON.stringify(source)},name:"Preserved C64"})`);
  assert.equal(loaded.e.source.value,source);assert.equal(loaded.requests.length,1);loaded.machine('dos').click();loaded.machine('c64').click();
  assert.equal(loaded.e.source.value,source);assert.equal(loaded.requests.length,1);assert.equal(loaded.value('controller.dirty'),false);
 }
});
test('C64 builds exact source through shared compiler and exports verified PRG hashes',async()=>{
 const e=await readyC64();assert.match(e.e.c64Availability.textContent,/replacement MEGA65 Open ROMs/);assert.equal(e.e.programFile.accept,'.prg');assert.equal(e.e.sampleBtn.textContent,'Load ca65 example');
 assert.match(e.e.modeNote.textContent,/64 KiB/);assert.match(e.e.modeNote.textContent,/SYS2061/);assert.match(e.e.modeNote.textContent,/joystick ports 1\/2/);
 assert.equal(e.e.flatScreen.width,392);assert.equal(e.e.flatScreen.height,272);assert.equal(e.e.flatScreen.style.aspectRatio,'392 / 272');
 assert.equal(e.e.nativeRunBtn.disabled,true);assert.equal(e.e.nativeRunBtn.textContent,'Import .PRG to run');
 e.e.startBtn.click();const program=c64Program();e.builds[0].resolve({program,diagnostics:['assembled'],compilerVersion:'ca65 test'});
 for(let i=0;i<10&&!e.instances.length;i++)await flush();const a=e.instances[0];assert.equal(a.args.filename,'PROGRAM.PRG');
 assert.deepEqual([...a.args.program],[...program]);assert.equal(e.builds[0].source,e.e.source.value);
 const detail=JSON.parse(e.e.diagnostics.textContent);assert.equal(detail.machineId,'c64');assert.equal(detail.nativeFormat,'.PRG');
 assert.equal(detail.kind,'compiled');assert.equal(detail.sourceSha256.length,64);assert.equal(detail.binarySha256.length,64);
 assert.equal(detail.compilerVersion,'ca65 test');assert.equal(e.e.binaryBtn.textContent,'Export .PRG');
 e.e.binaryBtn.click();for(let i=0;i<10;i++)await flush();assert.equal(e.document.downloads.at(-1).download,'PROGRAM.PRG');
});
test('C64 native import is separate from source, validates first and preserves native filename',async()=>{
 const e=await readyC64(),source=e.e.source.value,program=c64Program();
 e.e.programFile.fire('change',{target:{files:[{name:'FIREFLY.prg',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});
 for(let i=0;i<10;i++)await flush();assert.equal(e.validatedC64.length,1);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
 assert.equal(e.e.source.value,source);assert.equal(e.value('controller.dirty'),false);assert.equal(e.value('lastBuild.sourceSha256'),null);
 e.e.nativeRunBtn.click();for(let i=0;i<10&&!e.instances.length;i++)await flush();assert.equal(e.instances[0].args.filename,'FIREFLY.prg');
 assert.deepEqual([...e.instances[0].args.program],[...program]);assert.equal(e.builds.length,0);
 e.e.binaryBtn.click();for(let i=0;i<10;i++)await flush();assert.equal(e.document.downloads.at(-1).download,'FIREFLY.prg');
});
test('C64 firmware boot and sound/input controls keep edited source and native originals separate',async()=>{
 const e=await readyC64(),program=c64Program();edit(e,'my C64 source');
 e.e.programFile.fire('change',{target:{files:[{name:'OWN.prg',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});await until(()=>e.value('lastBuild?.kind')==='imported');
 const original=e.value('lastBuild');assert.equal(e.e.c64Options.hidden,false);assert.equal(e.e.c64InputMode.value,'joystick');
 e.e.c64InputMode.value='keyboard';e.e.c64InputMode.fire('change');assert.equal(e.e.c64JoystickPort.disabled,true);
 e.e.c64Boot.click();e.e.c64Boot.click();await until(()=>e.instances.length===1&&!e.value('starting'));
 const a=e.instances[0];assert.equal(a.args.program,undefined);assert.equal(a.args.filename,undefined);assert.equal(a.args.inputMode,'keyboard');assert.equal(e.builds.length,0);
 assert.equal(e.value('lastBuild'),original);assert.equal(e.e.source.value,'my C64 source');assert.equal(e.value('controller.dirty'),true);assert.equal(e.storage.size,0);
 e.e.c64Mute.click();await flush();assert.equal(a.status.muted,false);assert.equal(e.e.c64Mute.textContent,'Mute SID');assert.match(e.e.liveNote.children.at(-1).textContent,/SID enabled/);
 e.e.focusBtn.click();e.document.fire('keydown',{code:'Space'});e.e.c64InputMode.value='joystick';e.e.c64InputMode.fire('change');assert.equal(a.status.inputMode,'joystick');assert.equal(e.value('held.size'),0);assert.equal(e.value('keyboard'),false);
 e.e.c64JoystickPort.value='1';e.e.c64JoystickPort.fire('change');assert.equal(a.status.joystickPort,1);
 e.document.hidden=true;e.document.fire('visibilitychange');assert.equal(a.status.state,'paused');assert.equal(e.e.c64Mute.disabled,true);
 e.e.stopBtn.click();await until(()=>!e.value('adapter'));assert.equal(e.value('lastBuild'),original);assert.equal(e.e.source.value,'my C64 source');
 e.e.binaryBtn.click();await until(()=>e.document.downloads.at(-1)?.download==='OWN.prg');assert.equal(e.document.downloads.at(-1).download,'OWN.prg');
});
test('C64 startup rejects option changes and cancelled machine switches keep the runtime',async()=>{
 const e=await readyC64();edit(e,'unsaved C64 source');e.e.startBtn.click();assert.equal(e.e.c64InputMode.disabled,true);
 e.e.c64InputMode.value='keyboard';e.e.c64InputMode.fire('change');assert.equal(e.e.c64InputMode.value,'joystick');
 e.e.c64JoystickPort.value='1';e.e.c64JoystickPort.fire('change');assert.equal(e.e.c64JoystickPort.value,'2');
 e.builds[0].resolve({program:c64Program(),diagnostics:[]});await until(()=>e.instances.length===1&&!e.value('starting'));const a=e.instances[0];
 e.machine('dos').click();e.e.cancelSwitch.click();await flush();assert.equal(a.stops,0);assert.equal(e.value('controller.current'),'c64');
 e.machine('dos').click();e.e.discardSwitch.click();await flush();assert.equal(a.stops,1);assert.equal(e.e.c64Options.hidden,true);
});
test('C64 wrong extension, oversized and invalid PRG imports leave live session intact',async()=>{
 const e=await readyC64(),a=await start(e),output=e.value('lastBuild');let reads=0;
 for(const [name,size,program] of [['WRONG.nes',18,c64Program()],['BIG.prg',65539,c64Program()],['SHORT.prg',2,c64Program()],['BAD.prg',4,Uint8Array.of(255,255,1,2)]]){
  e.e.programFile.fire('change',{target:{files:[{name,size,arrayBuffer:async()=>{reads++;return program.buffer;}}],value:'file'}});
  for(let i=0;i<10;i++)await flush();assert.equal(a.stops,0);assert.equal(e.value('lastBuild'),output);
 }
 assert.equal(reads,1);assert.equal(e.validatedC64.length,1);assert.match(e.e.status.textContent,/wraps/);
});
test('C64 native import accepts non-SYS payloads and full bounded RAM independently of compiler output',async()=>{
 const e=await readyC64(),native=Uint8Array.of(0,0xc0,0x60);
 e.e.programFile.fire('change',{target:{files:[{name:'NATIVE.prg',size:native.length,arrayBuffer:async()=>native.buffer}],value:'file'}});
 await until(()=>e.value('lastBuild?.filename')==='NATIVE.prg');assert.equal(e.value('lastBuild.program.length'),3);
 const max=new Uint8Array(65538);
 e.e.programFile.fire('change',{target:{files:[{name:'MAX.prg',size:max.length,arrayBuffer:async()=>max.buffer}],value:'file'}});
 await until(()=>e.value('lastBuild?.filename')==='MAX.prg');assert.equal(e.value('lastBuild.program.length'),65538);
});
test('C64 controls use joystick fire and Return labels, release on hidden page, pause and focus loss',async()=>{
 const e=await readyC64(),a=await start(e),keys=e.document.querySelectorAll('[data-key]');
 for(const code of ['KeyZ','KeyX','ShiftRight'])assert.equal(keys.find(k=>k.dataset.key===code).hidden,true);
 assert.equal(keys.find(k=>k.dataset.key==='Space').hidden,false);assert.equal(keys.find(k=>k.dataset.key==='Space').textContent,'Fire / Space');
 assert.equal(keys.find(k=>k.dataset.key==='Enter').textContent,'Return / Enter');
 e.e.focusBtn.click();for(const code of ['ArrowLeft','Space','KeyA','Enter'])e.document.fire('keydown',{code});
 assert.equal(e.value('held.size'),4);e.document.hidden=true;e.document.fire('visibilitychange');assert.equal(a.status.state,'paused');assert.equal(e.value('held.size'),0);
 for(const code of ['ArrowLeft','Space','KeyA','Enter'])assert.ok(a.keys.some(([c,d])=>c===code&&!d));
 e.document.hidden=false;e.e.pauseBtn.click();const fire=keys.find(k=>k.dataset.key==='Space');fire.fire('pointerdown',{pointerId:9});fire.fire('pointercancel',{pointerId:9});
 assert.deepEqual(a.keys.at(-1),['Space',false]);e.e.focusBtn.click();e.document.fire('keydown',{code:'Space'});e.e.source.focus();assert.equal(e.value('held.size'),0);
});
test('C64 save/load/switch preserves source and cancelled switch preserves live frame',async()=>{
 const e=await readyC64();edit(e,'saved C64 source');e.e.projectName.value='Firefly field';e.e.projectName.fire('change');e.e.saveBtn.click();await flush();
 const saved=e.authority('second-life.project-disks.v1')[0];assert.equal(saved.machineId,'c64');assert.equal(saved.version,1);
 const a=await start(e),frame={width:392,height:272};a.frame(frame);edit(e,'unsaved C64 source');e.e.focusBtn.click();e.machine('dos').click();
 assert.equal(a.stops,0);e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'c64');assert.equal(e.value('keyboard'),true);
 assert.equal(e.frames.at(-1),frame);e.machine('dos').click();e.e.discardSwitch.click();await flush();assert.equal(a.stops,1);
 const frames=e.frames.length;a.frame(frame);assert.equal(e.frames.length,frames);assert.equal(e.e.flatScreen.width,640);
 e.e.importFile.fire('change',{target:{files:[{size:200,text:async()=>JSON.stringify(saved)}],value:'file'}});await flush();
 assert.equal(e.e.source.value,'saved C64 source');assert.equal(e.value('controller.dirty'),false);assert.equal(e.value('controller.current'),'c64');
});

async function c64StateFixture(e) { return e.value("encodeC64State(new Uint8Array(500),{version:1,frames:12,inputMode:'keyboard',joystickPort:1,coreHash:new Uint8Array(32),firmwareHash:new Uint8Array(32)})"); }
test('C64 incompatible state preflight keeps original unsaved runtime and successful restore adopts paused candidate',async()=>{
 const e=await readyC64();edit(e,'keep unsaved C64 source');const original=await start(e),output=e.value('lastBuild'),bytes=await c64StateFixture(e);
 e.setC64StateStartError('C64 state requires the same firmware files used when it was saved.');
 e.e.c64StateFile.fire('change',{target:{files:[{name:'incompatible.slc64',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
 await until(()=>e.e.status.textContent.includes('same firmware'));
 assert.equal(original.stops,0);assert.equal(e.value('adapter'),original);assert.equal(e.value('lastBuild'),output);assert.equal(e.e.source.value,'keep unsaved C64 source');assert.equal(e.instances.at(-1).stops,1);
 e.setC64StateStartError(null);
 e.e.c64StateFile.fire('change',{target:{files:[{name:'valid.slc64',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
 await until(()=>e.e.status.textContent.includes('state restored'));
 assert.equal(original.stops,1);assert.equal(e.instances.length,3,'candidate is adopted, not booted a second time');assert.equal(e.value('adapter'),e.instances[2]);assert.equal(e.instances[2].status.state,'paused');assert.equal(e.value('lastBuild'),output);assert.equal(e.e.source.value,'keep unsaved C64 source');
});
test('C64 state candidate finishing after a machine change cannot replace the newer runtime',async()=>{
 const e=await readyC64(),bytes=await c64StateFixture(e),gate=deferred();e.setC64StateStartGate(gate);
 e.e.c64StateFile.fire('change',{target:{files:[{name:'late.slc64',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
 await until(()=>e.instances.length===1);const candidate=e.instances[0];e.machine('dos').click();await flush();gate.resolve();
 await until(()=>candidate.stops===1);assert.equal(e.value('controller.current'),'dos');assert.equal(e.value('adapter'),null);
});
test('C64 stopped or switched builds cannot publish late output and signal aborts',async()=>{
 for(const action of ['stop','switch']){
  const e=await readyC64();e.e.startBtn.click();const build=e.builds[0];
  if(action==='stop')e.e.stopBtn.click();else e.machine('dos').click();await flush();assert.equal(build.options.signal.aborted,true);
  build.resolve({program:c64Program(),diagnostics:[]});for(let i=0;i<10;i++)await flush();
  assert.equal(e.instances.length,0);assert.equal(e.value('lastBuild'),null);
 }
});
test('C64 stop cancels pending native file read before it can replace output',async()=>{
 const e=await readyC64(),a=await start(e),d=deferred(),output=e.value('lastBuild');
 e.e.programFile.fire('change',{target:{files:[{name:'LATE.prg',size:18,arrayBuffer:()=>d.promise}],value:'file'}});e.e.stopBtn.click();
 d.resolve(c64Program().buffer);for(let i=0;i<10;i++)await flush();assert.equal(a.stops,1);assert.equal(e.value('lastBuild'),output);
 assert.equal(e.value('nativePrograms.has("c64")'),false);assert.match(e.e.status.textContent,/changed during import/);
});
test('superseded C64 file reads cannot overwrite the newest import or its status',async()=>{
 const e=await readyC64(),old=deferred(),program=c64Program();
 // Await the actual asynchronous handlers, including WebCrypto and teardown.
 // A fixed count of flushes can finish before a legitimate digest resolves.
 const importNative=target=>e.e.programFile.listeners.change[0]({target});
 const older=importNative({files:[{name:'OLD.prg',size:program.length,arrayBuffer:()=>old.promise}],value:'old'});
 const newer=importNative({files:[{name:'NEW.prg',size:program.length,arrayBuffer:async()=>program.buffer}],value:'new'});
 await newer;assert.equal(e.value('lastBuild.filename'),'NEW.prg');const status=e.e.status.textContent;
 old.resolve(program.buffer);await older;assert.equal(e.value('lastBuild.filename'),'NEW.prg');assert.equal(e.e.status.textContent,status);
});
test('C64 example replacement respects cancellation and asynchronous source edits',async()=>{
 const e=await readyC64(),source=e.e.source.value;e.setConfirm(false);e.e.sampleBtn.click();respond(e.requests.at(-1),'replacement');await flush();assert.equal(e.e.source.value,source);
 e.setConfirm(true);e.e.sampleBtn.click();edit(e,'kept source');respond(e.requests.at(-1),'late sample');await flush();assert.equal(e.e.source.value,'kept source');
});

async function readyNes() {
 const e=await ready(false,{nesReady:true});e.machine('nes').click();
 respond(e.requests.at(-1),'.segment "CODE"\nreset: sei');await flush();
 assert.equal(e.value('controller.dirty'),false);e.value("controller.edit({name:'Lantern'})");return e;
}
const nesProgram=()=>{const p=new Uint8Array(40976);p.set([78,69,83,26,2,1]);return p;};
test('NES remains planned and cannot build or import until readiness gate is enabled',async()=>{
 const e=await ready(false,{nesReady:false});e.machine('nes').click();
 assert.equal(e.scene.machine,'nes');assert.equal(e.e.startBtn.disabled,true);assert.equal(e.e.nativeImport.hidden,true);
 assert.match(e.e.machineInfo.textContent,/Planned/);assert.match(e.e.modeNote.textContent,/Planned/);
 e.e.startBtn.click();assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
 e.e.programFile.fire('change',{target:{files:[{name:'PENDING.nes',size:40976,arrayBuffer:async()=>nesProgram().buffer}],value:'file'}});
 await flush();assert.match(e.e.status.textContent,/planned machine/);assert.equal(e.value('lastBuild'),null);
});
test('validated NES loads ca65 sample, compiles and exports explicit native NES bytes',async()=>{
 const e=await readyNes();assert.equal(e.value('controller.current'),'nes');
 assert.equal(e.e.programFile.accept,'.nes');assert.equal(e.e.sampleBtn.textContent,'Load ca65 example');
 assert.match(String(e.requests.at(-1).url),/examples\/lantern-patrol.asm$/);
 assert.match(e.e.modeNote.textContent,/ca65.*ld65/);assert.match(e.e.modeNote.textContent,/NTSC iNES mapper 0/);
 assert.equal(e.e.flatScreen.width,256);assert.equal(e.e.flatScreen.height,240);assert.equal(e.e.flatScreen.style.aspectRatio,'256 / 240');
 assert.equal(e.e.nativeRunBtn.disabled,true);assert.equal(e.e.nativeRunBtn.textContent,'Import .NES to run');
 const a=await start(e);assert.match(e.builds[0].source,/reset: sei/);assert.equal(a.args.filename,'PROGRAM.NES');
 assert.equal(e.value('lastBuild.kind'),'compiled');assert.equal(e.value('lastBuild.sourceSha256.length'),64);
 const detail=JSON.parse(e.e.diagnostics.textContent);assert.equal(detail.machineId,'nes');assert.equal(detail.nativeFormat,'.NES');
 assert.equal(e.e.binaryBtn.textContent,'Export .NES');e.e.binaryBtn.click();for(let i=0;i<10;i++)await flush();
 assert.equal(e.document.downloads.at(-1).download,'PROGRAM.NES');assert.match(e.e.status.textContent,/Verified native download/);
});
test('NES frames, keyboard and touch map to adapter and release on pause and focus loss',async()=>{
 const e=await readyNes(),a=await start(e),canvas={width:256,height:240};a.frame(canvas);
 assert.equal(e.frames.at(-1),canvas);assert.equal(e.draws.at(-1),canvas);assert.equal(e.e.flatScreen.style.aspectRatio,'256 / 240');
 const keys=e.document.querySelectorAll('[data-key]');
 for(const code of ['KeyZ','KeyX','ShiftRight'])assert.equal(keys.find(k=>k.dataset.key===code).hidden,false);
 assert.equal(keys.find(k=>k.dataset.key==='Space').hidden,true);
 e.e.focusBtn.click();for(const code of ['KeyZ','KeyX','Enter','ShiftRight','ArrowLeft'])e.document.fire('keydown',{code});
 assert.equal(e.value('held.size'),5);e.e.pauseBtn.click();assert.equal(a.status.state,'paused');assert.equal(e.value('held.size'),0);
 for(const code of ['KeyZ','KeyX','Enter','ShiftRight','ArrowLeft'])assert.ok(a.keys.some(([c,d])=>c===code && !d));
 e.e.pauseBtn.click();const button=keys.find(k=>k.dataset.key==='KeyZ');button.fire('pointerdown',{pointerId:4});
 assert.deepEqual(a.keys.at(-1),['KeyZ',true]);button.fire('lostpointercapture',{pointerId:4});assert.deepEqual(a.keys.at(-1),['KeyZ',false]);
 e.e.focusBtn.click();e.document.fire('keydown',{code:'KeyX'});e.e.source.focus();assert.deepEqual(a.keys.at(-1),['KeyX',false]);
});
test('NES source save and import preserves machine identity without changing legacy schema',async()=>{
 const e=await readyNes();e.e.projectName.value='Lantern Patrol';e.e.projectName.fire('change');e.e.saveBtn.click();await flush();
 const saved=e.authority('second-life.project-disks.v1')[0];assert.equal(saved.machineId,'nes');assert.equal(saved.version,1);
 assert.equal(e.value('controller.dirty'),false);e.machine('dos').click();
 e.e.importFile.fire('change',{target:{files:[{size:200,text:async()=>JSON.stringify(saved)}],value:'file'}});await flush();
 assert.equal(e.value('controller.current'),'nes');assert.equal(e.e.source.value,saved.source);assert.equal(e.value('controller.dirty'),false);
});
test('NES native import runs separately from editor, validates first and exports original filename',async()=>{
 const e=await readyNes(),source=e.e.source.value,program=nesProgram();
 e.e.programFile.fire('change',{target:{files:[{name:'MY-GAME.nes',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});
 for(let i=0;i<10;i++)await flush();assert.equal(e.validatedNes.length,1);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
 assert.equal(e.e.source.value,source);assert.equal(e.value('lastBuild.sourceSha256'),null);assert.equal(e.value('lastBuild.kind'),'imported');
 assert.equal(JSON.parse(e.e.diagnostics.textContent).nativeFormat,'.NES');e.e.nativeRunBtn.click();
 for(let i=0;i<10&&!e.instances.length;i++)await flush();assert.equal(e.instances[0].args.filename,'PROGRAM.NES');
 assert.equal(e.instances[0].args.program.length,40976);assert.equal(e.builds.length,0);
 e.e.binaryBtn.click();for(let i=0;i<10;i++)await flush();assert.equal(e.document.downloads.at(-1).download,'MY-GAME.nes');
});
for(const [mapper,prg,chr] of [[1,16,16],[2,16,0],[3,2,4],[4,32,32],[7,16,0]])test(`NES mapper ${mapper} imports through actual validation and source-independent runtime`,async()=>{
 const e=await readyNes(),source=e.e.source.value,program=new Uint8Array(16+prg*16384+chr*8192);
 program.set([78,69,83,26,prg,chr,mapper<<4]);
 // Import hashes asynchronously before validation; fixed flush counts are not
 // completion signals. Hold one real digest to exercise this ordering explicitly.
 let digestGate;if(mapper===1){digestGate=deferred();const real=e.ctx.crypto;e.ctx.crypto={subtle:{digest:async(...args)=>{await digestGate.promise;return real.subtle.digest(...args);}}};}
 e.e.programFile.fire('change',{target:{files:[{name:'BANKED.nes',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});
 if(digestGate){for(let i=0;i<10;i++)await flush();assert.equal(e.validatedNes.length,0);digestGate.resolve();}
 await until(()=>e.value('lastBuild?.kind')==='imported'&&e.value('lastBuild?.filename')==='BANKED.nes');assert.equal(e.validatedNes.length,1);assert.equal(e.e.source.value,source);assert.equal(e.builds.length,0);
 assert.equal(e.value('lastBuild.kind'),'imported');e.e.nativeRunBtn.click();
 await until(()=>e.instances.length===1&&e.instances[0].status.state==='running');assert.equal(e.instances[0].args.program.length,program.length);
 assert.deepEqual([...e.instances[0].args.program],[...program]);
});
test('invalid or mismatched NES import leaves live session and previous output intact',async()=>{
 const e=await readyNes(),a=await start(e);const output=e.value('lastBuild');
 for(const [name,program] of [['WRONG.gb',nesProgram()],['BAD.nes',new Uint8Array(40976)]]){
  e.e.programFile.fire('change',{target:{files:[{name,size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});
  for(let i=0;i<10;i++)await flush();assert.equal(a.stops,0);assert.equal(e.value('lastBuild'),output);
 }
 assert.equal(e.validatedNes.length,1);assert.match(e.e.status.textContent,/Invalid NES cartridge signature/);
});
test('NES build and frame callbacks cannot survive confirmed machine switch',async()=>{
 const e=await readyNes();e.e.startBtn.click();e.machine('gameboy').click();e.e.discardSwitch.click();await flush();
 e.builds[0].resolve({program:nesProgram(),diagnostics:[]});for(let i=0;i<10;i++)await flush();
 assert.equal(e.instances.length,0);assert.equal(e.value('lastBuild'),null);assert.equal(e.scene.machine,'gameboy');
 e.machine('nes').click();e.e.sampleBtn.click();respond(e.requests.at(-1),'reset: sei');await flush();
 const a=await start(e);a.frame({width:256,height:240});const frames=e.frames.length;e.machine('dos').click();e.e.discardSwitch.click();await flush();
 a.frame({width:256,height:240});assert.equal(e.frames.length,frames);assert.equal(a.stops,1);
 assert.equal(e.e.flatScreen.width,640);assert.equal(e.e.flatScreen.height,400);assert.equal(e.e.flatScreen.style.aspectRatio,'640 / 400');
});
test('first NES selection initializes a clean example but never replaces a loaded empty project',async()=>{
 const e=await ready(false,{nesReady:true});e.machine('nes').click();assert.equal(e.requests.length,2);
 respond(e.requests[1],'reset: sei');await flush();assert.equal(e.e.source.value,'reset: sei');assert.equal(e.value('controller.dirty'),false);
 e.machine('gameboy').click();e.machine('nes').click();assert.equal(e.requests.length,2);assert.equal(e.value('controller.dirty'),false);
 const loaded=await ready(false,{nesReady:true});loaded.value('controller.load({...controller.project,machineId:"nes",source:"",name:"Intentionally empty"})');
 assert.equal(loaded.e.source.value,'');assert.equal(loaded.requests.length,1);loaded.machine('gameboy').click();loaded.machine('nes').click();
 assert.equal(loaded.requests.length,1);assert.equal(loaded.e.source.value,'');
});
test('NES imports above the shared banked-ROM size limit are rejected before reading or hashing',async()=>{
 const e=await readyNes();let reads=0;e.e.programFile.fire('change',{target:{files:[{name:'TOO-LARGE.nes',size:e.value('NES_MAX_ROM_BYTES')+1,arrayBuffer:async()=>{reads++;return nesProgram().buffer;}}],value:'file'}});
 await flush();assert.equal(reads,0);assert.equal(e.validatedNes.length,0);assert.match(e.e.status.textContent,/size limit/);
});
test('NES sample fetch cannot overwrite an intervening edit or another machine',async()=>{
 const e=await ready(false,{nesReady:true});e.machine('nes').click();e.e.sampleBtn.click();const request=e.requests.at(-1);
 edit(e,'kept NES source');respond(request,'late sample');await flush();assert.equal(e.e.source.value,'kept NES source');
 e.e.sampleBtn.click();const next=e.requests.at(-1);e.machine('gameboy').click();e.e.discardSwitch.click();await flush();
 respond(next,'wrong-machine sample');await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,'example source');
});

async function until(check) { for(let i=0;i<200&&!check();i++)await flush();assert.ok(check(),'asynchronous room operation finished'); }
async function readyAtari() {
 const e=await ready(false);e.machine('atari2600').click();respond(e.requests.at(-1),'.segment "CODE"\nReset: sei');await flush();return e;
}
const atariProgram=()=>{const b=new Uint8Array(4096);b.set([0,240,0,240,0,240],4090);return b;};
test('Atari 2600 is separate from Atari 800 and correctly gates source/run/import',async()=>{
 const e=await ready(false,{atariReady:false});e.machine('atari2600').click();assert.equal(e.e.startBtn.disabled,true);assert.equal(e.e.nativeImport.hidden,true);e.e.startBtn.click();assert.equal(e.builds.length,0);
 const a=await readyAtari();assert.equal(a.value('controller.dirty'),false);assert.equal(a.e.programFile.accept,'.a26');assert.match(a.e.modeNote.textContent,/4 KiB/);assert.match(String(a.requests.at(-1).url),/signal-garden.asm$/);a.machine('atari').click();assert.equal(a.e.startBtn.disabled,false);assert.match(a.e.modeNote.textContent,/Genuine Atari800 7.2.1/);assert.equal(a.e.programFile.accept,'.xex,.atr');
});
test('Atari 2600 builds unchanged source, exports native format, preserves 4:3 display and releases controls',async()=>{
 const e=await readyAtari();const source=e.e.source.value;e.e.startBtn.click();e.builds[0].resolve({program:atariProgram(),diagnostics:[]});await flush();await flush();
 await until(()=>e.instances.at(-1)?.status.state==='running');const a=e.instances.at(-1);assert.equal(a.status.state,'running');assert.equal(e.builds[0].source,source);assert.equal(a.args.filename,'PROGRAM.A26');assert.equal(e.value('lastBuild.program.length'),4096);
 a.frame({width:160,height:192});assert.equal(e.e.flatScreen.style.aspectRatio,'4 / 3');assert.equal(e.frames.length,1);e.e.focusBtn.click();e.document.fire('keydown',{code:'Space'});assert.deepEqual(a.keys.at(-1),['Space',true]);e.document.hidden=true;e.document.fire('visibilitychange');assert.deepEqual(a.keys.at(-1),['Space',false]);assert.equal(a.status.state,'paused');
 e.e.saveBtn.click();await flush();const stored=e.authority('second-life.project-disks.v1')[0];assert.equal(stored.machineId,'atari2600');assert.equal(stored.source,source);
});
test('Atari 2600 native import validates before stop and exports exact original bytes',async()=>{
 const e=await readyAtari(),a=await start(e),source=e.e.source.value;
 e.e.programFile.fire('change',{target:{files:[{name:'bad.a26',size:4096,arrayBuffer:async()=>new Uint8Array(4096).buffer}],value:'file'}});await until(()=>/vectors/.test(e.e.status.textContent));assert.equal(a.stops,0);assert.match(e.e.status.textContent,/vectors/);
 let read=false;e.e.programFile.fire('change',{target:{files:[{name:'large.a26',size:32769,arrayBuffer:async()=>{read=true;return new ArrayBuffer(32769);}}],value:'file'}});await flush();assert.equal(read,false);assert.equal(a.stops,0);
 const bytes=atariProgram();e.e.programFile.fire('change',{target:{files:[{name:'garden.a26',size:4096,arrayBuffer:async()=>bytes.buffer}],value:'file'}});await until(()=>a.stops===1&&!e.e.nativeRunBtn.disabled);assert.equal(a.stops,1);assert.equal(e.e.source.value,source);e.e.nativeRunBtn.click();await until(()=>e.value('lastBuild?.kind')==='imported'&&e.instances.at(-1)?.status.state==='running');assert.equal(e.value('lastBuild.kind'),'imported');assert.equal(e.value('lastBuild.filename'),'garden.a26');assert.deepEqual([...e.value('lastBuild.program')],[...bytes]);
});
test('Atari banked import requires a selected board and keeps it bound to the imported bytes',async()=>{
 const e=await readyAtari(),source=e.e.source.value,bytes=new Uint8Array(8192);bytes.set(atariProgram());bytes.set(atariProgram(),4096);
 const choose=()=>e.e.programFile.fire('change',{target:{files:[{name:'banked.a26',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
 choose();await until(()=>/Select F8/.test(e.e.status.textContent));assert.equal(e.value("nativePrograms.has('atari2600')"),false);
 e.e.atari2600Board.value='f8';e.e.atari2600Board.fire('change');choose();await until(()=>e.value("nativePrograms.has('atari2600')"));
 assert.equal(e.value("nativePrograms.get('atari2600').board"),'f8');assert.equal(e.e.source.value,source);
 e.e.atari2600Board.value='f4';e.e.atari2600Board.fire('change');e.e.nativeRunBtn.click();await until(()=>e.instances.at(-1)?.status.state==='running');
 const adapter=e.instances.at(-1);assert.equal(adapter.args.board,'f8');assert.deepEqual([...adapter.args.program],[...bytes]);assert.equal(e.e.atari2600Board.disabled,true);
 e.e.atari2600Board.value='f6';e.e.atari2600Board.fire('change');assert.equal(e.e.atari2600Board.value,'f4','active native session cannot change selection');
 e.e.stopBtn.click();await until(()=>!e.e.startBtn.disabled);await start(e);assert.equal(e.instances.at(-1).args.board,'4k','source builds ignore import board');
});
test('Atari board selection invalidates an in-flight file read without replacing the prior cartridge',async()=>{
 const e=await readyAtari(),gate=deferred(),bytes=atariProgram();
 e.e.programFile.fire('change',{target:{files:[{name:'original.a26',size:4096,arrayBuffer:async()=>bytes.buffer}],value:'file'}});await until(()=>e.value("nativePrograms.has('atari2600')"));
 e.e.atari2600Board.value='f8';e.e.atari2600Board.fire('change');
 e.e.programFile.fire('change',{target:{files:[{name:'late.a26',size:8192,arrayBuffer:()=>gate.promise}],value:'file'}});
 e.e.programFile.value='late.a26';e.e.atari2600Board.value='f4';e.e.atari2600Board.fire('change');assert.equal(e.e.programFile.value,'','same file can be selected again after cancellation');const late=new Uint8Array(8192);late.set(bytes,4096);gate.resolve(late.buffer);await flush();await flush();
 assert.equal(e.value("nativePrograms.get('atari2600').filename"),'original.a26');assert.equal(e.value("nativePrograms.get('atari2600').board"),'4k');
});
test('Atari exact board-size validation preserves a running cartridge and rejects unsupported board input',async()=>{
 const e=await readyAtari();e.e.atari2600Board.value='f4';e.e.atari2600Board.fire('change');const adapter=await start(e);
 const bytes=new Uint8Array(8192);bytes.set(atariProgram(),4096);
 e.e.programFile.fire('change',{target:{files:[{name:'wrong.a26',size:8192,arrayBuffer:async()=>bytes.buffer}],value:'file'}});await until(()=>/exactly 32768/.test(e.e.status.textContent));assert.equal(adapter.stops,0);
 e.e.stopBtn.click();await until(()=>!e.e.startBtn.disabled);e.e.atari2600Board.value='f8sc';e.e.atari2600Board.fire('change');assert.equal(e.e.atari2600Board.value,'f4');
});
for(const [board,size] of Object.entries({'2k':2048,'4k':4096,f8:8192,f6:16384,f4:32768}))test(`Atari ${board.toUpperCase()} native metadata and byte-exact export survive machine switching`,async()=>{
 const e=await readyAtari(),source=e.e.source.value,bytes=new Uint8Array(size);
 for(let i=0;i<size;i++)bytes[i]=(i*13+7)&255;bytes.set([0,0xf0],size-4);
 e.e.atari2600Board.value=size<=4096?'auto':board;e.e.atari2600Board.fire('change');
 const filename=`original-${board}.a26`;
 e.e.programFile.fire('change',{target:{files:[{name:filename,size,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
 await until(()=>e.value("nativePrograms.has('atari2600')"));
 assert.equal(JSON.parse(e.e.diagnostics.textContent).cartridgeBoard,board);assert.equal(e.e.source.value,source);
 e.machine('gameboy').click();await until(()=>e.value('controller.current')==='gameboy');
 e.machine('atari2600').click();await until(()=>e.value('controller.current')==='atari2600');
 e.e.nativeRunBtn.click();await until(()=>e.instances.at(-1)?.status.state==='running'&&!e.value('starting'));
 assert.equal(e.instances.at(-1).args.board,board);assert.deepEqual([...e.instances.at(-1).args.program],[...bytes]);
 assert.equal(JSON.parse(e.e.diagnostics.textContent).cartridgeBoard,board);assert.equal(e.e.source.value,source);
 e.value('globalThis.exportedNativeBlob=null; URL.createObjectURL=blob=>(exportedNativeBlob=blob,"blob:banked")');
 e.e.binaryBtn.click();await until(()=>e.value('exportedNativeBlob')!==null);
 assert.deepEqual([...new Uint8Array(await e.value('exportedNativeBlob').arrayBuffer())],[...bytes]);
 assert.equal(e.document.downloads.at(-1).download,filename);
 e.e.stopBtn.click();await until(()=>!e.value('stopping'));
});
test('Atari stopped build, stale sample and cancelled switch preserve user intent',async()=>{
 const e=await readyAtari();e.e.startBtn.click();const b=e.builds[0];e.e.stopBtn.click();b.resolve({program:atariProgram(),diagnostics:[]});await flush();assert.equal(e.instances.length,0);assert.equal(b.options.signal.aborted,true);
 e.e.sampleBtn.click();edit(e,'my Atari source');respond(e.requests.at(-1),'late source');await flush();assert.equal(e.e.source.value,'my Atari source');const a=await start(e);e.machine('dos').click();e.e.cancelSwitch.click();await flush();assert.equal(a.stops,0);assert.equal(e.value('controller.current'),'atari2600');
});
test('native Project disks button opens reachable saved-project load and import controls',async()=>{
 const e=await ready();e.e.saveBtn.click();await flush();e.e.disksOpen.focus();e.e.disksOpen.click();await flush();
 assert.equal(e.e.diskDialog.open,true);assert.equal(e.e.diskList.children.length,1);
 const loadButton=e.e.diskList.children[0].children[1];assert.equal(loadButton.textContent,'Load');
 loadButton.click();await flush();assert.equal(e.e.diskDialog.open,false);assert.equal(e.e.source.value,'example source');
 e.e.disksOpen.click();const project=e.value('serializeProject({...controller.project,name:"Imported source",source:"imported text"})');
 e.e.importFile.fire('change',{target:{files:[{size:project.length,text:async()=>project}],value:'project'}});await flush();
 assert.equal(e.e.diskDialog.open,false);assert.equal(e.e.source.value,'imported text');assert.equal(e.e.projectName.value,'Imported source');
});
test('Library opening requests its own search focus while activating the laptop surface',async()=>{
 const e=await ready();const calls=[];e.ctx.recordSurfaceFocus=(...args)=>calls.push(args);
 e.value('roomSurfaces={focus:(...args)=>recordSurfaceFocus(...args),refresh:()=>{}}');
 e.e.libraryOpen.click();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,1);assert.equal(calls[0][0],'laptop');
 assert.equal(calls[0][3],e.e.librarySearch);
});
// Exercise actual DOS adapter/speaker resource ownership without booting v86.
// AudioContext is a counter double; no claim of hardware audio or native boot.
test('room stop, replacement and switch close each enabled DOS speaker context and oscillator',async()=>{
 const {createBrowserDosAdapter}=await import('../src/emulators/browser-dos.js');
 let contexts=0,closed=0,oscillators=0,stopped=0;
 const createContext=()=>{contexts++;return {state:'running',currentTime:0,destination:{},resume:async()=>{},close:async()=>{closed++;},
  createOscillator(){oscillators++;return {frequency:{setValueAtTime(){}},connect(){},disconnect(){},start(){},stop(){stopped++;}};},
  createGain(){return {gain:{setValueAtTime(){}},connect(){},disconnect(){}};}};};
 const e=await ready(false);
 for(let i=0;i<3;i++){
  e.machine('dos').click();await flush();
  const runtime=createBrowserDosAdapter({audio:{createContext}});await runtime.enableSpeaker(true);
  e.ctx.ownedDos=runtime;e.value('adapter=ownedDos');
  if(i===0)await e.value('stopSession(false,{reportStatus:true})');
  else if(i===1)await e.value('stopSession(false)'); // same terminal replacement path used before rebuild
  else e.machine('gameboy').click();
  await until(()=>!e.value('stopping'));
  assert.equal(e.value('adapter'),null);assert.equal(closed,contexts);assert.equal(stopped,oscillators);
 }
 assert.equal(contexts,3);assert.equal(closed,3);
});
test('a superseded pending startup uses terminal release on both abandonment paths',async()=>{
 const e=await ready(false),gate=deferred(),factory=e.ctx.adapters.gameboy;
 e.ctx.adapters.gameboy=callbacks=>{const runtime=factory(callbacks),begin=runtime.start,stop=runtime.stop;
  runtime.disposals=0;runtime.start=async args=>{await gate.promise;return begin.call(runtime,args);};
  runtime.stop=()=>{throw Error('Abandoned runtime must use terminal disposal');};
  runtime.dispose=async function(){this.disposals++;return stop.call(this);};return runtime;};
 e.e.startBtn.click();e.builds[0].resolve({program:new Uint8Array([1,2]),diagnostics:[]});
 await until(()=>e.instances.length===1);const runtime=e.instances[0];
 e.e.stopBtn.click();await until(()=>runtime.disposals===1&&!e.value('stopping'));
 gate.resolve();await until(()=>runtime.disposals===2);
 assert.equal(e.value('adapter'),null);assert.equal(runtime.status.state,'idle');assert.equal(e.value('starting'),false);
});
test('messages immediately refresh focused-screen status without runtime changes',async()=>{
 const e=await ready();let refreshes=0;e.ctx.refreshStatus=()=>refreshes++;e.value('roomSurfaces={refresh:()=>refreshStatus()}');
 e.value('message("Build failed: invalid opcode")');assert.equal(e.e.status.textContent,'Build failed: invalid opcode');assert.equal(refreshes,1);
 e.value('message("Save failed: storage full")');assert.equal(e.e.status.textContent,'Save failed: storage full');assert.equal(refreshes,2);
});
test('DOS VGA mode changes refit the native framebuffer without refreshing every frame',async()=>{
 const e=await ready(false);e.machine('dos').click();const a=await start(e);
 let refits=0,refreshes=0;e.ctx.refitFrame=()=>refits++;e.ctx.refreshControls=()=>refreshes++;
 e.value('roomSurfaces={refitFrame:()=>refitFrame(),refresh:()=>refreshControls()}');
 a.frame({width:640,height:400});assert.equal(refits,0);
 a.frame({width:720,height:400});assert.equal(refits,1);assert.equal(e.e.flatScreen.style.aspectRatio,'720 / 400');
 a.frame({width:720,height:400});assert.equal(refits,1);assert.equal(refreshes,0);
 a.frame({width:320,height:240});assert.equal(refits,2);assert.equal(refreshes,0);
 e.e.stopBtn.click();await flush();a.frame({width:640,height:400});assert.equal(refits,2);
});
async function readySpectrum(){const e=await ready(false);e.machine('spectrum').click();respond(e.requests.at(-1),'ORG $8000\nloop: JP loop');await flush();return e;}
const spectrumProgram=()=>{const b=new Uint8Array(49179);b[23]=254;b[24]=255;b[25]=1;b[49178]=128;return b;};
test('Spectrum first visit loads a clean source project and accurately labels its ROM-free subset',async()=>{
 const e=await readySpectrum();assert.equal(e.value('controller.current'),'spectrum');assert.equal(e.value('controller.dirty'),false);assert.equal(e.e.programFile.accept,'.sna,.z80');assert.match(e.e.modeNote.textContent,/optional local|Optional local/);assert.equal(e.e.spectrumFirmwareControls.hidden,false);assert.equal(e.e.flatScreen.width,320);assert.equal(e.e.flatScreen.height,240);assert.match(String(e.requests.at(-1).url),/spectrum-lights.asm$/);
});
test('Spectrum source build routes exact bytes, real-size frames and native export separately from source',async()=>{
 const e=await readySpectrum(),program=spectrumProgram(),source=e.e.source.value;e.e.startBtn.click();e.builds[0].resolve({program,diagnostics:[],compilerVersion:'Z80 subset test'});await until(()=>e.instances.length===1);const a=e.instances[0];assert.equal(e.builds[0].source,source);assert.deepEqual([...a.args.program],[...program]);assert.equal(a.args.filename,'PROGRAM.SNA');a.frame({width:320,height:240});assert.equal(e.e.flatScreen.style.aspectRatio,'320 / 240');assert.equal(e.frames.at(-1),e.draws.at(-1));e.e.binaryBtn.click();await until(()=>e.document.downloads.length>0);assert.equal(e.document.downloads.at(-1).download,'PROGRAM.SNA');
});
test('Spectrum wrong-size, ROM-entry and wrong-extension imports preserve an existing session',async()=>{
 const e=await readySpectrum(),a=await start(e),output=e.value('lastBuild');for(const [name,bytes] of [['wrong.gb',spectrumProgram()],['large.sna',new Uint8Array(49180)],['short.sna',new Uint8Array(49178)],['rom.sna',new Uint8Array(49179)]]){e.e.programFile.fire('change',{target:{files:[{name,size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});await flush();assert.equal(a.stops,0);assert.equal(e.value('lastBuild'),output);}
 const program=spectrumProgram(),source=e.e.source.value;e.e.programFile.fire('change',{target:{files:[{name:'LIGHTS.sna',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});await until(()=>!e.e.nativeRunBtn.disabled);assert.equal(a.stops,1);assert.equal(e.e.source.value,source);e.e.nativeRunBtn.click();await until(()=>e.value('lastBuild?.kind')==='imported');assert.deepEqual([...e.value('lastBuild.program')],[...program]);
});
test('Spectrum cancel switching preserves runtime, hidden tab releases joystick and source save keeps identity',async()=>{
 const e=await readySpectrum();edit(e,'saved Z80 source');const a=await start(e);e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowRight'});e.document.fire('keydown',{code:'Space'});e.machine('dos').click();e.e.cancelSwitch.click();assert.equal(e.value('controller.current'),'spectrum');assert.equal(a.stops,0);e.document.hidden=true;e.document.fire('visibilitychange');assert.equal(a.status.state,'paused');assert.ok(a.keys.some(([c,d])=>c==='Space'&&!d));e.e.saveBtn.click();await flush();const saved=e.authority('second-life.project-disks.v1');assert.equal(saved[0].machineId,'spectrum');assert.equal(saved[0].source,'saved Z80 source');
});
test('Spectrum stop aborts build and ignores its late output',async()=>{
 const e=await readySpectrum();e.e.startBtn.click();const b=e.builds[0];e.e.stopBtn.click();b.resolve({program:spectrumProgram(),diagnostics:[]});await flush();assert.equal(b.options.signal.aborted,true);assert.equal(e.instances.length,0);assert.equal(e.value('lastBuild'),null);
});
test('Spectrum .Z80 import preserves format, filename, export bytes and source isolation',async()=>{
 const e=await readySpectrum(),source=e.e.source.value,program=new Uint8Array(49182);program[7]=128;program[9]=255;program[29]=1;program.set([0xc3,0,128],30+16384);
 e.e.programFile.fire('change',{target:{files:[{name:'mine.Z80',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});await until(()=>!e.e.nativeRunBtn.disabled);
 assert.equal(e.e.source.value,source);assert.equal(e.e.binaryBtn.textContent,'Export .Z80');e.e.nativeRunBtn.click();await until(()=>e.instances.length===1);assert.equal(e.instances[0].args.filename,'mine.Z80');assert.deepEqual([...e.instances[0].args.program],[...program]);
 e.e.binaryBtn.click();await until(()=>e.document.downloads.length>0);assert.equal(e.document.downloads.at(-1).download,'mine.Z80');
});
test('Spectrum firmware is tab-local, boots without a compiler, and never enters saved source or exports',async()=>{
 const e=await readySpectrum(),rom=new Uint8Array(16384);rom[0]=0x76;const n=e.requests.length;
 e.e.spectrumFirmwareFile.fire('change',{target:{files:[{name:'my-test.rom',size:rom.length,arrayBuffer:async()=>rom.buffer}],value:'file'}});await flush();assert.equal(e.e.spectrumBoot.disabled,false);assert.equal(e.requests.length,n);
 e.e.spectrumBoot.click();await until(()=>e.instances.length===1);const a=e.instances[0];assert.equal(e.builds.length,0);assert.equal(a.args.program,undefined);assert.deepEqual([...a.args.rom],[...rom]);assert.equal(e.value('lastBuild'),null);assert.equal(e.e.binaryBtn.disabled,true);assert.equal(e.e.spectrumFirmwareFile.disabled,true);
 e.e.saveBtn.click();await flush();const saved=e.authority('second-life.project-disks.v1')[0];assert.equal(saved.source,e.e.source.value);assert.equal(Object.hasOwn(saved,'rom'),false);assert.ok(!JSON.stringify(saved).includes('my-test.rom'));
 e.e.stopBtn.click();await flush();e.e.spectrumClearFirmware.click();assert.equal(e.value('spectrumFirmware'),null);assert.equal(e.e.spectrumBoot.disabled,true);
});
test('Spectrum firmware permits ROM-entry snapshots and forgetting it restores the import guard',async()=>{
 const e=await readySpectrum(),rom=new Uint8Array(16384),program=spectrumProgram();rom[0]=0x76;program[49178]=0;
 e.e.spectrumFirmwareFile.fire('change',{target:{files:[{name:'test.rom',size:rom.length,arrayBuffer:async()=>rom.buffer}],value:'file'}});await flush();
 e.e.programFile.fire('change',{target:{files:[{name:'rom.sna',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});await until(()=>!e.e.nativeRunBtn.disabled);e.e.nativeRunBtn.click();await until(()=>e.instances.length===1);assert.equal(e.instances[0].args.rom.length,16384);
 e.e.stopBtn.click();await flush();e.e.spectrumClearFirmware.click();const previous=e.value('lastBuild');e.e.programFile.fire('change',{target:{files:[{name:'other.sna',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});await until(()=>/ROM/.test(e.e.status.textContent));assert.equal(e.value('lastBuild'),previous);assert.match(e.e.status.textContent,/ROM/);
});
test('Spectrum invalid, superseded, cleared and switched firmware reads never install stale bytes',async()=>{
 const e=await readySpectrum();let reads=0;
 e.e.spectrumFirmwareFile.fire('change',{target:{files:[{name:'invalid.rom',size:16385,arrayBuffer:async()=>{reads++;return new ArrayBuffer(16385);}}],value:'file'}});await flush();assert.equal(reads,0);assert.equal(e.value('spectrumFirmware'),null);
 const first=deferred(),second=deferred();for(const pending of[first,second])e.e.spectrumFirmwareFile.fire('change',{target:{files:[{name:'test.rom',size:16384,arrayBuffer:()=>pending.promise}],value:'file'}});
 const newer=new Uint8Array(16384);newer[0]=0x76;second.resolve(newer.buffer);await flush();first.resolve(new ArrayBuffer(16384));await flush();assert.equal(e.value('spectrumFirmware[0]'),0x76);
 const cleared=deferred();e.e.spectrumFirmwareFile.fire('change',{target:{files:[{name:'clear.rom',size:16384,arrayBuffer:()=>cleared.promise}],value:'file'}});e.e.spectrumClearFirmware.click();cleared.resolve(new ArrayBuffer(16384));await flush();assert.equal(e.value('spectrumFirmware'),null);
 const switched=deferred();e.e.spectrumFirmwareFile.fire('change',{target:{files:[{name:'switch.rom',size:16384,arrayBuffer:()=>switched.promise}],value:'file'}});e.machine('dos').click();switched.resolve(new ArrayBuffer(16384));await flush();assert.equal(e.value('spectrumFirmware'),null);assert.equal(e.e.spectrumFirmwareControls.hidden,true);
});
test('combined Spectrum firmware and NES MMC3 imports remain isolated across machine switches',async()=>{
 const e=await ready(false,{nesReady:true});
 e.machine('spectrum').click();respond(e.requests.at(-1),'ORG $8000\nloop: JP loop');await flush();
 const rom=new Uint8Array(16384);rom[0]=0x76;
 e.e.spectrumFirmwareFile.fire('change',{target:{files:[{name:'local-fixture.rom',size:rom.length,arrayBuffer:async()=>rom.buffer}],value:'file'}});await flush();
 const requests=e.requests.length;e.e.spectrumBoot.click();await until(()=>e.instances.length===1 && !e.value('starting'));
 const spectrum=e.instances[0];assert.equal(spectrum.args.rom[0],0x76);assert.equal(e.requests.length,requests);
 e.machine('nes').click();respond(e.requests.at(-1),'reset: sei');await flush();
 assert.equal(spectrum.stops,1);assert.equal(e.e.spectrumFirmwareControls.hidden,true);assert.equal(e.e.programFile.accept,'.nes');
 assert.match(e.e.modeNote.textContent,/MMC1B.*MMC3B\/C/);assert.match(e.e.modeNote.textContent,/scanline-approximate/);
 const program=new Uint8Array(16+32768+8192);program.set([78,69,83,26,2,1,0x40]);
 e.e.programFile.fire('change',{target:{files:[{name:'board.nes',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});await until(()=>!e.e.nativeRunBtn.disabled);
 e.e.nativeRunBtn.click();await until(()=>e.instances.length===2);const nes=e.instances[1];
 assert.equal(Object.hasOwn(nes.args,'rom'),false);assert.deepEqual([...nes.args.program],[...program]);
 e.e.saveBtn.click();await flush();assert.ok(![...e.storage.values()].join('').includes('local-fixture.rom'));
 e.machine('spectrum').click();await flush();assert.equal(nes.stops,1);assert.equal(e.e.spectrumFirmwareControls.hidden,false);
 assert.equal(e.e.programFile.accept,'.sna,.z80');assert.match(e.e.modeNote.textContent,/Beeper audio is opt-in/);assert.equal(e.value('spectrumFirmware[0]'),0x76);
 assert.equal(e.value('lastBuild'),null);assert.equal(e.e.binaryBtn.disabled,true);
 e.e.spectrumBoot.click();await until(()=>e.instances.length===3);assert.equal(e.instances[2].args.program,undefined);assert.equal(e.instances[2].args.rom[0],0x76);
});
const atari800Program=()=>Uint8Array.of(255,255,0,32,2,32,0x4c,0,32,0xe0,2,0xe1,2,0,32);
async function readyAtari800(){const e=await ready(false);e.machine('atari').click();respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');await flush();return e;}
test('Atari 800 source build, native 4:3 display, export and source persistence remain separate',async()=>{
 const e=await readyAtari800(),program=atari800Program(),source=e.e.source.value;assert.equal(e.e.programFile.accept,'.xex,.atr');assert.equal(e.value('controller.dirty'),false);assert.match(e.e.modeNote.textContent,/Atari800 7.2.1/);assert.match(String(e.requests.at(-1).url),/beacon-pond.asm$/);e.e.startBtn.click();e.builds[0].resolve({program,diagnostics:[]});await until(()=>e.instances.length===1);const a=e.instances[0];assert.equal(e.builds[0].source,source);assert.deepEqual([...a.args.program],[...program]);assert.equal(a.args.filename,'PROGRAM.XEX');a.frame({width:384,height:240});assert.equal(e.e.flatScreen.style.aspectRatio,'4 / 3');e.e.binaryBtn.click();await until(()=>e.document.downloads.length>0);assert.equal(e.document.downloads.at(-1).download,'PROGRAM.XEX');e.e.saveBtn.click();await flush();const saved=e.authority('second-life.project-disks.v1')[0];assert.equal(saved.machineId,'atari');assert.equal(saved.source,source);
});
test('Atari 800 bad imports preserve running session and native reimport preserves exact bytes',async()=>{
 const e=await readyAtari800(),a=await start(e),source=e.e.source.value;for(const [name,bytes] of [['bad.xex',new Uint8Array(15)],['wrong.a26',atari800Program()],['huge.xex',new Uint8Array(2*1024*1024+1)]]){e.e.programFile.fire('change',{target:{files:[{name,size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});await flush();assert.equal(a.stops,0);}
 const bytes=atari800Program();e.e.programFile.fire('change',{target:{files:[{name:'pond.xex',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});await until(()=>!e.e.nativeRunBtn.disabled);assert.equal(a.stops,1);assert.equal(e.e.source.value,source);e.e.nativeRunBtn.click();await until(()=>e.value('lastBuild?.kind')==='imported');assert.deepEqual([...e.value('lastBuild.program')],[...bytes]);assert.equal(e.value('lastBuild.filename'),'pond.xex');
});
test('Atari 800 Stop, stale build, keyboard release and cancelled switching honor intent',async()=>{
 const e=await readyAtari800();e.e.startBtn.click();const build=e.builds[0];e.e.stopBtn.click();build.resolve({program:atari800Program(),diagnostics:[]});await flush();assert.equal(build.options.signal.aborted,true);assert.equal(e.instances.length,0);edit(e,'my source');const a=await start(e);e.e.focusBtn.click();e.document.fire('keydown',{code:'Space'});e.document.hidden=true;e.document.fire('visibilitychange');assert.equal(a.status.state,'paused');assert.deepEqual(a.keys.at(-1),['Space',false]);e.machine('dos').click();e.e.cancelSwitch.click();assert.equal(e.value('controller.current'),'atari');assert.equal(a.stops,0);
});

test('Atari replacement BASIC boot is local, muted and independent of editor/source exports',async()=>{
 const e=await readyAtari800();edit(e,'my preserved source');const source=e.e.source.value,requests=e.requests.length;
 assert.equal(e.e.atariOptions.hidden,false);assert.equal(e.e.atariInputMode.value,'joystick');assert.equal(e.e.atariBoot.disabled,false);
 e.e.atariInputMode.value='keyboard';e.e.atariInputMode.fire('change');e.e.atariBoot.click();e.e.atariBoot.click();
 await until(()=>e.instances.length===1&&!e.value('starting'));const a=e.instances[0];
 assert.equal(a.args.program,undefined);assert.equal(a.args.filename,undefined);assert.equal(a.args.inputMode,'keyboard');assert.equal(Object.hasOwn(a.args,'rom'),false);
 assert.equal(e.requests.length,requests);assert.equal(e.builds.length,0);assert.equal(e.e.source.value,source);assert.equal(e.value('controller.dirty'),true);
 assert.match(e.e.diagnostics.textContent,/replacement-basic/);assert.match(e.e.diagnostics.textContent,/Altirra/);assert.equal(e.e.binaryBtn.disabled,true);
 assert.equal(e.e.atariMute.textContent,'Unmute POKEY');e.e.atariMute.click();await flush();assert.equal(a.status.muted,false);assert.equal(e.e.atariMute.textContent,'Mute POKEY');
 e.e.saveBtn.click();await flush();const saved=e.authority('second-life.project-disks.v1')[0];assert.equal(saved.source,source);assert.equal(saved.machineId,'atari');
 assert.ok(![...e.storage.values()].join('').includes('Altirra'));assert.ok(![...e.storage.values()].join('').includes('replacement-basic'));
 e.e.stopBtn.click();await flush();assert.equal(e.e.atariBoot.disabled,false);e.e.atariBoot.click();await until(()=>e.instances.length===2);assert.equal(e.instances[1].status.muted,true);
});
test('Atari BASIC boot retains the previous native export without treating firmware as a build',async()=>{
 const e=await readyAtari800(),bytes=atari800Program();e.e.programFile.fire('change',{target:{files:[{name:'original-name.XEX',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
 await until(()=>!e.e.nativeRunBtn.disabled);e.e.nativeRunBtn.click();await until(()=>e.instances.length===1&&!e.value('starting'));
 assert.equal(e.instances[0].args.filename,'original-name.XEX');e.e.stopBtn.click();await flush();e.e.atariBoot.click();await until(()=>e.instances.length===2&&!e.value('starting'));
 assert.equal(e.value('lastBuild.filename'),'original-name.XEX');assert.equal(e.value('lastBuild.kind'),'imported');assert.equal(e.instances[1].args.program,undefined);
 assert.equal(e.e.binaryBtn.disabled,false);e.e.binaryBtn.click();await until(()=>e.document.downloads.length>0);assert.equal(e.document.downloads.at(-1).download,'original-name.XEX');
});
test('Atari input modes update Return labels, release owned keys and never change source',async()=>{
 const e=await readyAtari800(),a=await start(e),source=e.e.source.value;const enter=e.document.querySelectorAll('[data-key]').find(x=>x.dataset.key==='Enter');
 assert.equal(a.args.inputMode,'joystick');assert.equal(enter.textContent,'Start / Enter');e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowUp'});
 e.e.atariInputMode.value='keyboard';e.e.atariInputMode.fire('change');assert.equal(a.status.inputMode,'keyboard');assert.equal(e.value('keyboard'),false);assert.equal(e.value('held.size'),0);
 assert.ok(a.keys.some(([code,down])=>code==='ArrowUp'&&!down));assert.equal(enter.textContent,'Return / Enter');assert.equal(e.e.source.value,source);
 e.e.focusBtn.click();for(const code of ['KeyA','Digit1','Semicolon','ControlLeft','ShiftLeft','Enter','F2','F3','F4','F7','Backquote'])assert.equal(e.document.fire('keydown',{code}).prevented,true);
 assert.equal(e.document.fire('keydown',{code:'Escape'}).prevented,true);assert.equal(e.value('held.size'),0);assert.equal(e.value('keyboard'),false);
 e.e.pauseBtn.click();assert.equal(a.status.state,'paused');e.e.atariInputMode.value='joystick';e.e.atariInputMode.fire('change');assert.equal(a.status.inputMode,'joystick');assert.equal(enter.textContent,'Start / Enter');
});
for(const exit of ['blur','focus','pause','hidden','modal','stop'])test(`Atari keyboard mode releases all keys on ${exit}`,async()=>{
 const e=await readyAtari800();edit(e,'unsaved Atari source');e.e.atariInputMode.value='keyboard';e.e.atariInputMode.fire('change');const a=await start(e);
 e.e.focusBtn.click();for(const code of ['KeyA','ShiftLeft','ControlLeft','Enter'])e.document.fire('keydown',{code});
 if(exit==='blur')e.window.fire('blur');else if(exit==='focus')e.e.source.focus();else if(exit==='pause')e.e.pauseBtn.click();else if(exit==='hidden'){e.document.hidden=true;e.document.fire('visibilitychange');}
 else if(exit==='modal')e.machine('dos').click();else e.e.stopBtn.click();
 await flush();assert.equal(e.value('held.size'),0);assert.equal(e.value('keyOwners.size'),0);assert.equal(e.value('keyboard'),false);
 for(const code of ['KeyA','ShiftLeft','ControlLeft','Enter'])assert.ok(a.keys.some(([key,down])=>key===code&&!down));
 if(exit==='modal'){e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'atari');assert.equal(e.value('keyboard'),true);assert.equal(e.value('held.size'),0);}
});
test('Atari BASIC startup honors Stop, hidden tabs and newer machine navigation',async()=>{
 for(const action of ['stop','hidden','switch']){
  const e=await readyAtari800();e.e.atariBoot.click();await until(()=>e.instances.length===1);const a=e.instances[0];assert.ok(a);
  if(action==='stop')e.e.stopBtn.click();else if(action==='hidden'){e.document.hidden=true;e.document.fire('visibilitychange');}else e.machine('dos').click();
  await flush();if(action==='hidden'){assert.equal(a.status.state,'paused');assert.match(e.e.status.textContent,/paused while this tab is hidden/);}else{assert.ok(a.stops>=1);const before=e.frames.length;a.frame({width:384,height:240});assert.equal(e.frames.length,before);}
  assert.equal(e.value('starting'),false);assert.equal(e.value('keyboard'),false);
  if(action==='switch'){assert.equal(e.e.atariOptions.hidden,true);assert.equal(e.value('controller.current'),'dos');}
 }
});
test('Atari mode cannot change while startup is pending and later stop supersedes it',async()=>{
 const e=await readyAtari800();e.e.startBtn.click();assert.equal(e.e.atariInputMode.disabled,true);
 e.e.atariInputMode.value='keyboard';e.e.atariInputMode.fire('change');assert.equal(e.e.atariInputMode.value,'joystick');
 e.e.stopBtn.click();e.builds[0].resolve({program:atari800Program(),diagnostics:[]});await flush();assert.equal(e.instances.length,0);
 assert.equal(e.e.atariInputMode.disabled,false);assert.equal(e.e.source.value,'.segment "CODE"\nloop: jmp loop');
});
test('Atari native import accepts a multi-segment XEX above the old homebrew limit',async()=>{
 const e=await readyAtari800(),payload=new Uint8Array(45000);payload[0]=0x60;const end=0x2000+payload.length-1;
 const bytes=new Uint8Array(6+payload.length+6);bytes.set([255,255,0,32,end&255,end>>8]);bytes.set(payload,6);bytes.set([0xe2,2,0xe3,2,0,32],6+payload.length);
 e.e.programFile.fire('change',{target:{files:[{name:'large-initad.xex',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});await until(()=>!e.e.nativeRunBtn.disabled);
 e.e.nativeRunBtn.click();await until(()=>e.instances.length===1);assert.equal(e.instances[0].args.filename,'large-initad.xex');assert.deepEqual([...e.instances[0].args.program],[...bytes]);
});

function kiroReply(e,data,success=true) {const request=e.requests.at(-1);request.resolve({ok:success,status:success?200:503,headers:{get:()=> 'application/json'},json:async()=>data});return request;}
async function pairKiro(e){e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();kiroReply(e,{state:'disconnected'});await flush();e.e.kiroConnect.click();kiroReply(e,{state:'ready',freeCredits:49});await flush();}
function prepareKiro(e,mode='build'){e.e.kiroMode.value=mode;e.e.kiroMode.fire('change');e.e.kiroInstruction.value='Make a tiny original game';e.e.kiroInstruction.fire('input');e.e.kiroPrepare.click();}
function generatedProposal(e,source='approved code'){return JSON.stringify({format:'second-life-source-v1',machineId:e.value('controller.current'),summary:'A new program',source});}
async function proposeKiro(e,source='approved code'){prepareKiro(e);e.e.kiroShare.checked=true;e.e.kiroSend.click();kiroReply(e,{text:generatedProposal(e,source),status:{state:'ready',freeCredits:48}});await flush();}
test('Kiro is on the native modern screen and opens without network access',async()=>{const e=await ready(false),n=e.requests.length;e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,false);assert.equal(e.e.workbenchScreen.classList.contains('kiro-open'),true);assert.equal(e.requests.length,n);e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,true);});
test('Skip to source editor restores the code tab when Kiro is open',async()=>{const e=await ready(false);e.e.kiroToggle.click();e.e.skipEditor.click();assert.equal(e.e.kiroPanel.hidden,true);assert.equal(e.document.activeElement,e.e.source);assert.equal(e.e.workbenchScreen.classList.contains('kiro-open'),false);});
test('Kiro prepares only selected context and never sends without explicit per-message consent',async()=>{const e=await ready(false);await pairKiro(e);prepareKiro(e);const n=e.requests.length;assert.ok(!e.e.kiroPreview.value.includes('example source'));e.e.kiroSend.click();assert.equal(e.requests.length,n);e.e.kiroIncludeSource.checked=true;e.e.kiroIncludeSource.fire('change');assert.equal(e.e.kiroPreview.value,'');e.e.kiroPrepare.click();assert.ok(e.e.kiroPreview.value.includes('example source'));e.e.kiroShare.checked=true;e.e.kiroSend.click();const sent=JSON.parse(e.requests.at(-1).options.body);assert.equal(sent.text,e.e.kiroPreview.value);assert.equal(sent.consent,true);assert.equal(e.e.kiroShare.checked,false);kiroReply(e,{text:generatedProposal(e),status:{state:'ready'}});await flush();assert.equal(e.value('controller.project.source'),'example source');assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);});
test('reviewed Kiro source applies exactly once and local undo preserves later edits',async()=>{const e=await ready(false);await pairKiro(e);await proposeKiro(e);e.e.kiroApply.click();await flush();assert.equal(e.value('controller.project.source'),'example source');e.e.kiroApprove.checked=true;e.e.kiroApply.click();await flush();assert.equal(e.value('controller.project.source'),'approved code');assert.equal(e.value('controller.dirty'),true);assert.equal(e.builds.length,0);assert.equal(e.e.kiroUndo.disabled,false);e.e.kiroUndo.click();assert.equal(e.value('controller.project.source'),'example source');await proposeKiro(e,'second replacement');e.e.kiroApprove.checked=true;e.e.kiroApply.click();await flush();edit(e,'newer work');e.e.kiroUndo.click();assert.equal(e.value('controller.project.source'),'newer work');});
test('approved Kiro apply and run reaches the existing browser compiler, not a server runtime',async()=>{const e=await ready(false);await pairKiro(e);await proposeKiro(e,'approved local source');const n=e.requests.length;e.e.kiroApprove.checked=true;e.e.kiroApplyRun.click();await flush();assert.equal(e.builds.at(-1).source,'approved local source');assert.equal(e.requests.length,n);e.builds.at(-1).resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});await until(()=>e.instances.length===1);assert.equal(e.instances[0].status.state,'running');assert.equal(e.value('lastBuild.source'),'approved local source');});
test('Kiro proposals cannot overwrite source edited during model response or after review',async()=>{const e=await ready(false);await pairKiro(e);prepareKiro(e);e.e.kiroShare.checked=true;e.e.kiroSend.click();edit(e,'typed while waiting');kiroReply(e,{text:generatedProposal(e),status:{state:'ready'}});await flush();assert.equal(e.e.kiroApply.disabled,true);e.e.kiroApprove.checked=true;e.e.kiroApply.click();assert.equal(e.value('controller.project.source'),'typed while waiting');await proposeKiro(e);edit(e,'typed after review');e.e.kiroApprove.checked=true;e.e.kiroApply.click();assert.equal(e.value('controller.project.source'),'typed after review');});
test('Kiro prepared consent is invalidated by project and request edits',async()=>{const e=await ready(false);await pairKiro(e);prepareKiro(e);e.e.kiroShare.checked=true;edit(e,'changed source');const n=e.requests.length;e.e.kiroSend.click();assert.equal(e.requests.length,n);assert.equal(e.e.kiroShare.checked,false);prepareKiro(e);e.e.kiroShare.checked=true;e.e.kiroInstruction.value='different';e.e.kiroInstruction.fire('input');e.e.kiroSend.click();assert.equal(e.requests.length,n);});
test('Kiro learning mode never exposes a source-apply path even for a JSON answer',async()=>{const e=await ready(false);await pairKiro(e);prepareKiro(e,'learn');e.e.kiroShare.checked=true;e.e.kiroSend.click();const answer=generatedProposal(e);kiroReply(e,{text:answer,status:{state:'ready'}});await flush();assert.equal(e.e.kiroResponse.textContent,answer);assert.equal(e.e.kiroReview.hidden,true);assert.equal(e.e.kiroApply.disabled,true);assert.equal(e.value('controller.project.source'),'example source');assert.match(e.e.kiroStatus.textContent,/Learning feedback/);});
test('changing to learning while a build answer is pending cannot stage old source',async()=>{const e=await ready(false);await pairKiro(e);prepareKiro(e);e.e.kiroShare.checked=true;e.e.kiroSend.click();e.e.kiroMode.value='learn';e.e.kiroMode.fire('change');kiroReply(e,{text:generatedProposal(e),status:{state:'ready'}});await flush();assert.equal(e.e.kiroReview.hidden,true);assert.equal(e.e.kiroApply.disabled,true);});
test('Kiro cancel ignores late answers and never automatically retries an uncertain prompt',async()=>{const e=await ready(false);await pairKiro(e);prepareKiro(e);e.e.kiroShare.checked=true;e.e.kiroSend.click();const pending=e.requests.at(-1);e.e.kiroDisconnect.click();kiroReply(e,{state:'disconnected'});await flush();const n=e.requests.length;pending.resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>({text:generatedProposal(e),status:{state:'ready'}})});await flush();assert.equal(e.e.kiroResponse.textContent,'');assert.equal(e.e.kiroReview.hidden,true);assert.equal(e.e.kiroSend.disabled,true);assert.equal(e.requests.length,n);});
test('Kiro unpair clears sensitive in-memory views and cannot reconnect after uncertain cleanup',async()=>{const e=await ready(false);await pairKiro(e);await proposeKiro(e);e.e.kiroForget.click();kiroReply(e,{error:'cleanup_unconfirmed_stop_server'},false);await flush();assert.equal(e.e.kiroResponse.textContent,'');assert.equal(e.e.kiroPreview.value,'');assert.equal(e.e.kiroAfter.value,'');assert.equal(e.e.kiroInstruction.value,'');assert.equal(e.e.kiroToken.value,'');assert.equal(e.e.kiroPair.disabled,true);assert.equal(e.storage.size,0);const n=e.requests.length;e.e.kiroPair.click();assert.equal(e.requests.length,n);});
test('Kiro plain text or malformed source response stays inert and cannot be applied',async()=>{const e=await ready(false);await pairKiro(e);prepareKiro(e);e.e.kiroShare.checked=true;e.e.kiroSend.click();kiroReply(e,{text:'<script>steal()</script>',status:{state:'ready'}});await flush();assert.equal(e.e.kiroResponse.textContent,'<script>steal()</script>');assert.equal(e.e.kiroApply.disabled,true);assert.equal(e.value('controller.project.source'),'example source');assert.equal(e.e.kiroSend.disabled,true);});
test('implemented Atari 800 requires sharing and apply approval before local XEX build/run',async()=>{
 const e=await readyAtari800(),count=e.requests.length;prepareKiro(e);assert.match(e.e.kiroPreview.value,/Target: atari\./);assert.match(e.e.kiroPreview.value,/ANTIC character modes 2-7 and bitmap modes 8-F/);assert.match(e.e.kiroPreview.value,/Atari800 7.2.1/);assert.match(e.e.kiroPreview.value,/Altirra replacement OS\/BASIC/);assert.equal(e.requests.length,count);assert.equal(e.e.kiroSend.disabled,true);
 await pairKiro(e);await proposeKiro(e,'approved Atari fixture');assert.equal(e.builds.length,0);e.e.kiroApplyRun.click();assert.equal(e.builds.length,0);e.e.kiroApprove.checked=true;e.e.kiroApplyRun.click();await until(()=>e.builds.length===1);assert.equal(e.builds[0].source,'approved Atari fixture');e.builds[0].resolve({program:atari800Program(),diagnostics:[]});await until(()=>e.instances.length===1&&!e.value('starting'));assert.equal(e.instances[0].args.filename,'PROGRAM.XEX');assert.equal(e.value('controller.current'),'atari');assert.equal(e.value('lastBuild.filename'),'PROGRAM.XEX');
});


for(const event of ['pagehide','stop'])test(`Kiro apply/run respects ${event} while previous runtime stops`,async()=>{
 const e=await ready(false);await pairKiro(e);const a=await start(e);await proposeKiro(e);const pending=deferred();a.stop=()=>pending.promise;
 const count=e.builds.length;e.e.kiroApprove.checked=true;e.e.kiroApplyRun.click();await flush();assert.equal(e.value('stopping'),true);assert.equal(e.e.kiroUndo.disabled,true);
 if(event==='pagehide')e.window.fire('pagehide');else e.e.stopBtn.click();pending.resolve();await flush();assert.equal(e.builds.length,count);assert.equal(e.value('starting'),false);
});
test('Kiro undo cannot throw or replace source while a local build is underway',async()=>{
 const e=await ready(false);await pairKiro(e);await proposeKiro(e);e.e.kiroApprove.checked=true;e.e.kiroApplyRun.click();await flush();assert.equal(e.value('starting'),true);assert.equal(e.e.kiroUndo.disabled,true);assert.doesNotThrow(()=>e.e.kiroUndo.click());assert.equal(e.value('controller.project.source'),'approved code');assert.match(e.e.kiroStatus.textContent,/Wait for the build/);e.e.stopBtn.click();
});

test('physical Game Boy buttons hold actual emulator input and respect keyboard ownership',async()=>{
 const e=await ready(false),a=await start(e);e.e.focusBtn.fire('click');
 e.physicalKey('KeyZ',true);e.document.fire('keydown',{code:'KeyZ',repeat:false});
 assert.deepEqual(a.keys.filter(k=>k[0]==='KeyZ'),[['KeyZ',true]]);
 e.physicalKey('KeyZ',false);assert.equal(a.keys.filter(k=>k[0]==='KeyZ').length,1);
 e.document.fire('keyup',{code:'KeyZ'});assert.deepEqual(a.keys.filter(k=>k[0]==='KeyZ'),[['KeyZ',true],['KeyZ',false]]);
});
test('physical Game Boy input remains independent of simultaneous directions and clears on stop',async()=>{
 const e=await ready(false),a=await start(e);e.physicalKey('ArrowLeft',true);e.physicalKey('KeyX',true);
 e.physicalKey('ArrowLeft',false);assert.equal(e.value("held.has('KeyX')"),true);
 e.e.stopBtn.click();await flush();assert.equal(e.value('held.size'),0);assert.equal(e.value('keyOwners.size'),0);
 assert.ok(a.keys.some(k=>k[0]==='KeyX'&&k[1]===false));e.physicalKey('KeyX',false);assert.equal(e.value('held.size'),0);
});
test('physical buttons cannot activate an idle or paused emulator',async()=>{
 const e=await ready(false);assert.equal(e.physicalKey('KeyZ',true),false);assert.equal(e.value('held.size'),0);
 const a=await start(e);e.e.pauseBtn.click();assert.equal(e.physicalKey('KeyZ',true),false);assert.equal(e.value('held.size'),0);
});
test('native Game Boy fallback keeps the second touch held when the first releases',async()=>{
 const e=await ready(false),a=await start(e),button=e.document.querySelectorAll('[data-key]').find(b=>b.dataset.key==='KeyZ');
 button.fire('pointerdown',{pointerId:10});button.fire('pointerdown',{pointerId:11});
 assert.equal(a.keys.filter(k=>k[0]==='KeyZ'&&k[1]).length,1);
 button.fire('pointerup',{pointerId:10});assert.equal(e.value("held.has('KeyZ')"),true);
 button.fire('pointercancel',{pointerId:11});assert.equal(e.value("held.has('KeyZ')"),false);
 button.fire('pointerdown',{pointerId:12});e.window.fire('blur');assert.equal(e.value('held.size'),0);
 button.fire('pointerdown',{pointerId:12});assert.equal(e.value("held.has('KeyZ')"),true);
 button.fire('lostpointercapture',{pointerId:12});assert.equal(e.value('held.size'),0);
});
// Learning binds its controls asynchronously on first open in the real room.
async function openLearning(e) {
  if(e.e.learningPanel.hidden)e.e.learningToggle.click();
  await until(()=>e.e.learningPanel.hidden===false);
}
module.exports={environment,respond,flush,ready,edit,start,until,openLearning};
function atariDiskProgram(){const bytes=new Uint8Array(16+720*128);bytes.set([0x96,2,0x80,0x16,128,0]);return bytes;}
async function importAtariDisk(e,bytes=atariDiskProgram(),name='work.atr'){
 const previous=e.value('lastBuild');
 e.e.programFile.fire('change',{target:{files:[{name,size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
 // Same-name imports must wait for the new asynchronous import, not old metadata.
 await until(()=>e.value('lastBuild')!==previous&&e.value('lastBuild?.filename')===name);return bytes;
}
async function bootAtariDisk({writable=true,bytes=atariDiskProgram()}={}){
 const e=await readyAtari800();await importAtariDisk(e,bytes);e.e.atariDiskWritable.checked=writable;e.e.nativeRunBtn.click();await until(()=>e.instances.length===1&&!e.value('starting'));return {e,a:e.instances[0],bytes};
}
test('ATR import boot uses read-only default, exact native export and unchanged source project',async()=>{
 const {e,a,bytes}=await bootAtariDisk({writable:false});assert.equal(a.args.diskWritable,false);assert.equal(a.args.filename,'work.atr');assert.match(e.e.atariDiskStatus.textContent,/read-only/);assert.equal(e.e.binaryBtn.textContent,'Export .ATR');
 assert.deepEqual([...e.value('lastBuild.program')],[...bytes]);assert.equal(e.e.source.value,'.segment "CODE"\nloop: jmp loop');assert.equal(e.value('controller.dirty'),false);
 e.e.stopBtn.click();await flush();assert.equal(a.stops,1);assert.equal(e.e.atariDiscardDialog.open,false);
});
test('ATR header protection overrides explicit writable choice with clear disclosure',async()=>{
 const bytes=atariDiskProgram();bytes[15]=1;const {e,a}=await bootAtariDisk({bytes});assert.equal(a.disk.writable,false);assert.match(e.e.status.textContent,/header is write-protected/);assert.equal(e.window.fire('beforeunload').prevented,false);
});
test('ATR unchanged exact snapshot permits Stop; a write without activity hints requires discard',async()=>{
 const {e,a}=await bootAtariDisk();assert.equal(e.window.fire('beforeunload').prevented,true);e.e.stopBtn.click();await flush();assert.equal(a.stops,1);assert.equal(e.e.atariDiscardDialog.open,false);
 e.e.nativeRunBtn.click();await until(()=>e.instances.length===2&&!e.value('starting'));const next=e.instances[1];next.disk.bytes[160]=42;e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);assert.equal(next.stops,0);assert.equal(next.status.state,'paused');
 e.e.atariDiscardCancel.click();await flush();assert.equal(next.stops,0);assert.equal(next.status.state,'running');assert.equal(next.disk.bytes[160],42);assert.equal(e.e.atariDiscardDialog.open,false);
});
test('ATR export guard stays open and never marks writes locally saved or changes native export',async()=>{
 const {e,a,bytes}=await bootAtariDisk();a.disk.bytes[160]=42;e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardExport.click();await flush();
 assert.equal(e.document.downloads.at(-1).download,'work-current.atr');assert.equal(e.e.atariDiscardDialog.open,true);assert.equal(e.diskSaves.length,0);assert.equal(e.value('atariDisk.baseline[160]'),bytes[160]);assert.equal(e.value('lastBuild.program[160]'),bytes[160]);
 e.e.atariDiscardContinue.click();await flush();assert.equal(a.stops,1);assert.equal(e.e.atariDiscardDialog.open,false);assert.equal(e.window.fire('beforeunload').prevented,false);
});
test('ATR save and continue writes exact disk and explicit repeat save uses CAS',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=42;e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===1&&!e.value('diskBusy'));assert.equal(a.status.state,'running');assert.equal(e.diskSaves[0].bytes[160],42);assert.equal(e.value('atariDisk.revision'),1);
 a.disk.bytes[160]=43;e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardSave.click();await until(()=>a.stops===1);assert.equal(e.diskSaves.length,2);assert.equal(e.diskSaves[1].id,e.diskSaves[0].id);assert.equal(e.diskSaves[1].revision,2);assert.equal(e.diskSaves[1].bytes[160],43);assert.equal(e.value('lastBuild.program[160]'),0);
});
for(const error of ['Storage quota exceeded','Disk changed in another tab (CONFLICT)'])test(`ATR ${error} keeps runtime and offers export before any discard`,async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=51;e.setDiskStoreError(new Error(error));e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardSave.click();await flush();assert.equal(a.stops,0);assert.equal(e.e.atariDiscardDialog.open,true);assert.match(e.e.atariDiscardError.textContent,/live disk is kept.*Export current ATR/);assert.equal(e.value('atariDisk.baseline[160]'),0);
 e.e.atariDiscardExport.click();assert.equal(e.document.downloads.at(-1).download,'work-current.atr');e.e.atariDiscardCancel.click();await flush();assert.equal(a.status.state,'running');assert.equal(a.disk.bytes[160],51);
});
test('ATR direct save errors retain current bytes and resume usable runtime',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=55;e.setDiskStoreError(new Error('Storage unavailable'));e.e.atariDiskSave.click();await until(()=>!e.value('diskBusy'));assert.equal(a.stops,0);assert.equal(a.status.state,'running');assert.equal(a.disk.bytes[160],55);assert.match(e.e.status.textContent,/live disk is kept.*Export current ATR/);
});
test('ATR same-name imports get independent saved IDs',async()=>{
 const {e,a}=await bootAtariDisk();e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===1&&!e.value('diskBusy'));e.e.stopBtn.click();await until(()=>a.stops===1&&!e.value('stopping'));
 await importAtariDisk(e,atariDiskProgram(),'work.atr');await flush();e.e.nativeRunBtn.click();await until(()=>e.instances.length===2&&!e.value('starting'));e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===2);assert.notEqual(e.diskSaves[0].id,e.diskSaves[1].id);
});
test('ATR saved copy list and restore preserve exact bytes, source and copy revision',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=57;e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===1&&!e.value('diskBusy'));e.e.stopBtn.click();await until(()=>a.stops===1);const source=e.e.source.value;
 e.e.atariSavedOpen.click();await until(()=>e.e.atariSavedList.children.length===1);assert.match(e.e.atariSavedList.children[0].children[0].textContent,/work.atr.*revision 1/);e.e.atariSavedList.children[0].children[1].click();await until(()=>!e.e.atariSavedDialog.open);
 assert.equal(e.e.atariDiskWritable.checked,false);assert.equal(e.value('lastBuild.program[160]'),57);assert.equal(e.e.source.value,source);e.e.atariDiskWritable.checked=true;e.e.nativeRunBtn.click();await until(()=>e.instances.length===2&&!e.value('starting'));assert.equal(e.value('atariDisk.revision'),1);assert.equal(e.instances[1].disk.bytes[160],57);
 e.diskRecords.get(e.diskSaves[0].id).revision=2;e.instances[1].disk.bytes[160]=58;e.e.atariDiskSave.click();await until(()=>!e.value('diskBusy'));assert.match(e.e.status.textContent,/CONFLICT/);assert.equal(e.diskSaves.length,1);assert.equal(e.instances[1].disk.bytes[160],58);
});
test('closing saved list while read is pending cannot replace current native file',async()=>{
 const {e,a}=await bootAtariDisk();e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===1&&!e.value('diskBusy'));const gate=deferred();e.setDiskReadGate(gate);e.e.atariSavedOpen.click();await until(()=>e.e.atariSavedList.children.length===1);e.e.atariSavedList.children[0].children[1].click();await flush();e.e.atariSavedDialog.close();gate.resolve();await flush();assert.equal(a.stops,0);assert.equal(a.status.state,'running');
});
test('ATR machine switch waits for disk decision and source cancellation preserves paused writes',async()=>{
 const {e,a}=await bootAtariDisk();edit(e,'unsaved source');a.disk.bytes[160]=62;e.machine('dos').click();await until(()=>e.e.atariDiscardDialog.open);assert.equal(e.value('controller.current'),'atari');e.e.atariDiscardContinue.click();await until(()=>e.e.switchDialog.open);assert.equal(a.status.state,'paused');assert.equal(a.stops,0);e.e.cancelSwitch.click();await flush();assert.equal(a.status.state,'running');assert.equal(a.disk.bytes[160],62);assert.equal(e.value('controller.current'),'atari');
 e.machine('dos').click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardContinue.click();await until(()=>e.e.switchDialog.open);e.e.discardSwitch.click();await until(()=>e.value('controller.current')==='dos');assert.equal(a.stops,1);
});
test('ATR project load cancellation leaves source and runtime changes usable',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=64;const original=e.e.source.value,p=e.value('serializeProject({...controller.project,source:"loaded source"})');const loading=e.value(`loadProject(${JSON.stringify(p)})`);await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardCancel.click();await loading;assert.equal(e.e.source.value,original);assert.equal(a.stops,0);assert.equal(a.status.state,'running');
});
test('ATR native replacement cancellation keeps current disk and exact native file',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=65;const program=atari800Program();e.e.programFile.fire('change',{target:{files:[{name:'replacement.xex',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardCancel.click();await flush();assert.equal(a.stops,0);assert.equal(a.disk.bytes[160],65);assert.equal(e.value('lastBuild.filename'),'work.atr');assert.equal(e.value('nativePrograms.get("atari").filename'),'work.atr');
});
test('ATR changed project during a snapshot prevents stale import even after discard approval',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=66;const gate=deferred();e.setDiskCaptureGate(gate);const program=atari800Program();e.e.programFile.fire('change',{target:{files:[{name:'replacement.xex',size:program.length,arrayBuffer:async()=>program.buffer}],value:'file'}});await until(()=>e.value('diskBusy'));edit(e,'newer source');gate.resolve();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardContinue.click();await flush();assert.equal(a.stops,0);assert.equal(a.status.state,'running');assert.equal(e.value('lastBuild.filename'),'work.atr');
});
test('ATR pagehide never silently discards live writable disk',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=67;e.window.fire('pagehide');await flush();assert.equal(a.stops,0);assert.equal(a.status.state,'paused');assert.equal(a.disk.bytes[160],67);assert.equal(e.window.fire('beforeunload').prevented,true);
});
test('ATR capture failure blocks teardown without claiming unsaved bytes were saved',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=68;a.captureDisk=async()=>{throw new Error('Snapshot unavailable');};e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);assert.equal(a.stops,0);assert.equal(a.status.state,'paused');assert.match(e.e.atariDiscardError.textContent,/Snapshot unavailable/);assert.equal(e.diskSaves.length,0);e.e.atariDiscardCancel.click();await flush();assert.equal(a.status.state,'running');
});

test('ATR writable history remains guarded after snapshot reports readonly',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=71;a.disk.writable=false;e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);assert.equal(e.value('atariDisk.writable'),false);assert.equal(e.value('atariDisk.mayHaveWrites'),true);e.e.atariDiscardCancel.click();await flush();assert.equal(e.window.fire('beforeunload').prevented,true);e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);assert.equal(a.stops,0);e.e.atariDiscardContinue.click();await until(()=>a.stops===1);
});
test('ATR BASIC boot option is explicit and baseline predates startup writes',async()=>{
 const e=await readyAtari800();await importAtariDisk(e);assert.equal(e.e.atariDiskBasic.checked,false);e.e.atariDiskBasic.checked=true;e.e.atariDiskWritable.checked=true;e.e.nativeRunBtn.click();await until(()=>e.instances.length===1);const a=e.instances[0];a.disk.bytes[160]=73;await until(()=>!e.value('starting'));assert.equal(a.args.basicEnabled,true);assert.equal(e.value('atariDisk.baseline[160]'),0);e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);assert.equal(a.stops,0);
});
test('ATR unavailable recovery requires explicit discard and does not export stale bytes',async()=>{
 const {e,a}=await bootAtariDisk();a.status.state='error';a.captureDisk=async()=>{throw new Error('Worker crashed');};e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);assert.match(e.e.atariDiscardError.textContent,/Recovery may be unavailable.*unsaved writes may be lost/);const count=e.document.downloads.length;e.e.atariDiscardExport.click();await flush();assert.equal(e.document.downloads.length,count);assert.equal(a.stops,0);e.e.atariDiscardContinue.click();await until(()=>a.stops===1);
});
test('ATR recovered error-state bytes can be saved without altering native original',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=75;a.status.state='error';e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===1&&!e.value('diskBusy'));assert.equal(e.diskSaves[0].bytes[160],75);assert.equal(e.value('lastBuild.program[160]'),0);assert.equal(a.status.state,'error');e.e.stopBtn.click();await until(()=>a.stops===1);assert.equal(e.e.atariDiscardDialog.open,false);
});

test('ATR saved-copy deletion is explicit, preserves mounted disk, and next save creates a new ID',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes[160]=81;e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===1&&!e.value('diskBusy'));const id=e.diskSaves[0].id;e.e.atariSavedOpen.click();await until(()=>e.e.atariSavedList.children.length===1);const remove=e.e.atariSavedList.children[0].children[2];e.setConfirm(false);remove.click();await flush();assert.equal(e.diskRecords.has(id),true);e.setConfirm(true);remove.click();await until(()=>!e.diskRecords.has(id)&&!e.value('diskBusy'));assert.equal(a.stops,0);assert.equal(a.disk.bytes[160],81);assert.equal(e.value('atariDisk.savedId'),undefined);assert.equal(e.value('atariDisk.baseline[160]'),0);e.e.atariSavedDialog.close();e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===2&&!e.value('diskBusy'));assert.notEqual(e.diskSaves[1].id,id);assert.equal(e.diskSaves[1].bytes[160],81);
});
test('ATR saved-copy deletion refuses a newer revision written in another tab',async()=>{
 const {e,a}=await bootAtariDisk();e.e.atariDiskSave.click();await until(()=>e.diskSaves.length===1&&!e.value('diskBusy'));const id=e.diskSaves[0].id;e.e.atariSavedOpen.click();await until(()=>e.e.atariSavedList.children.length===1);e.diskRecords.get(id).revision=2;e.e.atariSavedList.children[0].children[2].click();await until(()=>!e.value('diskBusy'));assert.equal(e.diskRecords.has(id),true);assert.equal(e.diskRecords.get(id).revision,2);assert.match(e.e.atariSavedError.textContent,/CONFLICT/);assert.equal(a.stops,0);assert.equal(e.value('atariDisk.savedId'),id);
});

test('ATR unsupported self-format remains exportable after strict local save rejects it',async()=>{
 const {e,a}=await bootAtariDisk();a.disk.bytes=new Uint8Array(144);a.disk.bytes.set([0x96,2,8,0,128,0]);e.e.stopBtn.click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardSave.click();await flush();assert.equal(e.diskSaves.length,0);assert.match(e.e.atariDiscardError.textContent,/400 bytes/);assert.equal(a.stops,0);e.e.atariDiscardExport.click();assert.equal(e.document.downloads.at(-1).download,'work-current.atr');assert.equal(e.e.atariDiscardDialog.open,true);e.e.atariDiscardCancel.click();await flush();assert.equal(a.disk.bytes.length,144);assert.equal(a.status.state,'running');
});

test('ATR dirty guard remains cancellable after clean Room menu navigation',async()=>{
 const {e,a}=await bootAtariDisk();const source=e.e.source.value;a.disk.bytes[160]=92;
 e.e.roomControlsOpen.click();e.e.roomMachines.click();assert.equal(e.e.roomControlsDialog.open,false);assert.equal(e.document.activeElement,e.e.machineSelector);
 e.machine('gameboy').click();await until(()=>e.e.atariDiscardDialog.open);assert.equal(e.value('controller.current'),'atari');
 e.document.fire('keydown',{key:'?',target:e.e.viewport});assert.equal(e.e.roomControlsDialog.open,false);
 e.e.atariDiscardDialog.fire('cancel');await flush();assert.equal(a.status.state,'running');assert.equal(a.disk.bytes[160],92);assert.equal(a.stops,0);assert.equal(e.e.source.value,source);
});
test('ATR project load through Room menu keeps runtime changes on cancel and exact source intact',async()=>{
 const {e,a}=await bootAtariDisk();const source=e.e.source.value;e.e.saveBtn.click();await flush();a.disk.bytes[160]=93;
 e.e.roomControlsOpen.click();e.e.disksOpen.click();await flush();assert.equal(e.e.roomControlsDialog.open,false);assert.equal(e.e.diskDialog.open,true);
 e.e.diskList.children[0].children[1].click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardCancel.click();await flush();assert.equal(e.e.diskDialog.open,true);assert.equal(e.e.source.value,source);assert.equal(a.disk.bytes[160],93);assert.equal(a.stops,0);
});
test('ATR physical key forwarding keeps console keys distinct from Return and project source',async()=>{
 const {e,a}=await bootAtariDisk();const source=e.e.source.value;e.e.atariInputMode.value='keyboard';e.e.atariInputMode.fire('change');
 for(const code of ['F2','F3','F4','Backquote','KeyA','Enter']){e.physicalKey(code,true);e.physicalKey(code,false);assert.deepEqual(a.keys.slice(-2),[[code,true],[code,false]]);}
 assert.equal(e.e.source.value,source);assert.equal(e.value('held.size'),0);assert.equal(e.value('lastBuild.program[160]'),0);
});

test('merged Room keeps a separate DOS workspace alongside C64 and protected Atari controls',()=>{
 const html=read('room.html'),room=html.match(/<dialog id="roomControlsDialog"[\s\S]*?<\/dialog>/)[0];
 assert.match(room,/<a href="\/browser-dos.html" target="_blank" rel="noopener noreferrer">DOS files, shell &amp; disks/);
 for(const id of ['c64Boot','c64Mute','c64InputMode','c64JoystickPort','atariDiskSave','atariDiskExport','atariDiscardDialog','ideFullscreen','ideSplit'])assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 assert.equal([...html.matchAll(/data-machine="/g)].length,7);
});
test('switching a dirty Atari disk to C64 cannot bypass disk and source cancellation',async()=>{
 const e=await ready(false,{c64Ready:true});e.machine('atari').click();respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');await flush();
 const original=await importAtariDisk(e);e.e.atariDiskWritable.checked=true;e.e.nativeRunBtn.click();await until(()=>e.instances.length===1&&!e.value('starting'));
 const a=e.instances[0];a.disk.bytes[160]=96;edit(e,'keep this Atari source');e.e.c64Boot.click();await flush();assert.equal(e.instances.length,1);assert.equal(a.stops,0);
 e.e.roomControlsOpen.click();e.e.roomMachines.click();e.machine('c64').click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardCancel.click();await flush();assert.equal(a.status.state,'running');assert.equal(a.disk.bytes[160],96);assert.equal(e.e.source.value,'keep this Atari source');
 e.machine('c64').click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardContinue.click();await until(()=>e.e.switchDialog.open);e.e.cancelSwitch.click();await flush();assert.equal(a.status.state,'running');assert.equal(a.stops,0);assert.equal(e.value('controller.current'),'atari');
 e.machine('c64').click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardContinue.click();await until(()=>e.e.switchDialog.open);e.e.discardSwitch.click();await until(()=>e.value('controller.current')==='c64');respond(e.requests.at(-1),'.segment "CODE"\nloop: jmp loop');await flush();
 assert.equal(a.stops,1);assert.deepEqual([...e.value('nativePrograms.get("atari").program')],[...original]);assert.equal(e.e.c64Options.hidden,false);assert.equal(e.e.atariOptions.hidden,true);
 const source=e.e.source.value;e.e.c64Boot.click();await until(()=>e.instances.length===2&&!e.value('starting'));assert.equal(e.instances[1].args.program,undefined);assert.equal(e.e.source.value,source);assert.equal(e.diskSaves.length,0);
});

test('teardown list works without WebGL, preserves source, and returns to the room menu',async()=>{
 const e=await ready(false,{sceneFailure:'unavailable'});
 const source=e.e.source.value;
 e.e.roomControlsOpen.click();e.e.teardownOpen.click();
 assert.equal(e.e.roomControlsDialog.open,false);
 assert.equal(e.e.teardownPanel.hidden,false);
 assert.ok(e.e.teardownZoom.hidden);
 assert.match(e.e.teardownPhotoStatus.textContent,/3D is unavailable/);
 e.e.teardownViews.children.find(b=>b.textContent==='LCD-06 display (detached)').click();
 assert.match(e.e.teardownCredit.href,/G24364283/);
 e.e.teardownViews.children[0].click();
 assert.equal(e.e.teardownTitle.textContent,'Original Game Boy · DMG-CPU-04');
 e.e.teardownParts.firstChild.click();
 assert.match(e.e.teardownChipInfo.textContent,/same chip|contains the logic/i);
 assert.equal(e.e.teardownParts.firstChild.getAttribute('aria-pressed'),'true');
 e.e.teardownClose.click();
 assert.equal(e.e.teardownPanel.hidden,true);
 assert.equal(e.e.source.value,source);
});
test('an active teardown keeps its selected board and part when WebGL fails',async()=>{
 const e=await ready(false);
 e.value("teardownUi.update({id:'gameboy',spec:TEARDOWNS.gameboy,view:'gameboy-lcd',level:'board',selected:'speaker',hovered:null,photoStatus:'loading'})");
 assert.equal(e.e.teardownPanel.hidden,true,'immersive mode never opens the catalog automatically');
 e.failScene(new Error('GPU lost'));
 assert.equal(e.e.teardownPanel.hidden,false);
 assert.match(e.e.teardownCredit.href,/G24364283/);
 assert.match(e.e.teardownPhotoStatus.textContent,/3D is unavailable/);
 assert.match(e.e.teardownChipInfo.textContent,/amplified/);
 e.e.teardownClose.click();assert.ok(e.e.teardownPanel.hidden);
});
// DOS and Atari 800 source-debug preflight. These call startOptInDebug() directly (the function behind the editor Debug
// button) so the compile double stays pending while the previous program is still alive. Fake adapters and compilers only.
const DOS_DEBUG_SOURCE='org 100h\nmov ax,3\ninc ax';
async function readyRunningDos(){
 const env=await ready(false);await env.value("requestMachine('dos',{keepEditor:true})");edit(env,DOS_DEBUG_SOURCE);
 const old=await start(env);assert.equal(env.value('adapter'),old);assert.equal(old.status.state,'running');
 return {env,old,output:env.value('lastBuild'),builds:env.builds.length};
}
const dosPreflightBuild={program:Uint8Array.from([0xb8,3,0,0x40]),diagnostics:[],debugInfo:{format:'nasm-com-lines-v1',locations:[[0x100,2,3],[0x103,3,1]]}};
function assertDebugRunKept(env,old,output){
 assert.equal(old.stops,0);assert.equal(old.status.state,'running');assert.equal(env.value('adapter'),old);assert.equal(env.instances.length,1);
 assert.equal(env.value('lastBuild'),output);assert.equal(env.value('starting'),false);assert.equal(env.value('stopping'),false);assert.equal(env.value('debugPreflightPending'),false);
}
test('DOS debug preflight rejects legacy source and compiler errors while the previous program keeps running',async()=>{
 const {env,old,output,builds}=await readyRunningDos();
 edit(env,'.code16\nmov ax,1');
 await env.value('startOptInDebug()');
 assert.equal(env.builds.length,builds,'legacy source is refused before any compile');
 assert.match(env.e.status.textContent,/legacy GNU AS/);assert.match(env.e.diagnostics.textContent,/legacy GNU AS/);
 assertDebugRunKept(env,old,output);
 edit(env,'org 100h\nmov ax,1');
 const launch=env.value('startOptInDebug()');
 await until(()=>env.builds.length===builds+1);
 assert.equal(env.builds.at(-1).options.debug,true);assert.equal(old.stops,0,'the running program is kept while the check is pending');assert.equal(env.value('debugPreflightPending'),true);
 env.builds.at(-1).reject(Object.assign(new Error('nasm: error: bogus operand'),{diagnostics:['line 2: bogus operand']}));
 await launch;await flush();
 assert.match(env.e.status.textContent,/bogus operand/);assert.match(env.e.diagnostics.textContent,/bogus operand/);
 assert.equal(env.builds.length,builds+1,'a rejected preflight never compiles a second time');
 assertDebugRunKept(env,old,output);
});
test('valid DOS debug preflight keeps the old run until ready, then starts the checked build exactly once',async()=>{
 const {env,old,builds}=await readyRunningDos();
 const launch=env.value('startOptInDebug()');
 await until(()=>env.builds.length===builds+1);
 assert.equal(env.builds.at(-1).options.debug,true);assert.equal(old.stops,0);assert.equal(env.value('adapter'),old);assert.equal(env.instances.length,1);
 env.builds.at(-1).resolve(dosPreflightBuild);
 await launch;await flush();
 assert.equal(old.stops,1);assert.equal(env.instances.length,2);assert.equal(env.builds.length,builds+1,'the launch reuses the preflight build');
 const next=env.instances[1];assert.equal(env.value('adapter'),next);assert.equal(next.args.debug,true);assert.deepEqual([...next.args.program],[0xb8,3,0,0x40]);
 assert.equal(env.value('starting'),false);assert.equal(env.value('debugPreflightPending'),false);assert.ok(env.value('dosDebugLines.size')>0);
});
test('DOS debug preflight is superseded by an edit that is reverted during the wait',async()=>{
 const {env,old,output,builds}=await readyRunningDos();
 const identity=env.value('projectContentIdentity(controller.project)'),revision=env.value('documentRevision');
 const launch=env.value('startOptInDebug()');
 await until(()=>env.builds.length===builds+1);
 edit(env,DOS_DEBUG_SOURCE+'\nnop');edit(env,DOS_DEBUG_SOURCE);
 assert.equal(env.value('projectContentIdentity(controller.project)'),identity,'the source content is back to what was checked');
 assert.ok(env.value('documentRevision')>revision,'the document revision still records the edit');
 env.builds.at(-1).resolve(dosPreflightBuild);
 await launch;await flush();
 assert.match(env.e.status.textContent,/Debug launch cancelled/);assert.equal(env.builds.length,builds+1);
 assertDebugRunKept(env,old,output);
});
test('DOS debug preflight respects the disk save guard and never stops the program',async()=>{
 const {env,old,output,builds}=await readyRunningDos();
 const launch=env.value('startOptInDebug()');
 await until(()=>env.builds.length===builds+1);
 env.value('diskBusy=true');
 try{env.builds.at(-1).resolve(dosPreflightBuild);await launch;await flush();}finally{env.value('diskBusy=false');}
 assert.match(env.e.status.textContent,/Debug launch cancelled/);assert.equal(env.builds.length,builds+1);
 assertDebugRunKept(env,old,output);
});
test('Atari 800 debug preflight compile failure keeps the running program and starts nothing',async()=>{
 const e=await readyAtari800();e.e.startBtn.click();await until(()=>e.builds.length===1);
 e.builds[0].resolve({program:atari800Program(),diagnostics:[]});await until(()=>e.instances.length===1&&!e.value('starting'));
 const old=e.instances[0],output=e.value('lastBuild');assert.equal(e.value('controller.current'),'atari');
 edit(e,'.segment "CODE"\nloop: jmp missing');
 const launch=e.value('startOptInDebug()');
 await until(()=>e.builds.length===2);
 assert.equal(old.stops,0);assert.equal(e.value('debugPreflightPending'),true);
 e.builds[1].reject(Object.assign(new Error('ca65: error: undefined symbol missing'),{diagnostics:[]}));
 await launch;await flush();
 assert.match(e.e.status.textContent,/undefined symbol missing/);assert.equal(e.builds.length,2);
 assertDebugRunKept(e,old,output);
});
// Optional read-only CD (drive D:) for DOS source debugging. These cases use the fake adapter and compiler doubles above, so they
// check room state and the exact arguments handed to the adapter. They are not a real v86/FreeDOS or browser test.
async function isoFixture(...args){
 const {createIsoFixture}=await import(require('node:url').pathToFileURL(path.join(root,'tests','fixtures','iso9660.mjs')).href);
 return createIsoFixture(...args);
}
function isoFile(bytes,name='debug.iso',{size=bytes.length,gate=null}={}){
 const file={name,size,reads:0,async arrayBuffer(){file.reads++;if(gate)await gate.promise;return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);}};
 return file;
}
async function chooseCd(env,file){env.e.dosCdFile.files=[file];env.e.dosCdFile.fire('change');await flush();}
async function readyDos(){const env=await ready(false);await env.value("requestMachine('dos',{keepEditor:true})");edit(env,DOS_DEBUG_SOURCE);return env;}
test('DOS CD controls are labelled, local-only and usable in the DOS debugger before any launch',async()=>{
 const pane=read('room.html').split('<details id="liveDosDebug"')[1].split('</details>')[0];
 assert.match(pane,/<legend>Read-only CD image \(drive D:\)<\/legend>/);
 assert.match(pane,/<button id="dosCdChoose" type="button"[^>]*>Choose CD image…<\/button>/);
 assert.match(pane,/<input id="dosCdFile" type="file" accept="\.iso" hidden aria-label="[^"]*\.iso[^"]*">/);
 assert.match(pane,/<button id="dosCdClear" type="button" disabled[^>]*>Clear CD<\/button>/);
 assert.match(pane,/<p id="dosCdStatus" role="status" aria-live="polite">/);
 assert.doesNotMatch(pane,/<input[^>]*id="dosCdFile"[^>]*(multiple|webkitdirectory|capture)/);
 const env=await readyDos(),e=env.e;
 assert.equal(env.value('!!adapter'),false,'no DOS session exists yet');
 assert.equal(e.liveDosDebug.hidden,false);assert.equal(e.dosCdChoose.disabled,false);assert.equal(e.dosCdClear.disabled,true);
 assert.match(e.dosCdStatus.textContent,/No CD image/);
 let picks=0;e.dosCdFile.addEventListener('click',()=>picks++);
 e.source.focus();e.dosCdChoose.click();
 assert.equal(picks,1,'the visible action opens the native file picker');assert.equal(env.document.activeElement,e.source,'opening the picker does not move focus');
});
test('without a CD, debug launches and ordinary Build & Run carry no CD, and a selected CD never reaches an ordinary run',async()=>{
 const env=await readyDos(),e=env.e;
 const launch=env.value('startOptInDebug()');await until(()=>env.builds.length===1);
 assert.equal(env.builds[0].options.debug,true);env.builds[0].resolve(dosPreflightBuild);await launch;await flush();
 let args=env.instances[0].args;assert.equal(args.debug,true);assert.equal('isoImage' in args,false);
 await env.value('stopSession(false)');
 await chooseCd(env,isoFile(await isoFixture()));
 assert.equal(env.value('dosCd.filename'),'debug.iso');
 e.startBtn.click();await until(()=>env.builds.length===2);
 assert.notEqual(env.builds[1].options.debug,true);env.builds[1].resolve(dosPreflightBuild);await until(()=>env.instances.length===2&&!env.value('starting'));
 args=env.instances[1].args;assert.equal('isoImage' in args,false);assert.equal('debug' in args,false);
 assert.equal(env.value('dosCd.filename'),'debug.iso','the selection is kept for a later debug launch');
});
test('a valid CD reaches the next DOS debug launch as exact bytes, leaves the running program alone and is never stored or sent',async()=>{
 const {env,old,builds}=await readyRunningDos(),e=env.e;
 const iso=await isoFixture([{name:'README.TXT',contents:new TextEncoder().encode('debug cd bytes\r\n')},{name:'DATA.BIN',contents:Uint8Array.from({length:5000},(_,i)=>(i*7)&255)}]);
 const requests=env.requests.length,keys=[...env.storage.keys()].join();
 e.source.focus();
 await chooseCd(env,isoFile(iso,'Debug Disc.ISO'));
 assert.equal(env.document.activeElement,e.source,'choosing a CD does not move focus');
 assert.equal(env.value('dosCd.filename'),'Debug Disc.ISO');
 for(const text of ['Debug Disc.ISO',`${iso.length} bytes`,'SECOND_LIFE','2 files','read-only','next Start debugging only','running DOS session keeps its current drives'])assert.ok(e.dosCdStatus.textContent.includes(text),text);
 assert.equal(old.stops,0);assert.equal(old.status.state,'running');assert.equal(env.value('adapter'),old);assert.equal('isoImage' in old.args,false,'the running guest is not given the CD');
 const launch=env.value('startOptInDebug()');await until(()=>env.builds.length===builds+1);
 env.builds.at(-1).resolve(dosPreflightBuild);await launch;await flush();
 assert.equal(old.stops,1);const args=env.instances[1].args;assert.equal(args.debug,true);
 assert.ok(args.isoImage instanceof Uint8Array);assert.deepEqual(Buffer.from(args.isoImage),Buffer.from(iso));
 assert.notEqual(args.isoImage,env.value('dosCd.bytes'),'the launch owns its own copy');
 for(const key of ['diskImage','diskImageB','hardDiskImage','files','shell','snapshot','diskWritable'])assert.equal(key in args,false,'no other media: '+key);
 assert.equal(env.requests.length,requests,'no network request');assert.equal([...env.storage.keys()].join(),keys,'nothing is saved');
 assert.deepEqual(Buffer.from(env.value('dosCd.bytes')),Buffer.from(iso),'the selected bytes are unmodified');
});
test('while a debug launch starts the CD controls are frozen, the launch keeps its image and a changed selection cancels it',async()=>{
 const env=await readyDos(),e=env.e;
 const first=await isoFixture(),second=await isoFixture([{name:'OTHER.TXT',contents:new TextEncoder().encode('second\r\n')}]);
 await chooseCd(env,isoFile(first,'first.iso'));
 const launch=env.value('startOptInDebug()');await until(()=>env.builds.length===1);
 assert.equal(env.value('starting'),true);assert.equal(e.dosCdChoose.disabled,true);assert.equal(e.dosCdClear.disabled,true);
 const late=isoFile(second,'second.iso');await chooseCd(env,late);
 assert.equal(late.reads,0,'a frozen picker reads nothing');assert.equal(env.value('dosCd.filename'),'first.iso');assert.match(e.dosCdStatus.textContent,/Not changed: wait for the current launch/);
 e.dosCdClear.click();assert.equal(env.value('dosCd.filename'),'first.iso');
 env.builds[0].resolve(dosPreflightBuild);await launch;await flush();
 assert.deepEqual(Buffer.from(env.instances[0].args.isoImage),Buffer.from(first));
 await env.value('stopSession(false)');
 // A selection change that slips through (forced here) cancels the launch instead of silently changing it.
 const instances=env.instances.length;
 const again=env.value('startOptInDebug()');await until(()=>env.builds.length===2);
 env.value('dosCdRevision++');
 env.builds[1].resolve(dosPreflightBuild);await again;await flush();
 assert.equal(env.instances.length,instances,'no adapter is started');assert.equal(env.value('starting'),false);assert.match(e.status.textContent,/CD image selection changed/);
});
test('an invalid CD choice keeps the previous selection, running program, last build and saved Play State',async()=>{
 const {env,old,output}=await readyRunningDos(),e=env.e;
 const good=await isoFixture();await chooseCd(env,isoFile(good,'good.iso'));
 env.value('playStateSlot={adapter,epoch:runtimeEpoch,marker:"keep"}');
 const keep=()=>({adapter:env.value('adapter'),build:env.value('lastBuild'),slot:env.value('playStateSlot'),cd:env.value('dosCd'),revision:env.value('dosCdRevision'),epoch:env.value('runtimeEpoch')});
 const before=keep();
 const corrupt=good.slice();corrupt[16*2048+1]^=1;
 const cases=[
  ['wrong extension',isoFile(good,'notes.txt'),/ending in \.iso/,0],
  ['not sector sized',isoFile(good.subarray(0,good.length-1),'short.iso'),/sectors/,0],
  ['too small',isoFile(good.subarray(0,2048*10),'tiny.iso'),/sectors/,0],
  ['too large',isoFile(good,'huge.iso',{size:33*1024*1024}),/at most 32 MiB/,0],
  ['not an ISO',isoFile(new Uint8Array(40*2048),'zero.iso'),/volume descriptor/,1],
  ['corrupted descriptor',isoFile(corrupt,'bad.iso'),/volume descriptor/,1],
  ['size changed while read',isoFile(good,'swap.iso',{size:good.length+2048}),/changed while it was read/,1],
 ];
 for(const [label,file,pattern,reads] of cases){
  await chooseCd(env,file);
  assert.equal(file.reads,reads,label+': bytes are read only after the cheap checks');
  assert.match(e.dosCdStatus.textContent,/Not changed/,label);assert.match(e.dosCdStatus.textContent,pattern,label);assert.ok(e.dosCdStatus.textContent.includes('good.iso'),label+': previous selection still shown');
  const after=keep();for(const key of Object.keys(before))assert.equal(after[key],before[key],label+': '+key);
  assert.equal(old.stops,0,label);assert.equal(env.value('dosCdBusy'),false,label);
 }
 assert.equal(env.value('lastBuild'),output);
 const other=await isoFixture([{name:'OTHER.TXT',contents:new TextEncoder().encode('x')}]);
 await chooseCd(env,isoFile(other,'other.iso'));
 assert.equal(env.value('dosCd.filename'),'other.iso');assert.equal(env.value('dosCdRevision'),before.revision+1);assert.doesNotMatch(e.dosCdStatus.textContent,/Not changed/);
 for(const key of ['adapter','build','slot','epoch'])assert.equal(keep()[key],before[key],'a valid choice also leaves '+key+' alone');
 e.dosCdClear.click();
 assert.equal(env.value('dosCd'),null);assert.equal(env.value('dosCdRevision'),before.revision+2);assert.match(e.dosCdStatus.textContent,/No CD image/);
 for(const key of ['adapter','build','slot','epoch'])assert.equal(keep()[key],before[key],'Clear leaves '+key+' alone');
 const launch=env.value('startOptInDebug()');await until(()=>env.builds.length>=2);
 env.builds.at(-1).resolve(dosPreflightBuild);await launch;await flush();
 assert.equal('isoImage' in env.instances[1].args,false,'a cleared CD is not mounted');
 assert.equal((await ready(false)).value('dosCd'),null,'a fresh page starts with no CD');
});
test('a CD read overtaken by a stop or a launch is dropped, and a debug launch waits for a pending read',async()=>{
 const env=await readyDos(),e=env.e,iso=await isoFixture(),gate=deferred();
 e.source.focus();
 e.dosCdFile.files=[isoFile(iso,'slow.iso',{gate})];e.dosCdFile.fire('change');await flush();
 assert.equal(env.value('dosCdBusy'),true);assert.equal(e.dosCdChoose.disabled,true);assert.equal(e.dosCdClear.disabled,true);
 await env.value('startOptInDebug()');
 assert.equal(env.builds.length,0,'no build starts while the CD is being checked');assert.match(e.status.textContent,/Wait for the CD image check/);
 await env.value('stopSession(false)');
 gate.resolve();await flush();
 assert.equal(env.value('dosCd'),null);assert.equal(env.value('dosCdBusy'),false);assert.match(e.dosCdStatus.textContent,/Not changed: the machine, a launch or the selection changed/);
 const gate2=deferred();
 e.dosCdFile.files=[isoFile(iso,'slow2.iso',{gate:gate2})];e.dosCdFile.fire('change');await flush();
 e.startBtn.click();await until(()=>env.builds.length===1);
 gate2.resolve();await flush();
 assert.equal(env.value('dosCd'),null,'a normal launch that started during the read supersedes it');assert.match(e.dosCdStatus.textContent,/Not changed/);
 env.builds[0].resolve(dosPreflightBuild);await until(()=>env.instances.length===1&&!env.value('starting'));
 assert.equal('isoImage' in env.instances[0].args,false);assert.equal(env.document.activeElement,e.source,'no focus was taken');
});

// Optional read-only D1 disk for Atari 800 source debugging. These cases use the fake adapter and compiler doubles above, so they
// check room state and the exact arguments handed to the adapter. The debug source-map helper is replaced by a stub, so they cover
// the D1 plumbing only. They are not a real Atari800/WASM, SIO or browser test.
function atariD1Image(sectors=720,seed=1){
 const bytes=new Uint8Array(16+sectors*128),paragraphs=sectors*8;
 bytes.set([0x96,2,paragraphs&255,(paragraphs>>8)&255,128,0,(paragraphs>>16)&255,(paragraphs>>24)&255]);
 for(let i=16;i<bytes.length;i++)bytes[i]=(i*seed+(i>>8))&255;
 return bytes;
}
async function chooseD1(env,file){env.e.atariD1File.files=[file];env.e.atariD1File.fire('change');await flush();}
const atariDebugBuild=()=>({program:atari800Program(),diagnostics:[]});
async function readyAtariD1(){
 const env=await readyAtari800();
 env.value('prepareSourceDebugMaps=(id,build)=>({atariBuild:build,atariLines:new Map(),dosBuild:null,dosLines:null})');
 return env;
}
async function runAtariOrdinary(env){
 env.e.startBtn.click();await until(()=>env.builds.length===1);env.builds[0].resolve(atariDebugBuild());
 await until(()=>env.instances.length===1&&!env.value('starting'));return env.instances[0];
}
test('Atari D1 controls are labelled, local-only and usable in the Atari debugger before any launch',async()=>{
 const pane=read('room.html').split('<details id="liveAtari800Debug"')[1].split('</details>')[0];
 assert.match(pane,/<legend>Read-only D1 disk<\/legend>/);
 assert.match(pane,/<button id="atariD1Choose" type="button"[^>]*>Choose D1 disk…<\/button>/);
 assert.match(pane,/<input id="atariD1File" type="file" accept="\.atr" hidden aria-label="[^"]*\.atr[^"]*">/);
 assert.match(pane,/<button id="atariD1Clear" type="button" disabled[^>]*>Clear D1<\/button>/);
 assert.match(pane,/<p id="atariD1Status" role="status" aria-live="polite">/);
 assert.match(pane,/<p id="atariD1Help">[^<]*up to 16 MiB[^<]*read-only as D1[^<]*next Start debugging only[^<]*Not uploaded, not saved[^<]*<\/p>/);
 assert.doesNotMatch(pane,/<input[^>]*id="atariD1File"[^>]*(multiple|webkitdirectory|capture)/);
 const env=await readyAtari800(),e=env.e;
 assert.equal(env.value('!!adapter'),false,'no Atari session exists yet');
 assert.equal(e.liveAtari800Debug.hidden,false);assert.equal(e.atariD1Choose.disabled,false);assert.equal(e.atariD1Clear.disabled,true);
 assert.match(e.atariD1Status.textContent,/No D1 disk/);assert.notEqual(e.atariD1File,e.programFile,'not the ATR/XEX import input');
 let picks=0;e.atariD1File.addEventListener('click',()=>picks++);
 e.source.focus();e.atariD1Choose.click();
 assert.equal(picks,1,'the visible action opens the native file picker');assert.equal(env.document.activeElement,e.source,'opening the picker does not move focus');
});
test('without a D1 disk debug launches carry none, and a selected D1 never reaches ordinary, ATR or BASIC runs',async()=>{
 const env=await readyAtariD1(),e=env.e;
 const launch=env.value('startOptInDebug()');await until(()=>env.builds.length===1);
 env.builds[0].resolve(atariDebugBuild());await launch;await flush();
 let args=env.instances[0].args;assert.equal(args.debug,true);assert.equal('readOnlyDisk' in args,false);
 await env.value('stopSession(false)');
 const shown=e.atariDiskStatus.textContent,exportState=e.binaryBtn.disabled;
 await chooseD1(env,isoFile(atariD1Image(),'d1.atr'));
 assert.equal(env.value('atariD1.filename'),'d1.atr');
 assert.equal(env.value('nativePrograms.has("atari")'),false,'not an ATR import');assert.equal(env.value('atariDisk'),null,'no legacy disk tracking');
 assert.equal(e.atariDiskStatus.textContent,shown);assert.equal(e.binaryBtn.disabled,exportState);
 e.startBtn.click();await until(()=>env.builds.length===2);
 env.builds[1].resolve(atariDebugBuild());await until(()=>env.instances.length===2&&!env.value('starting'));
 args=env.instances[1].args;assert.equal(args.debug,false);assert.equal('readOnlyDisk' in args,false,'ordinary Build & Run');
 await env.value('stopSession(false)');
 const bytes=await importAtariDisk(env);
 e.nativeRunBtn.click();await until(()=>env.instances.length===3&&!env.value('starting'));
 args=env.instances[2].args;assert.equal(args.filename,'work.atr');assert.deepEqual([...args.program],[...bytes]);assert.equal('readOnlyDisk' in args,false,'raw ATR boot');
 assert.equal(env.value('atariDisk.filename'),'work.atr');
 await env.value('stopSession(false)');
 e.atariBoot.click();await until(()=>env.instances.length===4&&!env.value('starting'));
 assert.equal('readOnlyDisk' in env.instances[3].args,false,'replacement BASIC boot');
 assert.equal(env.value('atariD1.filename'),'d1.atr','the selection is kept for a later debug launch');
});
test('a valid D1 reaches the next Atari debug launch as exact bytes, read-only with BASIC off, and is never stored, sent or tracked as an ATR',async()=>{
 const env=await readyAtariD1(),e=env.e,old=await runAtariOrdinary(env);
 const image=atariD1Image(720,7),requests=env.requests.length,keys=[...env.storage.keys()].join(),builds=env.builds.length;
 e.source.focus();
 await chooseD1(env,isoFile(image,'My Disk.ATR'));
 assert.equal(env.document.activeElement,e.source,'choosing a disk does not move focus');
 assert.equal(env.value('atariD1.filename'),'My Disk.ATR');
 for(const text of ['My Disk.ATR',`${image.length} bytes`,'720 sectors of 128 bytes','read-only','next Start debugging only','running Atari session keeps its current drives'])assert.ok(e.atariD1Status.textContent.includes(text),text);
 assert.equal(old.stops,0);assert.equal(old.status.state,'running');assert.equal(env.value('adapter'),old);assert.equal('readOnlyDisk' in old.args,false,'the running guest is not given the disk');
 // Both ordinary-run options are on, so only the debug launch itself can force them off.
 e.atariDiskWritable.checked=true;e.atariDiskBasic.checked=true;
 const launch=env.value('startOptInDebug()');await until(()=>env.builds.length===builds+1);
 assert.equal(old.stops,0,'the running program is kept while the debug build is checked');
 env.builds.at(-1).resolve(atariDebugBuild());await launch;await flush();
 assert.equal(old.stops,1);const next=env.instances[1],args=next.args;assert.equal(env.value('adapter'),next);
 assert.equal(args.debug,true);assert.equal(args.filename,'PROGRAM.XEX');assert.deepEqual([...args.program],[...atari800Program()]);
 assert.equal(args.diskWritable,false);assert.equal(args.basicEnabled,false);
 assert.ok(args.readOnlyDisk instanceof Uint8Array);assert.deepEqual(Buffer.from(args.readOnlyDisk),Buffer.from(image));
 assert.notEqual(args.readOnlyDisk,env.value('atariD1.bytes'),'the launch owns its own copy');
 for(const key of ['isoImage','state','rom'])assert.equal(key in args,false,'no other media: '+key);
 assert.equal(env.value('atariDisk'),null,'no legacy ATR tracking or write permission');assert.equal(env.value('nativePrograms.has("atari")'),false);
 assert.equal(env.value('lastBuild.kind'),'compiled');assert.equal(env.value('lastBuild.filename'),'PROGRAM.XEX');
 assert.equal(e.atariDiskSave.disabled,true);assert.equal(e.atariDiskExport.disabled,true);assert.match(e.atariDiskStatus.textContent,/No ATR disk mounted/);
 assert.equal(env.window.fire('beforeunload').prevented,false);assert.equal(env.diskSaves.length,0);
 assert.match(e.status.textContent,/Started with read-only D1: My Disk\.ATR/);assert.ok(e.atariD1Status.textContent.includes('started with read-only D1 My Disk.ATR'));
 // Regular ATR actions cannot reach the debug session.
 next.status.debugSupported=true;
 try{await env.value('openAtariDisks()');await env.value("diskAction('save')");await env.value("diskAction('export')");}finally{next.status.debugSupported=false;}
 assert.equal(e.atariSavedDialog.open,false);assert.equal(env.diskSaves.length,0);assert.equal(env.document.downloads.length,0);
 assert.equal(env.requests.length,requests,'no network request');assert.equal([...env.storage.keys()].join(),keys,'nothing is saved');
 assert.deepEqual(Buffer.from(env.value('atariD1.bytes')),Buffer.from(image),'the selected bytes are unmodified');
});
test('while an Atari debug launch starts the D1 controls are frozen, the launch keeps its disk and a changed selection cancels it',async()=>{
 const env=await readyAtariD1(),e=env.e;
 const first=atariD1Image(720,3),second=atariD1Image(360,5);
 await chooseD1(env,isoFile(first,'first.atr'));
 const launch=env.value('startOptInDebug()');await until(()=>env.builds.length===1);
 assert.equal(env.value('starting'),true);assert.equal(e.atariD1Choose.disabled,true);assert.equal(e.atariD1Clear.disabled,true);
 const late=isoFile(second,'second.atr');await chooseD1(env,late);
 assert.equal(late.reads,0,'a frozen picker reads nothing');assert.equal(env.value('atariD1.filename'),'first.atr');assert.match(e.atariD1Status.textContent,/Not changed: wait for the current launch/);
 e.atariD1Clear.click();assert.equal(env.value('atariD1.filename'),'first.atr');
 env.builds[0].resolve(atariDebugBuild());await launch;await flush();
 assert.deepEqual(Buffer.from(env.instances[0].args.readOnlyDisk),Buffer.from(first));
 await env.value('stopSession(false)');
 // A selection change that slips through (forced here) cancels the launch instead of silently changing it.
 const instances=env.instances.length;
 const again=env.value('startOptInDebug()');await until(()=>env.builds.length===2);
 env.value('atariD1Revision++');
 env.builds[1].resolve(atariDebugBuild());await again;await flush();
 assert.equal(env.instances.length,instances,'no adapter is started');assert.equal(env.value('starting'),false);assert.match(e.status.textContent,/D1 disk selection changed/);
});
test('an invalid D1 choice keeps the previous selection, running program, last build and saved Play State',async()=>{
 const env=await readyAtariD1(),e=env.e,old=await runAtariOrdinary(env),output=env.value('lastBuild');
 const good=atariD1Image(720,9);await chooseD1(env,isoFile(good,'good.atr'));
 env.value('playStateSlot={adapter,epoch:runtimeEpoch,marker:"keep"}');
 const keep=()=>({adapter:env.value('adapter'),build:env.value('lastBuild'),slot:env.value('playStateSlot'),d1:env.value('atariD1'),revision:env.value('atariD1Revision'),epoch:env.value('runtimeEpoch'),native:env.value('nativePrograms.get("atari")'),disk:env.value('atariDisk')});
 const before=keep(),corrupt=(index,value)=>{const copy=good.slice();copy[index]=value;return copy;};
 const cases=[
  ['wrong extension',isoFile(good,'notes.txt'),/ending in \.atr/,0],
  ['native XEX',isoFile(atari800Program(),'prog.xex'),/ending in \.atr/,0],
  ['too small',isoFile(good.subarray(0,399),'tiny.atr'),/400 bytes to 16 MiB/,0],
  ['too large',isoFile(good,'huge.atr',{size:17*1024*1024}),/400 bytes to 16 MiB/,0],
  ['bad magic',isoFile(corrupt(0,0),'magic.atr'),/Invalid Atari800 ATR magic/,1],
  ['header length mismatch',isoFile(corrupt(2,good[2]^1),'length.atr'),/header length does not match/,1],
  ['unsupported sector size',isoFile(corrupt(4,64),'sector.atr'),/128-byte and 256-byte sectors only/,1],
  ['size changed while read',isoFile(good,'swap.atr',{size:good.length+128}),/changed while it was read/,1],
 ];
 for(const [label,file,pattern,reads] of cases){
  await chooseD1(env,file);
  assert.equal(file.reads,reads,label+': bytes are read only after the cheap checks');
  assert.match(e.atariD1Status.textContent,/Not changed/,label);assert.match(e.atariD1Status.textContent,pattern,label);assert.ok(e.atariD1Status.textContent.includes('good.atr'),label+': previous selection still shown');
  const after=keep();for(const key of Object.keys(before))assert.equal(after[key],before[key],label+': '+key);
  assert.equal(old.stops,0,label);assert.equal(env.value('atariD1Busy'),false,label);
 }
 assert.equal(env.value('lastBuild'),output);
 const other=atariD1Image(360,4);
 await chooseD1(env,isoFile(other,'other.atr'));
 assert.equal(env.value('atariD1.filename'),'other.atr');assert.equal(env.value('atariD1Revision'),before.revision+1);assert.doesNotMatch(e.atariD1Status.textContent,/Not changed/);
 assert.deepEqual(Buffer.from(env.value('atariD1.bytes')),Buffer.from(other));
 for(const key of ['adapter','build','slot','epoch','native','disk'])assert.equal(keep()[key],before[key],'a valid choice also leaves '+key+' alone');
 e.atariD1Clear.click();
 assert.equal(env.value('atariD1'),null);assert.equal(env.value('atariD1Revision'),before.revision+2);assert.match(e.atariD1Status.textContent,/No D1 disk/);
 for(const key of ['adapter','build','slot','epoch','native','disk'])assert.equal(keep()[key],before[key],'Clear leaves '+key+' alone');
 const builds=env.builds.length,launch=env.value('startOptInDebug()');await until(()=>env.builds.length>builds);
 env.builds.at(-1).resolve(atariDebugBuild());await launch;await flush();
 assert.equal('readOnlyDisk' in env.instances[1].args,false,'a cleared D1 is not mounted');
 assert.equal((await readyAtariD1()).value('atariD1'),null,'a fresh page starts with no D1');
});
test('an Atari debug launch beside a writable ATR run honors the save/discard guard and mounts only the selected D1',async()=>{
 const {e,a}=await bootAtariDisk();
 e.value('prepareSourceDebugMaps=(id,build)=>({atariBuild:build,atariLines:new Map(),dosBuild:null,dosLines:null})');
 const good=atariD1Image(720,11);await chooseD1(e,isoFile(good,'d1.atr'));
 a.disk.bytes[160]=42;
 assert.equal(e.e.atariDiscardDialog.open,false,'choosing a D1 never opens the disk guard');assert.equal(a.stops,0);assert.equal(a.status.state,'running');
 const launch=e.value('startOptInDebug()');await until(()=>e.builds.length===1);
 e.builds[0].resolve(atariDebugBuild());await until(()=>e.e.atariDiscardDialog.open);
 assert.equal(a.stops,0,'the unsaved ATR is not stopped before the decision');
 assert.equal(e.e.atariD1Choose.disabled,true);assert.equal(e.e.atariD1Clear.disabled,true);
 const late=isoFile(atariD1Image(360,2),'late.atr');await chooseD1(e,late);
 assert.equal(late.reads,0);assert.equal(e.value('atariD1.filename'),'d1.atr');
 e.e.atariDiscardCancel.click();await launch;await flush();
 assert.match(e.e.status.textContent,/Debug launch cancelled/);assert.equal(a.stops,0);assert.equal(a.status.state,'running');assert.equal(e.instances.length,1);
 assert.equal(a.disk.bytes[160],42);assert.equal(e.value('atariDisk.mayHaveWrites'),true);assert.equal(e.value('atariD1.filename'),'d1.atr');
 assert.equal(e.window.fire('beforeunload').prevented,true,'the writable ATR is still protected');
 const again=e.value('startOptInDebug()');await until(()=>e.builds.length===2);
 e.builds[1].resolve(atariDebugBuild());await until(()=>e.e.atariDiscardDialog.open);
 e.e.atariDiscardContinue.click();await again;await flush();
 assert.equal(a.stops,1);assert.equal(e.instances.length,2);const args=e.instances[1].args;
 assert.equal(args.debug,true);assert.equal(args.diskWritable,false,'the writable ATR option does not leak into the debug run');assert.equal(args.basicEnabled,false);
 assert.deepEqual(Buffer.from(args.readOnlyDisk),Buffer.from(good));assert.equal(e.diskSaves.length,0);
 assert.equal(e.value('atariDisk'),null);assert.equal(e.window.fire('beforeunload').prevented,false,'the debug D1 grants no unsaved-disk permission');
});
test('a D1 read overtaken by a stop or a launch is dropped, and a debug launch waits for a pending read',async()=>{
 const env=await readyAtariD1(),e=env.e,image=atariD1Image(),gate=deferred();
 e.source.focus();
 e.atariD1File.files=[isoFile(image,'slow.atr',{gate})];e.atariD1File.fire('change');await flush();
 assert.equal(env.value('atariD1Busy'),true);assert.equal(e.atariD1Choose.disabled,true);assert.equal(e.atariD1Clear.disabled,true);
 await env.value('startOptInDebug()');
 assert.equal(env.builds.length,0,'no build starts while the disk is being checked');assert.match(e.status.textContent,/Wait for the D1 disk check/);
 await env.value('stopSession(false)');
 gate.resolve();await flush();
 assert.equal(env.value('atariD1'),null);assert.equal(env.value('atariD1Busy'),false);assert.match(e.atariD1Status.textContent,/Not changed: the machine, a launch or the selection changed/);
 const gate2=deferred();
 e.atariD1File.files=[isoFile(image,'slow2.atr',{gate:gate2})];e.atariD1File.fire('change');await flush();
 e.startBtn.click();await until(()=>env.builds.length===1);
 gate2.resolve();await flush();
 assert.equal(env.value('atariD1'),null,'a normal launch that started during the read supersedes it');assert.match(e.atariD1Status.textContent,/Not changed/);
 env.builds[0].resolve(atariDebugBuild());await until(()=>env.instances.length===1&&!env.value('starting'));
 assert.equal('readOnlyDisk' in env.instances[0].args,false);assert.equal(env.document.activeElement,e.source,'no focus was taken');
});
test('the D1 chooser reads nothing while another machine is selected',async()=>{
 const env=await readyAtariD1(),e=env.e;
 env.machine('dos').click();await flush();assert.equal(env.value('controller.current'),'dos');
 const file=isoFile(atariD1Image(),'d1.atr');await chooseD1(env,file);
 assert.equal(file.reads,0);assert.equal(env.value('atariD1'),null);
});

if(require.main===module)(async()=>{({TEARDOWNS}=await import('../src/room-teardown.mjs'));for(const {name,fn} of tests){try{await fn();console.log('PASS',name);}catch(error){console.error('FAIL',name);throw error;}}console.log(`Browser-room UI: ${tests.length} deterministic integration cases passed. No real-browser claim.`);})();
