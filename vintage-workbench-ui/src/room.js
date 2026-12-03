import { bindRoomTeardown } from './room-teardown-ui.mjs';
import {bindSignalLesson} from './signal-lesson.mjs';
import {bindWorkspaceSourceControl} from './workspace-source-control-ui.mjs';
import {bindConsoleInspector} from './console-inspector.mjs';
import {bindC64Debug} from './live-c64-debug.mjs';
import {bindViceDebug,viceProbeIdentity} from './live-c64-vice-debug.mjs';
import {bindWorkspaceSync} from './workspace-sync-ui.mjs';
import {bindAtari2600Debug} from './live-atari2600-debug.mjs';
import {bindIdeDebug} from './ide-debug-workspace.mjs';
import {bindSpectrumDebug} from './live-spectrum-debug.mjs';
import {releaseRuntime} from './runtime-release.mjs';
import {createSupportWindowCoordinator} from './ide-support-windows.mjs';
import {captureMountedDisk, saveMountedDisk, sameDiskBytes} from './atari-disk-session.mjs';
import { createNativeTapController, createNativeClickGuard } from './native-tap.mjs';
import {createLibraryRemixGuide} from './library-remix-guide.mjs';
import {createLibraryBridge} from './game-library-bridge.mjs';
import { createRoomControls } from './room-controls.mjs';
import { createModernWorkbench } from './modern-workbench.mjs';
import { createWorkspaceWorkbench } from './workspace-workbench.mjs';
import { createSpriteFoundry } from './sprite-foundry.mjs';
import { createFirstCreationGuide } from './first-creation-guide.mjs';
import { startXToken } from './first-creation-state.mjs';
import { createRoomController } from './room-controller.js';
import { MAX_PROJECT_BYTES, createProject, parseProject, serializeProject, workspaceFiles, workspaceEntry, projectContentIdentity } from './project-state.js';
import { createProjectStorage, PROJECT_STORAGE_KEY } from './project-storage.mjs';
import { prepareWorkspaceBuild, mapWorkspaceDiagnostics, workspaceBuildCurrent, firstWorkspaceDiagnosticLocation, workspaceDiagnosticReport, MAX_BUILD_PROBLEMS } from './workspace-source.mjs';
import { createRoomScene } from './room-scene.js';
import { createKiroWorkbench } from './kiro-workbench.js';
import { buildRepairQuestion, failureIsCurrent } from './kiro-grounding.mjs';
import { createRoomSurfaces } from './room-surfaces.js';
import { MACHINES, compilers, adapters, adapterLoaders, validators } from './machine-catalog.js';
import { SPECTRUM_MAX_SNAPSHOT_BYTES, validateSpectrumROM } from './emulators/spectrum-format.mjs';
import { ATARI800_MAX_MEDIA_BYTES, ATARI800_MAX_ATR_BYTES, parseAtari800ATR } from './emulators/atari800-media.mjs';
import { createAtari800DiskStore } from './emulators/atari800-disk-store.mjs';
import { ATARI2600_MAX_ROM_BYTES, ATARI2600_BOARDS } from './emulators/atari2600-format.mjs';
import { NES_MAX_ROM_BYTES } from './emulators/nes-format.mjs';
import { DOS_MAX_ISO_BYTES, isDosIsoSize, inspectDosIso } from './emulators/dos-iso.mjs';
import {createC64Workbench} from './c64-workbench.mjs';
import {C64_VICE_MAX_MEDIA_BYTES,C64_VICE_DISK_WRITES_SUPPORTED} from './emulators/c64-vice-media.mjs';
import {C64_MAX_NATIVE_PRG_BYTES} from './emulators/c64-media.mjs';
import { C64_WIDTH, C64_HEIGHT, C64_MAX_PRG_BYTES } from './emulators/c64-format.mjs';

// Source-line mapping is needed only after a build, not to show the room. These
// modules load on demand (and once more at idle) so they stay off the startup
// critical path. A failed load is reported where the mapping is requested.
let debugToolsPromise=null;
function loadDebugTools(){
  return debugToolsPromise??=Promise.all([
    import('./compilers/nasm-com-debug.mjs'),import('./compilers/cc65-debug.mjs'),
    import('./live-debug-source.mjs'),import('./live-nes-debug.mjs'),import('./live-gameboy-debug.mjs'),
  ]).then(([dos,atari,source,nes,gameboy])=>({
    DOS_DEBUG_FORMAT:dos.DOS_DEBUG_FORMAT,ATARI800_DEBUG_FORMAT:atari.ATARI800_DEBUG_FORMAT,
    createDebugSourceMap:source.createDebugSourceMap,createNesDebugSourceMap:nes.createNesDebugSourceMap,
    resolveNesBreakpoints:nes.resolveNesBreakpoints,createLiveGameBoyLineMap:gameboy.createLiveGameBoyLineMap,
  })).catch(error=>{debugToolsPromise=null;throw error;});
}
// Static assets only. Source documents are not emulator snapshots or disk images.
const $ = id => document.getElementById(id);
// Account-free predict/check lesson. It only reads its own dialog and uses isolated workers.
bindSignalLesson({document,location:window.location});
// The game library (catalog, cartridge art) and learning workbench (lesson
// catalog, state) are optional panels. Their modules load on first intent
// (pointer/touch/focus on the toggle, or a click) and are never fetched before
// the room is interactive. Until then this stand-in owns the toggle's click
// handler. The real module attaches its own handler when constructed, so the
// stand-in removes its listeners first and no click is handled twice.
// A failed load is reported in the status line and the next click retries.
function createLazyPanel({toggleId,importModule,construct,show,failure}){
  const toggle=$(toggleId),intents=['pointerdown','focus','pointerenter'];
  let real=null,loading=null,wanted=false,revision=0;
  const detach=()=>{toggle.removeEventListener('click',onClick);for(const name of intents)toggle.removeEventListener(name,preload);};
  const attach=()=>{toggle.addEventListener('click',onClick);for(const name of intents)toggle.addEventListener(name,preload,{passive:true});};
  const ensure=()=>loading??=importModule().then(module=>{
    detach();
    try{real=construct(module);}catch(error){attach();throw error;}
    return real;
  }).catch(error=>{loading=null;throw error;});
  function preload(){void ensure().catch(()=>{});}
  function setOpen(value,options){
    wanted=!!value;
    const intent=++revision;
    if(real)return real.setOpen(value,options);
    toggle.removeAttribute('aria-busy');
    if(!wanted)return;
    toggle.setAttribute('aria-busy','true');
    return ensure().then(panel=>{
      if(revision===intent)show(panel,options);
    }).catch(()=>{
      if(revision===intent){wanted=false;message(failure);}
    }).finally(()=>{if(revision===intent)toggle.removeAttribute('aria-busy');});
  }
  function onClick(){void setOpen(!wanted);}
  attach();
  return {
    get real(){return real;},setOpen,
    // Runs now when loaded, otherwise after the pending open is applied.
    whenOpen(action){
      if(real){action();return;}
      const intent=revision;
      ensure().then(()=>{if(wanted&&intent===revision)action();},()=>{});
    },
  };
}

const STORE_KEY = PROJECT_STORAGE_KEY;
// Browser privacy/site settings may reject the localStorage property itself.
// Resolve it only inside persistence operations, where the existing save/list
// handlers report failures without preventing editing, exports or local builds.
const projectStorage = createProjectStorage({storage:{
  getItem:key=>globalThis.localStorage.getItem(key),
}});
// Only verified local persistence is called saved; imported timestamps alone
// never imply a copy exists in this browser.
const savedProjectContents = new Map();
const projectSlot = project => JSON.stringify([project.machineId,project.name]);
const projectContent = projectContentIdentity;
let documentRevision = 0, importIntent = 0, runtimeEpoch = 0;
let projectReadIntent=0,projectWriteVersion=0,projectListIntent=0,projectLoadIntent=0,projectLoadBusy=false,projectRecoveryBusy=false,projectRecoveryExport=null,projectReadFailed=false,projectListLoading=false;
let c64ResetEvidenceEpoch = -1;
// Per-room VICE raw RAM invalidation signal. It changes whenever the paused VICE machine may differ at the same engine and frame
// count: when a Play State restore is attempted and when it finishes, and on a C64 reset. The Inspector drops any sample or late reply
// from an earlier value. A Play State save leaves the machine unchanged, so it does not change this value.
let viceRamGeneration = 0;
let spectrumFirmware = null, spectrumFirmwareIntent = 0;
let atariInputMode = 'joystick';
let atari2600ImportBoard = 'auto';
let c64InputMode = 'joystick', c64JoystickPort = 2, c64Workbench = null;
// An unavailable browser storage getter must not prevent editor/runtime startup.
// The unchanged native disk store reports null capability only when used.
function browserIndexedDB(){try{return globalThis.indexedDB??null;}catch{return null;}}
const atariDiskStore=createAtari800DiskStore({indexedDB:browserIndexedDB()});
let atariDisk=null,diskBusy=false,diskGuard=null,atariListIntent=0,diskSwitchResume=null;
let resettingAtari=false;
let dosSpeakerBusy=false,dosSpeakerNote='',dosWatch={adapter:null,addresses:[],note:''};
// Optional read-only CD (drive D:) for the next DOS source-debug launch only. Memory only: never saved, uploaded or
// attached to a running guest. dosCdRevision changes whenever the selection changes; dosCdIntent identifies one file read.
let dosCd=null,dosCdRevision=0,dosCdIntent=0,dosCdBusy=false,dosCdNote='';
// Optional read-only D1 for the next Atari 800 source-debug launch only. Same rules as the DOS CD: memory only, never
// saved, uploaded or attached to a running guest. It is separate from atariDisk (the ATR import/boot/save/recovery state),
// which a debug launch never sets. atariD1Run records which adapter was started with the selection, for the status text.
let atariD1=null,atariD1Revision=0,atariD1Intent=0,atariD1Busy=false,atariD1Note='',atariD1Run=null;
let measuredPlayPending=false,worldPlayPending=false,foundryPlayPending=false,foundryReturn=null;
// One opaque, volatile play-state slot for the current session. It is never
// persisted, exported or accepted from a file; adapters own its contents.
let playStateSlot=null,playStateBusy=false,playStateIntent=0;
function clearPlayState(){playStateSlot=null;playStateBusy=false;++playStateIntent;}
let starting = false, stopping = false, keyboard = false, overview = false;
// True only while a DOS or Atari 800 debug build is being checked beside a live run (see preflightSourceDebug).
let debugPreflightPending = false;
let pendingDemoMachine=null;
let overviewKeysMuted=false, startupDemo=false, debugBuild=null, debugLines=null, debugSampleAt=0, nesDebugBuild=null, nesDebugLines=null, atari800DebugBuild=null, atari800DebugLines=null, dosDebugBuild=null, dosDebugLines=null;
let libraryRemixGuide=null, libraryCtrl=null, learningDefaultSettled=false;
let roomSurfaces=null, kiroWorkbench=null, firstCreationGuide=null, learningWorkbench=null, spriteFoundry=null, modernWorkbench=null, workspaceWorkbench=null, sourceControl=null;
const supportWindows=createSupportWindowCoordinator({doc:document,root:document.getElementById('workbenchScreen'),controllers:()=>({
 foundryPanel:spriteFoundry,gameLibraryPanel:libraryCtrl,learningPanel:learningWorkbench,
 creationGuide:firstCreationGuide,remixGuide:libraryRemixGuide,kiroPanel:kiroWorkbench,
})});

let teardownUi;
let scene, adapter = null, previousMachine = 'gameboy', modalKeyboard = false, modalFocus = null, editorSwitchTarget = null;
let buildErrorTarget = null;
// Selected build problem (by identity, per failed run) and severity words.
let problemCursor = null;
const SEVERITY_LABELS={error:'Error',warning:'Warning',note:'Note'};
let lastBuild = null, buildAbort = null, lastBuildError = null, buildFailure = null, buildingSource = null, buildingWorkspace = null;
const keyOwners = new Map(), nativePointerReleases = new Set();
const nativePrograms = new Map(), held = new Set(), visitedMachines = new Set(['gameboy']);
const message = text => { $('status').textContent = text; roomSurfaces?.refresh(); };
const roomControls=createRoomControls({document,releaseKeyboard,isKeyboardCaptured:()=>keyboard,onMachines:()=>{if(roomSurfaces?.focused)roomSurfaces.back();$('machineSelector').focus();}});
const flat = $('flatScreen').getContext('2d');
// Reduced builds may retain shelf models without shipping their runtimes.
// Return through requestMachine so source and writable-media guards still apply.
const availableMachine = () => ['gameboy',...Object.keys(MACHINES)].find(id => MACHINES[id]?.live && compilers[id] && adapters[id]);
const legacyDosSource = source => /^\s*\.(?:code16\b|arch\s+i8086\b)/im.test(source);
const legacyDosWarning = 'This saved source uses legacy GNU AS syntax. The browser compiler accepts NASM 8086 syntax and cannot compile this source unchanged. Your source is preserved. Choose Load NASM example to replace it explicitly, or import a native .COM.';
const buildEntry = () => workspaceEntry(controller.project,MACHINES[controller.current].file);
const buildIsCurrent = build => workspaceBuildCurrent(build,controller.project,MACHINES[controller.current].file);
const contextProject = () => workspaceWorkbench?.contextProject() || controller.project;
const projectRecoveryNotice=()=>{const info=projectStorage.getRecoveryInfo();return (info.legacyBackupRetained?' An upgrade recovery backup of source projects is retained; it is not automatically merged or deleted.':'')+(info.legacyChanged?' Older-version storage changed after upgrade. Saves are blocked; preserve both copies for recovery. Close or reload old tabs.':'')+(info.legacyCheckUnavailable?' Older-version storage could not be checked. Current IndexedDB records remain authoritative.':'');};
const projectUpgradeNotice=' Close or reload older workbench tabs before using upgraded storage. Later writes from older versions need separate recovery.';
async function readDisks() {
  const intent=++projectReadIntent,version=projectWriteVersion;
  try{
    const projects=await projectStorage.read();
    // A read begun before a newer read/save cannot roll the saved label back.
    if(intent===projectReadIntent&&version===projectWriteVersion){
      projectReadFailed=false;savedProjectContents.clear();
      for(const project of projects)savedProjectContents.set(projectSlot(project),projectContent(project));
      modernWorkbench?.refresh();libraryRemixGuide?.refresh();
    }
    return projects;
  }catch(error){
    if(intent===projectReadIntent&&version===projectWriteVersion){projectReadFailed=true;savedProjectContents.clear();modernWorkbench?.refresh();libraryRemixGuide?.refresh();}
    throw error;
  }
}
function refreshSavedProjects(){void readDisks().catch(()=>{});}
window.addEventListener('storage',event=>{
  if(event.key===STORE_KEY||event.key===null)refreshSavedProjects();
});
window.addEventListener('focus',()=>{refreshSavedProjects();learningWorkbench?.refreshStorage();});
const controller = createRoomController({
  initialMachine:'gameboy',
  defaults:{spectrum:'',atari2600:'',gameboy:'',nes:'',dos:MACHINES.dos.defaultSource,c64:MACHINES.c64.live?'':'Commodore 64 project notes\n\nPlanned preview. No runtime or compiler is installed.\n',atari:''},
  persistence:{async save(snapshot) {
    if(projectRecoveryBusy)throw new Error('Finish the recovery action before saving. Your edits are kept.');
    ++projectWriteVersion;++projectReadIntent;++projectLoadIntent;
    try{
      const project=await projectStorage.save(snapshot);
      ++projectWriteVersion;++projectReadIntent;
      savedProjectContents.set(projectSlot(project),projectContent(project));
    }finally{
      // Refresh an already-open list, but never reopen a dismissed dialog.
      if($('diskDialog').open)void openDisks();
    }
  }}
});
const spectrumDebug=bindSpectrumDebug({element:$,isSelected:()=>controller.current==='spectrum',
  getRuntime:()=>adapter,isCurrent:buildIsCurrent,pause:pauseRuntime,reveal:revealDebugLine,
  setManual:points=>ideDebug.setManual(points)});
const atari2600Debug=bindAtari2600Debug({element:$,isSelected:()=>controller.current==='atari2600',
  getRuntime:()=>adapter,isCurrent:buildIsCurrent,pause:pauseRuntime,reveal:revealDebugLine,
  setManual:points=>ideDebug.setManual(points)});
const c64DebugAvailable=()=>controller.current==='c64'&&MACHINES.c64.live&&c64Workbench?.engine==='chips';
// The chips pane says nothing useful for VICE (and its idle text names the other engine), so it is hidden whenever VICE is selected.
const c64Debug=bindC64Debug({element:$,isSelected:()=>controller.current==='c64'&&c64Workbench?.engine!=='vice',
  getRuntime:()=>adapter,isCurrent:buildIsCurrent,pause:pauseRuntime,reveal:revealDebugLine,
  available:c64DebugAvailable,setManual:points=>ideDebug.setManual(points)});
// Opt-in VICE probe: one breakpoint, play to a real pre-opcode stop, step, resume. Only for the selected VICE engine.
const viceProbeAvailable=()=>controller.current==='c64'&&MACHINES.c64.live&&c64Workbench?.engine==='vice';
let viceProbeLaunching=false,viceProbeRun=null;
const viceDebug=bindViceDebug({element:$,isSelected:()=>controller.current==='c64'&&(viceProbeAvailable()||adapter?.status.viceProbeSupported===true),
  available:()=>viceProbeAvailable()&&!starting&&!stopping&&!diskBusy&&!diskGuard&&!debugPreflightPending,
  launching:()=>viceProbeLaunching,getRuntime:()=>adapter,pause:pauseRuntime,start:()=>{void startViceProbe();}});
// ---- VICE verified source line (begin) ----
// Opt-in VICE probe only. A line is marked in an editor that is already visible, and only while vice-editor-proof-bridge.mjs holds a
// verified highlight for the exact current stop. Every fact is read again at the moment of use: run, project version, build, live
// stop and the file's current path and text. A missing or doubtful fact leaves the debugger address-only. Nothing here opens,
// switches or edits a file, and nothing here calls renderRuntime. See VICE-ROOM-SOURCE.md.
let viceSource=null,viceMark=null,viceSyncing=false,viceSyncAgain=false,viceObserving=false,viceProofPromise=null;
const viceObserveQueue=[];
// Loaded on demand with the VICE probe launch only. Without C64_DEBUG_FORMAT the launch stays address-only.
function loadViceEditorProof(){
  return viceProofPromise??=Promise.all([import('./vice-editor-proof-bridge.mjs'),import('./compilers/cc65-debug.mjs')])
    .then(([bridge,debug])=>({createEditorProofBridge:bridge.createEditorProofBridge,debugFormat:debug.C64_DEBUG_FORMAT}))
    .catch(error=>{viceProofPromise=null;throw error;});
}
const viceHex=value=>value.toString(16).toUpperCase().padStart(4,'0');
// Project version of the editor right now. Any edit, switch, load or initialize moves it, even when the text is put back.
const viceSourceVersion=()=>`c64:${projectBoundary}:${contentGeneration}`;
// The exact text the compiler would receive now. A project that cannot be assembled has no current source.
function viceSourceNow(){
  if(controller.current!=='c64')return null;
  try{return {projectVersion:viceSourceVersion(),source:prepareWorkspaceBuild(controller.project,MACHINES.c64.file).source};}
  catch{return null;}
}
function viceSourceQuery(runtime,observation,count){
  if(!viceSource||viceSource.adapter!==runtime||adapter!==runtime||typeof runtime.viceProbeQueryCode!=='function')
    return Promise.reject(Object.assign(new Error('The VICE session changed.'),{code:'stale-session'}));
  return runtime.viceProbeQueryCode(observation,count);
}
// Visible mark: data-vice-source="true" on the existing debug gutter row (.ide-debug-row) of the proved line, in the gutter of the editor
// that holds the marker. ide-debug-workspace.mjs rebuilds those rows when the viewport moves, so a childList watch puts the attribute
// back on the new row. Only attributes are written: nothing is focused, selected, switched or edited. ide-debug.css draws it.
let viceGutterWatch=null;
const viceGutterIds=['idePrimaryDebugGutter','ideSecondaryDebugGutter'];
const viceGutterOf=editor=>$(viceGutterIds[editor.id==='ideSecondarySource'?1:0]);
function paintViceGutter(){
  const mark=viceMark,own=mark?viceGutterOf(mark.editor):null;
  for(const id of viceGutterIds){
    const gutter=$(id);
    if(!gutter)continue;
    for(const row of gutter.children){
      if(mark&&gutter===own&&row.dataset.debugLine===mark.line){if(row.dataset.viceSource!=='true')row.dataset.viceSource='true';}
      else if(row.dataset.viceSource!==undefined)delete row.dataset.viceSource;
    }
  }
}
function clearViceMarker(){
  const mark=viceMark;viceMark=null;
  viceGutterWatch?.disconnect();viceGutterWatch=null;
  paintViceGutter();
  if(mark){delete mark.editor.dataset.viceSourceLine;delete mark.editor.dataset.viceSourcePc;}
}
// Ends the bridge for this run, drops queued statuses and removes the marker. Safe to call at any time and more than once.
function endViceSource(){
  const run=viceSource;viceSource=null;viceObserveQueue.length=0;
  if(run){try{run.bridge.dispose();}catch{/* a failing dispose must not block a stop */}}
  clearViceMarker();
  delete document.body.dataset.viceSourceProof;
}
// Workspace file ID for a verified path and line, from captured build metadata only: the lineMap entry's own fileId and the
// captured entry/dependency list. When both exist they must agree; when neither names exactly one file the answer is null.
function viceSourceFileId(run,path,line){
  const direct=run.lineFiles.get(path+'\0'+line),named=run.files.get(path);
  if(direct){
    if(direct.size!==1)return null;
    const [id]=direct;
    return !named||named.has(id)?id:null;
  }
  return named&&named.size===1?[...named][0]:null;
}
// The verified location, only while the run, project version, build and live stop all still agree. Null otherwise.
function viceSourceLocation(){
  const run=viceSource;
  if(!run||adapter!==run.adapter||controller.current!=='c64')return null;
  const state=run.bridge.getState(),hl=state.highlight;
  if(state.phase!=='verified'||!hl||hl.runId!==run.runId||hl.projectVersion!==run.projectVersion)return null;
  if(viceSourceVersion()!==run.projectVersion||!buildIsCurrent(run.build))return null;
  const status=adapter.status,stop=status?.viceProbe?.observation;
  if(status?.state!=='paused'||status.viceProbe.frame!=='partial'||stop?.observation!=='pre-opcode-stop'||stop.nextOpcodePc!==hl.pc||String(stop.clock)!==hl.clock)return null;
  const fileId=viceSourceFileId(run,hl.path,hl.line);
  if(!fileId)return null;
  const file=workspaceFiles(controller.project,MACHINES.c64.file).find(item=>item.id===fileId);
  if(!file||file.path!==hl.path||typeof file.source!=='string'||hl.line>file.source.split('\n').length)return null;
  return {run,hl,fileId,file};
}
// A visible editor that already shows this exact file text, same rule as revealDebugLine without focus, but never openFile.
function viceSourceEditor({fileId,file}){
  if(!workspaceWorkbench)return null;
  const shown=[[$('idePrimaryGroup'),$('source')],[$('ideSecondaryGroup'),$('ideSecondarySource')]]
    .filter(([group,editor])=>group&&editor&&!group.hidden&&workspaceWorkbench.editorFileId(editor.id)===fileId&&editor.value===file.source)
    .map(([,editor])=>editor);
  const active=workspaceWorkbench.activeEditor();
  return shown.find(editor=>editor===active)||shown[0]||null;
}
function applyViceMarker(){
  const found=viceSourceLocation(),editor=found?viceSourceEditor(found):null;
  const key=found&&editor?[found.run.runId,found.hl.clock,found.hl.pc,found.fileId,found.hl.line,editor.id].join('|'):null;
  if(key===(viceMark?viceMark.key:null)&&(!viceMark||viceMark.editor===editor))return;
  clearViceMarker();
  if(!key)return;
  // Recorded before the reveal, so a callback that re-enters finds this marker already in place.
  viceMark={key,editor,line:String(found.hl.line)};
  editor.dataset.viceSourceLine=viceMark.line;
  editor.dataset.viceSourcePc=viceHex(found.hl.pc);
  const gutter=viceGutterOf(editor);
  if(gutter&&typeof MutationObserver==='function'){viceGutterWatch=new MutationObserver(paintViceGutter);viceGutterWatch.observe(gutter,{childList:true});}
  paintViceGutter();
  try{modernWorkbench?.revealLine(found.hl.line,editor);}catch{/* the marker attribute stays; the reveal is best effort */}
}
// Idempotent and re-entrant: a nested call asks the running pass to look again, and an unstable state clears the marker.
function syncViceSourceMarker(){
  if(!viceSource&&!viceMark)return;
  if(viceSyncing){viceSyncAgain=true;return;}
  viceSyncing=true;
  try{
    for(let pass=0;pass<4;pass++){
      viceSyncAgain=false;
      applyViceMarker();
      if(!viceSyncAgain)return;
    }
    clearViceMarker();
  }finally{viceSyncing=false;viceSyncAgain=false;}
}
function viceSourceChanged(bridge,state){
  const run=viceSource;
  if(!run||run.bridge!==bridge)return;
  document.body.dataset.viceSourceProof=state.phase+':'+state.reason+(state.detail?':'+state.detail:'');
  syncViceSourceMarker();
  const found=state.phase==='verified'?viceSourceLocation():null;
  if(!found)return;
  const id=found.hl.clock+'|'+found.hl.pc;
  if(run.announced===id)return;
  run.announced=id;
  message(`VICE stopped before $${viceHex(found.hl.pc)}: ${found.hl.path} line ${found.hl.line}, verified against the RAM code.`+
    (viceMark?'':' That file is not shown in a visible editor, so nothing was highlighted or switched.'));
}
// One status at a time and in order. A status that arrives while another is being handled waits its turn.
function viceSourceObserve(status){
  if(!viceSource)return;
  if(viceObserving){if(viceObserveQueue.length<32)viceObserveQueue.push(status);else endViceSource();return;}
  viceObserving=true;
  try{
    for(let next=status;next;next=viceObserveQueue.shift()){
      const run=viceSource;
      if(!run)break;
      run.bridge.observe({runId:run.runId,projectVersion:run.projectVersion,status:next});
    }
  }finally{viceObserving=false;}
}
// Called once per VICE probe launch, right after the runtime started. Anything missing leaves the launch address-only.
function adoptViceSource({current,epoch,build,proof,version}){
  endViceSource();
  const addressOnly=reason=>{document.body.dataset.viceSourceProof='address-only:'+reason;};
  if(!proof||typeof proof.debugFormat!=='string'||!proof.debugFormat||typeof proof.createEditorProofBridge!=='function')return addressOnly('no-debug-format');
  if(!version||build?.kind!=='compiled'||typeof build.source!=='string'||!build.debugInfo||!Array.isArray(build.lineMap)||Object.prototype.toString.call(build.program)!=='[object Uint8Array]')return addressOnly('no-build-identity');
  const status=current.status,caps=status?.viceProbeCapabilities;
  if(status?.viceProbeSupported!==true||caps?.cpuViewCodeQuery!==true||caps.codeQueryMaxBytes!==3||typeof current.viceProbeQueryCode!=='function')return addressOnly('no-code-query');
  // Captured original file metadata of this build: the entry, its dependencies and the lineMap's own file IDs.
  const files=new Map(),lineFiles=new Map();
  const remember=(table,key,id)=>{if(typeof id==='string'&&id&&typeof key==='string'&&key){if(!table.has(key))table.set(key,new Set());table.get(key).add(id);}};
  remember(files,build.entryPath,build.entryFileId);
  for(const file of Array.isArray(build.dependencies)?build.dependencies:[])remember(files,file?.path,file?.id);
  for(const entry of build.lineMap)if(entry&&typeof entry.path==='string'&&Number.isInteger(entry.line))remember(lineFiles,entry.path+'\0'+entry.line,entry.fileId);
  const runId=`c64-vice-${epoch}`;
  let bridge=null;
  try{
    bridge=proof.createEditorProofBridge({debugFormat:proof.debugFormat,getCurrentSource:viceSourceNow,
      queryCode:(observation,count)=>viceSourceQuery(current,observation,count),onChange:state=>viceSourceChanged(bridge,state)});
  }catch{return addressOnly('bridge-unavailable');}
  viceSource={bridge,adapter:current,epoch,runId,projectVersion:version,build,files,lineFiles,announced:null};
  const result=bridge.adoptBuild({compiled:{program:build.program,debugInfo:build.debugInfo,lineMap:build.lineMap,source:build.source},runId,projectVersion:version});
  if(!result.ok){endViceSource();return addressOnly(result.code);}
  // A runtime that is already at a stop is seen once; every later status arrives through onStatus.
  viceSourceObserve(current.status);
}
// Step and Resume are handled by the unchanged VICE pane. This capture listener runs first and clears the marker before the command.
$('liveC64ViceDebug').addEventListener('click',event=>{
  const button=event.target?.closest?.('button');
  if(!button||button.disabled||!viceSource)return;
  if(button.id==='c64ViceStep'||button.id==='c64ViceResume')viceSource.bridge.noteResume();
},true);
// ---- VICE verified source line (end) ----
const noDebugLocations=new Map();
// Paused VICE raw RAM for the inspector. Offered only for the active C64 adapter that reports status.ramInspectSupported.
// The callback takes one page number, reads nothing else and rejects if the runtime, pause or frame changed during the read.
function viceRamAccess(){
  const runtime=adapter,generation=viceRamGeneration;
  if(controller.current!=='c64'||typeof runtime?.inspectRamPage!=='function'||runtime.status?.ramInspectSupported!==true)return undefined;
  const same=()=>adapter===runtime&&controller.current==='c64'&&runtime.status.ramInspectSupported===true&&runtime.status.state==='paused'&&viceRamGeneration===generation;
  return {supported:true,generation,read:async page=>{
    if(!Number.isInteger(page)||page<0||page>255)throw new RangeError('C64 RAM page must be from 0 to 255.');
    if(playStateBusy)throw new Error('Wait for the saved-state action to finish, then read again.');
    if(!same())throw new Error('Pause the VICE session to read raw RAM.');
    const frames=runtime.status.frames;
    const result=await runtime.inspectRamPage(page);
    if(!same()||runtime.status.frames!==frames||result?.frames!==frames)throw new Error('The C64 changed during the read. Read again.');
    return result;
  }};
}
const consoleInspector=bindConsoleInspector({document,context:()=>{
  const c=debugContext(),id=controller.current;
  const rawRam=viceRamAccess();
  // A Play State save or restore keeps the VICE raw read disabled. Other consoles keep the adapter's own busy flag only.
  return {id,name:MACHINES[id].name,engine:c.engine,state:c.stop,current:c.sample,source:c.location,busy:c.waiting||(!!rawRam&&playStateBusy),...(rawRam?{rawRam}:{})};
}});
const ideDebug=bindIdeDebug({document,context:debugContext,
  getFileId:id=>workspaceWorkbench?.editorFileId(id),getFile:id=>workspaceWorkbench?.getFile(id),
  follow:at=>revealDebugLine(at,false),build:()=>{if(['c64','gameboy','atari','dos'].includes(controller.current))void startOptInDebug();else $('startBtn').click();},stop:()=>$('stopBtn').click(),
  pick:()=>requestMachine('nes',{keepEditor:true}),openOutput:()=>modernWorkbench?.openOutput(),
  onInspector:()=>consoleInspector.render()});
// Spectrum, C64 and Game Boy source debugging expose advanced stepping and watches only when the
// runtime reports it. Other machines never claim these capabilities here.
const CAPABILITY_GATED_DEBUG=['spectrum','c64','gameboy','atari2600','atari','dos'];
// DOS keeps its own watch panel, so only advanced stepping is capability-gated here.
const debugCapability=(machine,status,key)=>CAPABILITY_GATED_DEBUG.includes(machine)&&!(machine==='dos'&&key!=='debugAdvancedSupported')&&status?.[key]===true;
const debugBaseAddress=machine=>machine==='spectrum'?0x4000:machine==='gameboy'?0xc000:machine==='atari'?0x4000:['atari2600','c64'].includes(machine)?0x80:0;
// Atari 800 sends only an address its inspector accepts (0000-FFF0); otherwise the default.
const debugCommandAddress=(machine,status)=>{
  const address=status?.debug?.address;
  if(machine!=='atari'&&machine!=='dos')return address??debugBaseAddress(machine);
  return Number.isInteger(address)&&address>=0&&address<=0xfff0?address:debugBaseAddress(machine);
};
const dosAdvancedStepReady=status=>status?.debugSupported===true&&status.debugAdvancedSupported===true&&status.state==='paused'&&!status.debugBusy&&
  !!status.debug?.code&&status.debug.atInstruction!==false&&!starting&&!stopping&&!diskBusy&&!diskGuard;
