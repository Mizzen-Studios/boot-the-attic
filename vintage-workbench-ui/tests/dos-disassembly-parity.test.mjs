import assert from 'node:assert/strict';
import test from 'node:test';
import {consoleDisassemble} from '../src/console-inspector-core.mjs';

const dis=(bytes,pc=0x100)=>consoleDisassemble('dos',pc,bytes);

// [bytes, text, length]; a NOP follows each row to prove where the next row lands.
const valid=[
 [[0x89,0xd8],'MOV AX,BX',2],
 [[0x88,0xe0],'MOV AL,AH',2],
 [[0x8b,0xc3],'MOV AX,BX',2],
 [[0x8a,0x07],'MOV AL,[BX]',2],
 [[0x89,0x00],'MOV [BX+SI],AX',2],
 [[0x8b,0x04],'MOV AX,[SI]',2],
 [[0x8b,0x06,0x34,0x12],'MOV AX,[$1234]',4],
 [[0x88,0x1e,0x00,0x80],'MOV [$8000],BL',4],
 [[0x8b,0x46,0xfe],'MOV AX,[BP-$02]',3],
 [[0x89,0x5f,0x7f],'MOV [BX+$7F],BX',3],
 [[0x8a,0x40,0x00],'MOV AL,[BX+SI+$00]',3],
 [[0x8b,0x80,0x10,0x00],'MOV AX,[BX+SI+$0010]',4],
 [[0x89,0x8e,0x00,0xff],'MOV [BP-$0100],CX',4],
 [[0x00,0xd8],'ADD AL,BL',2],
 [[0x01,0xd8],'ADD AX,BX',2],
 [[0x02,0x07],'ADD AL,[BX]',2],
 [[0x03,0x46,0x04],'ADD AX,[BP+$04]',3],
 [[0x01,0x16,0x00,0x01],'ADD [$0100],DX',4],
 [[0x38,0xc8],'CMP AL,CL',2],
 [[0x39,0xc8],'CMP AX,CX',2],
 [[0x3a,0x4e,0xff],'CMP CL,[BP-$01]',3],
 [[0x3b,0x3e,0x02,0x00],'CMP DI,[$0002]',4],
 [[0x39,0x91,0x00,0x01],'CMP [BX+DI+$0100],DX',4],
];

for(const [bytes,text,length] of valid){
 test('DOS decodes '+bytes.map(b=>b.toString(16).padStart(2,'0')).join(' ')+' as '+text,()=>{
  const rows=dis([...bytes,0x90]);
  assert.equal(rows.length,2);
  assert.deepEqual(rows[0].bytes,bytes);
  assert.equal(rows[0].bytes.length,length);
  assert.equal(rows[0].text,text);
  assert.equal(rows[0].unknown,false);
  assert.equal(rows[1].address,0x100+length);
  assert.equal(rows[1].text,'NOP');
 });
}

test('DOS truncated ModRM forms fail closed with one undecoded byte',()=>{
 for(const bytes of [[0x89],[0x00],[0x3b],[0x8b,0x06,0x34],[0x8b,0x46],[0x8b,0x80,0x10],[0x39,0x91]]){
  const rows=dis(bytes);
  assert.equal(rows.length,1,bytes.join());
  assert.equal(rows[0].unknown,true);
  assert.deepEqual(rows[0].bytes,[bytes[0]]);
  assert.match(rows[0].text,/undecoded/);
 }
});

test('DOS truncated form stops the listing after earlier rows',()=>{
 const rows=dis([0x90,0x8b,0x06,0x34]);
 assert.equal(rows.length,2);
 assert.equal(rows[0].text,'NOP');
 assert.equal(rows[1].unknown,true);
 assert.equal(rows[1].address,0x101);
});

test('DOS does not decode prefixes, other ALU opcodes or the 04/05 immediate forms',()=>{
 for(const bytes of [[0x26,0x8b,0x07],[0x2e,0x89,0x00],[0xf3,0xa4,0x90],[0x04,0x01],[0x05,0x01,0x00],[0x3c,0x01],[0x8c,0xd8],[0x8d,0x07],[0x08,0xc0],[0x30,0xc0],[0x3d,0x01,0x00]]){
  const rows=dis(bytes);
  assert.equal(rows[0].unknown,true,bytes.join());
  assert.deepEqual(rows[0].bytes,[bytes[0]]);
  assert.equal(rows.length,1);
 }
});

test('DOS only the first instruction is decoded when bytes after it are unknown',()=>{
 const rows=dis([0x01,0xd8,0x0f,0x90]);
 assert.equal(rows.length,2);
 assert.equal(rows[0].text,'ADD AX,BX');
 assert.equal(rows[1].unknown,true);
 assert.equal(rows[1].address,0x102);
});

test('DOS preserves existing forms',()=>{
 const rows=dis([0xb8,0x34,0x12,0xcd,0x21,0x74,0x02,0x90]);
 assert.deepEqual(rows.map(r=>r.text),['MOV AX,$1234','INT $21','JE $0109','NOP']);
});

test('other machines are unchanged by the DOS ModRM decoder',()=>{
 assert.equal(consoleDisassemble('spectrum',0,[0x00])[0].text,'NOP');
 assert.equal(consoleDisassemble('nes',0,[0xa9,0x01])[0].text,'LDA #$01');
 assert.equal(consoleDisassemble('gameboy',0,[0x89])[0].text,'ADC A,C');
});

test('DOS decoding is only as long as the supplied bytes',()=>{
 // A seam that supplies a single instruction yields a single row, not a listing.
 const rows=dis([0x8b,0x06,0x34,0x12]);
 assert.equal(rows.length,1);
 assert.equal(rows[0].bytes.length,4);
});
