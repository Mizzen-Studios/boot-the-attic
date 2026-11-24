import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSpectrumCore as debugged} from '../src/emulators/spectrum-core.mjs';
import {makeSpectrumSNA,spectrumChangedCells,drawSpectrumScreen,spectrumBitmapOffset} from '../src/emulators/spectrum-format.mjs';

// Captured with the original non-debug 48K core; covers video, PCM,
// full RAM, CPU registers and total T-states at each frame boundary.
function digest(core,frame) {
 const state=core.inspect();
 return createHash('sha256').update(frame.rgba).update(Buffer.from(frame.audio.buffer))
  .update(state.memory).update(JSON.stringify(state.state)).update(String(state.totalTstates)).digest('hex');
}
const romless=makeSpectrumSNA(new Uint8Array([0xf3,0x3e,5,0x3c,0x32,0,0x40,0xd3,0xfe,0xc3,1,0x80]));
test('actual Z80 breakpoint, step, and resume preserve CPU, ULA and beeper output',()=>{
 const b=debugged(romless);
 try{
  const hit=b.frame(1,[0x8001]);
  assert.equal(hit.debug.reason,'breakpoint');assert.equal(hit.debug.atInstruction,true);assert.equal(hit.debug.pc,0x8001);assert.notEqual(hit.debug.a,5);
  assert.equal(b.debug('step').debug.a,5);
  assert.equal(b.debug('step').debug.a,6);
  assert.equal(b.debug('step').debug.ram[0],6);
  const baseline=[
   'dffa7ebe2b2457b339b3e4fee25f6d0bf550174172db655697a42bea2e9d2966',
   '135638696e128dec77fdb6b59a870f815501e6f7fbeb87661e57f0aa61cba2a2',
   'c8765dde4dce08e104d911381c1bd3e3e23d4e1c1f062766cd88bfc7777ef372',
   '91258ea30b5eb6ff6b30e03bf6fde52de73ea4349ac3b8fdd11009a0e8c561b2',
  ];
  for(const expected of baseline)assert.equal(digest(b,b.frame(1)),expected);
 }finally{b.dispose();}
});
test('step on a halted CPU reports halted, not a fake retired instruction',()=>{
 const b=debugged(makeSpectrumSNA(new Uint8Array([0xf3,0x76,0x3c])));
 try {
  b.debug('step');const x=b.debug('step');assert.equal(x.debug.pc,0x8002);
  assert.equal(x.debug.reason,'step');assert.equal(x.debug.atInstruction,false);
  const y=b.debug('step');assert.equal(y.debug.reason,'halted');assert.equal(y.debug.pc,x.debug.pc);
  assert.equal(y.debug.a,x.debug.a);assert.equal(y.debug.atInstruction,false);
  const read=b.debug('inspect',0x4001).debug;
  assert.equal(read.reason,'paused');assert.equal(read.atInstruction,false);assert.equal(read.pc,x.debug.pc);assert.equal(read.a,x.debug.a);
 }finally{b.dispose();}
});

test('INT redirects breakpoint to handler and preserves pending interrupt cycles on resume',()=>{
 const input=makeSpectrumSNA(new Uint8Array([0xc3,0,0x80]));
 input[19]=4; // IFF1/2 enabled; first T-state of 48K interrupt window
 const rom=new Uint8Array(16384);rom.set([0x3e,0x22,0xed,0x4d],0x38); // LD A,$22; RETI
 const b=debugged(input,{rom});
 try{
  const hit=b.frame(1,[0x38]);
  assert.equal(hit.debug.reason,'breakpoint');assert.equal(hit.debug.pc,0x38);
  assert.notEqual(hit.debug.a,0x22);
  assert.equal(b.debug('step').debug.a,0x22);
  assert.equal(digest(b,b.frame(1)),'b3a2213b858aa0b4afd0c62b5b5cfa9681d8de03f69809069a5b824d7e603359');
 }finally{b.dispose();}
});

test('real Z80 screen writes change exact bitmap and attribute cells without side effects on inspect',()=>{
 const code=Uint8Array.from([0x3e,2,0x32,0,0x58,0x3e,0x80,0x32,0,0x41,0x3e,0x20,0x32,0x21,0x58,0xc3,0x0f,0x80]);
 const core=debugged(makeSpectrumSNA(code));
 try{
  core.debug('step');const baseline=core.debug('step').debug;
  core.debug('step');const bitmap=core.debug('step').debug;
  core.debug('step');const attribute=core.debug('step').debug;
  assert.equal(bitmap.screenBytes.length,6912);
  assert.deepEqual([...spectrumChangedCells(baseline.screenBytes,bitmap.screenBytes)],[0]);
  assert.deepEqual([...spectrumChangedCells(bitmap.screenBytes,attribute.screenBytes)],[33]);
  const before=core.inspect().totalTstates,inspected=core.debug('inspect',0x4100).debug;
  assert.equal(inspected.ram[0],128);assert.equal(core.inspect().totalTstates,before);
  assert.equal(spectrumChangedCells(attribute.screenBytes,inspected.screenBytes).size,0);
  const rgba=new Uint8ClampedArray(256*192*4);
  drawSpectrumScreen(attribute.screenBytes,attribute.screenFlash,rgba);
  const pixel=(x,y)=>Array.from(rgba.slice((y*256+x)*4,(y*256+x)*4+4));
  assert.deepEqual(pixel(0,1),[205,0,0,255]);assert.deepEqual(pixel(8,8),[0,205,0,255]);
  assert.equal(new Set(Array.from({length:6144},(_,i)=>spectrumBitmapOffset(i>>5,i%32))).size,6144);
 }finally{core.dispose();}
});
