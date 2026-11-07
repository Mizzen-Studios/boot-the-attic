// Original synthetic T64/6510 fixtures. No game or proprietary firmware bytes.
import {C64_PRG_STUB} from '../../src/emulators/c64-format.mjs';
export const sysPRG=Uint8Array.of(0,16,0xa9,0x47,0x8d,0,0xc0,0x4c,0,16);
export const basicPRG=Uint8Array.from([...C64_PRG_STUB,0xa9,0x5a,0x8d,1,0xc0,0x4c,13,8]);
export function makeT64(records){
 const active=records.filter(Boolean),length=64+records.length*32+active.reduce((n,r)=>n+r.program.length-2,0);
 const bytes=new Uint8Array(length),v=new DataView(bytes.buffer),text=new TextEncoder();
 bytes.set(text.encode('C64 tape image file'));v.setUint16(32,0x101,true);v.setUint16(34,records.length,true);v.setUint16(36,active.length,true);
 let offset=64+records.length*32;
 records.forEach((record,index)=>{if(!record)return;const p=64+index*32,prg=record.program,start=prg[0]+prg[1]*256;
  bytes[p]=record.type??1;bytes[p+1]=record.fileType??0x82;v.setUint16(p+2,start,true);v.setUint16(p+4,(start+prg.length-2)&65535,true);v.setUint32(p+8,offset,true);
  bytes.fill(0x20,p+16,p+32);bytes.set(text.encode(record.name||'ORIGINAL').slice(0,16),p+16);bytes.set(prg.subarray(2),offset);offset+=prg.length-2;
 });return bytes;
}
export const multiT64=()=>makeT64([{name:'SEQUENTIAL',fileType:0x81,program:Uint8Array.of(0,4,0x42)},null,{name:'SYS ENTRY',program:sysPRG},null,{name:'BASIC ENTRY',program:basicPRG}]);
