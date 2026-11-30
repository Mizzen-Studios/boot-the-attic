import test from 'node:test';
import assert from 'node:assert/strict';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
import {createHash} from 'node:crypto';

function cartridge(bytes) {
  const rom = new Uint8Array(4096).fill(0xea);
  rom.set(bytes);
  rom.set([0x00,0xf0,0x00,0xf0,0x00,0xf0],0xffa);
  return rom;
}
const counter = cartridge([0xa9,5,0x85,0x80,0xe6,0x80,0x4c,0x06,0xf0]);

test('native breakpoint stops before fetch; step executes one opcode including an unchanged PC',()=>{
  const core = createAtari2600Core(counter, {board:'4k'});
  try {
    core.setDebugBreakpoints([0xf000]);
    const hit=core.frame().debug;
    assert.equal(hit?.reason,'breakpoint');
    assert.equal(hit.pc,0xf000);
    assert.equal(core.stepDebug().a,5);
    assert.equal(core.stepDebug().pc,0xf004);
    assert.equal(core.inspectDebug(0x80).bytes[0],5);
    assert.equal(core.stepDebug().pc,0xf006);
    assert.equal(core.inspectDebug(0x80).bytes[0],6);
    for(let n=0;n<2;n++){
      const jump=core.stepDebug();
      assert.equal(jump.reason,'step');
      assert.equal(jump.pc,0xf006);
    }
    core.setDebugBreakpoints([0xf006]);
    core.resumeDebug();
    assert.equal(core.frame().debug.pc,0xf006);
    core.resumeDebug();
    // Running past a breakpoint must execute at least one instruction before re-triggering.
    assert.equal(core.frame().debug.pc,0xf006);
  } finally {core.dispose();}
});

test('a real WSYNC bus write waits for TIA to release the CPU before INX retires',()=>{
  const core=createAtari2600Core(cartridge([0xa2,0x29,0x85,0x02,0xe8,0x4c,0x05,0xf0]),{board:'4k'});
  try {
    core.setDebugBreakpoints([0xf000]);core.frame();
    assert.equal(core.stepDebug().x,41);
    assert.equal(core.stepDebug().halted,true);
    const next=core.stepDebug();
    assert.deepEqual([next.pc,next.x,next.halted,next.reason],[0xf005,42,false,'step']);
  } finally{core.dispose();}
});

test('stopping and stepping mid-frame preserves frame accounting and video from the native board',()=>{
  // Change background, pulse VSYNC, then wait for scanlines using WSYNC.
  const rom=cartridge([0xa9,0x20,0x85,0x09,0xa9,2,0x85,0,0x85,2,0x85,2,0x85,2,0xa9,0,0x85,0,0xa2,0xff,0x85,2,0xca,0xd0,0xfb,0x4c,0,0xf0]);
  const core=createAtari2600Core(rom,{board:'4k'});
  try {
    core.setDebugBreakpoints([0xf002]);assert.equal(core.frame().debug.pc,0xf002);
    assert.equal(core.stepDebug().pc,0xf004);core.setDebugBreakpoints([]);core.resumeDebug();
    // Captured from the pre-debugger board starting at cartridge reset, no pauses.
    for(const [index,expectedScanlines] of [252,258,258].entries()){
      const frame=core.frame();
      assert.equal(frame.frames,index+1);assert.equal(frame.scanlines,expectedScanlines);
      assert.equal(createHash('sha256').update(frame.rgba).digest('hex'),'9b9f6537521bc36abd9ae334fe72f71ef7d8033fc3e960387b1d3d64f9fdda8e');
    }
  } finally{core.dispose();}
});

test('debugger bounds memory and enables basic debugging on banked games without changing gameplay',()=>{
  const core=createAtari2600Core(counter,{board:'4k'});
  const rom=new Uint8Array(8192);
  rom.set(counter,4096);
  const banked=createAtari2600Core(rom,{board:'f8'});
  try {
    assert.equal(core.debugSupported,true);
    assert.throws(()=>core.inspectDebug(0x80),/Pause/);
    assert.equal(core.pauseDebug().pc,0xf000);
    assert.throws(()=>core.inspectDebug(0xf1),/internal RAM/);
    const data=core.inspectDebug(0x80);
    data.bytes[0]^=255;
    assert.notEqual(core.inspectDebug(0x80).bytes[0],data.bytes[0]);
    assert.throws(()=>core.setDebugBreakpoints([0x80]),/cartridge/);
    // Banked carts support basic debugging, but not call-aware stepping or fetch preview.
    assert.equal(banked.debugSupported,true);
    assert.equal(banked.debugCallsSupported,false);
    assert.equal(core.debugCallsSupported,true);
    assert.equal(banked.frame().frames,1);
    const pausedPc=banked.pauseDebug().pc;
    assert.equal(banked.inspectDebug(0x80).fetchBytes,null);
    const before=banked.inspectDebug(0x80).bytes[0];
    assert.throws(()=>banked.stepOverDebug(),/unbanked/);
    assert.equal(banked.pauseDebug().pc,pausedPc);
    assert.throws(()=>banked.stepOutDebug(),/unbanked/);
    assert.equal(banked.pauseDebug().pc,pausedPc);
    assert.equal(banked.inspectDebug(0x80).bytes[0],before);
    banked.resumeDebug();
    assert.equal(banked.frame().frames,2);
  } finally{core.dispose();banked.dispose();}
});
