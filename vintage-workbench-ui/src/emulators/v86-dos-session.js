// One owned module Worker per guest. All assets are local, pinned, and ephemeral.
export const DOS_RUNTIME_VERSION='0.5.473';
export const DOS_RUNTIME_BUILD='v86 315b2b0b758703ef0e6cc7b4088d6068f83f3c20';
const ASSETS={
 wasm:['v86/v86.wasm','2f0c4150f266415b754a84a32e6f8e4c975a1d3abb94c78b047fa30027db1ef1'],
 fallback:['v86/v86-fallback.wasm','4eb64c9b7908d5931c1868eea4824b3a0a628eb86e6eac09d133776b50922d81'],
 bios:['seabios/seabios.bin','6cf00b63561464e4bad0c58cf8e1135f181b24a50b82b572bffb22497f50fc6a'],
 vgabios:['seabios/vgabios.bin','84f1f09a4e7ce66bb203f7f569af6f1068bfb1c6fe1ff4ea35713a3cd241f4df'],
 kernel:['freedos/KERNEL.SYS','00962622560d83d432ff32b77ca88b13329233415e844af6cac3a1a2f09696d0'],
 command:['freedos/COMMAND.COM','d33d3e0a3a0c02ef74d9b9e6d72a3adc7969630bacb7ec8e4e6a7cb197dcefb2'],
 boot:['freedos/boot12.bin','d6fe9839ab6df6e97a325aa31eb9efb8c2c121d92955708098e020397c1ff3a5']};