function debugContext(){
  const machine=controller.current, runtime=adapter, status=runtime?.status;
  const enabled=['nes','spectrum','atari2600','gameboy','atari','dos'].includes(machine)||c64DebugAvailable();
  const ready=enabled&&!!status?.debugSupported&&['paused','running'].includes(status.state);
  const nesPositions=nesDebugBuild&&buildIsCurrent(nesDebugBuild)?nesDebugLines:null;
  const platform=machine==='spectrum'?spectrumDebug:machine==='atari2600'?atari2600Debug:machine==='c64'?c64Debug:null;
  const gbPositions=debugBuild&&buildIsCurrent(debugBuild)?debugLines:null;
  const atariPositions=atari800DebugBuild&&buildIsCurrent(atari800DebugBuild)?atari800DebugLines:null;
  const dosPositions=dosDebugBuild&&buildIsCurrent(dosDebugBuild)?dosDebugLines:null;
  const positions=(machine==='nes'?nesPositions:machine==='gameboy'?gbPositions:machine==='atari'?atariPositions:machine==='dos'?dosPositions:platform?.locations())||noDebugLocations;
  const atariSize=atariPositions?.get(status?.debug?.pc)?.size;
  const atariCurrent=machine!=='atari'||(atariSize&&status?.debug?.instruction?.length>=atariSize&&
    status.debug.instruction.slice(0,atariSize).every((byte,index)=>
      atari800DebugBuild.program[6+status.debug.pc-0x2000+index]===byte));
  const dosSize=dosPositions?.get(status?.debug?.pc)?.size;
  const dosCurrent=machine!=='dos'||(status?.debug?.code&&dosSize&&status.debug.instruction.length>=dosSize&&
    status.debug.instruction.slice(0,dosSize).every((byte,index)=>dosDebugBuild.program[status.debug.pc-0x100+index]===byte));
  const location=atariCurrent&&dosCurrent&&ready&&status.state==='paused'&&status.debug?
    (platform?platform.position():status.debug.atInstruction===false?null:positions.get(status.debug.pc))||null:null;
  // The shared toolbar says "<name> · no source debugger". For VICE that is true of the address probe, so it is named as such.
  const name=machine==='c64'&&c64Workbench?.engine==='vice'?MACHINES[machine].name+' (VICE address probe)':MACHINES[machine].name;
  return {key:machine+':'+projectSlot(controller.project),name,engine:runtime,enabled,ready,positions,location,
    canBuild:['c64','gameboy','atari','dos'].includes(machine)?enabled&&!starting&&!stopping&&!diskBusy&&!diskGuard&&!debugPreflightPending&&!(machine==='dos'&&dosCdBusy):!$('startBtn').disabled,
    stop:['running','paused'].includes(status?.state)?status.state:null,
    sample:ready&&status.state==='paused'?status.debug:null, waiting:!!status?.debugBusy,
    step:()=>runtime?.debugCommand?.('step',status?.debug?.address ?? debugBaseAddress(machine))===true,
    debugAdvancedSupported:debugCapability(machine,status,'debugAdvancedSupported'),
    debugWatchesSupported:debugCapability(machine,status,'debugWatchesSupported')||(machine==='atari'&&status?.debugWatchesSupported===true),
    refused:ready?status.debugRefused:undefined,
    // DOS advanced steps need the live paused sample inside the COM segment, at an instruction boundary.
    stepOver:()=>(machine!=='dos'||dosAdvancedStepReady(status))&&runtime?.debugCommand?.('over',debugCommandAddress(machine,status))===true,
    stepOut:()=>(machine!=='dos'||(dosAdvancedStepReady(status)&&status.debug.canStepOut===true))&&runtime?.debugCommand?.('out',debugCommandAddress(machine,status))===true,
    pendingInspection:ready&&status.state==='paused'&&!status.debug&&!status.debugBusy,
    points:addresses=>runtime?.setDebugBreakpoints?.(addresses)===true};
}
function renderState(state, type='initial') {
  document.body.dataset.activeMachine=state.current;
  const machine = MACHINES[state.current];
  const firstVisit = !visitedMachines.has(state.current);
  visitedMachines.add(state.current);
  // Avoid resetting native caret/undo on ordinary typing, but synchronize an
  // explicit source replacement even if the editor still owns focus.
  if ($('source').value !== state.project.source) $('source').value = state.project.source;
  if (document.activeElement !== $('projectName')) $('projectName').value = state.project.name;
  $('dirtyBadge').textContent = state.dirty ? 'UNSAVED' : 'UNCHANGED';
  $('dirtyBadge').dataset.dirty = String(state.dirty);
  $('machineEra').textContent = machine.era;
  $('machineTitle').textContent = machine.title;
  $('machineInfo').textContent = machine.info;
  $('c64Availability').textContent=MACHINES.c64.live?'C64 defaults to chips with replacement MEGA65 Open ROMs. Optional VICE compatibility requires local firmware. Original Commodore firmware is not included.':'C64 is gated until its compiler, runtime and firmware checks pass.';
  $('sourceLabel').textContent = workspaceFiles(state.project,machine.file).find(file=>file.id===(state.project.activeFileId||'main')).path;
  $('sourceLabel').nextElementSibling.textContent = machine.language;
  $('programFile').accept = state.current==='c64' && c64Workbench?.engine==='vice' ? '.prg,.d64,.g64,.t64,.tap,.crt' : state.current==='atari' ? '.xex,.atr' : state.current==='spectrum' ? '.sna,.z80' : '.' + (machine.extension || 'bin');
  $('spectrumFirmwareControls').hidden=state.current!=='spectrum';
  $('dosOptions').hidden=state.current!=='dos';
  $('atari2600Options').hidden=state.current!=='atari2600';
  $('atariOptions').hidden=state.current!=='atari';
  $('c64Options').hidden=state.current!=='c64' || !machine.live;
  $('nativeImport').hidden = !machine.live;
  $('sampleBtn').disabled = !machine.sample;
  $('sampleBtn').textContent=state.current==='dos'?'Load NASM example':['nes','c64','atari2600','atari'].includes(state.current)?'Load ca65 example':'Load example source';
  $('modeNote').textContent = state.current==='dos' && legacyDosSource(buildEntry().source)
    ? legacyDosWarning
    : state.current==='dos' ? 'Build runs full NASM 2.16.03 inside a disposable v86 + FreeDOS browser Worker. Source uses NASM 8086 syntax. Imported and bundled .COM files run separately from the editor.'
    : state.current==='atari' ? 'Atari 800: full ca65/ld65 builds native .XEX homebrew; imports accept multi-segment XEX with RUNAD/INITAD and real D1 .ATR disk boot. ATR disks start read-only; writable copies, current ATR export and explicit local disk saves are separate from source projects. No autosave. Genuine Atari800 7.2.1 core (GPL-2.0-or-later) with permitted Altirra replacement OS/BASIC, not proprietary Atari firmware. Boot replacement BASIC from Atari options. Joystick mode: arrows move, Space fires, Enter starts. Keyboard mode: letters, digits, punctuation and modifiers; Enter is Return; F2 Option, F3 Select, F4 Start, F7 Break, Backquote Atari Escape. Escape releases capture. Real POKEY audio is opt-in and muted by default. Browser/device and general-game compatibility remain unverified; not all peripherals are exposed. See BROWSER-ATARI800.md.'
    : state.current==='spectrum' ? 'ZX Spectrum 48K: build ROM-free .SNA homebrew or import plain 48K .SNA / .Z80 snapshots. Optional local 16 KiB firmware enables ROM calls and booting; only use firmware you are entitled to use. Real Z80, ULA bitmap/attributes, keyboard matrix and Kempston joystick. Arrows move; Space fires. No firmware bundled. Beeper audio is opt-in and instruction-timed. No tape loading, cycle-accurate contention or general commercial-game compatibility claim. See BROWSER-SPECTRUM.md.'
    : state.current==='nes' && machine.live ? 'Build runs ca65 and ld65 locally in a browser Worker. 6502 assembly produces NTSC iNES mapper 0 (NROM) .NES cartridges. Native imports also accept MMC1B (1), UxROM (2), CNROM (3), MMC3B/C (4) and AxROM (7) within validated board sizes. MMC3 IRQ timing is scanline-approximate. No battery saves, PAL or general commercial compatibility is promised. Z = A, X = B, Enter = Start, right Shift = Select. Arrow keys move.'
    : state.current==='atari2600' && machine.live ? 'Build runs full ca65 and ld65 in a browser Worker. The 6502.ts core emulates the real 6502/TIA/RIOT hardware locally. Source builds remain unbanked 4 KiB. Native .A26 imports accept unbanked 2K/4K, F8 (8K), F6 (16K) and F4 (32K), without cartridge RAM. Select the exact board in Atari 2600 import options before importing; raw files contain no board metadata. NTSC only. Arrows move; Space fires, Enter resets, right Shift selects. TIA audio is opt-in and starts muted; enable it and set the volume in Atari 2600 options. No Atari BIOS or game ROM is bundled. Browser/mobile acceptance is still unverified.'
    : state.current==='c64' && machine.live ? 'C64: native PRGs can load at any address in 64 KiB RAM without wrapping. Chips Auto runs a validated SYS stub; VICE Auto runs PRGs at $0801 through BASIC. Other PRGs load only. Options offer explicit RUN/SYS, firmware selection, reset and firmware-free machine-state downloads/restores. Compiler source builds retain SYS2061. PAL chips core, real SID audio (opt-in), keyboard and joystick ports 1/2. Default Open ROMs is incomplete; only use local firmware you are entitled to use. Select VICE compatibility for PAL/NTSC and local PRG, D64/G64, T64/TAP or CRT media. VICE requires local firmware, plus a 1541 ROM for disk media; SLc64 states are chips-only. Broad software compatibility is not certified.'
    : machine.live && compilers[state.current] ? 'Build runs RGBDS locally in a browser Worker. Z = A, X = B, Enter = Start, right Shift = Select. Arrow keys move.'
    : 'Planned machine: source notes only. No emulation, compiler or native export is available.';
  if(state.project.version===2)$('modeNote').textContent += ` Workspace builds start at ${buildEntry().path}, regardless of the open tab. Literal text includes resolve within this project before assembly; no separate compilation, external files or binary assets.`;
  document.querySelectorAll('[data-machine]').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.machine===state.current));
    const label=button.querySelector?.('small');
    if(label)label.textContent=MACHINES[button.dataset.machine].live?(button.dataset.machine==='dos'?'BROWSER V86 + FREEDOS':'BROWSER BUILD + PLAY'):'NOT IN THIS BUILD';
  });
  document.querySelectorAll('[data-key]').forEach(button=>{button.hidden=!!button.dataset.machinekey && !button.dataset.machinekey.split(' ').includes(state.current);});
  if (state.current!==previousMachine || type==='load') {
    previousMachine=state.current;clearPlayState();
    // The controller emits only after confirmation succeeds. Cancel never gets here.
    lastBuild=null;lastBuildError=null;buildFailure=null;
    const shutdown=stopSession(false,{discardDisk:true});
    teardownUi?.dismissFlat();
    scene?.setMachine(state.current);
    blankScreen();
    $('diagnostics').textContent='No native output selected for this project yet.';
    setOverview(false);
    message(machine.live?'Ready. Load an example, build or import a native program.':`${machine.name} is not included in this build. You can keep source notes here or choose an available machine.`);
    // Only the untouched first visit gets an automatic example. A loaded empty
    // project is an intentional source document and must remain empty.
    const runDemo=type==='switch'&&pendingDemoMachine===state.current&&machine.live;
    pendingDemoMachine=null;
    if(runDemo){
      const {current}=state,epoch=runtimeEpoch,revision=documentRevision,intent=importIntent;
      void shutdown.then(ok=>{if(ok)void bootSelectedDemo(current,epoch,revision,intent,firstVisit);});
    }else if(firstVisit && type==='switch' && (['nes','c64','atari2600','spectrum','atari'].includes(state.current) && machine.live) && state.project.version===1 && state.project.source==='')loadSample(true);
  }
  workspaceWorkbench?.sync(type);sourceControl?.changed();
  renderRuntime();
  modernWorkbench?.changed(type);
}
// Local diagnostic generations ignore tab/split navigation and non-content
// events such as save progress. Edits invalidate the generation even if undone.
let contentGeneration=0;
// Reset boundary for lesson evidence. It changes only when a different project is switched in, loaded or
// initialized, never on edits, so a copied file ID in another project cannot inherit a baseline.
let projectBoundary=0;
controller.subscribe((state,type)=>{
  if(['switch','load','initialize'].includes(type))projectBoundary++;
  if(['edit','file-activate','switch','load','initialize'].includes(type))documentRevision++;
  if(['edit','switch','load','initialize'].includes(type))contentGeneration++;
  if(type==='edit'||['switch','load','initialize'].includes(type)){
    // The VICE source proof belongs to the exact text it was built from. Any edit, switch, load or initialize retires it.
    if(viceSource){if(type==='edit')viceSource.bridge.noteEdit();else viceSource.bridge.noteSwitch();}
  }
  renderState(state,type);kiroWorkbench?.changed();
  // A VICE probe session belongs to the project it was built from. A project switch ends it.
  if(viceProbeRun&&adapter===viceProbeRun.adapter&&!stopping&&['switch','load','initialize'].includes(type)&&projectSlot(state.project)!==viceProbeRun.slot)
    void stopSession(false).then(stopped=>{if(stopped)message('VICE probe stopped because the project changed.');});
});
// Every problem is re-verified against the current run, machine and content,
// at render time and again at click time.
function currentBuildTarget() {
  const target=buildErrorTarget;
  if(!target||!buildFailure||target.failure!==buildFailure||starting||stopping)return null;
  if(target.contentGeneration!==contentGeneration||target.machineId!==controller.current||target.contentIdentity!==projectContent(controller.project))return null;
  return target;
}
function currentBuildProblems() {
  const target=currentBuildTarget();
  if(!target)return [];
  const files=workspaceFiles(controller.project,MACHINES[controller.current].file);
  return target.problems.filter(({fileId,path,line})=>{
    const file=files.find(item=>item.id===fileId);
    return !!file&&file.path===path&&line<=file.source.split('\n').length;
  });
}
function currentBuildErrorLocation(){return currentBuildProblems()[0]||null;}
// Severity is always written out; color is never the only signal.
function severityLabel(problem){return SEVERITY_LABELS[problem.kind]||'Problem';}
function problemId(problem){return [problem.fileId,problem.line,problem.kind||'',problem.message||''].join('\0');}
function buildErrorGoLabel(problem) {
  const noun=problem.kind?problem.kind==='error'||!SEVERITY_LABELS[problem.kind]?'error':problem.kind:'problem';
  return `Go to build ${noun}: ${problem.path} line ${problem.line}`;
}
// The selected problem is remembered per failed run and by identity, so any
// new run, machine, content or problem-set change drops it.
function problemIndex(problems){return problemCursor&&problemCursor.owner===buildFailure?problems.findIndex(item=>problemId(item)===problemCursor.id):-1;}
function goToProblem(problem,focus) {
  const current=currentBuildProblems().find(item=>problemId(item)===problemId(problem));
  if(!current){renderRuntime();return false;}
  problemCursor={owner:buildFailure,id:problemId(current)};
  if(focus)revealDebugLine({fileId:current.fileId,line:current.line});else revealDebugLine({fileId:current.fileId,line:current.line},false);
  renderBuildProblems(currentBuildProblems());
  return true;
}
// Wraps around. With nothing selected, Next picks the first and Previous the last.
function stepProblem(direction) {
  const problems=currentBuildProblems();
  if(!problems.length)return false;
  const at=problemIndex(problems);
  return goToProblem(problems[at<0?(direction>0?0:problems.length-1):(at+direction+problems.length)%problems.length],false);
}
// Function declarations are hoisted: the first state emission may precede this line.
function renderBuildProblems(problems) {
  const host=$('ideBuildProblems'),rows=problems.slice(1,MAX_BUILD_PROBLEMS);
  const key=rows.map(item=>problemId(item)+'\0'+item.path).join('\n');
  // Keep existing rows (and keyboard focus) while nothing changed.
  const owner=rows.length?buildFailure:null;
  if(key!==(renderBuildProblems.key??'')||owner!==(renderBuildProblems.owner??null)){
    renderBuildProblems.key=key;renderBuildProblems.owner=owner;
    host.replaceChildren(...rows.map(problem=>{
      const button=document.createElement('button');
      button.type='button';button.className='ide-build-problem';
      button.textContent=`${severityLabel(problem)} · ${problem.path} line ${problem.line}${problem.message?': '+problem.message:''}`;
      button.addEventListener('click',()=>{
        if(buildFailure!==owner)return;
        goToProblem(problem,true);
      });
      return button;
    }));
    host.hidden=!rows.length;
  }
  const at=problemIndex(problems);
  if(at<0&&problemCursor&&problemCursor.owner!==buildFailure)problemCursor=null;
  const first=$('ideBuildErrorGo');
  if(at===0)first.setAttribute('aria-current','true');else first.removeAttribute('aria-current');
  [...host.children].forEach((button,index)=>{if(at===index+1)button.setAttribute('aria-current','true');else button.removeAttribute('aria-current');});
  const summary=$('ideBuildProblemSummary'),has=problems.length>0;
  let text='';
  if(has){
    const counts=['error','warning','note'].map(kind=>[kind,problems.filter(item=>item.kind===kind).length]).filter(([,count])=>count);
    const unknown=problems.filter(item=>!SEVERITY_LABELS[item.kind]).length;
    const parts=counts.map(([kind,count])=>`${count} ${SEVERITY_LABELS[kind].toLowerCase()}${count===1?'':'s'}`);
    if(unknown)parts.push(`${unknown} unclassified`);
    text=`${problems.length} build problem${problems.length===1?'':'s'} (${parts.join(', ')}).`;
    if(at>=0)text+=` Selected ${at+1} of ${problems.length}: ${severityLabel(problems[at])}, ${problems[at].path} line ${problems[at].line}.`;
    if(currentBuildTarget()?.truncated)text+=problems.length===MAX_BUILD_PROBLEMS?' Showing the first 8 problems. See full output below.':' Other diagnostics are in the full output below.';
  }
  if(summary.textContent!==text)summary.textContent=text;
  summary.hidden=!has;$('ideBuildProblemNav').hidden=!has;$('ideBuildProblemKeys').hidden=!has;
}
$('ideBuildProblemPrev').addEventListener('click',()=>{stepProblem(-1);});
$('ideBuildProblemNext').addEventListener('click',()=>{stepProblem(1);});
// Contextual keys live only on the problem controls inside Output. Nothing is
// captured at window level, so browser and OS shortcuts keep working elsewhere.
$('ideBuildProblemPanel').addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return;
  if(event.key==='F8'){
    if(!currentBuildProblems().length)return;
    event.preventDefault();stepProblem(event.shiftKey?-1:1);return;
  }
  if(event.shiftKey)return;
  const items=[$('ideBuildErrorGo'),...$('ideBuildProblems').children].filter(item=>!item.hidden&&!item.disabled);
  const at=items.indexOf(event.target);
  if(at<0)return;
  const to=event.key==='ArrowDown'?Math.min(items.length-1,at+1):event.key==='ArrowUp'?Math.max(0,at-1):event.key==='Home'?0:event.key==='End'?items.length-1:null;
  if(to===null)return;
  event.preventDefault();items[to].focus();
});
function renderRuntime() {
  const machine=MACHINES[controller.current], state=adapter?.status.state || 'idle';
  const active=['running','paused'].includes(state), busy=starting||stopping||diskBusy||!!diskGuard||resettingAtari;
  const legacy=controller.current==='dos' && legacyDosSource(buildEntry().source);
  const fallback=availableMachine();
  $('availableMachineBtn').hidden=machine.live || !fallback;
  $('availableMachineBtn').disabled=busy || controller.saving;
  $('availableMachineBtn').textContent=fallback?`Use ${MACHINES[fallback].name}`:'No runtime included';
  $('screenRole').textContent=active?'VINTAGE COMPUTER · REAL EMULATION':machine.live?'VINTAGE COMPUTER · READY TO BUILD':'VINTAGE COMPUTER · NOT IN THIS BUILD';
  $('startBtn').disabled=!machine.live || busy || (active&&!startupDemo&&!roomSurfaces?.atDesk) || legacy;
  $('startBtn').textContent=starting?'Preparing…':legacy?'Legacy GNU source':!machine.live?'Not in this build':compilers[controller.current]?'▶ Build & run':'▶ Run .COM';
  $('nativeRunBtn').hidden=!machine.live;
  $('nativeRunBtn').disabled=busy || active || (controller.current!=='dos' && !nativePrograms.has(controller.current));
  $('nativeRunBtn').textContent=nativePrograms.has(controller.current)?'Run imported file':controller.current==='dos'?'Run bundled .COM':`Import .${machine.extension?.toUpperCase() || 'BIN'} to run`;
  $('stopBtn').disabled=busy&&!starting || (!adapter && !starting);
  $('nesOptions').hidden=controller.current!=='nes';
  $('nesMute').disabled=controller.current!=='nes' || state!=='running' || busy;
  $('nesMute').textContent=controller.current==='nes' && adapter?.status.muted===false?'Mute sound':'Enable sound';
  $('nesVolume').disabled=controller.current!=='nes' || state!=='running' || busy;
  $('nesVolume').value=String(Math.round((adapter?.status.volume ?? 0.35)*100));
  {
    const gb=controller.current==='gameboy',gs=gb?adapter?.status:null,canSound=!!gs?.audioSupported&&gs.state==='running'&&!busy;
    $('gameboyOptions').hidden=!gb;
    $('gameboyMute').disabled=!canSound;
    $('gameboyMute').textContent=gs?.muted===false?'Mute sound':'Enable sound';
    $('gameboyVolume').disabled=!canSound;
    $('gameboyVolume').value=String(Math.round((gs?.volume ?? 0.35)*100));
    $('gameboyAudioStatus').textContent=!gs||!['running','paused'].includes(gs.state)?'Sound starts muted. Pause and Stop silence playback.'
      :gs.debugSupported?'Sound is unavailable in Game Boy debug mode. Use regular Build & run for sound.'
      :!gs.audioSupported?'This Game Boy runtime has no audio output.'
      :gs.muted===false?(gs.state==='paused'?'Sound is on but silent while paused.':'Sound is on.'):'Sound is muted. Choose Enable sound to hear it.';
  }
  {
    const a26=controller.current==='atari2600',as=a26?adapter?.status:null,canSound=!!as?.audioSupported&&as.state==='running'&&!busy;
    $('atari2600Mute').disabled=!canSound;
    $('atari2600Mute').textContent=as?.muted===false?'Mute sound':'Enable sound';
    $('atari2600Volume').disabled=!canSound;
    $('atari2600Volume').value=String(Math.round((as?.volume ?? 1)*100));
    $('atari2600AudioStatus').textContent=!as||!['running','paused'].includes(as.state)?'Sound starts muted. Pause and Stop silence playback.'
      :!as.audioSupported?'This Atari 2600 runtime has no audio output.'
      :as.muted===false?(as.state==='paused'?'Sound is on but silent while paused.':'Sound is on.')
      :'Sound is muted. Choose Enable sound to hear it.';
  }
  {
    const dos=controller.current==='dos',ds=dos?adapter?.status:null,live=!!ds&&['running','paused'].includes(ds.state)&&!ds.debugSupported&&typeof adapter.enableSpeaker==='function';
    if(!live&&!dosSpeakerBusy)dosSpeakerNote='';
    const on=live&&ds.speakerEnabled===true;
    // Enabling needs a running machine; an enabled speaker can still be muted while paused.
    $('dosSpeaker').disabled=!live||busy||dosSpeakerBusy||(ds.state!=='running'&&!on);
    $('dosSpeaker').textContent=on?'Mute PC speaker':'Enable PC speaker';
    $('dosSpeaker').setAttribute('aria-pressed',String(on));
    $('dosVolume').disabled=!live||busy||dosSpeakerBusy||typeof adapter.setVolume!=='function';
    $('dosVolume').value=String(Math.round((live&&typeof ds.speakerVolume==='number'?ds.speakerVolume:1)*100));
    $('dosAudioStatus').textContent=dosSpeakerBusy?'Waiting for the browser to change PC speaker audio…'
      :dosSpeakerNote?dosSpeakerNote
      :ds?.debugSupported?'PC speaker is unavailable in DOS debug mode. Use regular Build & run for sound.'
      :!live?'PC speaker starts muted. It can be enabled only while DOS is running. Pause and Stop silence playback.'
      :on?(ds.state==='paused'?'PC speaker is on but silent while paused. PC speaker only; no Sound Blaster.':'PC speaker is on. PC speaker only; no Sound Blaster.')
      :'PC speaker is muted. Choose Enable PC speaker to hear it. PC speaker only; no Sound Blaster.';
  }
  $('spectrumMute').disabled=controller.current!=='spectrum' || state!=='running' || busy;
  $('spectrumMute').textContent=adapter?.status.muted===false?'Mute beeper':'Unmute beeper';
  $('spectrumBoot').disabled=controller.current!=='spectrum' || !spectrumFirmware || busy || active;
  $('spectrumClearFirmware').disabled=!spectrumFirmware || busy || active;
  $('spectrumFirmwareFile').disabled=busy || active;
  $('atariMute').disabled=controller.current!=='atari' || state!=='running' || busy;
  $('atariMute').textContent=controller.current==='atari' && adapter?.status.muted===false?'Mute POKEY':'Unmute POKEY';
  {
    const vs=adapter?.status,live=state==='running'&&!busy;
    for(const [id,machine] of [['spectrumVolume','spectrum'],['atariVolume','atari'],['c64Volume','c64']]){
      $(id).disabled=controller.current!==machine||!live;
      $(id).value=String(Math.round((controller.current===machine&&typeof vs?.volume==='number'?vs.volume:1)*100));
    }
  }
  $('atariBoot').disabled=controller.current!=='atari' || busy || active;
  $('atari2600Board').disabled=busy || active;
  $('atari2600Board').value=atari2600ImportBoard;
  const cartridge=nativePrograms.get('atari2600');
  $('atari2600BoardStatus').textContent=cartridge?`Selected: ${cartridge.filename} · ${cartridge.board==='auto'?(cartridge.program.length===2048?'2K':'4K'):cartridge.board.toUpperCase()}. Changing the option applies only to the next import. Native export preserves exact bytes; select this board again on reimport.`:'No cartridge imported. Select the board before choosing a file. Source builds always use 4K.';
  $('atariInputMode').disabled=busy;
  $('atariInputMode').value=atariInputMode;
  $('c64Mute').disabled=controller.current!=='c64' || state!=='running' || busy;
  $('c64Mute').textContent=controller.current==='c64' && adapter?.status.muted===false?'Mute SID':'Unmute SID';
  $('c64Boot').disabled=controller.current!=='c64' || !machine.live || busy || active;
  $('c64InputMode').disabled=busy; $('c64InputMode').value=c64InputMode;
  c64Workbench?.render();
  if(controller.current==='c64'&&(adapter?.status.debugSupported||adapter?.status.viceProbeSupported))$('c64Reset').disabled=true;
  $('c64JoystickPort').disabled=busy || c64InputMode==='keyboard'; $('c64JoystickPort').value=String(c64JoystickPort);
  $('atariDiskWritable').disabled=busy || active;
  $('atariDiskBasic').disabled=busy || active;
  $('atariDiskSave').disabled=busy || !atariDisk || !adapter || !!adapter.status.debugSupported;
  $('atariDiskExport').disabled=busy || !atariDisk || !adapter || !!adapter.status.debugSupported;
  // A debug session never owns a mountable disk: choosing a saved ATR there would only stop the debug run.
  $('atariSavedOpen').disabled=busy || controller.current!=='atari' || !!adapter?.status.debugSupported;
  $('atariDiscardCancel').disabled=diskBusy;$('atariDiscardContinue').disabled=diskBusy;
  $('atariDiscardSave').disabled=diskBusy;$('atariDiscardExport').disabled=diskBusy;
  $('atariDiskStatus').textContent=atariDisk?`D1: ${atariDisk.filename} · ${atariDisk.writable?'writable runtime copy; save/export before leaving':'read-only'}${atariDisk.savedId?` · saved copy revision ${atariDisk.revision}`:''}. No autosave.`:nativePrograms.get('atari')?.filename.toLowerCase().endsWith('.atr')?`Selected: ${nativePrograms.get('atari').filename}. Choose Run imported file to boot D1.`:'No ATR disk mounted. Import an .atr or select a saved disk.';
  $('pauseBtn').disabled=!active || busy || playStateBusy || adapter?.status.viceProbe?.frame==='partial';
  $('pauseBtn').textContent=state==='paused'?'Resume':'Pause';
  {
    const supported=!!adapter?.status.playStateSupported;
    const ready=supported&&state==='paused'&&!busy&&!playStateBusy&&!adapter.status.debugBusy&&!adapter.status.playStateBusy;
    const kept=!!playStateSlot&&playStateSlot.adapter===adapter&&playStateSlot.epoch===runtimeEpoch;
    $('playStateSave').hidden=!supported;
    $('playStateRestore').hidden=!supported;
    $('playStateSave').disabled=!ready;
    $('playStateRestore').disabled=!ready||!kept;
  }
  $('focusBtn').disabled=state!=='running' || busy;
  $('focusBtn').textContent=keyboard?'Release keyboard':'Focus keyboard';
  $('keyboardState').textContent=keyboard?'Keyboard captured · Esc to release':deskKeyboardAvailable()&&active?'Room controls active · Esc to release':'Keyboard released';
  document.querySelectorAll('[data-key]').forEach(button=>{
    button.disabled=state!=='running' || busy;
    if(button.dataset.key==='Space')button.textContent=['atari2600','spectrum'].includes(controller.current) || (controller.current==='c64' && c64InputMode==='joystick') || (controller.current==='atari' && atariInputMode==='joystick')?'Fire / Space':'Space';
    if(button.dataset.key==='Enter')button.textContent=controller.current==='atari2600'?'Reset / Enter':['c64','spectrum'].includes(controller.current) || (controller.current==='atari' && atariInputMode==='keyboard')?'Return / Enter':controller.current==='dos'?'Enter':'Start / Enter';
  });
  $('kiroRepairBuild').hidden=!buildFailure;
  $('kiroRepairBuild').disabled=busy || !buildFailure || buildFailure.revision!==documentRevision || !failureIsCurrent(buildFailure,{revision:documentRevision,projectIdentity:serializeProject(controller.project)}) || !!kiroWorkbench?.availability().busy || !!kiroWorkbench?.availability().blocked;
  $('binaryBtn').disabled=!lastBuild || busy;
  const buildProblems=currentBuildProblems(),errorLocation=buildProblems[0]||null,errorGo=$('ideBuildErrorGo');
  errorGo.hidden=!errorLocation;errorGo.disabled=!errorLocation;
  if(errorLocation)errorGo.textContent=buildErrorGoLabel(errorLocation);
  renderBuildProblems(buildProblems);
  const stale=lastBuild?.source!==null && !buildIsCurrent(lastBuild);
  $('binaryBtn').textContent=lastBuild ? `Export .${(['spectrum','atari','c64'].includes(controller.current)?lastBuild.filename.split('.').at(-1):machine.extension).toUpperCase()}${stale?' (older source)':''}` : 'Export native file';
  $('saveBtn').disabled=controller.saving;
  $('saveSwitch').disabled=controller.saving;
  $('discardSwitch').disabled=controller.saving;
  const small=document.createElement('small');
  small.textContent=active?`Real CPU emulation, local to this browser. ${adapter?.status.muted===false && controller.current==='spectrum'?'Beeper enabled.':adapter?.status.muted===false && controller.current==='atari'?'POKEY enabled.':adapter?.status.muted===false && controller.current==='c64'?'SID enabled.':adapter?.status.muted===false && controller.current==='nes'?'NES sound enabled.':adapter?.status.muted===false && controller.current==='gameboy'?'Game Boy sound enabled.':adapter?.status.muted===false && controller.current==='atari2600'?'Atari 2600 sound enabled.':controller.current==='dos' && adapter?.status.speakerEnabled===true?'PC speaker enabled.':'Audio muted.'}`:machine.live?'Build or run a native program to wake the machine.':'No emulator is running for this machine.';
  if(active&&lastBuild?.worldProof)small.textContent+=` Verified NES cartridge ${lastBuild.binarySha256.slice(0,12)} · source ${lastBuild.worldProof.sourceSha256.slice(0,12)} · ${lastBuild.worldProof.routeAttempts} verified attempts. Live play from reset, not the recorded replay or current editor.`;
  if(active&&lastBuild?.foundryProof)small.textContent+=` Measured Foundry cartridge ${lastBuild.binarySha256.slice(0,12)} · source snapshot ${lastBuild.foundryProof.sourceHash.slice(0,12)}. Live play, not the measured frame or current editor.`;
  if(active&&lastBuild?.foundryPreview)small.textContent+=' '+foundryPreviewOrigin(lastBuild.foundryPreview)+' Neither route updates any files.';
  syncFoundryBack();
  $('liveNote').replaceChildren(document.createTextNode(active?`${state.toUpperCase()} ${machine.runtime}`:machine.live?'SCREEN OFF':'NOT IN THIS BUILD'),document.createElement('br'),small);
  roomSurfaces?.refresh();
  kiroWorkbench?.changed();
  firstCreationGuide?.refresh();
  libraryRemixGuide?.refresh();
  learningWorkbench?.refresh();
  spriteFoundry?.refresh();
  modernWorkbench?.refresh();
  renderNesDebug(busy);spectrumDebug.render(busy);atari2600Debug.render(busy);c64Debug.render(busy);viceDebug.render(busy);syncViceSourceMarker();renderAtari800Debug();renderDosDebug();renderGameBoyDebugControls(busy);ideDebug.render();consoleInspector.render();
}
function foundryPreviewOrigin(preview) {
  const path=typeof preview?.sourcePath==='string'?preview.sourcePath:'';
  return path?`Foundry preview from linked editor file ${path}, as captured when played.`:'Foundry preview from a temporary design snapshot, not editor source.';
}
function blankScreen() {
  const machine=MACHINES[controller.current];
  const [width,height]=controller.current==='atari'?[384,240]:controller.current==='spectrum'?[320,240]:controller.current==='atari2600'?[160,192]:controller.current==='gameboy'?[160,144]:controller.current==='nes'?[256,240]:controller.current==='c64'?[C64_WIDTH,C64_HEIGHT]:[640,400];
  $('flatScreen').width=width;$('flatScreen').height=height;$('flatScreen').style.aspectRatio=['atari','atari2600'].includes(controller.current)?'4 / 3':`${width} / ${height}`;
  const label=machine.live?'SCREEN OFF':'NOT INCLUDED';
  scene?.setScreenMessage(label,machine.live?'Choose Build & run to start':'This build has no runtime for this machine');
  flat.fillStyle='#071008';flat.fillRect(0,0,$('flatScreen').width,$('flatScreen').height);flat.fillStyle='#abc98c';flat.font=`${Math.max(10,Math.round(width/29))}px monospace`;flat.fillText(label,Math.round(width*.05),Math.round(height*.25));
}
function syncTouchKeyState(code=null) {
  for(const button of document.querySelectorAll('[data-key]'))if(code===null||button.dataset.key===code)button.setAttribute('aria-pressed',String(held.has(button.dataset.key)));
}
function pressKey(code,owner) {
  if(adapter?.status.state!=='running')return false;
  if(!held.has(code) && !adapter.key(code,true))return false;
  if(!keyOwners.has(code))keyOwners.set(code,new Set());
  keyOwners.get(code).add(owner);held.add(code);scene?.setKey?.(code,true);syncTouchKeyState(code);return true;
}
function releaseKey(code,owner) {
  const owners=keyOwners.get(code);
  if(!owners?.delete(owner))return held.has(code);
  if(owners.size)return true;
  keyOwners.delete(code);held.delete(code);adapter?.key(code,false);scene?.setKey?.(code,false);syncTouchKeyState(code);return false;
}
const c64ShiftLockOwner=Symbol('C64 Shift Lock');
/** @param {string} code */
function controlActionPressed(code) {
  return code==='C64ShiftLock' && keyOwners.get('ShiftLeft')?.has(c64ShiftLockOwner)===true;
}
/** @param {string} code */
function activateHardwareControl(code) {
  if(starting||stopping||diskBusy||diskGuard||resettingAtari||adapter?.status.state!=='running'||document.querySelector('dialog[open]'))return;
  if(code==='C64ShiftLock'&&controller.current==='c64') {
    if(controlActionPressed(code))releaseKey('ShiftLeft',c64ShiftLockOwner);
    else pressKey('ShiftLeft',c64ShiftLockOwner);
    scene?.setKey?.(code,controlActionPressed(code));roomSurfaces?.refresh();
  } else if(code==='AtariSystemReset'&&controller.current==='atari'&&!adapter.status.debugSupported&&typeof adapter.warmReset==='function') {
    const current=adapter,epoch=runtimeEpoch;
    resettingAtari=true;
    releaseKeyboard();
    void current.warmReset().then(reset=>{
      if(adapter!==current||runtimeEpoch!==epoch)return;
      if(reset){message(current.status.disk?'Atari warm reset complete. The mounted disk was kept.':'Atari warm reset complete.');captureKeyboard(true);}
      else if(current.status.error)message(current.status.error);
    }).catch(error=>{
      if(adapter===current&&runtimeEpoch===epoch)message(error instanceof Error?error.message:'Atari warm reset failed.');
    }).finally(()=>{resettingAtari=false;renderRuntime();});
  }
}
const nativeTaps=createNativeTapController({
  getSession:()=>({...adapter?.status,runtime:adapter,epoch:runtimeEpoch,machineId:controller.current}),
  press:pressKey,release:releaseKey,
  onUnconfirmed:()=>message('Input released before native delivery was confirmed. The tap may not have registered. Try again, or hold a keyboard or touch control.'),
});
/**
 * @param {boolean} [automatic] Limit automatic capture to the focused console
 * and its transport. A build finishing must not take focus back from another UI.
 * @returns {boolean}
 */
