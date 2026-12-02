import assert from 'node:assert/strict';
import test from 'node:test';
import {consoleDisassemble,consoleByteDeltas,consoleTileDeltas,consoleTilePixel,c64TextCell,c64TextChangedCells,drawC64Text,dosTextCell,dosTextChangedCells} from '../src/console-inspector-core.mjs';
const dosPacket=(over={})=>{
 const cells=new Uint8Array(4000);
 cells.set([0x42,0x4f],0);
 cells.set([0x43,0x1e],160);
 cells.set([0x41,0x17],320);
 return {cols:80,rows:25,start:0x1000,stride:164,split:2,cells,...over};
};
test('DOS text cell maps logical indices to offsets, including rows past the split',()=>{
 const packet=dosPacket();
 const first=dosTextCell(packet,0);
 assert.equal(first.offset,0x1000);
 assert.equal(first.code,0x42);
 assert.equal(first.attribute,0x4f);
 assert.equal(first.character,'B');
 const second=dosTextCell(packet,80);
 assert.equal(second.offset,0x10a4);
 assert.equal(second.code,0x43);
 assert.equal(second.attribute,0x1e);
 assert.equal(second.character,'C');
 const split=dosTextCell(packet,160);
 assert.equal(split.offset,0x0000);
 assert.equal(split.code,0x41);
 assert.equal(split.attribute,0x17);
 assert.equal(split.character,'A');
 assert.equal(dosTextCell(packet,-1),null);
 assert.equal(dosTextCell(packet,2000),null);
});
test('DOS text cell rejects invalid packets',()=>{
 assert.equal(dosTextCell(dosPacket({cells:new Uint8Array(3999)}),0),null);
 assert.equal(dosTextCell(dosPacket({start:0x1001}),0),null);
});
test('DOS text cell shows a placeholder for non-ASCII codes and keeps the exact byte',()=>{
 const packet=dosPacket();
 packet.cells.set([0xe9,0x07],0);
 const cell=dosTextCell(packet,0);
 assert.equal(cell.code,0xe9);
 assert.equal(cell.attribute,0x07);
 assert.notEqual(cell.character,'B');
 assert.equal(typeof cell.character,'string');
});
test('DOS text change tracking follows attributes, start shifts and geometry',()=>{
 const previous=dosPacket();
 assert.ok(dosTextChangedCells(previous,dosPacket()) instanceof Set);
 assert.equal(dosTextChangedCells(previous,dosPacket()).size,0);
 const attr=dosPacket();attr.cells[1]=0x1f;
 assert.deepEqual([...dosTextChangedCells(previous,attr)],[0]);
 const shifted=dosTextChangedCells(previous,dosPacket({start:0x1200}));
 assert.equal(shifted.size,160);
 assert.deepEqual([...shifted].sort((a,b)=>a-b),Array.from({length:160},(_,i)=>i));
 assert.equal(dosTextChangedCells(previous,dosPacket({cols:40})).size,0);
 assert.equal(dosTextChangedCells(previous,dosPacket({rows:24})).size,0);
 assert.equal(dosTextChangedCells(previous,dosPacket({cells:new Uint8Array(3999)})).size,0);
 assert.equal(dosTextChangedCells(previous,dosPacket({start:0x1201})).size,0);
});
const c64Fixture=()=>{
 const data=new Uint8Array(4056);
 data.set([0x00,0x60,0x00,0x78,6,0,0,0]);
 data[8]=0x2A;data[1008]=13;
 data[2008+0x2A*8]=0xA5;
 return data;
};
test('C64 text cell resolves screen, glyph address, colors and glyph bits',()=>{
 const data=c64Fixture();
 const cell=c64TextCell(data,0);
 assert.equal(cell.screenAddress,0x6000);
 assert.equal(cell.glyphAddress,0x7950);
 assert.equal(cell.code,0x2A);
 assert.equal(cell.color,13);
 assert.equal(cell.background,6);
 assert.equal(c64TextCell(data,-1),null);
 assert.equal(c64TextCell(data,1000),null);
 const pixels=drawC64Text(data);
 assert.equal(pixels.length,320*200*4);
 assert.deepEqual([...pixels.slice(0,4)],[169,255,159,255]);
 assert.deepEqual([...pixels.slice(4,8)],[46,44,155,255]);
});
test('C64 text change tracking follows code, color and the glyphs in use',()=>{
 const previous=c64Fixture();
 assert.equal(c64TextChangedCells(null,previous).size,0);
 assert.equal(c64TextChangedCells(previous,previous.slice()).size,0);
 const code=previous.slice();code[8+5]=0x41;
 assert.deepEqual([...c64TextChangedCells(previous,code)],[5]);
 const color=previous.slice();color[1008+7]=2;
 assert.deepEqual([...c64TextChangedCells(previous,color)],[7]);
 const shared=previous.slice();shared[8+3]=0x2A;
 const used=shared.slice();used[2008+0x2A*8+3]^=0xFF;
 assert.deepEqual([...c64TextChangedCells(shared,used)].sort((a,b)=>a-b),[0,3]);
 const unrelated=previous.slice();unrelated[2008+0x30*8]=0xFF;
 assert.equal(c64TextChangedCells(previous,unrelated).size,0);
});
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
 assert.deepEqual(render('spectrum',[0xdd,0x7e,0x10,0xea]),['LD A,(IX+16)','.DB $EA · undecoded']);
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
