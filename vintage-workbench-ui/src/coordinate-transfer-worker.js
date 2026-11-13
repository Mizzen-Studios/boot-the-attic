// Disposable local replay. Never reads or controls the live emulator.
let started=false;
self.onmessage=async({data})=>{
  if(started)return;started=true;
  try{
    const {proveCoordinateTransfer}=await import('./coordinate-transfer-proof.mjs');
    const {sha256,RUNTIME_SHA256}=await import('./ghost-byte-proof.mjs');
    importScripts('./vendor/binjgb/binjgb.js');
    const response=await fetch('./vendor/binjgb/binjgb.wasm',{credentials:'same-origin'});
    if(!response.ok)throw Error('Local replay WASM could not load.');
    const wasmBinary=new Uint8Array(await response.arrayBuffer());
    if(await sha256(wasmBinary)!==RUNTIME_SHA256)throw Error('Replay runtime fingerprint is unsupported.');
    const result=await proveCoordinateTransfer(data,{runtimeFactory:()=>Binjgb({wasmBinary,print(){},printErr(){}})});
    self.postMessage({ok:true,result},[result.original.frame.buffer,result.edited.frame.buffer]);
  }catch(error){self.postMessage({ok:false,error:error.message||'Local coordinate replay failed.'});}
};
