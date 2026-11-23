import {captureWorldReplay,validateWorldReplay} from './world-replay-contract.mjs';
import {runVerifiedProofWorker} from './verified-proof-worker.mjs';
import {generateWorldSource} from './world-foundry-core.mjs';

export function runWorldReplayClient(request,{signal,onProgress,createWorker=()=>new Worker(new URL('./world-replay-worker.js',import.meta.url),{name:'second-life-route-comparison'})}={}){
 return runVerifiedProofWorker({signal,onProgress,createWorker,timeoutMs:90000,
  prepare:()=>captureWorldReplay(request),
  validateProgress(value){
   if(value?.stage!=='build'&&value?.stage!=='replay')throw Error('Invalid replay progress.');
   return {stage:value.stage};
  },
  async validateResult(result,captured,options){
   const checked=validateWorldReplay(result,captured,options);
   const {source}=generateWorldSource(captured.target,captured.pixels,captured.world);
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
   const sourceHash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   signal?.throwIfAborted();
   if(checked.sourceSha256!==sourceHash)throw Error('Generated source did not match the replay.');
   return checked;
  },
  messages:{cancelled:'Replay cancelled.',failed:'Replay failed.',loadFailed:'The replay worker could not load.',unreadable:'The replay returned invalid data.',timedOut:'The replay timed out. Your map is unchanged.'},
 });
}
