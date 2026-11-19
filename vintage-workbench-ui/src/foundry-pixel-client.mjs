import {validateFoundryPixels} from './sprite-foundry-core.mjs';
export function runFoundryPixelProof(pixels,{signal,onProgress=()=>{},timeoutMs=90000,createWorker=()=>new Worker(new URL('./foundry-pixel-worker.js',import.meta.url),{name:'second-life-pixel-proof'})}={}) {
  return new Promise((resolve,reject)=>{
    let worker,timer,settled=false;
    const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();if(error)reject(error);else resolve(result);};
    const abort=()=>finish(new DOMException('Pixel proof cancelled.','AbortError'));
    try {
      const captured=validateFoundryPixels(pixels);
      if(signal?.aborted){abort();return;}
      worker=createWorker(); signal?.addEventListener('abort',abort,{once:true});
      if(signal?.aborted){abort();return;}
      worker.onmessage=({data})=>{if(settled)return;if(data?.progress){try{onProgress(data.progress);}catch(error){finish(error);}return;}data?.ok?finish(null,data.result):finish(new Error(data?.error||'Pixel proof failed.'));};
      worker.onerror=event=>{event.preventDefault?.();finish(new Error(event.message||'Local pixel proof could not load.'));};
      worker.onmessageerror=()=>finish(new Error('Unreadable pixel proof result.'));
      timer=setTimeout(()=>finish(new Error('Pixel proof timed out. The live game is unchanged.')),Number.isFinite(timeoutMs)?Math.min(90000,Math.max(100,timeoutMs)):90000);
      worker.postMessage(captured);
    }catch(error){finish(error);}
  });
}