const CD_ASSETS={gcdrom:['dos-cdrom/GCDROM.SYS','4b83023c027f9be688d2c28fd852f5ab710959dfcb468829150b9f6d69263cd2'],shsucdx:['dos-cdrom/SHSUCDX.COM','4c3f5bb855cdce10e34e9c678945cf9c7880ab5f2c987b3047c1b7569b128297']};
export const abortError=()=>Object.assign(Error('DOS operation cancelled.'),{name:'AbortError'});
export async function sha256(bytes){if(!globalThis.crypto?.subtle)throw Error('DOS needs HTTPS or localhost for asset verification.');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');}
export const fetchDosAsset=async(path,signal)=>{const response=await fetch(new URL('../vendor/'+path,import.meta.url),{signal,cache:'force-cache'});if(!response.ok)throw Error('Could not load local '+path+' ('+response.status+').');return new Uint8Array(await response.arrayBuffer());};
export function createDosSession({createWorker=(url)=>new Worker(url,{type:'module'}),fetchAsset=fetchDosAsset,workerUrl=new URL('./v86-dos-worker.js',import.meta.url),onFrame=()=>{},onText=()=>{},onError=()=>{},onDebug=()=>{},onSpeaker=()=>{},requestTimeoutMs=15000}={}){
 let worker=null,closed=false,booting=false,debugSession=false,nextId=0,rejectBoot=null;const pending=new Map(),controller=new AbortController();
 function terminate(error=abortError()){if(closed)return;closed=true;controller.abort();worker?.terminate();worker=null;rejectBoot?.(error);rejectBoot=null;for(const {reject,timer} of pending.values()){clearTimeout(timer);reject(error);}pending.clear();}
 function fail(error){if(closed)return;terminate(error);onError(error);}
 async function boot(files,{render=true,diskImage=null,diskImageB=null,hardDiskImage=null,isoImage=null,geometryBytes,machineState=null,transferMedia=false,debugProgram=null,debugCheckpoint=null,debugPoints=null,debugAddress=null,watchAddresses=null}={}){
  if(closed)throw abortError();if(booting)throw Error('DOS session already booted.');
  if(!debugProgram&&(debugCheckpoint!==null||debugPoints!==null||debugAddress!==null||watchAddresses!==null))throw Error('Debug options require a debug program.');
  const word=value=>Number.isInteger(value)&&value>=0&&value<=0xffff;
  if(debugCheckpoint!==null&&(!(debugCheckpoint instanceof Uint32Array)||debugCheckpoint.length!==8))throw Error('A DOS debug checkpoint must be 8 32-bit words.');
  if(debugPoints!==null&&(!Array.isArray(debugPoints)||debugPoints.length>32||!debugPoints.every(word)))throw Error('Invalid DOS breakpoints.');
  if(debugAddress!==null&&(!word(debugAddress)||debugAddress>0xfff0))throw Error('Invalid DOS debug address.');
  if(watchAddresses!==null&&(!Array.isArray(watchAddresses)||watchAddresses.length>8||!watchAddresses.every(word)||new Set(watchAddresses).size!==watchAddresses.length))throw Error('Invalid DOS watchpoints.');
  // Private copies: the posted message must not alias the caller's checkpoint or point list.
  if(debugCheckpoint)debugCheckpoint=debugCheckpoint.slice();if(debugPoints)debugPoints=debugPoints.slice();if(watchAddresses)watchAddresses=watchAddresses.slice();
  booting=true;debugSession=!!debugProgram;
  const selected=debugProgram?{...ASSETS,wasm:['v86/attic-dos-debug.wasm.gz','82e2b0cc5ddb775e3e3f96a44bb101c14abd1c041971a1adbfd3050ca9052791']}:ASSETS;
  let assets=Object.fromEntries(await Promise.all(Object.entries({...selected,...(isoImage?CD_ASSETS:{})}).map(async([key,[path,hash]])=>{const bytes=await fetchAsset(path,controller.signal);if(closed)throw abortError();if(await sha256(bytes)!==hash)throw Error('Integrity check failed for '+path+'.');return[key,bytes.slice()];})));
  if(debugProgram){
   if(!globalThis.DecompressionStream)throw Error('DOS debugging requires browser gzip decompression.');
   const stream=new Blob([assets.wasm]).stream().pipeThrough(new DecompressionStream('gzip'));
   const binary=new Uint8Array(await new Response(stream).arrayBuffer());
   if(await sha256(binary)!=='844a38248be80b7fc813a4cb1c2d76cf640fc47f8a900c7fe5dc288282d3ccb5')throw Error('DOS debugger integrity check failed.');
   assets.wasm=binary;delete assets.fallback;
  }
  if(closed)throw abortError();
  const debugBoot=!!debugProgram;
  return new Promise((resolve,reject)=>{rejectBoot=reject;try{worker=createWorker(workerUrl);worker.onerror=e=>{e.preventDefault?.();fail(Error(e.message||'DOS worker failed.'));};worker.onmessageerror=()=>fail(Error('DOS worker sent an unreadable message.'));worker.onmessage=({data})=>{if(closed)return;try{switch(data.type){case 'ready':rejectBoot=null;resolve();break;case 'frame':try{onFrame(data);}finally{send({type:'frame-ack'});}break;case 'text':onText(data.text);break;case 'debug':if(debugBoot)onDebug(data);break;case 'speaker':try{onSpeaker(data);}finally{send({type:'speaker-ack'});}break;case 'error':fail(Error(data.message));break;case 'response':{const item=pending.get(data.id);if(item){pending.delete(data.id);clearTimeout(item.timer);data.error?item.reject(Error(data.error)):item.resolve(data.result);}break;}}}catch(e){fail(e);}};// The adapter may surrender its private validated copies. Direct session
   // callers keep clone-by-default semantics and retain their input buffers.
   const transfer=transferMedia?[...new Set([diskImage,diskImageB,hardDiskImage,isoImage,...Object.values(machineState||{})].filter(value=>value instanceof Uint8Array).map(value=>value.buffer))]:[];
   worker.postMessage({type:'boot',files,assets,render,diskImage,diskImageB,hardDiskImage,isoImage,geometryBytes,machineState,debugProgram,debugCheckpoint,debugPoints,debugAddress,watchAddresses},transfer);
   // postMessage has synchronously cloned/transferred the payload. The persistent message
   // handler shares this boot closure; do not retain its media/state copies.
   files=assets=diskImage=diskImageB=hardDiskImage=isoImage=machineState=debugProgram=debugCheckpoint=debugPoints=watchAddresses=null;
  }catch(e){fail(e);}});
 }
 function send(data){if(!closed&&worker)worker.postMessage(data);}
 function request(type,data={}){if(closed||!worker)return Promise.reject(abortError());const id=++nextId;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error('DOS worker request timed out. The current guest disk has not been discarded.'));},requestTimeoutMs);pending.set(id,{resolve,reject,timer});try{send({type,id,...data});}catch(error){pending.delete(id);clearTimeout(timer);reject(error);}});}
 return{boot,terminate,key:codes=>send({type:'key',codes}),pause:paused=>send({type:'pause',paused}),mouse:data=>send({type:'mouse',...data}),reset:()=>request('reset'),saveState:()=>request('save-state'),saveDebugState:()=>debugSession?request('save-debug-state'):Promise.reject(Error('Private debug state needs a debug session.')),files:()=>request('files'),read:(name,max)=>request('read',{name,max}),debugCommand:mode=>request('debug-command',{mode}),debugAdvanced:mode=>mode==='over'||mode==='out'?request('debug-advanced',{mode}):Promise.reject(Error('Choose advanced debug mode over or out.')),debugPoints:points=>request('debug-breakpoints',{points}),debugWatches:addresses=>request('debug-watches',{addresses}),debugInspect:address=>request('debug-inspect',{address}),exportDisk:(drive='a')=>request('export-disk',{drive})};
}
