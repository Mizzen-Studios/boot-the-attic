// SPDX-License-Identifier: MIT
// Real vendored Atari800 WASM play-state test (Node-hosted, not browser/device acceptance).
// The program is an original synthetic fixture; no Atari ROM or game is supplied.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
import {DISK_PROBE,makeBootATR,sectorOffset,sectorPattern} from './fixtures/atari800-disk-fixtures.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const record=(start,data)=>[start&255,start>>8,(start+data.length-1)&255,(start+data.length-1)>>8,...data];
const xex=(...records)=>Uint8Array.from([255,255,...records.flat()]);
// Independently verified: waits for ANTIC VCOUNT to leave 0, increments $3000 once per
// frame, writes it to COLBK ($D01A), then waits for VCOUNT to return to 0.
const code=[0x78,0xad,0x0b,0xd4,0xf0,0xfb,0xee,0x00,0x30,0xad,0x00,0x30,0x8d,0x1a,0xd0,
  0xad,0x0b,0xd4,0xd0,0xfb,0x4c,0x01,0x20];
const program=xex(record(0x2000,code),record(0x02e0,[0,0x20]));
// Standard 90K single-density ATR: 720 x 128-byte sectors, patterned so mutation is visible.
const makeAtr=()=>{
  const data=720*128,paragraphs=data>>4,atr=new Uint8Array(16+data);
  atr.set([0x96,0x02,paragraphs&255,(paragraphs>>8)&255,128,0,paragraphs>>16]);
  for(let i=0;i<data;i++)atr[16+i]=(i*7+3)&255;
  return atr;
};

const wasmUrl=new URL('../src/vendor/atari800/atari800.wasm',import.meta.url);
const wasmBinary=await readFile(wasmUrl);
const fresh=(media,options={})=>createAtari800Machine(media,{wasmBinary,...options});
const ram=machine=>machine.inspect().memory;
const steps=(machine,count)=>{let frame;for(let i=0;i<count;i++)frame=machine.frame(1);return frame;};
const message=pattern=>({message:pattern});

test('vendor WASM URL is path-safe for Linux and Windows file URLs',()=>{
  assert.equal(wasmUrl.protocol,'file:');
  assert.ok(!wasmUrl.href.includes('\\'),'URL must not contain backslashes');
  assert.match(wasmUrl.pathname,/\/src\/vendor\/atari800\/atari800\.wasm$/);
  assert.equal(fileURLToPath(wasmUrl),fileURLToPath(pathToFileURL(fileURLToPath(wasmUrl))));
  const windows=new URL('file:///C:/Users/tester/Boot%20the%20Attic/vintage-workbench-ui/src/vendor/atari800/atari800.wasm');
  assert.equal(fileURLToPath(windows,{windows:true}),
    'C:\\Users\\tester\\Boot the Attic\\vintage-workbench-ui\\src\\vendor\\atari800\\atari800.wasm');
  const posix=new URL('file:///home/tester/Boot%20the%20Attic/vintage-workbench-ui/src/vendor/atari800/atari800.wasm');
  assert.equal(fileURLToPath(posix,{windows:false}),
    '/home/tester/Boot the Attic/vintage-workbench-ui/src/vendor/atari800/atari800.wasm');
  assert.equal(pathToFileURL('C:\\Users\\tester\\a b\\x.wasm',{windows:true}).href,'file:///C:/Users/tester/a%20b/x.wasm');
  assert.equal(pathToFileURL('/home/tester/a b/x.wasm',{windows:false}).href,'file:///home/tester/a%20b/x.wasm');
});

