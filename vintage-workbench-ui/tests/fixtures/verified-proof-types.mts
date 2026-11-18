import {runVerifiedProofWorker} from '../../src/verified-proof-worker.mjs';
import {parseReplayProgress} from '../../src/replay-progress.mjs';
declare const worker: Worker;
export const options={
 prepare:()=>({route:['left','right']}),createWorker:()=>worker,
 validateProgress:(value:unknown,request:{route:string[]})=>parseReplayProgress(value,request.route.length,'Invalid progress.'),
 validateResult:(value:unknown,request:{route:string[]})=>{
  if(typeof value!=='object'||value===null||!('score' in value)||typeof value.score!=='number')throw Error('Invalid result.');
  return {score:value.score,steps:request.route.length};
 },
 messages:{cancelled:'cancelled',failed:'failed',loadFailed:'load',unreadable:'unreadable',timedOut:'timeout'},
};
const proof:Promise<{score:number,steps:number}>=runVerifiedProofWorker({...options,onProgress:progress=>{
 const stage:'compile'|'replay'|'complete'=progress.stage;
 const total:number=progress.total;
 void stage;void total;
}});
void proof;

const asyncProof:Promise<string>=runVerifiedProofWorker({...options,validateResult:async(value:unknown)=>{if(typeof value!=="string")throw Error("Invalid result.");return value;}});
void asyncProof;
