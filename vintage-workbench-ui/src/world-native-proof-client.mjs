import {parseReplayProgress} from './replay-progress.mjs';
import {captureWorldRoute} from './world-native-proof.mjs';
import {validateWorldNativeResult} from './world-native-proof-result.mjs';
import {runVerifiedProofWorker} from './verified-proof-worker.mjs';
export function runWorldNativeProof(input,{signal,onProgress=()=>{},timeoutMs=90000,createWorker=()=>new Worker(new URL('./world-native-proof-worker.js',import.meta.url),{name:'second-life-world-native-proof'})}={}){
  return runVerifiedProofWorker({signal,onProgress,timeoutMs,createWorker,
    prepare:()=>captureWorldRoute(input),
    validateResult:validateWorldNativeResult,
    validateProgress:(p,request)=>parseReplayProgress(p,request.route.length,'Invalid native replay progress.'),
    messages:{"cancelled": "Native route verification cancelled.", "failed": "Native route verification failed.", "loadFailed": "Local native proof worker could not load.", "unreadable": "Unreadable native proof result.", "timedOut": "Native route verification timed out. Your editor and live game are unchanged."},
  });
}
