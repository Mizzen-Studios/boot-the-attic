import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import NES from '../src/vendor/jsnes/src/nes.js';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';
import {createNesInstructionRunner,nesOpcodeAddress} from '../src/emulators/nes-instruction-runner.mjs';

const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async n=>[n,await readFile(new URL('../src/vendor/cc65/'+n+'.wasm',import.meta.url))])));
const source=await readFile(new URL('../src/examples/lantern-patrol.asm',import.meta.url),'utf8');
const {program}=await compileInWorker(source,{wasmBinary});
const hash=x=>createHash('sha256').update(Buffer.from(Uint32Array.from(x).buffer)).digest('hex');
function create(){
  let frame=null,audio=0;
  const core=new NES({sampleRate:48000,onFrame:value=>{frame=hash(value);},onAudioSample:()=>audio++});
  core.loadROM(program);
  return {core,result:()=>[frame,audio,nesOpcodeAddress(core.cpu),core.cpu._cpuCycleBase,core.ppu.scanline,core.ppu.curX]};
}

test('instrumented frames match pinned JSNES pixels, audio counts and CPU/PPU position',()=>{
 const baseline=create(),debug=create(),runner=createNesInstructionRunner(debug.core);
 for(let i=0;i<12;i++){
  baseline.core.frame();const stop=runner.run('frame');
  assert.equal(stop.reason,'frame');assert.equal(stop.frames,i+1);
  assert.deepEqual(debug.result(),baseline.result());
 }
});
test('real NES halts on an opcode address and one step preserves eventual frame output',()=>{
 const baseline=create(),debug=create(),runner=createNesInstructionRunner(debug.core);
 baseline.core.frame();runner.run('frame');assert.deepEqual(debug.result(),baseline.result());
 const pc=nesOpcodeAddress(debug.core.cpu);
 const halt=runner.run('frame',new Set([pc]));
 assert.equal(halt.reason,'breakpoint');assert.equal(halt.pc,pc);assert.equal(halt.instructions,0);
 const step=runner.run('step');
 assert.equal(step.reason,'step');assert.equal(step.instructions,1);
 const stop=runner.run('frame');
 assert.equal(stop.frames,2);baseline.core.frame();
 assert.deepEqual(debug.result(),baseline.result());
});
test('resuming a breakpoint does not immediately stop at the same pre-instruction PC',()=>{
 const debug=create(),runner=createNesInstructionRunner(debug.core);
 runner.run('frame');const pc=nesOpcodeAddress(debug.core.cpu);
 assert.equal(runner.run('frame',new Set([pc])).reason,'breakpoint');
 assert.ok(runner.run('frame',new Set([pc])).instructions>0);
});

test('immediate NMI services the vector without counting it as an instruction',()=>{
 const {core}=create(), runner=createNesInstructionRunner(core);
 runner.run('frame');
 const vector=core.cpu.mem[0xfffa]|(core.cpu.mem[0xfffb]<<8);
 core.cpu.nmiImmediate=true;
 const stop=runner.run('frame',new Set([vector]));
 assert.equal(stop.reason,'breakpoint');
 assert.equal(stop.instructions,0);
 assert.equal(stop.pc,vector);
 const step=runner.run('step');
 assert.equal(step.instructions,1);
});

test('IRQ redirection lands on a handler breakpoint before its first instruction',()=>{
 const {core}=create(),runner=createNesInstructionRunner(core);runner.run('frame');
 const cpu=core.cpu;cpu.F_INTERRUPT=0;cpu.irqType=0;cpu.irqRequested=true;
 const vector=cpu.mem[0xfffe]|(cpu.mem[0xffff]<<8);
 const stop=runner.run('frame',new Set([vector]));
 assert.equal(stop.reason,'breakpoint');assert.equal(stop.pc,vector);assert.equal(stop.instructions,0);
 assert.equal(runner.run('step').instructions,1);
});

test('the real linked debug map binds a relocated JSR and rejects non-instruction lines',async()=>{
 const {createNesDebugSourceMap,resolveNesBreakpoints}=await import('../src/live-nes-debug.mjs');
 const result=await compileInWorker(source,{wasmBinary});
 const lineMap=source.split('\n').map((_,i)=>({fileId:'foo',path:'SRC/TEST.ASM',line:i+1}));
 const map=createNesDebugSourceMap({...result,source,lineMap});
 const [pc,loc]=[...map].find(([,at])=>/^jsr\s/i.test(at.source));
 assert.equal(result.program[16+pc-0x8000],0x20);
 assert.deepEqual(resolveNesBreakpoints('src/test.asm:'+loc.line+', 8000',map),[pc,0x8000]);
 assert.throws(()=>resolveNesBreakpoints('src/test.asm:1',map),/No instruction/);
 assert.throws(()=>resolveNesBreakpoints('src/test.asm:'+loc.line,new Map()),/No instruction/);
});
