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
// Mounted checkpoints need the guarded SIO fragment, which build.sh enables by default.
// A8_MOUNTED_SIO_PROBE=0 selects the plain build, where they must be refused with 106.
// A8_TEST_MOUNTED_CHECKPOINT=0 skips these tests; a build without the checkpoint exports skips them too.
const probeBuild=process.env.A8_MOUNTED_SIO_PROBE!=='0';
const hasCheckpointApi=await(async()=>{const m=await fresh();const ok=['_a8_state_available','_a8_save_state','_a8_restore_state'].every(n=>typeof m[n]==='function');m._a8_shutdown();return ok})();
const runCheckpoint=process.env.A8_TEST_MOUNTED_CHECKPOINT!=='0'&&hasCheckpointApi;
if(!runCheckpoint)console.log('SKIP mounted checkpoint tests (disabled or checkpoint API not exported)');
if(runCheckpoint&&!probeBuild){
 const m=await fresh();assert.equal(mount(m,atr(128,720),1),0);loadProbe(m);
 assert.equal(m._a8_state_available(),0);const before=state(m);assert.equal(m._a8_save_state(),106);assert.equal(m._a8_restore_state(),106);assert.deepEqual(state(m),before);assert.equal(m._a8_disk_writable(),1);m._a8_shutdown();
 pass('Plain build (A8_MOUNTED_SIO_PROBE=0): mounted D1 checkpoints are refused with 106 and the machine is untouched');
}
if(runCheckpoint){
 // No-media XEX checkpoint is unchanged by the mounted-disk work.
 const m=await fresh();loadProbe(m);assert.equal(m._a8_state_available(),1);
 const obs=()=>({frames:m._a8_frame_number(),ram:hash(ram(m)),screen:hash(m.HEAPU8.subarray(m._a8_rgba(),m._a8_rgba()+384*240*4))});
 const saved=obs();assert.equal(m._a8_save_state(),0);frames(m,20);assert.notEqual(m._a8_frame_number(),saved.frames);assert.equal(m._a8_restore_state(),0);assert.deepEqual(obs(),saved);m._a8_shutdown();
 pass('Old XEX with no media still saves and restores exactly');
}
if(runCheckpoint&&probeBuild){
 // Real core, real guest SIO. Nothing is mocked. Disk scope: one private D1 ATR.
 const PERCOM256=Uint8Array.from([40,1,0,18,0,4,1,0,1,192,0,0]);
 const bootAtr=(protectedHeader=false)=>{const b=atr(128,720,'logical',protectedHeader);b.set([0,3,0,7,0,7,0x60],16);return b}; // DFLAGS, DBSECT, BOOTAD, DOSINI, RTS
 const observe=m=>({frames:m._a8_frame_number(),screen:hash(m.HEAPU8.subarray(m._a8_rgba(),m._a8_rgba()+384*240*4)),ram:hash(ram(m)),writable:m._a8_disk_writable(),atr:hash(snapshot(m))});
 // XEX completed first, ATR mounted afterwards (non-boot): lineage survives the mount.
 for(const [name,bytes,writable,expectWritable] of [['readonly',atr(128,720),0,0],['writable',atr(128,720),1,1],['protected',atr(128,720,'logical',true),1,0]]){
  const m=await fresh();loadProbe(m);assert.equal(mount(m,bytes,writable,0,0),0);
  assert.equal(m._a8_state_available(),1,`${name}: mount after completed XEX stays eligible`);assert.equal(m._a8_disk_writable(),expectWritable);
  const first=sio(m,0x57,{fill:0x5a});assert.equal(first.status,expectWritable?1:144);
  const saved=observe(m),savedDisk=snapshot(m);assert.equal(m._a8_save_state(),0);assert.deepEqual(observe(m),saved);
  assert.equal(sio(m,0x57,{fill:0x33}).status,expectWritable?1:144);frames(m,15);
  assert.equal(m._a8_restore_state(),0);assert.deepEqual(observe(m),saved);assert.deepEqual(snapshot(m),savedDisk);assert.equal(m._a8_disk_writable(),expectWritable);
  if(!expectWritable){assert.equal(sio(m,0x21).status,144);assert.deepEqual(snapshot(m),bytes)}
  else{assert.equal(sio(m,0x4f,{length:12,data:PERCOM256}).status,1);assert.equal(sio(m,0x21,{length:256}).status,1);assert.deepEqual(snapshot(m),atr(256,720))}
  m._a8_shutdown();
 }
 {
  const m=await fresh();loadProbe(m);assert.equal(mount(m,atr(),1,1,0),0);assert.equal(m._a8_state_available(),0,'boot mount drops XEX lineage until the boot settles');m._a8_shutdown();
 }
 pass('Mount after completed XEX (read-only, writable, protected) checkpoints bytes, frame, RAM and RGBA; boot mount resets eligibility');
 // Independent ATR bootstrap, BASIC disabled. No XEX involved.
 for(const [name,mk,writable,expectWritable] of [['readonly',()=>bootAtr(),0,0],['writable',()=>bootAtr(),1,1],['protected',()=>bootAtr(true),1,0]]){
  const run=async()=>{const m=await fresh(),boot=mk();assert.equal(mount(m,boot,writable,1,0),0);return {m,boot}};
  const {m,boot}=await run(),twin=(await run()).m;
  frames(m,100);assert.equal(m._a8_state_available(),0,`${name}: boot not settled`);frames(m,79);assert.equal(m._a8_state_available(),0,'179 frames');
  frames(m,1);frames(twin,180);assert.equal(m._a8_state_available(),1,`${name}: settled boot is eligible`);assert.equal(m._a8_disk_writable(),expectWritable);
  const saved=observe(m);assert.equal(m._a8_save_state(),0);assert.deepEqual(observe(m),saved);
  frames(m,37);assert.notEqual(m._a8_frame_number(),saved.frames);
  assert.equal(m._a8_restore_state(),0);assert.deepEqual(observe(m),saved);assert.deepEqual(snapshot(m),boot);
  frames(m,37);frames(twin,37);assert.deepEqual(observe(m),observe(twin),`${name}: restored boot run matches uninterrupted twin`);
  assert.equal(m._a8_disk_writable(),expectWritable);m._a8_shutdown();twin._a8_shutdown();
 }
 pass('Independent ATR bootstrap without BASIC (read-only, writable, protected) restores exactly and matches an uninterrupted twin');
 // ATR boot first, XEX loaded afterwards over the same D1.
 {
  const m=await fresh(),boot=bootAtr();assert.equal(mount(m,boot,1,1,0),0);frames(m,180);loadProbe(m);
  assert.equal(m._a8_state_available(),1,'XEX after boot is eligible');assert.equal(m._a8_disk_writable(),1);
  assert.equal(sio(m,0x57,{fill:0x5a}).status,1);const saved=observe(m),savedDisk=snapshot(m);assert.equal(m._a8_save_state(),0);
  assert.equal(sio(m,0x57,{fill:0x33}).status,1);frames(m,10);
  assert.equal(m._a8_restore_state(),0);assert.deepEqual(observe(m),saved);assert.deepEqual(snapshot(m),savedDisk);m._a8_shutdown();
  pass('ATR boot followed by a completed XEX restores D1 bytes, frame, RAM and RGBA');
 }
 // BASIC-enabled ATR boot: eligible only after the live Ready proof latches, never by boot timing.
 // The twin runs the identical frame sequence; saved/restored runs must match it exactly.
 {
  const text=m=>{const r=ram(m),a=r[88]+256*r[89];return Array.from(r.subarray(a,a+960),v=>String.fromCharCode((v&127)<64?(v&127)+32:(v&127)<96?(v&127)-64:v&127)).join('')};
  const full=m=>({...observe(m),pc:m._a8_pc(),samples:m._a8_audio_samples()});
  const settle=m=>{let n=0;while(!m._a8_state_available()&&n++<900)frames(m,1);assert.equal(m._a8_state_available(),1,'BASIC Ready proof never latched');return n};
  const type=(m,ch)=>{m._a8_key(ch.charCodeAt(0),0,0);frames(m,4);m._a8_release();frames(m,6)};
  for(const [name,writable,protectedHeader,expectWritable] of [['readonly',0,false,0],['writable',1,false,1],['protected',1,true,0]]){
   const boot=bootAtr(protectedHeader),mk=async()=>{const m=await fresh();assert.equal(mount(m,boot,writable,1,1),0);return m};
   const m=await mk(),twin=await mk();
   frames(m,179);assert.equal(m._a8_state_available(),0,`${name}: below settle budget`);
   const nm=settle(m),nt=settle(twin);assert.equal(m._a8_frame_number(),twin._a8_frame_number(),`${name}: latch frame is deterministic`);assert.ok(nm>=1&&nt>=1);
   assert.match(text(m),/Ready/);assert.ok(m._a8_pc()>=0xd800);assert.equal(m._a8_disk_writable(),expectWritable);
   const saved=full(m),savedDisk=snapshot(m);assert.equal(m._a8_save_state(),0);assert.deepEqual(full(m),saved,`${name}: save changed machine`);
   type(m,'A');type(m,'B');frames(m,23);assert.notEqual(m._a8_frame_number(),saved.frames);
   assert.equal(m._a8_restore_state(),0);assert.deepEqual(full(m),saved,`${name}: BASIC restore PC/RAM/frame/pixels exact`);assert.deepEqual(snapshot(m),savedDisk);
   assert.deepEqual(savedDisk,boot);
   frames(m,37);frames(twin,37);assert.deepEqual(full(m),full(twin),`${name}: restored BASIC run matches uninterrupted twin`);
   type(m,'Z');type(twin,'Z');assert.deepEqual(full(m),full(twin));assert.deepEqual(snapshot(m),snapshot(twin));
   assert.equal(m._a8_restore_state(),0);assert.deepEqual(snapshot(m),boot);assert.equal(m._a8_disk_writable(),expectWritable);
   m._a8_shutdown();twin._a8_shutdown();
  }
  // Warm start, eject and BASIC boot of a never-settled machine stay refused (106) and untouched.
  const w=await fresh();assert.equal(mount(w,bootAtr(),1,1,1),0);settle(w);assert.equal(w._a8_save_state(),0);
  assert.equal(w._a8_reset(0),0);assert.equal(w._a8_state_available(),0);frames(w,400);assert.equal(w._a8_state_available(),0,'warm start never latches Ready lineage');
  const before=observe(w);assert.equal(w._a8_save_state(),106);assert.equal(w._a8_restore_state(),106);assert.deepEqual(observe(w),before);
  assert.equal(w._a8_reset(1),0);frames(w,179);assert.equal(w._a8_state_available(),0);settle(w);assert.equal(w._a8_eject_disk(),0);assert.equal(w._a8_state_available(),0);w._a8_shutdown();
  pass('BASIC-enabled owned D1 ATR (read-only, writable, protected) latches Ready, restores PC/RAM/frame/pixels/disk and matches an uninterrupted twin; warm start and eject fail closed');
 }
}
if(runCheckpoint){
 // Standalone BASIC-enabled machine (no media): works in plain and probe builds.
 const full=m=>({frames:m._a8_frame_number(),pc:m._a8_pc(),ram:hash(ram(m)),screen:hash(m.HEAPU8.subarray(m._a8_rgba(),m._a8_rgba()+384*240*4)),samples:m._a8_audio_samples()});
 const settle=m=>{let n=0;while(!m._a8_state_available()&&n++<900)frames(m,1);assert.equal(m._a8_state_available(),1,'BASIC Ready proof never latched');};
 const type=(m,ch)=>{m._a8_key(ch.charCodeAt(0),0,0);frames(m,4);m._a8_release();frames(m,6)};
 const mk=async()=>{const m=await create({wasmBinary,printErr:()=>{}});assert.equal(m._a8_init(44100),0);return m};
 const m=await mk(),twin=await mk();
 frames(m,179);assert.equal(m._a8_state_available(),0,'below settle budget');
 settle(m);settle(twin);assert.equal(m._a8_frame_number(),twin._a8_frame_number());
 const r=ram(m),a=r[88]+256*r[89],t=Array.from(r.subarray(a,a+960),v=>String.fromCharCode((v&127)<64?(v&127)+32:(v&127)<96?(v&127)-64:v&127)).join('');assert.match(t,/Ready/);assert.ok(m._a8_pc()>=0xd800);
 const saved=full(m);assert.equal(m._a8_save_state(),0);assert.deepEqual(full(m),saved);
 type(m,'A');type(m,'B');frames(m,23);assert.notEqual(m._a8_frame_number(),saved.frames);
 assert.equal(m._a8_restore_state(),0);assert.deepEqual(full(m),saved,'standalone BASIC restore PC/RAM/frame/pixels exact');
 frames(m,37);frames(twin,37);assert.deepEqual(full(m),full(twin),'restored BASIC run matches uninterrupted twin');
 type(m,'Q');type(twin,'Q');assert.deepEqual(full(m),full(twin));
 assert.equal(m._a8_restore_state(),0);assert.deepEqual(full(m),saved);
 // Warm start never counts; cold start re-earns the proof; XEX load replaces the lineage.
 assert.equal(m._a8_reset(0),0);assert.equal(m._a8_state_available(),0);frames(m,400);assert.equal(m._a8_state_available(),0);
 const before=full(m);assert.equal(m._a8_save_state(),106);assert.equal(m._a8_restore_state(),106);assert.deepEqual(full(m),before);
 assert.equal(m._a8_reset(1),0);frames(m,179);assert.equal(m._a8_state_available(),0);settle(m);
 m._a8_shutdown();twin._a8_shutdown();
 pass('Standalone BASIC-enabled play latches a live Ready proof, restores PC/RAM/frame/pixels exactly and matches an uninterrupted twin; warm start is refused');
}
if(runCheckpoint&&probeBuild){
 // Private prototype checks with a diverging twin. Uses the real core and guest SIO through sio(); nothing is mocked.
 // Native API (fails loudly if absent). State bytes stay inside C in a native-owned slot:
 // _a8_state_available()->0|1, _a8_save_state()->0, _a8_restore_state()->0.
 const PERCOM256=Uint8Array.from([40,1,0,18,0,4,1,0,1,192,0,0]),PERCOM128=Uint8Array.from([40,1,0,18,0,4,0,128,1,192,0,0]);
 const available=m=>{assert.equal(typeof m._a8_state_available,'function','_a8_state_available missing');const v=m._a8_state_available();assert.ok(v===0||v===1,`state_available returned ${v}`);return v};
 const save=m=>{assert.equal(typeof m._a8_save_state,'function','_a8_save_state missing');assert.equal(m._a8_save_state(),0);assert.equal(available(m),1,'saved state must be available')};
 const restore=m=>{assert.equal(typeof m._a8_restore_state,'function','_a8_restore_state missing');assert.equal(available(m),1,'no saved state to restore');return m._a8_restore_state()};
 const status53=m=>{const r=sio(m,0x53,{length:4,sector:0});assert.equal(r.status,1);return r.data.slice(0,4)};
 const observe=m=>({frames:m._a8_frame_number(),screen:hash(m.HEAPU8.subarray(m._a8_rgba(),m._a8_rgba()+384*240*4)),ram:hash(ram(m)),marker:Array.from(ram(m).subarray(0x4000,0x4008)),writable:m._a8_disk_writable(),atr:hash(snapshot(m)),atrBytes:snapshot(m).length});
 async function prepared(){
  const m=await fresh(),original=atr(128,720);
  assert.equal(mount(m,original,1),0); // before loadProbe: XEX load clears slot but keeps D1
  loadProbe(m);assert.equal(m._a8_disk_writable(),1);assert.equal(m._a8_disk_size(),original.length);
  assert.equal(sio(m,0x57,{fill:0x5a}).status,1);
  assert.equal(sio(m,0x4f,{length:12,data:PERCOM256}).status,1);
  assert.equal(status53(m)[0]&0x20,0x20,'PERCOM 256 must set $53 bit5');
  return m;
 }
 const finish=m=>{assert.equal(status53(m)[0]&0x20,0x20);assert.equal(sio(m,0x21,{length:256}).status,1);return {obs:observe(m),disk:snapshot(m)}};
 const m=await prepared(),twin=await prepared();
 assert.equal(m._a8_frame_number(),twin._a8_frame_number());
 const saved=observe(m),savedDisk=snapshot(m);save(m);
 assert.deepEqual(observe(m),saved,'save changed the running machine');
 assert.equal(saved.atrBytes,16+720*128);assert.equal(saved.writable,1);
 // Diverge: new sector bytes and a 128-byte PERCOM request.
 assert.equal(sio(m,0x57,{fill:0x33}).status,1);
 assert.equal(sio(m,0x4f,{length:12,data:PERCOM128}).status,1);
 assert.equal(status53(m)[0]&0x20,0,'PERCOM 128 must clear $53 bit5 even though disk is 128-byte');
 assert.notDeepEqual(snapshot(m),savedDisk);assert.notEqual(m._a8_frame_number(),saved.frames);
 const expectedTwin=finish(twin);
 for(let round=0;round<2;round++){ // repeat the original restore
  assert.equal(restore(m),0);
  assert.deepEqual(observe(m),saved,'restored frame count, RGBA, marker RAM, writable and ATR must be byte-exact');
  assert.deepEqual(snapshot(m),savedDisk);
  const after=finish(m); // finish verifies restored PERCOM 256 / $53 bit5 with the same guest sequence as the twin
  assert.deepEqual(after.disk,atr(256,720),'future $21 length 256 must yield 256x720 ATR');
  assert.deepEqual(after.disk,expectedTwin.disk);assert.deepEqual(after.obs,expectedTwin.obs,'restored run must match uninterrupted twin');
  if(round===0){assert.equal(sio(m,0x57,{length:256,fill:0x11}).status,1)}
 }
 twin._a8_shutdown();
 // Read-only and header-protected mounts stay refused across restore.
 for(const [name,bytes,writable] of [['readonly',atr(128,720),0],['protected',atr(128,720,'logical',true),1]]){
  const r=await fresh();assert.equal(mount(r,bytes,writable),0);loadProbe(r);assert.equal(r._a8_disk_writable(),0);
  const base=snapshot(r);save(r);assert.equal(sio(r,0x57,{fill:0x77}).status,144);
  assert.equal(restore(r),0);assert.equal(r._a8_disk_writable(),0);assert.deepEqual(snapshot(r),base);
  assert.equal(sio(r,0x57,{fill:0x77}).status,144);assert.equal(sio(r,0x21).status,144);assert.deepEqual(snapshot(r),base,`${name} bytes changed`);r._a8_shutdown();
 }
 m._a8_shutdown();
 pass('Mounted production checkpoint (A8_TEST_MOUNTED_CHECKPOINT): mounted writable ATR restores bytes, frame/RGBA/RAM and PERCOM $53 bit5; matches uninterrupted twin; protected mounts stay refused');
 {
  // Raw SIO busy guard: availability is structural and stays 1; native save/restore report 106 and touch nothing.
  // Busy windows depend on the real core, so each is checked when it occurs and the count is reported, not assumed.
  const b=await fresh();assert.equal(mount(b,atr(128,720),1),0);loadProbe(b);assert.equal(available(b),1);save(b);
  let busy=0;const r=ram(b);
  for(let i=0;i<8&&busy===0;i++){
   r.set([0x31,1,0x52,0x40,0,0x42,15,0,128,0,4,0],0x4010);r[0x4001]=0;r[0x4003]=0;r[0x4000]=1;
   for(let n=0;n<180&&ram(b)[0x4000];n++){
    frames(b,1);
    const rc=b._a8_save_state();
    if(rc===106){
     busy++;assert.equal(available(b),1,'busy raw SIO must not hide structural availability');
     const before=state(b),disk=snapshot(b);assert.equal(b._a8_restore_state(),106);assert.equal(b._a8_save_state(),106);
     assert.deepEqual(state(b),before,'busy 106 touched machine state');assert.deepEqual(snapshot(b),disk);assert.equal(available(b),1);
    }else assert.equal(rc,0);
   }
   assert.equal(ram(b)[0x4000],0,'SIO did not finish');
  }
  console.log(`INFO raw SIO busy windows observed with native 106: ${busy}`);
  assert.equal(available(b),1);assert.equal(b._a8_restore_state(),0);b._a8_shutdown();
  pass('Raw SIO busy refuses save/restore with native 106 while availability stays structural (windows reported separately)');
 }
}
report.artifacts={'original-sio-probe.xex':{bytes:probe.length,sha256:hash(probe)},'atari800.wasm':{sha256:hash(wasmBinary)}};
await writeFile(path.join(reports,'disk-report.json'),JSON.stringify(report,null,2)+'\n');console.log(`${report.tests.length} disk checks passed.`);