test('native play state captures, restores exactly, repeats, and continues identically',async()=>{
  const machine=await fresh(program);
  try {
    assert.equal(machine.playStateSupported,true);
    const start=ram(machine)[0x3000];
    const captureFrame=steps(machine,2);
    const handle=machine.capturePlayState();
    assert.ok(Object.isFrozen(handle));
    assert.deepEqual(Object.keys(handle),[]);
    const savedFrames=captureFrame.frames,savedRam=ram(machine),savedRgba=hash(captureFrame.rgba);
    assert.notEqual(savedRam[0x3000],start,'program advanced before capture');

    const later=steps(machine,3);
    const laterRam=ram(machine),laterHash=hash(later.rgba);
    assert.notEqual(laterRam[0x3000],savedRam[0x3000],'RAM $3000 changed after capture');
    assert.notEqual(laterHash,savedRgba,'RGBA changed after capture');
    assert.equal(later.frames,savedFrames+3);

    const restored=machine.restorePlayState(handle);
    assert.equal(restored.frames,savedFrames);
    assert.equal(hash(restored.rgba),savedRgba,'restored pixels equal captured pixels');
    assert.deepEqual(ram(machine),savedRam,'restored RAM equals captured RAM');
    assert.equal(machine.inspect().frames,savedFrames);
    assert.ok(!('audio' in restored)||restored.audio.length===0,'restore must not replay audio');

    const again=steps(machine,3);
    assert.equal(hash(again.rgba),laterHash,'continuation pixels match first run');
    assert.deepEqual(ram(machine),laterRam,'continuation RAM matches first run');
    assert.equal(again.frames,later.frames);

    // Repeated restore of the same handle stays valid and exact.
    for(let i=0;i<2;i++) {
      const repeat=machine.restorePlayState(handle);
      assert.equal(repeat.frames,savedFrames);
      assert.equal(hash(repeat.rgba),savedRgba);
      assert.deepEqual(ram(machine),savedRam);
      assert.equal(hash(steps(machine,3).rgba),laterHash);
    }
  }finally {machine.dispose();}
});

test('stale and foreign handles are rejected without disturbing the live slot',async()=>{
  const a=await fresh(program),b=await fresh(program);
  try {
    steps(a,2);steps(b,2);
    const old=a.capturePlayState();
    steps(a,1);
    const latest=a.capturePlayState();
    assert.notEqual(old,latest);
    const savedRam=ram(a),savedFrames=a.inspect().frames;
    steps(a,3);
    assert.throws(()=>a.restorePlayState(old),message(/no longer available/));
    // A rejected stale restore must not have touched machine state.
    assert.notDeepEqual(ram(a),savedRam);
    const foreign=b.capturePlayState();
    for(const bad of [foreign,{},Object.freeze(Object.create(null)),null,undefined,'handle',1])
      assert.throws(()=>a.restorePlayState(bad),message(/no longer available/));
    assert.equal(a.restorePlayState(latest).frames,savedFrames);
    assert.deepEqual(ram(a),savedRam);
    // Foreign handle still belongs to its own machine and a's attempts did not consume it.
    assert.doesNotThrow(()=>b.restorePlayState(foreign));
    assert.throws(()=>b.restorePlayState(latest),message(/no longer available/));
  }finally {a.dispose();b.dispose();}
});

test('BASIC-only and reset machines refuse play state',async()=>{
  const basic=await fresh(undefined,{inputMode:'keyboard'});
  try {
    assert.equal(basic.playStateSupported,false);
    assert.throws(()=>basic.capturePlayState(),message(/not supported/));
    assert.throws(()=>basic.restorePlayState({}),message(/not supported/));
  }finally {basic.dispose();}

  const machine=await fresh(program);
  try {
    steps(machine,2);
    const handle=machine.capturePlayState();
    steps(machine,1);
    machine.warmReset();
    // Reset permanently ends play-state eligibility until an entirely new XEX run.
    assert.equal(machine.playStateSupported,false);
    const unsupported=message(/^Atari800 play state is not supported for this machine\.$/);
    assert.throws(()=>machine.restorePlayState(handle),unsupported);
    steps(machine,1);
    assert.throws(()=>machine.capturePlayState(),unsupported);
    assert.throws(()=>machine.restorePlayState(handle),unsupported);
  }finally {machine.dispose();}
});

