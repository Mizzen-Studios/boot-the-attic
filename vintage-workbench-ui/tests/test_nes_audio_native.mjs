import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {pulseToneROM} from './fixtures/nes-audio-probe.mjs';
import {createNesAudio, validateNesAudio} from '../src/emulators/nes-audio.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');

test('original pulse diagnostic emits actual APU stereo near 440 Hz',()=>{
 const core=createNesCore(pulseToneROM()), pcm=[];
 try {for(let i=0;i<80;i++){const f=core.frame();validateNesAudio(f.audio,f.sampleRate);if(i>20)for(let j=0;j<f.audio.length;j+=2)pcm.push(f.audio[j]);}
 const mean=pcm.reduce((a,b)=>a+b,0)/pcm.length;let crossings=0;
 for(let i=1;i<pcm.length;i++)if(pcm[i-1]<mean&&pcm[i]>=mean)crossings++;
 const frequency=crossings*48000/pcm.length,rms=Math.sqrt(pcm.reduce((a,b)=>a+(b-mean)**2,0)/pcm.length);
 assert.ok(frequency>435&&frequency<445,`frequency ${frequency}`);assert.ok(rms>0.01&&rms<0.2,`rms ${rms}`);
 } finally {core.dispose();}
});
test('silent original cartridge remains silent after APU warm-up',()=>{
 const core=createNesCore(pulseToneROM({silent:true}));try{let f;for(let i=0;i<120;i++)f=core.frame();assert.ok(f.audio.every(x=>Math.abs(x)<0.001));}finally{core.dispose();}
});
test('batched APU capture is bounded, deterministic and returned buffers do not alias',()=>{
 const a=createNesCore(pulseToneROM()), b=createNesCore(pulseToneROM());try{
 const first=a.frame(3), frames=[b.frame(),b.frame(),b.frame()];assert.deepEqual(first.rgba,frames.at(-1).rgba);assert.deepEqual(a.inspect(),b.inspect());
 const combined=Float32Array.from(frames.flatMap(f=>Array.from(f.audio)));assert.deepEqual(first.audio,combined);assert.ok(first.audio.length<=8192);
 const old=hash(first.audio);a.frame();assert.equal(hash(first.audio),old);
 }finally{a.dispose();b.dispose();}
});
test('production Worker transfers genuine PCM and rejects work after failure',async()=>{
 const workerUrl=new URL('../src/emulators/browser-nes-worker.js',import.meta.url).href;
 const worker=new Worker(`const {parentPort}=require('node:worker_threads');global.self={postMessage:(m,t)=>parentPort.postMessage(m,t)};import(${JSON.stringify(workerUrl)}).then(()=>parentPort.on('message',data=>self.onmessage({data})));`,{eval:true});
 const next=()=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker timeout')),5000);worker.once('message',m=>{clearTimeout(timer);resolve(m)});worker.once('error',reject)});
 try{let response=next();worker.postMessage({type:'load',program:pulseToneROM()});assert.equal((await response).type,'ready');
 response=next();worker.postMessage({type:'frame',id:1,count:3});const msg=await response;assert.equal(msg.type,'frame');validateNesAudio(msg.audio,msg.sampleRate);assert.ok(msg.audio.length>0);assert.equal(msg.frames,3);
 response=next();worker.postMessage({type:'frame',id:2,count:4});assert.equal((await response).type,'error');
 response=next();worker.postMessage({type:'frame',id:3,count:1});assert.equal((await response).type,'error');
 }finally{await worker.terminate();}
});

test('audio constructor closes context when graph setup fails',()=>{
 for(const stage of ['gain','connect']) {let closed=0;assert.throws(()=>createNesAudio({createContext:()=>({close:async()=>{closed++},createGain:()=>{if(stage==='gain')throw Error('gain');return {gain:{},connect(){throw Error('connect')},disconnect(){}}}})}));assert.equal(closed,1);}
});
test('native video and RAM retain pre-audio baseline identity at frame 120',()=>{
 const core=createNesCore(pulseToneROM());try{let f;for(let i=0;i<120;i++)f=core.frame();
 assert.equal(hash(f.rgba),'7484ce2f3c23c6caf9ec76eab34bbabfb42b426e407a91434c406dff1672aa70');
 assert.equal(hash(core.inspect(0,65536).ram),'75b619e6a6836f8fbb1e600cf0ad685549c456792f6c7362f83c9f7ccda81d13');
 }finally{core.dispose();}
});
