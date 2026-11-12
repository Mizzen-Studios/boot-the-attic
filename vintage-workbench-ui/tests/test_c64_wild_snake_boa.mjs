// Real ca65/ld65 -> real chips 6510/VIC-II/CIA/SID + Open ROMs.
// Node file reads bridge static assets; framebuffer captures are not browser QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {Worker} from 'node:worker_threads';
import {createBrowserC64Adapter} from '../src/emulators/browser-c64.js';
import {C64_FRAMERATE} from '../src/emulators/c64-format.mjs';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {createProject,parseProject,serializeProject} from '../src/project-state.js';

const game=new URL('../src/games/c64-wild-snake-boa/',import.meta.url);
const read=name=>readFile(new URL(name,game),'utf8');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const original=await readFile(new URL('upstream/snake.s',game));
const source=await read('main.asm');
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await readFile(new URL(`../src/vendor/cc65/${name}.wasm`,import.meta.url))])));
const build=text=>compileC64InWorker(text,{wasmBinary});
const core=program=>createC64Core(program,{readAsset:async url=>new Uint8Array(await readFile(url))});
const frames=(c,n)=>{for(let i=0;i<n;i++)c.frame();return c.screen();};
const pointer=c=>{const p=c.inspect(8,2).ram;return p[0]|p[1]<<8;};
const screenText=c=>String.fromCharCode(...c.inspect(1024,1000).ram.map(v=>v<32?v+64:v));
const changedPixels=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;return n;};
function png(rgba){
 const crc=bytes=>{let c=0xffffffff;for(const byte of bytes){c^=byte;for(let i=0;i<8;i++)c=c>>>1^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
 const chunk=(name,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(name,4);Buffer.from(data).copy(b,8);b.writeUInt32BE(crc(b.subarray(4,-4)),b.length-4);return b;};
 const h=Buffer.alloc(13);h.writeUInt32BE(392);h.writeUInt32BE(272,4);h[8]=8;h[9]=6;
 const rows=Buffer.alloc(272*1569);for(let y=0;y<272;y++)Buffer.from(rgba.subarray(y*1568,(y+1)*1568)).copy(rows,y*1569+1);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
async function evidence(name,data,captures={}){
 if(!process.env.C64_GAME_EVIDENCE_DIR)return;
 const dir=process.env.C64_GAME_EVIDENCE_DIR;await mkdir(dir,{recursive:true});
 await writeFile(`${dir}/${name}.json`,JSON.stringify(data,null,2)+'\n');
 for(const [key,rgba]of Object.entries(captures))await writeFile(`${dir}/${key}.png`,png(rgba));
}

test('pinned MIT game, assets and compact/annotated ports retain exact source and executable identity',async()=>{
 assert.equal(createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${original.length}\0`),original])).digest('hex'),'e2393669b9b93e4d680b62423e2efae1282695b7');
 const provenance=JSON.parse(await read('provenance.json'));
 assert.equal(provenance.upstreamRevision,'095c32469d532798e70e961c01ea20f70dd0ea97');
 for(const [path,record]of Object.entries(provenance.files)){
  const bytes=await readFile(new URL(path,game));assert.equal(bytes.length,record.bytes,path);assert.equal(hash(bytes),record.sha256,path);
 }
 for(const record of provenance.upstreamFiles){
  const bytes=await readFile(new URL(record.retainedAs,game));
  assert.equal(createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`),bytes])).digest('hex'),record.gitBlobSha1,record.path);
 }
 const license=await read('LICENSE.txt');
 assert.match(license,/Copyright \(c\) 2021 Tobiasz Stamborski/);
 assert.match(license,/Permission is hereby granted, free of charge/);
 assert.equal(source.length,32135);assert.doesNotMatch(source,/[^\x20-\x7e\t\n]/);
 assert.equal(hash(source),'03dd8a0b2185dfee8d63ed2e5a224151f55557214ea92f557034e2cf0a9501b8');
 const a=await build(source),b=await build(await read('annotated.asm'));
 assert.deepEqual(a.program,b.program,'compact data directives preserve all executable and asset bytes');
 assert.equal(a.binarySha256,'e9c987549ededa2a509496c985ac4d992cc51df99200cd4ec4d6fad2fb4bb7ec');
 assert.equal(a.program.length,18409);assert.deepEqual(a.diagnostics,[]);
 const text=original.toString();
 // Independent checks of original eight 1,000-cell maps and eight sprite blocks.
 for(const [start,end]of [[0x2400,0x3000],...Array.from({length:8},(_,i)=>[0x3000+i*0x400,0x3400+i*0x400])]){
  let block=text.split(`*=$${start.toString(16)}`)[1];assert.ok(block);
  block=block.split('*=$')[0];
  const bytes=[...block.matchAll(/^\s*\.byte\s+([^;\n]+)/gm)].flatMap(m=>m[1].split(',').map(v=>parseInt(v.trim().replace('$',''),v.includes('$')?16:10)));
  assert.equal(bytes.length,start===0x2400?512:1000);
  assert.deepEqual([...a.program.slice(start-0x0801+2,start-0x0801+2+bytes.length)],bytes);
 }
 const files=await Promise.all(['main.asm','LICENSE.txt','LICENSING.md','README.txt'].map(async(path,i)=>({id:`game${i}`,path,source:await read(path)})));
 const p={...createProject('c64',source),version:2,name:'Wild Snake Boa',files,entryFileId:'game0',activeFileId:'game0'};
 const reopened=parseProject(serializeProject(p));assert.equal(reopened.files.length,4);assert.equal(reopened.source,source);
 await evidence('build',{scope:'Pinned-source and native compiler checks, not browser acceptance.',compilerVersion:a.compilerVersion,sourceSha256:a.sourceSha256,prgSha256:a.binarySha256,prgBytes:a.program.length,annotatedCompactIdentical:true,allEightMapsExact:true,titleSpriteBytesExact:true,v2FourFileRoundTrip:true});
});

