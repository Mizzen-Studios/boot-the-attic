import assert from 'node:assert/strict';
import test from 'node:test';
import {consoleDisassemble} from '../src/console-inspector-core.mjs';

const PC=0x8000;
// Each case is decoded alone followed by a NOP, so the second row address
// proves the exact byte length consumed.
const cases=[
 // DD/FD indexed loads, ALU and memory operations with signed displacement.
 [[0xdd,0x7e,0x10],'LD A,(IX+16)'],
 [[0xfd,0x46,0xff],'LD B,(IY-1)'],
 [[0xdd,0x66,0x7f],'LD H,(IX+127)'],
 [[0xdd,0x77,0x80],'LD (IX-128),A'],
 [[0xfd,0x71,0x00],'LD (IY+0),C'],
 [[0xdd,0x36,0x01,0xaa],'LD (IX+1),$AA'],
 [[0xdd,0x34,0x02],'INC (IX+2)'],
 [[0xfd,0x35,0xfe],'DEC (IY-2)'],
 [[0xdd,0x86,0x05],'ADD A,(IX+5)'],
 [[0xdd,0x8e,0x05],'ADC A,(IX+5)'],
 [[0xfd,0x96,0xfb],'SUB (IY-5)'],
 [[0xfd,0x9e,0x00],'SBC A,(IY+0)'],
 [[0xdd,0xa6,0x01],'AND (IX+1)'],
 [[0xdd,0xae,0x01],'XOR (IX+1)'],
 [[0xfd,0xb6,0x01],'OR (IY+1)'],
 [[0xfd,0xbe,0x00],'CP (IY+0)'],
 // 16-bit IX/IY operations.
 [[0xdd,0x21,0x34,0x12],'LD IX,$1234'],
 [[0xfd,0x22,0x00,0x40],'LD ($4000),IY'],
 [[0xdd,0x2a,0xcd,0xab],'LD IX,($ABCD)'],
 [[0xdd,0x23],'INC IX'],
 [[0xfd,0x2b],'DEC IY'],
 [[0xdd,0x09],'ADD IX,BC'],
 [[0xdd,0x29],'ADD IX,IX'],
 [[0xfd,0x39],'ADD IY,SP'],
 [[0xdd,0xe1],'POP IX'],
 [[0xfd,0xe5],'PUSH IY'],
 [[0xdd,0xe3],'EX (SP),IX'],
 [[0xdd,0xe9],'JP (IX)'],
 [[0xfd,0xf9],'LD SP,IY'],
 // Indexed CB documented memory forms.
 [[0xdd,0xcb,0x02,0x06],'RLC (IX+2)'],
 [[0xfd,0xcb,0x00,0x3e],'SRL (IY+0)'],
 [[0xdd,0xcb,0x01,0x46],'BIT 0,(IX+1)'],
 [[0xfd,0xcb,0xfe,0xbe],'RES 7,(IY-2)'],
 [[0xdd,0xcb,0x00,0xc6],'SET 0,(IX+0)'],
 // ED documented operations.
 [[0xed,0x78],'IN A,(C)'],
 [[0xed,0x41],'OUT (C),B'],
 [[0xed,0x42],'SBC HL,BC'],
 [[0xed,0x7a],'ADC HL,SP'],
 [[0xed,0x43,0x34,0x12],'LD ($1234),BC'],
 [[0xed,0x7b,0x00,0x80],'LD SP,($8000)'],
 [[0xed,0x44],'NEG'],
 [[0xed,0x45],'RETN'],
 [[0xed,0x4d],'RETI'],
 [[0xed,0x46],'IM 0'],
 [[0xed,0x56],'IM 1'],
 [[0xed,0x5e],'IM 2'],
 [[0xed,0x47],'LD I,A'],
 [[0xed,0x5f],'LD A,R'],
 [[0xed,0x67],'RRD'],
 [[0xed,0x6f],'RLD'],
 [[0xed,0xa0],'LDI'],
 [[0xed,0xb0],'LDIR'],
 [[0xed,0xb8],'LDDR'],
 [[0xed,0xb1],'CPIR'],
 [[0xed,0xb2],'INIR'],
 [[0xed,0xab],'OUTD'],
 [[0xed,0xbb],'OTDR'],
];

