import assert from 'node:assert/strict';
import test from 'node:test';
import {consoleDisassemble,consoleByteDeltas,consoleTileDeltas,consoleTilePixel} from '../src/console-inspector-core.mjs';
test('live 6502 window shows exact bytes, branch target and the unknown instruction boundary',()=>{
 const rows=consoleDisassemble('nes',0x8000,[0xa9,0x45,0x8d,0x00,0x20,0xd0,0xf9,0x12,0xea]);
 assert.deepEqual(rows.map(x=>x.text),['LDA #$45','STA $2000','BNE $8000','.DB $12 · undecoded']);
 assert.deepEqual(rows.map(x=>x.address),[0x8000,0x8002,0x8005,0x8007]);
 assert.equal(consoleDisassemble('atari',65535,[0x4c,0,0]).length,1);
});
test('SM83, Z80 and 8086 previews use CPU-specific mnemonics and lengths',()=>{
 const render=(machine,bytes)=>consoleDisassemble(machine,0x100,bytes).map(row=>row.text);
 assert.deepEqual(render('gameboy',[0x3e,5,0xea,0,0xc0,0xcb,0x37,0x18,0xfe]),['LD A,$05','LD ($C000),A','SWAP A','JR $0107']);
 assert.deepEqual(render('spectrum',[0x3e,5,0x32,0,0x40,0xc9]),['LD A,$05','LD ($4000),A','RET']);
 assert.deepEqual(render('dos',[0xb8,3,0,0xcd,0x10,0x40,0xeb,0xfe]),['MOV AX,$0003','INT $10','INC AX','JMP $0106']);
 assert.deepEqual(render('spectrum',[0xdd,0x7e,0x10,0xea]),['.DB $DD · undecoded']);
 assert.equal(consoleDisassemble('dos',0x100,[-1,2]).length,0);
});
test('snapshot deltas never mark absent bytes, and respect the console bitplane layout',()=>{
 assert.deepEqual([...consoleByteDeltas([1,0,5,-1],[1,2,0,8])],[1,2]);
 assert.equal(consoleByteDeltas(null,[5]).size,0);
 const blank=Array(32).fill(0), nes=blank.slice(), gb=blank.slice();
 nes[16]=0x80;nes[24]=0x40;gb[16]=0x80;gb[17]=0x40;
 assert.deepEqual([...consoleTileDeltas(blank,nes)],[1]);
 assert.deepEqual([...consoleTileDeltas(blank,gb)],[1]);
 for(const [tiles,isGB] of [[nes,false],[gb,true]]){
  assert.equal(consoleTilePixel(tiles,1,0,0,isGB),1);
  assert.equal(consoleTilePixel(tiles,1,0,1,isGB),2);
 }
});

test('SM83 stack offsets are signed without changing the original bytes',()=>{
 const input=[0xe8,0xff,0xf8,0x80,0xe8,0x7f,0xf8,0x00];
 const rows=consoleDisassemble('gameboy',0x100,input);
 assert.deepEqual(rows.map(row=>row.text),['ADD SP,-1','LD HL,SP-128','ADD SP,127','LD HL,SP+0']);
 assert.deepEqual(rows.flatMap(row=>row.bytes),input);
});
