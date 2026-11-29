import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';

// Real native WASM only: real ca65/ld65, real C64 debug core, real Open ROMs.
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async tool=>[tool,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+tool+'.wasm',import.meta.url)))])));
// Original synthetic program. Each loop pass changes marker RAM and the border,
// and passes two distinct breakpoint instructions (First, Second).
const source=[
 '.segment "CODE"',
 ' sei',
 ' lda #0',
 ' sta $c000',
 ' sta $c001',
 ' sta $c002',
 ' sta $c003',
 // Real audible SID setup: volume 15, voice 1 sawtooth, frequency $2000,
 // attack 0/decay 9, sustain 15/release 0, gate on. Runs before any breakpoint.
 ' lda #$0f',
 ' sta $d418',
 ' lda #$00',
 ' sta $d400',
 ' lda #$20',
 ' sta $d401',
 ' lda #$09',
 ' sta $d405',
 ' lda #$f0',
 ' sta $d406',
 ' lda #$21',
 ' sta $d404',
 'Loop:',
 ' inc $c000',
 ' inc $d020',
 'First:',
 ' inc $c001',
 ' inc $c002',
 'Second:',
 ' inc $c003',
 ' jmp Loop',
 ''].join('\n');
const {program,debugInfo}=await compileC64InWorker(source,{wasmBinary});
// debugInfo.locations rows are [address, sourceLineNumber] with one-based line numbers.
const sourceLines=source.split('\n');
const addressOf=text=>{
 const index=sourceLines.findIndex(line=>line===text);
 assert.notEqual(index,-1,'source line exists: '+text);
 const row=debugInfo.locations.find(entry=>entry[1]===index+1);
 assert.ok(row,'debug location exists for: '+text);
 assert.ok(Number.isInteger(row[0]),'address resolved for: '+text);
 return row[0];
};
const [[entry]]=debugInfo.locations;
const first=addressOf(' inc $c001'), second=addressOf(' inc $c003'), loop=addressOf(' inc $c000');
const points=[first,second], MARK=0xc000;
const readAsset=async url=>new Uint8Array(await readFile(url));
const open=()=>createC64Core(program,{debug:true,readAsset});
const strip=({handle,...rest})=>rest;
const ram=core=>core.inspect(0,65536);
const frames=(core,count,list=points)=>Array.from({length:count},()=>core.frame(1,list,MARK));
// capture/restore report a fresh reason 'inspect'; frame/initial status report 'breakpoint'.
// Everything else (registers, bytes, source location) must stay exactly equal.
const asInspect=debug=>({...debug,reason:'inspect'});
const snapshot=core=>{
 const status=core.status;
 return {...core.inspect(0,65536),status:{...status,debug:status.debug&&asInspect(status.debug)}};
};

test('synthetic program exposes distinct breakpoint addresses and a real marker change',async()=>{
 assert.equal(new Set([entry,first,second,loop]).size,4);
 const core=await open();
 try{
  assert.equal(core.status.debug.pc,entry);
  const hit=core.frame(1,points,MARK);
  assert.equal(hit.debug.pc,first);
  assert.equal(hit.debug.bytes[0],1);
  assert.equal(hit.debug.bytes[1],0);
 }finally{core.dispose();}
});

test('capturePlayState/restorePlayState reproduces an uninterrupted run from a mid-frame breakpoint',async()=>{
 const reference=await open(),core=await open();
 try{
  // Breakpoints alternate First, Second, First... so an even lead stops at Second.
  const lead=2,tail=4;
  const refLead=frames(reference,lead),coreLead=frames(core,lead);
  assert.deepEqual(coreLead,refLead);
  assert.deepEqual(coreLead.map(hit=>hit.debug.pc),[first,second]);
  assert.equal(coreLead.at(-1).debug.pc,second);
  const refAfterCapturePoint=snapshot(reference);

  const saved=await core.capturePlayState(MARK);
  assert.ok(saved.handle!==undefined&&saved.handle!==null);
  assert.equal(saved.frames,coreLead.at(-1).frames);
  assert.equal(saved.debug.reason,'inspect');
  assert.deepEqual(saved.debug,{...coreLead.at(-1).debug,reason:'inspect'});
  assert.deepEqual(saved.rgba,coreLead.at(-1).rgba);
  // Capturing does not execute anything or disturb the machine.
  assert.deepEqual(snapshot(core),refAfterCapturePoint);

  const expected=frames(reference,tail);
  assert.deepEqual(frames(core,tail),expected,'continuing after capture matches uninterrupted run');
  const refEnd=snapshot(reference);
  assert.deepEqual(snapshot(core),refEnd);

  const restored=await core.restorePlayState(saved.handle,MARK);
  assert.deepEqual(strip(restored),{frames:saved.frames,debug:{...saved.debug,reason:'inspect'},rgba:saved.rgba});
  // No extra opcode executes on restore: CPU, RAM and counters are the captured ones.
  assert.deepEqual(snapshot(core),refAfterCapturePoint);
  assert.deepEqual(frames(core,tail),expected,'continuing after restore matches uninterrupted run');
  assert.deepEqual(snapshot(core),refEnd);

  // Repeated restore of the same handle gives the same result every time.
  for(let n=0;n<2;n++){
   const again=await core.restorePlayState(saved.handle,MARK);
   assert.deepEqual(again,restored);
   assert.deepEqual(snapshot(core),refAfterCapturePoint);
   assert.deepEqual(frames(core,tail),expected);
  }
 }finally{reference.dispose();core.dispose();}
});

