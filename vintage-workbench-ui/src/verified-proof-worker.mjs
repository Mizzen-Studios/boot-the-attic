/** One proof worker, followed by asynchronous verification owned by its feature.
 * Preparation and result/progress validation never move into the transport.
 * Cancellation and the deadline remain active while verification is pending.
 */
export function runVerifiedProofWorker({prepare,createWorker,validateProgress,validateResult,onProgress=()=>{},signal,timeoutMs=90000,messages}) {
  return new Promise((resolve,reject)=>{
    let worker,timer,settled=false,received=false,terminated=false;
    function stopWorker(){if(worker&&!terminated){terminated=true;worker.terminate();}}
    function finish(success,value){
      if(settled)return;settled=true;clearTimeout(timer);
      try{signal?.removeEventListener('abort',abort);}catch(error){if(success){success=false;value=error;}}
      try{stopWorker();}catch(error){if(success){success=false;value=error;}}
      if(success)resolve(value);else reject(value);
    }
    const abort=()=>finish(false,new DOMException(messages.cancelled,'AbortError'));
    try{
      const request=prepare();
      if(signal?.aborted){abort();return;}
      worker=createWorker();signal?.addEventListener('abort',abort,{once:true});
      // A factory can trigger cancellation before its worker is returned.
      if(signal?.aborted){abort();return;}
      worker.onmessage=async({data})=>{
        if(settled||received)return;
        try{
          if(data?.progress){validateProgress(data.progress,request);onProgress(data.progress);return;}
          received=true;
          if(data?.ok!==true){finish(false,Error(typeof data?.error==='string'?data.error.slice(0,512):messages.failed));return;}
          stopWorker();
          const result=await validateResult(data.result,request,{signal});
          finish(true,result);
        }catch(error){finish(false,error);}
      };
      worker.onerror=event=>{event.preventDefault?.();finish(false,Error(event.message||messages.loadFailed));};
      worker.onmessageerror=()=>finish(false,Error(messages.unreadable));
      timer=setTimeout(()=>finish(false,Error(messages.timedOut)),Number.isFinite(timeoutMs)?Math.max(100,Math.min(90000,timeoutMs)):90000);
      worker.postMessage(request);
    }catch(error){finish(false,error);}
  });
}
