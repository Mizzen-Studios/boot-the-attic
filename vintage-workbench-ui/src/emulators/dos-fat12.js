// Original ephemeral 2.88 MB FAT12 image builder/reader. No downloaded disk image.
export const DOS_DISK_BYTES=2949120;
const SIZE=DOS_DISK_BYTES, SECTOR=512, FAT_SECTORS=9, ROOT_ENTRIES=240;
const ROOT=(1+2*FAT_SECTORS)*SECTOR, DATA=ROOT+ROOT_ENTRIES*32, CLUSTER=1024;
const encodeName=name=>{if(!/^[A-Z0-9_]{1,8}(\.[A-Z0-9_]{1,3})?$/.test(name))throw Error('Invalid DOS filename: '+name);const [base,ext='']=name.split('.');return base.padEnd(8)+ext.padEnd(3);};
function shortName(name){return encodeName(name);}
export function createFat12(boot, files){
 if(!(boot instanceof Uint8Array)||boot.length!==512)throw Error('Expected a 512-byte FreeDOS boot sector.');
 const disk=new Uint8Array(SIZE), view=new DataView(disk.buffer);disk.set(boot);
 view.setUint16(11,512,true);disk[13]=2;view.setUint16(14,1,true);disk[16]=2;view.setUint16(17,ROOT_ENTRIES,true);view.setUint16(19,SIZE/512,true);disk[21]=0xF0;view.setUint16(22,FAT_SECTORS,true);view.setUint16(24,36,true);view.setUint16(26,2,true);view.setUint32(28,0,true);view.setUint32(32,0,true);disk[36]=0;
 let next=2,index=0;disk.set([0xF0,0xFF,0xFF],512);
 function fat(cluster,value){const off=512+(cluster*3>>1);if(cluster&1){disk[off]=(disk[off]&15)|(value<<4&240);disk[off+1]=value>>4;}else{disk[off]=value&255;disk[off+1]=(disk[off+1]&240)|(value>>8&15);}}
 const seen=new Set();for(const {name,contents} of files){
  if(!(contents instanceof Uint8Array))throw Error('DOS file contents must be bytes.');
  const short=shortName(name);if(seen.has(short)||index>=ROOT_ENTRIES)throw Error('Duplicate or excessive DOS files.');seen.add(short);
  const at=ROOT+index++*32;disk.set(new TextEncoder().encode(short),at);disk[at+11]=0x20;view.setUint16(at+26,contents.length?next:0,true);view.setUint32(at+28,contents.length,true);
  const count=Math.ceil(contents.length/CLUSTER);if(DATA+(next-2+count)*CLUSTER>SIZE)throw Error('The ephemeral DOS disk is full.');
  for(let i=0;i<count;i++){disk.set(contents.subarray(i*CLUSTER,(i+1)*CLUSTER),DATA+(next-2)*CLUSTER);fat(next,i===count-1?0xFFF:next+1);next++;}
 }
 disk.set(disk.subarray(512,512+FAT_SECTORS*512),512+FAT_SECTORS*512);return disk;
}
export function readFat12(disk){
 if(!(disk instanceof Uint8Array)||disk.length!==SIZE)throw Error('DOS changed its disk geometry.');
 const view=new DataView(disk.buffer,disk.byteOffset,disk.byteLength), files=new Map();
 if(disk.length!==SIZE||view.getUint16(11,true)!==512||disk[13]!==2||view.getUint16(17,true)!==ROOT_ENTRIES||view.getUint16(22,true)!==FAT_SECTORS||view.getUint16(14,true)!==1||disk[16]!==2||view.getUint16(19,true)!==SIZE/SECTOR||view.getUint32(32,true)!==0||disk[21]!==0xF0||view.getUint16(24,true)!==36||view.getUint16(26,true)!==2||view.getUint32(28,true)!==0)throw Error('DOS changed its disk geometry.');
 for(let at=ROOT;at<DATA;at+=32){if(!disk[at])break;if(disk[at]===0xE5||disk[at+11]&0x18)continue;const base=new TextDecoder().decode(disk.subarray(at,at+8)).trim(),ext=new TextDecoder().decode(disk.subarray(at+8,at+11)).trim();const name=base+(ext?'.'+ext:''),size=view.getUint32(at+28,true),first=view.getUint16(at+26,true);
  files.set(name,{name,size,read(max=131072){if(!Number.isSafeInteger(max)||max<0||max>SIZE)throw Error('Invalid DOS read limit.');if(size>max)throw Error('DOS file exceeds read limit: '+name);const out=new Uint8Array(size),seen=new Set();let c=first,pos=0;while(pos<size){if(c<2||c>=0xFF0||seen.has(c)||DATA+(c-2)*CLUSTER+CLUSTER>disk.length)throw Error('Invalid FAT12 chain: '+name);seen.add(c);const n=Math.min(CLUSTER,size-pos);out.set(disk.subarray(DATA+(c-2)*CLUSTER,DATA+(c-2)*CLUSTER+n),pos);pos+=n;const o=512+(c*3>>1),v=disk[o]|disk[o+1]<<8;c=c&1?v>>4:v&0xFFF;}return out;}});
 }return files;
}
