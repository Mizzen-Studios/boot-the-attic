// SPDX-License-Identifier: MIT
// Bounded data-only FAT16 hard disks. Imported images are copied, never repaired.
export const DOS_HARD_DISK_SIZES=Object.freeze([8,16,32].map(mib=>Object.freeze({mib,bytes:mib*1024*1024,label:mib+' MiB'})));
export const DOS_MAX_HARD_DISK_BYTES=32*1024*1024;
export const isDosHardDiskSize=bytes=>DOS_HARD_DISK_SIZES.some(g=>g.bytes===bytes);
const SECTOR=512,PARTITION_LBA=63,ROOT_ENTRIES=512,SPC=2,HEADS=16,SECTORS_PER_TRACK=63;
export function fat16Geometry(bytes=8*1024*1024){
 if(!isDosHardDiskSize(bytes))throw Error('Choose a bounded 8, 16 or 32 MiB FAT16 hard-disk image.');
 const partitionSectors=bytes/SECTOR-PARTITION_LBA;
 let fatSectors=1;
 while(fatSectors*SECTOR/2<Math.floor((partitionSectors-1-2*fatSectors-ROOT_ENTRIES/16)/SPC)+2)fatSectors++;
 const boot=PARTITION_LBA*SECTOR,fat=boot+SECTOR,root=fat+2*fatSectors*SECTOR,data=root+ROOT_ENTRIES*32,cluster=SPC*SECTOR,clusters=Math.floor((bytes-data)/cluster);
 if(clusters<4085||clusters>=65525)throw Error('Invalid FAT16 cluster count.');
 return {bytes,boot,fat,root,data,cluster,clusters,fatSectors,partitionSectors};
}
function chs(lba){const cylinder=Math.floor(lba/(HEADS*SECTORS_PER_TRACK)),head=Math.floor(lba/SECTORS_PER_TRACK)%HEADS,sector=lba%SECTORS_PER_TRACK+1;return [head,sector|((cylinder>>2)&0xC0),cylinder&255];}
export function inspectFat16(bytes){
 if(!(bytes instanceof Uint8Array))throw Error('FAT16 hard-disk images require bytes.');
 const g=fat16Geometry(bytes.length),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),b=g.boot;
 if(bytes[510]!==0x55||bytes[511]!==0xAA||![0,0x80].includes(bytes[446])||![0x04,0x06].includes(bytes[450])||v.getUint32(454,true)!==PARTITION_LBA||v.getUint32(458,true)!==g.partitionSectors||bytes.subarray(462,510).some(x=>x!==0))throw Error('Unsupported FAT16 partition layout. Use one bounded primary partition at sector 63.');
 if(bytes[b+510]!==0x55||bytes[b+511]!==0xAA||v.getUint16(b+11,true)!==512||bytes[b+13]!==SPC||v.getUint16(b+14,true)!==1||bytes[b+16]!==2||v.getUint16(b+17,true)!==ROOT_ENTRIES||v.getUint16(b+19,true)!==g.partitionSectors||bytes[b+21]!==0xF8||v.getUint16(b+22,true)!==g.fatSectors||v.getUint16(b+24,true)!==SECTORS_PER_TRACK||v.getUint16(b+26,true)!==HEADS||v.getUint32(b+28,true)!==PARTITION_LBA||v.getUint32(b+32,true)!==0)throw Error('Unsupported FAT16 filesystem geometry. The image was not changed.');
 return g;
}
export function copyDosHardDisk(bytes){
 if(!(bytes instanceof Uint8Array)||!isDosHardDiskSize(bytes.length))throw Error('Choose a bounded 8, 16 or 32 MiB FAT16 hard-disk image.');
 const owned=new Uint8Array(bytes);inspectFat16(owned);return owned;
}
const shortName=name=>{if(typeof name!=='string'||!/^[A-Z0-9_]{1,8}(\.[A-Z0-9_]{1,3})?$/.test(name))throw Error('Use uppercase DOS 8.3 names for FAT16 data files.');const [base,ext='']=name.split('.');return base.padEnd(8)+ext.padEnd(3);};
export function createDosHardDisk(bytes=8*1024*1024,files=[]){
 const g=fat16Geometry(bytes),disk=new Uint8Array(bytes),v=new DataView(disk.buffer),b=g.boot,enc=new TextEncoder();
 if(!Array.isArray(files)||files.length>ROOT_ENTRIES)throw Error('Too many FAT16 root-directory files.');
 disk.set([0xCD,0x18,0xEB,0xFE]);disk.set([0x55,0xAA],510);disk.set(chs(PARTITION_LBA),447);disk[450]=0x06;disk.set(chs(bytes/512-1),451);v.setUint32(454,PARTITION_LBA,true);v.setUint32(458,g.partitionSectors,true);
 disk.set([0xEB,0x3C,0x90],b);disk.set(enc.encode('SLFAT16 '),b+3);v.setUint16(b+11,512,true);disk[b+13]=SPC;v.setUint16(b+14,1,true);disk[b+16]=2;v.setUint16(b+17,ROOT_ENTRIES,true);v.setUint16(b+19,g.partitionSectors,true);disk[b+21]=0xF8;v.setUint16(b+22,g.fatSectors,true);v.setUint16(b+24,SECTORS_PER_TRACK,true);v.setUint16(b+26,HEADS,true);v.setUint32(b+28,PARTITION_LBA,true);disk[b+36]=0x80;disk[b+38]=0x29;v.setUint32(b+39,0x534C0016,true);disk.set(enc.encode('SECOND LIFE'),b+43);disk.set(enc.encode('FAT16   '),b+54);
 // Data-only volume: no OS boot code is bundled or implied.
 disk.set([0xCD,0x18,0xEB,0xFE],b+62);disk.set([0x55,0xAA],b+510);
 v.setUint16(g.fat,0xFFF8,true);v.setUint16(g.fat+2,0xFFFF,true);
 let next=2,index=0;const names=new Set();
 for(const {name,contents} of files){const short=shortName(name);if(names.has(short))throw Error('Duplicate FAT16 filename.');names.add(short);if(!(contents instanceof Uint8Array))throw Error('FAT16 file contents must be bytes.');const count=Math.ceil(contents.length/g.cluster);if(next-2+count>g.clusters)throw Error('The FAT16 data disk is full.');const at=g.root+32*index++;disk.set(enc.encode(short),at);disk[at+11]=0x20;v.setUint16(at+26,count?next:0,true);v.setUint32(at+28,contents.length,true);for(let i=0;i<count;i++){disk.set(contents.subarray(i*g.cluster,(i+1)*g.cluster),g.data+(next-2)*g.cluster);v.setUint16(g.fat+2*next,i===count-1?0xFFFF:next+1,true);next++;}}
 disk.set(disk.subarray(g.fat,g.fat+g.fatSectors*512),g.fat+g.fatSectors*512);return disk;
}
export function readFat16(disk){
 const g=inspectFat16(disk),v=new DataView(disk.buffer,disk.byteOffset,disk.byteLength),files=new Map(),decode=new TextDecoder();
 for(let at=g.root;at<g.root+ROOT_ENTRIES*32;at+=32){if(!disk[at])break;if(disk[at]===0xE5||disk[at+11]&0x18)continue;const base=decode.decode(disk.subarray(at,at+8)).trim(),ext=decode.decode(disk.subarray(at+8,at+11)).trim(),name=base+(ext?'.'+ext:''),size=v.getUint32(at+28,true),first=v.getUint16(at+26,true);if(files.has(name))throw Error('Duplicate FAT16 directory entry.');
  files.set(name,{name,size,read(max=2*1024*1024){if(!Number.isSafeInteger(max)||max<0||max>g.bytes||size>max)throw Error('FAT16 file exceeds the read limit.');const out=new Uint8Array(size),seen=new Set();let cluster=first,pos=0;while(pos<size){if(cluster<2||cluster>=g.clusters+2||cluster>=0xFFF0||seen.has(cluster))throw Error('Invalid FAT16 cluster chain.');seen.add(cluster);const n=Math.min(g.cluster,size-pos);out.set(disk.subarray(g.data+(cluster-2)*g.cluster,g.data+(cluster-2)*g.cluster+n),pos);pos+=n;cluster=v.getUint16(g.fat+2*cluster,true);}if(size&&cluster<0xFFF8)throw Error('Invalid FAT16 chain terminator.');return out;}});
 }return files;
}
