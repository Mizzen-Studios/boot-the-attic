// SPDX-License-Identifier: MIT
// Native-file structural checks, independent of the source compiler's subset.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ATARI800_MAX_MEDIA_BYTES,ATARI800_MACHINE_KEYS,parseAtari800Media,validateAtari800Media} from '../src/emulators/atari800-media.mjs';
const record=(start,data)=>[start&255,start>>8,(start+data.length-1)&255,(start+data.length-1)>>8,...data];
const xex=(...records)=>Uint8Array.from([255,255,...records.flat()]);
const minimal=xex(record(0x2000,[0x60]));

function sizedXEX(length) {
  const bytes=new Uint8Array(length);bytes.set([255,255]);
  for(let offset=2;offset<length;) {
    let count=Math.min(0x8000,length-offset-4);
    if(length-offset-count-4>0&&length-offset-count-4<5)count-=5;
    const end=0x4000+count-1;
    bytes.set([0,0x40,end&255,end>>8],offset);offset+=count+4;
  }
  return bytes;
}

test('native XEX permits discontiguous, repeated, INITAD, RUNAD, and ROM-space segments',()=>{
  const bytes=xex(record(0x2100,[0x60]),[255,255],record(0x2e2,[0,0x21]),record(0x1000,[1,2]),
    record(0x1001,[3]),record(0xc000,[4]),record(0x2000,[0x4c,0,0x20]),record(0x2e0,[0,0x20]));
  const parsed=parseAtari800Media(bytes,{format:'XEX'});
  assert.equal(parsed.format,'xex');assert.deepEqual(parsed.bytes,bytes);
  assert.deepEqual(parsed.segments.map(({start,end,length})=>[start,end,length]),[
    [0x2100,0x2100,1],[0x2e2,0x2e3,2],[0x1000,0x1001,2],[0x1001,0x1001,1],
    [0xc000,0xc000,1],[0x2000,0x2002,3],[0x2e0,0x2e1,2],
  ]);
  for(const segment of parsed.segments)assert.deepEqual([...parsed.bytes.subarray(segment.offset,segment.offset+segment.length)],
    [...bytes.subarray(segment.offset,segment.offset+segment.length)]);
  assert.equal(parseAtari800Media(minimal).segments.length,1); // RUNAD may be omitted.
  assert.equal(validateAtari800Media(bytes),bytes);
});

test('native XEX makes an isolated copy for Uint8Array and Node Buffer callers',()=>{
  for(const bytes of [new Uint8Array(minimal),Buffer.from(minimal)]) {
    const parsed=parseAtari800Media(bytes);const first=parsed.bytes[6];
    bytes[6]^=255;assert.equal(parsed.bytes[6],first,'caller mutation must not change validated bytes');
    parsed.bytes[5]^=255;assert.equal(bytes[5],minimal[5],'parsed mutation must not change caller bytes');
  }
});

test('native XEX enforces the advertised 2 MiB inclusive limit and 8192-segment cap',()=>{
  assert.equal(ATARI800_MAX_MEDIA_BYTES,2*1024*1024);
  const maximum=sizedXEX(ATARI800_MAX_MEDIA_BYTES);
  assert.equal(parseAtari800Media(maximum).bytes.length,ATARI800_MAX_MEDIA_BYTES);
  assert.throws(()=>parseAtari800Media(sizedXEX(ATARI800_MAX_MEDIA_BYTES+1)),/2 MiB/);
  const segments=new Uint8Array(2+8192*5);segments.set([255,255]);
  for(let i=2;i<segments.length;i+=5)segments.set([0,0x40,0,0x40,0],i);
  assert.equal(parseAtari800Media(segments).segments.length,8192);
  const excessive=new Uint8Array(segments.length+5);excessive.set(segments);excessive.set([0,0x40,0,0x40,0],segments.length);
  assert.throws(()=>parseAtari800Media(excessive),/too many segments/);
});

test('native XEX rejects unsupported formats, bad headers, ranges, trailing fragments, and truncated data',()=>{
  for(const input of [null,undefined,[],minimal.buffer,new DataView(minimal.buffer),'file.xex'])assert.throws(()=>parseAtari800Media(input),TypeError);
  for(const format of ['atr','com','',null,1,{}])assert.throws(()=>parseAtari800Media(minimal,{format}),/XEX/);
  for(const bytes of [new Uint8Array(0),minimal.slice(0,6),minimal.slice(1),
    xex([0,0x20,0xff,0x1f,0]),xex([0,0x20,2,0x20,0]),
    xex(record(0x2000,[0]),[1]),xex(record(0x2000,[0]),[255,255]),
    xex(record(0x2000,[0]),[0,0x30,1]),xex(record(0x2000,[0]),[0,0x30,0,0x30]),
  ])assert.throws(()=>parseAtari800Media(bytes),/Atari800/);
});

test('machine key allowlist covers typed BASIC and console controls, and is immutable',()=>{
  for(const code of ['KeyA','KeyZ','Digit0','Digit9','Space','Enter','Backspace','ShiftLeft','ControlRight',
    'Quote','Semicolon','Equal','ArrowUp','CapsLock','F2','F3','F4','F7'])assert.equal(ATARI800_MACHINE_KEYS[code],true,code);
  for(const code of ['F1','F5','F8','MetaLeft','Escape'])assert.equal(ATARI800_MACHINE_KEYS[code],undefined,code);
  assert.ok(Object.isFrozen(ATARI800_MACHINE_KEYS));
});

test('native XEX accepts consecutive optional FFFF separators like upstream BINLOAD',()=>{
  const media=Uint8Array.from([255,255,255,255,255,255,0,32,0,32,96,255,255,255,255,224,2,225,2,0,32]);
  const parsed=parseAtari800Media(media);assert.equal(parsed.segments.length,2);
  assert.equal(parsed.segments[0].start,0x2000);assert.equal(parsed.segments[1].start,0x2e0);
});
