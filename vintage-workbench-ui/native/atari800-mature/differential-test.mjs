// SPDX-License-Identifier: GPL-2.0-or-later
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root=path.dirname(new URL(import.meta.url).pathname),out=process.env.A8_OUT||path.join(root,'build');
const {default:create}=await import(pathToFileURL(path.join(out,'atari800.mjs')));
const binary=await readFile(path.join(out,'atari800.wasm'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const results=[];
const fixtures=[['xex',path.resolve(root,'../../artifacts/browser-atari800/BEACON.XEX')],['xex',path.join(out,'original-hardware-probe.xex')]];
if(process.argv[2])fixtures.push(['atr',path.resolve(process.argv[2])]);
for(const [kind,file]of fixtures){
 const name=path.basename(file),dir=path.join(out,'native-'+name);await mkdir(dir,{recursive:true});
 execFileSync(path.join(out,'native-probe'),[kind,file,dir],{cwd:dir});
 const m=await create({wasmBinary:binary,printErr:()=>{}});
 // Upstream initializes the POKEY RANDOM phase from host time. Control only
 // that input in this differential test; production uses the normal clock.
 const now=Date.now;Date.now=()=>1700000000000;try{assert.equal(m._a8_init(44100),0)}finally{Date.now=now;}
 const frames=n=>{for(let i=0;i<n;i++)assert.equal(m._a8_frame(),0)};frames(180);
 const media=await readFile(file),p=m._malloc(media.length);m.HEAPU8.set(media,p);assert.equal(m[kind==='atr'?'_a8_load_atr':'_a8_load_xex'](p,media.length),0);m._free(p);
 let n=0;if(kind==='atr')frames(1240);else{while(m._a8_loading()&&n<600){frames(1);n++;}assert.equal(m._a8_loading(),0);frames(3);frames(60);m._a8_joystick(0,8);frames(8);m._a8_release();frames(1);m._a8_joystick(0,16);frames(2);}
 const metadata={frames:m._a8_frame_number(),pc:m._a8_pc(),samples:m._a8_audio_samples(),loadFrames:n};
 assert.deepEqual(metadata,JSON.parse(await readFile(path.join(dir,'metadata.json'),'utf8')));
 const rgba=m.HEAPU8.slice(m._a8_rgba(),m._a8_rgba()+384*240*4),nativeRGBA=await readFile(path.join(dir,'frame.rgba'));
 assert.equal(hash(rgba),hash(nativeRGBA),'native vs wasm RGBA');
 const memory=m.HEAPU8.slice(m._a8_ram(),m._a8_ram()+65536),nativeRAM=await readFile(path.join(dir,'ram.bin'));
 const diffs=Array.from(memory.keys()).filter(i=>memory[i]!==nativeRAM[i]);
 assert.equal(diffs.length,0,`native vs wasm RAM: ${diffs.slice(0,10)}`);
 const audio=m.HEAPU8.slice(m._a8_audio(),m._a8_audio()+m._a8_audio_samples()*2),nativeAudio=await readFile(path.join(dir,'audio.s16le'));
 const pcmDiff=[];const a=new Int16Array(audio.buffer),b=new Int16Array(nativeAudio.buffer,nativeAudio.byteOffset,nativeAudio.length/2);
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])pcmDiff.push(Math.abs(a[i]-b[i]));
 // MZPOKEY uses C rand() for ±1 LSB audio dither; libc PRNG differs by host.
 // The floating-point filtered signal should otherwise match to quantization.
 assert.ok(Math.max(0,...pcmDiff)<=2,'native vs wasm PCM exceeds two signed16 quantization steps');
 results.push({fixture:name,kind,metadata,rgbaSha256:hash(rgba),ramSha256:hash(memory),audio:{nativeSha256:hash(nativeAudio),wasmSha256:hash(audio),differentSamples:pcmDiff.length,maxAbsoluteDifference:Math.max(0,...pcmDiff)}});
 console.log('PASS native/WASM differential:',name,metadata,'PCM max difference',Math.max(0,...pcmDiff));m._a8_shutdown();
}
await writeFile(path.join(out,'differential-report.json'),JSON.stringify({powerOnUnixSeconds:1700000000,powerOnClock:'controlled test-only host clock, same on native/WASM',results},null,2)+'\n');
