import {captureWorldRoute} from './world-native-proof.mjs';
import {validateWorldNativeResult} from './world-native-proof-result.mjs';
export function runWorldNativeProof(input,{signal,onProgress=()=>{},timeoutMs=90000,createWorker=()=>new Worker(new URL('./world-native-proof-worker.js',import.meta.url),{name:'second-life-world-native-proof'})}={}){
  return new Promise((resolve,reject)=>{
    let worker,timer,settled=false,received=false;
    const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();error?reject(error):resolve(value);};
    const abort=()=>finish(new DOMException('Native route verification cancelled.','AbortError'));
    try{
      const captured=captureWorldRoute(input);if(signal?.aborted){abort();return;}
      worker=createWorker();signal?.addEventListener('abort',abort,{once:true});
      worker.onmessage=async({data})=>{
        if(settled||received)return;
        if(data?.progress){const p=data.progress;if(!['compile','replay','complete'].includes(p.stage)||!Number.isInteger(p.step)||p.step<0||p.step>captured.route.length||p.total!==captured.route.length){finish(new Error('Invalid native replay progress.'));return;}try{onProgress(p);}catch(error){finish(error);}return;}
        received=true;
        if(data?.ok!==true){finish(new Error(typeof data?.error==='string'?data.error.slice(0,512):'Native route verification failed.'));return;}
        worker.terminate();
        try{const result=await validateWorldNativeResult(data.result,captured,{signal});if(!settled)finish(null,result);}catch(error){finish(error);}
      };
      worker.onerror=event=>{event.preventDefault?.();finish(new Error(event.message||'Local native proof worker could not load.'));};
      worker.onmessageerror=()=>finish(new Error('Unreadable native proof result.'));
      timer=setTimeout(()=>finish(new Error('Native route verification timed out. Your editor and live game are unchanged.')),Number.isFinite(timeoutMs)?Math.max(100,Math.min(90000,timeoutMs)):90000);
      worker.postMessage(captured);
    }catch(error){finish(error);}
  });
}
