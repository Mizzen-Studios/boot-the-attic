import test from 'node:test';import assert from 'node:assert/strict';
import {createAtari800Audio} from '../src/emulators/atari800-audio.mjs';
function harness(){
 const starts=[],sources=[];let closed=0,disconnected=0,gainDisconnected=0;
 const context={state:'suspended',currentTime:0,destination:{},resume:async()=>{context.state='running';},close:async()=>{closed++;context.state='closed';},createBiquadFilter:()=>({frequency:{value:0},connect(){},disconnect(){disconnected++;}}),createGain:()=>({gain:{value:1},connect(){},disconnect(){gainDisconnected++;}}),createBuffer:(_channels,length,rate)=>({duration:length/rate,getChannelData:()=>new Float32Array(length)}),createBufferSource:()=>{const source={connect(){},disconnect(){},stop(){this.stopped=true;},start(t){starts.push(t);}};sources.push(source);return source;}};
 return {sink:createAtari800Audio({createContext:()=>context}),context,starts,sources,get closed(){return closed;},get disconnected(){return disconnected;},get gainDisconnected(){return gainDisconnected;}};
}
test('audio remains silent until resumed, queues locally and clears backlog/teardown',async()=>{
 const h=harness(),pcm=new Float32Array(882);h.sink.play(pcm,44100);assert.equal(h.starts.length,0);await h.sink.resume();h.sink.play(pcm,44100);h.sink.play(pcm,44100);assert.equal(h.starts[0],.01);assert.equal(h.starts[1],.03);
 h.sink.silence();assert.ok(h.sources.every(s=>s.stopped));h.context.currentTime=1;h.sink.play(pcm,44100);assert.equal(h.starts.at(-1),1.01);
 for(let n=0;n<20;n++)h.sink.play(pcm,44100);assert.ok(h.sources.some(s=>s.stopped));assert.ok(h.starts.at(-1)<1.26);
 h.sink.dispose();h.sink.dispose();assert.equal(h.closed,1);assert.equal(h.disconnected,1);assert.equal(h.gainDisconnected,1);assert.ok(h.sources.every(s=>s.stopped));const count=h.starts.length;h.sink.play(pcm,44100);assert.equal(h.starts.length,count);
});
test('audio rejects oversized, wrong-rate and wrong-type buffers',async()=>{
 const h=harness();await h.sink.resume();assert.throws(()=>h.sink.play(new Float32Array(4097),44100),/Invalid/);assert.throws(()=>h.sink.play(new Float32Array(3),48000),/Invalid/);assert.throws(()=>h.sink.play([1,2,3],44100),/Invalid/);h.sink.dispose();
});

test('POKEY sink rejects nonfinite and out-of-range PCM before scheduling',async()=>{
 const h=harness();for(const value of [NaN,Infinity,-Infinity,1.001,-1.001])assert.throws(()=>h.sink.play(Float32Array.of(value),44100),/Invalid Atari800/);
 await h.sink.resume();for(const value of [NaN,Infinity,-Infinity,1.001,-1.001])assert.throws(()=>h.sink.play(Float32Array.of(value),44100),/Invalid Atari800/);assert.equal(h.starts.length,0);
 h.sink.play(Float32Array.of(-1,0,1),44100);assert.equal(h.starts.length,1);h.sink.dispose();
});
