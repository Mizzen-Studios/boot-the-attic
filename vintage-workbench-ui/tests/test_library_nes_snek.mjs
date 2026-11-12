// Exact game source through production ca65/ld65 and JSNES CPU/PPU/controller.
// Node-hosted execution, not browser Canvas/WebGL or physical-hardware evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {deflateSync} from 'node:zlib';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {NES_SNEK_ENTRY} from '../src/game-library/nes-snek-entry.mjs';

const root=new URL('../src/examples/library/nes-snek/',import.meta.url);
const source=await readFile(new URL('main.asm',root),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
const wasmBinary={};
for(const n of ['ca65','ld65'])wasmBinary[n]=await readFile(new URL(`../src/vendor/cc65/${n}.wasm`,import.meta.url));
const built=await compileInWorker(source,{wasmBinary});
const evidence={evidence:'Node real ca65/ld65 WASM and production JSNES CPU/PPU/controller; production Workers via Node bridges. No browser, Canvas/WebGL, audio-output or physical-hardware claim.',upstream:'https://github.com/zorchenhimer/nes-snek',upstreamRevision:'cb18007c9194b7ff579353115c26091f319806ef',sourceBytes:Buffer.byteLength(source),sourceSha256:built.sourceSha256,romSha256:built.binarySha256,compilerVersion:built.compilerVersion,checks:[]};
const frames={};

// Addresses are determined by the retained zero-page declaration order.
// These are read-only probes, never writes or substituted gameplay state.
function state(p){
 const ram=p.core.inspect(0,71).ram;
 return {direction:ram[18],nextDirection:ram[19],count:ram[23],elongate:ram[24],remaining:ram[30]+256*ram[31],survive:ram[32],paused:ram[33],x:ram[65],y:ram[66],tailX:ram[67],tailY:ram[68],digits:Array.from(ram.slice(11,14))};
}
function player(program=built.program){
 const core=createNesCore(program);let pixels,frames=0;
 return {core,get pixels(){return pixels;},get frames(){return frames;},step(n=1){for(let i=0;i<n;i++){const out=core.frame();pixels=out.rgba.slice();frames=out.frames;}return pixels;},tap(code){core.key(code,true);this.step(2);core.key(code,false);this.step(2);},until(check,max=1000){for(let i=0;i<max;i++){if(check())return i;this.step();}assert.fail('Expected game state was not reached within bounded frames');},dispose(){core.dispose();}};
}
function start(p){p.step(60);assert.equal(state(p).paused,1);p.tap('Enter');assert.equal(state(p).paused,0);}
function difference(a,b){let pixels=0,minX=256,minY=240,maxX=-1,maxY=-1;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]){pixels++;const x=i/4%256,y=Math.floor(i/4/256);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}return {pixels,bounds:pixels?{left:minX,top:minY,right:maxX,bottom:maxY}:null};}
function snakeCells(p){return Array.from(p.core.inspect(0x400,560).ram).filter(v=>v!==0&&v!==0x80).length;}
function png(rgba){
 const crc=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);Buffer.from(data).copy(b,8);b.writeUInt32BE(crc(b.subarray(4,-4)),b.length-4);return b;};
 const header=Buffer.alloc(13);header.writeUInt32BE(256);header.writeUInt32BE(240,4);header[8]=8;header[9]=6;
 const rows=Buffer.alloc(240*1025);for(let y=0;y<240;y++)Buffer.from(rgba.subarray(y*1024,(y+1)*1024)).copy(rows,y*1025+1);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
function ask(worker,message){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>finish(new Error('Worker response timed out')),10000);const onError=e=>finish(e);const onMessage=m=>finish(null,m);function finish(error,value){clearTimeout(timer);worker.off('message',onMessage);worker.off('error',onError);error?reject(error):resolve(value);}worker.once('message',onMessage);worker.once('error',onError);worker.postMessage(message);});}

