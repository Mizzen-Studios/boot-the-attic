/** One proof worker, followed by asynchronous verification owned by its feature.
 * Preparation and result/progress validation never move into the transport.
 * Cancellation and the deadline remain active while verification is pending.
 * @template TRequest
 * @template {object} TProgress
 * @template TResult
 * @param {object} options
 * @param {()=>TRequest} options.prepare
 * @param {()=>Worker} options.createWorker
 * @param {(value:unknown,request:TRequest)=>TProgress} options.validateProgress
 * @param {(value:unknown,request:TRequest,options:{signal?:AbortSignal})=>TResult|PromiseLike<TResult>} options.validateResult
 * @param {(progress:TProgress)=>void} [options.onProgress]
 * @param {AbortSignal} [options.signal]
 * @param {number} [options.timeoutMs]
 * @param {{cancelled:string,failed:string,loadFailed:string,unreadable:string,timedOut:string}} options.messages
 * @returns {Promise<TResult>}
 */
export function runVerifiedProofWorker({prepare,createWorker,validateProgress,validateResult,onProgress=()=>{},signal,timeoutMs=90000,messages}) {
  return new Promise((resolve,reject)=>{
    /** @type {Worker|undefined} */ let worker;
    /** @type {ReturnType<typeof setTimeout>|undefined} */ let timer;
    let settled=false,received=false,terminated=false;
    function stopWorker(){if(worker&&!terminated){terminated=true;worker.terminate();}}
    /** @param {{success:true,value:TResult}|{success:false,value:unknown}} outcome */
    function finish(outcome){
      if(settled)return;settled=true;clearTimeout(timer);
      try{signal?.removeEventListener('abort',abort);}catch(error){if(outcome.success)outcome={success:false,value:error};}
      try{stopWorker();}catch(error){if(outcome.success)outcome={success:false,value:error};}
      if(outcome.success)resolve(outcome.value);else reject(outcome.value);
    }
    const abort=()=>finish({success:false,value:new DOMException(messages.cancelled,'AbortError')});
    try{
      const request=prepare();
      if(signal?.aborted){abort();return;}
      worker=createWorker();signal?.addEventListener('abort',abort,{once:true});
      // A factory can trigger cancellation before its worker is returned.
      if(signal?.aborted){abort();return;}
      worker.onmessage=async(/** @type {MessageEvent<unknown>} */ {data})=>{
        if(settled||received)return;
        try{
          const reply=typeof data==='object'&&data!==null?data:null;
          const progress=reply&&'progress' in reply?reply.progress:undefined;
          if(progress){onProgress(validateProgress(progress,request));return;}
          received=true;
          if(!reply||!('ok' in reply)||reply.ok!==true){finish({success:false,value:Error(reply&&'error' in reply&&typeof reply.error==='string'?reply.error.slice(0,512):messages.failed)});return;}
          stopWorker();
          const result=await validateResult('result' in reply?reply.result:undefined,request,{signal});
          finish({success:true,value:result});
        }catch(error){finish({success:false,value:error});}
      };
      worker.onerror=event=>{event.preventDefault?.();finish({success:false,value:Error(event.message||messages.loadFailed)});};
      worker.onmessageerror=()=>finish({success:false,value:Error(messages.unreadable)});
      timer=setTimeout(()=>finish({success:false,value:Error(messages.timedOut)}),Number.isFinite(timeoutMs)?Math.max(100,Math.min(90000,timeoutMs)):90000);
      worker.postMessage(request);
    }catch(error){finish({success:false,value:error});}
  });
}
