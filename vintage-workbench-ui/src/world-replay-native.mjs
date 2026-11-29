import {generateWorldSource} from './world-foundry-core.mjs';
import {compareWorldRoutes} from './world-route-comparison.mjs';
import {worldPlayfieldBits} from './world-foundry-vcs.mjs';
import {captureWorldReplay, observedBy} from './world-replay-contract.mjs';

const keys = Object.freeze({up:'ArrowUp', down:'ArrowDown', left:'ArrowLeft', right:'ArrowRight'});
const hash = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');
const ticks=(core,count,signal)=>{for(let i=0;i<count;i++){signal?.throwIfAborted();core.frame();}};
const buildFor={
 nes:async()=> (await import('./compilers/cc65-core.mjs')).compileInWorker,
 gameboy:async()=> (await import('./compilers/rgbds-core.mjs')).compileInWorker,
 spectrum:async()=> (await import('./compilers/spectrum-compiler-core.mjs')).compileSpectrumInWorker,
 c64:async()=> (await import('./compilers/c64-compiler-core.mjs')).compileC64InWorker,
 atari:async()=> (await import('./compilers/atari800-compiler-core.mjs')).compileAtari800InWorker,
 atari2600:async()=> (await import('./compilers/atari2600-compiler-core.mjs')).compileAtari2600InWorker,
 dos:async()=>{
  // Inside the replay worker, assemble directly: nested module Workers fail there.
  if(typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope){
   const {compileNasmInWorker}=await import('./compilers/nasm-wasi-worker.mjs');
   return (source,{signal}={})=>compileNasmInWorker(source,{signal});
  }
  return (await import('./compilers/browser-nasm.js')).compileDos;
 },
};

function framedAdapter(create, read, warm, step, world){
 return {async boot(media,signal){
  const core=await create(media);
  try{ticks(core,warm,signal);}catch(error){await core.dispose();throw error;}
  return {move(move,signal){
   core.key(keys[move],true);
   try{ticks(core,step,signal);}finally{core.key(keys[move],false);}
   ticks(core,step,signal);
  },read:cell=>read(core,cell,world),dispose:()=>core.dispose()};
 }};
}

function byteReader(map,position,remaining,read){
 return (core,cell)=>{
   const memory=read(core);
   return {tile:memory(map+cell),position:memory(position),remaining:memory(remaining)};
 };
}
const peek=core=>address=>core.inspect(address,1).ram[0];
const memory=core=>{const {memory}=core.inspect();return address=>memory[address];};

/** Run a generated World Foundry build, never arbitrary editor programs. */
export async function runWorldReplay(request,{onProgress=()=>{},signal,adapterFor,compilerFor}={}){
 const {target,world,pixels,route,attempt,alternate,cell,checkpoints}=captureWorldReplay(request);
 signal?.throwIfAborted();
 const {source}=generateWorldSource(target,pixels,world);
 const compile=compilerFor ? await compilerFor(target) : await buildFor[target]();
 onProgress({stage:'build'});
 const build=await compile(source,{signal,timeoutMs:60000});
 signal?.throwIfAborted();
 const sourceSha256=await hash(new TextEncoder().encode(source));
 if(!(build.program instanceof Uint8Array)||!build.program.length||build.program.length>1048576)throw Error('Unexpected generated program.');
 const binarySha256=await hash(build.program);
 if((build.sourceSha256&&build.sourceSha256!==sourceSha256)||(build.binarySha256&&build.binarySha256!==binarySha256))throw Error('Build byte identity did not match.');
 const adapter=adapterFor ? await adapterFor(target,world) : await createWorldReplayAdapter(target,world);
 onProgress({stage:'replay'});
 const result=await compareWorldRoutes({media:build.program,route,attempt,alternate,cell,adapter,signal,checkpoints:checkpoints===true});
 return {...result,target,sourceSha256,binarySha256,observation:observedBy(target)};
}

export async function createWorldReplayAdapter(target,world,{readAsset,atariWasm,gameboyOptions,dosDependencies}={}){
 switch(target){
  case 'nes':{
   const {createNesCore}=await import('./emulators/nes-core.mjs');
   return framedAdapter(createNesCore,byteReader(0x0300,0,3,peek),60,4,world);
  }
  case 'gameboy':{
   const {createGameBoyReplayCore}=await import('./world-replay-gameboy.mjs');
   return framedAdapter(media=>createGameBoyReplayCore(media,gameboyOptions),byteReader(0xc100,0xc000,0xc003,peek),60,4,world);
  }
  case 'spectrum':{
   const {createSpectrumCore}=await import('./emulators/spectrum-core.mjs');
   return framedAdapter(createSpectrumCore,byteReader(0xf100,0xf000,0xf002,memory),8,8,world);
  }
  case 'c64':{
   const {createC64Core}=await import('./emulators/c64-core.mjs');
   return framedAdapter(media=>createC64Core(media,{readAsset}),byteReader(0xc100,0xc000,0xc002,peek),8,8,world);
  }
  case 'atari':{
   const {createAtari800Machine}=await import('./emulators/atari800-machine.mjs');
   return framedAdapter(media=>createAtari800Machine(media,{wasmBinary:atariWasm}),byteReader(0x7000,0x80,0x81,memory),20,8,world);
  }
  case 'atari2600':{
   const {createAtari2600Core}=await import('./emulators/atari2600-core.mjs');
   return framedAdapter(createAtari2600Core,(core,cell,map)=>{
    const {offset,mask}=worldPlayfieldBits(cell);
    const bits=core.read(0x8d+offset)&mask;
    if(bits!==0&&bits!==mask&&bits!==(mask&-mask))throw Error('Unexpected Atari playfield encoding.');
    // Exit is placed separately by the kernel; no packed map bits encode it.
    return {tile:map.tiles[cell]===3?null:bits===mask?1:bits===0?0:2,position:core.read(0x80),remaining:core.read(0x81)};
   },20,3,world);
  }
  case 'dos':{
   const {createDosReplayAdapter}=await import('./world-replay-dos.mjs');
   return createDosReplayAdapter(world,{dependencies:dosDependencies});
  }
  default:throw Error('Unsupported replay target.');
 }
}