test('actual C64 title, start, controlled steering, food score and visible source edit', {timeout:30000},async()=>{
 const built=await build(source),changed=await build(source.replace('TITLE_COLOR=1\n','TITLE_COLOR=7\n'));
 assert.notEqual(built.binarySha256,changed.binarySha256);
 const live=await core(built.program),idle=await core(built.program),edited=await core(changed.program);
 try{
  assert.match(live.bootScreen,/READY\./);
  const initial=frames(live,59),controlTitle=frames(idle,59),editedTitle=frames(edited,59);
  assert.equal(hash(initial),hash(controlTitle));assert.match(screenText(live),/WILD SNAKE BOA/);assert.match(screenText(live),/TOBIASZ STAMBORSKI/);
  const editPixels=changedPixels(initial,editedTitle);assert.ok(editPixels>300&&editPixels<10000,'source edit changes title snake pixels');
  // Press/release fire identically in two separately cold-booted cores.
  for(const c of [live,idle]){c.key('Space',true);frames(c,30);c.key('Space',false);frames(c,71);}
  assert.equal(pointer(live),0x04a8);assert.equal(pointer(idle),pointer(live));assert.equal(hash(live.screen()),hash(idle.screen()));
  const board=live.screen();
  live.key('ArrowDown',true);
  let movementFrames=0;
  while(!screenText(live).startsWith('SCORE:000005')&&movementFrames<120){live.frame();idle.frame();movementFrames++;}
  live.key('ArrowDown',false);
  assert.ok(movementFrames<120,'the actual game awards points for the first apple');
  assert.equal(pointer(live),0x0548);assert.equal(pointer(idle),0x04a8,'no-input control remains at the initial head');
  const played=live.screen(),idleBoard=idle.screen();const inputPixels=changedPixels(played,idleBoard);
  assert.ok(inputPixels>20,'input changes real framebuffer independently of title animation');
  assert.match(screenText(live),/^SCORE:000005/);assert.match(screenText(idle),/^SCORE:000000/);
  // Native PRG byte export/reimport cold-boots to the identical frame.
  const reopened=await core(new Uint8Array(await new Blob([built.program]).arrayBuffer()));
  try{assert.equal(hash(frames(reopened,59)),hash(initial));}finally{reopened.dispose();}
  await evidence('runtime',{scope:'Real ca65/ld65 WASM + chips 6510/VIC-II/CIA core and permitted Open ROMs, via Node static-file bridges. Framebuffer captures, not browser or device screenshots. No forced PC or memory writes.',sourceSha256:built.sourceSha256,prgSha256:built.binarySha256,editedPrgSha256:changed.binarySha256,titleFrames:59,initialFrameSha256:hash(initial),controlTitleSha256:hash(controlTitle),editedFrameSha256:hash(editedTitle),sourceEditChangedPixels:editPixels,boardFrameSha256:hash(board),movementFrames,playedFrameSha256:hash(played),matchedIdleFrameSha256:hash(idleBoard),inputChangedPixels:inputPixels,score:'000005',matchedIdleScore:'000000',headAddress:pointer(live),matchedIdleHeadAddress:pointer(idle),exportReimportIdentical:true},{'title-original':initial,'title-edited':editedTitle,'board-initial':board,'board-played':played,'board-no-input-control':idleBoard});
 }finally{live.dispose();idle.dispose();edited.dispose();}
});


