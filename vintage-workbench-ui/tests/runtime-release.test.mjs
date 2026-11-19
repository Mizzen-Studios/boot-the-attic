import test from 'node:test';
import assert from 'node:assert/strict';
import {releaseRuntime} from '../src/runtime-release.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';

test('terminal release awaits dispose with its receiver and never double-stops',async()=>{
 let finish;const gate=new Promise(resolve=>finish=resolve);let completed=false;
 const runtime={stops:0,disposes:0,stop(){this.stops++;},async dispose(){this.disposes++;await gate;}};
 const releasing=releaseRuntime(runtime).then(()=>{completed=true;});await Promise.resolve();
 assert.equal(completed,false);assert.equal(runtime.disposes,1);assert.equal(runtime.stops,0);
 finish();await releasing;assert.equal(completed,true);
});
test('legacy stop-only runtime is awaited with its receiver',async()=>{
 const runtime={stops:0,async stop(){await Promise.resolve();this.stops++;}};
 await releaseRuntime(runtime);assert.equal(runtime.stops,1);
});
test('a disposal failure propagates without retrying a second teardown path',async()=>{
 const error=new Error('release failed');let stopped=0;
 await assert.rejects(releaseRuntime({stop(){stopped++;},async dispose(){throw error;}}),value=>value===error);
 assert.equal(stopped,0);
});
test('actual DOS reusable Stop retains speaker; terminal release closes it exactly once',async()=>{
 let created=0,closed=0,started=0,stopped=0;
 const runtime=createBrowserDosAdapter({audio:{createContext:()=>{
  created++;return {state:'running',currentTime:0,destination:{},resume:async()=>{},close:async()=>{closed++;},
   createOscillator:()=>({frequency:{setValueAtTime(){}},connect(){},disconnect(){},start(){started++;},stop(){stopped++;}}),
   createGain:()=>({gain:{setValueAtTime(){}},connect(){},disconnect(){}})};
 }}});
 await runtime.enableSpeaker(true);await runtime.stop();assert.equal(closed,0);assert.equal(stopped,0);
 await runtime.enableSpeaker(true);assert.equal(created,1);
 await releaseRuntime(runtime);await releaseRuntime(runtime);
 assert.equal(closed,1);assert.equal(stopped,started);assert.equal(runtime.status.speakerEnabled,false);
 await assert.rejects(runtime.enableSpeaker(true),/closed/);await assert.rejects(runtime.start(),/disposed/);
});
