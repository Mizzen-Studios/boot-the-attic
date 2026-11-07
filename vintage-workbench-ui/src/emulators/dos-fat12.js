// SPDX-License-Identifier: MIT
// Bounded FAT12 floppy support. Existing images are copied, never reformatted.
export const DOS_DISK_BYTES=2949120;
export const DOS_FLOPPY_GEOMETRIES=Object.freeze([
 {bytes:368640,label:'360 KiB',sectorsPerCluster:2,rootEntries:112,fatSectors:2,sectorsPerTrack:9,media:0xFD},
 {bytes:737280,label:'720 KiB',sectorsPerCluster:2,rootEntries:112,fatSectors:3,sectorsPerTrack:9,media:0xF9},
 {bytes:1228800,label:'1.2 MiB',sectorsPerCluster:1,rootEntries:224,fatSectors:7,sectorsPerTrack:15,media:0xF9},
 {bytes:1474560,label:'1.44 MiB',sectorsPerCluster:1,rootEntries:224,fatSectors:9,sectorsPerTrack:18,media:0xF0},
 {bytes:DOS_DISK_BYTES,label:'2.88 MiB',sectorsPerCluster:2,rootEntries:240,fatSectors:9,sectorsPerTrack:36,media:0xF0},
].map(Object.freeze));
export const isDosDiskSize=bytes=>DOS_FLOPPY_GEOMETRIES.some(g=>g.bytes===bytes);
export function dosGeometry(bytes=DOS_DISK_BYTES){
 const g=DOS_FLOPPY_GEOMETRIES.find(g=>g.bytes===bytes);
 if(!g)throw Error('Unsupported DOS floppy geometry. Choose 360/720 KiB or 1.2/1.44/2.88 MiB.');
 const root=(1+2*g.fatSectors)*512,data=root+Math.ceil(g.rootEntries*32/512)*512,cluster=g.sectorsPerCluster*512;
 return {...g,root,data,cluster,clusters:Math.floor((g.bytes-data)/cluster)};
}
export function inspectFat12(disk){
 if(!(disk instanceof Uint8Array))throw Error('DOS floppy geometry requires bytes.');
 const g=dosGeometry(disk.length),v=new DataView(disk.buffer,disk.byteOffset,disk.byteLength);
 if(v.getUint16(11,true)!==512||disk[13]!==g.sectorsPerCluster||v.getUint16(14,true)!==1||disk[16]!==2||v.getUint16(17,true)!==g.rootEntries||v.getUint16(19,true)!==disk.length/512||disk[21]!==g.media||v.getUint16(22,true)!==g.fatSectors||v.getUint16(24,true)!==g.sectorsPerTrack||v.getUint16(26,true)!==2||v.getUint32(28,true)!==0||v.getUint32(32,true)!==0)throw Error('DOS changed its disk geometry.');
 return g;
}
const shortName=name=>{if(typeof name!=='string'||!/^[A-Z0-9_]{1,8}(\.[A-Z0-9_]{1,3})?$/.test(name))throw Error('Invalid DOS filename: '+name);const [base,ext='']=name.split('.');return base.padEnd(8)+ext.padEnd(3);};
export function createFat12(boot,files,byteLength=DOS_DISK_BYTES){
 if(!(boot instanceof Uint8Array)||boot.length!==512)throw Error('Expected a 512-byte FreeDOS boot sector.');
 if(!Array.isArray(files))throw Error('DOS files must be an array.');
 const g=dosGeometry(byteLength),disk=new Uint8Array(g.bytes),view=new DataView(disk.buffer);disk.set(boot);
 view.setUint16(11,512,true);disk[13]=g.sectorsPerCluster;view.setUint16(14,1,true);disk[16]=2;view.setUint16(17,g.rootEntries,true);view.setUint16(19,g.bytes/512,true);disk[21]=g.media;view.setUint16(22,g.fatSectors,true);view.setUint16(24,g.sectorsPerTrack,true);view.setUint16(26,2,true);view.setUint32(28,0,true);view.setUint32(32,0,true);disk[36]=0;
 let next=2,index=0;disk.set([g.media,0xFF,0xFF],512);
 function fat(cluster,value){const off=512+(cluster*3>>1);if(cluster&1){disk[off]=(disk[off]&15)|(value<<4&240);disk[off+1]=value>>4;}else{disk[off]=value&255;disk[off+1]=(disk[off+1]&240)|(value>>8&15);}}
 const seen=new Set();for(const {name,contents} of files){
  if(!(contents instanceof Uint8Array))throw Error('DOS file contents must be bytes.');
  const short=shortName(name);if(seen.has(short)||index>=g.rootEntries)throw Error('Duplicate or excessive DOS files.');seen.add(short);
  const count=Math.ceil(contents.length/g.cluster);if(next-2+count>g.clusters)throw Error('The ephemeral DOS disk is full.');
  const at=g.root+index++*32;disk.set(new TextEncoder().encode(short),at);disk[at+11]=0x20;view.setUint16(at+26,contents.length?next:0,true);view.setUint32(at+28,contents.length,true);
  for(let i=0;i<count;i++){disk.set(contents.subarray(i*g.cluster,(i+1)*g.cluster),g.data+(next-2)*g.cluster);fat(next,i===count-1?0xFFF:next+1);next++;}
 }
 disk.set(disk.subarray(512,512+g.fatSectors*512),512+g.fatSectors*512);return disk;
}
export function readFat12(disk){
 const g=inspectFat12(disk),view=new DataView(disk.buffer,disk.byteOffset,disk.byteLength),files=new Map();
 for(let at=g.root;at<g.root+g.rootEntries*32;at+=32){
  if(!disk[at])break;if(disk[at]===0xE5||disk[at+11]&0x18)continue;
  const base=new TextDecoder().decode(disk.subarray(at,at+8)).trim(),ext=new TextDecoder().decode(disk.subarray(at+8,at+11)).trim(),name=base+(ext?'.'+ext:''),size=view.getUint32(at+28,true),first=view.getUint16(at+26,true);
  if(files.has(name))throw Error('Duplicate DOS directory entry: '+name);
  files.set(name,{name,size,read(max=131072){
   if(!Number.isSafeInteger(max)||max<0||max>g.bytes)throw Error('Invalid DOS read limit.');if(size>max)throw Error('DOS file exceeds read limit: '+name);
   const out=new Uint8Array(size),seen=new Set();let c=first,pos=0;
   while(pos<size){if(c<2||c>=0xFF0||c>=g.clusters+2||seen.has(c))throw Error('Invalid FAT12 chain: '+name);seen.add(c);const n=Math.min(g.cluster,size-pos);out.set(disk.subarray(g.data+(c-2)*g.cluster,g.data+(c-2)*g.cluster+n),pos);pos+=n;const o=512+(c*3>>1),v=disk[o]|disk[o+1]<<8;c=c&1?v>>4:v&0xFFF;}
   if(size&&c<0xFF8)throw Error('Invalid FAT12 chain terminator: '+name);
   return out;
  }});
 }return files;
}