test('disposed machine refuses play state operations',async()=>{
  const machine=await fresh(program);
  steps(machine,2);const handle=machine.capturePlayState();
  machine.dispose();
  assert.equal(machine.playStateSupported,false);
  assert.throws(()=>machine.capturePlayState(),message(/disposed/));
  assert.throws(()=>machine.restorePlayState(handle),message(/disposed/));
});

const invalidHandle=message(/not supported|no longer available/);
// Steps until native eligibility; fails if not reached within the bound.
const untilEligible=(machine,limit)=>{
  let used=0;
  while(!machine.playStateSupported&&used<limit){machine.frame(1);used++;}
  assert.equal(machine.playStateSupported,true,`native eligibility within ${limit} frames`);
  return used;
};

test('valid ATR attach invalidates the old handle; a new checkpoint works once natively eligible',async()=>{
  const atr=makeAtr(),originalHash=hash(atr);
  const machine=await fresh(program);
  try {
    steps(machine,2);
    const handle=machine.capturePlayState();
    steps(machine,1);
    assert.equal(machine.playStateSupported,true);

    const mounted=machine.mountDisk(atr,{writable:false,boot:false});
    assert.equal(hash(atr),originalHash,'caller ATR bytes untouched by mount');
    assert.equal(mounted.byteLength,atr.length);
    assert.equal(hash(mounted.bytes),originalHash,'mounted disk bytes equal original');

    // The previous handle is dead whether or not the new mount is already eligible.
    assert.throws(()=>machine.restorePlayState(handle),invalidHandle);
    // Native readiness decides when a post-start mount may checkpoint again.
    untilEligible(machine,300);
    assert.throws(()=>machine.restorePlayState(handle),message(/no longer available/));

    const next=machine.capturePlayState();
    assert.notEqual(next,handle);
    const savedFrames=machine.inspect().frames,savedRam=ram(machine);
    steps(machine,3);
    const restored=machine.restorePlayState(next);
    assert.equal(restored.frames,savedFrames);
    assert.deepEqual(ram(machine),savedRam);
    assert.throws(()=>machine.restorePlayState(handle),message(/no longer available/));

    const after=machine.captureDisk();
    assert.equal(after.writable,false);
    assert.equal(hash(after.bytes),originalHash,'checkpoint attempts did not alter disk');
    assert.equal(hash(atr),originalHash);

    // Eject also leaves neither handle usable.
    machine.ejectDisk();
    assert.throws(()=>machine.restorePlayState(next),invalidHandle);
    assert.throws(()=>machine.restorePlayState(handle),invalidHandle);
  }finally {machine.dispose();}
});

// Real emulated boot of the original fixture: joystick left makes the 6502 write sector 4.
const bootDisk=(atr,writable,extra={})=>createAtari800Machine(atr,
  {filename:'PROBE.ATR',diskWritable:writable,basicEnabled:false,wasmBinary,...extra});
const SECTOR4=sectorOffset({sector:DISK_PROBE.sector});
const pressLeft=machine=>{
  assert.equal(machine.key('ArrowLeft',true),true);
  steps(machine,12);
  assert.equal(machine.key('ArrowLeft',false),true);
  // Release and settle so the write or refusal completes identically on each run.
  return steps(machine,30);
};