test('exact editable source includes complete MIT grant and builds deterministically',async()=>{
 assert.ok(Buffer.byteLength(source)<=32768);assert.doesNotMatch(source,/[^\x09\x0a\x0d\x20-\x7e]/);
 assert.doesNotMatch(source.replace(/;[^\n]*/g,''),/\.(include|incbin|macpack)\b/i);
 assert.match(source,/Copyright \(C\) 2023 Zorchenhimer/);assert.match(source,/Permission is hereby granted/);assert.match(source,/DEALINGS IN THE SOFTWARE/);
 assert.equal(built.program.length,40976);assert.deepEqual(Array.from(built.program.slice(0,8)),[78,69,83,26,2,1,1,0]);assert.deepEqual(built.diagnostics,[]);
 const repeat=await compileInWorker(source,{wasmBinary});assert.equal(repeat.binarySha256,built.binarySha256);assert.equal(hash(source),built.sourceSha256);
 evidence.checks.push('Single ASCII source <=32 KiB; complete MIT notice; deterministic genuine WASM build; NROM-256 header');
});

test('catalog metadata, licence scope and every pinned upstream file match the provenance manifest',async()=>{
 const provenance=JSON.parse(await readFile(new URL('provenance.json',root),'utf8'));
 assert.equal(NES_SNEK_ENTRY.sourceSha256,hash(source));assert.equal(provenance.adaptedSource.sha256,hash(source));assert.equal(provenance.generatedRom.sha256,built.binarySha256);
 assert.equal(NES_SNEK_ENTRY.upstreamRevision,provenance.revision);assert.equal(NES_SNEK_ENTRY.rightsStatus,'third-party-licensed');
 assert.equal(await readFile(new URL('LICENSE.txt',root),'utf8'),NES_SNEK_ENTRY.licenseText);assert.equal(await readFile(new URL('LICENSING.md',root),'utf8'),NES_SNEK_ENTRY.exportScope);
 assert.equal(source.split(NES_SNEK_ENTRY.change.fromText).length,2,'Experiment targets the single actual definition, not a comment');
 assert.equal(Object.keys(provenance.upstreamFiles).length,21);
 assert.equal(provenance.upstreamFiles['layouts/snek.tiled-session'],undefined);
 assert.equal(provenance.excludedUpstreamFiles['layouts/snek.tiled-session'].sha256,'64d5c1db654ffb23696c63f4487d69266021381b25765e5da9406f2a191f6a02');
 await assert.rejects(readFile(new URL('upstream/layouts/snek.tiled-session',root)),{code:'ENOENT'});
 for(const [name,expected] of Object.entries(provenance.upstreamFiles)){
  const bytes=await readFile(new URL('upstream/'+name,root));assert.equal(hash(bytes),expected.sha256,name);
  assert.equal(createHash('sha1').update(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes])).digest('hex'),expected.gitBlobSha1,name);
 }
 for(const file of ['main.asm','LICENSE.txt','LICENSING.md','README.txt']){const text=await readFile(new URL(file,root),'utf8');assert.ok(Buffer.byteLength(text)<=32768,file);assert.doesNotMatch(text,/[^\x09\x0a\x0d\x20-\x7e]/,file);}
 evidence.checks.push('Catalog source hash, exact licence/scope, four ASCII export files <=32 KiB each, and 21 upstream Git blob/SHA256 identities');
});

test('matched no-input controls prove Start, directional turning, food pickup and growth',()=>{
 const p=player(),control=player();try{
  p.step(60);control.step(60);frames.title=p.pixels.slice();assert.equal(hash(p.pixels),hash(control.pixels));
  const title=hash(p.pixels);p.step(30);control.step(30);assert.equal(hash(p.pixels),title,'Title waits for actual input');
  p.tap('Enter');control.step(4);assert.equal(state(p).paused,0);assert.equal(state(control).paused,1);frames.started=p.pixels.slice();
  control.dispose();
  const straight=player();try{
   // Both active games are compared at the same emulated frame and input history
   // until the deliberate Down event. The straight control gets no turn input.
   straight.step(90);straight.tap('Enter');
   const travelled=p.until(()=>state(p).x===6);straight.step(travelled);assert.deepEqual(state(p),state(straight));
   p.tap('ArrowDown');straight.step(4);const elapsed=p.until(()=>state(p).y===4);straight.step(elapsed);p.step(2);straight.step(2);
   assert.equal(p.frames,straight.frames);assert.equal(state(p).x,6);assert.equal(state(straight).y,1);assert.ok(state(straight).x>6);
   frames.turned=p.pixels.slice();frames.straight=straight.pixels.slice();evidence.steeringDelta=difference(p.pixels,straight.pixels);assert.ok(evidence.steeringDelta.pixels>0);
   assert.equal(snakeCells(p),3);assert.equal(state(p).remaining,557);
   p.until(()=>state(p).remaining===556,150);p.until(()=>state(p).elongate===0,20);p.step(2);
   frames.food=p.pixels.slice();assert.equal(snakeCells(p),4);assert.equal(state(p).remaining,556);assert.deepEqual(state(p).digits,[5,5,6]);
   evidence.foodState=state(p);evidence.foodSnakeCells=snakeCells(p);evidence.matchedSteeringFrames=straight.frames;
  }finally{straight.dispose();}
  evidence.checks.push('Stable title waits for Start; matched-frame straight/no-turn control; real Down controller turn; natural food pickup, fourth body cell and decimal counter');
 }finally{p.dispose();control.dispose();}
});