test('Spectrum decodes documented DD/FD/ED forms with exact lengths and next address',()=>{
 for(const [bytes,text] of cases){
  const rows=consoleDisassemble('spectrum',PC,[...bytes,0x00]);
  assert.deepEqual(rows.map(r=>r.text),[text,'NOP'],text);
  assert.deepEqual(rows[0].bytes,bytes,text);
  assert.equal(rows[0].unknown,false,text);
  assert.equal(rows[1].address,PC+bytes.length,text);
 }
});

test('Spectrum prefixed rows continue in a mixed listing',()=>{
 const input=[0xdd,0x7e,0x10,0xed,0xb0,0xfd,0xcb,0xfe,0xbe,0xc9];
 const rows=consoleDisassemble('spectrum',PC,input);
 assert.deepEqual(rows.map(r=>[r.address,r.text]),[[PC,'LD A,(IX+16)'],[PC+3,'LDIR'],[PC+5,'RES 7,(IY-2)'],[PC+9,'RET']]);
});

test('Game Boy rejects every Spectrum-only prefixed row, pairwise with Spectrum',()=>{
 for(const [bytes,text] of cases){
  const gb=consoleDisassemble('gameboy',PC,bytes);
  assert.equal(gb.length,1,text);
  assert.equal(gb[0].unknown,true,text);
  assert.deepEqual(gb[0].bytes,[bytes[0]],text);
  assert.match(gb[0].text,/undecoded/,text);
  const zx=consoleDisassemble('spectrum',PC,bytes);
  assert.equal(zx[0].unknown,false,text);
  assert.notEqual(gb[0].text,zx[0].text,text);
 }
});

test('Spectrum fails closed on truncated prefixed rows',()=>{
 for(const bytes of [[0xdd],[0xfd],[0xed],[0xdd,0x7e],[0xdd,0x36,0x01],[0xdd,0x21,0x34],[0xdd,0xcb,0x01],[0xfd,0xcb,0x01,],[0xed,0x43,0x34,0x12].slice(0,3)]){
  const rows=consoleDisassemble('spectrum',PC,bytes);
  assert.equal(rows.length,1,bytes.join());
  assert.equal(rows[0].unknown,true,bytes.join());
  assert.deepEqual(rows[0].bytes,[bytes[0]],bytes.join());
 }
});

test('Spectrum fails closed on undocumented or unsupported prefixed forms and stops listing',()=>{
 const unsupported=[
  [0xdd,0x44],[0xdd,0x26,0x01],[0xfd,0x6c],[0xdd,0x7c], // IXH/IXL halves
  [0xdd,0x76,0x00],[0xdd,0x00],[0xdd,0xdd,0x7e,0x00],[0xfd,0xed,0x44], // gaps, chained prefixes
  [0xdd,0xcb,0x00,0x36],[0xdd,0xcb,0x00,0x07],[0xfd,0xcb,0x00,0x40], // SLL, register copies
  [0xed,0x70],[0xed,0x71],[0xed,0x4c],[0xed,0x4e],[0xed,0x77],[0xed,0x00],[0xed,0x80],[0xed,0xa4],[0xed,0xff],
 ];
 for(const bytes of unsupported){
  const rows=consoleDisassemble('spectrum',PC,[...bytes,0x00,0x00]);
  assert.equal(rows.length,1,bytes.join());
  assert.deepEqual(rows[0],{address:PC,bytes:[bytes[0]],text:'.DB $'+bytes[0].toString(16).toUpperCase()+' · undecoded',unknown:true},bytes.join());
 }
});

test('prefixed decoding does not alter DOS or 6502 handling of the same bytes',()=>{
 assert.deepEqual(consoleDisassemble('nes',PC,[0xdd,0x7e,0x10]).map(r=>r.text),['CMP $107E,X']);
 assert.deepEqual(consoleDisassemble('dos',PC,[0xed,0xb0]).map(r=>r.text),['.DB $ED · undecoded']);
});
