// SPDX-License-Identifier: MIT
// Bounded ISO9660 data media. No mounting, host execution, repair or conversion.
export const DOS_ISO_SECTOR_BYTES=2048;
export const DOS_MAX_ISO_BYTES=32*1024*1024;
export const DOS_CD_PROFILE='second-life-atapi-readonly-1';
const BLOCK=2048,MAX_ENTRIES=4096,MAX_DIRECTORIES=128;
export const isDosIsoSize=size=>Number.isSafeInteger(size)&&size>=19*BLOCK&&size<=DOS_MAX_ISO_BYTES&&size%BLOCK===0;
export function inspectDosIso(bytes){
 if(!(bytes instanceof Uint8Array)||!isDosIsoSize(bytes.length))throw Error('Choose a 2048-byte-sector ISO9660 image of at most 32 MiB.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),text=new TextDecoder('ascii'),blocks=bytes.length/BLOCK;
 const both16=at=>{const n=v.getUint16(at,true);if(n!==v.getUint16(at+2,false))throw Error('ISO9660 byte-order fields disagree.');return n;};
 const both32=at=>{const n=v.getUint32(at,true);if(n!==v.getUint32(at+4,false))throw Error('ISO9660 byte-order fields disagree.');return n;};
 const extent=(sector,length)=>{if(!Number.isSafeInteger(length)||length<0||sector>blocks||length>bytes.length||(length&&sector<18)||sector*BLOCK+length>bytes.length)throw Error('ISO9660 extent exceeds the image bounds.');};
 let pvd=-1,ended=false;
 for(let sector=16;sector<Math.min(blocks,80);sector++){
  const at=sector*BLOCK;if(text.decode(bytes.subarray(at+1,at+6))!=='CD001'||bytes[at+6]!==1)throw Error('Invalid ISO9660 volume descriptor.');
  const type=bytes[at];if(type===1){if(pvd!==-1)throw Error('Multiple ISO9660 primary volumes are unsupported.');pvd=at;}else if(type===255){ended=true;break;}else if(![0,2,3].includes(type))throw Error('Unsupported ISO9660 volume descriptor.');
 }
 if(pvd<0||!ended)throw Error('The ISO9660 primary volume or terminator is missing.');
 if(both32(pvd+80)!==blocks||both16(pvd+120)!==1||both16(pvd+124)!==1||both16(pvd+128)!==BLOCK)throw Error('Only a complete, single-volume ISO9660 image with 2048-byte sectors is supported.');
 const pathLength=both32(pvd+132),pathL=v.getUint32(pvd+140,true),pathM=v.getUint32(pvd+148,false);
 if(pathLength<10||pathLength>65536)throw Error('ISO9660 path table is outside the supported limits.');extent(pathL,pathLength);extent(pathM,pathLength);
 function pathTable(sector,little){
  const entries=[],end=sector*BLOCK+pathLength;let at=sector*BLOCK;
  while(at<end){const length=bytes[at],size=8+length+(length%2);if(!length||at+size>end||bytes[at+1]||entries.length>=MAX_DIRECTORIES)throw Error('Invalid ISO9660 path table.');const extentSector=v.getUint32(at+2,little),parent=v.getUint16(at+6,little),name=text.decode(bytes.subarray(at+8,at+8+length));extent(extentSector,BLOCK);if(parent<1||parent>entries.length+1||(!entries.length&&(length!==1||bytes[at+8]!==0))||(entries.length&&!/^[A-Za-z0-9_. -]+$/.test(name)))throw Error('Invalid ISO9660 path-table entry.');entries.push({sector:extentSector,parent,name});at+=size;}
  return entries;
 }
 const paths=pathTable(pathL,true);if(JSON.stringify(paths)!==JSON.stringify(pathTable(pathM,false)))throw Error('ISO9660 path tables disagree.');
 const files=new Map(),directories=new Set();let records=0;
 function record(at,limit){
  const size=bytes[at];if(size<34||at+size>limit||size>(BLOCK-at%BLOCK))throw Error('Invalid ISO9660 directory record bounds.');
  const nameLength=bytes[at+32];if(!nameLength||size<33+nameLength+(nameLength%2===0?1:0)||bytes[at+1]||bytes[at+26]||bytes[at+27]||bytes[at+25]&0x80||both16(at+28)!==1)throw Error('Unsupported ISO9660 directory record layout.');
  const sector=both32(at+2),length=both32(at+10);extent(sector,length);
  const special=nameLength===1&&bytes[at+33]<=1,name=special?'':text.decode(bytes.subarray(at+33,at+33+nameLength));
  if(!special&&(!/^[A-Za-z0-9_.; -]+$/.test(name)||name==='.'||name==='..'))throw Error('Unsupported ISO9660 filename.');
  return {size,sector,length,name,special,directory:!!(bytes[at+25]&2)};
 }
 const root=record(pvd+156,pvd+190);if(!root.directory||!root.special||bytes[pvd+189]!==0||!root.length||root.length%BLOCK||paths[0].sector!==root.sector)throw Error('Invalid ISO9660 root directory.');
 function visit(dir,path,depth){
  if(depth>8||directories.size>=MAX_DIRECTORIES||directories.has(dir.sector)||!dir.length||dir.length%BLOCK)throw Error('ISO9660 directory tree is cyclic or exceeds supported limits.');directories.add(dir.sector);
  const end=dir.sector*BLOCK+dir.length,names=new Set();let at=dir.sector*BLOCK;
  while(at<end){if(!bytes[at]){at=Math.min(end,(Math.floor(at/BLOCK)+1)*BLOCK);continue;}if(++records>MAX_ENTRIES)throw Error('Too many ISO9660 directory records.');const entry=record(at,end);at+=entry.size;if(entry.special)continue;const name=entry.name.replace(/;[0-9]+$/,'').toUpperCase(),full=path+name;if(!name||names.has(name)||files.has(full))throw Error('Duplicate ISO9660 filename.');names.add(name);
   if(entry.directory){visit(entry,full+'/',depth+1);}else files.set(full,{name:full,size:entry.length,read(max=2*1024*1024){if(!Number.isSafeInteger(max)||max<0||max>DOS_MAX_ISO_BYTES||entry.length>max)throw Error('ISO9660 file exceeds the read limit.');return bytes.slice(entry.sector*BLOCK,entry.sector*BLOCK+entry.length);}});
  }
 }
 visit(root,'',0);if(paths.length!==directories.size||paths.some(p=>!directories.has(p.sector)))throw Error('ISO9660 path table does not match its directory tree.');return {byteLength:bytes.length,volumeLabel:text.decode(bytes.subarray(pvd+40,pvd+72)).trim(),files};
}
export function copyDosIso(bytes){
 if(!(bytes instanceof Uint8Array)||!isDosIsoSize(bytes.length))throw Error('Choose a 2048-byte-sector ISO9660 image of at most 32 MiB.');
 const own=new Uint8Array(bytes);inspectDosIso(own);return own;
}