function captureKeyboard(automatic=false) {
  if(keyboard || adapter?.status.state!=='running' || document.hidden || document.querySelector('dialog[open]'))return false;
  const consoleFocused=roomSurfaces?.focused==='machine',framebuffer=$('flatScreen');
  if(automatic) {
    const active=document.activeElement;
    if(!consoleFocused || (active!==framebuffer && !$('machineTransportActions')?.contains(active)))return false;
  }
  const target=consoleFocused?framebuffer:$('viewport');
  target.focus({preventScroll:true});
  if(document.activeElement && document.activeElement!==target)return false;
  keyboard=true;renderRuntime();return true;
}
function releaseKeyboard() {
  keyboard=false;nativeTaps.cancelAll();roomSurfaces?.releaseControls?.();scene?.releasePointerKeys?.();for(const release of nativePointerReleases)release();scene?.releaseKeys?.();
  for(const code of held) adapter?.key(code,false);
  held.clear();keyOwners.clear();scene?.setKey?.('C64ShiftLock',false);syncTouchKeyState();adapter?.releaseKeys?.();renderRuntime();
}
async function stopSession(clear=true,{discardDisk=false,isCurrent=()=>true,reportStatus=false}={}) {
  if(!isCurrent())return false;
  if(!discardDisk && c64Workbench?.confirmDiscard('stopping or replacing the runtime')===false)return false;
  if(!discardDisk && (diskBusy || diskGuard || atariDisk?.mayHaveWrites) && !await protectAtariDisk('stopping or replacing the runtime'))return false;
  if(!isCurrent()){resumeDiskRuntime(adapter,true);return false;}
  clearPlayState();
  const wasStarting=starting,stopEpoch=++runtimeEpoch;buildAbort?.abort();buildAbort=null;starting=false;buildingSource=null;buildingWorkspace=null;
  releaseKeyboard();
  const old=adapter;adapter=null;atariDisk=null;endViceSource();
  let stopFailed=false;
  if(old){stopping=true;if(reportStatus)message('Stopping emulation…');renderRuntime();try{await releaseRuntime(old);}catch(error){stopFailed=true;if(stopEpoch===runtimeEpoch)message(error.message);}finally{stopping=false;}}
  if(stopEpoch!==runtimeEpoch)return false;
  startupDemo=false;debugBuild=null;debugLines=null;nesDebugBuild=null;nesDebugLines=null;atari800DebugBuild=null;atari800DebugLines=null;dosDebugBuild=null;dosDebugLines=null;$('atari800DebugWatches').value='';$('atari800DebugWatchStatus').textContent='';resetDosWatches();spectrumDebug.reset();atari2600Debug.reset();c64Debug.reset();viceDebug.reset();viceProbeRun=null;updateLiveDebug();
  if(clear)blankScreen();renderRuntime();
  // Internal replacement/navigation callers own their next message. Only an
  // explicit Stop should replace running/building guidance with a final status.
  if(reportStatus && !stopFailed)message(wasStarting?'Build & run cancelled. No emulator is running.':'Emulation stopped. Build or run a native program to start again.');
  return !stopFailed;
}
const hash = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');
async function localAsset(path, binary=false) {
  const response=await fetch(new URL(path,import.meta.url));
  if(!response.ok)throw new Error(`Local asset unavailable (${response.status}).`);
  return binary?new Uint8Array(await response.arrayBuffer()):response.text();
}
// ATR images are independent of source projects and immutable native exports.
// A paused, exact snapshot is the authority: format/write hints are not dirty flags.
const diskErrorText = error => `${error.message || error} ${adapter?.status.state==='error'?'The runtime stopped. Recovery may be unavailable and unsaved writes may be lost. Try Export current ATR before discarding.':'Your live disk is kept. Export current ATR to keep a separate copy.'}`;
function resumeDiskRuntime(current, wasRunning) {
  if(adapter===current && wasRunning && !document.hidden && current.status.state==='paused')current.pause(false);
  renderRuntime();
}
async function captureCurrentDisk() {
  return captureMountedDisk(()=>({runtime:adapter,epoch:runtimeEpoch,disk:atariDisk,machineId:controller.current}));
}
async function saveCapturedDisk(captured) {
  const record=await saveMountedDisk(captured,atariDiskStore,()=>atariDisk,()=>nativePrograms.get('atari'));
  message(`ATR saved locally and verified: ${captured.disk.filename}. Browser data can be cleared; export a backup. No autosave.`);
  renderRuntime();return record;
}
function exportCapturedDisk({disk,bytes}) {
  download(new Blob([bytes],{type:'application/octet-stream'}),disk.filename.replace(/\.atr$/i,'')+'-current.atr');
  message('Current ATR download started. Native Export still contains the original bytes. This does not mark a local disk copy saved.');
}
async function diskAction(action) {
  if(diskBusy || diskGuard || !atariDisk || adapter?.status.debugSupported)return;
  const current=adapter,wasRunning=current?.status.state==='running';
  diskBusy=true;releaseKeyboard();current?.pause(true);renderRuntime();
  try {const captured=await captureCurrentDisk();if(action==='save')await saveCapturedDisk(captured);else exportCapturedDisk(captured);}
  catch(error){message(diskErrorText(error));}
  finally{diskBusy=false;resumeDiskRuntime(current,wasRunning);}
}
async function protectAtariDisk(action,{isCurrent=()=>true}={}) {
  if(!isCurrent())return false;
  if(diskBusy || diskGuard){message('Finish or cancel the current disk operation first.');return false;}
  if(!atariDisk?.mayHaveWrites || !adapter)return true;
  const current=adapter,wasRunning=current.status.state==='running',focus=document.activeElement;
  diskBusy=true;releaseKeyboard();current.pause(true);renderRuntime();
  try {
    const captured=await captureCurrentDisk();
    if(!isCurrent()){diskBusy=false;resumeDiskRuntime(current,wasRunning);return false;}
    if(sameDiskBytes(captured.bytes,captured.disk.baseline)){diskBusy=false;return true;}
    return await new Promise(resolve=>{
      diskBusy=false;diskGuard={...captured,current,wasRunning,focus,resolve};
      $('atariDiscardText').textContent=`${captured.disk.filename} has unsaved runtime changes. Save or export the current ATR before ${action}. Source projects do not contain disk writes.`;
      $('atariDiscardError').textContent='';$('atariDiscardDialog').showModal();renderRuntime();
    });
  } catch(error){
    diskBusy=false;
    if(!isCurrent()){resumeDiskRuntime(current,wasRunning);return false;}
    message(diskErrorText(error));
    // Capture failure is not evidence of a clean disk. The only destructive
    // fallback is an explicit discard, never exporting a stale cached image.
    return await new Promise(resolve=>{
      diskGuard={disk:atariDisk,bytes:null,current,wasRunning,focus,resolve};
      $('atariDiscardText').textContent=`Could not capture the current ATR before ${action}. Unsaved disk changes may still exist. Save/export will retry capture; only explicit discard proceeds without a snapshot.`;
      $('atariDiscardError').textContent=diskErrorText(error);$('atariDiscardDialog').showModal();renderRuntime();
    });
  }
}
async function resolveDiskGuard(action) {
  const guard=diskGuard;if(!guard || diskBusy)return;
  if(action==='save' || action==='export') {
    diskBusy=true;renderRuntime();
    try {if(!guard.bytes)Object.assign(guard,await captureCurrentDisk());if(action==='save')await saveCapturedDisk(guard);else exportCapturedDisk(guard);}
    catch(error){$('atariDiscardError').textContent=diskErrorText(error);diskBusy=false;renderRuntime();return;}
    diskBusy=false;if(action==='export'){renderRuntime();return;}
  }
  diskGuard=null;$('atariDiscardDialog').close();
  if(action==='cancel'){guard.focus?.focus();resumeDiskRuntime(guard.current,guard.wasRunning);}
  renderRuntime();guard.resolve(action!=='cancel');
}
async function openAtariDisks() {
  if(diskBusy || diskGuard || adapter?.status.debugSupported)return;
  const intent=++atariListIntent;releaseKeyboard();$('atariSavedError').textContent='';$('atariSavedList').replaceChildren();$('atariSavedDialog').showModal();
  try {
    const records=await atariDiskStore.list();
    if(intent!==atariListIntent || !$('atariSavedDialog').open)return;
    if(!records.length){const text=document.createElement('p');text.textContent='No ATR disks saved in this browser yet.';$('atariSavedList').append(text);}
    for(const record of records){
      const row=document.createElement('div');row.className='disk-row';
      const title=document.createElement('span');title.textContent=`${record.filename} · ${record.byteLength} bytes · revision ${record.revision} · ${new Date(record.updatedAt).toLocaleString()}`;
      const load=document.createElement('button');load.textContent='Select disk';
      load.addEventListener('click',async()=>{
        if(diskBusy || diskGuard || starting || stopping)return;
        const epoch=runtimeEpoch,revision=documentRevision;
        diskBusy=true;renderRuntime();
        try {
          const saved=await atariDiskStore.read(record.id);
          if(!saved)throw new Error('This saved disk was removed in another tab. Refresh the list.');
          if(intent!==atariListIntent || !$('atariSavedDialog').open || epoch!==runtimeEpoch || revision!==documentRevision || controller.current!=='atari')return;
          diskBusy=false;
          if(!await stopSession(true,{isCurrent:()=>intent===atariListIntent && $('atariSavedDialog').open && epoch===runtimeEpoch && revision===documentRevision && controller.current==='atari'}))return;
          if(intent!==atariListIntent || revision!==documentRevision || controller.current!=='atari')return;
          selectAtariDisk(saved.bytes,saved.filename,saved);
          $('atariSavedDialog').close();message('Saved ATR selected read-only by default. Choose Run imported file to boot it; editor source is unchanged.');
        }catch(error){$('atariSavedError').textContent=diskErrorText(error);}
        finally{diskBusy=false;renderRuntime();}
      });
      const remove=document.createElement('button');remove.textContent='Delete saved copy';
      remove.addEventListener('click',async()=>{
        if(diskBusy || diskGuard || starting || stopping)return;
        if(!window.confirm(`Delete saved ATR copy “${record.filename}” (revision ${record.revision}) from this browser? Export a backup first. The mounted runtime disk and source projects will be kept. This deletion cannot be undone here.`))return;
        diskBusy=true;renderRuntime();
        try {
          await atariDiskStore.remove({id:record.id,expectedRevision:record.revision});
          if(atariDisk?.savedId===record.id){delete atariDisk.savedId;delete atariDisk.revision;atariDisk.baseline=atariDisk.importBaseline.slice();}
          const selected=nativePrograms.get('atari');if(selected?.saved?.id===record.id)selected.saved=null;
          message('Saved ATR copy deleted. Any mounted runtime disk is kept; its next local save creates a new copy. Source projects are unchanged.');
          diskBusy=false;
          if(intent===atariListIntent && $('atariSavedDialog').open)await openAtariDisks();
        }catch(error){if(intent===atariListIntent && $('atariSavedDialog').open)$('atariSavedError').textContent=diskErrorText(error);else message(diskErrorText(error));}
        finally{diskBusy=false;renderRuntime();}
      });
      row.append(title,load,remove);$('atariSavedList').append(row);
    }
  }catch(error){if(intent===atariListIntent)$('atariSavedError').textContent=diskErrorText(error);}
}
function selectAtariDisk(program,filename,saved=null,binarySha256=null) {
  nativePrograms.set('atari',{program:program.slice(),filename,saved:saved?{id:saved.id,revision:saved.revision}:null});
  $('atariDiskWritable').checked=false;
  lastBuildError=null;lastBuild={program:program.slice(),filename,source:null,sourceSha256:null,binarySha256:binarySha256||saved?.sha256,kind:'imported'};
  renderRuntime();
}

