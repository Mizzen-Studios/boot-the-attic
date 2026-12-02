// Only this disposable worker runs the Asyncify sidecar. Never call a Wasm
// export while a frame is suspended; commands update dedicated control words.
import createDebugModule from '../vendor/atari800/atari800-debug.mjs';
import {createAtari800Machine} from './atari800-machine.mjs';
import {ATARI800_MACHINE_KEYS} from './atari800-media.mjs';

let core=null, module=null, pointers=null, stop=null, inFrame=false, opening=false;
let entering=true, bootFrames=0, address=0x4000, breakpoints=[];
const held=new Set();
let inputMode='joystick',dirty=false;
const instructionReasons=['invalid','pause','step','breakpoint'];
const uint16=value=>Number.isInteger(value)&&value>=0&&value<=0xffff;
// Optional native watch control. Only present when both exports and safe heap
// ranges exist. Writes happen directly to the heap while the frame is suspended.
let watch=null, watchAddresses=[], watchGeneration=0, watchSeen=0, watchHit=null;
const WATCH_CONFIG_BYTES=24, WATCH_STATE_BYTES=20;
function safePointer(value,length){
  return Number.isInteger(value)&&value>0&&value%4===0&&value+length<=module.HEAPU8.byteLength;
}
function probeWatch(){
  if(typeof module._a8_debug_watch_config!=='function'||typeof module._a8_debug_watch_state!=='function')return null;
  const config=module._a8_debug_watch_config(),state=module._a8_debug_watch_state();
  if(!safePointer(config,WATCH_CONFIG_BYTES)||!safePointer(state,WATCH_STATE_BYTES))return null;
  if(config<state+WATCH_STATE_BYTES&&state<config+WATCH_CONFIG_BYTES)return null;
  return {config,state};
}
function watchState(){
  if(!watch||!safePointer(watch.state,WATCH_STATE_BYTES))return null;
  const view=new DataView(module.HEAPU8.buffer);
  return {applied:view.getUint32(watch.state,true),status:view.getUint32(watch.state+4,true),
    sequence:view.getUint32(watch.state+8,true),address:view.getUint16(watch.state+12,true),
    before:view.getUint8(watch.state+14),after:view.getUint8(watch.state+15),
    index:view.getUint8(watch.state+16),mask:view.getUint8(watch.state+17)};
}
// A hit is fresh only if native applied the current generation, the sequence
// is new, and index/mask/address agree with the configured list.
function consumeWatchHit(){
  const state=watchState();
  if(!state)return null;
  const fresh=state.sequence!==watchSeen;
  watchSeen=state.sequence;
  if(!fresh||state.status!==1||state.before===state.after||
    state.applied!==watchGeneration||state.index>=watchAddresses.length||
    watchAddresses[state.index]!==state.address||!(state.mask&(1<<state.index)))return null;
  return {address:state.address,before:state.before,after:state.after};
}
function setWatches(addresses){
  if(!watch)throw new Error('Atari800 native watches are unsupported.');
  if(!stop)throw new Error('Atari800 watches can only change while stopped.');
  if(!Array.isArray(addresses)||addresses.length>8||new Set(addresses).size!==addresses.length||
    !addresses.every(value=>Number.isInteger(value)&&value>=0x2000&&value<=0xbfff))throw new Error('Invalid Atari800 watches.');
  if(!safePointer(watch.config,WATCH_CONFIG_BYTES))throw new Error('Invalid Atari800 watch memory range.');
  const view=new DataView(module.HEAPU8.buffer);
  watchGeneration=(watchGeneration+1)>>>0;
  view.setUint32(watch.config+4,addresses.length,true);
  for(let i=0;i<8;i++)view.setUint16(watch.config+8+i*2,addresses[i]??0,true);
  view.setUint32(watch.config,watchGeneration,true);
  watchAddresses=[...addresses];
  watchHit=null;
  const state=watchState();
  if(state)watchSeen=state.sequence;
}
// Optional advanced step ABI: 11 little-endian u32 words. Only probed before any
// suspended frame; old builds without a valid version-1 block stay unsupported.
let advanced=null, advancedSeen=0, advancedPending=null;
const ADVANCED_BYTES=44, ADVANCED_VERSION=1, ADVANCED_MAX_BUDGET=120000;
const advancedOutcomes={3:'untracked',4:'limit',6:'step'};
function probeAdvanced(){
  if(typeof module._a8_debug_step_status!=='function')return null;
  const pointer=module._a8_debug_step_status();
  if(!safePointer(pointer,ADVANCED_BYTES))return null;
  if(new DataView(module.HEAPU8.buffer).getUint32(pointer,true)!==ADVANCED_VERSION)return null;
  // The status block must not overlap watch config/state or prefetch controls/ram.
  const overlaps=(start,length)=>pointer<start+length&&start<pointer+ADVANCED_BYTES;
  if(watch&&(overlaps(watch.config,WATCH_CONFIG_BYTES)||overlaps(watch.state,WATCH_STATE_BYTES)))return null;
  if(overlaps(pointers.points,64)||overlaps(pointers.count,4)||overlaps(pointers.request,4)||overlaps(pointers.ram,65536))return null;
  return {pointer};
}
function advancedStatus(){
  if(!advanced||!safePointer(advanced.pointer,ADVANCED_BYTES))return null;
  const view=new DataView(module.HEAPU8.buffer),word=index=>view.getUint32(advanced.pointer+index*4,true);
  if(word(0)!==ADVANCED_VERSION)return null;
  const canStepOut=word(10);
  if(canStepOut>1)return null;
  return {sequence:word(1),state:word(2),kind:word(3),cause:word(4),depth:word(5),
    executed:word(6),budget:word(7),request:word(8),lastOpcode:word(9),canStepOut:canStepOut===1};
}
// Returns {reason?, status}. A step outcome is used once per new sequence and
// only for a native step stop; state 5 keeps the existing priority reason.
function consumeAdvanced(registers){
  const status=advancedStatus();
  if(!status)return {status:null};
  const fresh=status.sequence!==advancedSeen, pending=advancedPending;
  advancedSeen=status.sequence;advancedPending=null;
  let reason=null;
  if(fresh&&registers.reason===2){
    if(status.state===2&&pending)reason=pending==='out'?'return':'over';
    else if(advancedOutcomes[status.state])reason=advancedOutcomes[status.state];
  }
  return {reason,status};
}
// +28 is the native read-only effective budget; +32 is the host writable
// request. Only +32 is written, and only when a request is explicitly supplied.
function setAdvancedBudget(budget){
  if(budget===undefined||budget===null)return;
  if(!Number.isInteger(budget)||budget<1||budget>ADVANCED_MAX_BUDGET||!safePointer(advanced.pointer,ADVANCED_BYTES))
    throw new Error('Invalid Atari800 step budget.');
  new DataView(module.HEAPU8.buffer).setUint32(advanced.pointer+32,budget,true);
}
// Opt-in private cold-replay probe (load.checkpointProbe===true). Same-run local
// only: nothing is serialized or sent to an API. Native status is 4 LE u32 words
// [version=1,ordinal,target,state], read from the heap at a cached pointer. No
// export is called while a frame is suspended; arm/enable run only before frames.
// RPC (all replies carry the request id):
//  load{...,checkpointProbe:true} -> ready{...,checkpointProbeSupported:true}
//  probeCapture{id} (stopped, original) -> probeCapture{id,ok:true,version:1,target,
//    ordinal,state,reason,registers{pc,a,x,y,sp,flags},ram:ArrayBuffer(65536),
//    transcript{version:1,initialMode,frames,batches:[{count,apply,mode,keys}]}}
//  probeReplay{id,target,transcript} (fresh worker, no frames yet) -> probeReplay{id,
//    ok:true,candidate:true,target,ordinal,state:3,reason:5,registers,ram} only on
//    reason 5/state 3/ordinal===target; the frame stays suspended.
//  probeAdopt{id,expectedRegisters,expectedRam,expectedTarget,frameId} (candidate pause
//    only) -> probeAdopt{id,ok:true,adopted:true,...test fields} then an ordinary
//    'pause' debug sample. All six registers and the exact 64KiB are compared here, and
//    the marker must be in the FINAL transcript batch. Worker history/applied input are
//    restored from the validated transcript (held input is not reapplied). The worker
//    stays paused; on the next resume the pending batch finishes and the original
//    'frame' message is published under frameId (with probeAdoptedFrame:true).
//  Any refusal -> probeRefused{id,op,reason}; the worker is not failed and a refused
//    adopt leaves the candidate paused and unchanged.
const PROBE_VERSION=1, PROBE_STATUS_BYTES=16, PROBE_MAX_FRAMES=1800, PROBE_MAX_KEYS=32;
const PROBE_STATE_PREFETCH=3, PROBE_REASON_PREFETCH=5;
let probe=null;
function probeStatus(){
  if(!probe||!safePointer(probe.status,PROBE_STATUS_BYTES))return null;
  const view=new DataView(module.HEAPU8.buffer),word=index=>view.getUint32(probe.status+index*4,true);
  if(word(0)!==PROBE_VERSION)return null;
  return {ordinal:word(1),target:word(2),state:word(3)};
}
function probeRefuse(id,op,reason){self.postMessage({type:'probeRefused',id,op,reason});}
function probeRegisters(registers){
  const {pc,a,x,y,sp,flags}=registers;
  return {pc,a,x,y,sp,flags};
}
function probeLogBatch(count,applied){
  if(probe.overflow)return;
  if(!Number.isInteger(count)||count<1||probe.frames+count>PROBE_MAX_FRAMES||
    probe.batches.length>=PROBE_MAX_FRAMES){probe.overflow=true;return;}
  probe.frames+=count;
  probe.batches.push({count,apply:applied,mode:probe.applied.mode,keys:[...probe.applied.keys]});
}
function probeTranscriptValid(t){
  if(!t||t.version!==PROBE_VERSION||!['joystick','keyboard'].includes(t.initialMode)||!Array.isArray(t.batches)||
    t.batches.length<1||t.batches.length>PROBE_MAX_FRAMES)return false;
  let frames=0;
  for(const b of t.batches){
    if(!b||!Number.isInteger(b.count)||b.count<1||(frames+=b.count)>PROBE_MAX_FRAMES||typeof b.apply!=='boolean'||
      !['joystick','keyboard'].includes(b.mode)||!Array.isArray(b.keys)||b.keys.length>PROBE_MAX_KEYS||
      new Set(b.keys).size!==b.keys.length||!b.keys.every(code=>Object.hasOwn(ATARI800_MACHINE_KEYS,code)))return false;
  }
  return true;
}
function probeCapture(msg){
  if(!probe||probe.replay)return probeRefuse(msg?.id,'capture','unavailable');
  if(!stop||!inFrame)return probeRefuse(msg.id,'capture','not-stopped');
  if(probe.overflow)return probeRefuse(msg.id,'capture','transcript-capped');
  const status=probeStatus();
  if(!status||!probe.batches.length||!Number.isInteger(status.ordinal)||status.ordinal<1)return probeRefuse(msg.id,'capture','bad-status');
  const ram=module.HEAPU8.slice(pointers.ram,pointers.ram+65536).buffer;
  const transcript={version:PROBE_VERSION,initialMode:probe.initialMode,frames:probe.frames,
    batches:probe.batches.map(b=>({...b,keys:[...b.keys]}))};
  self.postMessage({type:'probeCapture',id:msg.id,ok:true,version:PROBE_VERSION,target:status.ordinal,
    ordinal:status.ordinal,state:status.state,reason:stop.reason,registers:probeRegisters(stop.registers),
    ram,transcript},[ram]);
}
// Stop handler used only while replaying. Anything but the exact armed prefetch
// stop is resumed; a wrong reason/state/ordinal at reason 5 is a refusal.
function probeReplayStop(registers){
  const replay=probe.replay;
  if(replay.settled||registers.reason!==PROBE_REASON_PREFETCH)return Promise.resolve(0);
  const status=probeStatus();
  if(!status||status.state!==PROBE_STATE_PREFETCH||status.ordinal!==replay.target){
    replay.settled=true;probeRefuse(replay.id,'replay','native-mismatch');
    return Promise.resolve(0);
  }
  replay.settled=true;
  return new Promise(resolve=>{
    const finalBatch=replay.index===replay.transcript.batches.length-1;
    stop={registers,reason:'prefetch',resolve,canStepOut:undefined,candidate:true,finalBatch};
    const ram=module.HEAPU8.slice(pointers.ram,pointers.ram+65536).buffer;
    self.postMessage({type:'probeReplay',id:replay.id,ok:true,candidate:true,target:replay.target,
      ordinal:status.ordinal,state:status.state,reason:PROBE_REASON_PREFETCH,
      registers:probeRegisters(registers),ram,
      batchIndex:replay.index,batchCount:replay.transcript.batches.length,finalBatch},[ram]);
  });
}
function probeAdopt(msg){
  const refuse=reason=>probeRefuse(msg?.id,'adopt',reason),replay=probe?.replay;
  if(!replay||!replay.settled||replay.adopted||!stop||stop.candidate!==true||!inFrame)return refuse('not-candidate');
  if(!stop.finalBatch)return refuse('not-final-batch');
  const frameId=msg.frameId;
  if(frameId===undefined||frameId===null)return refuse('invalid-request');
  const expected=msg.expectedRegisters,ramInput=msg.expectedRam;
  if(!expected||typeof expected!=='object'||!Number.isInteger(msg.expectedTarget)||
    !(ramInput instanceof ArrayBuffer||ArrayBuffer.isView(ramInput))||ramInput.byteLength!==65536)return refuse('invalid-request');
  const status=probeStatus();
  if(!status||status.state!==PROBE_STATE_PREFETCH||status.ordinal!==replay.target||msg.expectedTarget!==replay.target)
    return refuse('target-mismatch');
  for(const key of ['pc','a','x','y','sp','flags']){
    if(!Number.isInteger(expected[key])||expected[key]!==stop.registers[key])return refuse('register-mismatch');
  }
  const want=ramInput instanceof ArrayBuffer?new Uint8Array(ramInput):
    new Uint8Array(ramInput.buffer,ramInput.byteOffset,ramInput.byteLength);
  const have=module.HEAPU8.subarray(pointers.ram,pointers.ram+65536);
  for(let i=0;i<65536;i++)if(want[i]!==have[i])return refuse('ram-mismatch');
  // Accepted. Replay already applied the transcript input to the core, so only
  // worker bookkeeping is restored; nothing is re-sent to the core.
  const batches=replay.transcript.batches,last=batches[batches.length-1];
  let frames=0;for(const b of batches)frames+=b.count;
  probe.batches=batches.map(b=>({count:b.count,apply:b.apply,mode:b.mode,keys:[...b.keys]}));
  probe.frames=frames;probe.overflow=false;
  probe.applied={mode:last.mode,keys:[...last.keys]};
  inputMode=last.mode;held.clear();for(const code of last.keys)held.add(code);dirty=false;
  replay.adopted=true;replay.frameId=frameId;probe.replay=null;
  // Drop stale evidence so the pause carries no watch/step proof.
  advancedPending=null;
  const adv=advanced?advancedStatus():null;
  if(adv)advancedSeen=adv.sequence;
  const ws=watch?watchState():null;
  if(ws)watchSeen=ws.sequence;
  watchHit=null;
  stop.reason='pause';stop.candidate=false;stop.noProof=true;stop.canStepOut=undefined;
  control();
  self.postMessage({type:'probeAdopt',id:msg.id,ok:true,adopted:true,target:replay.target,
    ordinal:status.ordinal,state:status.state,frameId,frames,batchCount:batches.length,
    inputMode,held:[...held],applied:{mode:probe.applied.mode,keys:[...probe.applied.keys]}});
  sample();
}
async function probeReplay(msg){
  if(!probe||probe.replay||probe.batches.length||probe.overflow||inFrame||stop||held.size||dirty)
    return probeRefuse(msg?.id,'replay','unavailable');
  const {transcript,target}=msg,status=probeStatus();
  if(!Number.isInteger(target)||target<1||target>0xffffffff||!probeTranscriptValid(transcript)||
    transcript.initialMode!==probe.initialMode)return probeRefuse(msg.id,'replay','invalid-request');
  if(!status||status.ordinal!==0||status.state===PROBE_STATE_PREFETCH)return probeRefuse(msg.id,'replay','not-fresh');
  const replay=probe.replay={id:msg.id,target,settled:false,adopted:false,index:-1,
    transcript:{batches:transcript.batches.map(b=>({count:b.count,apply:b.apply,mode:b.mode,keys:[...b.keys]}))}};
  entering=false;control();
  if(module._a8_debug_cold_arm(target)!==1){
    replay.settled=true;return probeRefuse(msg.id,'replay','arm-refused');
  }
  const batches=replay.transcript.batches;
  for(let i=0;i<batches.length;i++){
    const batch=batches[i];
    if(replay.settled)return;
    replay.index=i;
    if(batch.apply){
      core.setInputMode(batch.mode);
      for(const code of batch.keys)core.key(code,true);
    }
    inFrame=true;
    const result=await core.debugFrame(batch.count);
    inFrame=false;
    if(replay.adopted){
      // Only the final batch can be adopted: publish its original frame result.
      self.postMessage({type:'frame',id:replay.frameId,...result,probeAdoptedFrame:true},
        [result.rgba.buffer,result.audio.buffer]);
      return;
    }
  }
  if(!replay.settled){replay.settled=true;probeRefuse(msg.id,'replay','target-not-reached');}
}
function control(){
  const {count,points}=pointers, next=probe?.replay?[]:entering?[0x2000]:breakpoints;
  const view=new DataView(module.HEAPU8.buffer);
  for(let i=0;i<next.length;i++)view.setUint16(points+i*2,next[i],true);
  view.setUint32(count,next.length,true);
}
// Optional ANTIC snapshot block (104 bytes): [0] ABI 1, [1] status 0|1, [2] DMACTL,
// [3] CHBASE, [4..5] cursor LE, [6..7] payload length LE (96 or 0), [8..] payload.
// Read from the existing heap only while stopped; no C calls. The cursor is the raw
// fetch position and may point at an operand, so nothing is decoded here.
let antic=null;
const ANTIC_BYTES=104, ANTIC_ABI=1, ANTIC_PAYLOAD=96;
function anticSnapshot(){
  if(!antic||!safePointer(antic.pointer,ANTIC_BYTES))return null;
  const view=new DataView(module.HEAPU8.buffer),base=antic.pointer;
  if(view.getUint8(base)!==ANTIC_ABI)return null;
  const status=view.getUint8(base+1),length=view.getUint16(base+6,true);
  if(status!==1||length!==ANTIC_PAYLOAD)return null;
  const dmactl=view.getUint8(base+2),chbase=view.getUint8(base+3),cursor=view.getUint16(base+4,true);
  if(cursor<0x2000||cursor>0xbfff||(dmactl&0x20)===0)return null;
  return {cursor,dmactl,chbase,bytes:module.HEAPU8.slice(base+8,base+8+ANTIC_PAYLOAD)};
}
function sample(){
  const {registers,reason}=stop,{pc,a,x,y,sp,flags}=registers;
  const start=Math.min(address,0xfff0);
  const memory=module.HEAPU8.slice(pointers.ram+start,pointers.ram+start+16);
  const instruction=module.HEAPU8.slice(pointers.ram+pc,pointers.ram+Math.min(pc+3,0x10000));
  const debug={pc,a,x,y,sp,flags,address:start,memory:[...memory],
    instruction:[...instruction],fetchBytes:pc>=0x2000&&pc<0xc000?[...module.HEAPU8.slice(pointers.ram+pc,pointers.ram+Math.min(pc+24,0xc000))]:null,reason,atInstruction:true};
  if(advanced&&typeof stop.canStepOut==='boolean')debug.canStepOut=stop.canStepOut;
  if(antic)debug.antic=anticSnapshot();
  if(watch){
    debug.watchValues=watchAddresses.map(watchAddress=>({address:watchAddress,value:module.HEAPU8[pointers.ram+watchAddress]}));
    if(watchHit)debug.watchHit={...watchHit};
    else{
      const state=watchState();
      if(!stop.noProof&&state&&state.applied===watchGeneration&&state.status===2)debug.watchStatus=state.status;
    }
  }
  self.postMessage({type:'debug',debug});
}
function flushInput(){
  if(!dirty)return false;
  core.setInputMode(inputMode);
  for(const code of held)core.key(code,true);
  dirty=false;
  if(probe)probe.applied={mode:inputMode,keys:[...held]};
  return true;
}
async function dispatch(msg) {
  if(msg?.type==='load'){
    if(opening||core)throw new Error('Duplicate Atari800 debugger startup.');
    opening=true;inputMode=msg.inputMode;
    const wantProbe=msg.checkpointProbe===true;
    // Optional explicit read-only D1 ATR. The machine mounts it boot=0/writable=0 and byte-compares it with these
    // bytes before the first frame. After that no disk export is ever called: a frame may be suspended in Wasm.
    const disk=msg.readOnlyDisk;
    if(disk!==undefined&&disk!==null&&!(disk instanceof Uint8Array))throw new Error('Invalid Atari800 read-only D1 ATR.');
    core=await createAtari800Machine(msg.program,{filename:msg.filename,inputMode,debug:true,...(disk?{readOnlyDisk:disk}:{}),
      async moduleFactory(options){
        module=await createDebugModule(options);
        if(wantProbe){
          // Counting is enabled before any frame can run.
          if(typeof module._a8_debug_cold_enable!=='function'||typeof module._a8_debug_cold_status!=='function'||
            typeof module._a8_debug_cold_arm!=='function')throw new Error('Atari800 cold-replay probe is unsupported.');
          module._a8_debug_cold_enable();
        }
        return module;
      }});
    pointers={points:module._a8_debug_points(),count:module._a8_debug_count(),
      request:module._a8_debug_request(),ram:module._a8_ram()};
    for(const [key,length]of Object.entries({points:64,count:4,request:4,ram:65536})){
      if(!Number.isInteger(pointers[key])||pointers[key]<=0||pointers[key]+length>module.HEAPU8.byteLength)throw new Error('Invalid Atari800 debugger memory range.');
    }
    module.atticDebugStopped=registers=>probe?.replay?probeReplayStop(registers):
      registers.reason===PROBE_REASON_PREFETCH?Promise.resolve(0):new Promise(resolve=>{
      let reason=entering?'entry':registers.reason===4&&watch?'watch':instructionReasons[registers.reason];
      // Capability is read at every stop; the outcome is fixed for this stop
      // so Inspect resamples keep it.
      const adv=advanced?consumeAdvanced(registers):{status:null};
      if(!entering&&adv.reason)reason=adv.reason;
      entering=false;stop={registers,reason,resolve,canStepOut:adv.status?adv.status.canStepOut:undefined};
      // Hit evidence is consumed once per stop and kept for Inspect resamples,
      // alongside pause/step/breakpoint reasons.
      watchHit=watch?consumeWatchHit():null;
      control();sample();
    });
    watch=probeWatch();
    if(watch)watchSeen=watchState().sequence;
    advanced=probeAdvanced();
    const initial=advanced?advancedStatus():null;
    if(initial)advancedSeen=initial.sequence;else advanced=null;
    if(wantProbe){
      const status=module._a8_debug_cold_status();
      const overlaps=(start,length)=>status<start+length&&start<status+PROBE_STATUS_BYTES;
      if(!safePointer(status,PROBE_STATUS_BYTES)||overlaps(pointers.points,64)||overlaps(pointers.count,4)||
        overlaps(pointers.request,4)||overlaps(pointers.ram,65536)||
        (watch&&(overlaps(watch.config,WATCH_CONFIG_BYTES)||overlaps(watch.state,WATCH_STATE_BYTES)))||
        (advanced&&overlaps(advanced.pointer,ADVANCED_BYTES)))throw new Error('Invalid Atari800 cold-replay status range.');
      probe={status,initialMode:inputMode,applied:{mode:inputMode,keys:[]},batches:[],frames:0,overflow:false,replay:null};
      const initial=probeStatus();
      if(!initial||initial.ordinal!==0)throw new Error('Invalid Atari800 cold-replay status.');
    }
    // Optional ANTIC snapshot: the export is called exactly once, here, after all
    // other pointers exist and before any frame can run. The native block stays
    // zero until the first stop, so only the range is validated now.
    if(typeof module._a8_debug_antic_snapshot==='function'){
      const pointer=module._a8_debug_antic_snapshot();
      const overlaps=(start,length)=>pointer<start+length&&start<pointer+ANTIC_BYTES;
      if(!safePointer(pointer,ANTIC_BYTES)||overlaps(pointers.points,64)||overlaps(pointers.count,4)||
        overlaps(pointers.request,4)||overlaps(pointers.ram,65536)||
        (watch&&(overlaps(watch.config,WATCH_CONFIG_BYTES)||overlaps(watch.state,WATCH_STATE_BYTES)))||
        (advanced&&overlaps(advanced.pointer,ADVANCED_BYTES))||
        (probe&&overlaps(probe.status,PROBE_STATUS_BYTES)))throw new Error('Invalid Atari800 ANTIC snapshot range.');
      antic={pointer};
    }
    control();
    // Metadata comes from the verification made before the first frame; no Wasm export is called here or later.
    const verifiedDisk=core.verifiedReadOnlyDisk;
    self.postMessage({type:'ready',disk:verifiedDisk?{byteLength:verifiedDisk.byteLength,writable:false}:null,
      ...(verifiedDisk?{readOnlyDiskVerified:true}:{}),...(watch?{debugWatchesSupported:true}:{}),
      ...(advanced?{debugAdvancedSupported:true}:{}),...(antic?{debugAnticSupported:true}:{}),
      ...(probe?{checkpointProbeSupported:true}:{})});
    return;
  }
  if(!core)throw new Error('Atari800 debugger is not ready.');
  if(msg?.type==='frame'){
    if(inFrame)throw new Error('Overlapping Atari800 debug frames.');
    if(probe?.replay)throw new Error('Atari800 probe replay worker does not accept frames.');
    const applied=flushInput();
    if(probe)probeLogBatch(msg.count,applied);
    inFrame=true;
    const result=await core.debugFrame(msg.count);
    inFrame=false;
    if(entering&&(bootFrames+=msg.count)>=600)throw new Error('Atari800 did not reach the XEX entry.');
    self.postMessage({type:'frame',id:msg.id,...result},[result.rgba.buffer,result.audio.buffer]);
  }else if(msg?.type==='debugCommand'){
    if(msg.mode==='pause'){
      if(!entering&&!stop)new DataView(module.HEAPU8.buffer).setInt32(pointers.request,1,true);
      return;
    }
    if(!stop)throw new Error('Atari800 is not at a paused instruction.');
    if(!uint16(msg.address))throw new Error('Invalid Atari800 debugger address.');
    address=msg.address;
    if(msg.mode==='inspect'){sample();return;}
    if(msg.mode==='over'||msg.mode==='out'){
      if(!advanced)throw new Error('Atari800 advanced stepping is unsupported.');
      if(msg.mode==='out'&&stop.canStepOut!==true)throw new Error('Atari800 cannot step out here.');
      setAdvancedBudget(msg.budget);
      advancedPending=msg.mode;
      const {resolve}=stop;stop=null;resolve(msg.mode==='over'?2:3);
      return;
    }
    if(msg.mode!=='resume'&&msg.mode!=='step')throw new Error('Unsupported Atari800 debugger command.');
    advancedPending=null;
    const {resolve}=stop;stop=null;resolve(Number(msg.mode==='step'));
  }else if(msg?.type==='probeCapture'){
    probeCapture(msg);
  }else if(msg?.type==='probeReplay'){
    await probeReplay(msg);
  }else if(msg?.type==='probeAdopt'){
    probeAdopt(msg);
  }else if(msg?.type==='debugBreakpoints'){
    if(!Array.isArray(msg.addresses)||msg.addresses.length>32||!msg.addresses.every(uint16))throw new Error('Invalid Atari800 breakpoints.');
    breakpoints=[...new Set(msg.addresses)];control();
  }else if(msg?.type==='debugWatches'){
    setWatches(msg.addresses);
    // The old stop reason may be 'watch', which is invalid without a hit.
    stop.reason='inspect';sample();
  }else if(msg?.type==='key'){
    if(Object.hasOwn(ATARI800_MACHINE_KEYS,msg.code)&&typeof msg.down==='boolean'){
      if(msg.down)held.add(msg.code);else held.delete(msg.code);
      dirty=true;
    }
  }else if(msg?.type==='inputMode'||msg?.type==='release'){
    if(msg.type==='inputMode'){
      if(!['joystick','keyboard'].includes(msg.inputMode))throw new Error('Invalid Atari800 input mode.');
      inputMode=msg.inputMode;
    }
    held.clear();dirty=true;
  }else throw new Error('Unsupported command in Atari800 XEX debug mode.');
}
let failed=false;
self.onmessage=event=>{
  if(failed)return;
  void dispatch(event.data).catch(error=>{
    if(failed)return;
    failed=true;
    self.postMessage({type:'error',error:String(error.message||error).slice(0,1000)});
  });
};
