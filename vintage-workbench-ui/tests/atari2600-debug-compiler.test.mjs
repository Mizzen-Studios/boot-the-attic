import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileAtari2600InWorker, ATARI2600_CONFIG} from '../src/compilers/atari2600-compiler-core.mjs';
import {createCc65Runner} from '../src/compilers/cc65-wasi.mjs';

test('real ca65 debug spans exclude data directives and preserve cartridge bytes',async()=>{
  const source='.segment "CODE"\nReset: lda #5\n sta $80\nloop: jmp loop\n .byte $ea\n.segment "VECTORS"\n .word Reset, Reset, Reset\n';
  const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[
    name,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+name+'.wasm',import.meta.url)))
  ])));
  const run=createCc65Runner({wasmBinary,diagnostics:[]});
  const object=(await run('ca65',['--cpu','6502','-o','main.o','main.asm'],{'main.asm':source})).getFile('main.o').getBytes();
  const baseline=(await run('ld65',['-C','atari2600.cfg','-o','program.a26','-m','program.map','main.o'],{'main.o':object,'atari2600.cfg':ATARI2600_CONFIG})).getFile('program.a26').getBytes();
  const built=await compileAtari2600InWorker(source,{wasmBinary});
  assert.deepEqual(built.program,new Uint8Array(baseline));
  assert.deepEqual(built.debugInfo,{format:'ld65-a26-lines-v1',locations:[[0xf000,2],[0xf002,3],[0xf004,4]]});
});
