import test from 'node:test';import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';import {readFile,mkdir,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {deflateSync,crc32} from 'node:zlib';
import {compileAtari800} from '../src/compilers/browser-atari800-compiler.js';
const source=await readFile(new URL('../src/examples/beacon-pond.asm',import.meta.url),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
function nodeWorker(file){const worker=new Worker(new URL(file,import.meta.url));return worker;}
function request(worker,message){return new Promise((resolve,reject)=>{
 const finish=(error,data)=>{clearTimeout(timer);worker.off('message',onMessage);worker.off('error',onError);error?reject(error):resolve(data);};
 const onMessage=data=>finish(data.type==='error'?Error(data.error):null,data),onError=error=>finish(error);
 const timer=setTimeout(()=>finish(Error('Worker timed out')),5000);worker.once('message',onMessage);worker.once('error',onError);worker.postMessage(message);
});}
class CompilerWorker{constructor(){this.worker=nodeWorker('./fixtures/atari800-compiler-worker.mjs');this.worker.on('message',data=>this.onmessage?.({data}));this.worker.on('error',e=>this.onerror?.({message:e.message,preventDefault(){}}));}postMessage(m){this.worker.postMessage(m);}terminate(){return this.worker.terminate();}}
function png(rgba){const crc=b=>{let c=0xffffffff;for(const n of b){c^=n;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};const chunk=(type,d)=>{const b=Buffer.alloc(d.length+12);b.writeUInt32BE(d.length);b.write(type,4);Buffer.from(d).copy(b,8);b.writeUInt32BE(crc(b.subarray(4,-4)),b.length-4);return b;};const header=Buffer.alloc(13);header.writeUInt32BE(384);header.writeUInt32BE(240,4);header[8]=8;header[9]=6;const rows=Buffer.alloc(240*1537);for(let y=0;y<240;y++)Buffer.from(rgba.subarray(y*1536,(y+1)*1536)).copy(rows,y*1537+1);const result=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);for(let p=8;p<result.length;){const size=result.readUInt32BE(p);assert.equal(result.readUInt32BE(p+8+size),crc32(result.subarray(p+4,p+8+size)),'PNG chunk CRC');p+=size+12;}return result;}
test('production compiler and runtime Workers build, execute, change pixels with input and export/reimport',async()=>{
 const prior=globalThis.Worker;globalThis.Worker=CompilerWorker;const runtime=nodeWorker('./fixtures/atari800-node-worker.mjs');
 try{
  const a=await compileAtari800(source),b=await compileAtari800(source.replaceAll('lda #$2e','lda #$4e'));assert.notEqual(hash(a.program),hash(b.program));
  assert.equal((await request(runtime,{type:'load',program:a.program})).type,'ready');let first;for(let i=0;i<4;i++)first=await request(runtime,{type:'frame',id:i,count:3});
  runtime.postMessage({type:'key',code:'ArrowRight',down:true});let moved;for(let i=0;i<4;i++)moved=await request(runtime,{type:'frame',id:i+4,count:3});runtime.postMessage({type:'release'});assert.notEqual(hash(first.rgba),hash(moved.rgba));
  await request(runtime,{type:'load',program:b.program});let edited;for(let i=0;i<4;i++)edited=await request(runtime,{type:'frame',id:i,count:3});assert.notEqual(hash(first.rgba),hash(edited.rgba));
  await request(runtime,{type:'load',program:a.program.slice()});let imported;for(let i=0;i<4;i++)imported=await request(runtime,{type:'frame',id:i,count:3});assert.equal(hash(first.rgba),hash(imported.rgba));
  const directory=new URL('../artifacts/atari800-mature/beacon/',import.meta.url);await mkdir(directory,{recursive:true});
  await writeFile(new URL('beacon-initial.png',directory),png(first.rgba));await writeFile(new URL('beacon-moved.png',directory),png(moved.rgba));await writeFile(new URL('beacon-edited-red.png',directory),png(edited.rgba));await writeFile(new URL('BEACON.XEX',directory),a.program);
  const evidence={core:'Atari800 7.2.1 with Altirra replacement firmware',test:'Node-hosted production module Workers, not browser/UI evidence',sourceSha256:hash(source),binarySha256:hash(a.program),editedBinarySha256:hash(b.program),initialFrameSha256:hash(first.rgba),movedFrameSha256:hash(moved.rgba),editedFrameSha256:hash(edited.rgba),reimportMatches:true,bytes:a.program.length,compilerVersion:a.compilerVersion,width:384,height:240};await writeFile(new URL('worker-results.json',directory),JSON.stringify(evidence,null,2)+'\n');
 }finally{await runtime.terminate();globalThis.Worker=prior;}
});
test('browser compiler wrapper abort, genuine errors, transport faults and timeouts fail cleanly',async()=>{
 const prior=globalThis.Worker;globalThis.Worker=CompilerWorker;
 try{
  await assert.rejects(compileAtari800('NOT AN OPCODE'),/main.asm:1/);
  const aborted=new AbortController();aborted.abort();await assert.rejects(compileAtari800(source,{signal:aborted.signal}),{name:'AbortError'});
  const running=new AbortController();const pending=compileAtari800(source,{signal:running.signal});running.abort();await assert.rejects(pending,{name:'AbortError'});
  let terminated=0;globalThis.Worker=class{postMessage(){}terminate(){terminated++;}};await assert.rejects(compileAtari800(source,{timeoutMs:100}),/timed out/);assert.equal(terminated,1);
  globalThis.Worker=class{postMessage(){throw Error('post failed');}terminate(){terminated++;}};await assert.rejects(compileAtari800(source),/post failed/);assert.equal(terminated,2);
 }finally{globalThis.Worker=prior;}
});
test('production Workers compile all-mode RAM-font source, render it, and preserve exact native reimport',async()=>{
 const prior=globalThis.Worker;globalThis.Worker=CompilerWorker;const runtime=nodeWorker('./fixtures/atari800-node-worker.mjs');
 try{
  const source=await readFile(new URL('../src/examples/antic-field-guide.asm',import.meta.url),'utf8');
  const a=await compileAtari800(source),b=await compileAtari800(source.replaceAll('$81,$42,$24,$18,$18,$24,$42,$81','$ff,$81,$81,$81,$81,$81,$81,$ff'));
  const render=async program=>{assert.equal((await request(runtime,{type:'load',program})).type,'ready');await request(runtime,{type:'frame',id:1,count:3});return request(runtime,{type:'frame',id:2,count:1});};
  const first=await render(a.program),edited=await render(b.program),imported=await render(a.program.slice());
  assert.notEqual(hash(a.program),hash(b.program));assert.notEqual(hash(first.rgba),hash(edited.rgba));assert.equal(hash(first.rgba),hash(imported.rgba));
  const dir=new URL('../artifacts/atari800-mature/antic/',import.meta.url);await mkdir(dir,{recursive:true});
  await writeFile(new URL('ANTIC.XEX',dir),a.program);await writeFile(new URL('all-modes.png',dir),png(first.rgba));await writeFile(new URL('edited-font.png',dir),png(edited.rgba));
  await writeFile(new URL('worker-results.json',dir),JSON.stringify({core:'Atari800 7.2.1 with Altirra replacement firmware',test:'Real compiler/runtime Workers hosted by Node, not browser screenshots',sourceSha256:hash(source),binarySha256:hash(a.program),editedBinarySha256:hash(b.program),frameSha256:hash(first.rgba),editedFrameSha256:hash(edited.rgba),exactReimport:true,width:384,height:240,bytes:a.program.length},null,2)+'\n');
 }finally{await runtime.terminate();globalThis.Worker=prior;}
});
