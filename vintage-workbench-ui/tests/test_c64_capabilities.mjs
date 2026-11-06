// Genuine production chips WASM + replacement ROMs, including the Worker path.
// Original machine-code fixtures only. No browser, speaker or game-corpus claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {createC64Core} from '../src/emulators/c64-core.mjs';
import {inspectC64PRG, validateC64PRG} from '../src/emulators/c64-format.mjs';
import {compileC64InWorker} from '../src/compilers/c64-compiler-core.mjs';
const readAsset = async url => new Uint8Array(await readFile(url));
const wasmBinary = Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await readFile(new URL(`../src/vendor/cc65/${name}.wasm`,import.meta.url))])));
const build = source => compileC64InWorker(source,{wasmBinary});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function prg({entry=0x900,line=123,spaces=true}={}) {
  const command = [...(spaces?[32]:[]),0x9e,...new TextEncoder().encode((spaces?' ':'')+entry+(spaces?' ':''))];
  const next = 0x801+4+command.length+1;
  const code = [0x78,0xa9,0x35,0x85,1,0xa9,12,0x8d,0x20,0xd0,0x4c,(entry+10)&255,(entry+10)>>8];
  const bytes = new Uint8Array(entry-0x801+2+code.length);
  bytes.set([1,8,next&255,next>>8,line&255,line>>8,...command,0,0,0]);
  bytes.set(code,entry-0x801+2);return bytes;
}

test('native SYS validation accepts linked decimal entries and rejects commands, malformed links and unsafe entries',()=>{
  const original=prg();assert.equal(validateC64PRG(original),original);
  assert.deepEqual(inspectC64PRG(original),{loadAddress:0x801,entryAddress:0x900,payloadLength:0x900-0x801+13,endAddress:0x90d});
  for(const entry of [0x900,0x1234,0x9ff0])assert.equal(inspectC64PRG(prg({entry,spaces:false,line:63999})).entryAddress,entry);
  const malformed=[];
  for(const [offset,value] of [[0,0],[2,0],[3,255],[5,255],[6,0x99],[14,58],[15,1],[16,1]]){const bytes=original.slice();bytes[offset]=value;malformed.push(bytes);}
  for(const digits of ['00000','65535','2049 ','2304+','2304:']){const bytes=original.slice();bytes.set(new TextEncoder().encode(digits),9);malformed.push(bytes);}
  for(const bytes of malformed)assert.throws(()=>validateC64PRG(bytes));
  let seed=1;for(let i=0;i<1000;i++){
    const bytes=original.slice();seed=(Math.imul(seed,1664525)+1013904223)>>>0;bytes[seed%18]=(seed>>>8)&255;
    let info;try {info=inspectC64PRG(bytes);}catch(error){assert.ok(error instanceof Error);continue;}
    assert.ok(info.entryAddress>=0x80d&&info.entryAddress<info.endAddress&&info.endAddress<=0xa000);
  }
});

test('real replacement RUN/SYS executes non-2061 entry addresses without forcing PC',async()=>{
  for(const options of [{entry:0x900,spaces:true,line:123},{entry:0x1234,spaces:false,line:1},{entry:0x9ff0,spaces:true,line:63999}]){
    const program=prg(options),before=hash(program),core=await createC64Core(program,{readAsset});
    try{core.frame(3);assert.equal(core.inspect().border,12);assert.ok(core.inspect().pc>=options.entry+10&&core.inspect().pc<=options.entry+12);assert.equal(hash(program),before);}
    finally{core.dispose();}
  }
});

test('firmware-only boot uses the actual reset vector, keyboard matrix and safe lifecycle',async()=>{
  const core=await createC64Core(undefined,{readAsset,inputMode:'keyboard'});
  try{assert.match(core.bootScreen,/READY\./);const before=core.inspect(0x400,1000).ram.filter(x=>(x&127)===1).length;core.key('KeyA',true);for(let i=0;i<8;i++)core.frame(3);core.releaseKeys();assert.equal(core.frame().rgba.length,426496);assert.equal(core.inspect(0x400,1000).ram.filter(x=>(x&127)===1).length,before+1,'real firmware types A into screen RAM');}
  finally{core.dispose();}assert.throws(()=>core.setJoystickPort(1),/disposed/);
  let reads=0;await assert.rejects(createC64Core(undefined,{readAsset:()=>reads++,inputMode:'invalid'}),/input mode/);assert.equal(reads,0);
});

