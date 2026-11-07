// SPDX-License-Identifier: MIT
// Versioned, integrity-checked machine states, including the writable floppy.
import {DOS_RUNTIME_BUILD,sha256} from './v86-dos-session.js';
import {copyDosIso,isDosIsoSize,DOS_MAX_ISO_BYTES,DOS_CD_PROFILE} from './dos-iso.mjs';
import {copyDosHardDisk,isDosHardDiskSize,DOS_MAX_HARD_DISK_BYTES} from './dos-fat16.mjs';
import {copyDosDisk,DOS_DISK_BYTES,isDosDiskSize} from './dos-media.mjs';
export const DOS_MAX_STATE_BYTES=112*1024*1024;
export const DOS_MAX_SNAPSHOT_BYTES=DOS_MAX_STATE_BYTES+2*DOS_DISK_BYTES+DOS_MAX_HARD_DISK_BYTES+DOS_MAX_ISO_BYTES+4096;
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
 // Pinned v86 save_state emits ordered, aligned, non-overlapping buffers.
 // restore_state slices every table entry, so merely checking each range lets a
 // small hostile input multiply allocations through repeated overlapping ranges.
 let next=0;
 for(const info of metadata.buffer_infos){
  if(!info||Object.keys(info).length!==2||!Number.isSafeInteger(info.offset)||!Number.isSafeInteger(info.length)||info.offset!==next||info.length<0||base+info.offset+info.length>bytes.length)throw Error('The v86 machine-state buffers exceed or overlap the saved payload.');
  next=Math.ceil((info.offset+info.length)/4)*4;
 }
 if(base+next!==bytes.length)throw Error('The v86 machine-state buffer layout is not canonical.');
 // restore_state dispatches serialized objects to typed-array constructors.
 // A forged numeric `args` could allocate gigabytes without any payload bytes.
 const widths={Uint8Array:1,Int8Array:1,Uint16Array:2,Int16Array:2,Uint32Array:4,Int32Array:4,Float32Array:4,Float64Array:8};let nodes=0;
 function visit(value,depth=0){
  if(++nodes>100000||depth>128)throw Error('The v86 machine-state structure exceeds supported limits.');
  if(value===null||['string','boolean'].includes(typeof value))return;
  if(typeof value==='number'){if(!Number.isFinite(value))throw Error('Invalid v86 state number.');return;}
  if(Array.isArray(value)){for(const item of value)visit(item,depth+1);return;}
  if(!value||typeof value!=='object'||Object.keys(value).length!==2)throw Error('Invalid v86 state descriptor.');
  if(value.__state_type__==='Map'){
   if(!Array.isArray(value.args)||value.args.some(pair=>!Array.isArray(pair)||pair.length!==2))throw Error('Invalid v86 Map descriptor.');
   visit(value.args,depth+1);return;
  }
  if(!Object.hasOwn(widths,value.__state_type__)||!Number.isSafeInteger(value.buffer_id)||value.buffer_id<0||value.buffer_id>=metadata.buffer_infos.length||!Object.hasOwn(value,'buffer_id')||metadata.buffer_infos[value.buffer_id].length%widths[value.__state_type__])throw Error('Invalid v86 typed-array descriptor.');
 }
 visit(metadata.state);
 return bytes;
}
const speakerState=value=>{
 if(!value||typeof value.enabled!=='boolean'||!Number.isFinite(value.frequency)||value.frequency<0||value.frequency>1193182)throw Error('The saved PC-speaker state is invalid.');
 return{enabled:value.enabled,frequency:value.frequency};
};
export async function encodeDosSnapshot({disk,diskB,hardDisk,iso,state,speaker={enabled:false,frequency:0}}){
 const ownDisk=copyDosDisk(disk),ownDiskB=diskB===undefined?null:copyDosDisk(diskB),ownHardDisk=hardDisk===undefined?null:copyDosHardDisk(hardDisk),ownIso=iso===undefined?null:copyDosIso(iso),ownState=validateV86State(new Uint8Array(state));
 const metadata={format:'second-life-dos-state',version:1,runtime:DOS_RUNTIME_BUILD,memoryBytes:32*1024*1024,vgaBytes:4*1024*1024,diskLength:ownDisk.length,stateLength:ownState.length,diskSha256:await sha256(ownDisk),stateSha256:await sha256(ownState),speaker:speakerState(speaker)};
 if(ownDiskB||ownHardDisk||ownIso){metadata.version=2;metadata.diskBLength=ownDiskB?.length||0;metadata.diskBSha256=ownDiskB?await sha256(ownDiskB):null;}
 if(ownHardDisk||ownIso){metadata.version=3;metadata.hardDiskLength=ownHardDisk?.length||0;metadata.hardDiskSha256=ownHardDisk?await sha256(ownHardDisk):null;}
 if(ownIso){metadata.version=4;metadata.isoLength=ownIso.length;metadata.isoSha256=await sha256(ownIso);metadata.cdromReadOnly=true;metadata.cdromProfile=DOS_CD_PROFILE;}
 const json=new TextEncoder().encode(JSON.stringify(metadata)),bytes=new Uint8Array(12+json.length+ownDisk.length+(ownDiskB?.length||0)+(ownHardDisk?.length||0)+(ownIso?.length||0)+ownState.length);
 bytes.set(magic);new DataView(bytes.buffer).setUint32(8,json.length,true);bytes.set(json,12);bytes.set(ownDisk,12+json.length);if(ownDiskB)bytes.set(ownDiskB,12+json.length+ownDisk.length);if(ownHardDisk)bytes.set(ownHardDisk,12+json.length+ownDisk.length+(ownDiskB?.length||0));if(ownIso)bytes.set(ownIso,12+json.length+ownDisk.length+(ownDiskB?.length||0)+(ownHardDisk?.length||0));bytes.set(ownState,12+json.length+ownDisk.length+(ownDiskB?.length||0)+(ownHardDisk?.length||0)+(ownIso?.length||0));return bytes;
}
export async function decodeDosSnapshot(input){
 if(!(input instanceof Uint8Array)||input.length<12||input.length>DOS_MAX_SNAPSHOT_BYTES)throw Error('Choose a supported .dosstate machine-state file (at most 182 MiB).');
 // Own bytes synchronously: caller mutation during hashing cannot alter restore.
 const bytes=new Uint8Array(input),view=new DataView(bytes.buffer);
 if(!magic.every((byte,i)=>bytes[i]===byte))throw Error('This is not a Second Life DOS machine-state file.');
 const length=view.getUint32(8,true);if(length<2||length>4096||12+length>bytes.length)throw Error('Invalid DOS machine-state manifest.');
 let metadata;try{metadata=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(12,12+length)));}catch{throw Error('Invalid DOS machine-state manifest.');}
 const expected=metadata?.version===4?[...keys,'diskBLength','diskBSha256','hardDiskLength','hardDiskSha256','isoLength','isoSha256','cdromReadOnly','cdromProfile']:metadata?.version===3?[...keys,'diskBLength','diskBSha256','hardDiskLength','hardDiskSha256']:metadata?.version===2?[...keys,'diskBLength','diskBSha256']:keys;
 if(!metadata||expected.length!==Object.keys(metadata).length||expected.some(key=>!Object.hasOwn(metadata,key))||metadata.format!=='second-life-dos-state'||![1,2,3,4].includes(metadata.version)||metadata.runtime!==DOS_RUNTIME_BUILD||metadata.memoryBytes!==32*1024*1024||metadata.vgaBytes!==4*1024*1024)throw Error('This DOS state belongs to a different runtime or machine configuration.');
 if(!isDosDiskSize(metadata.diskLength)||!Number.isSafeInteger(metadata.stateLength)||metadata.stateLength<20||metadata.stateLength>DOS_MAX_STATE_BYTES||12+length+metadata.diskLength+(metadata.version>=2?metadata.diskBLength:0)+(metadata.version>=3?metadata.hardDiskLength:0)+(metadata.version===4?metadata.isoLength:0)+metadata.stateLength!==bytes.length||![metadata.diskSha256,metadata.stateSha256].every(value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value)))throw Error('Invalid DOS machine-state lengths or hashes.');
 if(metadata.version>=2&&!(metadata.version>=3&&metadata.diskBLength===0&&metadata.diskBSha256===null)&&(!isDosDiskSize(metadata.diskBLength)||typeof metadata.diskBSha256!=='string'||!/^[0-9a-f]{64}$/.test(metadata.diskBSha256)))throw Error('Invalid DOS machine-state lengths or hashes.');
 if(metadata.version>=3&&!(metadata.version===4&&metadata.hardDiskLength===0&&metadata.hardDiskSha256===null)&&(!isDosHardDiskSize(metadata.hardDiskLength)||typeof metadata.hardDiskSha256!=='string'||!/^[0-9a-f]{64}$/.test(metadata.hardDiskSha256)))throw Error('Invalid DOS machine-state hard-disk lengths or hashes.');
 if(metadata.version===4&&(!isDosIsoSize(metadata.isoLength)||typeof metadata.isoSha256!=='string'||!/^[0-9a-f]{64}$/.test(metadata.isoSha256)||metadata.cdromReadOnly!==true||metadata.cdromProfile!==DOS_CD_PROFILE))throw Error('Invalid DOS CD state lengths, hashes or read-only profile.');
 const disk=bytes.slice(12+length,12+length+metadata.diskLength),diskB=metadata.version>=2&&metadata.diskBLength?bytes.slice(12+length+metadata.diskLength,12+length+metadata.diskLength+metadata.diskBLength):null,hardDisk=metadata.version>=3&&metadata.hardDiskLength?bytes.slice(12+length+metadata.diskLength+(diskB?.length||0),12+length+metadata.diskLength+(diskB?.length||0)+metadata.hardDiskLength):null,iso=metadata.version===4?bytes.slice(12+length+metadata.diskLength+(diskB?.length||0)+(hardDisk?.length||0),12+length+metadata.diskLength+(diskB?.length||0)+(hardDisk?.length||0)+metadata.isoLength):null,state=bytes.slice(12+length+metadata.diskLength+(diskB?.length||0)+(hardDisk?.length||0)+(iso?.length||0)),speaker=speakerState(metadata.speaker);
 if(await sha256(disk)!==metadata.diskSha256||await sha256(state)!==metadata.stateSha256||(diskB&&await sha256(diskB)!==metadata.diskBSha256)||(hardDisk&&await sha256(hardDisk)!==metadata.hardDiskSha256)||(iso&&await sha256(iso)!==metadata.isoSha256))throw Error('The DOS machine-state file failed its SHA-256 integrity check.');
 copyDosDisk(disk);if(diskB)copyDosDisk(diskB);if(hardDisk)copyDosHardDisk(hardDisk);if(iso)copyDosIso(iso);validateV86State(state);return {disk,state,speaker,...(diskB?{diskB}:{}),...(hardDisk?{hardDisk}:{}),...(iso?{iso}:{})};
}
