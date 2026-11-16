import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createBrowserNesAdapter, validateNesROM} from '../src/emulators/browser-nes.js';
import {NES_KEYS, NES_FRAMERATE, NES_MAX_ROM_BYTES} from '../src/emulators/nes-format.mjs';
import {nesFrameToRGBA} from '../src/emulators/nes-core.mjs';
import Controller from '../src/vendor/jsnes/src/controller.js';

// Header-only fixtures below test transport/lifecycle, not CPU execution.
function fixture(prg = 2, chr = 1) {
  const bytes = new Uint8Array(16 + prg * 16384 + chr * 8192);
  bytes.set([0x4e, 0x45, 0x53, 0x1a, prg, chr]); return bytes;
}
function harness(options = {}) {
  const workers = [], queued = new Map(), timers = new Map(), statuses = [], outputs = [];
  let next = 0, pixels = null, frames = 0;
  const workerFactory = () => {
    const worker = {messages: [], terminated: false,
      postMessage(message) { if (options.postError) throw new Error('post failure'); this.messages.push(message); },
      terminate() { this.terminated = true; },
      emit(data) { this.onmessage?.({data}); },
      ready() { this.emit({type: 'ready'}); },
      frame() {
        const msg = this.messages.findLast(m => m.type === 'frame');
        assert.ok(msg); this.total = (this.total || 0) + msg.count;
        this.emit({type: 'frame', id: msg.id, frames: this.total, rgba: new Uint8ClampedArray(256 * 240 * 4)});
      },
    }; workers.push(worker); return worker;
  };
  const adapter = createBrowserNesAdapter({
    workerFactory, requestFrame: cb => { queued.set(++next, cb); return next; },
    cancelFrame: id => queued.delete(id), setTimer: (cb, ms) => { timers.set(++next, {cb, ms}); return next; },
    clearTimer: id => timers.delete(id),
    createCanvas: () => ({getContext: () => ({createImageData: () => ({data: new Uint8ClampedArray(256 * 240 * 4)}), putImageData(image) { pixels = image.data.slice(); }})}),
    onFrame: () => { frames++; }, onStatus: s => statuses.push(s), onOutput: text => outputs.push(text),
    ...options,
  });
  return {adapter, workers, queued, timers, statuses, outputs, get pixels() { return pixels; }, get frameCalls() { return frames; },
    async start(program = fixture()) { const p = adapter.start({program}); workers.at(-1).ready(); await p; },
    step(time = 0) { const [id, cb] = queued.entries().next().value; queued.delete(id); cb(time); },
    timeout() { const [id, value] = timers.entries().next().value; timers.delete(id); value.cb(); },
  };
}