test('Start pauses actual game state and resumes without held-key repeat',()=>{
 const p=player();try{
  start(p);p.step(20);p.tap('Enter');assert.equal(state(p).paused,1);p.step(3);const paused=state(p),pixels=hash(p.pixels);frames.paused=p.pixels.slice();
  p.core.key('Enter',true);p.step(2);assert.equal(state(p).paused,0);p.step(20);assert.equal(state(p).paused,0,'Holding Start must not re-pause');p.core.key('Enter',false);p.step(2);
  p.tap('Enter');assert.equal(state(p).paused,1);p.step(3);const pause2=state(p),pixels2=hash(p.pixels);p.step(120);assert.deepEqual(state(p),pause2);assert.equal(hash(p.pixels),pixels2);
  p.tap('Enter');p.step(20);assert.equal(state(p).paused,0);assert.ok(state(p).x>pause2.x);assert.ok(paused.x<state(p).x);assert.notEqual(hash(p.pixels),pixels);
  evidence.checks.push('In-game pause holds coordinates, counter and framebuffer for 120 frames; held Start is edge-triggered; resume moves');
 }finally{p.dispose();}
});

test('natural wall collision holds game over, then Start restarts a clean game',()=>{
 const p=player();try{
  start(p);p.until(()=>state(p).x===28,300);p.step(10);frames.over=p.pixels.slice();const ended=state(p),pixels=hash(p.pixels);p.step(90);assert.deepEqual(state(p),ended);assert.equal(hash(p.pixels),pixels);
  p.tap('ArrowDown');p.step(20);assert.equal(state(p).x,28);assert.equal(state(p).y,1);
  p.tap('Enter');p.step(10);assert.equal(state(p).paused,1);assert.equal(state(p).x,3);assert.equal(state(p).y,1);assert.equal(state(p).remaining,557);assert.equal(snakeCells(p),3);assert.equal(hash(p.pixels),hash(frames.title));
  p.tap('Enter');p.step(20);assert.equal(state(p).paused,0);assert.ok(state(p).x>3);evidence.checks.push('Natural right-wall collision; stable terminal screen; directional input cannot escape game over; clean Start replay');
 }finally{p.dispose();}
});

test('two natural food pickups enable a real self-collision, followed by a full restart',()=>{
 const p=player();try{
  start(p);p.until(()=>state(p).x===6);p.tap('ArrowDown');p.until(()=>state(p).y===19,210);
  assert.equal(state(p).remaining,556);assert.equal(snakeCells(p),4);
  p.tap('ArrowRight');p.until(()=>state(p).x===16,120);assert.equal(state(p).remaining,555);assert.equal(snakeCells(p),5);
  p.tap('ArrowUp');p.until(()=>state(p).y===18,20);p.tap('ArrowLeft');p.until(()=>state(p).x===15,20);
  p.tap('ArrowDown');p.until(()=>state(p).y===19,20);p.step(10);const ended=state(p);frames.selfCollision=p.pixels.slice();
  p.step(60);assert.deepEqual(state(p),ended);assert.equal(hash(p.pixels),hash(frames.selfCollision));assert.equal(ended.x,15);assert.equal(ended.y,19);
  p.tap('Enter');p.step(10);assert.equal(state(p).remaining,557);assert.equal(snakeCells(p),3);assert.deepEqual(state(p).digits,[5,5,7]);assert.equal(state(p).survive,0);assert.equal(state(p).elongate,0);assert.equal(hash(p.pixels),hash(frames.title));
  evidence.checks.push('Two natural food pickups grow to five cells; real self-collision; restart clears growth and resets counter');
 }finally{p.dispose();}
});