test('restoring the initial mid-frame breakpoint resumes like a fresh uninterrupted core',async()=>{
 const reference=await open(),core=await open();
 try{
  const initial=core.status.debug;
  assert.equal(initial.pc,entry);
  const startRam=ram(core);
  const saved=await core.capturePlayState(0x80);
  assert.equal(saved.debug.pc,entry);
  assert.equal(initial.reason,'breakpoint');
  assert.deepEqual(saved.debug,{...initial,reason:'inspect'});
  const expected=frames(reference,5);
  assert.deepEqual(frames(core,5),expected);
  const restored=await core.restorePlayState(saved.handle,0x80);
  assert.equal(restored.debug.pc,entry);
  assert.deepEqual(restored.debug,{...initial,reason:'inspect'});
  assert.deepEqual(restored.rgba,saved.rgba);
  assert.deepEqual(ram(core),startRam);
  assert.deepEqual(frames(core,5),expected);
 }finally{reference.dispose();core.dispose();}
});

test('breakpoint lists come from each frame call and restore stops at the same breakpoint only once',async()=>{
 const reference=await open(),core=await open();
 try{
  frames(reference,1);frames(core,1);            // stopped at First
  const saved=await core.capturePlayState(MARK);
  assert.equal(saved.debug.pc,first);
  const marker=core.inspect(MARK,4).ram;

  // Diverge with a different breakpoint list, then restore.
  core.frame(1,[],MARK);
  await core.restorePlayState(saved.handle,MARK);
  assert.deepEqual(core.inspect(MARK,4).ram,marker,'restore executes no instruction');

  // Same breakpoint at the current pc is skipped once, then reported again next pass.
  const path=n=>Array.from({length:n},()=>core.frame(1,points,MARK).debug.pc);
  assert.deepEqual(path(3),[second,first,second]);
  const refPath=Array.from({length:3},()=>reference.frame(1,points,MARK).debug.pc);
  assert.deepEqual(refPath,[second,first,second]);

  // Breakpoints are not stored in the handle: a different list on the same handle is honored.
  await core.restorePlayState(saved.handle,MARK);
  const only=core.frame(1,[first],MARK);
  assert.equal(only.debug.pc,first,'same pc is skipped once; next pass reports it');
  assert.equal(only.debug.bytes[1],marker[1]+1,'one full loop pass ran, not zero or two instructions');
  await core.restorePlayState(saved.handle,MARK);
  const other=core.frame(1,[loop],MARK);
  assert.equal(other.debug.pc,loop);
 }finally{reference.dispose();core.dispose();}
});

test('foreign, forged and superseded play-state handles are rejected without changing the machine',async()=>{
 const a=await open(),b=await open();
 try{
  frames(a,2);frames(b,2);
  const old=await a.capturePlayState(MARK),foreign=await b.capturePlayState(MARK);
  const current=await a.capturePlayState(MARK);
  frames(a,2);
  const before=snapshot(a);
  for(const bad of [foreign.handle,old.handle,undefined,null,0,-1,'forged',{}]){
   await assert.rejects(async()=>a.restorePlayState(bad,MARK));
   assert.deepEqual(snapshot(a),before);
  }
  const restored=await a.restorePlayState(current.handle,MARK);
  assert.deepEqual(strip(restored),{frames:current.frames,debug:asInspect(current.debug),rgba:current.rgba});
  a.dispose();
  await assert.rejects(async()=>a.restorePlayState(current.handle,MARK));
 }finally{a.dispose();b.dispose();}
});

test('audio and clock continue across completed frames after a mid-frame save, like an uninterrupted twin',async()=>{
 const twin=await open(),core=await open();
 try{
  // Both stop mid-frame at Second, with a partially rendered frame pending.
  const lead=frames(twin,2),mirror=frames(core,2);
  assert.deepEqual(mirror,lead);
  assert.equal(mirror.at(-1).debug.pc,second);
  const saved=await core.capturePlayState(MARK);
  const done=n=>Array.from({length:n},()=>core.frame(1,[],MARK));
  const twinDone=n=>Array.from({length:n},()=>twin.frame(1,[],MARK));

  // Completed frames only (no breakpoints). The twin never saved or restored.
  const expected=twinDone(4);
  for(const result of expected){
   assert.ok(result.audio?.length>0,'twin produced audio samples');
  }
  assert.ok(expected.some(result=>Array.from(result.audio).some(sample=>sample!==0)),'real SID output is not silent');
  // Clock advances by exactly one frame per call.
  assert.deepEqual(expected.map(result=>result.frames),[1,2,3,4].map(n=>expected[0].frames+n-1));
  assert.ok(expected[0].frames>lead.at(-1).frames,'clock moved past the saved frame');

  const live=done(4);
  assert.deepEqual(live,expected,'continuing after capture matches twin (audio, clock, video)');

  for(let n=0;n<2;n++){
   await core.restorePlayState(saved.handle,MARK);
   const replay=done(4);
   assert.deepEqual(replay.map(result=>result.frames),expected.map(result=>result.frames),'clock');
   assert.deepEqual(replay.map(result=>Array.from(result.audio)),expected.map(result=>Array.from(result.audio)),'audio arrays, including the pre-save partial prefix');
   assert.ok(replay.some(result=>Array.from(result.audio).some(sample=>sample!==0)),'replayed audio is not silent');
   assert.deepEqual(replay,expected);
   assert.deepEqual(snapshot(core),snapshot(twin));
  }
 }finally{twin.dispose();core.dispose();}
});
