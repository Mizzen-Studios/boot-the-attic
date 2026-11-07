// SPDX-License-Identifier: GPL-2.0-or-later
// Reproducible original 6502 diagnostics, not derived from Atari DOS or a game.
export const DISK_PROBE = Object.freeze({command:0x4000,status:0x4001,ready:0x4002,seed:0x4003,
  writeStatus:0x4004,readStatus:0x4005,formatStatus:0x4006,dcb:0x4010,buffer:0x4200,
  readyValue:0x5a,sector:4,defaultSeed:0x5a});
export function makeAtr({sectorSize=128,sectors=720,layout='logical',writeProtected=false}={}) {
  const size=16+(sectorSize===256&&layout==='logical'?384+(sectors-3)*256:sectorSize*sectors);
  const bytes=new Uint8Array(size),paragraphs=(size-16)/16;
  bytes.set([0x96,2]);bytes[2]=paragraphs&255;bytes[3]=(paragraphs>>>8)&255;
  bytes[6]=(paragraphs>>>16)&255;bytes[7]=(paragraphs>>>24)&255;
  bytes[4]=sectorSize&255;bytes[5]=sectorSize>>>8;bytes[15]=writeProtected?1:0;
  if(layout==='physical')bytes[0x190]=0x17;
  return bytes;
}
export const diskProbePattern=(length=128,seed=DISK_PROBE.defaultSeed)=>Uint8Array.from({length},(_,i)=>i^seed);
const message=Uint8Array.from([...new TextEncoder().encode('ORIGINAL SIO DISK PROBE'),0x9b]);
function program({origin,messageAddress,automatic=false,sectorSize=128,seed=0x5a,format=false}) {
  const code=[],labels=new Map(),fixups=[];
  const emit=(...b)=>code.push(...b),label=name=>labels.set(name,origin+code.length);
  const branch=(op,name)=>{emit(op,0);fixups.push({at:code.length-1,name,branch:true})};
  const jump=name=>{emit(0x4c,0,0);fixups.push({at:code.length-2,name,branch:false})};
  const store=(address,value)=>emit(0xa9,value,0x8d,address&255,address>>>8);
  const fillBuffer=(name,value)=>{emit(0xa2,0);label(name);if(value===null)emit(0xa9,0);else emit(0x8a,0x49,value);emit(0x9d,0,0x42,0xe8);branch(0xd0,name)};
  emit(0xd8);store(0x4000,0);store(0x4002,0);
  store(0x0342,9);store(0x0344,messageAddress&255);store(0x0345,messageAddress>>>8);
  store(0x0348,message.length);store(0x0349,0);emit(0xa2,0,0x20,0x56,0xe4); // CIO PUT RECORD to E:
  if(automatic){
    [0x31,1,0x57,0x80,0,0x42,15,0,sectorSize&255,sectorSize>>>8,4,0].forEach((v,i)=>store(0x300+i,v));
    fillBuffer('autoFill',seed);emit(0x20,0x59,0xe4,0x8c,4,0x40); // SIO write/verify sector4
    fillBuffer('autoClear',null);store(0x302,0x52);store(0x303,0x40);emit(0x20,0x59,0xe4,0x8c,5,0x40); // SIO read sector4
    if(format){store(0x302,0x22);store(0x303,0x40);store(0x308,128);store(0x309,0);emit(0x20,0x59,0xe4,0x8c,6,0x40)}
  }
  store(0x4002,0x5a);label('wait');emit(0xad,0,0x40);branch(0xf0,'wait');emit(0xc9,2);branch(0xd0,'copy');
  emit(0xa2,0);label('fill');emit(0x8a,0x4d,3,0x40,0x9d,0,0x42,0xe8);branch(0xd0,'fill');
  label('copy');emit(0xa2,11);label('dcb');emit(0xbd,0x10,0x40,0x9d,0,3,0xca);branch(0x10,'dcb');
  emit(0x20,0x59,0xe4,0x8c,1,0x40);store(0x4000,0);jump('wait');
  for(const f of fixups){const target=labels.get(f.name);if(target===undefined)throw Error('Missing label');if(f.branch){const delta=target-(origin+f.at+1);if(delta< -128||delta>127)throw Error('Branch exceeds6502 range');code[f.at]=delta&255}else{code[f.at]=target&255;code[f.at+1]=target>>>8}}
  return Uint8Array.from(code);
}
const segment=(addr,bytes)=>[addr&255,addr>>>8,(addr+bytes.length-1)&255,(addr+bytes.length-1)>>>8,...bytes];
export function makeDiskProbeXex() {
  return Uint8Array.from([255,255,...segment(0x2000,program({origin:0x2000,messageAddress:0x2100})),
    ...segment(0x2100,message),...segment(0x4000,new Uint8Array(32)),...segment(0x02e0,[0,0x20])]);
}
/** Boot three sectors at $0700; original code at $0706 uses real CIO/SIO.
 * It writes sector4 with index XOR seed, reads it, optionally performs enhanced
 * density format, then sets ready=$5a and waits for mailbox commands. With
 * writable=false upstream SIO returns144 for write/format. It contains no DOS.
 * layout must be logical for this boot fixture (data tests cover other layouts).
 */
export function makeDiskProbeAtr({sectorSize=128,sectors=720,seed=0x5a,format=false,writeProtected=false}={}) {
  const bytes=makeAtr({sectorSize,sectors,writeProtected});
  const code=program({origin:0x706,messageAddress:0x850,automatic:true,sectorSize,seed,format});
  if(code.length>0x850-0x706)throw Error('Boot program too large');
  bytes.set([0,3,0,7,6,7],16);bytes.set(code,22);bytes.set(message,16+0x150);
  return bytes;
}