const inputSource=`.segment "CODE"
sei
lda #$35
sta $01
loop:
lda #0
sta $dc02
sta $dc03
lda $dc00
sta $c000
lda $dc01
sta $c001
lda #$ff
sta $dc02
lda #$7f
sta $dc00
lda $dc01
sta $c002
lda #$fe
sta $dc00
lda $dc01
sta $c003
jmp loop
`;
test('actual 6510 reads both joystick ports and mode changes release real matrix contacts',async()=>{
  const {program}=await build(inputSource),core=await createC64Core(program,{readAsset});
  const read=()=>{core.frame(2);return core.inspect(0xc000,4).ram;};
  try{
    assert.equal(read()[0]&31,31);core.key('ArrowUp',true);assert.equal(read()[0]&31,30);
    core.setJoystickPort(1);assert.equal(read()[0]&31,31);assert.equal(read()[1]&31,31);
    core.key('ArrowUp',true);assert.equal(read()[0]&31,31);assert.equal(read()[1]&31,30);
    core.releaseKeys();assert.equal(read()[1]&31,31);
    core.key('Space',true);assert.equal(read()[1]&16,0);core.setInputMode('keyboard');assert.equal(read()[1]&16,16);
    core.key('Space',true);const space=read();assert.equal(space[0]&31,31);assert.equal(space[1]&31,31);assert.equal(space[2]&16,0);
    core.releaseKeys();core.key('ArrowDown',true);assert.equal(read()[3]&128,0);core.releaseKeys();assert.equal(read()[3]&128,128);
    core.key('ArrowRight',true);assert.equal(read()[3]&4,0);core.setInputMode('joystick');assert.equal(read()[3]&4,4);
  }finally{core.dispose();}
});

const sidSource = volume => `.segment "CODE"
sei
lda #$35
sta $01
lda #0
sta $d400
sta $d405
lda #$20
sta $d401
lda #$f0
sta $d406
lda #${volume}
sta $d418
lda #$21
sta $d404
loop: jmp loop
`;
test('real SID register writes produce bounded, deterministic 44.1 kHz PCM instead of canned audio',async()=>{
  const audible=await build(sidSource(15)),silent=await build(sidSource(0));
  const core=await createC64Core(audible.program,{readAsset}),repeat=await createC64Core(audible.program,{readAsset}),mute=await createC64Core(silent.program,{readAsset});
  try{
    const a=core.frame(3),b=repeat.frame(3),c=mute.frame(3);assert.equal(a.sampleRate,44100);assert.ok(a.audio.length>=2500&&a.audio.length<=2800);
    assert.deepEqual(a.audio,b.audio);assert.ok(a.audio.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));assert.ok(a.audio.some(x=>Math.abs(x)>.01));assert.ok(c.audio.every(x=>x===0));
    const copies=a.audio.slice();core.frame(3);assert.deepEqual(a.audio,copies,'returned PCM owns its storage');
    let samples=0;for(let i=0;i<50;i++)samples+=core.frame().audio.length;assert.ok(samples>=43800&&samples<=44100,`PAL second samples: ${samples}`);
    const evidence={proof:'Actual unmodified chips SID + 6510 WASM; original program configures voice 1 sawtooth, ADSR and master volume. Node execution, not browser/audio-device acceptance.',core:'floooh/chips 9e88298ce56319953ac7a43213a1120359f7a3a6',sampleRate:a.sampleRate,threeFrameSamples:a.audio.length,pcmSha256:hash(new Uint8Array(a.audio.buffer)),fiftyFrameSamples:samples,volumeZeroSilent:true,repeatDeterministic:true,range:[Math.min(...a.audio),Math.max(...a.audio)]};
    if(process.env.C64_WRITE_EVIDENCE==='1'){const path=new URL('../artifacts/c64-capabilities/',import.meta.url);await mkdir(path,{recursive:true});await writeFile(new URL('sid-pcm.json',path),JSON.stringify(evidence,null,2)+'\n');}
    console.log(JSON.stringify(evidence));
  }finally{core.dispose();repeat.dispose();mute.dispose();}
});

test('production Worker transports native entry, port/mode changes and SID PCM, then terminates',async()=>{
  const {program}=await build(sidSource(15));const worker=new Worker(new URL('./fixtures/c64-node-worker.mjs',import.meta.url));
  const next=()=>new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('C64 Worker timeout')),6000);worker.once('message',m=>{clearTimeout(timeout);resolve(m);});});
  try{
    let response=next();worker.postMessage({type:'load',program,inputMode:'keyboard',joystickPort:1});assert.equal((await response).type,'ready');
    worker.postMessage({type:'inputMode',inputMode:'joystick'});worker.postMessage({type:'joystickPort',joystickPort:2});worker.postMessage({type:'key',code:'Space',down:true});worker.postMessage({type:'release'});
    response=next();worker.postMessage({type:'frame',id:42,count:3});const frame=await response;assert.equal(frame.type,'frame');assert.equal(frame.id,42);assert.equal(frame.frames,3);assert.ok(frame.audio instanceof Float32Array);assert.ok(frame.audio.some(x=>Math.abs(x)>.01));assert.equal(frame.sampleRate,44100);
    response=next();worker.postMessage({type:'joystickPort',joystickPort:99});assert.match((await response).error,/port/);
  }finally{await worker.terminate();}
});