test('production browser adapter and actual Worker reproduce the native proof, pause and stop cleanly', {timeout:30000},async()=>{
 const built=await build(source),edited=await build(source.replace('TITLE_COLOR=1\n','TITLE_COLOR=7\n'));
 let queued=null,pixels=null,time=0,done=null,failed=null;
 const exits=[];
 const adapter=createBrowserC64Adapter({
  workerFactory(){
   const worker=new Worker(new URL('./fixtures/c64-node-worker.mjs',import.meta.url));
   const bridge={postMessage:(m,t)=>worker.postMessage(m,t),terminate:()=>worker.terminate()};
   worker.on('message',data=>bridge.onmessage?.({data}));
   worker.on('error',error=>bridge.onerror?.({message:error.message,preventDefault(){}}));
   exits.push(new Promise(resolve=>worker.once('exit',resolve)));return bridge;
  },
  requestFrame:callback=>{assert.equal(queued,null);queued=callback;return 1;},
  cancelFrame:()=>{queued=null;},
  createCanvas:()=>({getContext:()=>({createImageData:()=>({data:new Uint8ClampedArray(392*272*4)}),putImageData:image=>{pixels=image.data.slice();}})}),
  onFrame:()=>done?.(),onStatus:status=>{if(status.state==='error')failed?.(new Error(status.error));},
 });
 async function step(n){
  for(let i=0;i<n;i++){
   assert.ok(queued,adapter.status.state);const callback=queued;queued=null;
   await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('No genuine Worker frame arrived')),6000);
    done=()=>{clearTimeout(timeout);done=failed=null;resolve();};
    failed=error=>{clearTimeout(timeout);done=failed=null;reject(error);};
    callback(time);time+=1000/C64_FRAMERATE;
   });
  }
 }
 try{
  await adapter.start({program:built.program,filename:'WILD-BOA.PRG'});await step(59);
  assert.equal(hash(pixels),'207ed3e2e8bd6b9edc31610ede6c073eb61dfc2fd5e642f7bcaebc26899b1b45');
  adapter.key('Space',true);await step(30);adapter.key('Space',false);await step(71);
  adapter.key('ArrowDown',true);await step(55);adapter.key('ArrowDown',false);
  const playedHash=hash(pixels);assert.equal(playedHash,'79546ee6df21a59d03daae2c9210b653fa7e89b8c14c2858d96bd2a8d2a244bc');
  adapter.pause(true);assert.equal(adapter.status.state,'paused');assert.equal(queued,null);assert.equal(adapter.key('ArrowUp',true),false);
  adapter.pause(false);await step(1);assert.equal(adapter.status.state,'running');
  await adapter.stop();assert.equal(adapter.status.state,'idle');assert.equal(queued,null);
  await adapter.start({program:edited.program,filename:'WILD-BOA.PRG'});await step(59);
  const editedHash=hash(pixels);assert.equal(editedHash,'857bc87f927b63f42e18660846891c3cf635ca13ade01bb7a53c4ff780a3ef7f');
  await evidence('worker',{scope:'Exact production browser adapter and Worker running under Node worker_threads; file-fetch and Canvas2D bridges only. Not an actual browser acceptance claim.',playedFrameMatchesDirectCore:true,editedFrameMatchesDirectCore:true,playedFrameSha256:playedHash,editedFrameSha256:editedHash,pauseResumePassed:true,stopRestartPassed:true});
 }finally{await adapter.stop();await Promise.all(exits);assert.equal(queued,null);}
});
