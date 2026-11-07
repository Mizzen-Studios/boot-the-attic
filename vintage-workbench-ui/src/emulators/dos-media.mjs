// SPDX-License-Identifier: MIT
// Bounded, root-directory DOS workspaces. Never evaluates imported host code.
import {createFat12,readFat12,DOS_DISK_BYTES,isDosDiskSize,dosGeometry} from './dos-fat12.js';
export {DOS_DISK_BYTES,isDosDiskSize};
export {DOS_FLOPPY_GEOMETRIES} from './dos-fat12.js';
export const DOS_MAX_FILE_BYTES=2*1024*1024;
export const DOS_MAX_WORKSPACE_FILES=200;
const reserved=new Set(['KERNEL.SYS','COMMAND.COM','FDCONFIG.SYS','CONFIG.SYS','AUTOEXEC.BAT','SLREADY.OK','GCDROM.SYS','SHSUCDX.COM']);
export function dosFilename(name){
 if(typeof name!=='string'||!/^[A-Za-z0-9_]{1,8}(\.[A-Za-z0-9_]{1,3})?$/.test(name))throw Error('Use DOS 8.3 names containing letters, digits or underscores; no folders.');
 const upper=name.toUpperCase(),base=upper.split('.')[0];
 if(/^(CON|PRN|AUX|NUL|CLOCK\$|COM[1-9]|LPT[1-9])$/.test(base))throw Error('DOS device names cannot be imported as files.');
 return upper;
}
export function validateDosExecutable(bytes,filename){
 const name=dosFilename(filename);
 if(!(bytes instanceof Uint8Array)||bytes.length<1)throw Error('DOS executables must contain bytes.');
 if(name.endsWith('.COM')){if(bytes.length>65280)throw Error('A DOS .COM program must contain 1–65,280 bytes.');return name;}
 if(!name.endsWith('.EXE'))throw Error('Choose a .COM or real-mode MZ .EXE entry program, or open the shell.');
 if(bytes.length<32||bytes.length>DOS_MAX_FILE_BYTES||bytes[0]!==0x4d||bytes[1]!==0x5a)throw Error('Choose a real-mode DOS MZ .EXE of 32 bytes to 2 MiB.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),last=view.getUint16(2,true),pages=view.getUint16(4,true),header=view.getUint16(8,true)*16;
 const image=(pages-1)*512+(last||512),reloc=view.getUint16(6,true),relocAt=view.getUint16(24,true);
 if(!pages||last>511||header<32||header>=image||image>bytes.length||(reloc&&relocAt<28)||relocAt+reloc*4>header)throw Error('The MZ executable header or relocation table is invalid.');
 for(let i=0;i<reloc;i++){const at=relocAt+i*4;if(view.getUint16(at,true)+view.getUint16(at+2,true)*16+2>image-header)throw Error('An MZ relocation points outside its load image.');}
 if(header>=64){const offset=view.getUint32(60,true);if(offset>=64&&offset+2<=bytes.length){const signature=String.fromCharCode(...bytes.subarray(offset,offset+4));if(/^(PE\x00\x00|NE|LE|LX)/.test(signature))throw Error('Windows and protected-mode executable formats are not supported by this DOS workspace.');}}
 return name;
}
export function prepareDosFiles(files,entry=null,geometryBytes=DOS_DISK_BYTES,{cdrom=false}={}){
 const geometry=dosGeometry(geometryBytes),bootEntries=cdrom?7:5;
 if(!Array.isArray(files)||files.length>DOS_MAX_WORKSPACE_FILES)throw Error('Import up to 200 root-directory DOS files.');
 if(files.length>geometry.rootEntries-bootEntries)throw Error('This floppy has room for at most '+(geometry.rootEntries-bootEntries)+' user files after reserving FreeDOS boot entries.');
 const seen=new Set(),owned=[];let allocated=0;
 for(const file of files){const name=dosFilename(file?.name);if(reserved.has(name))throw Error(name+' is reserved for the FreeDOS workspace.');if(seen.has(name))throw Error('Duplicate DOS filename: '+name);seen.add(name);
  const bytes=file?.contents;if(!(bytes instanceof Uint8Array)||bytes.length>DOS_MAX_FILE_BYTES)throw Error('Each DOS workspace file must be at most 2 MiB.');allocated+=Math.ceil(bytes.length/geometry.cluster)*geometry.cluster;if(allocated>geometryBytes-208896-(cdrom?12288:0))throw Error('The DOS file set exceeds the available workspace disk capacity.');owned.push({name,contents:bytes.slice()});}
 let launch=null;if(entry!==null&&entry!==undefined&&entry!==''){launch=dosFilename(entry);const file=owned.find(f=>f.name===launch);if(!file)throw Error('The DOS entry program is missing from the selected files.');validateDosExecutable(file.contents,launch);}
 // Use the actual allocator for bounds, including root entries and cluster slack.
 createFat12(new Uint8Array(512),[{name:'KERNEL.SYS',contents:new Uint8Array(65536)},{name:'COMMAND.COM',contents:new Uint8Array(131072)},{name:'FDCONFIG.SYS',contents:new Uint8Array(1024)},{name:'AUTOEXEC.BAT',contents:new Uint8Array(1024)},{name:'SLREADY.OK',contents:new Uint8Array(1024)},...(cdrom?[{name:'GCDROM.SYS',contents:new Uint8Array(4096)},{name:'SHSUCDX.COM',contents:new Uint8Array(8192)}]:[]),...owned],geometryBytes);
 return {files:owned,entry:launch};
}
export function validateDosDisk(bytes){
 if(!(bytes instanceof Uint8Array)||!isDosDiskSize(bytes.length))throw Error('Choose a supported FAT12 floppy .img (360/720 KiB or 1.2/1.44/2.88 MiB).');
 readFat12(bytes);
 if(bytes[510]!==0x55||bytes[511]!==0xaa)throw Error('The DOS workspace disk has no boot signature.');
 return bytes;
}
export function copyDosDisk(bytes){
 if(!(bytes instanceof Uint8Array)||!isDosDiskSize(bytes.length))throw Error('Choose a supported FAT12 floppy .img (360/720 KiB or 1.2/1.44/2.88 MiB).');
 return validateDosDisk(new Uint8Array(bytes));
}

// Data-only floppy, explicitly created by the user. Never modifies an import.
export function createDosDataDisk(geometryBytes=DOS_DISK_BYTES){
 const boot=new Uint8Array(512);boot.set([0x55,0xaa],510);
 return createFat12(boot,[],geometryBytes);
}
