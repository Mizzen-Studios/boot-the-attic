// SPDX-License-Identifier: MIT
// Native-file structural checks, independent of the source compiler's subset.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ATARI800_MAX_MEDIA_BYTES,ATARI800_MAX_ATR_BYTES,ATARI800_MACHINE_KEYS,parseAtari800Media,parseAtari800ATR,validateAtari800Media} from '../src/emulators/atari800-media.mjs';
import {makeATR,makeBootATR} from './fixtures/atari800-disk-fixtures.mjs';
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
  for(const format of ['com','',null,1,{}])assert.throws(()=>parseAtari800Media(minimal,{format}),/XEX/i);
  assert.throws(()=>parseAtari800Media(minimal,{format:'atr'}),/ATR/);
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

test('ATR parses exact supported sector layouts without rewriting bytes or metadata',()=>{
  for(const [sectorSize,layout,bootSectorLayout] of [
    [128,'logical','128-byte'],[256,'logical','logical-128-byte'],
    [256,'sio2pc','padded-or-physical-256-byte'],[256,'physical','padded-or-physical-256-byte'],
  ])for(const sectors of [3,4,720,1040,65535]) {
    const bytes=makeATR({sectorSize,sectors,layout});bytes.set([0x91,0x82,0x73,0x64,0x55,0x46,0x37],8);
    const parsed=parseAtari800Media(bytes,{format:'ATR'});
    assert.equal(parsed.format,'atr');assert.equal(parsed.sectorSize,sectorSize);assert.equal(parsed.sectors,sectors);
    assert.equal(parsed.bootSectorLayout,bootSectorLayout);assert.equal(parsed.payloadBytes,bytes.length-16);
    assert.equal(parsed.writeProtected,false);assert.deepEqual(parsed.bytes,bytes);
    assert.equal(validateAtari800Media(bytes,{format:'atr'}),bytes);
    assert.ok(bytes.length<=ATARI800_MAX_ATR_BYTES);
  }
});

test('ATR preserves every protection-byte value and isolates Buffer, subarray, and output copies',()=>{
  for(const protection of [0,1,0x80,0xff]) {
    const bytes=makeBootATR();bytes[15]=protection;
    for(const input of [bytes.slice(),Buffer.from(bytes),new Uint8Array([...bytes,11]).subarray(0,bytes.length)]) {
      const parsed=parseAtari800ATR(input);
      assert.equal(parsed.writeProtected,protection!==0);assert.deepEqual(parsed.bytes,bytes);
      input[20]^=255;assert.equal(parsed.bytes[20],bytes[20]);
      parsed.bytes[30]^=255;assert.equal(input[30],bytes[30]);
    }
  }
});

test('ATR checks exact header length, extended paragraph bytes, minimum sectors, and 16 MiB ceiling',()=>{
  assert.equal(ATARI800_MAX_ATR_BYTES,16*1024*1024);
  const valid=makeATR();
  const invalid=(mutate,pattern)=>{const bytes=valid.slice();mutate(bytes);assert.throws(()=>parseAtari800ATR(bytes),pattern);};
  invalid(b=>b[0]=0,/magic/);invalid(b=>b[1]=0,/magic/);
  for(const index of [2,3,6,7])invalid(b=>b[index]^=1,/exact payload/);
  for(const sectorSize of [0,64,129,255,512,1024])invalid(b=>{b[4]=sectorSize&255;b[5]=sectorSize>>>8},/128-byte and 256-byte/);
  for(const input of [valid.slice(0,-1),valid.slice(0,-16),new Uint8Array([...valid,0]),
    new Uint8Array([...valid,...new Uint8Array(16)])])assert.throws(()=>parseAtari800ATR(input),/exact payload/);
  for(const input of [new Uint8Array(0),new Uint8Array(399),makeATR({sectors:2}),
    new Uint8Array(ATARI800_MAX_ATR_BYTES+1)])assert.throws(()=>parseAtari800ATR(input),/400 bytes to 16 MiB/);
  assert.throws(()=>parseAtari800ATR(makeATR({sectors:65536})),/65,535 sectors/);
  // Exactly 16 MiB is inside the byte cap but cannot form whole supported
  // sectors after its 16-byte header; it must not be rounded or truncated.
  const exact=new Uint8Array(ATARI800_MAX_ATR_BYTES);exact.set([0x96,2,0xff,0xff,0x80,0,0x0f,0]);
  assert.throws(()=>parseAtari800ATR(exact),/partial 128-byte sector/);
  for(const size of [128,256])for(const payload of [400,528,784]) {
    const bytes=new Uint8Array(16+payload);bytes.set([0x96,2,payload/16,0,size&255,size>>>8]);
    assert.throws(()=>parseAtari800ATR(bytes),/partial|geometry/);
  }
});

test('ATR rejects unsupported JavaScript input and does not guess a file format from magic',()=>{
  const bytes=makeATR();
  for(const input of [null,undefined,[],bytes.buffer,new DataView(bytes.buffer),'disk.atr']) {
    assert.throws(()=>parseAtari800ATR(input),TypeError);assert.throws(()=>parseAtari800Media(input,{format:'atr'}),TypeError);
  }
  assert.throws(()=>parseAtari800Media(bytes),/XEX/);
  assert.throws(()=>parseAtari800Media(minimal,{format:'atr'}),/ATR/);
});
