// SPDX-License-Identifier: GPL-2.0-or-later
// Run against a temporary native test link additionally exporting
// _file_system_get_image and _disk_image_write_sector. No proprietary ROMs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const filename=process.argv[2];
if(!filename)throw Error('Pass absolute test vice.mjs path');
const create=(await import(pathToFileURL(filename))).default;
const m=await create({wasmBinary:await readFile(filename.replace(/\.mjs$/,'.wasm')),print:()=>{},printErr:()=>{}});
for(const path of ['/system','/system/vice','/system/vice/C64','/save','/content'])m.FS.mkdir(path);
for(const [src,dest] of [['basic_generic.rom','basic-901226-01.bin'],['kernal_generic.rom','kernal-901227-03.bin'],['chargen_openroms.rom','chargen-901225-01.bin']]){
 const data=await readFile(new URL('../../src/vendor/open-roms/'+src,import.meta.url));
 m.FS.writeFile('/system/vice/'+dest,data);m.FS.writeFile('/system/vice/C64/'+dest,data);
}
assert.equal(m._sl_init(0,0),1);assert.equal(m._sl_load(0),1);assert.equal(m._sl_protect_disks(),1);
for(let i=0;i<150;i++)assert.equal(m._sl_frame(),1);
const str=(s,fn)=>{const p=m._malloc(s.length+1);try{m.stringToUTF8(s,p,s.length+1);return fn(p);}finally{m._free(p);}};
const mount=s=>str(s,p=>m._sl_disk_attach(8,p));
const original=new Uint8Array(174848);m.FS.writeFile('/content/WORKBENCH.d64',original);
assert.equal(m._sl_disk_writable(8,1),0);assert.equal(mount('/content/other.d64'),0);
assert.equal(mount('/content/WORKBENCH.d64'),1);assert.equal(m._sl_disk_flush(8),1);
const data=m._malloc(256),addr=m._malloc(8);
try{
 new DataView(m.HEAPU8.buffer).setUint32(addr,1,true);new DataView(m.HEAPU8.buffer).setUint32(addr+4,0,true);
 m.HEAPU8.fill(0x5a,data,data+256);
 const write=()=>m._disk_image_write_sector(m._file_system_get_image(8,0),data,addr);
 assert.ok(write()<0,'read-only image rejects native sector write');
 assert.equal(m._sl_disk_writable(8,1),1);assert.equal(write(),0);assert.equal(m._sl_disk_flush(8),1);
 let bytes=m.FS.readFile('/content/WORKBENCH.d64');assert.ok(bytes.subarray(0,256).every(b=>b===0x5a));assert.equal(bytes.length,174848);
 assert.equal(m._sl_disk_writable(8,0),1);assert.ok(write()<0);
 assert.equal(m._sl_disk_detach(8),1);assert.equal(mount('/content/WORKBENCH.d64'),1);
 assert.deepEqual(m.FS.readFile('/content/WORKBENCH.d64'),bytes);
 assert.equal(m._sl_disk_writable(7,1),0);assert.equal(m._sl_disk_writable(8,2),0);assert.equal(m._sl_disk_flush(12),0);
 assert.equal(m._sl_disk_detach(8),1);
 // A valid D81 disguised with the canonical D64 filename is rejected by type.
 m.FS.writeFile('/content/WORKBENCH.d64',new Uint8Array(819200));assert.equal(mount('/content/WORKBENCH.d64'),0);assert.equal(m._sl_disk_writable(8,1),0);
 console.log('PASS real native D64 opt-in, write protection, sector persistence, flush, remount, bounds, disguised-format rejection');
}finally{m._free(data);m._free(addr);}
