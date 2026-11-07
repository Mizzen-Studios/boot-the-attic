// SPDX-License-Identifier: MIT
// Original, reproducible test disks. No Atari DOS, game, or original ROM bytes.
// The 6502 boot program below uses documented OS CIOV/SIOV entry points.

export const DISK_PROBE = Object.freeze({
  marker: 0x4002, status: 0x4001, firstReadByte: 0x4004,
  readBuffer: 0x4200, patternSeed: 0x5a, sector: 4,
});

export function makeATR({sectorSize=128,sectors=720,layout='logical',writeProtected=false}={}) {
  const payload=sectorSize===256&&layout==='logical'?384+(sectors-3)*256:sectorSize*sectors;
  const bytes=new Uint8Array(16+payload),paragraphs=payload/16;
  bytes.set([0x96,2,paragraphs&255,(paragraphs>>>8)&255,sectorSize&255,sectorSize>>>8,
    (paragraphs>>>16)&255,(paragraphs>>>24)&255]);
  bytes[15]=writeProtected?1:0;
  // Upstream SIO distinguishes physical from SIO2PC padded boot sectors here.
  if(sectorSize===256&&layout==='physical')bytes[0x190]=0x17;
  return bytes;
}

export const sectorPattern=(size=128)=>Uint8Array.from({length:size},(_,i)=>i^DISK_PROBE.patternSeed);
export function sectorOffset({sectorSize=128,layout='logical',sector=4}={}) {
  return 16+(sectorSize===256&&layout==='logical'?384+(sector-4)*256:(sector-1)*sectorSize);
}

// Boot 3 logical 128-byte sectors at $0700. Install DOSVEC, then return to the
// replacement OS. With BASIC disabled the OS calls our original program.
// Joystick left writes sector 4, right reads it, down formats 1040x128, and up
// deliberately jams the CPU to test last-chance recovery of modified disks.
// All disk transfers are real emulated 6502 JSR $E459 calls, never host writes.
export function makeBootATR(options={}) {
  if(options.layout&&options.layout!=='logical')throw new Error('Boot fixture uses logical boot sectors.');
  const sectorSize=options.sectorSize??128,bytes=makeATR(options);
  const code=[0,3,0,7,0,0],labels=new Map(),fixups=[];
  const emit=(...values)=>code.push(...values);
  const label=name=>labels.set(name,0x700+code.length);
  const absolute=(opcode,name)=>{emit(opcode,0,0);fixups.push({offset:code.length-2,name});};
  const branch=(opcode,name)=>{emit(opcode,0);fixups.push({offset:code.length-1,name,relative:true});};
  const store=(address,value)=>emit(0xa9,value,0x8d,address&255,address>>>8);
  const address=(target,name)=>{
    emit(0xa9,0,0x8d,target&255,target>>>8,0xa9,0,0x8d,(target+1)&255,(target+1)>>>8);
    fixups.push({offset:code.length-9,name,part:'lo'},{offset:code.length-4,name,part:'hi'});
  };
  label('init');address(0x000a,'main');emit(0x18,0x60);
  label('main');emit(0xd8);store(0x0342,9);address(0x0344,'title');
  const title=Uint8Array.from([...new TextEncoder().encode('ORIGINAL ATR SIO PROBE'),0x9b]);
  store(0x0348,title.length);store(0x0349,0);emit(0xa2,0,0x20,0x56,0xe4);
  store(DISK_PROBE.marker,0x5a);absolute(0x20,'read');
  if(options.startupWriteJam)absolute(0x4c,'write');
  label('poll');emit(0xad,0x78,2,0xc9,11);branch(0xf0,'write');
  emit(0xc9,7);branch(0xf0,'readKey');emit(0xc9,13);branch(0xf0,'format');
  emit(0xc9,14);branch(0xd0,'poll');emit(0x02);absolute(0x4c,'poll');
  label('write');emit(0xa2,0);
  label('fill');emit(0x8a,0x49,0x5a,0x9d,0,0x42,0xe8);
  if(sectorSize===128)emit(0xe0,128);
  branch(0xd0,'fill');absolute(0x20,'setup');store(0x0302,0x57);store(0x0303,0x80);
  absolute(0x20,'sio');if(options.startupWriteJam)emit(0x02,0xea,0xea);else absolute(0x4c,'released');
  label('readKey');absolute(0x20,'read');absolute(0x4c,'released');
  label('format');absolute(0x20,'setup');store(0x0302,0x22);store(0x0308,128);store(0x0309,0);absolute(0x20,'sio');
  label('released');emit(0xad,0x78,2,0xc9,15);branch(0xd0,'released');absolute(0x4c,'poll');
  label('read');absolute(0x20,'setup');absolute(0x20,'sio');
  emit(0xad,0,0x42,0x8d,DISK_PROBE.firstReadByte&255,DISK_PROBE.firstReadByte>>>8,0x8d,0xc8,2,0x60);
  label('setup');emit(0xa2,11);
  label('copy');absolute(0xbd,'dcb');emit(0x9d,0,3,0xca);branch(0x10,'copy');emit(0x60);
  label('sio');emit(0x20,0x59,0xe4,0x8c,DISK_PROBE.status&255,DISK_PROBE.status>>>8,0x60);
  label('dcb');emit(0x31,1,0x52,0x40,0,0x42,15,0,sectorSize&255,sectorSize>>>8,4,0);
  label('title');emit(...title);
  for(const {offset,name,relative,part} of fixups) {
    const target=labels.get(name);if(target===undefined)throw new Error(`Unknown fixture label ${name}`);
    if(relative){const delta=target-(0x700+offset+1);if(delta< -128||delta>127)throw new Error('Fixture branch out of range');code[offset]=delta&255;}
    else if(part)code[offset]=part==='lo'?target&255:target>>>8;
    else {code[offset]=target&255;code[offset+1]=target>>>8;}
  }
  code[4]=labels.get('init')&255;code[5]=labels.get('init')>>>8;
  if(code.length>384)throw new Error('Original fixture exceeds three boot sectors');
  bytes.set(code,16);return bytes;
}