import {createNesAudio, validateNesAudio} from '../src/emulators/nes-audio.mjs';
function fakeAudio(deferred=false) { let resolve; return {plays:0,silences:0,disposals:0, setVolume(){}, resume(){return deferred?new Promise(r=>resolve=r):Promise.resolve();}, resolve(){resolve();},play(){this.plays++;},silence(){this.silences++;},dispose(){this.disposals++;}}; }
function emitAudio(h, extra={}) {const w=h.workers.at(-1), m=w.messages.findLast(m=>m.type==='frame'); w.total=(w.total||0)+m.count;w.emit({type:'frame',id:m.id,frames:w.total,rgba:new Uint8ClampedArray(245760),audio:new Float32Array([.2,-.2]),sampleRate:48000,...extra});}
test('review: no audio device before opt-in; muted frames do not play',async()=>{let n=0;const a=fakeAudio(),h=harness({audioFactory:()=>{n++;return a;}});await h.start();h.step();emitAudio(h);assert.equal(n,0);await h.adapter.setMuted(false);h.step(17);emitAudio(h);assert.equal(a.plays,1);await h.adapter.setMuted(true);h.step(34);emitAudio(h);assert.equal(a.plays,1);assert.equal(a.silences,1);await h.adapter.stop();assert.equal(a.disposals,1);});
test('review: pending opt-in loses to mute, pause and stop',async()=>{for(const action of ['mute','pause','stop']){const a=fakeAudio(true),h=harness({audioFactory:()=>a});await h.start();const p=h.adapter.setMuted(false);if(action==='mute')await h.adapter.setMuted(true);if(action==='pause')h.adapter.pause();if(action==='stop')await h.adapter.stop();a.resolve();assert.equal(await p,false);assert.equal(h.adapter.status.muted,true);await h.adapter.stop();}});
test('review: stale worker and opt-in cannot enable replacement',async()=>{const a=fakeAudio(true),h=harness({audioFactory:()=>a});await h.start();const old=h.workers[0].onmessage,p=h.adapter.setMuted(false);await h.start();a.resolve();assert.equal(await p,false);old({data:{type:'error',error:'old'}});assert.equal(h.adapter.status.state,'running');assert.equal(h.adapter.status.muted,true);await h.adapter.stop();});
test('review: malformed audio rejects even when muted and terminates worker',async()=>{for(const bad of [new Float32Array([NaN,0]),new Float32Array([Infinity,0]),new Float32Array([2,0]),new Float32Array(3),new Float32Array(8194),new Uint8Array(2)]){const h=harness();await h.start();h.step();emitAudio(h,{audio:bad});assert.equal(h.adapter.status.state,'error');assert.ok(h.workers[0].terminated);}});
test('review: playback failure leaves video running and muted',async()=>{const a=fakeAudio();a.play=()=>{throw Error('audio device failed');};const h=harness({audioFactory:()=>a});await h.start();await h.adapter.setMuted(false);h.step();emitAudio(h);assert.equal(h.adapter.status.state,'running');assert.equal(h.frameCalls,1);assert.equal(h.adapter.status.muted,true);assert.equal(a.disposals,1);await h.adapter.stop();});
test('review: pause drops pending PCM; resume plays only new frames',async()=>{const a=fakeAudio(),h=harness({audioFactory:()=>a});await h.start();await h.adapter.setMuted(false);h.step();h.adapter.pause();emitAudio(h);assert.equal(a.plays,0);h.adapter.pause(false);h.step(10000);emitAudio(h);assert.equal(a.plays,1);await h.adapter.stop();});
function contextMock(){const ctx={state:'running',currentTime:0,nodes:[],buffers:[],closed:0,destination:{},resume:async()=>{},close:async()=>{ctx.closed++;},createGain:()=>({gain:{value:0},connect(){},disconnect(){}}),createBuffer:(c,n,r)=>{const b={channels:Array.from({length:c},()=>new Float32Array(n)),getChannelData(i){return this.channels[i];}};ctx.buffers.push(b);return b;},createBufferSource:()=>{const s={stopped:0,disconnected:0,connect(){},disconnect(){this.disconnected++;},start(t){this.time=t;},stop(){this.stopped++;}};ctx.nodes.push(s);return s;}};return ctx;}
test('review: helper stereo, bounded backlog, silence, repeated dispose',async()=>{const c=contextMock(),a=createNesAudio({createContext:()=>c});await a.resume();a.play(new Float32Array([.5,-.25]),48000);assert.deepEqual([...c.buffers[0].channels[0]],[.5]);assert.deepEqual([...c.buffers[0].channels[1]],[-.25]);for(let i=0;i<100;i++)a.play(new Float32Array(8192),48000);assert.ok(c.nodes.filter(n=>!n.stopped).length<=16);assert.ok(Math.max(...c.nodes.map(n=>n.time))<.25);a.silence();assert.ok(c.nodes.every(n=>n.stopped===1));a.dispose();a.dispose();assert.equal(c.closed,1);assert.throws(()=>a.setVolume(NaN));});
test('review: output callback stop during audio error does not change stopped state to error',async()=>{const a=fakeAudio();a.play=()=>{throw Error('failure');};let h;h=harness({audioFactory:()=>a,onOutput:t=>{if(t.includes('sound unavailable'))h.adapter.stop();}});await h.start();await h.adapter.setMuted(false);h.step();emitAudio(h);assert.equal(h.adapter.status.state,'idle');});
test('review: suspended browser rejection is explicit and invalid PCM never allocates',async()=>{const c=contextMock();c.state='suspended';const a=createNesAudio({createContext:()=>c});await assert.rejects(a.resume(),/did not enable/);for(const [s,r]of [[new Float32Array(2),44100],[new Float32Array(1),48000],[new Float32Array([NaN,0]),48000]])assert.throws(()=>a.play(s,r));assert.equal(c.buffers.length,0);a.dispose();await assert.rejects(a.resume(),/disposed/);});
test('review: source start failure is disconnected; subsequent dispose is safe',()=>{const c=contextMock(),factory=c.createBufferSource;c.createBufferSource=()=>{const s=factory();s.start=()=>{throw Error('start rejected');};return s;};const a=createNesAudio({createContext:()=>c});assert.throws(()=>a.play(new Float32Array([.1,.2]),48000),/start rejected/);assert.equal(c.nodes[0].disconnected,1);a.dispose();assert.equal(c.nodes[0].stopped,0);});
