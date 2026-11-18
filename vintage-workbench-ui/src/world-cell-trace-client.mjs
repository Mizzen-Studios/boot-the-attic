import {parseReplayProgress} from './replay-progress.mjs';
import {captureCellTraceRequest,validateWorldCellTrace} from './world-cell-trace-result.mjs';
import {runVerifiedProofWorker} from './verified-proof-worker.mjs';
export function runWorldCellTrace(proof,cellIndex,{signal,onProgress=()=>{},timeoutMs=90000,createWorker=()=>new Worker(new URL('./world-cell-trace-worker.js',import.meta.url),{name:'second-life-world-cell-trace'})}={}){
  return runVerifiedProofWorker({signal,onProgress,timeoutMs,createWorker,
    prepare:()=>{
      if(proof?.format!=='second-life-world-native-proof'||proof.version!==1||proof.target!=='nes'||proof.status!=='matched')throw Error('Verify a matching NES route before tracing a cell.');
      return captureCellTraceRequest({input:{world:proof.world,pixels:proof.pixels,route:proof.route},cellIndex,reference:{inputSha256:proof.inputSha256,sourceSha256:proof.sourceSha256,binarySha256:proof.binarySha256,frameSha256:proof.frameSha256}});
    },
    validateResult:validateWorldCellTrace,
    validateProgress:(p,request)=>parseReplayProgress(p,request.input.route.length,'Invalid cell trace progress.'),
    messages:{"cancelled": "Cell trace cancelled.", "failed": "Native cell trace failed.", "loadFailed": "Local cell trace worker could not load.", "unreadable": "Unreadable cell trace result.", "timedOut": "Cell trace timed out. Your source and live game are unchanged."},
  });
}
