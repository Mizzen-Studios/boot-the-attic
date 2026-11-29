import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
import {makeSpectrumSNA} from '../src/emulators/spectrum-format.mjs';

// ROM-free 48K SNA, code at $8000: LD A,$10; OUT ($FE),A; NOP; JR -3
const BEEP=new Uint8Array([0x3e,0x10,0xd3,0xfe,0x00,0x18,0xfd]);
// LD A,$FF; LD ($4000),A; LD A,$87 (FLASH, white ink on black); LD ($5800),A; JR $
const FLASH=new Uint8Array([0x3e,0xff,0x32,0x00,0x40,0x3e,0x87,0x32,0x00,0x58,0x18,0xfe]);

const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const shot=(core,frame)=>({
 rgba:Buffer.from(bytes(frame.rgba)),
 audio:Buffer.from(bytes(frame.audio)),
 audioLength:frame.audio.length,
 inspect:snapshot(core),
});
// A frame interrupted by a breakpoint is incomplete: rgba must be null, so the
// strict full-image `shot` helper does not apply. Compare debug state and PCM instead.
const bpShot=(core,frame)=>{
 assert.equal(frame.rgba,null,'breakpoint frame is incomplete and must not carry an image');
 return {
  reason:frame.debug.reason,
  pc:frame.debug.pc,
  audio:Buffer.from(bytes(frame.audio)),
  inspect:snapshot(core),
 };
};
function snapshot(core){
 const s=core.inspect();
 return {memory:Buffer.from(bytes(s.memory)),state:JSON.parse(JSON.stringify(s.state)),totalTstates:s.totalTstates};
}
function stepped(sna,n=2){
 const core=createSpectrumCore(sna);
 let d;for(let i=0;i<n;i++)d=core.debug('step').debug;
 return {core,debug:d};
}
function rejects(core,handle){
 let result;
 try{result=core.restoreState(handle);}catch{result='threw';}
 assert.notEqual(result,true);
}

test('capture/restore returns exact native state, frame pixels and PCM; repeatable',()=>{
 const a=stepped(makeSpectrumSNA(BEEP)),b=stepped(makeSpectrumSNA(BEEP));
 try{
  assert.equal(a.debug.pc,0x8004);
  assert.equal(snapshot(a.core).totalTstates,18);
  const handle=a.core.captureState();
  const before=snapshot(a.core);
  const refFrame=b.core.frame(1);
  const ref=shot(b.core,refFrame);
  assert.ok(Math.abs(ref.audioLength-880)<=2,`PCM length ${ref.audioLength}`);
  assert.equal(refFrame.audio.length,ref.audioLength);
  refFrame.audio.forEach((s,i)=>assert.ok(Math.abs(s-0.2)<0.01,`sample ${i} is ${s}, expected about 0.2`));
  const ref2=shot(b.core,b.core.frame(1));

  const advanced=shot(a.core,a.core.frame(1));
  assert.deepEqual(advanced.inspect,ref.inspect);
  assert.notDeepEqual(snapshot(a.core),before);
  for(let round=0;round<3;round++){
   assert.equal(a.core.restoreState(handle),true);
   assert.deepEqual(snapshot(a.core),before);
   assert.equal(a.core.debug('inspect',0x8000).debug.pc,0x8004);
   const again=shot(a.core,a.core.frame(1));
   assert.equal(again.audioLength,ref.audioLength);
   assert.ok(again.audio.equals(ref.audio));
   assert.ok(again.rgba.equals(ref.rgba));
   assert.deepEqual(again.inspect,ref.inspect);
   const next=shot(a.core,a.core.frame(1));
   assert.ok(next.rgba.equals(ref2.rgba));
   assert.ok(next.audio.equals(ref2.audio));
   assert.deepEqual(next.inspect,ref2.inspect);
  }
 }finally{a.core.dispose();b.core.dispose();}
});

