import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileC64InWorker,C64_CONFIG,C64_STARTUP_SOURCE,C64_PRG_PREFIX} from '../src/compilers/c64-compiler-core.mjs';
import {createCc65Runner} from '../src/compilers/cc65-wasi.mjs';

test('the pinned assembler exposes exact C64 instruction addresses without changing the PRG',async()=>{
 const source='.segment "CODE"\nStart: LDA #5\n STA $C001\nLoop: JMP Loop\n .byte $ea\n';
 const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async tool=>[
  tool,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+tool+'.wasm',import.meta.url)))
 ])));
 const run=createCc65Runner({wasmBinary,diagnostics:[]});
 const assemble=async (basename,text)=>(await run('ca65',['--cpu','6502','-o',basename+'.o',basename+'.asm'],{[basename+'.asm']:text})).getFile(basename+'.o').getBytes();
 const startup=await assemble('startup',C64_STARTUP_SOURCE), program=await assemble('main',source);
 const baseline=(await run('ld65',['-C','c64.cfg','-o','program.prg','-m','program.map','startup.o','main.o'],{'startup.o':startup,'main.o':program,'c64.cfg':C64_CONFIG})).getFile('program.prg').getBytes();
 const result=await compileC64InWorker(source,{wasmBinary});
 assert.deepEqual(result.program,new Uint8Array(baseline));
 assert.deepEqual([...result.program.slice(0,14)],[...C64_PRG_PREFIX]);
 assert.deepEqual(result.debugInfo,{format:'ld65-prg-c64-lines-v1',locations:[[0x080d,2,2],[0x080f,3,3],[0x0812,4,3]]});
});
