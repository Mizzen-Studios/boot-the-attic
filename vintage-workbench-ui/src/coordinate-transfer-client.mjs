import {captureByteBuild} from './ghost-byte-proof.mjs';
import {runReplayWorker} from './replay-worker-client.mjs';
/** @param {import('./ghost-byte-client.mjs').ByteReplayPair & {goalId:string}} pair
 * @param {import('./ghost-byte-client.mjs').ByteReplayOptions} options
 * @returns {Promise<unknown>}
 */
export function runCoordinateTransferProof(pair,{signal,timeoutMs=20000,createWorker=()=>new Worker(new URL('./coordinate-transfer-worker.js',import.meta.url),{name:'second-life-coordinate-transfer'})}={}){
  return runReplayWorker({signal,timeoutMs,createWorker,prepare:()=>{
    const captured={original:captureByteBuild(pair.original),edited:captureByteBuild(pair.edited),goalId:pair.goalId};
    return {payload:captured,transfer:[captured.original.program.buffer,captured.edited.program.buffer]};
  },messages:{
    cancelled:'Coordinate replay cancelled.',failed:'Coordinate replay failed.',
    loadFailed:'Local replay could not load.',unreadable:'Unreadable coordinate replay result.',
    timedOut:'Coordinate replay timed out. Your live game is unchanged.',
  }});
}
