'use strict';
// Real room/controller/Foundry wiring with DOM, proof and adapter doubles.
// Fixtures are NOT proof measurements, browser acceptance or native replay evidence.
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit,until}=require('./test_room_ui.cjs');
const ghostGarden=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise};};
const all=node=>[node,...node.children.flatMap(all)];
const find=(e,text)=>all(e.e.foundryProofOutput).find(n=>n.textContent===text);
const plays=e=>all(e.e.foundryProofOutput).filter(n=>n.textContent==='Play this measured cartridge');
function proof(pixels){return {version:'foundry-pixels-v1',pixels:[...pixels],drawingHash:sha(new Uint8Array(pixels)),targets:['gameboy','nes'].map((target,i)=>{
  const source='; synthetic test source\n; row 2\n; row 3',program=new Uint8Array(i?40976:32768);if(i)program.set([0x4e,0x45,0x53,0x1a,2,1]);
  return {target,name:i?'NES':'Game Boy',source,sourceHash:sha(source),program,nativeHash:sha(program),frameHash:'c'.repeat(64),blankFrameHash:'d'.repeat(64),calibrationFrameHash:'e'.repeat(64),frame:new Uint8Array((i?256*240:160*144)*4),width:i?256:160,height:i?240:144,x:0,y:0,tileOffset:0,tileBytes:new Uint8Array(16),sourceStartLine:2,sourceEndLine:3,verifiedCellCount:64,changedPixels:0};
})};}
async function ready(options={}){
  let measured;const e=environment({...options,foundryProofRunner:async pixels=>(measured=proof(pixels))});
  respond(e.requests[0],'private editor baseline');await flush();e.e.foundryToggle.click();e.e.foundryProofStart.click();await flush();
  e.proof=measured;assert.equal(plays(e).length,2);return e;
}
function pendingHash(e){const gate=deferred(),digest=e.ctx.crypto.subtle.digest.bind(e.ctx.crypto.subtle);e.ctx.crypto={subtle:{digest:async(...args)=>{await gate.promise;return digest(...args);}}};return gate;}
function candidate(e,index=0){e.ctx.candidate={...e.proof.targets[index],pixels:e.proof.pixels,drawingHash:e.proof.drawingHash,recipe:e.proof.version};}

