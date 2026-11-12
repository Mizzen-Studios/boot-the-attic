// Real ca65/ld65 and Atari800 WASM. Node evidence, not browser/device acceptance.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {Worker} from 'node:worker_threads';
import {deflateSync,inflateSync,crc32} from 'node:zlib';
import {compileAtari800InWorker} from '../src/compilers/atari800-compiler-core.mjs';
import {compileAtari800} from '../src/compilers/browser-atari800-compiler.js';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
import {parseAtari800XEX} from '../src/emulators/atari800-format.mjs';
import {parseProject} from '../src/project-state.js';
import {HOCKEY_ENTRY as entry} from '../src/game-library/hockey-entry.mjs';
const root=new URL('../src/library/games/atari-olympic-hockey/',import.meta.url);
const source=await readFile(new URL('main.asm',root),'utf8');
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async n=>[n,await readFile(new URL(`../src/vendor/cc65/${n}.wasm`,import.meta.url))])));
const emulator=await readFile(new URL('../src/vendor/atari800/atari800.wasm',import.meta.url));
const hash=x=>createHash('sha256').update(x).digest('hex');
const build=s=>compileAtari800InWorker(s,{wasmBinary});
const built=await build(source);
const fresh=(program=built.program)=>createAtari800Machine(program,{wasmBinary:emulator});
const tick=(m,n)=>{let f;while(n){const c=Math.min(n,3);f=m.frame(c);n-=c;}return f;};
const tap=(m,key,n=3)=>{m.key(key,true);tick(m,n);m.key(key,false);return tick(m,3);};
const memory=m=>m.inspect().memory;
const state=m=>Object.fromEntries(['x','y','opponentX','opponentY','puckX','puckY','facing','opponentFacing','shot','dx','dy','owner','home','away','seconds','phase'].map((name,i)=>[name,memory(m)[0x80+i]]));
const diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;return n;};
const frames={},report={scope:'Real ca65/ld65 and Atari800 7.2.1 WASM, production Workers hosted by Node; not browser/device acceptance',firmware:'Runtime Altirra replacement OS; no firmware exported',sourceBytes:Buffer.byteLength(source),sourceSha256:hash(source),binarySha256:hash(built.program),binaryBytes:built.program.length,compilerVersion:built.compilerVersion,emulatorWasmSha256:hash(emulator),checks:[]};
const checked=(name,body)=>test(name,{timeout:120000},async()=>{await body();report.checks.push(name);});
checked('pinned MIT source, licence, sprite bytes and export identity are intact',async()=>{
 assert.ok(Buffer.byteLength(source)<=32768);assert.doesNotMatch(source,/[^\x00-\x7f]/);assert.equal(hash(source),entry.sourceSha256);
 assert.equal(entry.machineId,'atari');assert.equal(entry.upstreamRevision,'a3ae6fe324ad133028e5891d544c58be591c6fbd');assert.equal(entry.rightsStatus,'third-party-licensed');
 for(const [file,size,expected]of[['HOCKEY.BAS',5585,'b707b0df9cf42c5a096974c5378bfb422bf276b7'],['LICENSE',1054,'d9c6b2e4b81c02d22bb889361ecc25054d24479a']]){
  const b=await readFile(new URL('upstream/'+file,root));assert.equal(b.length,size);assert.equal(createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${b.length}\0`),b])).digest('hex'),expected);
 }
 const license=await readFile(new URL('upstream/LICENSE',root),'utf8');assert.ok(entry.licenseText.startsWith(license));assert.equal(await readFile(new URL('LICENSE.txt',root),'utf8'),entry.licenseText);
 const basic=await readFile(new URL('upstream/HOCKEY.BAS',root),'utf8');
 for(const [line,label]of[[6000,'skater_right'],[6010,'skater_left'],[6020,'puck_sprite']]){const bytes=basic.match(new RegExp(`${line} DATA ([0-9,]+)`))[1];assert.ok(source.includes(`${label}: .byte ${bytes}`));}
 assert.ok(entry.exportScope.includes(entry.upstreamRevision));assert.ok(source.includes(entry.upstreamRevision));
});
checked('rink rasterizer reproduces the exact embedded bitmap without external assets',()=>{
 const output=execFileSync('python3',[fileURLToPath(new URL('tools/generate_rink.py',root)),'--check'],{encoding:'utf8'});assert.match(output,/source bytes 27913/);
});
checked('deterministic ca65 build yields native XEX with room below PM and screen buffers',async()=>{
 const again=await build(source);assert.equal(hash(again.program),hash(built.program));const xex=parseAtari800XEX(built.program);assert.equal(xex.entry,0x2000);assert.ok(xex.segments[0].start+xex.segments[0].data.length<0x5000);assert.deepEqual(built.diagnostics,[]);
});
checked('matched no-input control proves real arrow skating and title/start behavior',async()=>{
 const p=await fresh(),control=await fresh();try{
  const initial=tick(p,30),idle=tick(control,30);assert.equal(hash(initial.rgba),hash(idle.rgba));assert.equal(state(p).phase,0);frames.title=initial.rgba;
  p.key('ArrowRight',true);tick(p,12);p.key('ArrowRight',false);tick(control,12);assert.equal(state(p).x,115,'Skating does not start title');
  tap(p,'Enter');tap(control,'Enter');assert.equal(state(p).phase,1);
  p.key('ArrowRight',true);const moved=tick(p,30);p.key('ArrowRight',false);const unchanged=tick(control,30);
  assert.equal(p.inspect().frames,control.inspect().frames);assert.equal(state(p).x,135);assert.equal(state(control).x,115);assert.equal(state(p).seconds,state(control).seconds);assert.ok(diff(moved.rgba,unchanged.rgba)>50);
  frames.skated=moved.rgba;frames.skateControl=unchanged.rgba;report.skating={inputState:state(p),controlState:state(control),differentPixels:diff(moved.rgba,unchanged.rgba)};
 }finally{p.dispose();control.dispose();}
});
checked('natural puck carry, shooting, goal, audio and faceoff differ from matched no-shot control',async()=>{
 const p=await fresh(),control=await fresh();try{
  tick(p,30);tick(control,30);tap(p,'Enter');tap(control,'Enter');
  for(const m of[p,control]){m.key('ArrowRight',true);tick(m,78);m.key('ArrowRight',false);assert.equal(state(m).x,167);assert.equal(state(m).home,0);assert.equal(state(m).puckX,172);}
  p.key('Space',true);let audible=false;for(let i=0;i<3;i++){const f=tick(p,3);audible ||= f.audio.some(v=>Math.abs(v)>0.01);}p.key('Space',false);const scored=tick(p,3);const noShot=tick(control,12);
  assert.equal(p.inspect().frames,control.inspect().frames);assert.equal(state(p).home,1);assert.equal(state(control).home,0);assert.equal(state(p).x,115);assert.equal(state(p).phase,1);assert.ok(audible);assert.ok(diff(scored.rgba,noShot.rgba)>50);
  frames.scored=scored.rgba;report.goal={inputState:state(p),controlState:state(control),differentPixels:diff(scored.rgba,noShot.rgba),generatedPcm:true};
 }finally{p.dispose();control.dispose();}
});
checked('directional bounds and held Start do not repeatedly reset the match',async()=>{
 const p=await fresh();try{
  tick(p,30);p.key('Enter',true);tick(p,150);p.key('Enter',false);tick(p,3);assert.ok(state(p).seconds<240);assert.equal(state(p).phase,1);
  p.key('ArrowUp',true);p.key('ArrowLeft',true);tick(p,150);p.releaseKeys();assert.equal(state(p).x,79);assert.equal(state(p).y,81);
  p.key('ArrowDown',true);tick(p,150);p.releaseKeys();assert.equal(state(p).y,105);tap(p,'Enter');assert.equal(state(p).x,115);assert.equal(state(p).y,95);assert.equal(state(p).seconds,240);
 }finally{p.dispose();}
});
checked('nine naturally played goals end the match; terminal state holds and Enter replays',async()=>{
 const p=await fresh();try{
  tick(p,30);tap(p,'Enter');
  for(let goal=1;goal<=9;goal++){
   p.key('ArrowRight',true);tick(p,78);p.key('ArrowRight',false);tap(p,'Space',6);assert.equal(state(p).home,goal);
  }
  assert.equal(state(p).phase,2);const ended=state(p);frames.matchOver=tick(p,3).rgba;tick(p,120);tap(p,'Space');assert.deepEqual(state(p),ended);tap(p,'Enter');assert.equal(state(p).phase,1);assert.equal(state(p).home,0);assert.equal(state(p).away,0);assert.equal(state(p).seconds,240);report.naturalGoals=9;
 }finally{p.dispose();}
});
checked('real four-minute clock expires without RAM injection',async()=>{
 const p=await fresh();try{tick(p,30);tap(p,'Enter');tick(p,14400);assert.equal(state(p).seconds,0);assert.equal(state(p).phase,2);const ended=state(p);tick(p,120);assert.deepEqual(state(p),ended);report.timeoutFrames=14400;}finally{p.dispose();}
});
checked('visible source edit, exact native reimport and four-file project roundtrip preserve state',async()=>{
 const edited=source.replace(entry.change.fromText,entry.change.toText);assert.notEqual(edited,source);const variant=await build(edited);assert.notEqual(hash(variant.program),hash(built.program));
 const p=await fresh(),changed=await fresh(variant.program),imported=await fresh(new Uint8Array(await new Blob([built.program]).arrayBuffer()));try{
  const a=tick(p,30),b=tick(changed,30),c=tick(imported,30);assert.equal(hash(a.rgba),hash(c.rgba));assert.deepEqual(state(p),state(changed));const pixels=diff(a.rgba,b.rgba);assert.ok(pixels>0&&pixels<500);frames.edited=b.rgba;report.edit={differentPixels:pixels,sourceSha256:hash(edited),binarySha256:hash(variant.program),sameGameState:true};
 }finally{p.dispose();changed.dispose();imported.dispose();}
 const readme=await readFile(new URL('README.txt',root),'utf8');const files=[{id:'main',path:'main.asm',source:edited},{id:'license',path:'LICENSE.txt',source:entry.licenseText},{id:'scope',path:'LICENSING.md',source:entry.exportScope},{id:'readme',path:'README.txt',source:readme}];
 const project=parseProject(JSON.stringify({format:'second-life-project',version:2,machineId:'atari',source:edited,input:'A',name:'Hockey - My copy',savedAt:null,entryFileId:'main',activeFileId:'main',files}));assert.equal(project.files.length,4);assert.equal(project.source,edited);assert.equal(hash((await build(project.source)).program),hash(variant.program));for(const f of project.files){assert.ok(Buffer.byteLength(f.source)<=32768);assert.doesNotMatch(f.source,/[^\x00-\x7f]/);}report.nativeAndProjectRoundtrip=true;
});
function request(worker,message){return new Promise((resolve,reject)=>{const done=(error,data)=>{clearTimeout(timer);worker.off('message',onMessage);worker.off('error',onError);error?reject(error):resolve(data);};const onMessage=data=>done(data.type==='error'?Error(data.error):null,data),onError=e=>done(e);const timer=setTimeout(()=>done(Error('Worker timeout')),15000);worker.once('message',onMessage);worker.once('error',onError);worker.postMessage(message);});}
class CompilerWorker{constructor(){this.worker=new Worker(new URL('./fixtures/atari800-compiler-worker.mjs',import.meta.url));this.worker.on('message',data=>this.onmessage?.({data}));this.worker.on('error',e=>this.onerror?.({message:e.message,preventDefault(){}}));}postMessage(m){this.worker.postMessage(m);}terminate(){return this.worker.terminate();}}
checked('production compiler/runtime Workers hosted by Node build and execute the same native game',async()=>{
 const previous=globalThis.Worker;globalThis.Worker=CompilerWorker;const worker=new Worker(new URL('./fixtures/atari800-node-worker.mjs',import.meta.url));
 try{
  const result=await compileAtari800(source);assert.equal(hash(result.program),hash(built.program));assert.equal((await request(worker,{type:'load',program:result.program})).type,'ready');let initial;for(let i=0;i<10;i++)initial=await request(worker,{type:'frame',id:i,count:3});assert.equal(hash(initial.rgba),hash(frames.title));
  worker.postMessage({type:'key',code:'Enter',down:true});await request(worker,{type:'frame',id:11,count:3});worker.postMessage({type:'release'});await request(worker,{type:'frame',id:12,count:3});worker.postMessage({type:'key',code:'ArrowRight',down:true});let moved;for(let i=0;i<10;i++)moved=await request(worker,{type:'frame',id:i+13,count:3});worker.postMessage({type:'release'});assert.notEqual(hash(moved.rgba),hash(initial.rgba));report.productionWorkers=true;
 }finally{globalThis.Worker=previous;await worker.terminate();}
});
function png(rgba){
 const chunk=(type,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);Buffer.from(data).copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4);return b;};const h=Buffer.alloc(13);h.writeUInt32BE(384);h.writeUInt32BE(240,4);h[8]=8;h[9]=6;const rows=Buffer.alloc(240*1537);for(let y=0;y<240;y++)rows.set(rgba.subarray(y*1536,(y+1)*1536),y*1537+1);const compressed=deflateSync(rows);assert.deepEqual(inflateSync(compressed),rows);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',compressed),chunk('IEND',Buffer.alloc(0))]);
}
after(async()=>{
 if(process.env.GAME_LIBRARY_WRITE_EVIDENCE!=='1')return;
 const dir=new URL('../artifacts/game-library/hockey/',import.meta.url);await mkdir(dir,{recursive:true});report.captures=[];
 for(const[name,rgba]of Object.entries(frames)){const bytes=png(rgba);await writeFile(new URL(name+'.png',dir),bytes);report.captures.push({file:name+'.png',kind:'Actual emulator framebuffer captured under Node, not a browser screenshot',width:384,height:240,rgbaSha256:hash(rgba),pngSha256:hash(bytes)});}
 await writeFile(new URL('HOCKEY.XEX',dir),built.program);await writeFile(new URL('verification.json',dir),JSON.stringify(report,null,2)+'\n');
});
