// SPDX-License-Identifier: GPL-2.0-or-later
// Original 6502 CIO/SIO probe; no Atari DOS, original ROM, game, or host-sector API.
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL, fileURLToPath} from 'node:url';
import path from 'node:path';
import {makeAtr, makeDiskProbeXex, makeDiskProbeAtr, DISK_PROBE, diskProbePattern} from './disk-fixtures.mjs';
const root = path.dirname(fileURLToPath(import.meta.url));
const out = process.env.A8_OUT || path.join(root, 'build');
const reports = process.env.A8_DISK_REPORTS || path.join(out, 'disks');
const {default:create} = await import(pathToFileURL(path.join(out, 'atari800.mjs')));
const wasmBinary = await readFile(path.join(out, 'atari800.wasm'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {core:'Atari800 7.2.1 / Emscripten 4.0.10', firmware:'redistributable Altirra OS/BASIC',
  method:'Original 6502 program calls CIOV $E456 for E: output and SIOV $E459 for disk commands. No direct SIO C test hooks.', tests:[], evidence:{}};
const pass=name=>{report.tests.push(name);console.log('PASS',name)};
const ram=m=>m.HEAPU8.subarray(m._a8_ram(),m._a8_ram()+65536);
function frames(m,n){for(let i=0;i<n;i++)assert.equal(m._a8_frame(),0,`frame ${i}`)}
const state=m=>({pc:m._a8_pc(),frames:m._a8_frame_number(),ram:hash(ram(m)),
  screen:hash(m.HEAPU8.subarray(m._a8_screen(),m._a8_screen()+384*240)),samples:m._a8_audio_samples()});
function transfer(m,bytes,fn){const p=m._malloc(bytes.length);assert.ok(p);try{m.HEAPU8.set(bytes,p);const rc=fn(p,bytes.length);assert.deepEqual(m.HEAPU8.subarray(p,p+bytes.length),bytes,'upload bytes were modified');return rc}finally{m._free(p)}}
const mount=(m,bytes,writable=0,boot=0,basic=0)=>transfer(m,bytes,(p,n)=>m._a8_mount_atr(p,n,writable,boot,basic));
function snapshot(m){const before=state(m),size=m._a8_disk_size();assert.ok(size>0);const p=m._malloc(size+16);assert.ok(p);try{m.HEAPU8.fill(0xa5,p,p+size+16);assert.equal(m._a8_disk_copy(p,size),size);assert.ok(m.HEAPU8.subarray(p+size,p+size+16).every(v=>v===0xa5));const bytes=m.HEAPU8.slice(p,p+size);assert.deepEqual(state(m),before,'snapshot changed running machine');return bytes}finally{m._free(p)}}
const atr=(sectorSize=128,sectors=720,layout='logical',protectedHeader=false)=>makeAtr({sectorSize,sectors,layout,writeProtected:protectedHeader});
const probe=makeDiskProbeXex();
async function fresh(){const m=await create({wasmBinary,printErr:()=>{}});assert.equal(m._a8_init(44100),0);frames(m,180);return m}
function loadProbe(m){assert.equal(transfer(m,probe,(p,n)=>m._a8_load_xex(p,n)),0);let n=0;while((m._a8_loading()||ram(m)[0x4002]!==0x5a)&&n++<600)frames(m,1);assert.equal(m._a8_loading(),0);assert.equal(ram(m)[0x4002],0x5a);const r=ram(m),addr=r[88]+256*r[89],screen=Array.from(r.subarray(addr,addr+960),v=>String.fromCharCode((v&127)<64?(v&127)+32:(v&127)<96?(v&127)-64:v&127)).join('');assert.match(screen,/ORIGINAL SIO DISK PROBE/)}
function sio(m,command,{length=128,sector=4,fill=null,data=null}={}){const r=ram(m);assert.equal(r[0x4000],0);if(data)r.set(data,0x4200);r.set([0x31,1,command,[0x50,0x57,0x4f].includes(command)?0x80:0x40,0,0x42,15,0,length&255,length>>>8,sector&255,sector>>>8],0x4010);r[0x4001]=0;r[0x4003]=fill??0;r[0x4000]=fill===null?1:2;let n=0;while(ram(m)[0x4000]&&n++<180)frames(m,1);assert.equal(ram(m)[0x4000],0,'SIO did not finish');return {status:ram(m)[0x4001],data:ram(m).slice(0x4200,0x4200+length),frames:n}}
const pattern=diskProbePattern;
await mkdir(reports,{recursive:true});await writeFile(path.join(reports,'original-sio-probe.xex'),probe);
{
 const m=await create({wasmBinary,printErr:()=>{}});
 assert.equal(m._a8_disk_size(),-100);assert.equal(m._a8_disk_copy(0,0),-100);assert.equal(m._a8_disk_writable(),-100);assert.equal(m._a8_eject_disk(),100);
 assert.equal(m._a8_init(44100),0);assert.equal(m._a8_disk_size(),0);assert.equal(m._a8_disk_copy(0,0),0);assert.equal(m._a8_disk_writable(),0);assert.equal(m._a8_eject_disk(),0);m._a8_shutdown();assert.equal(m._a8_disk_size(),-100);
 pass('Lifecycle errors and empty-drive queries/eject are explicit and bounded');
}
{
 const m=await fresh(),original=atr();const originalHash=hash(original),before=state(m);
 assert.equal(mount(m,original),0);assert.deepEqual(state(m),before);assert.equal(m._a8_disk_writable(),0);loadProbe(m);
 assert.equal(sio(m,0x57,{fill:0x5a}).status,144);assert.equal(sio(m,0x21).status,144);
 const read=sio(m,0x52);assert.equal(read.status,1);assert.ok(read.data.every(v=>v===0));
 assert.deepEqual(snapshot(m),original);pass('Read-only mount rejects CPU SIO writes AND format; snapshot equals original bytes');
 const protectedAtr=atr(128,720,'logical',true);assert.equal(mount(m,protectedAtr,1),0);assert.equal(m._a8_disk_writable(),0);assert.equal(sio(m,0x50,{fill:0x5a}).status,144);assert.equal(sio(m,0x21).status,144);assert.deepEqual(snapshot(m),protectedAtr);
 pass('ATR byte15 write protection survives explicit writable-copy request and denies write/format');
 assert.equal(mount(m,original,1),0);assert.equal(m._a8_disk_writable(),1);assert.equal(sio(m,0x57,{fill:0x5a}).status,1);
 const readBack=sio(m,0x52);assert.equal(readBack.status,1);assert.deepEqual(readBack.data,pattern(128,0x5a));
 const exported=snapshot(m),expected=original.slice();expected.set(pattern(128,0x5a),16+3*128);assert.deepEqual(exported,expected);assert.equal(hash(original),originalHash);
 report.evidence.writeReadExport={originalSha256:originalHash,exportSha256:hash(exported),bytes:exported.length,sector:4,pattern:'byte index XOR 0x5a',readStatus:readBack.status};
 await writeFile(path.join(reports,'original-blank-128.atr'),original);await writeFile(path.join(reports,'exported-written-128.atr'),exported);
 pass('Real 6502 CIO output and SIO write/read export exact changed sector; original upload remains unchanged');
 // Confirm allocation capacity and wasm pointer boundary validation without writes.
 const p=m._malloc(exported.length);try{m.HEAPU8.fill(0xa5,p,p+exported.length);assert.equal(m._a8_disk_copy(p,exported.length-1),-101);assert.ok(m.HEAPU8.subarray(p,p+exported.length).every(v=>v===0xa5));assert.equal(m._a8_disk_copy(0,exported.length),-101);assert.equal(m._a8_disk_copy(m.HEAPU8.length-8,exported.length),-101)}finally{m._free(p)}
 pass('Snapshot rejects undersized/null/out-of-heap destinations without buffer corruption');
 const invalid=[];for(const edit of [b=>b[0]=0,b=>b[2]++,b=>b[5]=2]){const b=original.slice();edit(b);invalid.push(b)}
 invalid.push(atr(128,3).slice(0,-16));const partial=new Uint8Array(16+400);partial.set(original.subarray(0,16));partial[2]=25;partial[3]=0;invalid.push(partial);
 const tooMany=atr(128,65536);invalid.push(tooMany);const huge=new Uint8Array(16*1024*1024+1);invalid.push(huge);
 for(const bytes of invalid){const before=state(m);assert.equal(mount(m,bytes,1,1,1),101);assert.deepEqual(state(m),before);assert.deepEqual(snapshot(m),exported);assert.equal(m._a8_disk_writable(),1)}
 assert.equal(mount(m,original,2),101);assert.equal(mount(m,original,0,2),101);assert.equal(mount(m,original,0,0,2),101);assert.equal(m._a8_mount_atr(m.HEAPU8.length-8,original.length,0,0,0),101);
 pass('Malformed geometry/header/size/flags and heap bounds preserve prior disk and running machine');
 assert.equal(sio(m,0x57,{sector:0,fill:0x77}).status,144);assert.equal(sio(m,0x57,{sector:721,fill:0x77}).status,144);assert.equal(sio(m,0x57,{sector:4,length:256,fill:0x77}).status,144);assert.deepEqual(snapshot(m),exported);
 pass('Upstream SIO rejects sector zero, out-of-range and wrong transfer geometry without changes');
 for(const cold of [0,1]){assert.equal(m._a8_reset(cold),0);assert.deepEqual(snapshot(m),exported);assert.equal(m._a8_disk_writable(),1)}
 pass('Warm/cold reset preserves mounted writable-copy bytes');
 const beforeEject=state(m);assert.equal(m._a8_eject_disk(),0);assert.deepEqual(state(m),beforeEject);assert.equal(m._a8_disk_size(),0);assert.equal(m._a8_eject_disk(),0);
 assert.equal(mount(m,exported),0);loadProbe(m);assert.deepEqual(sio(m,0x52).data,pattern(128,0x5a));assert.deepEqual(snapshot(m),exported);
 pass('Eject is non-resetting and idempotent; exported ATR remount reads persisted sector through real SIO');m._a8_shutdown();
}
{
 const m=await fresh();loadProbe(m);
 for(const layout of ['logical','sio2pc','physical']){const original=atr(256,720,layout);assert.equal(mount(m,original,1),0);assert.equal(sio(m,0x57,{length:256,fill:0xa3}).status,1);assert.deepEqual(sio(m,0x52,{length:256}).data,pattern(256,0xa3));const exported=snapshot(m),expected=original.slice();expected.set(pattern(256,0xa3),16+(layout==='logical'?384:768));assert.deepEqual(exported,expected);assert.equal(mount(m,exported),0);assert.deepEqual(sio(m,0x52,{length:256}).data,pattern(256,0xa3));report.evidence[`${layout}256`]={bytes:exported.length,sha256:hash(exported)}}
 pass('256-byte logical, SIO2PC and physical boot-sector layouts write/export/remount exact sector4 bytes');
 // Upstream format does not emit the disk-activity callback. Snapshot catches it.
 assert.equal(mount(m,atr(),1),0);assert.equal(sio(m,0x57,{fill:0x4d}).status,1);
 const before=snapshot(m);const formatted=sio(m,0x22);assert.equal(formatted.status,1);const after=snapshot(m);assert.equal(after.length,16+1040*128);assert.deepEqual(after,atr(128,1040));assert.notEqual(hash(after),hash(before));assert.equal(m._a8_disk_writable(),1);
 report.evidence.enhancedFormat={beforeBytes:before.length,afterBytes:after.length,afterSha256:hash(after)};
 pass('Real SIO enhanced-density format changes file geometry; snapshot measures fresh exact bytes and detects mutation');
 const statusBlock=Uint8Array.from([1,1,0,12,0,4,1,0,1,192,0,0]);assert.equal(sio(m,0x4f,{length:12,data:statusBlock}).status,1);assert.equal(sio(m,0x21,{length:256}).status,1);const custom=snapshot(m);assert.deepEqual(custom,atr(256,12));assert.equal(mount(m,custom),0);
 pass('Real SIO write-status-block plus format changes density128→256 and exported ATR remounts');
 for(const bytes of [atr(128,3),atr(256,3),atr(256,3,'sio2pc'),atr(128,65535),atr(256,65535)]){assert.equal(mount(m,bytes),0);assert.deepEqual(snapshot(m),bytes)}
 pass('Minimum 3 and maximum 65535 supported sectors snapshot exactly within 16 MiB cap');m._a8_shutdown();
}
{
 // Minimal original boot ATR returns from boot initialization. This checks
 // the BASIC selection separately; no DOS or disk application is embedded.
 const boot=atr();boot.set([0,3,0,7,0,7,0x60],16); // DFLAGS, DBSECT, BOOTAD, DOSINI, RTS
 const m=await fresh();assert.equal(mount(m,boot,0,1,1),0);frames(m,180);const r=ram(m),a=r[88]+256*r[89],text=Array.from(r.subarray(a,a+960),v=>String.fromCharCode((v&127)<64?(v&127)+32:(v&127)<96?(v&127)-64:v&127)).join('');assert.match(text,/Altirra 8K BASIC/);assert.match(text,/Ready/);assert.deepEqual(snapshot(m),boot);
 assert.equal(transfer(m,boot,(p,n)=>m._a8_load_atr(p,n)),0);assert.equal(m._a8_disk_writable(),0);assert.deepEqual(snapshot(m),boot);
 pass('Boot with BASIC enabled reaches Altirra Ready; legacy diagnostic ATR API remains readonly cold boot');m._a8_shutdown();
}
{
 for(const [name,options,writable] of [['readonly',{},0],['writable',{},1],['format',{format:true},1],['protected',{writeProtected:true},1]]) {
  const m=await fresh(),boot=makeDiskProbeAtr(options);assert.equal(mount(m,boot,writable,1,0),0);let n=0;while(ram(m)[DISK_PROBE.ready]!==DISK_PROBE.readyValue&&n++<600)frames(m,1);assert.equal(ram(m)[DISK_PROBE.ready],DISK_PROBE.readyValue);
  const actualWritable=writable&&!options.writeProtected;assert.equal(ram(m)[DISK_PROBE.writeStatus],actualWritable?1:144);assert.equal(ram(m)[DISK_PROBE.readStatus],1);
  const exported=snapshot(m);if(options.format){assert.equal(ram(m)[DISK_PROBE.formatStatus],1);assert.deepEqual(exported,atr(128,1040))}else{const expected=boot.slice();if(actualWritable)expected.set(pattern(128,0x5a),16+384);assert.deepEqual(exported,expected);assert.deepEqual(ram(m).subarray(DISK_PROBE.buffer,DISK_PROBE.buffer+128),actualWritable?pattern(128,0x5a):new Uint8Array(128))}
  if(name==='writable')await writeFile(path.join(reports,'original-boot-write-probe.atr'),boot);if(name==='format')await writeFile(path.join(reports,'original-boot-format-probe.atr'),boot);
  report.evidence[`boot${name}`]={frames:n,writeStatus:ram(m)[DISK_PROBE.writeStatus],readStatus:ram(m)[DISK_PROBE.readStatus],bytes:exported.length,sha256:hash(exported)};m._a8_shutdown();
 }
 pass('Original self-booting ATR executes CIO/SIO write/read/format without XEX injection or proprietary DOS');
}
report.artifacts={'original-sio-probe.xex':{bytes:probe.length,sha256:hash(probe)},'atari800.wasm':{sha256:hash(wasmBinary)}};
await writeFile(path.join(reports,'disk-report.json'),JSON.stringify(report,null,2)+'\n');console.log(`${report.tests.length} disk checks passed.`);