test('palette source edit changes visible native pixels with identical game state; ROM roundtrip is exact',async()=>{
 const edited=source.replace('FIELD_COLOR = $09','FIELD_COLOR = $0C');assert.notEqual(edited,source);
 const roundtrip=await new Blob([edited],{type:'text/plain'}).text();assert.equal(roundtrip,edited);
 const variant=await compileInWorker(roundtrip,{wasmBinary});assert.notEqual(variant.sourceSha256,built.sourceSha256);assert.notEqual(variant.binarySha256,built.binarySha256);
 const p=player(),changed=player(variant.program);try{
  start(p);start(changed);p.step(30);changed.step(30);assert.deepEqual(state(p),state(changed));frames.paletteBaseline=p.pixels.slice();frames.edited=changed.pixels.slice();
  evidence.paletteDelta=difference(p.pixels,changed.pixels);assert.ok(evidence.paletteDelta.pixels>10000);
  const romRoundtrip=new Uint8Array(await new Blob([variant.program]).arrayBuffer());assert.equal(hash(romRoundtrip),variant.binarySha256);
  const reopened=player(romRoundtrip);try{start(reopened);reopened.step(30);assert.equal(hash(reopened.pixels),hash(changed.pixels));}finally{reopened.dispose();}
  evidence.editedSourceSha256=variant.sourceSha256;evidence.editedRomSha256=variant.binarySha256;evidence.checks.push('Visible FIELD_COLOR source edit with identical state; plain source and native ROM export/reimport');
 }finally{p.dispose();changed.dispose();}
});

test('production compiler and NES runtime Workers execute exact source via Node transport bridges',async()=>{
 const compiler=new Worker(new URL('./fixtures/nes-compiler-worker.mjs',import.meta.url));
 const worker=new Worker(new URL('./fixtures/nes-node-worker.mjs',import.meta.url));
 const p=player();try{
  const result=await ask(compiler,{source});assert.equal(result.ok,true);assert.equal(hash(result.result.program),built.binarySha256);
  assert.equal((await ask(worker,{type:'load',program:result.result.program})).type,'ready');
  let frame;for(let i=0;i<20;i++)frame=await ask(worker,{type:'frame',count:3,id:i});p.step(60);assert.equal(hash(frame.rgba),hash(p.pixels));
  worker.postMessage({type:'key',code:'Enter',down:true});p.core.key('Enter',true);frame=await ask(worker,{type:'frame',count:2,id:20});p.step(2);
  worker.postMessage({type:'key',code:'Enter',down:false});p.core.key('Enter',false);frame=await ask(worker,{type:'frame',count:2,id:21});p.step(2);assert.equal(hash(frame.rgba),hash(p.pixels));
  worker.postMessage({type:'key',code:'ArrowDown',down:true});p.core.key('ArrowDown',true);for(let i=0;i<10;i++)frame=await ask(worker,{type:'frame',count:3,id:i+22});p.step(30);assert.equal(hash(frame.rgba),hash(p.pixels));assert.ok(state(p).y>1);
  evidence.productionWorkersFrameSha256=hash(frame.rgba);evidence.checks.push('Exact production compiler/runtime Worker code: 60-frame title, Start and Down equal direct native core output');
 }finally{p.dispose();await compiler.terminate();await worker.terminate();}
});

test('write exact labeled framebuffer and hash evidence when requested',async()=>{
 if(process.env.GAME_LIBRARY_WRITE_EVIDENCE!=='1')return;
 const dir=new URL('../artifacts/game-library/nes-snek/',import.meta.url);await mkdir(dir,{recursive:true});
 for(const [name,rgba] of Object.entries(frames)){evidence[name+'FrameSha256']=hash(rgba);await writeFile(new URL(name+'.png',dir),png(rgba));}
 await writeFile(new URL('snek.nes',dir),built.program);await writeFile(new URL('verification.json',dir),JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
});
