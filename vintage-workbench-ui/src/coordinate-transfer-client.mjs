import {captureByteBuild} from './ghost-byte-proof.mjs';
export function runCoordinateTransferProof(pair,{signal,timeoutMs=20000,createWorker=()=>new Worker(new URL('./coordinate-transfer-worker.js',import.meta.url),{name:'second-life-coordinate-transfer'})}={}){
  return new Promise((resolve,reject)=>{
    let worker,timer,settled=false;
    const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();error?reject(error):resolve(result);};
    const abort=()=>finish(new DOMException('Coordinate replay cancelled.','AbortError'));
    try{
      if(signal?.aborted){abort();return;}
      const captured={original:captureByteBuild(pair.original),edited:captureByteBuild(pair.edited),goalId:pair.goalId};
      worker=createWorker();signal?.addEventListener('abort',abort,{once:true});
      worker.onmessage=({data})=>data?.ok?finish(null,data.result):finish(new Error(data?.error||'Coordinate replay failed.'));
      worker.onerror=event=>{event.preventDefault?.();finish(new Error(event.message||'Local replay could not load.'));};
      worker.onmessageerror=()=>finish(new Error('Unreadable coordinate replay result.'));
      timer=setTimeout(()=>finish(new Error('Coordinate replay timed out. Your live game is unchanged.')),Math.min(20000,Math.max(100,timeoutMs)));
      worker.postMessage(captured,[captured.original.program.buffer,captured.edited.program.buffer]);
    }catch(error){finish(error);}
  });
}
