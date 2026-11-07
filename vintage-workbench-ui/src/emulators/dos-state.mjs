// SPDX-License-Identifier: MIT
// Versioned, integrity-checked machine states, including the writable floppy.
import {DOS_RUNTIME_BUILD,sha256} from './v86-dos-session.js';
import {copyDosDisk,DOS_DISK_BYTES} from './dos-media.mjs';
export const DOS_MAX_STATE_BYTES=48*1024*1024;
export const DOS_MAX_SNAPSHOT_BYTES=DOS_MAX_STATE_BYTES+DOS_DISK_BYTES+4096;
const magic=new TextEncoder().encode('SLDOS001');
const keys=['format','version','runtime','memoryBytes','vgaBytes','diskLength','stateLength','diskSha256','stateSha256','speaker'];
export function validateV86State(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<20||bytes.length>DOS_MAX_STATE_BYTES)throw Error('The DOS machine state exceeds the supported size.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.getInt32(0,true)!==-2039052682||view.getUint32(4,true)!==6||view.getUint32(8,true)!==bytes.length||view.getUint32(12,true)<2||view.getUint32(12,true)>1024*1024||16+view.getUint32(12,true)>bytes.length)throw Error('The v86 machine-state header is invalid or incompatible.');
 // The emulator owns device-schema validation. Preflight the raw payload bounds
 // before invoking it; restore is permitted only into a fresh, stopped Worker.
 const metadata=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(16,16+view.getUint32(12,true))));
 const base=(16+view.getUint32(12,true)+3)&~3;
 if(!metadata||!Array.isArray(metadata.buffer_infos)||metadata.buffer_infos.length>10000||!Array.isArray(metadata.state))throw Error('The v86 machine-state metadata is invalid.');
 for(const info of metadata.buffer_infos)if(!info||!Number.isSafeInteger(info.offset)||!Number.isSafeInteger(info.length)||info.offset<0||info.length<0||info.offset%4||base+info.offset+info.length>bytes.length)throw Error('The v86 machine-state buffers exceed the saved payload.');
 return bytes;
}
const speakerState=value=>{
 if(!value||typeof value.enabled!=='boolean'||!Number.isFinite(value.frequency)||value.frequency<0||value.frequency>1193182)throw Error('The saved PC-speaker state is invalid.');
 return{enabled:value.enabled,frequency:value.frequency};
};
export async function encodeDosSnapshot({disk,state,speaker={enabled:false,frequency:0}}){
 const ownDisk=copyDosDisk(disk),ownState=validateV86State(new Uint8Array(state));
 const metadata={format:'second-life-dos-state',version:1,runtime:DOS_RUNTIME_BUILD,memoryBytes:32*1024*1024,vgaBytes:4*1024*1024,diskLength:ownDisk.length,stateLength:ownState.length,diskSha256:await sha256(ownDisk),stateSha256:await sha256(ownState),speaker:speakerState(speaker)};
 const json=new TextEncoder().encode(JSON.stringify(metadata)),bytes=new Uint8Array(12+json.length+ownDisk.length+ownState.length);
 bytes.set(magic);new DataView(bytes.buffer).setUint32(8,json.length,true);bytes.set(json,12);bytes.set(ownDisk,12+json.length);bytes.set(ownState,12+json.length+ownDisk.length);return bytes;
}
export async function decodeDosSnapshot(input){
 if(!(input instanceof Uint8Array)||input.length<12||input.length>DOS_MAX_SNAPSHOT_BYTES)throw Error('Choose a supported .dosstate machine-state file (at most 51 MiB).');
 // Own bytes synchronously: caller mutation during hashing cannot alter restore.
 const bytes=new Uint8Array(input),view=new DataView(bytes.buffer);
 if(!magic.every((byte,i)=>bytes[i]===byte))throw Error('This is not a Second Life DOS machine-state file.');
 const length=view.getUint32(8,true);if(length<2||length>4096||12+length>bytes.length)throw Error('Invalid DOS machine-state manifest.');
 let metadata;try{metadata=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(12,12+length)));}catch{throw Error('Invalid DOS machine-state manifest.');}
 if(!metadata||keys.length!==Object.keys(metadata).length||keys.some(key=>!Object.hasOwn(metadata,key))||metadata.format!=='second-life-dos-state'||metadata.version!==1||metadata.runtime!==DOS_RUNTIME_BUILD||metadata.memoryBytes!==32*1024*1024||metadata.vgaBytes!==4*1024*1024)throw Error('This DOS state belongs to a different runtime or machine configuration.');
 if(metadata.diskLength!==DOS_DISK_BYTES||!Number.isSafeInteger(metadata.stateLength)||metadata.stateLength<20||metadata.stateLength>DOS_MAX_STATE_BYTES||12+length+metadata.diskLength+metadata.stateLength!==bytes.length||![metadata.diskSha256,metadata.stateSha256].every(value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value)))throw Error('Invalid DOS machine-state lengths or hashes.');
 const disk=bytes.slice(12+length,12+length+metadata.diskLength),state=bytes.slice(12+length+metadata.diskLength),speaker=speakerState(metadata.speaker);
 if(await sha256(disk)!==metadata.diskSha256||await sha256(state)!==metadata.stateSha256)throw Error('The DOS machine-state file failed its SHA-256 integrity check.');
 copyDosDisk(disk);validateV86State(state);return {disk,state,speaker};
}
