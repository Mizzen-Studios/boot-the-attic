'use strict';
// Combined production UI/module probes with deterministic DOM/runtime/IDB doubles.
// No browser rendering, live Kiro, real account, or download completion is claimed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {ready, respond, flush, until, edit} = require('./test_room_ui.cjs');
const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return {promise, resolve}; };
const select = (e, id) => { e.e.learningSelect.value = id; e.e.learningSelect.fire('change'); };
// Ask Kiro is a footer drawer of Learning. The button that prepares the reviewed draft lives inside it.
const askKiro = e => { if (e.e.learningDrawerKiro.hidden) e.e.learningKiroToggle.click(); assert.equal(e.e.learningDrawerKiro.hidden, false); e.e.learningKiro.click(); };
// Reset is another footer drawer. The legacy "Load into build entry" lives inside it.
const openReset = e => { if (e.e.learningDrawerReset.hidden) e.e.learningResetToggle.click(); assert.equal(e.e.learningDrawerReset.hidden, false); };
const program = () => new Uint8Array([1,8,11,8,10,0,158,50,48,54,49,0,0,0,120,76,13,8]);
const upload = (e, bytes) => e.e.c64StateFile.fire('change', {target:{files:[{name:'saved.slc64',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
const state = e => e.value("encodeC64State(new Uint8Array(500),{version:1,frames:12,inputMode:'keyboard',joystickPort:1,coreHash:new Uint8Array(32),firmwareHash:new Uint8Array(32)})");
async function c64() {
  const e = await ready(false, {c64Ready:true}); e.machine('c64').click();
  respond(e.requests.at(-1), read('examples/firefly-field.asm')); await flush();
  e.e.learningToggle.click(); await until(() => e.value('learningWorkbench.snapshot()') !== undefined && e.e.learningPanel.hidden === false); await flush();
  // The first open applies its own default lesson; select the intended one only after that.
  select(e, 'c64-background'); assert.equal(e.value('learningWorkbench.snapshot().lesson.id'), 'c64-background');
  assert.equal(e.value('learningWorkbench.snapshot().wrongMachine'), false);
  openReset(e); e.e.learningLoad.click(); respond(e.requests.at(-1), read('examples/firefly-field.asm')); await flush();
  if (!e.e.learningDrawer.hidden) e.e.learningDrawerClose.click();
  e.e.learningPrediction.value = '0'; e.e.learningPrediction.fire('change');e.e.learningAction.click(); return e;
}
async function compile(e, frame = false) {
  const count = e.builds.length; e.e.startBtn.click(); await until(() => e.builds.length > count);
  e.builds.at(-1).resolve({program:program(),diagnostics:[],compilerVersion:'deterministic test compiler'});
  await until(() => !e.value('starting')); const adapter = e.instances.at(-1);
  if (frame) adapter.frame({width:392,height:272}); return adapter;
}

test('combined room keeps all seven targets and unique machine, Learning, Guide, Kiro and screen controls', () => {
  const html = read('room.html'), ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'HTML IDs must be unique');
  assert.deepEqual([...html.matchAll(/data-machine="([^"]+)"/g)].map(match=>match[1]).sort(),
    ['atari','atari2600','c64','dos','gameboy','nes','spectrum']);
  for (const id of ['learningPanel','learningSelect','learningPathSummary','learningResetToggle','learningDrawerReset','learningLoad','learningRecovery','creationGuide','kiroPanel','ideFullscreen','ideSplit','c64Boot',
    'c64ApplyFirmware','c64Reset','c64StateFile','c64StateSave','atariDiskSave','atariDiskExport']) assert.ok(ids.includes(id), id);
  // Learning has one native lesson list. The removed machine filter, course line, picker and More menu must not return.
  for (const id of ['learningMachine','learningCourse','learningPicker','learningBrowse','learningMore','learningOverflow','learningGoal']) assert.ok(!ids.includes(id), id + ' is gone');
  assert.match(html, /href="(?:\.)?\/browser-dos\.html" target="_blank" rel="noopener noreferrer"/);
  for (const id of ['stateFile','saveStateBtn','resetBtn','dosDiskLibrary']) assert.match(read('browser-dos.html'), new RegExp('id="'+id+'"'));
});

// Expected per-machine lesson counts, in course order. Written out here so they do not depend on the catalog
// under test or on the rendered selector list. Update deliberately when the curriculum changes.
const EXPECTED_PATH_COUNTS = Object.freeze([['gameboy',6],['dos',9],['nes',6],['c64',6],['atari',6],['atari2600',7],['spectrum',7]]);
const EXPECTED_LESSON_COUNT = 47;

test('all seven expanded Learning paths stay in the catalog while the one C64 lesson list is passive and C64 machine controls stay live', async () => {
  const {LEARNING_PATHS,LEARNING_LESSONS} = await import('../src/learning-catalog.mjs');
  assert.equal(EXPECTED_PATH_COUNTS.reduce((sum,[,count])=>sum+count,0),EXPECTED_LESSON_COUNT);
  assert.equal(LEARNING_PATHS.length,7);assert.equal(LEARNING_LESSONS.length,EXPECTED_LESSON_COUNT);
  assert.equal(new Set(LEARNING_LESSONS.map(lesson=>lesson.id)).size,EXPECTED_LESSON_COUNT);
  assert.deepEqual(LEARNING_PATHS.map(path=>[path.machineId,path.lessons.length]),EXPECTED_PATH_COUNTS);
  for(const [machineId,expected] of EXPECTED_PATH_COUNTS)assert.equal(LEARNING_LESSONS.filter(lesson=>lesson.machineId===machineId).length,expected,machineId+' catalog lessons');
  const e=await c64(), adapter=await compile(e,true), source=e.e.source.value, requests=e.requests.length;
  // The shelf is C64, so the one native list holds only C64's own six challenges after its project lessons.
  const ids=Array.from(e.e.learningSelect.children).map(option=>option.value),natives=ids.filter(id=>!/^project-/.test(id));
  assert.deepEqual(natives,LEARNING_PATHS.find(path=>path.machineId==='c64').lessons);assert.equal(natives.length,6);
  // Asking for another computer's lesson is refused and never touches the running C64, its source or its controls.
  for(const [machineId] of EXPECTED_PATH_COUNTS){
    if(machineId==='c64')continue;
    const first=LEARNING_PATHS.find(path=>path.machineId===machineId).lessons[0],before=e.e.learningSelect.value;
    select(e,first);assert.equal(e.e.learningSelect.value,before,machineId+' lesson is refused');
    assert.equal(e.value('controller.current'),'c64');assert.equal(e.value('adapter'),adapter);
    assert.equal(e.e.source.value,source);assert.equal(adapter.stops,0);
    assert.equal(e.e.c64Reset.disabled,false);assert.equal(e.e.c64StateSave.disabled,false);
  }
  assert.equal(e.requests.length,requests);assert.equal(e.builds.length,1);assert.equal(e.storage.size,0);
});

test('C64 restored frames and old callbacks cannot borrow retained compiled Learning evidence', async () => {
  const e = await c64(), original = await compile(e), build = e.value('lastBuild'), source = e.e.source.value;
  assert.equal(e.value('learningWorkbench.snapshot().original'), null);
  upload(e, await state(e)); await until(() => e.e.status.textContent.includes('state restored'));
  const restored = e.instances.at(-1); assert.notEqual(restored, original);
  assert.equal(restored.status.state, 'paused'); assert.equal(original.stops, 1);
  restored.frame({width:392,height:272}); original.frame({width:392,height:272}); await flush();
  assert.equal(e.value('learningWorkbench.snapshot().original'), null);
  assert.equal(e.value('learningWorkbench.snapshot().edited'), null);
  assert.equal(e.value('lastBuild'), build); assert.equal(e.e.source.value, source);
  assert.equal(e.e.binaryBtn.disabled, false); assert.equal(e.storage.size, 0);
});

test('C64 failed state preflight keeps compiled runtime eligible for its genuine first frame', async () => {
  const e = await c64(), original = await compile(e), build = e.value('lastBuild');
  e.setC64StateStartError('C64 state requires the same firmware files used when it was saved.');
  upload(e, await state(e)); await until(() => e.e.status.textContent.includes('same firmware'));
  assert.equal(original.stops, 0); assert.equal(e.instances.at(-1).stops, 1);
  original.frame({width:392,height:272}); await flush();
  assert.equal(e.value('learningWorkbench.snapshot().original'), build);
  assert.equal(e.value('adapter'), original); assert.equal(e.storage.size, 0);
});

test('C64 reset before first frame cannot credit firmware output as a compiled Learning run', async () => {
  const e = await c64(), original = await compile(e), build = e.value('lastBuild'); let resets = 0;
  original.reset = () => { resets++; return true; };
  e.e.c64Reset.click(); assert.equal(resets, 1);
  original.frame({width:392,height:272}); await flush();
  assert.equal(e.value('learningWorkbench.snapshot().original') === null, true,
    'Successful hardware reset must invalidate this run\'s pending compiled-frame evidence');
  assert.equal(e.value('lastBuild'), build, 'Native export remains available');
  assert.equal(e.draws.length > 0, true, 'Reset frames still reach the screen');
  e.e.stopBtn.click(); await until(() => e.value('adapter') === null && !e.value('stopping'));
  const next = await compile(e, true); await flush();
  assert.notEqual(next, original); assert.equal(e.value('learningWorkbench.snapshot().original'), e.value('lastBuild'));
});

test('C64 successful reset preserves already-earned Learning evidence and continues rendering', async () => {
  const e = await c64(), original = await compile(e, true), build = e.value('lastBuild');
  assert.equal(e.value('learningWorkbench.snapshot().original'), build); original.reset = () => true;
  const epoch = e.value('runtimeEpoch'), frames = e.draws.length; e.e.c64Reset.click();
  original.frame({width:392,height:272}); await flush();
  assert.equal(e.value('runtimeEpoch'), epoch); assert.equal(e.draws.length, frames + 1);
  assert.equal(e.value('learningWorkbench.snapshot().original'), build); assert.equal(e.value('lastBuild'), build);
});

test('cancelled or rejected C64 reset does not revoke real compiled frame evidence', async () => {
  for (const permitted of [false, true]) {
    const e = await c64(), original = await compile(e), build = e.value('lastBuild'); let resets = 0;
    original.reset = () => { resets++; return false; }; e.setConfirm(permitted); e.e.c64Reset.click();
    original.frame({width:392,height:272}); await flush();
    assert.equal(resets, permitted ? 1 : 0); assert.equal(e.value('learningWorkbench.snapshot().original'), build);
  }
});

test('late C64 restore cannot take over newer dirty Atari disk or bypass Learning machine-switch guards', async () => {
  const e = await c64(), gate = deferred(); e.setC64StateStartGate(gate); upload(e, await state(e));
  await until(() => e.instances.length === 1); const candidate = e.instances[0];
  e.machine('atari').click(); respond(e.requests.at(-1), '.segment "CODE"\nloop: jmp loop'); await flush();
  const bytes = new Uint8Array(16+720*128); bytes.set([0x96,2,0x80,0x16,128,0]);
  e.e.programFile.fire('change', {target:{files:[{name:'keep.atr',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});
  await until(() => e.value('lastBuild?.filename') === 'keep.atr'); e.e.atariDiskWritable.checked = true;
  e.e.nativeRunBtn.click(); await until(() => e.instances.length === 2 && !e.value('starting'));
  const atari = e.instances[1]; atari.disk.bytes[160] = 91; edit(e, 'keep unsaved Atari source');
  gate.resolve(); await until(() => candidate.stops === 1);
  assert.equal(e.value('adapter'), atari); assert.equal(atari.stops, 0); assert.equal(atari.disk.bytes[160], 91);
  // Learning follows the Atari shelf, so a C64 lesson is not on the list. Asking for it cannot switch the machine or open a dialog.
  if (e.e.learningPanel.hidden) e.e.learningToggle.click(); const listed = e.e.learningSelect.value; select(e, 'c64-background');
  assert.equal(e.e.learningSelect.value, listed); assert.equal(e.e.atariDiscardDialog.open, false); assert.equal(e.e.switchDialog.open, false);
  assert.equal(e.value('controller.current'), 'atari'); assert.equal(atari.stops, 0); assert.equal(e.e.source.value, 'keep unsaved Atari source');
  // The shelf is the only way to switch, and its disk and source guards still hold.
  e.machine('c64').click();
  await until(() => e.e.atariDiscardDialog.open); e.e.atariDiscardCancel.click(); await flush();
  assert.equal(e.value('controller.current'), 'atari'); assert.equal(atari.stops, 0);
  assert.equal(e.e.source.value, 'keep unsaved Atari source'); assert.equal(e.diskSaves.length, 0);
});

const reply = (e, value, ok = true) => e.requests.at(-1).resolve({ok,status:ok?200:502,headers:{get:()=> 'application/json'},json:async()=>value});
async function pair(e) { e.e.kiroToken.value = 't'.repeat(43); e.e.kiroPair.click(); reply(e,{state:'ready',freeCredits:12}); await flush(); }

test('Kiro readiness failures preserve local lesson draft, clear sharing and never auto-resend', async () => {
  const e = await c64(), source = e.e.source.value; askKiro(e); await pair(e);
  e.e.kiroIncludeSource.checked = e.e.kiroIncludeDiagnostics.checked = true; e.e.kiroPrepare.click();
  assert.ok(e.e.kiroPreview.value); const before = e.requests.length; e.e.kiroSend.click();
  assert.equal(e.requests.length, before, 'A ready connection is not sharing consent');
  e.e.kiroShare.checked = true; e.e.kiroShare.fire('change'); e.e.kiroSend.click(); assert.equal(e.requests.length, before + 1);
  const sent = JSON.parse(e.requests.at(-1).options.body); assert.equal(sent.consent, true);
  reply(e,{error:'free_credit_gate_denied',message:'Free-only usage could not be verified. No paid fallback or upgrade was attempted.'},false); await flush();
  assert.match(e.e.kiroStatus.textContent,/No paid fallback/); assert.equal(e.requests.length, before + 1);
  assert.equal(e.e.kiroSend.disabled,true); assert.equal(e.e.kiroShare.checked,false); assert.equal(e.e.source.value,source);
  const draft = e.e.kiroInstruction.value; assert.ok(draft); e.e.learningToggle.click(); askKiro(e);
  assert.equal(e.e.kiroInstruction.value,draft);
  for (const id of ['kiroIncludeSource','kiroIncludeDiagnostics','kiroShare']) assert.equal(e.e[id].checked,false);
  assert.equal(e.e.kiroPreview.value,''); assert.equal(e.requests.length,before+1); assert.equal(e.builds.length,0);
});

test('Kiro unsafe-cleanup diagnostics block Learning handoff and repeated connection attempts', async () => {
  const {LEARNING_PATHS} = await import('../src/learning-catalog.mjs');
  const e = await c64(); askKiro(e); await pair(e);
  e.e.kiroPrepare.click(); e.e.kiroShare.checked = true; e.e.kiroShare.fire('change'); e.e.kiroSend.click();
  reply(e,{error:'cleanup_unconfirmed_stop_server',message:'Stop the private server.'},false); await flush();
  // Another lesson on this computer's own list, chosen after the handoff was blocked.
  const other = LEARNING_PATHS.find(path => path.machineId === 'c64').lessons.find(id => id !== 'c64-background');
  const draft=e.e.kiroInstruction.value, count=e.requests.length; e.e.learningToggle.click(); select(e,other); assert.equal(e.e.learningSelect.value,other); askKiro(e);
  assert.equal(e.e.kiroInstruction.value,draft); assert.equal(e.e.learningPanel.hidden,false);
  e.e.kiroConnect.click(); e.e.kiroPair.click(); e.e.kiroSend.click(); await flush();
  assert.equal(e.requests.length,count); assert.equal(e.e.kiroConnect.disabled,true); assert.equal(e.e.kiroSend.disabled,true);
});

test('DOS page, saved-disk library and snapshot container keep selections and persistence independent', async () => {
  const {createDosDiskLibrary} = await import('../src/dos-disk-library.mjs');
  const {createDosDiskStore} = await import('../src/emulators/dos-disk-store.mjs');
  const {ProtocolIDB} = await import('./fixtures/disk-store-protocol.mjs');
  const {createFat12} = await import('../src/emulators/dos-fat12.js');
  const media = await import('../src/emulators/dos-media.mjs');
  const snapshots = await import('../src/emulators/dos-state.mjs');
  const hardMedia = await import('../src/emulators/dos-fat16.mjs');
  const isoMedia = await import('../src/emulators/dos-iso.mjs');
  const {createIsoFixture} = await import('./fixtures/iso9660.mjs');
  const boot = new Uint8Array(512); boot.set([0x55,0xaa],510);
  const disk = value => createFat12(boot,[{name:'KEEP.DAT',contents:new Uint8Array([value,2,3])}]);
  const metadata = new TextEncoder().encode(JSON.stringify({buffer_infos:[],state:[]}));
  const raw = new Uint8Array((16+metadata.length+3)&~3), view = new DataView(raw.buffer);
  view.setInt32(0,-2039052682,true); view.setUint32(4,6,true); view.setUint32(8,raw.length,true);
  view.setUint32(12,metadata.length,true); raw.set(metadata,16);
  const diskA=disk(11), diskB=disk(22), iso=createIsoFixture(),snapshot=await snapshots.encodeDosSnapshot({disk:diskB,iso,state:raw});
  const indexedDB=new ProtocolIDB(),store=createDosDiskStore({indexedDB,crypto:require('node:crypto').webcrypto});
  const saved=await store.save({filename:'SAVED-A.img',bytes:diskA});
  let document;
  class Node {
    constructor(id='') { this.id=id;this.ownerDocument=document;this.value='';this.files=[];this.children=[];this.listeners={};this.disabled=false;this.textContent=''; }
    addEventListener(type,fn) { this.listeners[type]=fn; }
    emit(type,event={}) { return this.listeners[type]?.({target:this,...event}); }
    getContext() { return {fillRect(){},fillText(){},drawImage(){}}; }
    replaceChildren() { this.children=[];this.value=''; }
    append(node) { this.children.push(node); }
    setAttribute(name,value) { this[name]=value; }
    focus() {} click() { downloadedNames.push(this.download); }
    set innerHTML(html) { this.nodes=new Map([...html.matchAll(/<(?:input|select|button|p)[^>]*id="([^"]+)"[^>]*>/g)].map(([tag,id])=>{const node=new Node(id);node.value=tag.match(/value="([^"]*)"/)?.[1]||'';return [id,node];})); }
    querySelector(selector) { const node=this.nodes.get(selector.slice(1));assert.ok(node,selector);return node; }
  }
  const nodes=new Map(),events=new Map(),downloads=[],downloadedNames=[],savedDownloads=[],starts=[];
  document={getElementById:id=>{assert.ok(nodes.has(id),id);return nodes.get(id);},createElement:()=>new Node(),querySelectorAll:()=>[],addEventListener(){}};
  for(const [,id] of read('browser-dos.html').matchAll(/id="([^"]+)"/g))nodes.set(id,new Node(id));
  const get=id=>nodes.get(id),status={state:'idle',speakerEnabled:false,frames:0};let callbacks,guestDisk=null,guestIso=null,stateGate=null,exports=0;
  const adapter={status,releaseKeys(){},key(){return true;},mouse(){return true;},pause(paused){status.state=paused?'paused':'running';callbacks.onStatus(status);},
    async start(options){starts.push(options);const restored=options.snapshot?await snapshots.decodeDosSnapshot(options.snapshot):null;guestDisk=restored?restored.disk:media.copyDosDisk(options.diskImage);guestIso=restored?.iso||(options.isoImage?isoMedia.copyDosIso(options.isoImage):null);status.state=options.snapshot?'paused':'running';callbacks.onStatus(status);},
    async stop(){status.state='idle';callbacks.onStatus(status);},async exportDisk(drive){exports++;return drive==='d'?guestIso.slice():guestDisk.slice();},
    async saveState(){const captured=await snapshots.encodeDosSnapshot({disk:guestDisk,...(guestIso?{iso:guestIso}:{}),state:raw});if(stateGate)await stateGate.promise;return captured;},
    async reset(){},async enableSpeaker(value){status.speakerEnabled=value;}};
  const URLDouble=class extends URL {};URLDouble.createObjectURL=blob=>{downloads.push(blob);return 'blob:test';};URLDouble.revokeObjectURL=()=>{};
  const script=read('browser-dos-page.js').replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify('https://local.test/browser-dos-page.js'));
  new Function('createDosDiskLibrary','decodeDosSnapshot','DOS_MAX_SNAPSHOT_BYTES','createBrowserDosAdapter','createRoomScene','prepareDosFiles','copyDosDisk','DOS_MAX_FILE_BYTES','DOS_DISK_BYTES','isDosDiskSize','createDosDataDisk','copyDosHardDisk','createDosHardDisk','isDosHardDiskSize','copyDosIso','isDosIsoSize','document','window','fetch','setInterval','setTimeout','URL',script)(
    options=>createDosDiskLibrary({...options,store:createDosDiskStore({indexedDB,crypto:require('node:crypto').webcrypto}),confirm:()=>true,downloadDisk:async value=>savedDownloads.push(value)}),snapshots.decodeDosSnapshot,snapshots.DOS_MAX_SNAPSHOT_BYTES,
    options=>{callbacks=options;return adapter;},()=>({setScreenMessage(){},setFrame(){}}),media.prepareDosFiles,media.copyDosDisk,media.DOS_MAX_FILE_BYTES,media.DOS_DISK_BYTES,media.isDosDiskSize,media.createDosDataDisk,hardMedia.copyDosHardDisk,hardMedia.createDosHardDisk,hardMedia.isDosHardDiskSize,isoMedia.copyDosIso,isoMedia.isDosIsoSize,
    document,{addEventListener:(type,fn)=>events.set(type,fn),confirm:()=>true},()=>{throw Error('No network request allowed');},()=>{},()=>{},URLDouble);
  get('isoMode').value='none';get('hardDiskMode').value='none';get('hardDiskSize').value='8388608';get('floppyGeometry').value=String(media.DOS_DISK_BYTES);get('dataDriveMode').value='none';get('dataGeometry').value='737280';get('diskTarget').value='a';get('exportDrive').value='a';
  const library=id=>get('dosDiskLibrary').querySelector('#dos'+id);
  get('stateFile').files=[{name:'MEMORY-B.dosstate',size:snapshot.length,arrayBuffer:async()=>snapshot.buffer}];
  await get('stateFile').emit('change');assert.equal(get('workspaceMode').value,'state');
  await library('RefreshDisks').emit('click');library('SavedDiskList').value=saved.id;await library('SavedDiskList').emit('change');
  await library('LoadSavedDisk').emit('click');assert.equal(get('workspaceMode').value,'disk');assert.equal(starts.length,0);
  get('isoFile').files=[{name:'DATA.iso',size:iso.length,arrayBuffer:async()=>iso.buffer}];await get('isoFile').emit('change');
  await get('startBtn').emit('click');assert.deepEqual(guestDisk,diskA);assert.deepEqual(guestIso,iso);assert.equal(starts.at(-1).hardDiskImage,undefined);assert.equal(status.state,'running');
  const beforeCapture=exports;
  for(const drive of ['c','d']){
    get('exportDrive').value=drive;await get('exportDrive').emit('change');
    for(const control of ['SaveNewDisk','ReplaceSavedDisk']){assert.equal(library(control).disabled,true);await library(control).emit('click');}
    assert.equal(exports,beforeCapture,'C:/D: never reach the floppy-library export path');
    assert.equal((await store.read(saved.id)).revision,1);assert.equal((await store.list()).length,1);
  }
  await get('exportDiskBtn').emit('click');assert.equal(downloadedNames.at(-1),'DOS-D.iso');assert.deepEqual(new Uint8Array(await downloads.at(-1).arrayBuffer()),iso);
  get('exportDrive').value='a';await get('exportDrive').emit('change');
  guestDisk=disk(33);await get('saveStateBtn').emit('click');
  const captured=await snapshots.decodeDosSnapshot(new Uint8Array(await downloads.at(-1).arrayBuffer()));
  assert.deepEqual(captured.disk,guestDisk);assert.deepEqual(captured.iso,iso,'Page snapshot preserves the read-only ISO with no C: disk');assert.equal(captured.hardDisk,undefined);
  assert.deepEqual((await store.read(saved.id)).bytes,diskA,'Saving machine memory never updates a browser-local disk revision');
  await library('DownloadSavedDisk').emit('click');assert.deepEqual(savedDownloads.at(-1).bytes,diskA);
  await library('ReplaceSavedDisk').emit('click');assert.equal((await store.read(saved.id)).revision,2);
  assert.deepEqual((await store.read(saved.id)).bytes,disk(33));
  await get('stopBtn').emit('click');
  const newerIso=createIsoFixture([{name:'OTHER.TXT',contents:new Uint8Array([9])}]);get('isoFile').files=[{name:'OTHER.iso',size:newerIso.length,arrayBuffer:async()=>newerIso.buffer}];await get('isoFile').emit('change');
  get('workspaceMode').value='state';await get('startBtn').emit('click');
  assert.deepEqual(Object.keys(starts.at(-1)),['snapshot']);assert.deepEqual(guestIso,iso,'Snapshot owns its ISO, independent of the next-session ISO selection');
  assert.equal(status.state,'paused');assert.deepEqual(guestDisk,diskB,'Explicit state choice retains the imported CPU/disk snapshot, not the last saved disk');
  stateGate=deferred();const pending=get('saveStateBtn').emit('click');await flush();const count=downloads.length;
  events.get('pagehide')();events.get('pageshow')({persisted:true});stateGate.resolve();await pending;
  assert.equal(downloads.length,count,'A stale state download cannot appear after back/forward restoration');
  assert.equal(get('startBtn').disabled,false);assert.equal(get('workspaceMode').value,'state');
  assert.deepEqual((await store.read(saved.id)).bytes,disk(33));
  events.get('pagehide')();store.close();
});
