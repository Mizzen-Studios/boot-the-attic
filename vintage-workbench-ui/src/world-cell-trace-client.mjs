import {captureCellTraceRequest,validateWorldCellTrace} from './world-cell-trace-result.mjs';
export function runWorldCellTrace(proof,cellIndex,{signal,onProgress=()=>{},timeoutMs=90000,createWorker=()=>new Worker(new URL('./world-cell-trace-worker.js',import.meta.url),{name:'second-life-world-cell-trace'})}={}){
  return new Promise((resolve,reject)=>{
    let worker,timer,settled=false,received=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();error?reject(error):resolve(value);};
    const abort=()=>finish(new DOMException('Cell trace cancelled.','AbortError'));
    try{
      if(proof?.format!=='second-life-world-native-proof'||proof.version!==1||proof.target!=='nes'||proof.status!=='matched')throw Error('Verify a matching NES route before tracing a cell.');
      const request=captureCellTraceRequest({input:{world:proof.world,pixels:proof.pixels,route:proof.route},cellIndex,reference:{inputSha256:proof.inputSha256,sourceSha256:proof.sourceSha256,binarySha256:proof.binarySha256,frameSha256:proof.frameSha256}});
      if(signal?.aborted){abort();return;}
      worker=createWorker();signal?.addEventListener('abort',abort,{once:true});
      worker.onmessage=async({data})=>{
        if(settled||received)return;
        if(data?.progress){const p=data.progress;if(!['compile','replay','complete'].includes(p.stage)||!Number.isInteger(p.step)||p.step<0||p.step>request.input.route.length||p.total!==request.input.route.length){finish(Error('Invalid cell trace progress.'));return;}try{onProgress(p);}catch(error){finish(error);}return;}
        received=true;
        if(data?.ok!==true){finish(Error(typeof data?.error==='string'?data.error.slice(0,512):'Native cell trace failed.'));return;}
        worker.terminate();
        try{const result=await validateWorldCellTrace(data.result,request,{signal});if(!settled)finish(null,result);}catch(error){finish(error);}
      };
      worker.onerror=event=>{event.preventDefault?.();finish(Error(event.message||'Local cell trace worker could not load.'));};
      worker.onmessageerror=()=>finish(Error('Unreadable cell trace result.'));
      timer=setTimeout(()=>finish(Error('Cell trace timed out. Your source and live game are unchanged.')),Number.isFinite(timeoutMs)?Math.max(100,Math.min(90000,timeoutMs)):90000);
      worker.postMessage(request);
    }catch(error){finish(error);}
  });
}