// ---- Shared build and debug-eligibility rules (begin) ----
// startSession and the debug preflight both use these, so a launch and its preflight cannot disagree.
// None of them touches lastBuild, the diagnostics panel, debug maps or the running session.
async function compileWorkspaceBuild(id,project,{signal,debug=false,kind='compiled',onPhase,onCaptured}={}) {
  onPhase?.('workspace');
  const captured=prepareWorkspaceBuild(project,MACHINES[id].file);
  onCaptured?.(captured);
  const {source,identity,lineMap,entry,dependencies}=captured;
  onPhase?.('compiler');
  const result=await compilers[id](source,{signal,...(debug?{debug:true}:{})});
  onPhase?.(null);
  const build={program:result.program.slice(),source,sourceSha256:await hash(new TextEncoder().encode(source)),binarySha256:await hash(result.program),
    workspaceIdentity:identity,workspaceSha256:await hash(new TextEncoder().encode(identity)),entryFileId:entry.id,entryPath:entry.path,dependencies,lineMap,
    kind,filename:'PROGRAM.'+MACHINES[id].extension.toUpperCase(),diagnostics:(result.diagnostics||[]).map(value=>mapWorkspaceDiagnostics(value,lineMap)),compilerVersion:result.compilerVersion,debugInfo:result.debugInfo || null};
  return {captured,build};
}
const DEBUG_TOOLS_ERROR='Debug tools could not load. Reload and try again, or use regular Build & Run.';
const DOS_DEBUG_ERROR='DOS debugging requires a flat 8086 COM with ORG 100h and an instruction at entry. Use regular Build & Run for other NASM sources.';
// Returns the debug builds and line maps for this build, or throws when the requested debug launch is not possible.
function prepareSourceDebugMaps(id,build,debugTools,{atari800=false,dos=false}={}) {
  if((atari800||dos)&&!debugTools)throw new Error(DEBUG_TOOLS_ERROR);
  const atariBuild=atari800&&id==='atari'&&build.kind==='compiled'?build:null;
  const atariLines=atariBuild?debugTools.createDebugSourceMap(build,{format:debugTools.ATARI800_DEBUG_FORMAT,min:0x2000,max:0xbfff}):null;
  const dosBuild=dos&&id==='dos'&&build.kind==='compiled'?build:null;
  const dosLines=dosBuild?debugTools.createDebugSourceMap(build,{format:debugTools.DOS_DEBUG_FORMAT,min:0x100,max:0xffff}):null;
  if(dos&&!dosLines?.size)throw new Error(DOS_DEBUG_ERROR);
  return {atariBuild,atariLines,dosBuild,dosLines};
}
// Records one failed build in the diagnostics, status line and problem list.
function reportBuildFailure(error,{id,capturedWorkspace,buildPhase,problemsAllowed,failure}) {
  lastBuildError=mapWorkspaceDiagnostics(error.message,capturedWorkspace?.lineMap);
  $('diagnostics').textContent=lastBuildError+'\n'+(error.diagnostics||[]).map(value=>mapWorkspaceDiagnostics(value,capturedWorkspace?.lineMap)).join('\n');
  buildFailure=buildPhase?Object.freeze({revision:failure.revision,projectIdentity:failure.projectIdentity,machineId:id,entryPath:failure.entryPath,phase:buildPhase,diagnostics:$('diagnostics').textContent}):null;
  // Raw assembler text only; the shown text above stays as mapped.
  const rawDiagnostics=[error.message,...(Array.isArray(error.diagnostics)?error.diagnostics:[])];
  const eligible=buildFailure&&buildPhase==='compiler'&&problemsAllowed;
  let problems=[],truncated=false;
  if(eligible){const report=workspaceDiagnosticReport(rawDiagnostics,capturedWorkspace?.lineMap);problems=report.problems;truncated=report.truncated;}
  // Unrecognized wording keeps the earlier single-location behavior.
  if(!problems.length&&eligible){const first=firstWorkspaceDiagnosticLocation(rawDiagnostics,capturedWorkspace?.lineMap);if(first)problems=[first];}
  buildErrorTarget=problems.length?Object.freeze({failure:buildFailure,location:problems[0],problems,truncated,contentGeneration:failure.contentGeneration,contentIdentity:failure.contentIdentity,machineId:id}):null;
  message(lastBuildError);
}
// Checks a DOS or Atari 800 debug launch while the current run is still alive: legacy DOS source, compiler and include
// errors, missing debug helpers and an ineligible COM are all found here. Only a rejection reports; nothing here stops the run,
// replaces lastBuild or sets debug maps. Resolves {status:'ready',prepared}, 'rejected' (reported) or 'superseded' (silent
// unless the run is intact and the source moved on). Any Stop, start, switch, edit or disk action invalidates the result.
async function preflightSourceDebug(id,isCurrent) {
  const live=adapter,epoch=runtimeEpoch,revision=documentRevision,abort=new AbortController();
  // documentRevision moves on every edit, so an edit that is reverted during an await still supersedes this check.
  const stale=()=>abort.signal.aborted||adapter!==live||runtimeEpoch!==epoch||documentRevision!==revision||starting||stopping||diskBusy||!!diskGuard||controller.current!==id||!isCurrent();
  if(id==='dos'&&legacyDosSource(buildEntry().source)){message(legacyDosWarning);$('diagnostics').textContent=legacyDosWarning;return {status:'rejected'};}
  const contentIdentity=projectContentIdentity(controller.project);
  const failure={revision,projectIdentity:serializeProject(controller.project),entryPath:buildEntry().path,contentGeneration,contentIdentity};
  let capturedWorkspace=null,buildPhase=null;
  debugPreflightPending=true;buildAbort=abort;
  message(`Checking the ${MACHINES[id].name} debug build. The running program is kept until it is ready.`);renderRuntime();
  try{
    const tools=await loadDebugTools().catch(()=>null);
    if(stale())return {status:'superseded'};
    if(!tools)throw new Error(DEBUG_TOOLS_ERROR);
    const {build}=await compileWorkspaceBuild(id,controller.project,{signal:abort.signal,debug:id==='dos',
      onPhase:phase=>{buildPhase=phase;},onCaptured:captured=>{capturedWorkspace=captured;}});
    if(stale())return {status:'superseded'};
    prepareSourceDebugMaps(id,build,tools,{atari800:id==='atari',dos:id==='dos'});
    return {status:'ready',prepared:Object.freeze({machineId:id,contentIdentity,build})};
  }catch(error){
    if(error?.name==='AbortError'||stale())return {status:'superseded'};
    reportBuildFailure(error,{id,capturedWorkspace,buildPhase,problemsAllowed:true,failure});
    return {status:'rejected',error};
  }finally{
    debugPreflightPending=false;if(buildAbort===abort)buildAbort=null;
    renderRuntime();
  }
}
// ---- Shared build and debug-eligibility rules (end) ----
async function startSession(preferNative=false, bootFirmware=false, c64State=null, preparedC64=null, {expectedNative=null,isCurrent=()=>true,signal,autoDemo=false,demoSource=null,debugC64=false,viceProbeC64=false,debugGameBoy=false,debugAtari800=false,debugDos=false,debugIso=null,debugDisk=null,preparedDebug=null,foundry=null}={}) {
  const id=controller.current;
  const launchCurrent=()=>!signal?.aborted&&isCurrent()&&(!expectedNative||nativePrograms.get(id)===expectedNative);
  if(!launchCurrent())return;
  // A read-only D1 belongs only to a freshly compiled Atari 800 debug launch. Anything else never receives it.
  if(debugDisk&&(id!=='atari'||!debugAtari800||preferNative||bootFirmware||c64State||foundry||autoDemo||demoSource!==null))return;
  // The VICE probe is only for a freshly compiled C64 source run: no native import, firmware boot, state, preview, demo or chips debug.
  if(viceProbeC64&&(id!=='c64'||preferNative||bootFirmware||c64State||preparedC64||foundry||autoDemo||demoSource!==null||debugC64))return;
  // A prepared debug build is only for the exact machine and source it was compiled from.
  if(preparedDebug&&(!(debugDos||debugAtari800||viceProbeC64)||preferNative||bootFirmware||c64State||foundry||autoDemo||demoSource!==null||
    preparedDebug.machineId!==id||preparedDebug.contentIdentity!==projectContentIdentity(controller.project)))return;
  if(starting || stopping || diskBusy || diskGuard || ['running','paused'].includes(adapter?.status.state) || !MACHINES[id].live)return;
  if(!autoDemo && !preferNative && !foundry && id==='dos' && legacyDosSource(buildEntry().source)){message(legacyDosWarning);$('diagnostics').textContent=legacyDosWarning;return;}
  if(bootFirmware && !['atari','c64'].includes(id) && (id!=='spectrum' || !spectrumFirmware))return;
  if(preferNative && !bootFirmware && !c64State && id!=='dos' && !nativePrograms.has(id))return;
  if(id==='c64'&&!autoDemo){try{const c64Start=c64Workbench.settings(preferNative);if(viceProbeC64&&c64Start.engine!=='vice')throw new Error('Select the VICE engine in C64 options to debug with the VICE probe.');if(preferNative&&!bootFirmware&&!c64State){const imported=nativePrograms.get(id);c64Workbench.validateMedia(imported.program,imported.filename);}}catch(error){message(error.message);return;}}
  if(adapter && !await stopSession(false))return;
  if(controller.current!==id || stopping || !launchCurrent())return;
  clearPlayState();endViceSource();
  const epoch=++runtimeEpoch,project=demoSource===null?controller.project:createProject(id,demoSource);
  let capturedWorkspace=null, buildPhase=null;
  const failureRevision=documentRevision, failureProjectIdentity=serializeProject(project), failureEntryPath=buildEntry().path, failureContentGeneration=contentGeneration, failureContentIdentity=projectContent(project);
  // Editor version at the moment this launch captures its project. A VICE source proof is only offered for exactly this version.
  const viceVersionAtStart=viceProbeC64?viceSourceVersion():null;
  starting=true;lastBuildError=null;buildFailure=null;buildingSource=preferNative||bootFirmware||c64State||foundry?null:demoSource??buildEntry().source;buildingWorkspace=null;releaseKeyboard();renderRuntime();
  const abort=new AbortController();buildAbort=abort;
  let launchPending=true;
  const cancelLaunch=()=>{if(launchPending&&epoch===runtimeEpoch)void stopSession(false);};
  signal?.addEventListener('abort',cancelLaunch,{once:true});
  message(foundry?'Starting the Foundry preview locally…':preparedDebug?'Starting the checked debug build locally…':compilers[id] && !preferNative && !bootFirmware && !c64State?'Building real native code in your browser…':'Loading a native program locally…');
  try {
    // Start loading the emulator module now so it overlaps with the build.
    // A rejection is reported where it is awaited below.
    const adapterLoad=preparedC64?null:adapterLoaders[id]?.()??null;
    adapterLoad?.catch(()=>{});
    const debugLoad=!autoDemo&&!foundry&&['nes','gameboy','atari','dos'].includes(id)?loadDebugTools():null;
    debugLoad?.catch(()=>{});
    const viceProofLoad=viceProbeC64?loadViceEditorProof():null;
    viceProofLoad?.catch(()=>{});
    let build;
    if(c64State) {
      build={program:undefined,source:null,kind:'machine-state',filename:c64Workbench.engine==='vice'?'C64-machine.slvice':'C64-machine.slc64'};
    } else if(bootFirmware) {
      build={program:undefined,source:null,sourceSha256:null,binarySha256:null,kind:id==='atari'?'replacement-basic':'firmware-boot',filename:undefined};
    } else if(foundry) {
      // Ephemeral, already compiled snapshot of generated source. Never an editor build, import or proof.
      build={...foundry,program:foundry.program.slice()};
    } else if(preparedDebug) {
      // Already compiled and judged eligible by preflightSourceDebug from this same source. No second build.
      build={...preparedDebug.build,program:preparedDebug.build.program.slice()};
    } else if(compilers[id] && !preferNative) {
      ({build}=await compileWorkspaceBuild(id,project,{signal:abort.signal,debug:debugDos,kind:demoSource===null?'compiled':'demo',
        onPhase:phase=>{buildPhase=autoDemo?null:phase;},
        onCaptured:captured=>{capturedWorkspace=captured;buildingSource=captured.source;buildingWorkspace={source:captured.source,workspaceIdentity:captured.identity};renderRuntime();}}));
    } else {
      const imported=autoDemo?null:nativePrograms.get(id);
      const program=imported?.program || await localAsset('./programs/dos/KEYPROOF.COM',true);
      build={program:program.slice(),source:null,sourceSha256:null,binarySha256:await hash(program),kind:imported?'imported':'prebuilt',board:imported?.board,filename:imported?.filename || 'KEYPROOF.COM',foundryProof:imported?.foundryProof,worldProof:imported?.worldProof};
      if(build.foundryProof&&(build.foundryProof.target!==id||build.binarySha256!==build.foundryProof.nativeHash))throw new Error('Measured cartridge identity mismatch. Playback refused.');
      if(build.worldProof&&(id!=='nes'||build.worldProof.target!==id||build.binarySha256!==build.worldProof.binarySha256))throw new Error('Verified NES cartridge identity mismatch. Playback refused.');
    }
    if(demoSource!==null){build={...build,source:null,lineMap:null,workspaceIdentity:null,entryPath:null,dependencies:[]};}
    // Finish loading before the epoch check so adapter creation stays synchronous with it.
    const createAdapter=adapterLoad?await adapterLoad:null;
    // Fail open: a missing debug helper only disables source-line mapping.
    const debugTools=debugLoad?await debugLoad.catch(()=>null):null;
    const viceProof=viceProofLoad?await viceProofLoad.catch(()=>null):null;
    if(epoch!==runtimeEpoch || controller.current!==id || !launchCurrent())return;
    // Judge debug eligibility before this build can replace lastBuild or any debug state.
    const debugMaps=prepareSourceDebugMaps(id,build,debugTools,{atari800:debugAtari800,dos:debugDos});
    if(debugDisk&&build.kind!=='compiled')throw new Error('A read-only D1 disk is only mounted for a freshly built debug XEX.');
    if(!bootFirmware && !c64State)lastBuild=build;else if(!['atari','c64'].includes(id))lastBuild=null;
    $('diagnostics').textContent=JSON.stringify({machineId:id,nativeFormat:c64State?(c64Workbench.engine==='vice'?'.SLVICE':'.SLC64'):bootFirmware?(id==='atari'?'Built-in Altirra replacement BASIC':id==='c64'?(c64Workbench.engine==='vice'?'VICE local firmware':'C64 firmware'):'16K firmware'):'.'+(['spectrum','atari','c64'].includes(id)?build.filename.split('.').at(-1):MACHINES[id].extension).toUpperCase(),kind:build.kind,filename:build.filename,cartridgeBoard:id==='atari2600'?(build.board||'4k'):undefined,bytes:build.program?.length || 0,binarySha256:build.binarySha256,sourceSha256:build.sourceSha256,workspaceSha256:build.workspaceSha256||null,entryPath:build.entryPath||null,dependencies:build.dependencies||[],diagnostics:build.diagnostics || [],compilerVersion:build.compilerVersion || null,foundryProof:build.foundryProof||null,worldProof:build.worldProof||null,note:build.foundryPreview?previewOrigin(build.foundryPreview)+' Compiled locally for a temporary preview; not an import or a verified proof. Neither route updates any files.':build.worldProof?'Exact route-verified NES cartridge, not editor source. Live play starts from reset and does not replay the recorded route. The unsigned local proof describes only its captured route.':build.foundryProof?'Exact measured Foundry cartridge, not the editor source. Proof hashes describe the captured no-input experiment, not the evolving live frame.':build.source===null?'Native file not built from editor source.':'Source hash identifies the exact expanded assembler input. Workspace hash identifies the entry and captured included files; later dependency edits require rebuilding.'},null,2);
    atari800DebugBuild=debugMaps.atariBuild;atari800DebugLines=debugMaps.atariLines;
    dosDebugBuild=debugMaps.dosBuild;dosDebugLines=debugMaps.dosLines;
    if(id==='spectrum')spectrumDebug.reset(build);
    if(id==='atari2600')atari2600Debug.reset(build);
    if(id==='c64')c64Debug.reset(debugC64?build:null);
    nesDebugBuild=id==='nes'&&build.kind==='compiled'?build:null;
    nesDebugLines=nesDebugBuild&&debugTools?debugTools.createNesDebugSourceMap(nesDebugBuild):null;
    debugBuild=id==='gameboy'&&build.kind==='compiled'?build:null;
    debugLines=debugBuild&&debugTools?debugTools.createLiveGameBoyLineMap(build):null;debugSampleAt=0;
    startupDemo=autoDemo;
    let guideFrameSeen=false, visibleRuntimeStatus=null, statusSeq=0;
    // Startup position witness: only a linked Ghost Garden position/height lesson run on the Game Boy.
    // Every other run (imports, plain builds, debug, other machines) gets no probe and no sample.
    const learningTag=foundry?.learningProjection;
    const positionIdentity=id==='gameboy'&&!debugGameBoy&&learningTag&&POSITION_LESSONS.has(learningTag.lessonId)&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?Object.freeze({lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch}):null;
    const positionProbe=positionIdentity?Object.freeze({kind:'ghost-oam-startup',onSample(sample){
      // The epoch, adapter and launch must still be the ones that started this run.
      if(sample?.probe!==positionProbe||epoch!==runtimeEpoch||adapter!==current||current.status.state!=='running'||(launchPending&&!launchCurrent()))return;
      learningWorkbench?.positionSample?.({machineId:id,lessonId:positionIdentity.lessonId,fileId:positionIdentity.fileId,epoch,build:learningTag,oamX:sample.oamX,oamY:sample.oamY,frame:sample.frame});
    }}):null;
    // Spectrum startup attribute witness: only the linked spectrum-attributes lesson file run, and only without local
    // firmware (the measured path ran firmware-free). Regular builds, imports and every other machine never ask.
    // The owner binds the sample to this file and run.
    const spectrumOwner=id==='spectrum'&&!spectrumFirmware&&learningTag&&learningTag.lessonId===ROOM_SPECTRUM_ATTRIBUTE_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const spectrumIdentity=spectrumOwner&&spectrumOwner.length<=120?Object.freeze({machineId:'spectrum',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:spectrumOwner}):null;
    const spectrumStartupAttribute=spectrumIdentity?Object.freeze({owner:spectrumIdentity.owner,onSample(sample){
      // The epoch, adapter and launch must still be the ones that started this run, and the sample must carry this run's owner and cell.
      if(epoch!==runtimeEpoch||adapter!==current||current.status.state!=='running'||(launchPending&&!launchCurrent()))return;
      if(!sample||sample.owner!==spectrumIdentity.owner||sample.address!==ROOM_SPECTRUM_ATTRIBUTE_ADDRESS)return;
      learningWorkbench?.spectrumAttributeSample?.({machineId:'spectrum',lessonId:spectrumIdentity.lessonId,fileId:spectrumIdentity.fileId,epoch,build:learningTag,owner:sample.owner,frames:sample.frames,address:sample.address,attribute:sample.attribute,bright:sample.bright,flash:sample.flash,paper:sample.paper,ink:sample.ink});
    }}):null;
    // Spectrum startup cell witness: the same rule for the linked spectrum-cell lesson file run only (firmware-free). The adapter
    // scans all 768 attribute bytes itself; nothing here names a cell. The owner binds the sample to this file and run.
    const spectrumCellOwner=id==='spectrum'&&!spectrumFirmware&&learningTag&&learningTag.lessonId===ROOM_SPECTRUM_CELL_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const spectrumCellIdentity=spectrumCellOwner&&spectrumCellOwner.length<=120?Object.freeze({machineId:'spectrum',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:spectrumCellOwner}):null;
    const spectrumStartupCell=spectrumCellIdentity?Object.freeze({owner:spectrumCellIdentity.owner,onSample(sample){
      // The epoch, adapter and launch must still be the ones that started this run, and the sample must carry this run's owner and a consistent cell.
      if(epoch!==runtimeEpoch||adapter!==current||current.status.state!=='running'||(launchPending&&!launchCurrent()))return;
      if(!sample||sample.owner!==spectrumCellIdentity.owner||!Number.isInteger(sample.address)||!Number.isInteger(sample.row)||!Number.isInteger(sample.column))return;
      learningWorkbench?.spectrumCellSample?.({machineId:'spectrum',lessonId:spectrumCellIdentity.lessonId,fileId:spectrumCellIdentity.fileId,epoch,build:learningTag,owner:sample.owner,frames:sample.frames,address:sample.address,row:sample.row,column:sample.column,attribute:sample.attribute,bright:sample.bright,flash:sample.flash,paper:sample.paper,ink:sample.ink});
    }}):null;
    // NES startup sprite witness: only the linked nes-position lesson file run. Regular builds, library files,
    // imports and the debugger never request a sample. The owner binds the sample to this file and run.
    const nesOwner=id==='nes'&&learningTag&&learningTag.lessonId===ROOM_NES_POSITION_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const nesIdentity=nesOwner&&nesOwner.length<=120?Object.freeze({machineId:'nes',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:nesOwner}):null;
    const nesStartupSprite=nesIdentity?Object.freeze({index:0,tile:2,owner:nesIdentity.owner,onSample(sample){
      // The epoch, adapter and launch must still be the ones that started this run, and the sample must be sprite 0 / tile 2 in screen space.
      if(epoch!==runtimeEpoch||adapter!==current||current.status.state!=='running'||(launchPending&&!launchCurrent()))return;
      if(!sample||sample.owner!==nesIdentity.owner||sample.index!==0||sample.tile!==2||sample.coordinateSpace!=='screen')return;
      learningWorkbench?.nesPositionSample?.({machineId:'nes',lessonId:nesIdentity.lessonId,fileId:nesIdentity.fileId,epoch,build:learningTag,owner:sample.owner,index:sample.index,tile:sample.tile,x:sample.x,y:sample.y,frames:sample.frames});
    }}):null;
    // C64 startup background witness: only the fresh linked c64-background lesson file run (a compiled lesson build, never a
    // demo, imported program, firmware boot, restored state or debug run). The adapter takes one request, armed once right
    // after start, and itself refuses any session other than a replacement-firmware chips PRG run.
    // The owner binds the observation to this file and run.
    const c64Owner=id==='c64'&&!autoDemo&&!bootFirmware&&!c64State&&!debugC64&&learningTag&&learningTag.lessonId===ROOM_C64_BACKGROUND_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const c64Identity=c64Owner&&c64Owner.length<=120?Object.freeze({machineId:'c64',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:c64Owner}):null;
    // Atari 2600 startup lantern witness: only the fresh linked atari2600-position lesson file run (a compiled lesson build,
    // never a demo, imported cartridge or firmware boot). The adapter takes one request, armed once right after start.
    // The owner binds the observation to this file and run.
    const atari2600Owner=id==='atari2600'&&!autoDemo&&!bootFirmware&&!c64State&&learningTag&&learningTag.lessonId===ROOM_ATARI2600_POSITION_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const atari2600Identity=atari2600Owner&&atari2600Owner.length<=120?Object.freeze({machineId:'atari2600',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:atari2600Owner}):null;
    // Atari 800 startup beacon witness: the same rule for the fresh linked atari-position lesson file run only.
    const atari800Owner=id==='atari'&&!autoDemo&&!bootFirmware&&!c64State&&learningTag&&learningTag.lessonId==='atari-position'&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const atari800Identity=atari800Owner&&atari800Owner.length<=120?Object.freeze({machineId:'atari',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:atari800Owner}):null;
    // C64 startup sprite witness: the same rule for the fresh linked c64-position lesson file run only. The adapter takes one
    // request, armed once right after start, and itself refuses any session other than a replacement-firmware chips PRG run.
    // The owner binds the observation to this file and run.
    const c64PositionOwner=id==='c64'&&!autoDemo&&!bootFirmware&&!c64State&&!debugC64&&learningTag&&learningTag.lessonId===ROOM_C64_POSITION_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const c64PositionIdentity=c64PositionOwner&&c64PositionOwner.length<=120?Object.freeze({machineId:'c64',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:c64PositionOwner}):null;
    // DOS startup banner witness: only the fresh linked dos-banner lesson file run (a compiled lesson build, never a demo,
    // debug run, boot shell, disk or restored state). The adapter reports once and itself ignores any other launch. That report
    // can arrive before the started evidence below, so the gate holds one copy and releases it right after that evidence.
    const dosOwner=id==='dos'&&!autoDemo&&!bootFirmware&&!c64State&&!debugDos&&demoSource===null&&learningTag&&learningTag.kind==='compiled'&&learningTag.lessonId===ROOM_DOS_BANNER_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const dosIdentity=dosOwner&&dosOwner.length<=120?Object.freeze({machineId:'dos',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:dosOwner}):null;
    const dosBannerGate=dosIdentity?createDosBannerGate({maxFrames:ROOM_DOS_BANNER_MAX_FRAMES,
      // The epoch, adapter and launch must still be the ones that started this run.
      isLive:()=>epoch===runtimeEpoch&&adapter===current&&current.status.state==='running'&&(!launchPending||launchCurrent()),
      deliver:sample=>learningWorkbench?.dosBannerSample?.({machineId:'dos',lessonId:dosIdentity.lessonId,fileId:dosIdentity.fileId,epoch,build:learningTag,owner:dosIdentity.owner,banner:sample.banner,screen:sample.screen,frames:sample.frames,origin:sample.origin})}):null;
    // DOS startup position witness: the same rule for the fresh linked dos-position lesson file run only. The adapter reports once,
    // from the complete guest VGA text screen, and itself ignores any other launch. The gate holds that report until the started
    // evidence above has been handed to the learning panel. The owner binds the report to this file and run.
    const dosPositionOwner=id==='dos'&&!autoDemo&&!bootFirmware&&!c64State&&!debugDos&&demoSource===null&&learningTag&&learningTag.kind==='compiled'&&learningTag.lessonId===ROOM_DOS_POSITION_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId
      ?`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;
    const dosPositionIdentity=dosPositionOwner&&dosPositionOwner.length<=120?Object.freeze({machineId:'dos',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:dosPositionOwner}):null;
    const dosPositionGate=dosPositionIdentity?createDosPositionGate({maxFrames:ROOM_DOS_POSITION_MAX_FRAMES,
      // The epoch, adapter and launch must still be the ones that started this run.
      isLive:()=>epoch===runtimeEpoch&&adapter===current&&current.status.state==='running'&&(!launchPending||launchCurrent()),
      deliver:sample=>learningWorkbench?.dosPositionSample?.({machineId:'dos',lessonId:dosPositionIdentity.lessonId,fileId:dosPositionIdentity.fileId,epoch,build:learningTag,owner:dosPositionIdentity.owner,column:sample.column,row:sample.row,markerColumn:sample.markerColumn,markerRow:sample.markerRow,screen:sample.screen,frames:sample.frames,origin:sample.origin})}):null;
    const callbacks={
      onFrame(canvas){
        if(epoch!==runtimeEpoch || (launchPending&&!launchCurrent()))return;
        scene?.setFrame(canvas);
        if(id==='gameboy'&&$('liveGameBoyDebug').open&&!$('ideOutput').hidden&&!$('ideOutputDebugBody').hidden&&performance.now()>=debugSampleAt){debugSampleAt=performance.now()+170;updateLiveDebug();}
        const screen=$('flatScreen'),aspect=['atari','atari2600'].includes(id)?'4 / 3':`${canvas.width} / ${canvas.height}`;
        const aspectChanged=screen.style.aspectRatio!==aspect;
        // Setting canvas dimensions clears/reallocates its backing surface even
        // when the number is unchanged. Resize only for a genuine mode change.
        if(screen.width!==canvas.width)screen.width=canvas.width;
        if(screen.height!==canvas.height)screen.height=canvas.height;
        if(aspectChanged)screen.style.aspectRatio=aspect;
        flat.imageSmoothingEnabled=false;flat.drawImage(canvas,0,0,canvas.width,canvas.height);
        // Explicit fitted CSS dimensions must follow VGA mode changes. Avoid
        // reading layout or refreshing native controls on every emulator frame.
        if(aspectChanged)roomSurfaces?.refitFrame?.();
        if(!autoDemo && !foundry && !guideFrameSeen && !bootFirmware && !c64State && epoch!==c64ResetEvidenceEpoch){guideFrameSeen=true;firstCreationGuide?.observe('frame',{machineId:id,build,epoch});learningWorkbench?.observe('frame',{machineId:id,build,epoch});libraryRemixGuide?.observe('frame',{machineId:id,build,epoch});}
        if(foundry?.learningProjection&&!guideFrameSeen){guideFrameSeen=true;learningWorkbench?.observe('frame',{machineId:id,build:foundry.learningProjection,epoch,lessonId:foundry.learningProjection.lessonId,fileId:foundry.learningProjection.fileId});}
        nativeTaps.frame();
      },
      onStatus(status){
        // A run that is stopping, stopped or failed no longer backs a running-startup reading.
        if(positionIdentity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.positionEnded?.(positionIdentity);
        if(nesIdentity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.nesPositionEnded?.(nesIdentity);
        if(spectrumIdentity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.spectrumAttributeEnded?.(spectrumIdentity);
        if(spectrumCellIdentity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.spectrumCellEnded?.(spectrumCellIdentity);
        if(atari2600Identity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.atari2600PositionEnded?.(atari2600Identity);
        if(atari800Identity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.atari800PositionEnded?.(atari800Identity);
        if(c64Identity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.c64BackgroundEnded?.(c64Identity);
        if(c64PositionIdentity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.c64PositionEnded?.(c64PositionIdentity);
        if(dosIdentity&&['stopping','idle','error'].includes(status.state)){dosBannerGate.close();learningWorkbench?.dosBannerEnded?.(dosIdentity);}
        if(dosPositionIdentity&&['stopping','idle','error'].includes(status.state)){dosPositionGate.close();learningWorkbench?.dosPositionEnded?.(dosPositionIdentity);}
        if(epoch!==runtimeEpoch || (launchPending&&!launchCurrent()))return;
        const seq=++statusSeq;
        // VICE source proof: every status of this run goes to the bridge, in order, before the identity filter below drops repeats.
        if(viceSource&&viceSource.epoch===epoch){if(['stopping','idle','error'].includes(status.state))endViceSource();else viceSourceObserve(status);}
        if(status.state!=='running')nativeTaps.cancelAll();
        if(['nes',...CAPABILITY_GATED_DEBUG].includes(id)&&['breakpoint','watchpoint','watch'].includes(status.debug?.reason)&&status.state==='paused'&&keyboard)releaseKeyboard();
        // Runtimes publish frame counters at 50–60 Hz, but no workbench control
        // displays them. Rebuilding all controls and source/dependency identity
        // on every video frame adds work on the same thread as typing and 3D.
        const {frames,...visible}=status;
        // A VICE probe status holds BigInt clocks, which JSON cannot serialize.
        if(status.viceProbe)visible.viceProbe=viceProbeIdentity(status);
        if(status.debug){
          const {patternBytes,fetchBytes,screenBytes,...sample}=status.debug;
          visible.debug=sample;
          // Inspector snapshots can change even when PC and registers do not.
          consoleInspector.render();
        }
        const identity=JSON.stringify(visible);
        // The bridge call above can start the VICE code query at once. That sets viceProbeBusy and emits a newer status inside this
        // call, and it records its own identity. This older snapshot must not overwrite it: the later idle status would then look
        // like a repeat of this one and never refresh the controls. A superseded status only renders, from the live adapter status.
        if(seq===statusSeq){
          if(identity===visibleRuntimeStatus)return;
          visibleRuntimeStatus=identity;
        }
        renderRuntime();
        if(status.state==='error'){releaseKeyboard();message(status.error || 'Runtime failed.');}
      },
      onOutput(text){if(epoch!==runtimeEpoch || (launchPending&&!launchCurrent()))return;$('runtimeOutput').textContent=($('runtimeOutput').textContent+'\n'+text).slice(-12000);}
    };
    if(!preparedC64&&!createAdapter)throw new Error('No emulator is available for this machine.');
    const current=preparedC64?.adapter || createAdapter(callbacks);
    if(preparedC64)Object.assign(preparedC64.callbacks,callbacks);
    adapter=current;ideDebug.resetSession();
    if(id==='nes'&&$('nesDebugBreakpoints')){
      $('nesDebugBreakpoints').value='';$('nesDebugWatches').value='';$('nesDebugWatchChanges').checked=false;
      $('nesDebugNote').textContent='';
    }
    if(preparedC64)current.redraw?.();
    if(id==='atari' && build.filename?.toLowerCase().endsWith('.atr')) {
      const original=nativePrograms.get('atari');
      // Record the baseline before the first asynchronous snapshot or UI action.
      atariDisk={nativeIdentity:original,filename:build.filename,bytes:build.program.slice(),baseline:build.program.slice(),importBaseline:build.program.slice(),writable:$('atariDiskWritable').checked && build.program[15]===0,mayHaveWrites:$('atariDiskWritable').checked && build.program[15]===0,savedId:original?.saved?.id,revision:original?.saved?.revision};
    }
    if(!preparedC64)await current.start({program:build.program,filename:['spectrum','atari','c64'].includes(id)?build.filename:'PROGRAM.'+MACHINES[id].extension.toUpperCase(),...(id==='atari'?{debug:debugAtari800,inputMode:atariInputMode,diskWritable:!debugDisk&&$('atariDiskWritable').checked,basicEnabled:!debugDisk&&$('atariDiskBasic').checked,...(debugDisk?{readOnlyDisk:debugDisk.bytes.slice()}:{})}:{}),...(id==='c64'?{inputMode:c64InputMode,joystickPort:c64JoystickPort,...(autoDemo?{engine:'chips',region:'pal',launch:'auto'}:c64Workbench.settings(preferNative)),...(c64State?{state:c64State}: {}),...(debugC64?{debug:true,launch:'run'}:{}),...(viceProbeC64?{viceProbe:true}:{})}:{}),...(id==='atari2600'?{board:build.board||'4k',audio:true}:{}),...((id==='gameboy'&&debugGameBoy)||(id==='dos'&&debugDos)?{debug:true}:{}),...(id==='dos'&&debugDos&&debugIso?{isoImage:debugIso.bytes.slice()}:{}),...(positionProbe?{positionProbe}:{}),...(nesStartupSprite?{startupSprite:nesStartupSprite}:{}),...(spectrumStartupAttribute?{startupAttribute:spectrumStartupAttribute}:{}),...(spectrumStartupCell?{startupCell:spectrumStartupCell}:{}),...(dosBannerGate?{onBanner:dosBannerGate.report}:{}),...(dosPositionGate?{onPosition:dosPositionGate.report}:{}),...(id==='spectrum' && spectrumFirmware && !autoDemo ? {rom:spectrumFirmware} : {})});
    if(epoch!==runtimeEpoch||!launchCurrent()){if(epoch===runtimeEpoch)await stopSession(false);else await releaseRuntime(current);return;}
    if(!['running','paused'].includes(current.status.state))throw new Error(current.status.error||'Runtime did not start.');
    if(atariDisk && current.status.disk)atariDisk.writable=current.status.disk.writable;
    atariD1Run=debugDisk?Object.freeze({adapter:current,filename:debugDisk.filename}):null;
    viceProbeRun=viceProbeC64&&current.status.viceProbeSupported===true?Object.freeze({adapter:current,slot:projectSlot(project)}):null;
    if(viceProbeRun)adoptViceSource({current,epoch,build,proof:viceProof,version:viceVersionAtStart});
    if(id==='c64') { c64InputMode=current.status.inputMode || c64InputMode; c64JoystickPort=current.status.joystickPort || c64JoystickPort; }
    if(!autoDemo && !foundry && !bootFirmware && !c64State){firstCreationGuide?.observe('started',{machineId:id,build,epoch});learningWorkbench?.observe('started',{machineId:id,build,epoch});libraryRemixGuide?.observe('started',{machineId:id,build,epoch});}
    else if(foundry?.learningProjection)learningWorkbench?.observe('started',{machineId:id,build:foundry.learningProjection,epoch,lessonId:foundry.learningProjection.lessonId,fileId:foundry.learningProjection.fileId});
    // A banner reported while DOS was still starting waits here, and is delivered only after the started evidence above.
    dosBannerGate?.release();
    dosPositionGate?.release();
    // Arm the one lantern observation now, before any frame is painted and while running. It waits for the next painted
    // running frame without a timer, pause, debug sample or extra worker message, so ordinary play is unchanged. A
    // rejection (not running, late, stale, unreadable or ambiguous frame) simply leaves the run unmeasured.
    if(atari2600Identity&&current.status.state==='running'&&typeof current.observeLanternPosition==='function'){
      const watched=current;
      watched.observeLanternPosition().then(sample=>{
        // The epoch, adapter and launch must still be the ones that started this run, and the sample must be a native 160 x 192 frame.
        if(epoch!==runtimeEpoch||adapter!==watched||watched.status.state!=='running'||(launchPending&&!launchCurrent()))return;
        if(!sample||sample.width!==160||sample.height!==192||!Number.isInteger(sample.x)||!Number.isInteger(sample.frame)||!Number.isInteger(sample.generation))return;
        learningWorkbench?.atari2600PositionSample?.({machineId:'atari2600',lessonId:atari2600Identity.lessonId,fileId:atari2600Identity.fileId,epoch,build:learningTag,owner:atari2600Identity.owner,x:sample.x,frame:sample.frame,generation:sample.generation,width:sample.width,height:sample.height});
      }).catch(()=>{});
    }
    // Arm the one Atari 800 beacon observation the same way, after the started build above is recorded. A rejection
    // (unsupported, not running, late, stale or unreadable frame) leaves the run unmeasured.
    if(atari800Identity&&current.status.state==='running'&&typeof current.observeBeaconPosition==='function'){
      const watched=current;
      watched.observeBeaconPosition().then(sample=>{
        // The epoch, adapter and launch must still be the ones that started this run, and the sample must be a native 384 x 240 frame.
        if(epoch!==runtimeEpoch||adapter!==watched||watched.status.state!=='running'||(launchPending&&!launchCurrent()))return;
        if(!sample||sample.width!==384||sample.height!==240||!Number.isInteger(sample.x)||!Number.isInteger(sample.column)||!Number.isInteger(sample.frame)||sample.frame<3||!Number.isInteger(sample.generation))return;
        learningWorkbench?.atari800PositionSample?.({machineId:'atari',lessonId:atari800Identity.lessonId,fileId:atari800Identity.fileId,epoch,build:learningTag,owner:atari800Identity.owner,x:sample.x,column:sample.column,frame:sample.frame,generation:sample.generation,width:sample.width,height:sample.height});
      }).catch(()=>{});
    }
    // Arm the one C64 sprite observation the same way, for the c64-position lesson only. It stays armed over the first painted running
    // frames (no timer, pause, debugger sample or extra worker message) until two consecutive painted frames of this run show the same
    // unique isolated sprite. A rejection (unsupported session, not running, late, input sent, stale, unreadable, ambiguous or
    // never-found sprite) leaves the run unmeasured, with no guess.
    if(c64PositionIdentity&&current.status.state==='running'&&current.status.engine==='chips'&&current.status.firmware!=='user'&&typeof current.observeSpritePosition==='function'){
      const watched=current;
      watched.observeSpritePosition().then(sample=>{
        // The epoch, adapter and launch must still be the ones that started this run, and the sample must be a native C64 frame.
        if(epoch!==runtimeEpoch||adapter!==watched||watched.status.state!=='running'||(launchPending&&!launchCurrent()))return;
        if(!sample||sample.width!==C64_WIDTH||sample.height!==C64_HEIGHT||!sample.sprite||!sample.window||!Number.isInteger(sample.frame)||!Number.isInteger(sample.firstFrame)||!Number.isInteger(sample.generation))return;
        learningWorkbench?.c64PositionSample?.({machineId:'c64',lessonId:c64PositionIdentity.lessonId,fileId:c64PositionIdentity.fileId,epoch,build:learningTag,owner:c64PositionIdentity.owner,x:sample.sprite.x,y:sample.sprite.y,spriteWidth:sample.sprite.width,spriteHeight:sample.sprite.height,pixels:sample.sprite.pixels,window:{x:sample.window.x,y:sample.window.y,width:sample.window.width,height:sample.window.height},cells:sample.cells,frame:sample.frame,firstFrame:sample.firstFrame,generation:sample.generation,width:sample.width,height:sample.height});
      }).catch(()=>{});
    }
    // Arm the one C64 background observation the same way: right after start, while running, before the hidden-tab pause.
    // It waits for the next painted running frame (no timer, pause, debugger sample or extra worker message). A rejection
    // (unsupported session, not running, late, unreadable or ambiguous frame) leaves the run unmeasured, with no guess.
    if(c64Identity&&current.status.state==='running'&&current.status.engine==='chips'&&current.status.firmware!=='user'&&typeof current.observeBackgroundColor==='function'){
      const watched=current;
      watched.observeBackgroundColor().then(sample=>{
        // The epoch, adapter and launch must still be the ones that started this run, and the sample must be a native C64 frame.
        if(epoch!==runtimeEpoch||adapter!==watched||watched.status.state!=='running'||(launchPending&&!launchCurrent()))return;
        if(!sample||sample.width!==C64_WIDTH||sample.height!==C64_HEIGHT||!sample.rgb||!sample.window||!Number.isInteger(sample.frame)||!Number.isInteger(sample.generation))return;
        learningWorkbench?.c64BackgroundSample?.({machineId:'c64',lessonId:c64Identity.lessonId,fileId:c64Identity.fileId,epoch,build:learningTag,owner:c64Identity.owner,rgb:{r:sample.rgb.r,g:sample.rgb.g,b:sample.rgb.b},frame:sample.frame,generation:sample.generation,width:sample.width,height:sample.height,window:{x:sample.window.x,y:sample.window.y,width:sample.window.width,height:sample.window.height},cells:sample.cells});
      }).catch(()=>{});
    }
    if(document.hidden || diskBusy || diskGuard){releaseKeyboard();current.pause(true);}
    launchPending=false;
    captureKeyboard(true);
    if(autoDemo)message(document.hidden?'Built-in demo ready, paused while this tab is hidden.':'Built-in demo running. Build & run to replace it with your workspace.');
    else if(debugDos)message('DOS debug stopped at the COM entry. Use the debugger toolbar to step or continue.');
    else if(debugAtari800)message('Atari 800 debug stopped at the XEX entry.'+(debugDisk?` Started with read-only D1: ${debugDisk.filename}.`:'')+' Use the debugger toolbar to step or continue.');
    else if(debugGameBoy)message('Game Boy debug is paused at the cartridge entry. Use the debugger toolbar to step or continue.');
    else if(debugC64)message('C64 stopped at its first compiled instruction. Use the debugger toolbar to step or continue.');
    else if(viceProbeC64)message(current.status.viceProbeSupported===true?'VICE probe started, paused at a frame boundary. In Debug, set a breakpoint, then Play.':'The VICE probe did not start.');
    else if(foundry)message(`Foundry preview running on ${MACHINES[id].name}${current.status.state==='paused'?' (paused)':''}. ${previewOrigin(build.foundryPreview)} Neither route updates any files.`);
    else if(build.worldProof)message(`Verified NES cartridge ${build.binarySha256.slice(0,12)} loaded; runtime ${current.status.state==='paused'?'paused':'ready'}. Source ${build.worldProof.sourceSha256.slice(0,12)}; captured input ${build.worldProof.inputSha256.slice(0,12)}; ${build.worldProof.routeAttempts} verified attempts. Editor source is unchanged. Live play starts from reset, not the recorded replay. Choose Focus keyboard to play.`);
    else if(build.foundryProof)message(`Measured cartridge ${build.binarySha256.slice(0,12)} loaded; runtime ${current.status.state==='paused'?'paused':'ready'}. Source snapshot ${build.foundryProof.sourceHash.slice(0,12)}; drawing ${build.foundryProof.drawingHash.slice(0,12)}. Editor source is unchanged. Live play is not the measured no-input frame.`);
    else message(c64State?'C64 state restored, paused and muted. Resume when ready. Source and original native exports are unchanged.':atariDisk && $('atariDiskWritable').checked && !atariDisk.writable?'ATR booted read-only: its header is write-protected. The writable-copy option cannot override that protection.':atariDisk?`ATR booted as D1 ${atariDisk.writable?'with a writable runtime copy':'read-only'}. Save disk locally or Export current ATR explicitly; there is no autosave.`:document.hidden?'Program ready, paused while this tab is hidden. Resume when you return.':build.source!==null && !buildIsCurrent(build)?'Running the older source captured when Build was pressed, including its dependencies. Stop and rebuild for current edits.':bootFirmware && id==='atari'?'Replacement BASIC is running locally. Choose Atari keyboard mode and Focus keyboard to type. Editor source is unchanged.':bootFirmware && id==='c64'?(current.status.firmware==='user'?'Local C64 firmware is running.':'Incomplete Open ROMs replacement firmware is running.')+' Choose C64 keyboard mode and Focus keyboard to type. Source and native exports are unchanged.':'Real browser emulation is running. Choose View running screen, then Focus keyboard to play.');
    return {status:'started',build,runtime:current.status.state};
  } catch(error){
    // A generated preview is not an editor build: report it without build-failure or problem-list state.
    if(foundry&&epoch===runtimeEpoch&&error.name!=='AbortError'){message('Foundry preview did not start: '+error.message);return {status:'failed',error};}
    if(epoch===runtimeEpoch && error.name!=='AbortError')reportBuildFailure(error,{id,capturedWorkspace,buildPhase,problemsAllowed:!autoDemo&&demoSource===null,
      failure:{revision:failureRevision,projectIdentity:failureProjectIdentity,entryPath:failureEntryPath,contentGeneration:failureContentGeneration,contentIdentity:failureContentIdentity}});
    return {status:'failed',error};}
  finally{launchPending=false;signal?.removeEventListener('abort',cancelLaunch);if(epoch===runtimeEpoch){starting=false;buildAbort=null;buildingSource=null;buildingWorkspace=null;renderRuntime();}}
}
async function playMeasuredCartridge(candidate,{signal,isCurrent=()=>true}={}) {
  if(measuredPlayPending||worldPlayPending||foundryPlayPending||starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch)return {status:'cancelled'};
  const id=controller.current,revision=documentRevision,intent=++importIntent,initialEpoch=runtimeEpoch;
  if(!['gameboy','nes'].includes(candidate?.target)||candidate.target!==id)throw new Error('Choose the measured cartridge’s machine before playing.');
  const current=()=>!signal?.aborted&&isCurrent()&&controller.current===id&&documentRevision===revision&&importIntent===intent&&!controller.pendingSwitch&&!controller.saving;
  if(!current())return {status:'cancelled'};
  measuredPlayPending=true;
  try{
    // Copy before the first await. Proof artifacts and the open source are distinct.
    if(!(candidate.program instanceof Uint8Array)||candidate.program.length!==(id==='gameboy'?32768:40976)||typeof candidate.source!=='string'||candidate.recipe!=='foundry-pixels-v1')throw new Error('Unsupported measured cartridge snapshot.');
    const program=candidate.program.slice(),source=candidate.source;
    const proof=Object.freeze(Object.fromEntries(['target','recipe','sourceHash','nativeHash','frameHash','drawingHash'].map(key=>[key,candidate[key]])));
    if(!['sourceHash','nativeHash','frameHash','drawingHash'].every(key=>/^[0-9a-f]{64}$/.test(proof[key]))||!Array.isArray(candidate.pixels)||candidate.pixels.length!==64||!candidate.pixels.every(v=>Number.isInteger(v)&&v>=0&&v<=3))throw new Error('Invalid measured snapshot identity.');
    const pixels=new Uint8Array(candidate.pixels);
    await validators[id](program);
    const [nativeHash,sourceHash,drawingHash]=await Promise.all([hash(program),hash(new TextEncoder().encode(source)),hash(pixels)]);
    if(!current()||runtimeEpoch!==initialEpoch)return {status:'cancelled'};
    if(nativeHash!==proof.nativeHash||sourceHash!==proof.sourceHash||drawingHash!==proof.drawingHash)throw new Error('Measured cartridge, source or drawing hash mismatch.');
    if((nativePrograms.has(id)||(adapter&&!startupDemo))&&!window.confirm('Play this measured cartridge? This replaces the selected imported cartridge and stops the current run. Export the old native file first if needed. Editor source and saved projects are unchanged.'))return {status:'cancelled'};
    if(!current()||runtimeEpoch!==initialEpoch)return {status:'cancelled'};
    if(!await stopSession(true,{isCurrent:()=>current()&&runtimeEpoch===initialEpoch}))return {status:'cancelled'};
    if(!current()||runtimeEpoch!==initialEpoch+1)return {status:'cancelled'};
    const imported={program,filename:`foundry-measured.${id==='gameboy'?'gb':'nes'}`,foundryProof:proof};
    nativePrograms.set(id,imported);
    const outcome=await startSession(true,false,null,null,{expectedNative:imported,isCurrent:current,signal});
    if(outcome?.status==='failed')throw outcome.error;
    if(outcome?.status==='started'&&current())roomSurfaces?.focus('machine');
    return outcome||{status:'cancelled'};
  }finally{measuredPlayPending=false;renderRuntime();}
}
// Explicit playback of a fully checked, captured proof. Source/editor are never applied.
async function playVerifiedWorldCartridge(candidate,{signal,isCurrent=()=>true}={}) {
  if(worldPlayPending||measuredPlayPending||foundryPlayPending||starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch)return {status:'cancelled'};
  if(controller.current!=='nes')throw new Error('Choose NES through the normal machine switch before playing this verified cartridge.');
  const revision=documentRevision,intent=++importIntent,initialEpoch=runtimeEpoch;
  const current=()=>!signal?.aborted&&isCurrent()&&controller.current==='nes'&&documentRevision===revision&&importIntent===intent&&!controller.pendingSwitch&&!controller.saving;
  if(!current())return {status:'cancelled'};
  worldPlayPending=true;
  let imported=null,previous=null,previousBuild=null,started=false;
  try{
    // The production validator snapshots before await, checks exact hashes and
    // generated source/checkpoints, and returns a separate immutable identity.
    const checked=await (await import('./world-native-playback.mjs')).prepareWorldNativeCartridge(candidate,{signal});
    if(!current()||runtimeEpoch!==initialEpoch)return {status:'cancelled'};
    if((nativePrograms.has('nes')||(adapter&&!startupDemo))&&!window.confirm(`Play verified NES cartridge ${checked.proof.binarySha256.slice(0,12)}? This replaces the selected NES native file and stops the current run. Export the old native file first if needed. Editor source, drawing and saved projects stay unchanged. Live play starts from reset, not the recorded route.`))return {status:'cancelled'};
    if(!current()||runtimeEpoch!==initialEpoch)return {status:'cancelled'};
    if(!await stopSession(true,{isCurrent:()=>current()&&runtimeEpoch===initialEpoch}))return {status:'cancelled'};
    if(!current()||runtimeEpoch!==initialEpoch+1)return {status:'cancelled'};
    previous=nativePrograms.get('nes');previousBuild=lastBuild;
    imported={program:checked.program.slice(),filename:'world-route-verified.nes',worldProof:checked.proof};
    nativePrograms.set('nes',imported);
    const outcome=await startSession(true,false,null,null,{expectedNative:imported,isCurrent:current,signal});
    if(outcome?.status==='failed')throw outcome.error;
    started=outcome?.status==='started'&&current();
    if(started)roomSurfaces?.focus('machine');
    return started?outcome:{status:'cancelled'};
  }finally{
    // Failed or stale launch must not silently replace the selected cartridge.
    // Never restore over a newer import/navigation, and never roll back a live run.
    if(imported&&!started&&nativePrograms.get('nes')===imported){
      if(previous)nativePrograms.set('nes',previous);else nativePrograms.delete('nes');
      if(lastBuild?.worldProof===imported.worldProof)lastBuild=previousBuild;
    }
    worldPlayPending=false;renderRuntime();
    // Clear only this abandoned loading message, never a newer run, error or
    // navigation status. The proof panel owns its separate detailed outcome.
    if(!started&&controller.current==='nes'&&documentRevision===revision&&importIntent===intent&&!starting&&!stopping&&!['running','paused'].includes(adapter?.status.state)&&$('status').textContent==='Loading a native program locally…')message('Verified NES playback cancelled. No new cartridge is running. Your source and drawing are kept.');
  }
}
// Foundry Build & play: compile a generated snapshot with the machine's normal compiler, then start the
// normal emulator. It never edits the workspace, storage or imported files, and an old run is only
// stopped after the new program compiled and replacement was confirmed.
async function playFoundryBuild(request,{signal,isCurrent=()=>true}={}) {
  if(foundryPlayPending||measuredPlayPending||worldPlayPending||starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch)
    return {status:'cancelled',message:'Cancelled. Another build, switch or save is in progress.'};
  const id=controller.current,revision=documentRevision,intent=++importIntent,initialEpoch=runtimeEpoch,boundary=projectBoundary;
  if(request?.machineId!==id||!MACHINES[id]?.live||!compilers[id])throw new Error('Choose the target machine before building.');
  const fileLane=request.fileId!==undefined;
  if(fileLane?typeof request.fileId!=='string'||!request.fileId:typeof request.source!=='string'||!request.source||request.source.length>MAX_PROJECT_BYTES)throw new Error(fileLane?'The linked source file is missing.':'The generated source is missing or too large.');
  const current=()=>!signal?.aborted&&isCurrent()&&controller.current===id&&documentRevision===revision&&importIntent===intent&&!controller.pendingSwitch&&!controller.saving;
  if(!current())return {status:'cancelled'};
  // View captured before any await. Focus returns to the machine only if the user is still looking at it.
  const origin={focused:roomSurfaces?.focused||null,fullWindow:!!roomSurfaces?.fullWindow},buildingText=`Building the Foundry preview for ${MACHINES[id].name} locally…`;
  const abort=new AbortController(),relay=()=>abort.abort();
  signal?.addEventListener('abort',relay,{once:true});
  foundryPlayPending=true;
  try{
    if(id==='c64')c64Workbench.settings(false);
    message(buildingText);renderRuntime();
    // File lane: the selected file is a temporary entry on a detached snapshot. The controller's
    // build entry is never changed; includes resolve through the normal workspace rules.
    let captured,sourcePath=null;
    if(fileLane){
      const project=controller.project,file=workspaceFiles(project,MACHINES[id].file).find(item=>item.id===request.fileId);
      if(!file)throw new Error('The linked source file no longer exists');
      captured=prepareWorkspaceBuild({...project,entryFileId:file.id},MACHINES[id].file);sourcePath=file.path;
    }else captured=prepareWorkspaceBuild(createProject(id,request.source),MACHINES[id].file);
    const result=await compilers[id](captured.source,{signal:abort.signal});
    if(!current()||runtimeEpoch!==initialEpoch)return {status:'cancelled'};
    const program=result.program.slice();
    const [sourceSha256,binarySha256]=await Promise.all([hash(new TextEncoder().encode(captured.source)),hash(program)]);
    if(!current()||runtimeEpoch!==initialEpoch)return {status:'cancelled'};
    const lessonId=fileLane&&typeof request.learning?.lessonId==='string'?request.learning.lessonId:null;
    const learning=lessonId?Object.freeze({lessonId,fileId:request.fileId}):null;
    // Challenge-only byte evidence, taken from this same compile and detached workspace capture.
    const byteEvidence=learning&&request.learning.byteEvidence===true?Object.freeze({program:program.slice(),workspaceSha256:await hash(new TextEncoder().encode(captured.identity)),
      compilerVersion:result.compilerVersion,debugInfo:result.debugInfo?Object.freeze({...result.debugInfo}):null}):null;
    if(!current()||runtimeEpoch!==initialEpoch)return {status:'cancelled'};
    const build={program,source:null,sourceSha256,binarySha256,workspaceIdentity:null,lineMap:null,entryPath:null,dependencies:[],
      kind:'foundry-preview',filename:'PROGRAM.'+MACHINES[id].extension.toUpperCase(),
      diagnostics:(result.diagnostics||[]).map(value=>mapWorkspaceDiagnostics(value,captured.lineMap)),compilerVersion:result.compilerVersion,debugInfo:null,
      foundryPreview:Object.freeze({kind:request.kind==='world'?'world':'sprite',machineId:id,sourceHash:sourceSha256,binaryHash:binarySha256,sourcePath,sourceFileId:fileLane?request.fileId:null,learning}),
      // Internal evidence for the lesson only. It is never lastBuild and never an editor build.
      learningProjection:learning?Object.freeze({kind:'compiled',source:captured.source,sourceSha256,binarySha256,workspaceIdentity:captured.identity,
        entryFileId:captured.entry.id,entryPath:captured.entry.path,dependencies:captured.dependencies,lineMap:captured.lineMap,filename:'PROGRAM.'+MACHINES[id].extension.toUpperCase(),
        lessonId,fileId:request.fileId,projectId:boundary,...(byteEvidence||{})}):null};
    const running=['running','paused'].includes(adapter?.status.state);
    if(running&&!startupDemo&&!window.confirm(`Replace the current ${MACHINES[id].name} run with this Foundry preview? The running program stops. Your editor source, saved projects and imported files stay unchanged.`))
      return {status:'cancelled',message:'Cancelled. The current run was kept.'};
    if(!current()||runtimeEpoch!==initialEpoch)return {status:'cancelled'};
    if(adapter){
      if(!await stopSession(true,{isCurrent:()=>current()&&runtimeEpoch===initialEpoch}))return {status:'cancelled'};
      if(!current()||runtimeEpoch!==initialEpoch+1)return {status:'cancelled'};
    }
    const priorBuild=lastBuild,priorAdapter=adapter;
    let outcome;
    try{outcome=await startSession(false,false,null,null,{foundry:build,isCurrent:current,signal:abort.signal});}
    catch(error){cleanFailedFoundry(build,priorBuild,priorAdapter,initialEpoch);throw error;}
    if(outcome?.status==='failed'){cleanFailedFoundry(build,priorBuild,priorAdapter,initialEpoch);throw outcome.error;}
    if(outcome?.status!=='started')return {status:'cancelled'};
    // The session is valid now. A changed view only skips the focus handoff; it never stops the run.
    // Compare with the view captured before compiling began, not the view after the awaits.
    const started=adapter;
    if(started&&current()&&roomSurfaces&&(roomSurfaces.focused||null)===origin.focused&&!!roomSurfaces.fullWindow===origin.fullWindow){
      roomSurfaces.focus('machine');
      foundryReturn={adapter:started,epoch:runtimeEpoch,machineId:id,fullWindow:origin.fullWindow,desk:!origin.focused,lessonId};
      syncFoundryBack();
    }
    return outcome;
  }catch(error){
    if(error?.name!=='AbortError'&&!signal?.aborted)message('Foundry preview not started: '+(error?.message||error));
    throw error;
  }finally{
    signal?.removeEventListener('abort',relay);foundryPlayPending=false;renderRuntime();
    // Replace only this abandoned progress text; never a newer run, error or navigation status.
    if($('status').textContent===buildingText&&!starting&&!stopping)message('Foundry preview cancelled. Nothing new was started.');
  }
}
// A failed launch may have assigned lastBuild and an adapter before throwing. Undo only what this
// preview still owns, and release only the adapter it created, never a newer one.
function cleanFailedFoundry(build,priorBuild,priorAdapter,epoch){
  if(lastBuild?.foundryPreview&&lastBuild.foundryPreview===build.foundryPreview)lastBuild=priorBuild;
  if(runtimeEpoch!==epoch&&runtimeEpoch!==epoch+1)return;
  const failed=adapter;
  if(failed&&failed!==priorAdapter&&!['running','paused'].includes(failed.status?.state)){
    adapter=null;
    void releaseRuntime(failed).catch(()=>{});
  }
}
// First unused `<base>[-n].<MAIN extension>` ignoring case, or null path when -24 is taken.
function nextGeneratedPath(files,mainPath,base){
  const extension=(/\.([A-Za-z0-9]{1,8})$/.exec(mainPath)?.[1]||'asm').toLowerCase();
  const taken=new Set(files.map(file=>file.path.toLowerCase()));
  for(let n=1;n<=24;n++){const candidate=`${base}${n>1?'-'+n:''}.${extension}`;if(!taken.has(candidate.toLowerCase()))return {path:candidate,extension};}
  return {path:null,extension};
}
// Adds one new file through the controller's normal validation. Never replaces a file, the build
// entry or the active-file choice; names are unique ignoring case. Callers open and report it.
function addGeneratedWorkspaceFile({machineId,base,idPrefix,source,compactId=false}){
  if(machineId!==controller.current||starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch||foundryPlayPending||lessonFilePending)throw new Error('another build, switch or save is in progress');
  const mainPath=MACHINES[machineId].file,files=workspaceFiles(controller.project,mainPath);
  if(files.length>=24)throw new Error('the workspace already has 24 files');
  const {path,extension}=nextGeneratedPath(files,mainPath,base);
  if(!path)throw new Error(`${base}.${extension} through ${base}-24.${extension} already exist`);
  const uuid=()=>crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),value=>value.toString(16).padStart(2,'0')).join('');
  const uuid32=()=>{const raw=uuid().replace(/-/g,'').toLowerCase();return /^[0-9a-f]{32}$/.test(raw)?raw:Array.from(crypto.getRandomValues(new Uint8Array(16)),value=>value.toString(16).padStart(2,'0')).join('');};
  let id;do id=idPrefix+(compactId?uuid32():uuid());while(files.some(file=>file.id===id));
  controller.updateWorkspace([...files.map(file=>({id:file.id,path:file.path,source:file.source})),{id,path,source}]);
  return {id,path};
}
// Learning supporting files: one stable file per project, machine and lesson. Single-file catalog
// lessons qualify by sample basename (see lessonFileSupported). The link is a file ID; the file itself lives in the workspace.
const lessonFileLinks=new Map();
// Dedicated lesson samples (dos-position, dos-colour, dos-boundary and spectrum-boundary). Each lesson ID, machine, file name and
// asset path is fixed here and never taken from the catalog, the machine table or the learner. Every entry must equal
// DEDICATED_SAMPLE_TARGETS in learning-catalog.mjs (a test keeps them equal), which learning-state.mjs also uses to refuse any
// sample event that does not name the exact lesson, machine and path. A dedicated lesson never reads or replaces the build entry
// and never uses the machine's default example, and no lesson can fetch another lesson's asset.
const ROOM_DOS_POSITION_LESSON='dos-position',ROOM_DOS_POSITION_SAMPLE='./examples/dos-move.asm';
const ROOM_DOS_COLOUR_LESSON='dos-colour',ROOM_DOS_COLOUR_SAMPLE='./examples/dos-colour.asm';
const ROOM_DOS_BOUNDARY_LESSON='dos-boundary',ROOM_DOS_BOUNDARY_SAMPLE='./examples/dos-boundary.asm';
const ROOM_SPECTRUM_BOUNDARY_LESSON='spectrum-boundary',ROOM_SPECTRUM_BOUNDARY_SAMPLE='./examples/spectrum-boundary.asm';
const ROOM_DEDICATED_SAMPLES=Object.freeze({
  [ROOM_DOS_POSITION_LESSON]:Object.freeze({machineId:'dos',sample:'dos-move.asm',asset:ROOM_DOS_POSITION_SAMPLE}),
  [ROOM_DOS_COLOUR_LESSON]:Object.freeze({machineId:'dos',sample:'dos-colour.asm',asset:ROOM_DOS_COLOUR_SAMPLE}),
  [ROOM_DOS_BOUNDARY_LESSON]:Object.freeze({machineId:'dos',sample:'dos-boundary.asm',asset:ROOM_DOS_BOUNDARY_SAMPLE}),
  [ROOM_SPECTRUM_BOUNDARY_LESSON]:Object.freeze({machineId:'spectrum',sample:'spectrum-boundary.asm',asset:ROOM_SPECTRUM_BOUNDARY_SAMPLE}),
});
const dedicatedSampleOf=lesson=>{
  if(!lesson||lesson.dedicatedSample!==true||typeof lesson.id!=='string'||!Object.hasOwn(ROOM_DEDICATED_SAMPLES,lesson.id))return null;
  const target=ROOM_DEDICATED_SAMPLES[lesson.id];
  return target.machineId===lesson.machineId&&target.sample===lesson.sample?target.asset:null;
};
const lessonSamplePath=lesson=>dedicatedSampleOf(lesson)??MACHINES[controller.current].sample;
// A dedicated sample must hold the unedited starting line exactly once and not the edit. Other lessons are unchanged.
const lessonSampleUsable=(lesson,source)=>dedicatedSampleOf(lesson)===null||(typeof source==='string'&&source.split(lesson.from).length===2&&!source.includes(lesson.to));
const lessonSampleEvent=(lesson,machineId,source,projectId)=>{
  const asset=dedicatedSampleOf(lesson);
  return asset===null?{machineId,source,projectId}:{machineId,lessonId:lesson.id,asset,source,projectId};
};
// Lessons whose linked-file run may show the startup OAM sprite-0 position measured by the Game Boy core.
const POSITION_LESSONS=new Set(['ghost-position','ghost-height']);
// The one NES lesson whose linked-file run may show the startup sprite 0 screen position read from the NES core.
const ROOM_NES_POSITION_LESSON='nes-position';
// The one Spectrum lesson whose linked-file run may show the startup ULA attribute byte read from the Spectrum core
// at the first square's attribute cell (Spectrum Lights starts its square at $598F).
const ROOM_SPECTRUM_ATTRIBUTE_LESSON='spectrum-attributes',ROOM_SPECTRUM_ATTRIBUTE_ADDRESS=0x598f;
// The one Spectrum lesson whose linked-file run may show the lit attribute cell the Spectrum core finds by scanning the whole
// 32 x 24 attribute map (no cell is assumed here; the lesson moves the square to another cell).
const ROOM_SPECTRUM_CELL_LESSON='spectrum-cell';
// The one Atari 2600 lesson whose linked-file run may show the lantern's painted left edge, observed once from the adapter.
const ROOM_ATARI2600_POSITION_LESSON='atari2600-position';
const ROOM_C64_BACKGROUND_LESSON='c64-background';
const ROOM_C64_POSITION_LESSON='c64-position';
// The one DOS lesson whose linked-file run may show the first row of the guest VGA text screen, reported once by the DOS adapter.
const ROOM_DOS_BANNER_LESSON='dos-banner',ROOM_DOS_BANNER_MAX_FRAMES=120;
// ---- DOS banner gate (begin) ----
// The DOS adapter may call onBanner synchronously inside start(), before startSession has handed the started evidence of this run
// to the learning panel. The gate keeps one bounded copy until release(), which startSession calls right after that evidence,
// and delivers it only while the same run is still live. close() (stop, error, replacement) drops it for good.
function createDosBannerGate({maxFrames,isLive,deliver}){
  let held=null,released=false,closed=false,seen=false;
  const send=sample=>{
    if(closed||!isLive())return;
    try{deliver(sample);}catch(error){console.error('DOS banner consumer:',error);}
  };
  return Object.freeze({
    report(report){
      if(seen||closed)return;
      seen=true;
      if(!report||report.origin!=='v86-vga-text'||typeof report.banner!=='string'||!report.banner||typeof report.screen!=='string'||report.screen.length>4096||!Number.isInteger(report.frames)||report.frames<0||report.frames>maxFrames)return;
      const sample=Object.freeze({banner:report.banner,screen:report.screen,frames:report.frames,origin:report.origin});
      if(released)send(sample);else held=sample;
    },
    release(){
      if(released||closed)return;
      released=true;
      const sample=held;held=null;
      if(sample)send(sample);
    },
    close(){closed=true;held=null;},
  });
}
// ---- DOS banner gate (end) ----
// The one DOS lesson whose linked-file run may show where the @ stands on the guest VGA text screen (dos-position, ROOM_DOS_POSITION_LESSON).
const ROOM_DOS_POSITION_MAX_FRAMES=120;
// ---- DOS position gate (begin) ----
// The same holding rule as the banner gate, for the position report. It checks only the report's types and bounds. The learning panel
// re-reads the complete screen itself and refuses anything that is not the exact sample layout.
function createDosPositionGate({maxFrames,isLive,deliver}){
  let held=null,released=false,closed=false,seen=false;
  const send=sample=>{
    if(closed||!isLive())return;
    try{deliver(sample);}catch(error){console.error('DOS position consumer:',error);}
  };
  return Object.freeze({
    report(report){
      if(seen||closed)return;
      seen=true;
      if(!report||report.origin!=='v86-vga-text'||!Number.isInteger(report.column)||!Number.isInteger(report.row)||!Number.isInteger(report.markerColumn)||!Number.isInteger(report.markerRow)||typeof report.screen!=='string'||report.screen.length>4096||!Number.isInteger(report.frames)||report.frames<0||report.frames>maxFrames)return;
      const sample=Object.freeze({column:report.column,row:report.row,markerColumn:report.markerColumn,markerRow:report.markerRow,screen:report.screen,frames:report.frames,origin:report.origin});
      if(released)send(sample);else held=sample;
    },
    release(){
      if(released||closed)return;
      released=true;
      const sample=held;held=null;
      if(sample)send(sample);
    },
    close(){closed=true;held=null;},
  });
}
// ---- DOS position gate (end) ----
let lessonFilePending=false;
const lessonFileKey=lesson=>JSON.stringify([projectSlot(controller.project),controller.current,lesson.id]);
const sampleBasename=value=>typeof value==='string'?value.split(/[\\/]/).pop().toLowerCase():'';
// Any compatible single-file catalog lesson whose sample is this machine's example. Workspace lessons keep their own exercise.
const lessonFileSupported=lesson=>{
  if(!lesson||lesson.machineId!==controller.current||lesson.requiresWorkspace||typeof lesson.id!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(lesson.id))return false;
  const machine=MACHINES[controller.current];
  if(!machine?.live||!compilers[controller.current])return false;
  // A dedicated sample is trusted only for its one fixed target. Any other dedicated lesson is unsupported, never
  // matched against the machine's default example.
  if(lesson.dedicatedSample===true)return dedicatedSampleOf(lesson)!==null;
  if(!machine.sample)return false;
  const base=sampleBasename(lesson.sample);
  return base!==''&&sampleBasename(machine.sample)===base;
};
// New lesson file IDs are lesson-<slug>--<uuid32> (at most 64 characters), so a saved, reloaded or renamed
// project can find its own file again. A slug too long to fit gets an untagged ID and only a session link.
const lessonIdTag=lesson=>lesson.id.length<=23?`lesson-${lesson.id}--`:null;
function linkedLessonFile(lesson){
  if(!lessonFileSupported(lesson))return {linked:false,file:null,ambiguous:false};
  const files=workspaceFiles(controller.project,MACHINES[controller.current].file),key=lessonFileKey(lesson);
  // A recorded ID is authoritative: if its file is gone the link is missing, never an unrelated file at the same path.
  const fileId=lessonFileLinks.get(key);
  if(fileId)return {linked:true,file:files.find(item=>item.id===fileId)||null,ambiguous:false};
  const prefix=lessonIdTag(lesson);
  if(!prefix)return {linked:false,file:null,ambiguous:false};
  const found=files.filter(item=>item.id.startsWith(prefix)&&/^[0-9a-f]{32}$/.test(item.id.slice(prefix.length)));
  if(found.length>1)return {linked:false,file:null,ambiguous:true};
  if(found.length===0)return {linked:false,file:null,ambiguous:false};
  lessonFileLinks.set(key,found[0].id);
  return {linked:true,file:found[0],ambiguous:false};
}
// Full-window and wide layouts keep Learning beside the editor. The actual compact workbench class wins
// first, even in full-window mode: compact layouts give the editor the space.
const lessonBesideCode=()=>{
  if($('workbenchScreen')?.classList.contains('ide-compact'))return false;
  return document.body.classList.contains('ide-full-window')||!!window.matchMedia?.('(min-width: 1100px)')?.matches;
};
function revealLessonFile(lesson,file,exactRange=null){
  const beside=lessonBesideCode();
  if(beside)workspaceWorkbench?.openFile(file.id,{focus:false});
  else{workspaceWorkbench?.openFile(file.id);modernWorkbench?.openSource();}
  const text=file.source,token=[lesson.from,lesson.to].find(value=>typeof value==='string'&&value&&text.includes(value));
  const start=token?text.indexOf(token):-1;
  const range=exactRange||(lesson.id==='ghost-position'?startXToken(text):start>=0?{start,end:start+token.length}:null);
  if(range)modernWorkbench?.revealSelection(range.start,range.end,...(beside?[{focus:false}]:[]));
  if(beside)$('source')?.focus();
}
async function openLessonFile(lesson,{isCurrent=()=>true}={}){
  if(!lessonFileSupported(lesson))return {status:'cancelled'};
  const existing=linkedLessonFile(lesson),ambiguousMessage='More than one file in this project looks like this lesson’s file, so none was chosen and nothing was added. Rename or delete the extra copies, then open it again.';
  if(existing.ambiguous)return {status:'cancelled',message:ambiguousMessage};
  if(existing.file){
    revealLessonFile(lesson,existing.file);
    // A reloaded project has no canonical-sample observation. The Challenge needs one to recognise its unedited baseline.
    if(lesson.byteEvidence===true||dedicatedSampleOf(lesson)!==null){const id=controller.current,boundary=projectBoundary,fileId=existing.file.id;void localAsset(lessonSamplePath(lesson)).then(source=>{if(typeof source==='string'&&source&&source.length<=MAX_PROJECT_BYTES&&controller.current===id&&projectBoundary===boundary&&isCurrent()&&linkedLessonFile(lesson).file?.id===fileId&&lessonSampleUsable(lesson,source))learningWorkbench?.observe('sample',lessonSampleEvent(lesson,id,source,boundary));}).catch(()=>{});}
    return {status:'opened',created:false,file:{id:existing.file.id,path:existing.file.path}};
  }
  if(lessonFilePending||foundryPlayPending||starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch)return {status:'cancelled'};
  const id=controller.current,revision=documentRevision,slot=projectSlot(controller.project),key=lessonFileKey(lesson),boundary=projectBoundary;
  const current=()=>isCurrent()&&controller.current===id&&documentRevision===revision&&projectBoundary===boundary&&projectSlot(controller.project)===slot&&!controller.pendingSwitch&&!controller.saving&&!lessonFilePending;
  lessonFilePending=true;
  let source;
  try{source=await localAsset(lessonSamplePath(lesson));}
  finally{lessonFilePending=false;}
  if(typeof source!=='string'||!source||source.length>MAX_PROJECT_BYTES||!lessonSampleUsable(lesson,source))throw new Error('The lesson sample could not be read.');
  if(!current())return {status:'cancelled'};
  // A link made while the sample loaded wins; never add a second file.
  const raced=linkedLessonFile(lesson);
  if(raced.ambiguous)return {status:'cancelled',message:ambiguousMessage};
  if(raced.file){revealLessonFile(lesson,raced.file);return {status:'opened',created:false,file:{id:raced.file.id,path:raced.file.path}};}
  // Canonical fetched source, observed once before the new link exists. The initial default may never establish it.
  learningWorkbench?.observe('sample',lessonSampleEvent(lesson,id,source,boundary));
  const tag=lessonIdTag(lesson);
  const created=addGeneratedWorkspaceFile({machineId:id,base:`lesson-${lesson.id}`,idPrefix:tag||'lesson-',source,compactId:!!tag});
  lessonFileLinks.set(key,created.id);
  const file=workspaceFiles(controller.project,MACHINES[id].file).find(item=>item.id===created.id);
  if(file)revealLessonFile(lesson,file);
  message(`Created ${created.path} from the ${MACHINES[id].name} lesson sample. Build entry ${buildEntry().path} is unchanged.`);
  return {status:'opened',created:true,file:created};
}
function focusLessonFile(lesson){
  const {file}=linkedLessonFile(lesson);
  if(!file)return false;
  revealLessonFile(lesson,file);
  return true;
}
// Exact, whitespace-tolerant matches of one lesson token. Word-character edges may not touch more word
// characters, so "EQU 80" never matches inside "EQU 800". At most three are returned.
function lessonTokenRanges(text,token){
  if(typeof text!=='string'||typeof token!=='string'||!token.trim())return [];
  const trimmed=token.trim(),parts=trimmed.split(/\s+/).map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const word=/[A-Za-z0-9_$]/;
  const pattern=(word.test(trimmed[0])?'(?<![A-Za-z0-9_$])':'')+parts.join('\\s+')+(word.test(trimmed.at(-1))?'(?![A-Za-z0-9_$])':'');
  const found=[],expression=new RegExp(pattern,'g');
  for(let match;found.length<3&&(match=expression.exec(text));){
    found.push({start:match.index,end:match.index+match[0].length});
    if(match[0].length===0)expression.lastIndex++;
  }
  return found;
}
// The single current location of this lesson's edit in its linked file: the original line or the lesson's
// own edit. Missing or repeated matches select nothing; no other file or line is ever used instead.
function lessonLineRange(lesson,text){
  if(lesson?.id==='ghost-position'){
    const range=startXToken(text);
    return range&&Number.isInteger(range.start)&&Number.isInteger(range.end)&&range.start>=0&&range.end>range.start&&range.end<=text.length?range:null;
  }
  const all=[...lessonTokenRanges(text,lesson?.from),...lessonTokenRanges(text,lesson?.to)];
  const unique=all.filter((range,index)=>all.findIndex(other=>other.start===range.start&&other.end===range.end)===index);
  return unique.length===1?unique[0]:null;
}
// Jump to the lesson's line in its own linked file only. Returns true only when one exact range was selected.
function focusLessonLine(lesson){
  if(!lesson||typeof lesson.id!=='string')return false;
  const {file}=linkedLessonFile(lesson);
  if(!file)return false;
  const range=lessonLineRange(lesson,file.source);
  if(!range)return false;
  revealLessonFile(lesson,file,range);
  return true;
}
// Concise real failure from this lesson file's own run. Valid only while that file is byte-identical.
const lessonRunDiagnostics=new Map();
const diagnosticText=value=>String(value||'').replace(/\s+/g,' ').trim().slice(0,240);
async function runLessonFile(lesson,{isCurrent=()=>true}={}){
  const {file}=linkedLessonFile(lesson);
  if(!file)return {status:'cancelled',message:'The lesson file is missing. Open it again first.'};
  const key=lessonFileKey(lesson),source=file.source,fileId=file.id;
  lessonRunDiagnostics.delete(key);
  try{
    return await playFoundryBuild({machineId:controller.current,fileId,kind:'sprite',learning:{lessonId:lesson.id,...(lesson.byteEvidence===true?{byteEvidence:true}:{})}},{isCurrent});
  }catch(error){
    const text=diagnosticText(error?.message);
    if(error?.name!=='AbortError'&&text){
      lessonRunDiagnostics.set(key,Object.freeze({lessonId:lesson.id,fileId,source,text}));
      learningWorkbench?.refresh();
    }
    throw error;
  }
}
// Restore only the linked exercise file to the canonical machine sample. Needs explicit confirmation when
// the file differs. Revalidates identity and current bytes after every await. Never builds or runs.
async function resetLessonFile(lesson,{isCurrent=()=>true}={}){
  if(!lessonFileSupported(lesson)||lessonFilePending||foundryPlayPending||starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch)return false;
  const first=linkedLessonFile(lesson);
  if(!first.file||first.ambiguous)return false;
  const id=controller.current,slot=projectSlot(controller.project),key=lessonFileKey(lesson),epoch=runtimeEpoch,fileId=first.file.id,before=first.file.source;
  const same=()=>{
    if(!isCurrent()||controller.current!==id||projectSlot(controller.project)!==slot||runtimeEpoch!==epoch||lessonFileKey(lesson)!==key)return null;
    if(starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch||foundryPlayPending)return null;
    const live=linkedLessonFile(lesson);
    return live.file&&!live.ambiguous&&live.file.id===fileId?live.file:null;
  };
  lessonFilePending=true;
  let canonical;
  try{canonical=await localAsset(lessonSamplePath(lesson));}
  catch(error){message('The lesson sample could not be read, so nothing was reset: '+(error?.message||error));return false;}
  finally{lessonFilePending=false;}
  if(typeof canonical!=='string'||!canonical||canonical.length>MAX_PROJECT_BYTES){message('The lesson sample could not be verified, so nothing was reset.');return false;}
  // The fetched sample must still contain the lesson's starting line exactly once and not its edited form.
  const starts=lessonTokenRanges(canonical,lesson.from).length,edits=lessonTokenRanges(canonical,lesson.to).length;
  if(lesson.id==='ghost-position'?!startXToken(canonical):starts!==1||edits!==0){message('The fetched sample does not match this lesson, so nothing was reset.');return false;}
  let file=same();
  if(!file||file.source!==before)return false;
  if(file.source===canonical){message(`${file.path} already matches the ${MACHINES[id].name} lesson sample.`);return true;}
  const unsaved=controller.dirty;
  const approved=await Promise.resolve(window.confirm(`Replace all of ${file.path} with the original ${MACHINES[id].name} lesson sample? Your edits in this file are lost${unsaved?' (the project has unsaved changes; this file’s edits may not be saved anywhere)':''}. Other files, the build entry and saved projects stay unchanged, and nothing is built or run.`));
  if(!approved)return false;
  file=same();
  if(!file||file.source!==before)return false;
  try{controller.editFile(fileId,canonical,MACHINES[id].file);}
  catch(error){message('The lesson file was not reset: '+(error?.message||error));return false;}
  lessonRunDiagnostics.delete(key);
  message(`Reset ${file.path} to the ${MACHINES[id].name} lesson sample. Build entry ${buildEntry().path} is unchanged and nothing was built.`);
  return true;
}
const previewOrigin=preview=>preview?.learning?`Learning file ${preview.sourcePath||''} from lesson ${preview.learning.lessonId}.`:foundryPreviewOrigin(preview);
function foundryReturnCurrent(){return !!foundryReturn&&!!roomSurfaces&&roomSurfaces.focused==='machine'&&adapter===foundryReturn.adapter&&runtimeEpoch===foundryReturn.epoch&&controller.current===foundryReturn.machineId;}
function syncFoundryBack(){
  if(foundryReturn&&!foundryReturnCurrent())foundryReturn=null;
  const button=$('foundryBack');
  if(button){
    button.hidden=!foundryReturn;
    // The same control returns to Create or to the lesson. Keep the Create wording untouched.
    if(button.dataset.createLabel===undefined)button.dataset.createLabel=button.textContent;
    button.textContent=foundryReturn?.lessonId?'Back to lesson':button.dataset.createLabel;
  }
}
$('foundryBack')?.addEventListener('click',()=>{
  const ret=foundryReturnCurrent()?foundryReturn:null;
  foundryReturn=null;syncFoundryBack();
  if(!ret||(!ret.lessonId&&!spriteFoundry))return;
  releaseKeyboard();
  if(ret.fullWindow)roomSurfaces.setFullWindow(true);
  else if(ret.desk)roomSurfaces.back();
  else roomSurfaces.focus('laptop');
  if(ret.lessonId){learningWorkbench?.setOpen(true);return;}
  if($('foundryPanel').hidden)spriteFoundry.setOpen(true);
  spriteFoundry.focusPlay();
});
function setOverview(value){
  // A machine/project change resets the 3D camera, not the flat workspace.
  // Without WebGL, clearing the focused surface hides the only usable screen.
  if(scene && roomSurfaces?.focused)roomSurfaces.back();
  overview=value;overviewKeysMuted=false;scene?.setOverview(value);$('viewBtn').setAttribute('aria-pressed',String(value));$('viewBtn').textContent=value?'↙ Return to the desk':'↗ Explore the shelf';
}
function requestMachine(id,{keepEditor=false,diskApproved=false,autoPlay=false}={}) {
  ++importIntent; // Any newer navigation intent supersedes a pending native handoff.
  if(diskBusy || diskGuard)return;
  if(!diskApproved && id!==controller.current && c64Workbench?.confirmDiscard('switching machines')===false)return;
  if(!diskApproved && id!==controller.current && atariDisk?.mayHaveWrites){
    const current=adapter,wasRunning=current?.status.state==='running';
    protectAtariDisk('switching machines').then(ok=>{if(ok){diskSwitchResume={current,wasRunning};requestMachine(id,{keepEditor,diskApproved:true,autoPlay});}});return;
  }
  editorSwitchTarget=keepEditor?id:null;
  if(!$('switchDialog').open){modalKeyboard=keyboard;modalFocus=document.activeElement;}
  pendingDemoMachine=autoPlay&&id!==controller.current?id:null;
  const result=controller.requestSwitch(id);
  if(result.requiresConfirmation){releaseKeyboard();$('switchText').textContent=`“${controller.project.name}” has unsaved edits. Save it before moving to ${MACHINES[id].name}?`;$('switchError').textContent='';if(!$('switchDialog').open)$('switchDialog').showModal();}
  else {
    if($('switchDialog').open)$('switchDialog').close();
    if(editorSwitchTarget===controller.current)roomSurfaces?.focus('laptop');
    editorSwitchTarget=null;
    if(diskSwitchResume){resumeDiskRuntime(diskSwitchResume.current,diskSwitchResume.wasRunning);diskSwitchResume=null;}
  }
}
async function resolveSwitch(action) {
  if(diskBusy || diskGuard)return;
  const result=await controller.resolveSwitch(action);
  if(result.switched || action==='cancel') {$('switchDialog').close();if(result.switched && editorSwitchTarget===controller.current)roomSurfaces?.focus('laptop');editorSwitchTarget=null;if(action==='cancel'){modalFocus?.focus();if(modalKeyboard && adapter?.status.state==='running'){keyboard=true;$('viewport').focus();renderRuntime();}}}
  if(action==='cancel')pendingDemoMachine=null;
  if(action==='cancel' && diskSwitchResume)resumeDiskRuntime(diskSwitchResume.current,diskSwitchResume.wasRunning);
  if(result.switched || action==='cancel')diskSwitchResume=null;
  else {$('switchError').textContent=result.error?.message||`Switch was not completed (${result.status}). Your current project remains open.`;}
}
function download(blob,filename) {
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function safeName(name){return name.replace(/[^a-z0-9_-]+/gi,'-').replace(/^-|-$/g,'')||'untitled';}
function commitProjectName() {
  const name=$('projectName').value.trim();
  if(name!==controller.project.name)controller.edit({name});
}
async function saveProject() {
  if(controller.saving||projectRecoveryBusy)return;
  try{commitProjectName();}catch(error){message(error.message);$('projectName').focus();return;}
  const result=await controller.save();
  message(result.status==='saved'?'Project saved in this browser. Export a copy to keep it elsewhere.'+projectRecoveryNotice():result.error?(result.error.message+(result.error.code==='LEGACY_CHANGED'?' Open Project disks to export and review recovery copies.':'')):`Save ${result.status}. Your current source is still open.`);
}
function loadProject(project,{diskApproved=false,savedCopy=false,isCurrent=()=>true}={}) {
  if(!isCurrent()||diskBusy||diskGuard||controller.saving||projectRecoveryBusy)return false;
  if(!diskApproved && c64Workbench?.confirmDiscard('loading a source project')===false)return false;
  if(!diskApproved && atariDisk?.mayHaveWrites){const current=adapter,wasRunning=current?.status.state==='running';return protectAtariDisk('loading a source project').then(ok=>{if(ok){const result=loadProject(project,{diskApproved:true,savedCopy,isCurrent});if(result===false)resumeDiskRuntime(current,wasRunning);return result;}});}
  if(starting || stopping)throw new Error('Wait for the runtime transition to finish before loading.');
  const result=controller.load(project);
  if(result.requiresConfirmation) {
    if(!window.confirm('Loading this project will discard unsaved edits in the current or destination machine. Continue?')) return false;
    controller.load(project,{discard:true});
  }
  if(savedCopy)projectStorage.rememberLoaded(project);
  $('diskDialog').close();message('Source project loaded. Emulator memory is not part of project documents.');return true;
}
async function openDisks() {
  releaseKeyboard();
  const intent=++projectListIntent;++projectLoadIntent;projectLoadBusy=false;projectRecoveryExport=null;projectListLoading=true;renderProjectRecovery();
  const list=$('diskList');list.replaceChildren();list.setAttribute('aria-busy','true');
  const pending=document.createElement('p');pending.textContent='Reading current saved projects…';list.append(pending);
  $('diskError').textContent=projectUpgradeNotice.trim();
  // Opening is synchronous. A late read must never reopen a closed dialog.
  if(!$('diskDialog').open)$('diskDialog').showModal();
  try {
    const disks=await readDisks();
    if(intent!==projectListIntent||!$('diskDialog').open)return;
    list.replaceChildren();
    if(!disks.length){const p=document.createElement('p');p.textContent='Your disk box is empty. Save a project to put it here.';list.append(p);}
    for(const project of disks) {
      const row=document.createElement('div');row.className='disk-row';
      const title=document.createElement('span');title.textContent=project.name;
      const detail=document.createElement('small');detail.textContent=`${MACHINES[project.machineId].name} · ${project.savedAt?new Date(project.savedAt).toLocaleString():'imported project'}`;title.append(detail);
      const button=document.createElement('button');button.textContent='Load';
      button.addEventListener('click',async()=>{
        if(intent!==projectListIntent||!$('diskDialog').open||projectLoadBusy||controller.saving||projectRecoveryBusy)return;
        const loadIntent=++projectLoadIntent,revision=documentRevision,epoch=runtimeEpoch,version=projectWriteVersion;
        const isCurrent=()=>intent===projectListIntent&&loadIntent===projectLoadIntent&&$('diskDialog').open&&revision===documentRevision&&epoch===runtimeEpoch&&version===projectWriteVersion&&!controller.saving;
        projectLoadBusy=true;renderProjectRecovery();button.disabled=true;list.setAttribute('aria-busy','true');$('diskError').textContent='Reading the latest copy before loading…';
        try{
          // Listing is not a baseline grant. Fetch this slot again at explicit Load.
          const current=(await readDisks()).find(item=>projectSlot(item)===projectSlot(project));
          if(!isCurrent()){if(intent===projectListIntent&&$('diskDialog').open)$('diskError').textContent='Load cancelled because your project or storage action changed. Choose Load again to use the latest copy.';return;}
          if(!current)throw new Error('This project is no longer saved. Refresh Project disks. Your edits are kept.');
          await loadProject(current,{savedCopy:true,isCurrent});
          if(isCurrent())$('diskError').textContent='Load cancelled. Your current project is unchanged.';
        }catch(error){if(isCurrent())$('diskError').textContent=error.message;}
        finally{
          if(loadIntent===projectLoadIntent){projectLoadBusy=false;button.disabled=false;list.setAttribute('aria-busy','false');}
          else if(intent===projectListIntent&&$('diskDialog').open){projectLoadBusy=false;button.disabled=false;list.setAttribute('aria-busy','false');$('diskError').textContent='Load cancelled because your project or storage action changed. Choose Load again to use the latest copy.';}
          renderProjectRecovery();
        }
      });
      row.append(title,button);list.append(row);
    }
    $('diskError').textContent=projectUpgradeNotice+projectRecoveryNotice();renderProjectRecovery();
  }catch(error){if(intent===projectListIntent&&$('diskDialog').open)$('diskError').textContent=error.message+' Editing, export and native execution remain available.';}
  finally{if(intent===projectListIntent){projectListLoading=false;list.setAttribute('aria-busy','false');renderProjectRecovery();}}
}
$('diskDialog').addEventListener('close',()=>{++projectListIntent;++projectLoadIntent;projectLoadBusy=false;projectRecoveryExport=null;projectListLoading=false;renderProjectRecovery();$('diskList').setAttribute('aria-busy','false');});
function renderProjectRecovery(){
  const info=projectStorage.getRecoveryInfo();
  $('projectRecoveryExport').hidden=!info.legacyBackupRetained&&!info.legacyChanged&&!projectReadFailed;
  $('projectRecoveryExport').disabled=projectRecoveryBusy||projectListLoading||projectLoadBusy||controller.saving;
  $('projectRecoveryAccept').hidden=!info.legacyChanged;
  $('projectRecoveryAccept').disabled=projectRecoveryBusy||projectListLoading||projectLoadBusy||controller.saving||!projectRecoveryExport||!Number.isSafeInteger(projectRecoveryExport?.revision)||typeof projectRecoveryExport?.generation!=='string'||info.legacyCheckUnavailable;
}
async function recoverProjects(accept){
  const info=projectStorage.getRecoveryInfo();
  if(projectRecoveryBusy||projectListLoading||projectLoadBusy||controller.saving||accept&&(!info.legacyChanged||!projectRecoveryExport||info.legacyCheckUnavailable))return;
  const intent=projectListIntent,exported=projectRecoveryExport;
  projectRecoveryBusy=true;++projectLoadIntent;renderProjectRecovery();
  $('diskError').textContent=accept?'Checking recovery copies before confirmation…':'Reading upgrade recovery copies…';
  try{
    const recovery=await projectStorage.readRecovery();
    if(intent!==projectListIntent||!$('diskDialog').open)return;
    if(!accept){
      download(new Blob([JSON.stringify(recovery,null,2)],{type:'application/json'}),'second-life-project-recovery.json');projectRecoveryExport=recovery;
      $('diskError').textContent='Recovery download started. Check that you have the file before keeping current saved records. Original, previously acknowledged and currently observed older-version bytes are separately labeled. Nothing was imported or deleted.';
    }else{
      if(JSON.stringify(recovery)!==JSON.stringify(exported)||recovery.currentUnavailable){projectRecoveryExport=null;throw new Error('Stored records or recovery copies changed. Export the recovery copies again before deciding.');}
      if(!window.confirm('Keep using current saved source projects and ignore these older-version edits? Check that your recovery download is saved first. Both current projects and all recovery copies are kept; nothing is imported or deleted. This does not authorize replacing any project. Close older tabs before continuing.'))return;
      ++projectWriteVersion;++projectReadIntent;
      await projectStorage.acceptLegacy(recovery);projectRecoveryExport=null;
      if(intent===projectListIntent&&$('diskDialog').open)$('diskError').textContent='Current saved projects kept. Recovery copies remain available; no source was imported, deleted or authorized for replacement.';
    }
  }catch(error){if(intent===projectListIntent&&$('diskDialog').open)$('diskError').textContent='Recovery was not completed: '+error.message;}
  finally{projectRecoveryBusy=false;renderProjectRecovery();}
}
$('projectRecoveryExport').addEventListener('click',()=>recoverProjects(false));
$('projectRecoveryAccept').addEventListener('click',()=>recoverProjects(true));
// Library browse does not load a project. A copy protects source and native disks.
createLibraryBridge({document,releaseKeyboard,readSaved:()=>readDisks(),
  getState:()=>({machineId:controller.current,revision:documentRevision,runtimeEpoch,
    writeVersion:typeof projectWriteVersion==='number'?projectWriteVersion:0,
    busy:starting||stopping||diskBusy||!!diskGuard||controller.saving||!!controller.pendingSwitch||(typeof projectLoadBusy==='boolean'&&projectLoadBusy)||(typeof projectRecoveryBusy==='boolean'&&projectRecoveryBusy)}),
  getProjects:()=>Object.keys(MACHINES).map(id=>controller.projectFor(id)),
  dirtyFor:id=>controller.dirtyFor(id),load:project=>controller.load(project),
  async prepareMedia(ownPause,isCurrent){
    if(c64Workbench?.confirmDiscard('opening a library source copy')===false)return {approved:false,token:null};
    if(!atariDisk?.mayHaveWrites)return {approved:true,token:null};
    const token={current:adapter,wasRunning:adapter?.status.state==='running'};
    ownPause(token);
    return {approved:await protectAtariDisk('opening a library source copy',{isCurrent}),token};
  },
  resumeMedia:token=>{if(!diskBusy&&!diskGuard)resumeDiskRuntime(token.current,token.wasRunning);},
  reveal:()=>{workspaceWorkbench?.openEntry();libraryCtrl?.setOpen(false,{restoreFocus:false});modernWorkbench?.openSource();roomSurfaces?.focus('laptop');libraryCtrl?.setOpen(false,{restoreFocus:false});},
  // Note: libraryCtrl.setOpen(false) is called twice — once before openSource
  // (to close the panel before showSource fires) and relies on the committing
  // flag in the controller suppressing cancel() during this window.
  onMessage:message,
});
$('source').addEventListener('input',()=>{try{controller.edit({source:$('source').value});message(adapter?'Source changed. The screen still runs the previous native program.':'Source changed. Save your project to keep it.');}catch(error){message(error.message);$('source').value=controller.project.source;}});
$('projectName').addEventListener('change',()=>{try{commitProjectName();}catch(error){message(error.message);$('projectName').value=controller.project.name;}});
$('availableMachineBtn').addEventListener('click',()=>{const id=availableMachine();if(id&&!starting&&!stopping&&!diskBusy&&!diskGuard&&!controller.saving)requestMachine(id);});
async function startOptInDebug(){
  const machine=controller.current;
  const available=()=>controller.current===machine&&(machine==='gameboy'||machine==='atari'||machine==='dos'||c64DebugAvailable());
  if(!available()||starting||stopping||diskBusy||diskGuard||debugPreflightPending)return;
  if(machine==='dos'&&dosCdBusy){message('Wait for the CD image check to finish, then start debugging.');return;}
  if(machine==='atari'&&atariD1Busy){message('Wait for the D1 disk check to finish, then start debugging.');return;}
  // The CD choice is captured here, once. A later selection change cancels this launch instead of changing it, so the
  // guest sees exactly the image that was selected when Start debugging was pressed. The Atari D1 choice works the same way.
  const cdRevision=dosCdRevision,debugIso=machine==='dos'&&dosCd?Object.freeze({revision:cdRevision,bytes:dosCd.bytes}):null;
  const d1Revision=atariD1Revision,debugDisk=machine==='atari'&&atariD1?Object.freeze({revision:d1Revision,filename:atariD1.filename,bytes:atariD1.bytes}):null;
  const identity=projectContentIdentity(controller.project), current=()=>available()&&identity===projectContentIdentity(controller.project)&&(machine!=='dos'||dosCdRevision===cdRevision)&&(machine!=='atari'||atariD1Revision===d1Revision);
  let preparedDebug=null;
  if(['running','paused'].includes(adapter?.status.state)){
    const live=adapter,epoch=runtimeEpoch,revision=documentRevision,intact=()=>adapter===live&&runtimeEpoch===epoch&&['running','paused'].includes(live.status.state)&&!starting&&!stopping;
    // DOS and Atari 800 launches are checked first, so a source or eligibility problem leaves this run, its media, its
    // saved Play State and the last native export untouched. The other machines keep the earlier stop-then-build order.
    if(machine==='dos'||machine==='atari'){
      const outcome=await preflightSourceDebug(machine,current);
      if(outcome.status!=='ready'){
        if(outcome.status==='superseded'&&intact())message('Debug launch cancelled because the source or machine state changed. The running program was kept.');
        return;
      }
      preparedDebug=outcome.prepared;
      // Re-check right before the run is stopped: runtime identity, source (including an edit that was reverted) and disk guards.
      if(!intact()||!current()||documentRevision!==revision||diskBusy||diskGuard){
        if(intact())message('Debug launch cancelled because the source or machine state changed. The running program was kept.');
        return;
      }
    }
    if(!await stopSession(false,{isCurrent:current})||!current()){
      if(intact())message('Debug launch cancelled. The running program was kept.');
      return;
    }
  }
  const outcome=await startSession(false,false,null,null,{debugC64:machine==='c64',debugGameBoy:machine==='gameboy',debugAtari800:machine==='atari',debugDos:machine==='dos',debugIso,debugDisk,preparedDebug,isCurrent:current});
  if(!outcome&&machine==='dos'&&dosCdRevision!==cdRevision&&controller.current===machine&&!starting&&!stopping)message('Debug launch cancelled because the CD image selection changed. Start debugging again to use it.');
  if(!outcome&&machine==='atari'&&atariD1Revision!==d1Revision&&controller.current===machine&&!starting&&!stopping)message('Debug launch cancelled because the D1 disk selection changed. Start debugging again to use it.');
  return outcome;
}
// Compiles the C64 source for a VICE probe launch while the current run is still alive, so a compile error cannot cost the run.
// Same contract as preflightSourceDebug: nothing here stops the run, replaces lastBuild or touches debug state. Resolves
// {status:'ready',prepared}, 'rejected' (already reported) or 'superseded' (Stop, start, switch, edit or disk action intervened).
async function preflightViceProbe(isCurrent) {
  const live=adapter,epoch=runtimeEpoch,revision=documentRevision,abort=new AbortController();
  const stale=()=>abort.signal.aborted||adapter!==live||runtimeEpoch!==epoch||documentRevision!==revision||starting||stopping||diskBusy||!!diskGuard||controller.current!=='c64'||!isCurrent();
  const contentIdentity=projectContentIdentity(controller.project);
  const failure={revision,projectIdentity:serializeProject(controller.project),entryPath:buildEntry().path,contentGeneration,contentIdentity};
  let capturedWorkspace=null,buildPhase=null;
  debugPreflightPending=true;buildAbort=abort;
  message('Building for the VICE probe. The running program is kept until the build succeeds.');renderRuntime();
  try{
    const {build}=await compileWorkspaceBuild('c64',controller.project,{signal:abort.signal,
      onPhase:phase=>{buildPhase=phase;},onCaptured:captured=>{capturedWorkspace=captured;}});
    if(stale())return {status:'superseded'};
    return {status:'ready',prepared:Object.freeze({machineId:'c64',contentIdentity,build})};
  }catch(error){
    if(error?.name==='AbortError'||stale())return {status:'superseded'};
    reportBuildFailure(error,{id:'c64',capturedWorkspace,buildPhase,problemsAllowed:true,failure});
    message(lastBuildError+'\nThe running program was kept.');
    return {status:'rejected',error};
  }finally{
    debugPreflightPending=false;if(buildAbort===abort)buildAbort=null;
    renderRuntime();
  }
}
// Explicit Debug run of the compiled C64 source on the VICE engine, under the probe (never the chips debugger).
// The source is read once at press time; a later edit or machine/engine change cancels the launch instead of changing it.
// While a program is running, the source is compiled and the VICE settings are checked first, and only then is that run stopped.
async function startViceProbe(){
  if(!viceProbeAvailable()||starting||stopping||diskBusy||diskGuard||debugPreflightPending||viceProbeLaunching)return;
  const identity=projectContentIdentity(controller.project),current=()=>viceProbeAvailable()&&identity===projectContentIdentity(controller.project);
  viceProbeLaunching=true;renderRuntime();
  try{
    let preparedDebug=null;
    if(['running','paused'].includes(adapter?.status.state)){
      const live=adapter,epoch=runtimeEpoch,revision=documentRevision;
      const intact=()=>adapter===live&&runtimeEpoch===epoch&&['running','paused'].includes(live.status.state)&&!starting&&!stopping;
      try{c64Workbench.settings(false);}catch(error){message(error.message+' The running program was kept.');return;}
      const outcome=await preflightViceProbe(current);
      if(outcome.status!=='ready'){
        if(outcome.status==='superseded'&&intact())message('VICE probe launch cancelled because the source or machine state changed. The running program was kept.');
        return;
      }
      preparedDebug=outcome.prepared;
      // Re-check right before the run is stopped: runtime identity, source (including an edit that was reverted) and disk guards.
      if(!intact()||!current()||documentRevision!==revision||diskBusy||diskGuard){
        if(intact())message('VICE probe launch cancelled because the source or machine state changed. The running program was kept.');
        return;
      }
      if(!await stopSession(false,{isCurrent:current})||!current()){
        if(adapter===live)message('VICE probe launch cancelled. The running program was kept.');
        return;
      }
    }
    return await startSession(false,false,null,null,{viceProbeC64:true,preparedDebug,isCurrent:current});
  }finally{viceProbeLaunching=false;renderRuntime();}
}
$('startBtn').addEventListener('click',async()=>{
  if(starting||stopping)return;
  const revision=documentRevision,machine=controller.current;
  if((startupDemo||roomSurfaces?.atDesk)&&['running','paused'].includes(adapter?.status.state)){
    if(!await stopSession(false,{isCurrent:()=>revision===documentRevision&&machine===controller.current}))return;
    if(revision!==documentRevision||machine!==controller.current)return;
  }
  await startSession();
});$('nativeRunBtn').addEventListener('click',()=>startSession(true));$('stopBtn').addEventListener('click',()=>stopSession(true,{reportStatus:true}));
$('nesMute').addEventListener('click',()=>{if(controller.current==='nes')adapter?.setMuted?.(adapter.status.muted===false);});
$('nesVolume').addEventListener('input',()=>{if(controller.current==='nes')adapter?.setVolume?.(Number($('nesVolume').value)/100);});
$('gameboyMute').addEventListener('click',()=>{if(controller.current==='gameboy'&&adapter?.status.audioSupported)void adapter.setMuted?.(adapter.status.muted===false);});
$('gameboyVolume').addEventListener('input',()=>{if(controller.current==='gameboy'&&adapter?.status.audioSupported)adapter.setVolume?.(Number($('gameboyVolume').value)/100);});
$('spectrumMute').addEventListener('click',()=>adapter?.setMuted?.(adapter.status.muted===false));
$('spectrumVolume').addEventListener('input',()=>{if(controller.current==='spectrum')adapter?.setVolume?.(Number($('spectrumVolume').value)/100);});
$('atari2600Volume').addEventListener('input',()=>{if(controller.current==='atari2600'&&adapter?.status.audioSupported)adapter.setVolume?.(Number($('atari2600Volume').value)/100);});
$('atariVolume').addEventListener('input',()=>{if(controller.current==='atari')adapter?.setVolume?.(Number($('atariVolume').value)/100);});
$('c64Volume').addEventListener('input',()=>{if(controller.current==='c64')adapter?.setVolume?.(Number($('c64Volume').value)/100);});
$('dosVolume').addEventListener('input',()=>{if(controller.current==='dos'&&!adapter?.status.debugSupported)adapter?.setVolume?.(Number($('dosVolume').value)/100);});
$('atari2600Mute').addEventListener('click',()=>{if(controller.current==='atari2600'&&adapter?.status.audioSupported)void adapter.setMuted?.(adapter.status.muted===false).then(()=>renderRuntime(),()=>renderRuntime());});
$('dosSpeaker').addEventListener('click',async()=>{
  // Runs from the button's user gesture. The adapter may reject (autoplay or
  // AudioContext failure), and the session may be replaced while it waits.
  const current=adapter,epoch=runtimeEpoch;
  if(controller.current!=='dos'||dosSpeakerBusy||!current||typeof current.enableSpeaker!=='function'||starting||stopping||diskBusy||diskGuard)return;
  const before=current.status;
  if(before.debugSupported||(before.state!=='running'&&!(before.state==='paused'&&before.speakerEnabled)))return;
  const want=before.speakerEnabled!==true,stale=()=>adapter!==current||runtimeEpoch!==epoch||controller.current!=='dos';
  dosSpeakerBusy=true;dosSpeakerNote='';renderRuntime();
  try{
    await current.enableSpeaker(want);
    if(stale()){if(want)void Promise.resolve().then(()=>current.enableSpeaker(false)).catch(()=>{});return;}
    message(current.status.speakerEnabled?'DOS PC speaker enabled. PC speaker only; no Sound Blaster.':'DOS PC speaker muted.');
  }catch(error){
    if(stale())return;
    dosSpeakerNote='PC speaker could not be '+(want?'enabled':'muted')+': '+(error?.message||'the browser refused audio')+' Press the button to try again.';
    message(dosSpeakerNote);
  }finally{dosSpeakerBusy=false;renderRuntime();}
});
$('c64Boot').addEventListener('click',()=>{if(controller.current==='c64')startSession(false,true);});
$('c64Mute').addEventListener('click',()=>{if(controller.current==='c64')adapter?.setMuted?.(adapter.status.muted===false);});
$('atari2600Board').addEventListener('change',event=>{
  const board=event.target.value;
  if(controller.current!=='atari2600' || starting || stopping || ['running','paused'].includes(adapter?.status.state) || (board!=='auto' && !Object.hasOwn(ATARI2600_BOARDS,board))){renderRuntime();return;}
  atari2600ImportBoard=board;++importIntent;$('programFile').value='';renderRuntime();
});
$('c64InputMode').addEventListener('change',event=>{
  const mode=event.target.value;
  if(controller.current!=='c64' || starting || stopping || !['joystick','keyboard'].includes(mode)){renderRuntime();return;}
  releaseKeyboard();
  if(adapter && ['running','paused'].includes(adapter.status.state) && adapter.setInputMode?.(mode)===false){renderRuntime();return;}
  c64InputMode=mode;renderRuntime();
});
$('c64JoystickPort').addEventListener('change',event=>{
  const port=Number(event.target.value);
  if(controller.current!=='c64' || starting || stopping || c64InputMode==='keyboard' || ![1,2].includes(port)){renderRuntime();return;}
  releaseKeyboard();
  if(adapter && ['running','paused'].includes(adapter.status.state) && adapter.setJoystickPort?.(port)===false){renderRuntime();return;}
  c64JoystickPort=port;renderRuntime();
});
$('spectrumBoot').addEventListener('click',()=>startSession(false,true));
$('atariDiskSave').addEventListener('click',()=>diskAction('save'));
$('atariDiskExport').addEventListener('click',()=>diskAction('export'));
$('atariSavedOpen').addEventListener('click',openAtariDisks);
$('atariSavedRefresh').addEventListener('click',openAtariDisks);
$('atariSavedDialog').addEventListener('close',()=>{++atariListIntent;});
for(const [id,action] of [['atariDiscardCancel','cancel'],['atariDiscardContinue','discard'],['atariDiscardSave','save'],['atariDiscardExport','export']])$(id).addEventListener('click',()=>resolveDiskGuard(action));
$('atariDiscardDialog').addEventListener('cancel',event=>{event.preventDefault();resolveDiskGuard('cancel');});
$('atariBoot').addEventListener('click',()=>{if(controller.current==='atari')startSession(false,true);});
$('atariMute').addEventListener('click',()=>{if(controller.current==='atari')adapter?.setMuted?.(adapter.status.muted===false);});
$('atariInputMode').addEventListener('change',event=>{
  const mode=event.target.value;
  if(controller.current!=='atari' || starting || stopping || !['joystick','keyboard'].includes(mode)){renderRuntime();return;}
  releaseKeyboard();
  if(adapter && ['running','paused'].includes(adapter.status.state) && adapter.setInputMode?.(mode)===false){renderRuntime();return;}
  atariInputMode=mode;renderRuntime();
});
$('spectrumFirmwareFile').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  const intent=++spectrumFirmwareIntent,epoch=runtimeEpoch;
  try {
    if(controller.current!=='spectrum' || starting || stopping || ['running','paused'].includes(adapter?.status.state))throw new Error('Stop the Spectrum before changing firmware.');
    if(file.size!==16384)throw new Error('Choose an exact 16,384-byte Spectrum 48K firmware file.');
    const rom=validateSpectrumROM(new Uint8Array(await file.arrayBuffer()));
    if(intent!==spectrumFirmwareIntent || controller.current!=='spectrum' || epoch!==runtimeEpoch)throw new Error('The machine changed while firmware was loading. Choose the file again.');
    spectrumFirmware=rom;
    $('spectrumFirmwareStatus').textContent=file.name+': selected for this tab only. No upload or project export.';
    message('Local firmware selected. Boot it or run a 48K snapshot.');renderRuntime();
  }catch(error){if(intent===spectrumFirmwareIntent)message(error.message);}finally{if(intent===spectrumFirmwareIntent)event.target.value='';}
});
$('spectrumClearFirmware').addEventListener('click',()=>{
  if(starting || stopping || ['running','paused'].includes(adapter?.status.state))return;
  ++spectrumFirmwareIntent;spectrumFirmware?.fill(0);spectrumFirmware=null;
  $('spectrumFirmwareStatus').textContent='No firmware selected. ROM-free homebrew works without it.';renderRuntime();
});
const debugHex=(n,width=2)=>n.toString(16).toUpperCase().padStart(width,'0');
function renderNesDebug(busy=false){
  const details=$('liveNesDebug');if(!details)return;
  details.hidden=controller.current!=='nes';
  if(details.hidden)return;
  const runtime=adapter?.status;
  const active=['running','paused'].includes(runtime?.state);
  const enabled=active&&runtime.debugSupported;
  const paused=enabled&&runtime.state==='paused',waiting=enabled&&runtime.debugBusy;
  const sample=paused?runtime.debug:null;
  $('nesDebugState').textContent=!active?'Run an NROM cartridge to debug.'
    :!enabled?'This cartridge does not support debugging. Use an NROM (mapper 0) build.'
    :waiting?'Waiting for the emulator…'
    :sample?.reason==='breakpoint'?'Breakpoint hit.':sample?.reason==='step'?'One CPU instruction executed.'
    :sample?.reason==='watchpoint'?'Watched RAM value changed.'
    :sample?.reason==='return'?'Returned from subroutine.'
    :sample?.reason==='limit'?'Step reached its execution limit. The emulator is paused.'
    :sample?.reason==='untracked'?'No verified call frame available.'
    :paused?'Paused. Read registers and RAM to inspect.':'Running. Pause to inspect or step.';
  const pause=$('nesDebugPause');
  pause.dataset.debugIcon=paused?'continue':'pause';
  pause.setAttribute('aria-label',paused?'Continue (F5)':'Pause (F5)');
  pause.title=paused?'Continue (F5)':'Pause (F5)';
  pause.disabled=busy||!enabled||waiting;pause.textContent=paused?'Continue':'Pause';
  $('nesDebugStep').disabled=$('nesDebugInspect').disabled=busy||!paused||waiting;
  $('nesDebugOver').disabled=busy||!paused||waiting;
  $('nesDebugOut').disabled=busy||!paused||waiting||!sample?.canStepOut;
  $('nesDebugArm').disabled=$('nesDebugApplyWatches').disabled=busy||!enabled;
  const current=enabled&&nesDebugBuild&&buildIsCurrent(nesDebugBuild);
  const position=current&&sample?nesDebugLines?.get(sample.pc):null;
  $('nesDebugReveal').disabled=!position;
  $('nesDebugSource').textContent=position?`${position.path}:${position.line} · ${position.source}`
    :!current?'Build & run current NES source to use source-line breakpoints.'
    :sample?'No exact instruction maps to this address.':'Pause and inspect for the current source line.';
  const hex=(value,width=2)=>value.toString(16).toUpperCase().padStart(width,'0');
  $('nesDebugSnapshot').textContent=sample
    ?`PC $${hex(sample.pc,4)}  A $${hex(sample.a)}  X $${hex(sample.x)}  Y $${hex(sample.y)}  SP $${hex(sample.sp)}  P $${hex(sample.p)}
$${hex(sample.address,4)}  ${sample.ram.map(n=>hex(n)).join(' ')}`
    :'';
  const hit=sample?.watchHit;
  $('nesDebugWatchValues').textContent=sample?[
    ...(hit?[`$${hex(hit.address,4)} changed: $${hex(hit.before)} → $${hex(hit.value)}`]:[]),
    ...sample.watches.map(w=>`$${hex(w.address,4)} = $${hex(w.value)}`),
  ].join('\n'):'';
}
$('nesDebugPause')?.addEventListener('click',()=>{
  if(controller.current==='nes'&&!$('nesDebugPause').disabled)pauseRuntime(adapter?.status.state!=='paused');
});
function nesDebugCommand(mode){
  if(controller.current!=='nes')return;
  const input=$('nesDebugRam').value.trim(),address=Number.parseInt(input,16);
  if(!/^[0-9a-f]{1,4}$/i.test(input)||address>0x7f0){
    $('nesDebugNote').textContent='Enter a RAM address from 0000 to 07F0.';return;
  }
  if(adapter?.debugCommand?.(mode,address)) $('nesDebugNote').textContent='';
}
$('nesDebugStep')?.addEventListener('click',()=>nesDebugCommand('step'));
$('nesDebugOver')?.addEventListener('click',()=>nesDebugCommand('over'));
$('nesDebugOut')?.addEventListener('click',()=>nesDebugCommand('out'));
$('nesDebugReveal')?.addEventListener('click',()=>{
  if(controller.current!=='nes'||!nesDebugBuild||!buildIsCurrent(nesDebugBuild))return;
  const at=nesDebugLines?.get(adapter?.status.debug?.pc);if(at)revealDebugLine(at);
});
$('ideBuildErrorGo').addEventListener('click',()=>{
  // Re-check immediately before navigating; stale or superseded results do nothing.
  const location=currentBuildErrorLocation();
  if(!location){renderRuntime();return;}
  goToProblem(location,true);
});
function revealDebugLine(at,focus=true){
  const file=workspaceWorkbench?.getFile(at.fileId);if(!file)return;
  const lines=file.source.split('\n');
  const start=lines.slice(0,at.line-1).reduce((sum,line)=>sum+line.length+1,0);
  if(!focus){
    const visible=[
      [$('idePrimaryGroup'),$('source')],
      [$('ideSecondaryGroup'),$('ideSecondarySource')],
    ].filter(([group,editor])=>!group.hidden&&workspaceWorkbench.editorFileId(editor.id)===at.fileId);
    const current=workspaceWorkbench.activeEditor();
    const shown=visible.find(([,editor])=>editor===current) || visible[0];
    if(shown){modernWorkbench?.revealLine(at.line,shown[1]);return;}
  }
  workspaceWorkbench.openFile(at.fileId,{focus});
  if(focus)modernWorkbench?.revealSelection(start,start+(lines[at.line-1]?.length||0),{focus:true});
  else modernWorkbench?.revealLine(at.line);
}
$('nesDebugApplyWatches')?.addEventListener('click',()=>{
  if(controller.current!=='nes'||$('nesDebugApplyWatches').disabled)return;
  const parts=$('nesDebugWatches').value.trim().split(/[ ,]+/).filter(Boolean);
  if(parts.length>8||parts.some(x=>!/^[0-7]?[0-9a-f]{1,3}$/i.test(x)||parseInt(x,16)>0x7ff)){
    $('nesDebugNote').textContent='Use up to eight internal RAM addresses (0000–07FF).';return;
  }
  if(adapter?.setDebugWatches?.(parts.map(x=>parseInt(x,16)),$('nesDebugWatchChanges').checked)){
    if(parts.length&&adapter.status.state==='paused')nesDebugCommand('inspect');
    $('nesDebugNote').textContent=parts.length?'Watches set. Read registers and RAM while paused to refresh.':'Watches cleared.';
  }
});
$('nesDebugInspect')?.addEventListener('click',()=>nesDebugCommand('inspect'));
$('nesDebugArm')?.addEventListener('click',async()=>{
  if(controller.current!=='nes'||$('nesDebugArm').disabled)return;
  try{
    const {resolveNesBreakpoints}=await loadDebugTools();
    if(controller.current!=='nes')return;
    const current=nesDebugBuild&&buildIsCurrent(nesDebugBuild);
    const addresses=resolveNesBreakpoints($('nesDebugBreakpoints').value,current?nesDebugLines:new Map());
    if(ideDebug.setManual(addresses))
      $('nesDebugNote').textContent=addresses.length?`${addresses.length} breakpoint(s) armed for upcoming execution.`:'Breakpoints cleared.';
  }catch(error){$('nesDebugNote').textContent=error.message;}
});
for(const id of ['ideOutputClose','ideOutputToggle'])$(id).addEventListener('click',()=>queueMicrotask(()=>consoleInspector.render()));
function renderDosDebug(){
  const selected=controller.current==='dos',status=selected?adapter?.status:null;
  $('liveDosDebug').hidden=!selected;
  if(!selected)return;
  renderDosCd(status);
  const sample=status?.state==='paused'?status.debug:null;
  $('dosDebugRead').disabled=!sample||!!status.debugBusy;
  $('dosDebugStep').disabled=!sample||sample.atInstruction===false||!!status.debugBusy;
  const watchable=!!status?.debugSupported&&status.debugWatchesSupported===true&&['running','paused'].includes(status.state);
  const dosBusy=starting||stopping||diskBusy||!!diskGuard;
  const advancedNote=status?.debugSupported&&status.debugAdvancedSupported===true?(status.debugRefused?` Step refused: ${String(status.debugRefused).replace(/-/g,' ')}.`
    :sample?.reason==='limit'?' Stopped: step limit reached.':sample?.reason==='untracked'?' Stopped: execution left tracked code.':sample?.reason==='halted'?' Stopped: the CPU halted.'
    :sample?.reason==='return'||sample?.reason==='out'?' Returned to the caller.':sample?.reason==='over'?' Step over complete.'
    :sample&&sample.atInstruction!==false&&sample.canStepOut!==true?' Step out unavailable: no intact call frame.':''):'';
  $('dosDebugState').textContent=(status?.debugSupported?
    (sample?(sample.atInstruction===false?'CPU halted at ':sample.reason==='watch'?'Watch stop, next instruction at ':'Paused at ')+hexAtari(sample.cs,4)+':'+hexAtari(sample.pc,4)+(sample.code?'':' · outside the COM segment'):'Running'):
    'Choose Start debugging to stop at the entry of an editor-built COM.')+advancedNote;
  $('dosDebugWatchControls').hidden=!watchable;
  $('dosDebugApplyWatches').disabled=!watchable||status.state!=='paused'||!!status.debugBusy||dosBusy;
  // A note belongs to one session. Never show it after the debugger or watches go away.
  const noteText=watchable&&dosWatch.adapter===adapter?dosWatch.note:'';
  if($('dosDebugWatchStatus').textContent!==noteText)$('dosDebugWatchStatus').textContent=noteText;
  const watchLines=[];
  const watchHits=Array.isArray(sample?.watchHits)?sample.watchHits:[];
  if(watchable&&sample&&(sample.reason==='watch'||watchHits.length)){
    const byte=value=>Number.isInteger(value)?hexAtari(value&0xff,2):'??';
    for(const hit of watchHits){
      const offset=hit?.address??hit?.offset;
      if(Number.isInteger(offset))watchLines.push(`Changed: ${hexAtari(offset,4)} ${byte(hit.before)} -> ${byte(hit.after??hit.value)}`);
    }
    watchLines.push(`Paused before IP ${hexAtari(sample.pc,4)}.`);
  }
  if(watchable&&sample&&Array.isArray(sample.watchValues)){
    sample.watchValues.forEach((entry,index)=>{
      const offset=Number.isInteger(entry?.address)?entry.address:dosWatch.adapter===adapter?dosWatch.addresses[index]:undefined;
      const value=typeof entry==='object'&&entry!==null?entry.value:entry;
      if(Number.isInteger(offset))watchLines.push(`${hexAtari(offset,4)} = ${Number.isInteger(value)?hexAtari(value&0xff,2):'??'}`);
    });
  }
  const watchText=watchLines.join('\n');
  if($('dosDebugWatchValues').textContent!==watchText)$('dosDebugWatchValues').textContent=watchText;
  // The runtime stopped itself: captured keys must not stay held.
  if(sample?.reason==='watch'&&keyboard)queueMicrotask(()=>{if(keyboard&&adapter?.status.state==='paused')releaseKeyboard();});
  $('dosDebugMemory').textContent=sample?
    ['ax','bx','cx','dx','si','di','bp','sp','ds','ss','flags'].map(key=>key.toUpperCase()+' '+hexAtari(sample[key],4)).join('  ')+'\n'+
    hexAtari(sample.address,4)+'  '+sample.memory.map(value=>value<0?'--':hexAtari(value,2)).join(' '):'';
}
$('dosDebugRead').addEventListener('click',()=>{
  if(controller.current!=='dos'||$('dosDebugRead').disabled)return;
  const address=$('dosDebugAddress');
  if(!/^[0-9a-f]{1,4}$/i.test(address.value)||Number.parseInt(address.value,16)>0xfff0){
    address.setCustomValidity('Enter a hexadecimal offset from 0000 to FFF0.');address.reportValidity();return;
  }
  address.setCustomValidity('');adapter.debugCommand('inspect',Number.parseInt(address.value,16));
});
$('dosDebugStep').addEventListener('click',()=>{
  if(controller.current==='dos')adapter?.debugCommand?.('step');
});
$('dosDebugAddress').addEventListener('input',event=>event.target.setCustomValidity(''));
function resetDosWatches(){
  dosWatch={adapter:null,addresses:[],note:''};
  $('dosDebugWatches').value='';$('dosDebugWatchStatus').textContent='';$('dosDebugWatchValues').textContent='';
}
$('dosDebugApplyWatches').addEventListener('click',()=>{
  const current=adapter,button=$('dosDebugApplyWatches');
  if(controller.current!=='dos'||button.disabled||starting||stopping||diskBusy||diskGuard||current?.status.debugWatchesSupported!==true||typeof current.setDebugWatches!=='function')return;
  const say=text=>{dosWatch={...dosWatch,adapter:current,note:text};renderRuntime();};
  const values=$('dosDebugWatches').value.split(/[\s,]+/).filter(Boolean).map(token=>/^[0-9a-f]{1,4}$/i.test(token)?Number.parseInt(token,16):NaN);
  if(values.some(Number.isNaN)){say('Use hexadecimal offsets from 0000 to FFFF.');return;}
  const addresses=[...new Set(values)];
  if(addresses.length>8){say('Use up to eight different offsets.');return;}
  if(current.setDebugWatches(addresses)===true){
    dosWatch={adapter:current,addresses,note:addresses.length?`${addresses.length} watch${addresses.length===1?'':'es'} armed. Execution pauses when a value changes.`:'Watches cleared.'};
    const status=current.status;
    if(addresses.length&&status.state==='paused'&&!status.debugBusy&&status.debug)current.debugCommand?.('inspect',status.debug.address);
    renderRuntime();
  }else say('Watches were not set. The emulator accepts only offsets it can prove are conventional RAM.');
});
// Optional read-only CD (drive D:) for the next DOS source-debug launch only. Choosing or clearing never touches the running
// guest, the last build or export, or a saved Play State. Nothing is persisted or sent anywhere.
function debugMediaFrozen(){return starting||stopping||diskBusy||!!diskGuard||debugPreflightPending;}
function dosCdFrozen(){return debugMediaFrozen();}
function renderDosCd(status){
  const frozen=dosCdBusy||dosCdFrozen();
  $('dosCdChoose').disabled=frozen;
  $('dosCdClear').disabled=frozen||!dosCd;
  const text=(dosCd?`CD image D: ${dosCd.filename} · ${dosCd.byteLength} bytes · volume ${dosCd.volumeLabel||'(none)'} · ${dosCd.files} file${dosCd.files===1?'':'s'} · read-only. Used by the next Start debugging only.`:'No CD image. Debug launches mount no drive D:.')+
    (['running','paused'].includes(status?.state)?' The running DOS session keeps its current drives.':'')+(dosCdNote?' '+dosCdNote:'');
  if($('dosCdStatus').textContent!==text)$('dosCdStatus').textContent=text;
}
async function chooseDosCd(file){
  if(!file||controller.current!=='dos')return;
  const reject=reason=>{dosCdNote='Not changed: '+reason;renderRuntime();};
  if(dosCdBusy)return reject('another CD image is still being checked.');
  if(dosCdFrozen())return reject('wait for the current launch or stop to finish.');
  // Cheap checks first, before any bytes are read.
  const raw=String(file.name??'');
  if(!/\.iso$/i.test(raw))return reject('choose a file ending in .iso.');
  if(!isDosIsoSize(file.size))return reject(`choose an image of 19 to ${DOS_MAX_ISO_BYTES/2048} sectors (2048 bytes each, at most ${DOS_MAX_ISO_BYTES/1048576} MiB).`);
  const intent=++dosCdIntent,epoch=runtimeEpoch,revision=dosCdRevision,size=file.size;
  const stale=()=>intent!==dosCdIntent||epoch!==runtimeEpoch||revision!==dosCdRevision||controller.current!=='dos'||dosCdFrozen();
  const STALE='the machine, a launch or the selection changed while the file was read. Choose it again.';
  dosCdBusy=true;dosCdNote='Checking the CD image…';renderRuntime();
  try{
    const buffer=await file.arrayBuffer();
    if(stale())throw new Error(STALE);
    if(buffer?.byteLength!==size)throw new Error('the file changed while it was read. Choose it again.');
    const bytes=new Uint8Array(buffer),info=inspectDosIso(bytes);
    if(stale())throw new Error(STALE);
    const clean=text=>String(text).replace(/[^\x20-\x7e]/g,'?');
    dosCd=Object.freeze({filename:clean(raw).slice(0,80),bytes,byteLength:bytes.length,volumeLabel:clean(info.volumeLabel).slice(0,32),files:info.files.size});
    dosCdRevision++;dosCdNote='';
  }catch(error){dosCdNote='Not changed: '+(error?.message||'the file could not be read.');}
  finally{dosCdBusy=false;renderRuntime();}
}
$('dosCdChoose').addEventListener('click',()=>{
  if(controller.current==='dos'&&!$('dosCdChoose').disabled&&!dosCdBusy&&!dosCdFrozen())$('dosCdFile').click();
});
$('dosCdFile').addEventListener('change',event=>{
  const input=event.target,file=input.files?.[0];
  // Reset so the same file can be chosen again. Focus is never moved by this control.
  input.value='';
  void chooseDosCd(file);
});
$('dosCdClear').addEventListener('click',()=>{
  if(controller.current!=='dos'||$('dosCdClear').disabled||dosCdBusy||dosCdFrozen()||!dosCd)return;
  dosCd=null;dosCdRevision++;++dosCdIntent;dosCdNote='';renderRuntime();
});
// Optional read-only D1 disk for the next Atari 800 source-debug launch only. It follows the DOS CD rules above and is not the
// ATR import state: choosing or clearing never touches nativePrograms, lastBuild, atariDisk, the running guest or a Play State.
function atariD1Frozen(){return debugMediaFrozen();}
function renderAtariD1(status){
  const frozen=atariD1Busy||atariD1Frozen();
  $('atariD1Choose').disabled=frozen;
  $('atariD1Clear').disabled=frozen||!atariD1;
  const live=['running','paused'].includes(status?.state),mounted=live&&atariD1Run?.adapter===adapter;
  const text=(atariD1?`D1 disk: ${atariD1.filename} · ${atariD1.byteLength} bytes · ${atariD1.sectors} sectors of ${atariD1.sectorSize} bytes · read-only. Used by the next Start debugging only.`:'No D1 disk. Debug launches mount no disk.')+
    (mounted?` The running debug session was started with read-only D1 ${atariD1Run.filename}.`:live?' The running Atari session keeps its current drives.':'')+(atariD1Note?' '+atariD1Note:'');
  if($('atariD1Status').textContent!==text)$('atariD1Status').textContent=text;
}
async function chooseAtariD1(file){
  if(!file||controller.current!=='atari')return;
  const reject=reason=>{atariD1Note='Not changed: '+reason;renderRuntime();};
  if(atariD1Busy)return reject('another disk image is still being checked.');
  if(atariD1Frozen())return reject('wait for the current launch or stop to finish.');
  // Cheap checks first, before any bytes are read.
  const raw=String(file.name??'');
  if(!/\.atr$/i.test(raw))return reject('choose a file ending in .atr.');
  if(!Number.isSafeInteger(file.size)||file.size<400||file.size>ATARI800_MAX_ATR_BYTES)return reject(`choose an .atr disk image of 400 bytes to ${ATARI800_MAX_ATR_BYTES/1048576} MiB.`);
  const intent=++atariD1Intent,epoch=runtimeEpoch,revision=atariD1Revision,size=file.size;
  const stale=()=>intent!==atariD1Intent||epoch!==runtimeEpoch||revision!==atariD1Revision||controller.current!=='atari'||atariD1Frozen();
  const STALE='the machine, a launch or the selection changed while the file was read. Choose it again.';
  atariD1Busy=true;atariD1Note='Checking the D1 disk…';renderRuntime();
  try{
    const buffer=await file.arrayBuffer();
    if(stale())throw new Error(STALE);
    if(buffer?.byteLength!==size)throw new Error('the file changed while it was read. Choose it again.');
    const info=parseAtari800ATR(new Uint8Array(buffer));
    if(stale())throw new Error(STALE);
    atariD1=Object.freeze({filename:String(raw).replace(/[^\x20-\x7e]/g,'?').slice(0,80),bytes:info.bytes,byteLength:info.bytes.length,sectors:info.sectors,sectorSize:info.sectorSize});
    atariD1Revision++;atariD1Note='';
  }catch(error){atariD1Note='Not changed: '+(error?.message||'the file could not be read.');}
  finally{atariD1Busy=false;renderRuntime();}
}
$('atariD1Choose').addEventListener('click',()=>{
  if(controller.current==='atari'&&!$('atariD1Choose').disabled&&!atariD1Busy&&!atariD1Frozen())$('atariD1File').click();
});
$('atariD1File').addEventListener('change',event=>{
  const input=event.target,file=input.files?.[0];
  // Reset so the same file can be chosen again. Focus is never moved by this control.
  input.value='';
  void chooseAtariD1(file);
});
$('atariD1Clear').addEventListener('click',()=>{
  if(controller.current!=='atari'||$('atariD1Clear').disabled||atariD1Busy||atariD1Frozen()||!atariD1)return;
  atariD1=null;atariD1Revision++;++atariD1Intent;atariD1Note='';renderRuntime();
});
function renderAtari800Debug(){
  const selected=controller.current==='atari',status=selected?adapter?.status:null;
  $('liveAtari800Debug').hidden=!selected;
  if(!selected)return;
  renderAtariD1(status);
  const sample=status?.state==='paused'?status.debug:null;
  const active=!!status?.debugSupported;
  $('atari800DebugRead').disabled=!sample||!!status.debugBusy;
  $('atari800DebugStep').disabled=!sample||!!status.debugBusy;
  // Over/Out follow the adapter capability. Out also needs a call frame the adapter observed.
  const advanced=active&&status.debugAdvancedSupported===true;
  const stepReady=advanced&&!!sample&&!status.debugBusy&&sample.atInstruction!==false&&!starting&&!stopping&&!diskBusy&&!diskGuard;
  $('atari800DebugOver').hidden=$('atari800DebugOut').hidden=!advanced;
  $('atari800DebugOver').disabled=!stepReady;
  $('atari800DebugOut').disabled=!stepReady||sample.canStepOut!==true;
  const stops={over:'Step over complete.',out:'Step out complete.',return:'Returned to the caller.',breakpoint:'Stopped at a breakpoint.',limit:'Stopped: step limit reached.',untracked:'Stopped: execution left tracked code.',halted:'Stopped: the CPU halted.'};
  const refusal=advanced&&status.debugRefused?`Step refused: ${String(status.debugRefused).replace(/-/g,' ')}.`:'';
  const noteText=!advanced?'':refusal||(sample?stops[sample.reason]||'':'');
  if($('atari800DebugNote').textContent!==noteText)$('atari800DebugNote').textContent=noteText;
  const watchable=active&&status.debugWatchesSupported===true&&['running','paused'].includes(status.state);
  $('atari800DebugState').textContent=active?(sample?(sample.reason==='watch'?'Watchpoint stop at ':'Paused at ')+hexAtari(sample.pc,4):'Running'):'Choose Start debugging to stop at the entry of a source-built XEX.';
  $('atari800DebugWatchControls').hidden=!watchable;
  $('atari800DebugApplyWatches').disabled=!watchable||status.state!=='paused'||!!status?.debugBusy;
  if(!watchable&&$('atari800DebugWatchStatus').textContent)$('atari800DebugWatchStatus').textContent='';
  const watchLines=[];
  if(sample?.watchStatus===2)watchLines.push('Watches disarmed: address is not plain RAM on this machine.');
  if(watchable&&sample){
    const hit=sample.watchHit,byte=value=>Number.isInteger(value)?hexAtari(value&0xff,2):'??';
    if(hit&&Number.isInteger(hit.address))watchLines.push(`Changed: $${hexAtari(hit.address,4)} ${byte(hit.before)} -> ${byte(hit.after)}; paused before $${hexAtari(sample.pc,4)}.`);
    for(const entry of Array.isArray(sample.watchValues)?sample.watchValues:Array.isArray(status.watchValues)?status.watchValues:[])
      if(Number.isInteger(entry?.address))watchLines.push(`$${hexAtari(entry.address,4)} = ${byte(entry.value)}`);
  }
  const watchText=watchLines.join('\n');
  if($('atari800DebugWatchValues').textContent!==watchText)$('atari800DebugWatchValues').textContent=watchText;
  // The runtime stopped itself: captured keys must not stay held.
  if(sample?.reason==='watch'&&keyboard)queueMicrotask(()=>{if(keyboard&&adapter?.status.state==='paused')releaseKeyboard();});
  $('atari800DebugMemory').textContent=sample?
    ['PC '+hexAtari(sample.pc,4),...['a','x','y','sp','flags'].map(key=>key.toUpperCase()+' '+hexAtari(sample[key],2))].join('  ')+'\n'+
    hexAtari(sample.address,4)+'  '+sample.memory.map(value=>hexAtari(value,2)).join(' '):'';
}
const hexAtari=(value,width)=>value.toString(16).toUpperCase().padStart(width,'0');
$('atari800DebugRead').addEventListener('click',()=>{
  if(controller.current!=='atari'||$('atari800DebugRead').disabled)return;
  const address=$('atari800DebugAddress');
  if(!/^[0-9a-f]{1,4}$/i.test(address.value)||Number.parseInt(address.value,16)>0xfff0){
    address.setCustomValidity('Enter a hexadecimal address from 0000 to FFF0.');address.reportValidity();return;
  }
  address.setCustomValidity('');
  adapter.debugCommand('inspect',Number.parseInt(address.value,16));
});
$('atari800DebugStep').addEventListener('click',()=>{
  if(controller.current==='atari')adapter?.debugCommand?.('step');
});
$('atari800DebugAddress').addEventListener('input',event=>event.target.setCustomValidity(''));
for(const [id,mode] of [['Over','over'],['Out','out']])$('atari800Debug'+id).addEventListener('click',()=>{
  const button=$('atari800Debug'+id);
  if(controller.current!=='atari'||button.disabled||adapter?.status.debugAdvancedSupported!==true)return;
  adapter.debugCommand?.(mode,debugCommandAddress('atari',adapter.status));
});
$('atari800DebugApplyWatches').addEventListener('click',()=>{
  const button=$('atari800DebugApplyWatches'),note=$('atari800DebugWatchStatus');
  if(controller.current!=='atari'||button.disabled||adapter?.status.debugWatchesSupported!==true||typeof adapter.setDebugWatches!=='function')return;
  const tokens=$('atari800DebugWatches').value.split(/[\s,]+/).filter(Boolean);
  const addresses=[...new Set(tokens.map(token=>/^[0-9a-f]{4}$/i.test(token)?Number.parseInt(token,16):NaN))];
  if(addresses.length>8||addresses.some(a=>!(a>=0x2000&&a<=0xbfff))){
    note.textContent='Use up to eight different four-digit hex addresses from 2000 to BFFF.';return;
  }
  const current=adapter;
  if(current.setDebugWatches(addresses)===true){
    note.textContent=addresses.length?`${addresses.length} watch${addresses.length===1?'':'es'} armed. Execution pauses when a value changes.`:'Watches cleared.';
    const status=current.status;
    if(addresses.length&&status.state==='paused'&&!status.debugBusy&&status.debug)current.debugCommand?.('inspect',status.debug.address);
  }else note.textContent='Watches could not be set.';
  renderRuntime();
});
function renderGameBoyDebugControls(busy){
  const active=controller.current==='gameboy'&&!!adapter?.status.debugSupported;
  const gs=active?adapter.status:null;
  for(const id of ['Pause','Step','Inspect'])$('gameboyDebug'+id).hidden=!active;
  const paused=active&&adapter.status.state==='paused';
  const pause=$('gameboyDebugPause'),label=paused?'Continue':'Pause';
  pause.dataset.debugIcon=paused?'continue':'pause';pause.title=label;pause.setAttribute('aria-label',label);
  pause.disabled=busy||!active;$('gameboyDebugStep').disabled=$('gameboyDebugInspect').disabled=busy||!paused;
  // Advanced controls follow the adapter's explicit native-debug capabilities.
  const sample=paused?gs.debug:null,ready=!busy&&paused&&!gs.debugBusy;
  const advanced=active&&gs.debugAdvancedSupported===true,watches=active&&gs.debugWatchesSupported===true;
  const atBoundary=sample?.atInstruction!==false;
  $('gameboyDebugOver').hidden=$('gameboyDebugOut').hidden=!advanced;
  $('gameboyDebugOver').disabled=!advanced||!ready||!sample||!atBoundary;
  $('gameboyDebugOut').disabled=!advanced||!ready||!sample||!atBoundary||!sample.canStepOut;
  $('gameboyDebugWatchControls').hidden=!watches;
  $('gameboyDebugApplyWatches').disabled=!watches||!ready;
  const hex=(n,width=2)=>Number.isInteger(n)?debugHex(n&(width>2?0xffff:0xff),width):'??';
  const hits=watches&&sample&&Array.isArray(sample.watch)?sample.watch.map(h=>`Watch $${hex(h.address,4)} changed ${hex(h.before)} → ${hex(h.after)}`):[];
  const values=watches&&sample&&Array.isArray(gs.debugWatches)?gs.debugWatches.map(w=>`$${hex(w.address,4)} = ${hex(w.value)}`):[];
  const watchText=[...hits,...values].join('\n');
  if($('gameboyDebugWatchValues').textContent!==watchText)$('gameboyDebugWatchValues').textContent=watchText;
  // Refusals come from the adapter; show them once per change and keep other notes.
  const refused=gs?.debugRefused||'',note=$('gameboyDebugNote');
  if((note.dataset.refusal||'')!==refused){
    note.dataset.refusal=refused;
    note.textContent=refused?`Step refused: ${refused.replace(/-/g,' ')}.`:'';
  }
  const stops={watch:'Stopped: a watched value changed.','watch-refused':'Watches turned off: no safe instruction boundary.',over:'Stepped over a call.',out:'Stepped out of a call.'};
  $('gameboyDebugNativeStatus').textContent=active?(paused?(stops[gs.debug?.reason]||(gs.debug?.reason==='halted'?'CPU is waiting for an interrupt.':'Paused at cartridge code.')):'Running'): 'Start debugging for ROM-only source breakpoints. Regular runs provide a sampled CPU view.';
}
function updateLiveDebug(){
  const state=adapter?.status.state;
  let pc=null,position=null,snapshot=null,sourceCurrent=false;
  if(controller.current==='gameboy'&&['running','paused'].includes(state)){
    const address=Number.parseInt($('liveGameBoyAddress').value,16);
    const valid=/^[cd][0-9a-f]{3}$/i.test($('liveGameBoyAddress').value)&&address<=0xdff0;
    try{snapshot=adapter.inspectDebug?.(valid?address:null);}catch{/* Never disrupt gameplay for an inspector failure. */}
  }
  if(snapshot){
    pc='PC $'+debugHex(snapshot.pc,4)+' · A $'+debugHex(snapshot.a);
    sourceCurrent=!!debugBuild&&buildIsCurrent(debugBuild);
    if(sourceCurrent)position=debugLines?.get(snapshot.pc);
  }
  const text=position?position.path+':'+position.line+(position.source?'\n'+position.source:'')
    :snapshot?(debugBuild&&!sourceCurrent?'Source changed; rebuild to restore line mapping.':'No exact source line at this sampled address.')
    :'Run a Game Boy cartridge to inspect its CPU.';
  const summary=snapshot?(state==='paused'?'Paused · ':'Running · ')+pc+'\n'+text:text;
  const memory=snapshot?.ram?('$'+debugHex(snapshot.address,4)+'  '+Array.from(snapshot.ram,n=>debugHex(n)).join(' ')):'Enter a WRAM address from C000 to DFF0.';
  if($('liveGameBoySample').textContent!==summary)$('liveGameBoySample').textContent=summary;
  if($('liveGameBoyMemory').textContent!==memory)$('liveGameBoyMemory').textContent=memory;
  $('liveGameBoyPause').disabled=!snapshot;
  $('liveGameBoyPause').textContent=state==='paused'?'Resume':'Pause';
  return position;
}
$('gameboyDebugPause').addEventListener('click',()=>{
  if(controller.current==='gameboy'&&adapter?.status.debugSupported)pauseRuntime(adapter.status.state!=='paused');
});
$('gameboyDebugStep').addEventListener('click',()=>{
  if(controller.current==='gameboy'&&adapter?.status.debugSupported)adapter.debugCommand('step');
});
$('gameboyDebugInspect').addEventListener('click',()=>{
  if(controller.current==='gameboy'&&adapter?.status.debugSupported)adapter.debugCommand('inspect');
});
for(const [id,mode] of [['Over','over'],['Out','out']])$('gameboyDebug'+id).addEventListener('click',()=>{
  const button=$('gameboyDebug'+id);
  if(controller.current!=='gameboy'||button.disabled||adapter?.status.debugAdvancedSupported!==true)return;
  adapter.debugCommand(mode,adapter.status.debug?.address??0xc000);
});
$('gameboyDebugApplyWatches').addEventListener('click',()=>{
  const button=$('gameboyDebugApplyWatches'),note=$('gameboyDebugNote');
  if(controller.current!=='gameboy'||button.disabled||adapter?.status.debugWatchesSupported!==true||typeof adapter.setDebugWatches!=='function')return;
  const tokens=$('gameboyDebugWatches').value.split(/[\s,]+/).filter(Boolean);
  const addresses=tokens.map(token=>/^[0-9a-f]{4}$/i.test(token)?Number.parseInt(token,16):NaN);
  if(tokens.length>8||addresses.some(a=>!(a>=0xc000&&a<=0xdfff))||new Set(addresses).size!==addresses.length){
    note.dataset.refusal='';note.textContent='Use up to eight different four-digit hex addresses from C000 to DFFF.';return;
  }
  const ok=adapter.setDebugWatches(addresses)===true;
  note.dataset.refusal=adapter.status.debugRefused||'';
  note.textContent=ok?(addresses.length?`${addresses.length} watch${addresses.length===1?'':'es'} armed. Execution pauses when a value changes.`:'Watches cleared.')
    :'Watches were not set. Pause at an instruction and use unbanked work RAM.';
  renderRuntime();
});
$('liveGameBoyDebug').addEventListener('toggle',()=>{if($('liveGameBoyDebug').open)updateLiveDebug();});
$('liveGameBoyAddress').addEventListener('input',updateLiveDebug);
$('liveGameBoyPause').addEventListener('click',()=>{
  if(controller.current!=='gameboy'||$('liveGameBoyPause').disabled)return;
  pauseRuntime(adapter?.status.state!=='paused');updateLiveDebug();
});
function pauseRuntime(paused,{hidden=false}={}) {
  const current=adapter;
  if(!current||playStateBusy||!['running','paused'].includes(current.status.state))return;
  releaseKeyboard();current.pause(paused);renderRuntime();
  if(adapter!==current||!['running','paused'].includes(current.status.state))return;
  const isPaused=current.status.state==='paused';
  let status=isPaused
    ? hidden?'Emulation paused while this tab is hidden. Choose Resume when you return.':'Emulation paused. Choose Resume to continue; keyboard input is released.'
    : 'Real browser emulation is running. Choose Focus keyboard to play.';
  if(lastBuild?.source!==null&&lastBuild&&!buildIsCurrent(lastBuild))status+=' This is the older source captured at build time. Stop and rebuild for current edits.';
  if(atariDisk?.writable||c64Workbench?.mayHaveWrites)status+=' Save or export the current disk before leaving; there is no autosave.';
  if(lastBuild?.worldProof)status+=` Verified NES cartridge ${lastBuild.binarySha256.slice(0,12)}. Editor source is unchanged; live play began from reset, not the recorded replay.`;
  if(lastBuild?.foundryProof)status+=` Measured Foundry cartridge ${lastBuild.binarySha256.slice(0,12)}. Editor source is unchanged; live play is not the measured frame.`;
  message(status);
}
$('pauseBtn').addEventListener('click',()=>pauseRuntime(adapter?.status.state!=='paused'));
// Save/Restore state: paused, idle and adapter-supported only. A callback that
// resolves after Stop, a target change or a new start is ignored.
async function playStateAction(action){
  const current=adapter,epoch=runtimeEpoch,intent=playStateIntent;
  if(!current||!current.status.playStateSupported||current.status.state!=='paused'||playStateBusy||current.status.debugBusy||current.status.playStateBusy||
    starting||stopping||diskBusy||diskGuard||resettingAtari)return;
  const save=action==='save';
  if(save?typeof current.capturePlayState!=='function':typeof current.restorePlayState!=='function'||!playStateSlot||playStateSlot.adapter!==current||playStateSlot.epoch!==epoch)return;
  const stale=()=>adapter!==current||runtimeEpoch!==epoch||playStateIntent!==intent;
  const handle=save?null:playStateSlot.handle;
  releaseKeyboard();
  // A restore attempt may change guest RAM even if it fails or the frame count stays the same. Invalidate before it starts and when it ends.
  if(!save)viceRamGeneration++;
  playStateBusy=true;renderRuntime();
  message(save?'Saving state…':'Restoring state…');
  try{
    if(save){
      const captured=await current.capturePlayState();
      if(stale())return;
      if(captured===undefined||captured===null)throw new Error('The emulator returned no state.');
      playStateSlot={handle:captured,adapter:current,epoch};
      message('State saved in this tab only. It replaces any earlier saved state and is lost on Stop.');
    }else{
      const restored=await current.restorePlayState(handle);
      if(stale())return;
      if(restored!==true)throw new Error('The emulator did not confirm the restore.');
      message('State restored. The machine is paused. Choose Resume to continue.');
    }
  }catch(error){
    if(stale())return;
    message((save?'State was not saved: ':'State was not restored: ')+(error?.message||'the emulator refused.'));
  }finally{
    if(!save)viceRamGeneration++;
    if(!stale()){playStateBusy=false;renderRuntime();}
  }
}
$('playStateSave').addEventListener('click',()=>{void playStateAction('save');});
$('playStateRestore').addEventListener('click',()=>{void playStateAction('restore');});
$('focusBtn').addEventListener('click',()=>{if(keyboard)releaseKeyboard();else captureKeyboard();});
$('viewBtn').addEventListener('click',event=>{
  releaseKeyboard();setOverview(!overview);
  if(event.detail>0&&roomSurfaces?.atDesk&&!document.querySelector('dialog[open]'))$('viewport').focus({preventScroll:true});
});
$('screenBtn').addEventListener('click',()=>{if(roomSurfaces)roomSurfaces.focus('machine');else $('screenPanel').hidden=!$('screenPanel').hidden;});
$('closeScreen').addEventListener('click',()=>{if(!roomSurfaces)$('screenPanel').hidden=true;});
$('disksOpen').addEventListener('click',openDisks);$('saveBtn').addEventListener('click',saveProject);
$('exportBtn').addEventListener('click',()=>{download(new Blob([serializeProject(controller.project)],{type:'application/json'}),safeName(controller.project.name)+'.second-life.json');message('Source project download started. Export does not mark the browser copy saved.');});
$('binaryBtn').addEventListener('click',async()=>{const build=lastBuild,id=controller.current,epoch=runtimeEpoch;if(!build)return;try{const digest=await hash(build.program);if(build!==lastBuild || id!==controller.current || epoch!==runtimeEpoch)return;if(digest!==build.binarySha256)throw new Error('Binary hash mismatch. Download cancelled.');download(new Blob([build.program],{type:'application/octet-stream'}),build.filename);firstCreationGuide?.observe('export',{machineId:id,build});message(`Verified native download started (${build.kind}). ${build.source!==null&&!buildIsCurrent(build)?'This output uses older source or dependencies. ':''}Physical hardware has not been tested.`);}catch(error){message(error.message);}});
$('cancelSwitch').addEventListener('click',()=>resolveSwitch('cancel'));$('discardSwitch').addEventListener('click',()=>resolveSwitch('discard'));$('saveSwitch').addEventListener('click',()=>resolveSwitch('save'));
$('switchDialog').addEventListener('cancel',event=>{event.preventDefault();resolveSwitch('cancel');});
document.querySelectorAll('[data-machine]').forEach(button=>button.addEventListener('click',()=>{
  requestMachine(button.dataset.machine,{autoPlay:!!roomSurfaces});
  // The scene-only machine strip is visible while focused. On a successful
  // choice return focus to the room so it cannot block physical desk objects.
  if(scene&&roomSurfaces&&controller.current===button.dataset.machine&&
      $('machineSelector').contains(document.activeElement)&&!document.querySelector('dialog[open]')){
    $('viewport').focus({preventScroll:true});
  }
}));
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));
$('importFile').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;const intent=++importIntent,revision=documentRevision;try{if(file.size>MAX_PROJECT_BYTES)throw new Error('Project file is too large.');const text=await file.text();if(intent!==importIntent || revision!==documentRevision)throw new Error('Your project changed while the file was loading. Select the file again to import it.');await loadProject(parseProject(text));}catch(error){if(intent===importIntent)$('diskError').textContent=error.message;}finally{if(intent===importIntent)event.target.value='';}});
async function loadSample(initial=false) {
  const id=controller.current,path=MACHINES[id].sample;if(!path)return;
  // Opening or creating a workspace is never permission to populate a file.
  if(initial && controller.project.version===2)return;
  const entry=buildEntry();
  const revision=documentRevision,epoch=runtimeEpoch,boundary=projectBoundary;
  try {
    const source=await localAsset(path);
    firstCreationGuide?.observe('sample',{machineId:id,source});
    learningWorkbench?.observe('sample',{machineId:id,source,projectId:boundary});
    if(revision!==documentRevision || controller.current!==id){if(!initial)message('Project changed while the example loaded. Your edits were kept.');return;}
    if(initial && (controller.project.version!==1 || controller.project.source!=='' || epoch!==runtimeEpoch))return;
    if(!initial && (entry.source || controller.project.version===2) && !window.confirm(controller.project.version===2?`Replace build entry ${entry.path} with the ${id==='dos'?'NASM 8086 ':''}example? Other files will be kept. Save or export your current source first.`:id==='dos'?'Replace the current source with the NASM 8086 example? This does not convert legacy GNU AS source. Save or export your current source first.':'Replace the current source with the example? Save or export edits first.'))return;
    if(initial){if(controller.initializeSource(source)){message('Example ready. Build & run to bring it to life.');return true;}}
    else {workspaceWorkbench?.openEntry();controller.editFile(entry.id,source,MACHINES[id].file);message('Example source loaded in the build entry. Save a source project to keep your changes.');}
  } catch(error){message(error.message);}
}
async function bootSelectedDemo(id,epoch,initialRevision,intent,firstVisit) {
  let revision=initialRevision;
  const current=()=>controller.current===id&&epoch===runtimeEpoch&&revision===documentRevision&&
    intent===importIntent&&!controller.pendingSwitch&&!controller.saving&&!adapter&&!starting&&!stopping;
  if(!current())return;
  message('Powering on the built-in demo…');
  try{
    if(id==='dos'){await startSession(true,false,null,null,{autoDemo:true});return;}
    const path=MACHINES[id].sample;
    if(!path||!compilers[id])return;
    const source=await localAsset(path);
    if(!current())return;
    if(firstVisit&&controller.initializeSource(source))revision=documentRevision;
    if(!current())return;
    const matches=controller.project.version===1&&controller.project.source===source;
    await startSession(false,false,null,null,{autoDemo:true,demoSource:matches?null:source});
  }catch(error){if(current())message('Could not start the built-in demo: '+error.message);}
}
$('sampleBtn').addEventListener('click',()=>loadSample());
$('programFile').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  const id=controller.current,revision=documentRevision,intent=++importIntent,initialEpoch=runtimeEpoch,board=atari2600ImportBoard;
  try {
    if(!MACHINES[id].live)throw new Error('Native import is unavailable for this planned machine.');
    const c64Engine=id==='c64'?c64Workbench.engine:null;
    const vice=c64Engine==='vice';
    const ext=(['spectrum','atari'].includes(id)||vice)?file.name.toLowerCase().split('.').at(-1):MACHINES[id].extension;
    if(!ext || (id==='spectrum' && !['sna','z80'].includes(ext)) || (id==='atari' && !['xex','atr'].includes(ext)) || !file.name.toLowerCase().endsWith('.'+ext) || file.size<(id==='c64'?3:1) || file.size>(id==='atari'?(ext==='atr'?ATARI800_MAX_ATR_BYTES:ATARI800_MAX_MEDIA_BYTES):id==='spectrum'?SPECTRUM_MAX_SNAPSHOT_BYTES:id==='atari2600'?ATARI2600_MAX_ROM_BYTES:id==='dos'?65280:id==='nes'?NES_MAX_ROM_BYTES:id==='c64'?(vice?C64_VICE_MAX_MEDIA_BYTES:C64_MAX_NATIVE_PRG_BYTES):8*1024*1024))throw new Error('Choose a valid .'+ext+' native file within this machine’s size limit.');
    const program=new Uint8Array(await file.arrayBuffer()),binarySha256=await hash(program);
    if(intent!==importIntent || revision!==documentRevision || controller.current!==id || initialEpoch!==runtimeEpoch)throw new Error('Project or runtime changed during import. Choose the file again.');
    if(id==='c64'&&c64Workbench.engine!==c64Engine)throw new Error('C64 engine changed during import. Choose the file again.');
    if(id==='c64')c64Workbench.validateMedia(program,file.name);
    if(!vice){
      await validators[id]?.(program,id==='spectrum'?{format:ext,allowROM:!!spectrumFirmware}:id==='atari'?{format:ext}:id==='atari2600'?{board}:undefined);
      if(intent!==importIntent || revision!==documentRevision || controller.current!==id || initialEpoch!==runtimeEpoch)throw new Error('Project or runtime changed during import. Choose the file again.');
      if(id==='c64'&&c64Workbench.engine!==c64Engine)throw new Error('C64 engine changed during import. Choose the file again.');
    }
    const cartridgeBoard=id==='atari2600'?(board==='auto'?(program.length===2048?'2k':'4k'):board):undefined;
    if(!await stopSession(true,{isCurrent:()=>intent===importIntent && revision===documentRevision && controller.current===id && initialEpoch===runtimeEpoch}))return;
    const epoch=runtimeEpoch;
    if(intent!==importIntent || revision!==documentRevision || controller.current!==id || epoch!==runtimeEpoch)return;
    nativePrograms.set(id,{program:program.slice(),filename:file.name,...(id==='atari2600'?{board:cartridgeBoard}:{})});
    if(id==='atari')$('atariDiskWritable').checked=false;
    lastBuildError=null;lastBuild={program,filename:file.name,...(id==='atari2600'?{board:cartridgeBoard}:{}),source:null,sourceSha256:null,binarySha256,kind:'imported'};
    $('diagnostics').textContent=JSON.stringify({machineId:id,nativeFormat:'.'+ext.toUpperCase(),kind:'imported',filename:file.name,cartridgeBoard,bytes:program.length,binarySha256,sourceSha256:null},null,2);
    firstCreationGuide?.observe('import',{machineId:id,build:lastBuild});
    message('Native program imported locally. Choose Run imported file to execute it. Editor source is unchanged.');
    renderRuntime();
  }catch(error){if(intent===importIntent && controller.current===id)message(error.message);}finally{if(intent===importIntent)event.target.value='';}
});
// Room-scale and shelf cameras share the same live vintage input. DOM
// fields and composite widgets keep their native keyboard behavior.
function deskKeyboardAvailable(){return !!roomSurfaces?.atDesk&&!overviewKeysMuted&&!teardownUi?.active;}
function roomKeyboardWidget(target){
  return !!target?.closest?.('textarea,input,select,[contenteditable],a,summary,[role="tab"],[role="listbox"],[role="menu"],[role="slider"]');
}
document.addEventListener('keydown',event=>{
  if(teardownUi?.active||(!keyboard&&!deskKeyboardAvailable()) || adapter?.status.state!=='running' || document.hidden ||
    event.isComposing || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
    document.querySelector('dialog[open]') || roomKeyboardWidget(event.target))return;
  // Enter/Space must still activate a keyboard-focused HTML button. A
  // pointer return to the desk focuses the scene, where these go to hardware.
  if(event.target?.closest?.('button')&&['Enter','Space'].includes(event.code))return;
  if(event.code==='Escape'){event.preventDefault();overviewKeysMuted=true;releaseKeyboard();return;}
  if(event.repeat){if(keyOwners.get(event.code)?.has('keyboard'))event.preventDefault();return;}
  if(pressKey(event.code,'keyboard'))event.preventDefault();
});
document.addEventListener('keyup',event=>{if(keyOwners.get(event.code)?.has('keyboard')){event.preventDefault();releaseKey(event.code,'keyboard');}});
document.addEventListener('focusin',event=>{
  if(keyboard && ![$('viewport'),$('flatScreen'),$('focusBtn')].includes(event.target)){releaseKeyboard();return;}
  if(roomKeyboardWidget(event.target)||event.target?.closest?.('dialog[open]')){
    for(const code of [...held])releaseKey(code,'keyboard');
  }
});
window.addEventListener('blur',releaseKeyboard);
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseKeyboard();pauseRuntime(true,{hidden:true});renderRuntime();}});
document.querySelectorAll('[data-key]').forEach(button=>{
  const pointers=new Map(),clickGuard=createNativeClickGuard();
  button.setAttribute('aria-pressed','false');
  const pressed=()=>button.setAttribute('aria-pressed',String(held.has(button.dataset.key)));
  const down=(owner=button)=>{const accepted=pressKey(button.dataset.key,owner);pressed();return accepted;};
  const up=(owner=button)=>{const active=releaseKey(button.dataset.key,owner);pressed();return active;};
  const releasePointer=id=>{
    const owner=pointers.get(id);if(!owner)return;
    pointers.delete(id);up(owner);
    if(button.hasPointerCapture?.(id)){try{button.releasePointerCapture(id);}catch{}}
  };
  const releaseAll=()=>{for(const id of [...pointers.keys()])releasePointer(id);nativeTaps.cancel(button);clickGuard.clear();pressed();};
  nativePointerReleases.add(releaseAll);
  button.addEventListener('pointerdown',event=>{
    if(event.button>0||pointers.has(event.pointerId))return;
    event.preventDefault();
    try{button.setPointerCapture?.(event.pointerId);}catch{return;}
    const owner={button,pointerId:event.pointerId};pointers.set(event.pointerId,owner);down(owner);
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,event=>releasePointer(event.pointerId));
  button.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();clickGuard.down();if(!event.repeat)down();}});
  button.addEventListener('keyup',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();up();clickGuard.up();}});
  // Click-only activation shares the frame-aware path with physical-key tools.
  button.addEventListener('click',event=>{
    if(!button.disabled&&clickGuard.accepts(event))nativeTaps.activate(button.dataset.key,button,pressed);
  });
  button.addEventListener('blur',()=>{releaseAll();up();});
});
window.addEventListener('beforeunload',event=>{if(controller.dirty || atariDisk?.mayHaveWrites || c64Workbench?.mayHaveWrites){event.preventDefault();event.returnValue='';}});
window.addEventListener('pagehide',()=>{if(atariDisk?.mayHaveWrites || c64Workbench?.mayHaveWrites){releaseKeyboard();adapter?.pause(true);}else stopSession(false);});
function prepareTeardown(){if(roomSurfaces?.focused||document.body.classList.contains('ide-full-window'))roomSurfaces?.back({focusRoom:true});releaseKeyboard();}
teardownUi=bindRoomTeardown({document,getScene:()=>scene,getMachine:()=>controller.current,beforeOpen:prepareTeardown});
function showSceneFailure(error) {
  releaseKeyboard();
  scene?.dispose?.();
  scene = null;
  document.body.classList.remove('scene-ready');
  $('webglFallback').hidden = false;
  // Keep the real exception separate from runtime status, which sample loading
  // and build/save operations legitimately replace. textContent never executes it.
  $('webglError').textContent = `${error?.name || 'Error'}: ${error?.message || String(error)}`;
  $('viewBtn').disabled = true;
  for(const id of ['roomMotion','mugEffect','ghostEffect','lampEffect'])$(id).disabled=true;
  $('decorationStatus').textContent='Room details need the 3D view. Your editor and projects still work.';
  $('viewport').setAttribute('aria-label', '3D room unavailable. Use the source editor, vintage screen and machine selector.');
  roomSurfaces?.disableScene();
  teardownUi?.useFlatPhoto();
}
try {
  scene = createRoomScene($('viewport'), {
    initialMachine: controller.current,
    onTeardown:state=>teardownUi?.update(state),onTeardownRequest:prepareTeardown,
    onTeardownError:error=>teardownUi?.reportError(error),
    onBackgroundTap: () => {overviewKeysMuted=false;roomSurfaces?.back({focusRoom:true});},
    onPhysicalAction: activateHardwareControl,
    onPhysicalKey: (code,down) => down?pressKey(code,'physical'):releaseKey(code,'physical'),
    onMachine: id=>requestMachine(id,{autoPlay:!!roomSurfaces}), onDisks: openDisks,
    onScreen: () => { if (roomSurfaces) roomSurfaces.focus('machine'); else $('screenPanel').hidden = false; },
    onControls: () => roomSurfaces?.focus('machine',true),
    onWorkbench: () => roomSurfaces?.focus('laptop'),
    onLayout: layout => roomSurfaces?.layout(layout), onError: showSceneFailure,
    onDecoration: ({id,active,message})=>{const button=$({mug:'mugEffect',ghost:'ghostEffect',lamp:'lampEffect'}[id]);button.setAttribute('aria-pressed',String(active));$('decorationStatus').textContent=message;},
  });
  scene.setMachine('gameboy');
  document.body.classList.add('scene-ready');
} catch (error) { showSceneFailure(error); }
for(const [id,effect] of [['mugEffect','mug'],['ghostEffect','ghost'],['lampEffect','lamp']])$(id).addEventListener('click',()=>scene?.triggerDecoration?.(effect));
let roomMotionEnabled=true;
$('roomMotion').addEventListener('click',()=>{roomMotionEnabled=!roomMotionEnabled;scene?.setAmbientMotion?.(roomMotionEnabled);$('roomMotion').setAttribute('aria-pressed',String(roomMotionEnabled));$('decorationStatus').textContent=roomMotionEnabled?'Ambient motion enabled. Reduce Motion still takes priority.':'Ambient motion paused. Mug and ghost effects stay still.';});
// DOM-double state tests do not provide layout; browser surfaces have their own tests.
if(typeof document.body.getBoundingClientRect==='function')roomSurfaces=createRoomSurfaces({scene,releaseKeyboard,onViewChanged:()=>{if(roomSurfaces?.atDesk)overviewKeysMuted=false;renderRuntime();},isKeyboardCaptured:()=>keyboard,onMachineFocus:()=>captureKeyboard(true),onControlKey:(code,down,owner)=>down?pressKey(code,owner):releaseKey(code,owner),onControlTap:(code,owner,onState)=>nativeTaps.activate(code,owner,onState),onControlTapCancel:owner=>nativeTaps.cancel(owner),onControlAction:activateHardwareControl,controlActionPressed});
kiroWorkbench=createKiroWorkbench({
  snapshot:()=>({project:contextProject(),contextPath:workspaceWorkbench?.getFile(workspaceWorkbench.contextFileId())?.path || buildEntry().path,entryPath:buildEntry().path,revision:documentRevision,diagnostics:$('diagnostics').textContent,runtimeBusy:starting||stopping}),
  applySource:source=>{if(starting||stopping)throw new Error('Wait for the build/runtime transition before applying source.');controller.editFile(workspaceWorkbench?.contextFileId()||controller.project.activeFileId||'main',source,MACHINES[controller.current].file);},
  build:async expected=>{
    if(!await stopSession(false))throw new Error('Build cancelled; your Atari disk remains open.');
    const epoch=runtimeEpoch;
    if(runtimeEpoch!==epoch || documentRevision!==expected.revision || serializeProject(contextProject())!==serializeProject(expected.project))throw new Error('Project changed while stopping the old program. Approved source was not run.');
    await startSession();
  },
  restoreEditorFocus:()=>modernWorkbench?.openSource(),
  // Reuses the lesson's own Ask Kiro draft for its current step. It shares no source and sends nothing.
  lessonDraft:()=>{const ask=$('learningKiro');if(!ask||ask.disabled)return false;ask.click();return true;},
  releaseKeyboard,onOpen:()=>{supportWindows.opening('kiroPanel');modernWorkbench?.supportOpened();roomSurfaces?.focus('laptop');},
});
$('kiroRepairBuild').addEventListener('click',()=>{
  const failure=buildFailure;
  const isCurrent=()=>buildFailure===failure && failureIsCurrent(failure,{revision:documentRevision,projectIdentity:serializeProject(controller.project)});
  if(starting||stopping||!isCurrent()){message('This failed build no longer matches the source. Build again before asking for a repair.');return;}
  try{const instruction=buildRepairQuestion(failure,{revision:documentRevision,projectIdentity:serializeProject(controller.project)});
    kiroWorkbench.prepareContextRequest({mode:'build',instruction,isCurrent},text=>window.confirm(text));
  }catch(error){message(error.message);}
});
async function runGuideSession(preferNative=false) {
  const id=controller.current,revision=documentRevision;
  if(!await stopSession(false))return;
  const epoch=runtimeEpoch;
  if(id==='gameboy' && controller.current===id && documentRevision===revision && runtimeEpoch===epoch)await startSession(preferNative);
}
const firstUseEntryBusy=()=>!!(starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch||projectLoadBusy||projectRecoveryBusy);
firstCreationGuide=createFirstCreationGuide({document,
  getState:()=>({machineId:controller.current,source:buildEntry().source,build:lastBuild,busy:starting||stopping,entryBusy:firstUseEntryBusy(),revision:documentRevision,buildCurrent:buildIsCurrent(lastBuild)}),
  actions:{
    // The Game Boy source lesson is a project lesson inside Learning: opening it opens Learning on that lesson.
    showProject:options=>learningWorkbench.showProject(options),
    releaseKeyboard,chooseMachine:requestMachine,loadSample,focusSource:()=>{workspaceWorkbench?.openEntry();modernWorkbench?.showCode();},
    revealSource:range=>modernWorkbench?.revealSelection(range.start,range.end),
    build:()=>runGuideSession(),
    runImported:()=>runGuideSession(true),
    viewMachine(){roomSurfaces?.focus('machine');},
    exportNative(){$('binaryBtn').click();},importNative(){$('programFile').click();},
    exportProject(){$('exportBtn').click();},
  },
});
workspaceWorkbench=createWorkspaceWorkbench({document,
  snapshot:()=>({project:controller.project,dirty:controller.dirty,mainPath:MACHINES[controller.current].file}),
  actions:{activateFile:id=>controller.activateFile(id),editFile:(id,source)=>controller.editFile(id,source,MACHINES[controller.current].file),
    updateFiles:(files,options)=>controller.updateWorkspace(files,options),
    onContextChange:()=>{documentRevision++;kiroWorkbench?.changed();},
    onEditorContext:(editor,fileId)=>{modernWorkbench?.setEditorContext?.(editor,fileId);ideDebug.render();},
    showCode:()=>modernWorkbench?.showCode()},report:message,
});
bindWorkspaceSync({document,window,pauseInput:releaseKeyboard,
  snapshot:()=>({project:controller.project,mainPath:MACHINES[controller.current].file}),
  load:(project,isCurrent)=>loadProject(project,{isCurrent})});
sourceControl=bindWorkspaceSourceControl({document,pauseInput:releaseKeyboard,
  snapshot:()=>({project:controller.project,mainPath:MACHINES[controller.current].file,key:projectSlot(controller.project),dirty:controller.dirty}),
  load:(project,isCurrent)=>loadProject(project,{isCurrent})});
modernWorkbench=createModernWorkbench({document,onScmOpen:()=>sourceControl.open(),refreshWorkspaceSearch:()=>workspaceWorkbench.refreshSearch(),
  snapshot:()=>{
    const project=controller.project,machine=MACHINES[controller.current];
    return {project,dirty:controller.dirty,build:lastBuild,buildError:lastBuildError,buildingSource,
      files:workspaceFiles(project,machine.file),activeFileId:project.activeFileId||'main',entryFileId:project.entryFileId||'main',
      buildCurrent:workspaceBuildCurrent(lastBuild,project,machine.file),buildingCurrent:workspaceBuildCurrent(buildingWorkspace,project,machine.file),
      savedInBrowser:savedProjectContents.get(projectSlot(project))===projectContent(project),
      demo:startupDemo,atDesk:roomSurfaces?.atDesk,language:machine.language,runtime:starting?'building':stopping?'stopping':adapter?.status.state||'idle'};
  },
  editSource:(source,fileId)=>controller.editFile(fileId||controller.project.activeFileId||'main',source,MACHINES[controller.current].file),openWorkspaceFile:id=>workspaceWorkbench?.openFile(id),chooseMachine:id=>requestMachine(id,{keepEditor:true,autoPlay:!!roomSurfaces}),report:message,
  showSource:()=>{libraryCtrl?.setOpen(false,{restoreFocus:false});libraryRemixGuide?.setOpen(false);spriteFoundry?.setOpen(false);kiroWorkbench?.setOpen(false);firstCreationGuide?.setOpen(false);learningWorkbench?.setOpen(false);},
  // Library setOpen(false,{restoreFocus:false}) from showSource must not cancel
  // an in-flight guided copy. The committing flag in the controller prevents that.
});
const learningOptions={document,
  storage:{getItem:key=>localStorage.getItem(key)},
  getState:lesson=>{let source='';try{source=prepareWorkspaceBuild(controller.project,MACHINES[controller.current].file).source;}catch{source=buildEntry().source;}
    const state={machineId:controller.current,projectId:projectBoundary,source,build:lastBuild,buildCurrent:buildIsCurrent(lastBuild),lessonLegacyLoad:lesson?.dedicatedSample!==true,busy:starting||stopping||diskBusy||!!diskGuard,entryBusy:firstUseEntryBusy()};
    const supported=lessonFileSupported(lesson);
    if(!supported)return {...state,lessonFileSupported:false,lessonFile:null,lessonFileMissing:false};
    const {linked,file,ambiguous}=linkedLessonFile(lesson);
    // A deleted linked file has no evidence: never fall back to the unrelated main source or build.
    if(!file)return linked?{...state,source:'',build:null,buildCurrent:false,lessonFileSupported:true,lessonFile:null,lessonFileMissing:true}
      :{...state,lessonFileSupported:true,lessonFile:null,lessonFileMissing:false,lessonFileAmbiguous:!!ambiguous,
        lessonFileSuggestedPath:ambiguous?null:(()=>{const mainPath=MACHINES[controller.current].file,files=workspaceFiles(controller.project,mainPath);
          return files.length>=24?null:nextGeneratedPath(files,mainPath,`lesson-${lesson.id}`).path;})()};
    // The linked file is its own temporary entry. Compare against that detached identity only.
    let detached=null;
    try{detached=prepareWorkspaceBuild({...controller.project,entryFileId:file.id},MACHINES[controller.current].file);}catch{}
    const projection=lastBuild?.learningProjection;
    const mine=!!projection&&lastBuild.foundryPreview?.learning?.lessonId===lesson.id&&lastBuild.foundryPreview.learning.fileId===file.id;
    return {...state,source:detached?detached.source:file.source,build:mine?projection:null,
      buildCurrent:mine&&!!detached&&projection.workspaceIdentity===detached.identity,
      lessonFileSupported:true,lessonFile:{id:file.id,path:file.path},lessonFileMissing:false,
      runDiagnostic:(()=>{const found=lessonRunDiagnostics.get(lessonFileKey(lesson));return found&&found.fileId===file.id&&found.lessonId===lesson.id&&found.source===file.source?{text:found.text,lessonId:found.lessonId,fileId:found.fileId}:null;})()};
  },
  actions:{releaseKeyboard,openLessonFile,focusLessonFile,focusLessonLine,resetLessonFile,runLessonFile,downloadTransfer:receipt=>download(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}),'second-life-coordinate-transfer.json'),confirm:text=>window.confirm(text),downloadRecovery:recovery=>download(new Blob([JSON.stringify(recovery,null,2)],{type:'application/json'}),'second-life-learning-recovery.json'),chooseMachine:id=>requestMachine(id,{keepEditor:true}),loadSample,
    async build(){const id=controller.current,revision=documentRevision;if(!await stopSession(false))return;if(controller.current===id&&documentRevision===revision)await startSession();},
    focusSource(lesson){
      const files=workspaceFiles(controller.project,MACHINES[controller.current].file);
      let dependencies=[buildEntry().id];
      try{dependencies=prepareWorkspaceBuild(controller.project,MACHINES[controller.current].file).dependencies.map(file=>file.id);}catch{}
      const file=lesson?files.find(file=>dependencies.includes(file.id)&&(file.source.includes(lesson.from)||file.source.includes(lesson.to))):null;
      if(file)workspaceWorkbench?.openFile(file.id);else workspaceWorkbench?.openEntry();
      modernWorkbench?.openSource();
      if(file&&lesson){
        // This first experiment asks for a number, not a replacement definition.
        // Reuse the guide's validated token range, including in an include file.
        const token=file.source.includes(lesson.from)?lesson.from:lesson.to;
        const start=file.source.indexOf(token);
        const range=lesson.id==='ghost-position'?startXToken(file.source):{start,end:start+token.length};
        if(range)modernWorkbench?.revealSelection(range.start,range.end);
      }
    },
    viewMachine(){roomSurfaces?.focus('machine');},exportProject(){$('exportBtn').click();},
    // Project lessons are views inside Learning. Learning shows or hides the Game Boy source lesson's inline view; its controller keeps its own proof.
    startHere:{show:options=>firstCreationGuide?.show(options),hide:()=>firstCreationGuide?.hide(),shown:()=>!!firstCreationGuide?.shown()},
    // Project lesson handoffs. Each only opens an existing panel; copying, building and saving stay explicit actions there.
    openFoundry(){
      if(firstUseEntryBusy()||!spriteFoundry)return;
      $('foundryToggle').focus();spriteFoundry.setOpen(true);
      if(!$('foundryPanel').hidden)$('worldMode').focus();
    },
    openRemix(){
      if(firstUseEntryBusy()||!libraryCtrl)return;
      // Library records a visible opener for Close/Escape. Selection reads the
      // pinned local source; copying it still requires the existing copy action.
      $('libraryOpen').focus();libraryCtrl.setOpen(true);libraryCtrl.whenOpen(()=>$('libraryRemixStart').click());
    },
    kiroAvailability:()=>kiroWorkbench?.availability()||{ready:false,busy:false,blocked:false},
    prepareKiro:(instruction,isCurrent)=>kiroWorkbench?.prepareContextRequest({mode:'learn',instruction,isCurrent},text=>window.confirm(text)),
  },
  onOpen:()=>{supportWindows.opening('learningPanel');modernWorkbench?.supportOpened();},
};
// Lesson evidence is recorded from builds made while the panel is closed, so
// events seen before the module loads are kept (bounded) and replayed in order.
const learningBacklog=[];
const lazyLearning=createLazyPanel({toggleId:'learningToggle',
  importModule:()=>import('./learning-workbench.mjs'),
  construct:module=>{
    const panel=module.createLearningWorkbench(learningOptions);
    for(const [type,event] of learningBacklog.splice(0))panel.observe(type,event);
    return panel;
  },
  show:(panel,options)=>panel.setOpen(true,options),
  failure:'Learning challenges could not load. Select Learn again to retry. Your source and build are unchanged.'});
learningWorkbench=Object.freeze({
  setOpen:(value,options)=>lazyLearning.setOpen(value,options),
  // Opens Learning if needed, then selects a project lesson (or the lesson picker). Loads the Learning module on demand.
  showProject(options={}){
    learningDefaultSettled=true;
    if(lazyLearning.real&&!$('learningPanel').hidden)lazyLearning.real.showProject(options);
    else{void lazyLearning.setOpen(true,{focus:false});lazyLearning.whenOpen(()=>lazyLearning.real.showProject(options));}
  },
  refresh:()=>lazyLearning.real?.refresh(),
  refreshStorage:()=>lazyLearning.real?.refreshStorage(),
  snapshot:()=>lazyLearning.real?.snapshot(),
  positionSample:value=>lazyLearning.real?.positionSample(value),
  positionEnded:value=>lazyLearning.real?.positionEnded(value),
  nesPositionSample:value=>lazyLearning.real?.nesPositionSample(value),
  nesPositionEnded:value=>lazyLearning.real?.nesPositionEnded(value),
  spectrumAttributeSample:value=>lazyLearning.real?.spectrumAttributeSample(value),
  spectrumAttributeEnded:value=>lazyLearning.real?.spectrumAttributeEnded(value),
  spectrumCellSample:value=>lazyLearning.real?.spectrumCellSample(value),
  spectrumCellEnded:value=>lazyLearning.real?.spectrumCellEnded(value),
  atari2600PositionSample:value=>lazyLearning.real?.atari2600PositionSample(value),
  atari2600PositionEnded:value=>lazyLearning.real?.atari2600PositionEnded(value),
  atari800PositionSample:value=>lazyLearning.real?.atari800PositionSample(value),
  atari800PositionEnded:value=>lazyLearning.real?.atari800PositionEnded(value),
  c64BackgroundSample:value=>lazyLearning.real?.c64BackgroundSample(value),
  c64BackgroundEnded:value=>lazyLearning.real?.c64BackgroundEnded(value),c64PositionSample:value=>lazyLearning.real?.c64PositionSample(value),c64PositionEnded:value=>lazyLearning.real?.c64PositionEnded(value),
  dosBannerSample:value=>lazyLearning.real?.dosBannerSample(value),
  dosBannerEnded:value=>lazyLearning.real?.dosBannerEnded(value),
  dosPositionSample:value=>lazyLearning.real?.dosPositionSample(value),
  dosPositionEnded:value=>lazyLearning.real?.dosPositionEnded(value),
  observe(type,event){
    if(lazyLearning.real){lazyLearning.real.observe(type,event);return;}
    learningBacklog.push([type,event]);
    if(learningBacklog.length>32)learningBacklog.shift();
  },
});
// Learning is the code monitor's default support panel. It is offered once, on the first real focus inside the
// IDE (workstation or phone). That never opens the IDE over the room, moves focus, switches machines, builds,
// edits, saves, opens a dialog or sends a request. A deliberate close, any manual panel choice, an open dialog or
// an already open support panel ends the offer, so refocus and layout changes never reopen it.
{
  const supportToggles=['foundryToggle','libraryOpen','learningToggle','remixToggle','kiroToggle'];
  const supportPanes=['foundryPanel','gameLibraryPanel','learningPanel','remixGuide','kiroPanel'];
  for(const id of [...supportToggles,'roomStartLearning'])$(id).addEventListener('click',()=>{learningDefaultSettled=true;},true);
  $('workbenchScreen').addEventListener('focusin',event=>{
    if(learningDefaultSettled)return;
    learningDefaultSettled=true;
    if(document.hidden||document.querySelector('dialog[open]'))return;
    // The learner is already choosing a panel themselves.
    if(supportToggles.some(id=>event.target===$(id))||supportPanes.some(id=>!$(id).hidden))return;
    void learningWorkbench.setOpen(true,{focus:false});
  });
}
spriteFoundry=createSpriteFoundry({document,
  getState:()=>({machineId:controller.current,entryPath:buildEntry().path,projectKey:projectSlot(controller.project),busy:starting||stopping||diskBusy||!!diskGuard||controller.saving||!!controller.pendingSwitch||foundryPlayPending}),
  actions:{releaseKeyboard,download,playMeasured:playMeasuredCartridge,playVerifiedWorld:playVerifiedWorldCartridge,playFoundry:playFoundryBuild,readTemplate:id=>localAsset(MACHINES[id].sample),
    findSourceFile(id){const file=workspaceFiles(controller.project,MACHINES[controller.current].file).find(item=>item.id===id);return file?{id:file.id,path:file.path}:null;},
    openSourceFile:id=>workspaceWorkbench?.openFile(id),
    // Adds one new generated file through the controller's normal validation. Never replaces a
    // file, the build entry or the active-file choice; names are unique ignoring case.
    createSourceFile({machineId,kind,source}){
      const {id,path}=addGeneratedWorkspaceFile({machineId,base:`foundry-${kind==='world'?'world':'sprite'}-${machineId}`,idPrefix:'foundry-',source});
      workspaceWorkbench?.openFile(id);
      message(`Created ${path} from your Create design. Build entry ${buildEntry().path} is unchanged.`);
      return {id,path};
    },
    prepareKiro:instruction=>kiroWorkbench?.prepareContextRequest({mode:'learn',instruction},text=>window.confirm(text)),
    chooseMachine:id=>requestMachine(id,{keepEditor:true}),
    applySource(project){
      if(project.machineId!==controller.current||starting||stopping||diskBusy||diskGuard||controller.saving||controller.pendingSwitch)return false;
      const entry=buildEntry(),revision=documentRevision,id=controller.current;
      if(!window.confirm(`Replace build entry ${entry.path} with the prepared ${project.name} program? Other workspace files stay unchanged. Save or export existing source first. The running program will not change until you rebuild.`))return false;
      if(revision!==documentRevision||id!==controller.current)return false;
      workspaceWorkbench?.openEntry();controller.editFile(entry.id,project.source,MACHINES[id].file);
      message('Foundry source applied. The running program is unchanged. Stop and rebuild to test your creation.');return true;
    },
  },
  onOpen:()=>{supportWindows.opening('foundryPanel');modernWorkbench?.supportOpened();},
});
const lazyLibrary=createLazyPanel({toggleId:'libraryOpen',
  importModule:()=>import('./game-library.mjs'),
  construct:module=>module.createGameLibrary({document,
    onOpen:()=>{supportWindows.opening('gameLibraryPanel');modernWorkbench?.supportOpened();roomSurfaces?.focus('laptop',false,false,$(window.matchMedia?.('(pointer: coarse)')?.matches?'gameLibraryHeading':'librarySearch'));},
    onClose:()=>{},
  }),
  show:panel=>panel.open(),
  failure:'The game library could not load. Select Library again to retry. Your source and build are unchanged.'});
libraryCtrl=Object.freeze({
  open:()=>lazyLibrary.setOpen(true),
  close:()=>lazyLibrary.setOpen(false),
  setOpen:(value,options)=>lazyLibrary.setOpen(value,options),
  select:(id,options)=>{lazyLibrary.whenOpen(()=>lazyLibrary.real.select(id,options));},
  whenOpen:action=>lazyLibrary.whenOpen(action),
});
modernWorkbench?.setLibraryController(libraryCtrl);
libraryRemixGuide=createLibraryRemixGuide({document,
  getState:()=>({machineId:controller.current,source:buildEntry().source,entryFileId:buildEntry().id,entryPath:buildEntry().path,
    build:lastBuild,buildCurrent:buildIsCurrent(lastBuild),epoch:runtimeEpoch,
    savedInBrowser:savedProjectContents.get(projectSlot(controller.project))===projectContent(controller.project),
    busy:starting||stopping||diskBusy||!!diskGuard||controller.saving||!!controller.pendingSwitch||projectLoadBusy||projectRecoveryBusy}),
  actions:{releaseKeyboard,report:message,saveProject,
    async build(){const id=controller.current,revision=documentRevision;if(!await stopSession(false))return;if(controller.current===id&&documentRevision===revision)await startSession();},
    focusSource(change){workspaceWorkbench?.openEntry();modernWorkbench?.showCode();const source=buildEntry().source,token=source.includes(change.fromText)?change.fromText:change.toText,start=source.indexOf(token);if(start>=0)modernWorkbench?.revealSelection(start,start+token.length);},
    viewMachine(){roomSurfaces?.focus('machine');},exportProject(){$('exportBtn').click();},
    downloadReceipt(receipt){download(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}),'SNEK-remix-lesson.json');message('Lesson receipt download started. Check the file reached disk. Export project separately to keep editable source.');},
  },
  onOpen:()=>{supportWindows.opening('remixGuide');modernWorkbench?.supportOpened();roomSurfaces?.focus('laptop');},
});
document.addEventListener('second-life:library-remix-start',event=>libraryRemixGuide.start(event.detail.item,event.detail.source));
c64Workbench=createC64Workbench({document,getState:()=>({machine:controller.current,adapter,busy:starting||stopping,epoch:runtimeEpoch,viceDiskWritableSupported:C64_VICE_DISK_WRITES_SUPPORTED,nativeFilename:nativePrograms.get('c64')?.filename,nativeProgram:nativePrograms.get('c64')?.program}),report:message,refresh:renderRuntime,releaseKeyboard,download,confirm:text=>window.confirm(text),
  // A reset boots firmware, not the captured compiled program. Keep rendering
  // and already-earned evidence, but never credit its first post-reset frame.
  onReset(){c64ResetEvidenceEpoch=runtimeEpoch;viceRamGeneration++;consoleInspector.render();},
  async restore(bytes){
    const id=controller.current,epoch=runtimeEpoch,original=adapter;if(id!=='c64')return;
    const callbacks={},candidate=await adapters.c64({onFrame:value=>callbacks.onFrame?.(value),onStatus:value=>callbacks.onStatus?.(value),onOutput:value=>callbacks.onOutput?.(value)});
    try {
      if(controller.current!==id||runtimeEpoch!==epoch||adapter!==original)return;
      // Fully restore in a separate paused Worker first. Invalid core, firmware,
      // layout or chip state must never destroy the current unsaved session.
      await candidate.start({...c64Workbench.settings(false),state:bytes});
      if(controller.current!==id||runtimeEpoch!==epoch||adapter!==original)return;
      if(!await stopSession(false))return;
      if(controller.current===id)await startSession(false,false,bytes,{adapter:candidate,callbacks});
    } finally {if(adapter!==candidate)await releaseRuntime(candidate);}
  },
});
blankScreen();renderState(controller.state);
void loadSample(true).then(loaded=>{
  // Only the untouched first built-in example. Never boot saved/imported work.
  if(loaded&&roomSurfaces&&runtimeEpoch===0&&documentRevision===1&&!document.hidden&&!controller.dirty&&
     controller.current==='gameboy'&&!starting&&!stopping&&!adapter&&!document.querySelector('dialog[open]'))
    return startSession(false,false,null,null,{autoDemo:true});
});
