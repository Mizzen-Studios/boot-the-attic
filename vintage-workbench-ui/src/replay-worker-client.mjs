/**
 * A single disposable replay request. Rich progress/result validation remains
 * in its feature's client; this helper owns only worker lifetime and transport.
 * @typedef {{payload:unknown,transfer:Transferable[]}} ReplayRequest
 * @typedef {{cancelled:string,failed:string,loadFailed:string,unreadable:string,timedOut:string}} ReplayMessages
 * @typedef {{prepare:()=>ReplayRequest,createWorker:()=>Worker,signal?:AbortSignal,
 * timeoutMs?:number,messages:ReplayMessages}} ReplayOptions
 */

/** @param {number} timeoutMs */
export function replayTimeout(timeoutMs) {
  return Number.isFinite(timeoutMs)?Math.min(20000,Math.max(100,timeoutMs)):20000;
}

/** @param {ReplayOptions} options @returns {Promise<unknown>} */
export function runReplayWorker({prepare,createWorker,signal,timeoutMs=20000,messages}) {
  return new Promise((resolve,reject)=>{
    /** @type {Worker|undefined} */
    let worker;
    /** @type {ReturnType<typeof setTimeout>|undefined} */
    let timer;
    let settled=false;
    /** @param {boolean} success @param {unknown} value */
    function finish(success,value) {
      if(settled)return;
      settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
      try{worker?.terminate();}catch(error){if(success){success=false;value=error;}}
      if(success)resolve(value);else reject(value);
    }
    const abort=()=>finish(false,new DOMException(messages.cancelled,'AbortError'));
    try{
      if(signal?.aborted){abort();return;}
      const request=prepare();
      if(signal?.aborted){abort();return;}
      worker=createWorker();signal?.addEventListener('abort',abort,{once:true});
      // An injected factory may trigger cancellation during startup. Ownership
      // has now transferred to us, so terminate it without sending a request.
      if(signal?.aborted){abort();return;}
      worker.onmessage=(/** @type {MessageEvent<unknown>} */ {data})=>{
        if(settled)return;
        const reply=/** @type {{ok?:unknown,result?:unknown,error?:unknown}|null} */(typeof data==='object'&&data!==null?data:null);
        if(reply?.ok===true&&Object.hasOwn(reply,'result')&&reply.result!==undefined){finish(true,reply.result);return;}
        finish(false,new Error(reply?.ok===false&&typeof reply.error==='string'&&reply.error?reply.error.slice(0,512):messages.failed));
      };
      worker.onerror=event=>{event.preventDefault?.();finish(false,new Error(event.message||messages.loadFailed));};
      worker.onmessageerror=()=>finish(false,new Error(messages.unreadable));
      timer=setTimeout(()=>finish(false,new Error(messages.timedOut)),replayTimeout(timeoutMs));
      worker.postMessage(request.payload,request.transfer);
    }catch(error){finish(false,error);}
  });
}
