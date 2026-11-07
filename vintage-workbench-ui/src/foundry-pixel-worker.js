// Disposable classic worker: all inputs and engines are local bundled assets.
let started=false;
self.onmessage=async({data})=>{
  if(started)return;started=true;
  try {
    const {proveFoundryPixels}=await import('./foundry-pixel-proof.mjs');
    const {sha256,RUNTIME_SHA256}=await import('./ghost-byte-proof.mjs');
    const {compileInWorker:gameboy}=await import('./compilers/rgbds-core.mjs');
    const {compileInWorker:nes}=await import('./compilers/cc65-core.mjs');
    const local=async path=>{const response=await fetch(new URL(path,self.location.href),{credentials:'same-origin'});if(!response.ok)throw new Error('Local proof asset could not load.');return response;};
    const templates={gameboy:await(await local('./examples/ghost-garden.asm')).text(),nes:await(await local('./examples/lantern-patrol.asm')).text()};
    importScripts('./vendor/binjgb/binjgb.js');
    const wasmBinary=new Uint8Array(await(await local('./vendor/binjgb/binjgb.wasm')).arrayBuffer());
    if(await sha256(wasmBinary)!==RUNTIME_SHA256)throw new Error('The replay runtime fingerprint is unsupported.');
    const result=await proveFoundryPixels(data,{templates,compile:{gameboy,nes},runtimeFactory:()=>Binjgb({wasmBinary,print(){},printErr(){}}),onProgress:progress=>self.postMessage({progress})});
    self.postMessage({ok:true,result},result.targets.flatMap(target=>[target.program.buffer,target.frame.buffer,target.tileBytes.buffer]));
  }catch(error){self.postMessage({ok:false,error:error.message||'Local pixel proof failed.'});}
};
