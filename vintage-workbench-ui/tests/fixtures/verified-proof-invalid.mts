import {runVerifiedProofWorker} from '../../src/verified-proof-worker.mjs';
import {options} from './verified-proof-types.mjs';
const wrongResult:Promise<string>=runVerifiedProofWorker(options);
runVerifiedProofWorker({...options,onProgress:(progress:{unsafe:string})=>{void progress;}});
runVerifiedProofWorker({...options,prepare:()=>({route:7})});
runVerifiedProofWorker({...options,validateResult:(raw: {score:number})=>raw.score});
runVerifiedProofWorker({...options,validateProgress:()=>{}});