for(const writable of [true,false]) {
  test(`booted ATR (${writable?'writable':'read-only'}) checkpoints natively and repeats exactly`,async()=>{
    const atr=makeBootATR(),originalHash=hash(atr);
    const machine=await bootDisk(atr,writable);
    try {
      untilEligible(machine,80);
      assert.equal(machine.captureDisk().writable,writable);
      const handle=machine.capturePlayState();

      const firstFrame=pressLeft(machine),first=machine.captureDisk();
      assert.equal(first.writable,writable);
      const firstSector=first.bytes.slice(SECTOR4,SECTOR4+128);
      if(writable) {
        assert.deepEqual(firstSector,sectorPattern(128),'emulated 6502 wrote sector 4');
        assert.notEqual(hash(first.bytes),originalHash);
      }else {
        assert.equal(hash(first.bytes),originalHash,'read-only disk unchanged');
      }
      assert.equal(hash(atr),originalHash,'caller ATR bytes untouched');

      machine.restorePlayState(handle);
      const secondFrame=pressLeft(machine),second=machine.captureDisk();
      assert.equal(second.writable,writable);
      assert.deepEqual(second.bytes,first.bytes,'disk bytes repeat exactly');
      assert.deepEqual(secondFrame.rgba,firstFrame.rgba,'pixels repeat exactly');
    }finally {machine.dispose();}
  });
}

test('write-protected ATR never changes, with or without a writable request',async()=>{
  for(const writable of [false,true]) {
    const atr=makeBootATR({writeProtected:true}),originalHash=hash(atr);
    let machine;
    try {machine=await bootDisk(atr,writable);}
    catch(error) {
      // Refusing the writable request outright is also acceptable.
      assert.ok(writable,'a read-only mount of a protected image must boot');
      assert.equal(hash(atr),originalHash);continue;
    }
    try {
      untilEligible(machine,80);
      const handle=machine.capturePlayState();
      pressLeft(machine);
      const disk=machine.captureDisk();
      assert.equal(disk.writable,false,'protected image is not writable');
      assert.equal(hash(disk.bytes),originalHash,'protected disk bytes unchanged');
      machine.restorePlayState(handle);
      assert.equal(hash(machine.captureDisk().bytes),originalHash);
      assert.equal(hash(atr),originalHash);
    }finally {machine.dispose();}
  }
});

test('BASIC-enabled ATR boot latches play state after 180 frames and restores exactly',async()=>{
  const atr=makeBootATR(),originalHash=hash(atr);
  const machine=await bootDisk(atr,true,{basicEnabled:true});
  const total=()=>{const {frames,startupFrames}=machine.inspect();return frames+startupFrames;};
  try {
    // Not eligible immediately, and never before 180 emulated frames in total.
    assert.equal(machine.playStateSupported,false);
    assert.throws(()=>machine.capturePlayState(),message(/not supported/));
    assert.throws(()=>machine.restorePlayState({}),message(/not supported/));
    let guard=0;
    while(!machine.playStateSupported&&guard++<600) {
      assert.ok(total()<180,'not eligible before 180 frames');
      machine.frame(1);
    }
    assert.equal(machine.playStateSupported,true,'BASIC-enabled boot latches eligibility');
    assert.ok(total()>=180,`eligible only at or after 180 frames (got ${total()})`);

    // The latch holds on later frames.
    steps(machine,2);
    assert.equal(machine.playStateSupported,true,'eligibility stays latched');

    const handle=machine.capturePlayState();
    const savedFrames=machine.inspect().frames,savedRam=ram(machine);
    const savedDisk=machine.captureDisk();
    const first=steps(machine,3),firstRam=ram(machine);

    const restored=machine.restorePlayState(handle);
    assert.equal(restored.frames,savedFrames);
    assert.deepEqual(ram(machine),savedRam,'restored RAM equals captured RAM');
    assert.equal(hash(machine.captureDisk().bytes),hash(savedDisk.bytes),'D1 bytes restored');
    assert.equal(machine.playStateSupported,true);

    const second=steps(machine,3);
    assert.equal(second.frames,first.frames);
    assert.equal(hash(second.rgba),hash(first.rgba),'continuation pixels match first run');
    assert.deepEqual(ram(machine),firstRam,'continuation RAM matches first run');
    assert.equal(hash(atr),originalHash,'caller ATR bytes untouched');
  }finally {machine.dispose();}
});