test('explicit measured play runs exact bytes, keeps dirty source/storage and displays honest provenance',async()=>{
  const e=await ready();edit(e,'unsaved private source');const source=e.e.source.value,pixels=JSON.stringify(e.value('spriteFoundry.snapshot().pixels'));
  plays(e)[0].click();await until(()=>e.e.foundryProofStatus.textContent.includes('measured cartridge loaded'));
  assert.equal(e.instances.length,1);assert.deepEqual(e.instances[0].args.program,e.proof.targets[0].program);
  assert.equal(e.e.source.value,source);assert.equal(e.value('controller.dirty'),true);assert.equal(e.storage.size,0);assert.equal(e.builds.length,0);assert.equal(JSON.stringify(e.value('spriteFoundry.snapshot().pixels')),pixels);
  const info=JSON.parse(e.e.diagnostics.textContent);assert.equal(info.sourceSha256,null);assert.equal(info.foundryProof.sourceHash,e.proof.targets[0].sourceHash);assert.equal(info.binarySha256,e.proof.targets[0].nativeHash);assert.match(info.note,/not the editor source/);
  assert.match(e.e.liveNote.children.at(-1).textContent,/Measured Foundry cartridge.*not the measured frame/);
  e.e.foundryClose.click();const frame={width:160,height:144};e.instances[0].frame(frame);assert.equal(e.draws.at(-1),frame,'closing after successful handoff does not suppress the live frame');
  assert.equal(e.instances[0].stops,0);
});
test('guarded target selection retains proof through cancel, failed save and success; never auto-plays',async()=>{
  const e=await ready();edit(e,'must retain this edit');const old=plays(e),output=e.e.foundryProofOutput.children;
  assert.equal(old[1].disabled,true);old[1].click();await flush();assert.equal(e.instances.length,0);
  find(e,'Choose NES to play').click();assert.equal(e.e.switchDialog.open,true);e.e.cancelSwitch.click();await flush();
  assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,'must retain this edit');assert.equal(e.e.foundryProofOutput.children,output);assert.equal(e.e.foundryPanel.hidden,false);
  find(e,'Choose NES to play').click();e.setStorageError(true);e.e.saveSwitch.click();await flush();assert.equal(e.e.switchDialog.open,true);assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.instances.length,0);
  e.setStorageError(false);e.e.saveSwitch.click();await flush();respond(e.requests.at(-1),'NES editor source');await flush();
  assert.equal(e.value('controller.current'),'nes');assert.equal(e.e.foundryPanel.hidden,false);assert.equal(e.e.foundryProofOutput.children,output);assert.equal(plays(e)[1],old[1]);assert.equal(old[1].disabled,false);assert.equal(e.instances.length,0);
  old[1].click();await until(()=>e.instances.length===1&&!e.value('starting'));assert.deepEqual(e.instances[0].args.program,e.proof.targets[1].program);assert.equal(e.e.source.value,'NES editor source');
});
test('double click and competing target cannot schedule two starts',async()=>{
  const e=await ready(),gate=pendingHash(e),[gb,nes]=plays(e);gb.click();gb.click();nes.click();assert.equal(gb.disabled,true);assert.equal(nes.disabled,true);
  gate.resolve();await until(()=>e.instances.length===1&&!e.value('starting'));assert.equal(e.instances.length,1);
});
for(const [label,change] of Object.entries({
  close:e=>e.e.foundryClose.click(),
  drawing:e=>e.e.foundryReset.click(),
  'draft target':e=>{e.e.foundryTarget.value='nes';e.e.foundryTarget.fire('change');},
  'source edit':e=>edit(e,'newer source'),
  'machine switch':e=>e.machine('nes').click(),
  'cancelled navigation':e=>{edit(e,'keep');e.machine('nes').click();e.e.cancelSwitch.click();},
  'new import intent':e=>e.value('++importIntent'),
}))test(`pending hash cannot play after ${label}`,async()=>{
  const e=await ready(),gate=pendingHash(e);if(label==='drawing')e.e.foundryPreset.value='blank';
  const old=plays(e)[0];old.click();assert.equal(e.value('measuredPlayPending'),true);
  change(e);gate.resolve();await until(()=>!e.value('measuredPlayPending'));
  assert.equal(e.instances.length,0);assert.equal(e.value("nativePrograms.has('gameboy')"),false);assert.equal(e.value('measuredPlayPending'),false);
  if(['close','drawing','draft target'].includes(label)){old.click();await flush();assert.equal(e.instances.length,0);}
});
test('native overwrite denial preserves previous import and running adapter',async()=>{
  const e=await ready();e.value("nativePrograms.set('gameboy',{program:new Uint8Array(32768).fill(1),filename:'keep.gb'})");await e.value('startSession(true)');const old=e.instances[0];
  e.setConfirm(false);plays(e)[0].click();await until(()=>!e.value('measuredPlayPending'));
  assert.equal(e.value("nativePrograms.get('gameboy').filename"),'keep.gb');assert.equal(old.stops,0);assert.equal(e.instances.length,1);assert.match(e.e.foundryProofStatus.textContent,/cancelled/);
});
test('cartridge, source and drawing mismatch fail before stopping or selecting output',async()=>{
  for(const field of ['nativeHash','sourceHash','drawingHash']){
    const e=await ready();candidate(e);e.ctx.candidate[field]='f'.repeat(64);
    await assert.rejects(e.value('playMeasuredCartridge(candidate)'),/hash mismatch/);assert.equal(e.instances.length,0);assert.equal(e.value("nativePrograms.has('gameboy')"),false);
  }
  const e=await ready();candidate(e,1);await assert.rejects(e.value('playMeasuredCartridge(candidate)'),/Choose the measured/);assert.equal(e.instances.length,0);
});
test('later Run imported file rechecks measured hash instead of silently playing mutated bytes',async()=>{
  const e=await ready();plays(e)[0].click();await until(()=>e.instances.length===1&&!e.value('starting'));await e.value('stopSession()');
  e.value("nativePrograms.get('gameboy').program[100]^=1");e.e.nativeRunBtn.click();await until(()=>!e.value('starting'));
  assert.equal(e.instances.length,1);assert.match(e.e.status.textContent,/identity mismatch/);
});
test('close during runtime startup cancels only its pending adapter and ignores late frames',async()=>{
  const e=await ready(),gate=deferred();e.ctx.startGate=gate.promise;
  e.value("const realGameBoy=adapters.gameboy;adapters.gameboy=callbacks=>{const a=realGameBoy(callbacks),start=a.start;a.start=async args=>{await startGate;await start.call(a,args);};return a;}");
  plays(e)[0].click();await until(()=>e.instances.length===1);e.e.foundryClose.click();await flush();assert.ok(e.instances[0].stops>=1);
  const before=e.draws.length;gate.resolve();await until(()=>!e.value('measuredPlayPending'));e.instances[0].frame({width:160,height:144});assert.equal(e.draws.length,before);assert.equal(e.value('adapter'),null);assert.equal(e.instances[0].status.state,'idle');
  e.e.foundryToggle.click();assert.equal(plays(e).length,0);
});
test('runtime and stop errors do not claim a successful measured play; retry remains explicit',async()=>{
  const e=await ready();e.value("const realGameBoy=adapters.gameboy;adapters.gameboy=callbacks=>{const a=realGameBoy(callbacks);a.start=async()=>{throw Error('fixture startup failed');};return a;}");
  plays(e)[0].click();await until(()=>!e.value('measuredPlayPending'));assert.match(e.e.foundryProofStatus.textContent,/not started.*fixture startup failed/);assert.equal(plays(e).length,2);
  e.instances[0].stop=async()=>{throw Error('fixture stop failed');};plays(e)[0].click();await until(()=>!e.value('measuredPlayPending'));assert.equal(e.instances.length,1);assert.match(e.e.foundryProofStatus.textContent,/cancelled/);
});
test('drawing can change immediately after clicking without mutating captured bytes',async()=>{
  const e=await ready(),gate=pendingHash(e);candidate(e);const expected=e.ctx.candidate.program.slice();const pending=e.value('playMeasuredCartridge(candidate)');e.ctx.candidate.program.fill(9);e.ctx.candidate.pixels.fill(3);gate.resolve();
  const result=await pending;assert.equal(result.status,'started');assert.deepEqual(e.instances[0].args.program,expected);
});
test('proof target selection honors writable Atari disk protection and keeps measured artifacts',async()=>{
  const e=await ready();e.machine('atari').click();respond(e.requests.at(-1),'; Atari source');await flush();
  const bytes=new Uint8Array(16+720*128);bytes.set([0x96,2,0x80,0x16,128,0]);
  e.e.programFile.fire('change',{target:{files:[{name:'keep.atr',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'disk'}});await until(()=>e.value("nativePrograms.has('atari')"));
  e.e.atariDiskWritable.checked=true;e.e.nativeRunBtn.click();await until(()=>e.instances.length===1&&!e.value('starting'));e.instances[0].disk.bytes[160]=99;
  const output=e.e.foundryProofOutput.children;find(e,'Choose Game Boy to play').click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardCancel.click();await flush();
  assert.equal(e.value('controller.current'),'atari');assert.equal(e.instances[0].stops,0);assert.equal(e.instances[0].disk.bytes[160],99);assert.equal(e.e.foundryProofOutput.children,output);assert.equal(e.diskSaves.length,0);
  find(e,'Choose Game Boy to play').click();await until(()=>e.e.atariDiscardDialog.open);e.e.atariDiscardContinue.click();await until(()=>e.value('controller.current')==='gameboy');await flush();
  assert.equal(e.e.foundryProofOutput.children,output);assert.equal(e.instances.length,1,'switch approval never auto-plays');assert.equal(plays(e)[0].disabled,false);
});
test('stale proof and pending switch cannot enter the runtime handoff',async()=>{
  const e=await ready();candidate(e);assert.equal((await e.value('playMeasuredCartridge(candidate,{isCurrent:()=>false})')).status,'cancelled');
  edit(e,'dirty');e.machine('nes').click();assert.equal(e.e.switchDialog.open,true);assert.equal((await e.value('playMeasuredCartridge(candidate)')).status,'cancelled');assert.equal(e.instances.length,0);
});
test('a newer runtime survives an obsolete measured-start completion',async()=>{
  const e=await ready(),gate=deferred();e.ctx.startGate=gate.promise;
  e.value("const realGameBoy=adapters.gameboy;adapters.gameboy=callbacks=>{const a=realGameBoy(callbacks),start=a.start;a.start=async args=>{await startGate;await start.call(a,args);};return a;}");
  plays(e)[0].click();await until(()=>e.instances.length===1);e.e.foundryClose.click();await flush();e.machine('nes').click();respond(e.requests.at(-1),'; next source');await flush();
  e.e.startBtn.click();e.builds[0].resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});await until(()=>e.instances.length===2&&!e.value('starting'));const newest=e.instances[1];
  gate.resolve();await until(()=>!e.value('measuredPlayPending'));assert.equal(newest.stops,0);assert.equal(newest.status.state,'running');assert.equal(e.value('adapter'),newest);assert.equal(e.instances[0].status.state,'idle');
});

