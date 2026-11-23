// SPDX-License-Identifier: GPL-2.0-or-later
// Private, versioned VICE snapshots. Firmware bytes are never packaged here.
// Hashes detect damage/build mismatch, not the authenticity of imported files.
import {c64Digest} from './c64-state.mjs';
import {validateC64InputMode,validateC64JoystickPort} from './c64-format.mjs';
import {validateViceMedia} from './c64-vice-media.mjs';
export const C64_VICE_MAX_STATE_BYTES=12*1024*1024;
export const C64_VICE_MAX_NATIVE_BYTES=8*1024*1024;
const MAGIC=new TextEncoder().encode('SLC64V01'), HEADER=128;
const MODULES=new Set(['MAINCPU','C64MEM','C64CART','CIA1','CIA2','SID','SIDEXTENDED','DRIVE8','DRIVE9','DRIVE10','DRIVE11','DRIVECPU0','1541VIA1D0','VIA2D0','GCRIMAGE0','NOIMAGE0','NOIMAGE1','NOIMAGE2','NOIMAGE3','FSDRIVE','VIC-II','GLUE','C64MEMHACKS','TAPEPORT','DATASETTE','KEYBOARD','JOYPORT0','JOYSTICK0','JOYPORT1','JOYSTICK1','USERPORT']);
const equal=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
function header(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<=HEADER||bytes.length>C64_VICE_MAX_STATE_BYTES)throw Error('Invalid VICE state size.');
 if(!equal(bytes.subarray(0,8),MAGIC))throw Error('Choose a BOOT THE ATTIC VICE .slvice state, not a chips .slc64 state.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),sizes=[8,12,16,20].map(p=>v.getUint32(p,true));
 if(sizes[0]<2||sizes[0]>4096||sizes[1]<58||sizes[1]>C64_VICE_MAX_NATIVE_BYTES||sizes[2]>206114||sizes[3]>1024*768*4||HEADER+sizes.reduce((a,b)=>a+b,0)!==bytes.length||bytes.subarray(120,128).some(Boolean))throw Error('Invalid VICE state header.');
 return sizes;
}
export function validateViceState(bytes){header(bytes);return bytes;}
export function inspectViceSnapshot(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<58||bytes.length>C64_VICE_MAX_NATIVE_BYTES||!equal(bytes.subarray(0,19),new TextEncoder().encode('VICE Snapshot File\x1a'))||bytes[19]!==2||bytes[20]!==0||new TextDecoder().decode(bytes.subarray(21,37)).replace(/\0+$/,'')!=='C64SC')throw Error('Invalid VICE native snapshot.');
 const modules=new Set();let p=58;
 while(p<bytes.length){
  if(p+22>bytes.length)throw Error('Truncated VICE snapshot module.');
  const name=new TextDecoder().decode(bytes.subarray(p,p+16)).replace(/\0+$/,'');
  const length=new DataView(bytes.buffer,bytes.byteOffset+p+18,4).getUint32(0,true);
  if(!/^[A-Z0-9_-]{1,16}$/.test(name)||modules.has(name)||length<22||p+length>bytes.length)throw Error('Invalid VICE snapshot module.');
  if(!MODULES.has(name))throw Error('VICE snapshot contains firmware or an unsupported machine module.');
  if(name==='GCRIMAGE0'){
   const expected=new TextEncoder().encode('___WORKBENCH.d64');
   if(bytes[p+16]!==3||bytes[p+17]!==1||length!==534||!equal(bytes.subarray(p+22,p+22+expected.length),expected)||bytes.subarray(p+22+expected.length,p+length).some(Boolean))throw Error('Invalid VICE snapshot disk reference.');
  }
  // Only an empty cartridge slot is covered by this snapshot contract.
  if(name==='C64CART'&&(length!==23||bytes[p+22]!==0))throw Error('Cartridge snapshots are not supported.');
  modules.add(name);p+=length;
 }
 for(const name of ['MAINCPU','C64MEM','VIC-II','CIA1','CIA2'])if(!modules.has(name))throw Error('VICE snapshot is missing required machine modules.');
 return modules;
}
function metadata(m,rgbaLength,diskLength){
 if(!m||typeof m!=='object'||m.version!==1||!['pal','ntsc'].includes(m.region)||!Number.isSafeInteger(m.frames)||m.frames<0||m.frames>0xffffffff)throw Error('Invalid VICE state metadata.');
 validateC64InputMode(m.inputMode);validateC64JoystickPort(m.joystickPort);
 if(!Number.isInteger(m.width)||m.width<1||m.width>1024||!Number.isInteger(m.height)||m.height<1||m.height>768||rgbaLength!==m.width*m.height*4)throw Error('Invalid VICE state picture.');
 if(diskLength){if(!m.disk||typeof m.disk.writable!=='boolean'||typeof m.disk.name!=='string'||!m.disk.name.toLowerCase().endsWith('.d64'))throw Error('Invalid VICE state disk.');}
 else if(m.disk!==null)throw Error('Invalid VICE state media.');
 return m;
}
export async function encodeViceState({payload,rgba,disk=null,coreHash,firmwareHash,...details}){
 inspectViceSnapshot(payload);
 if(!(rgba instanceof Uint8ClampedArray)||!(coreHash instanceof Uint8Array)||coreHash.length!==32||!(firmwareHash instanceof Uint8Array)||firmwareHash.length!==32)throw Error('Invalid VICE state data.');
 const image=disk?validateViceMedia(disk.bytes,disk.name):null;
 if(image&&image.extension!=='d64')throw Error('VICE snapshots support D64 disks only.');
 const meta=metadata({...details,version:1,disk:disk?{name:image.name,writable:disk.writable}:null},rgba.length,image?.bytes.length||0);
 const json=new TextEncoder().encode(JSON.stringify(meta)),sizes=[json.length,payload.length,image?.bytes.length||0,rgba.length];
 const bytes=new Uint8Array(HEADER+sizes.reduce((a,b)=>a+b,0)),v=new DataView(bytes.buffer);bytes.set(MAGIC);sizes.forEach((n,i)=>v.setUint32(8+i*4,n,true));bytes.set(coreHash,24);bytes.set(firmwareHash,56);
 let p=HEADER;for(const data of [json,payload,image?.bytes||new Uint8Array(),rgba]){bytes.set(data,p);p+=data.length;}
 header(bytes);bytes.set(await c64Digest(bytes),88);return bytes;
}
export async function decodeViceState(input,{coreHash,firmwareHash}={}){
 const bytes=validateViceState(input).slice(),sizes=header(bytes),checksum=bytes.slice(88,120);bytes.fill(0,88,120);
 if(!equal(checksum,await c64Digest(bytes)))throw Error('VICE state checksum failed. The file is damaged.');
 if(coreHash&&!equal(bytes.subarray(24,56),coreHash))throw Error('VICE state requires the same core build. Keep its original workbench version.');
 if(firmwareHash&&!equal(bytes.subarray(56,88),firmwareHash))throw Error('VICE state requires the same firmware files used when saved.');
 let p=HEADER;const sections=sizes.map(n=>{const b=bytes.slice(p,p+n);p+=n;return b;});let m;
 try{m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(sections[0]));}catch{throw Error('Invalid VICE state metadata.');}
 metadata(m,sections[3].length,sections[2].length);const modules=inspectViceSnapshot(sections[1]);
 if(modules.has('GCRIMAGE0')&&!m.disk)throw Error('VICE snapshot disk data is missing.');
 const disk=m.disk?{...m.disk,bytes:validateViceMedia(sections[2],m.disk.name).bytes}:null;
 return {...m,payload:sections[1],rgba:new Uint8ClampedArray(sections[3]),disk};
}
