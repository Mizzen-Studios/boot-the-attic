import test from 'node:test';import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';import {readFile,mkdir,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {deflateSync} from 'node:zlib';
import {compileSpectrum} from '../src/compilers/browser-spectrum-compiler.js';
const source=await readFile(new URL('../src/examples/spectrum-lights.asm',import.meta.url),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
function nodeWorker(file){const worker=new Worker(new URL(file,import.meta.url));return worker;}
function request(worker,message){return new Promise((resolve,reject)=>{
 const finish=(error,data)=>{clearTimeout(timer);worker.off('message',onMessage);worker.off('error',onError);error?reject(error):resolve(data);};
 const onMessage=data=>finish(data.type==='error'?Error(data.error):null,data),onError=error=>finish(error);
 const timer=setTimeout(()=>finish(Error('Worker timed out')),5000);worker.once('message',onMessage);worker.once('error',onError);worker.postMessage(message);
});}
class CompilerWorker{constructor(){this.worker=nodeWorker('./fixtures/spectrum-compiler-worker.mjs');this.worker.on('message',data=>this.onmessage?.({data}));this.worker.on('error',e=>this.onerror?.({message:e.message,preventDefault(){}}));}postMessage(m){this.worker.postMessage(m);}terminate(){return this.worker.terminate();}}
function png(rgba){const crc=b=>{let c=0xffffffff;for(const n of b){c^=n;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};const chunk=(type,d)=>{const b=Buffer.alloc(d.length+12);b.writeUInt32BE(d.length);b.write(type,4);Buffer.from(d).copy(b,8);b.writeUInt32BE(crc(b.subarray(4,-4)),b.length-4);return b;};const header=Buffer.alloc(13);header.writeUInt32BE(320);header.writeUInt32BE(240,4);header[8]=8;header[9]=6;const rows=Buffer.alloc(240*1281);for(let y=0;y<240;y++)Buffer.from(rgba.subarray(y*1280,(y+1)*1280)).copy(rows,y*1281+1);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);}
test('production compiler and runtime Workers build, execute, change pixels with input and export/reimport',async()=>{
 const prior=globalThis.Worker;globalThis.Worker=CompilerWorker;const runtime=nodeWorker('./fixtures/spectrum-node-worker.mjs');
 try{
  const a=await compileSpectrum(source),b=await compileSpectrum(source.replace('INK EQU 6','INK EQU 2'));assert.notEqual(hash(a.program),hash(b.program));
  assert.equal((await request(runtime,{type:'load',program:a.program})).type,'ready');let first;for(let i=0;i<4;i++)first=await request(runtime,{type:'frame',id:i,count:3});
  runtime.postMessage({type:'key',code:'ArrowRight',down:true});let moved;for(let i=0;i<4;i++)moved=await request(runtime,{type:'frame',id:i+4,count:3});runtime.postMessage({type:'release'});assert.notEqual(hash(first.rgba),hash(moved.rgba));
  await request(runtime,{type:'load',program:b.program});let edited;for(let i=0;i<4;i++)edited=await request(runtime,{type:'frame',id:i,count:3});assert.notEqual(hash(first.rgba),hash(edited.rgba));
  await request(runtime,{type:'load',program:a.program.slice()});let imported;for(let i=0;i<4;i++)imported=await request(runtime,{type:'frame',id:i,count:3});assert.equal(hash(first.rgba),hash(imported.rgba));
  const directory=new URL('../artifacts/browser-spectrum/',import.meta.url);await mkdir(directory,{recursive:true});
  await writeFile(new URL('lights-initial.png',directory),png(first.rgba));await writeFile(new URL('lights-moved.png',directory),png(moved.rgba));await writeFile(new URL('lights-edited-red.png',directory),png(edited.rgba));await writeFile(new URL('LIGHTS.SNA',directory),a.program);
  const evidence={test:'Node-hosted production module Workers, not browser/UI evidence',sourceSha256:hash(source),binarySha256:hash(a.program),editedBinarySha256:hash(b.program),initialFrameSha256:hash(first.rgba),movedFrameSha256:hash(moved.rgba),editedFrameSha256:hash(edited.rgba),reimportMatches:true,bytes:a.program.length,compilerVersion:a.compilerVersion,width:320,height:240};await writeFile(new URL('worker-results.json',directory),JSON.stringify(evidence,null,2)+'\n');
 }finally{await runtime.terminate();globalThis.Worker=prior;}
});
test('browser compiler wrapper abort, genuine errors, transport faults and timeouts fail cleanly',async()=>{
 const prior=globalThis.Worker;globalThis.Worker=CompilerWorker;
 try{
  await assert.rejects(compileSpectrum('NOT AN OPCODE'),/main.asm:1/);
  const aborted=new AbortController();aborted.abort();await assert.rejects(compileSpectrum(source,{signal:aborted.signal}),{name:'AbortError'});
  const running=new AbortController();const pending=compileSpectrum(source,{signal:running.signal});running.abort();await assert.rejects(pending,{name:'AbortError'});
  let terminated=0;globalThis.Worker=class{postMessage(){}terminate(){terminated++;}};await assert.rejects(compileSpectrum(source,{timeoutMs:100}),/timed out/);assert.equal(terminated,1);
  globalThis.Worker=class{postMessage(){throw Error('post failed');}terminate(){terminated++;}};await assert.rejects(compileSpectrum(source),/post failed/);assert.equal(terminated,2);
 }finally{globalThis.Worker=prior;}
});

test('production runtime Worker boots local test firmware and imports Z80 with genuine audio output',async()=>{
 const worker=nodeWorker('./fixtures/spectrum-node-worker.mjs');
 try{
  const rom=new Uint8Array(16384);rom.set([0x3e,2,0xd3,0xfe,0x76]);
  assert.equal((await request(worker,{type:'load',rom})).type,'ready');const boot=await request(worker,{type:'frame',id:1,count:1});assert.deepEqual([...boot.rgba.subarray(0,4)],[205,0,0,255]);assert.equal(boot.sampleRate,44100);assert.ok(boot.audio instanceof Float32Array);
  const program=new Uint8Array(49182);program[7]=128;program[9]=255;program[29]=1;program.set([0x3e,16,0xd3,0xfe,0x06,120,0x10,0xfe,0xaf,0xd3,0xfe,0x06,120,0x10,0xfe,0xc3,0,0x80],30+16384);
  await request(worker,{type:'load',program,format:'z80'});const frame=await request(worker,{type:'frame',id:2,count:3});assert.equal(frame.frames,3);assert.ok(frame.audio.length>2600&&frame.audio.length<2700);assert.ok(frame.audio.some(x=>x>0.19));assert.ok(frame.audio.includes(0));
  await assert.rejects(request(worker,{type:'load',rom:new Uint8Array(10)}),/16,384/);
  await assert.rejects(request(worker,{type:'frame',id:3,count:1}),/not been loaded/);
 }finally{await worker.terminate();}
});