// A real boot program may modify media and crash before the asynchronous
// machine factory returns. This variant writes sector4, then CPU JAMs without
// needing any host input or test-only memory mutation.
export const makeStartupJamATR=()=>makeBootATR({startupWriteJam:true});

// Original boot program asks the emulated drive to format a one/two-sector
// disk through PERCOM ($4F), then FORMAT ($21). Such media can be exported for
// recovery even though the application's strict importer requires >=3 sectors.
export function makeTinyFormatATR(sectors=1) {
  if(![1,2].includes(sectors))throw new Error('Tiny format fixture expects one or two sectors');
  const bytes=makeATR(),code=[];
  const emit=(...values)=>code.push(...values);
  const store=(address,value)=>emit(0xa9,value,0x8d,address&255,address>>>8);
  emit(0xd8);
  [0x31,1,0x4f,0x80,0,0x42,15,0,12,0,1,0].forEach((v,i)=>store(0x300+i,v));
  [1,1,0,sectors,0,0,0,128,1,192,0,0].forEach((v,i)=>store(0x4200+i,v));
  emit(0x20,0x59,0xe4,0x8c,5,0x40); // SIOV: PERCOM, status -> $4005
  store(0x0302,0x21);store(0x0303,0x40);store(0x0308,128);store(0x0309,0);
  emit(0x20,0x59,0xe4,0x8c,1,0x40); // SIOV: FORMAT, status -> $4001
  store(DISK_PROBE.marker,0x5a);
  const idle=0x706+code.length;emit(0x4c,idle&255,idle>>>8);
  if(code.length>378)throw new Error('Tiny format fixture exceeds three boot sectors');
  bytes.set([0,3,0,7,6,7],16);bytes.set(code,22);return bytes;
}