test('loaded status is runtime readiness, including hidden-tab pause, not a newly observed frame',async()=>{
  for(const hidden of [false,true]){
    const e=await ready();e.document.hidden=hidden;plays(e)[0].click();await until(()=>e.e.foundryProofStatus.textContent.includes('measured cartridge loaded'));
    assert.equal(e.draws.length,0,'adapter fixture has not emitted a frame');
    assert.match(e.e.foundryProofStatus.textContent,hidden?/loaded; runtime paused/:/loaded; runtime ready/);
    assert.match(e.e.status.textContent,hidden?/loaded; runtime paused/:/loaded; runtime ready/);
    assert.doesNotMatch(e.e.foundryProofStatus.textContent,/frame verified|frame displayed/);
    const a=e.instances[0];a.status.state='error';a.status.error='fixture first-frame failure';a.emitStatus();
    assert.equal(e.e.status.textContent,'fixture first-frame failure');assert.equal(e.e.focusBtn.disabled,true);
  }
});

// Deterministic doubles for the room, compiler and emulator adapter; not WASM, browser or live-account evidence.
test('Build & play previews a generated snapshot without editor or file changes; rerun, cancel, failure and return stay explicit',async()=>{
  const e=environment();respond(e.requests[0],ghostGarden);await flush();e.e.foundryToggle.click();
  const source=e.e.source.value,revision=e.value('documentRevision'),dirty=e.value('controller.dirty'),calls=()=>Array.from(e.value('roomSurfaces.calls'));
  e.value("roomSurfaces={focused:'laptop',fullWindow:true,atDesk:false,calls:[],focus(w){this.calls.push('focus:'+w);this.focused=w;if(w!=='laptop')this.fullWindow=false;},back(){this.calls.push('back');this.focused=null;},setFullWindow(v){this.calls.push('full:'+v);this.fullWindow=v;if(v)this.focused='laptop';},releaseControls(){},refresh(){},refitFrame(){},layout(){}}");
  const build=async({resolve=true}={})=>{
    const requests=e.requests.length,compiled=e.builds.length;
    e.e.foundryPlay.click();assert.equal(e.requests.length,requests+1,'sprite template is read once, locally');
    respond(e.requests.at(-1),ghostGarden);await until(()=>e.builds.length===compiled+1);
    if(resolve)e.builds.at(-1).resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});
  };
  // Changing the target never starts or switches anything. Choosing a machine is a separate explicit action.
  e.e.foundryTarget.value='nes';e.e.foundryTarget.fire('change');
  assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.instances.length,0);assert.equal(e.builds.length,0);
  assert.equal(e.e.foundryPlay.textContent,'Build & play on NES');assert.equal(e.e.foundryPlay.disabled,true);
  assert.equal(e.e.foundryPlayChoose.hidden,false);assert.equal(e.e.foundryPlayChoose.textContent,'Choose NES');
  e.e.foundryTarget.value='gameboy';e.e.foundryTarget.fire('change');assert.equal(e.e.foundryPlay.disabled,false);assert.equal(e.e.foundryPlayChoose.hidden,true);
  // First run: the generated snapshot is compiled and started; editor, storage and imports are untouched.
  await build();await until(()=>e.instances.length===1&&!e.value('starting'));
  const first=e.instances[0];
  assert.deepEqual(Array.from(first.args.program),[1,2,3]);assert.equal(e.e.source.value,source);assert.equal(e.value('documentRevision'),revision);
  assert.equal(e.value('controller.dirty'),dirty);assert.equal(e.storage.size,0);assert.equal(e.value('nativePrograms.size'),0);
  assert.equal(e.value('lastBuild.kind'),'foundry-preview');assert.equal(e.value('lastBuild.source'),null);assert.equal(e.value('buildFailure'),null);assert.equal(e.value('lastBuildError'),null);
  assert.match(e.e.foundryPlayStatus.textContent,/Started on Game Boy/);assert.deepEqual(calls(),['focus:machine']);assert.equal(e.e.foundryBack.hidden,false);
  // Unlinked origin: clearly tagged temporary design snapshot, no file path, no contradiction.
  for(const text of [e.e.liveNote.children.at(-1).textContent,e.e.status.textContent,JSON.parse(e.e.diagnostics.textContent).note]){
    assert.match(text,/temporary design snapshot, not editor source/);assert.match(text,/Neither route updates any files/);assert.doesNotMatch(text,/linked editor file/);
  }
  // Back to Create restores the previous full workspace, keeps Create open and focuses Play. The run keeps going.
  e.e.foundryBack.click();
  assert.deepEqual(calls(),['focus:machine','full:true']);assert.equal(e.e.foundryBack.hidden,true);assert.equal(e.e.foundryPanel.hidden,false);
  assert.equal(e.document.activeElement,e.e.foundryPlay);assert.equal(first.stops,0);
  // Declining replacement keeps the running program and does not move focus.
  e.setConfirm(false);await build();await until(()=>/Cancelled/.test(e.e.foundryPlayStatus.textContent));
  assert.equal(e.instances.length,1);assert.equal(first.stops,0);assert.deepEqual(calls(),['focus:machine','full:true']);
  // Cancelling during the build discards a late compile result.
  e.setConfirm(true);await build({resolve:false});assert.equal(e.e.foundryPlayCancel.hidden,false);e.e.foundryPlayCancel.click();
  e.builds.at(-1).resolve({program:new Uint8Array([9,9,9]),diagnostics:[]});await flush();await flush();
  assert.equal(e.instances.length,1);assert.equal(first.stops,0);assert.match(e.e.foundryPlayStatus.textContent,/Cancelled/);assert.equal(e.e.foundryPanel.hidden,false);
  assert.deepEqual(calls(),['focus:machine','full:true']);assert.equal(e.value('foundryPlayPending'),false);
  // Explicit rerun replaces the old run only after the new compile succeeds.
  await build();await until(()=>e.instances.length===2&&!e.value('starting'));
  const second=e.instances[1];assert.ok(first.stops>=1);assert.deepEqual(Array.from(second.args.program),[1,2,3]);
  assert.deepEqual(calls(),['focus:machine','full:true','focus:machine']);assert.equal(e.e.foundryBack.hidden,false);assert.equal(e.value('nativePrograms.size'),0);
  // A compile error leaves the current run, Create and focus alone.
  e.value("compilers.gameboy=async()=>{throw Error('fixture compile failed');}");
  const requests=e.requests.length;e.e.foundryPlay.click();respond(e.requests.at(-1),ghostGarden);assert.equal(e.requests.length,requests+1);
  await until(()=>/Not started/.test(e.e.foundryPlayStatus.textContent));
  assert.match(e.e.foundryPlayStatus.textContent,/fixture compile failed.*retry/i);assert.equal(e.instances.length,2);assert.equal(second.stops,0);
  assert.deepEqual(calls(),['focus:machine','full:true','focus:machine']);assert.equal(e.e.foundryPanel.hidden,false);assert.equal(e.e.foundryPlay.disabled,false);
  assert.equal(e.e.source.value,source);assert.equal(e.value('buildFailure'),null);assert.equal(e.storage.size,0);
  // Stopping or replacing the run hides the stale Back control.
  await e.value('stopSession()');assert.equal(e.e.foundryBack.hidden,true);
});
test('Build & play does not steal focus when the room view changes while compiling',async()=>{
  const e=environment();respond(e.requests[0],ghostGarden);await flush();e.e.foundryToggle.click();
  e.value("roomSurfaces={focused:'laptop',fullWindow:false,atDesk:false,calls:[],focus(w){this.calls.push('focus:'+w);this.focused=w;},back(){this.calls.push('back');this.focused=null;},setFullWindow(v){this.fullWindow=v;},releaseControls(){},refresh(){},refitFrame(){},layout(){}}");
  e.e.foundryPlay.click();respond(e.requests.at(-1),ghostGarden);await until(()=>e.builds.length===1);
  e.value("roomSurfaces.focused=null");
  e.builds[0].resolve({program:new Uint8Array([1,2,3]),diagnostics:[]});await until(()=>e.instances.length===1&&!e.value('starting'));await flush();
  assert.deepEqual(Array.from(e.value('roomSurfaces.calls')),[]);assert.equal(e.e.foundryBack.hidden,true);assert.equal(e.instances[0].stops,0);
});

