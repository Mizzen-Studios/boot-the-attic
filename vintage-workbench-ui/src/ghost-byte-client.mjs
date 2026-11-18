import { captureByteBuild } from './ghost-byte-proof.mjs';
import {runReplayWorker} from './replay-worker-client.mjs';
/**
 * @typedef {{original:unknown,edited:unknown}} ByteReplayPair
 * @typedef {{signal?:AbortSignal,timeoutMs?:number,createWorker?:()=>Worker}} ByteReplayOptions
 */
/** @param {ByteReplayPair} pair @param {ByteReplayOptions} options @returns {Promise<unknown>} */
// Worker termination bounds even WASM startup and unresponsive runtime calls.
export function runGhostByteProof(pair, { signal, timeoutMs = 20000, createWorker = () => new Worker(new URL('./ghost-byte-worker.js', import.meta.url), { name: 'second-life-byte-replay' }) } = {}) {
  return runReplayWorker({signal,timeoutMs,createWorker,prepare:()=>{
    const captured={original:captureByteBuild(pair.original),edited:captureByteBuild(pair.edited)};
    return {payload:captured,transfer:[captured.original.program.buffer,captured.edited.program.buffer]};
  },messages:{
    cancelled:'Byte replay cancelled.',failed:'Byte replay failed.',
    loadFailed:'Local byte replay could not load.',unreadable:'Unreadable byte replay result.',
    timedOut:'Byte replay timed out. The live game is unchanged.',
  }});
}