test('FLASH crossing frame 16 rewinds and resumes identically to an untouched twin',()=>{
 const sna=makeSpectrumSNA(FLASH);
 const a=createSpectrumCore(sna),b=createSpectrumCore(sna);
 try{
  let last;
  for(let i=0;i<15;i++){last=shot(a,a.frame(1));b.frame(1);}
  const handle=a.captureState();
  const before=snapshot(a);
  const f16=shot(a,a.frame(1)),f17=shot(a,a.frame(1));
  assert.ok(!f16.rgba.equals(last.rgba),'FLASH phase must change at frame 16');
  const t16=shot(b,b.frame(1)),t17=shot(b,b.frame(1));
  assert.ok(t16.rgba.equals(f16.rgba));assert.deepEqual(t17.inspect,f17.inspect);

  assert.equal(a.restoreState(handle),true);
  assert.deepEqual(snapshot(a),before);
  const r16=shot(a,a.frame(1)),r17=shot(a,a.frame(1));
  for(const [x,y] of [[r16,t16],[r17,t17]]){
   assert.ok(x.rgba.equals(y.rgba));assert.ok(x.audio.equals(y.audio));assert.deepEqual(x.inspect,y.inspect);
  }
 }finally{a.dispose();b.dispose();}
});

test('prepared breakpoint skips the already-hit instruction once, and restore preserves that exactly',()=>{
 const sna=makeSpectrumSNA(BEEP);
 const a=createSpectrumCore(sna),twin=createSpectrumCore(sna);
 const BP=[0x8004];
 try{
  const hitA=a.frame(1,BP),hitT=twin.frame(1,BP);
  for(const h of [hitA,hitT]){
   assert.equal(h.debug.reason,'breakpoint');
   assert.equal(h.debug.pc,0x8004);
  }
  const atHit=snapshot(a);
  assert.deepEqual(atHit,snapshot(twin));
  const handle=a.captureState();

  // Resuming at the same breakpoint must execute it once, not stop in place.
  const nextT=bpShot(twin,twin.frame(1,BP));
  assert.equal(twin.inspect().totalTstates>atHit.totalTstates,true,'breakpoint must be skipped once');
  assert.equal(nextT.reason,'breakpoint');
  assert.equal(nextT.pc,0x8004);
  assert.equal(nextT.inspect.state.pc,0x8004);

  for(let round=0;round<3;round++){
   const nextA=bpShot(a,a.frame(1,BP));
   assert.equal(nextA.reason,nextT.reason);
   assert.equal(nextA.pc,nextT.pc);
   assert.ok(nextA.audio.equals(nextT.audio));
   assert.deepEqual(nextA.inspect,nextT.inspect);
   // Rewind to the breakpoint hit; the pending skip must come back with it.
   assert.equal(a.restoreState(handle),true);
   assert.deepEqual(snapshot(a),atHit);
  }
 }finally{a.dispose();twin.dispose();}
});

test('other-core and forged handles are rejected without mutating the core',()=>{
 const a=stepped(makeSpectrumSNA(BEEP)),b=stepped(makeSpectrumSNA(BEEP)),twin=stepped(makeSpectrumSNA(BEEP));
 try{
  const own=a.core.captureState();
  const foreign=b.core.captureState();
  a.core.frame(1);b.core.frame(1);twin.core.frame(1);
  const before=snapshot(a.core);
  const forged=[undefined,null,0,'handle',{},[],Object.freeze({}),Object.create(Object.getPrototypeOf(own)),
   Object.assign(Object.create(null),own)];
  try{forged.push(structuredClone(own));}catch{}
  try{forged.push(JSON.parse(JSON.stringify(own)));}catch{}
  for(const h of [foreign,...forged]){
   rejects(a.core,h);
   assert.deepEqual(snapshot(a.core),before);
  }
  const next=shot(a.core,a.core.frame(1)),ref=shot(twin.core,twin.core.frame(1));
  assert.ok(next.rgba.equals(ref.rgba));assert.ok(next.audio.equals(ref.audio));assert.deepEqual(next.inspect,ref.inspect);
  // the genuine handle still works after the rejected attempts
  assert.equal(a.core.restoreState(own),true);
  assert.equal(a.core.debug('inspect',0x8000).debug.pc,0x8004);
 }finally{a.core.dispose();b.core.dispose();twin.core.dispose();}
});