// Linked Create source: deterministic DOM, compiler and adapter doubles; not WASM, browser or live-account evidence.
function supportedCrypto(e){
  const c=e.ctx.crypto;if(c&&typeof c.randomUUID==='function'&&typeof c.getRandomValues==='function')return;
  e.ctx.crypto={subtle:c.subtle,randomUUID:()=>crypto.randomUUID(),getRandomValues:a=>crypto.getRandomValues(a)};
}
const holds=(v,s,seen=new Set())=>{if(v===s)return true;if(!v||typeof v!=='object'||ArrayBuffer.isView(v)||seen.has(v))return false;seen.add(v);return Object.values(v).some(x=>holds(x,s,seen));};
test('World design opens a linked source file; the edited file compiles exactly and imports stay untouched',async()=>{
  const e=environment();respond(e.requests[0],ghostGarden);await flush();supportedCrypto(e);e.e.foundryToggle.click();
  const main=e.e.source.value,imports=e.value('nativePrograms.size'),requests=e.requests.length;
  e.e.worldMode.value='world';e.e.worldMode.fire('change');
  e.e.foundrySourceOpen.click();await flush();await until(()=>!e.e.foundrySourcePlay.hidden);
  assert.equal(e.requests.length,requests,'World source is generated synchronously, without a template request');
  const generated=e.e.source.value;assert.ok(generated.length>0);assert.notEqual(generated,main);
  const edited=generated+'\n; edited linked source';edit(e,edited);
  e.ctx.compiled=[];e.value("compilers.gameboy=async(...args)=>{compiled.push(args);return {program:new Uint8Array([4,5,6]),diagnostics:[]};}");
  e.e.foundrySourcePlay.click();await until(()=>e.instances.length===1&&!e.value('starting'));
  assert.equal(e.ctx.compiled.length,1);assert.ok(holds(e.ctx.compiled[0],edited),'compiler receives the exact edited linked source');
  assert.ok(!holds(e.ctx.compiled[0],main),'main source is not what was compiled');
  assert.deepEqual(Array.from(e.instances[0].args.program),[4,5,6]);
  assert.equal(e.e.source.value,edited,'run does not regenerate or overwrite the edited file');
  const linkedPath=e.value('lastBuild.foundryPreview.sourcePath');assert.equal(typeof linkedPath,'string');assert.ok(linkedPath.length>0);
  for(const text of [e.e.liveNote.children.at(-1).textContent,e.e.status.textContent,JSON.parse(e.e.diagnostics.textContent).note]){
    assert.ok(text.includes('linked editor file '+linkedPath));assert.match(text,/Neither route updates any files/);assert.doesNotMatch(text,/not editor source|not your editor source|generated snapshot/);
  }
  assert.equal(e.value('nativePrograms.size'),imports);assert.equal(e.value("nativePrograms.has('gameboy')"),false);
  assert.equal(e.requests.length,requests,'no template request at any point');
});
