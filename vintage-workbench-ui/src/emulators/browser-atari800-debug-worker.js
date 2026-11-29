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
function control(){
  const {count,points}=pointers, next=entering?[0x2000]:breakpoints;
  const view=new DataView(module.HEAPU8.buffer);
  for(let i=0;i<next.length;i++)view.setUint16(points+i*2,next[i],true);
  view.setUint32(count,next.length,true);
}
function sample(){
  const {registers,reason}=stop,{pc,a,x,y,sp,flags}=registers;
  const start=Math.min(address,0xfff0);
  const memory=module.HEAPU8.slice(pointers.ram+start,pointers.ram+start+16);
  const instruction=module.HEAPU8.slice(pointers.ram+pc,pointers.ram+Math.min(pc+3,0x10000));
  const debug={pc,a,x,y,sp,flags,address:start,memory:[...memory],
    instruction:[...instruction],fetchBytes:pc>=0x2000&&pc<0xc000?[...module.HEAPU8.slice(pointers.ram+pc,pointers.ram+Math.min(pc+24,0xc000))]:null,reason,atInstruction:true};
  if(advanced&&typeof stop.canStepOut==='boolean')debug.canStepOut=stop.canStepOut;
  if(watch){
    debug.watchValues=watchAddresses.map(watchAddress=>({address:watchAddress,value:module.HEAPU8[pointers.ram+watchAddress]}));
    if(watchHit)debug.watchHit={...watchHit};
    else{
      const state=watchState();
      if(state&&state.applied===watchGeneration&&state.status===2)debug.watchStatus=state.status;
    }
  }
  self.postMessage({type:'debug',debug});
}
function flushInput(){
  if(!dirty)return;
  core.setInputMode(inputMode);
  for(const code of held)core.key(code,true);
  dirty=false;
}
async function dispatch(msg) {
  if(msg?.type==='load'){
    if(opening||core)throw new Error('Duplicate Atari800 debugger startup.');
    opening=true;inputMode=msg.inputMode;
    core=await createAtari800Machine(msg.program,{filename:msg.filename,inputMode,debug:true,
      async moduleFactory(options){module=await createDebugModule(options);return module;}});
    pointers={points:module._a8_debug_points(),count:module._a8_debug_count(),
      request:module._a8_debug_request(),ram:module._a8_ram()};
    for(const [key,length]of Object.entries({points:64,count:4,request:4,ram:65536})){
      if(!Number.isInteger(pointers[key])||pointers[key]<=0||pointers[key]+length>module.HEAPU8.byteLength)throw new Error('Invalid Atari800 debugger memory range.');
    }
    module.atticDebugStopped=registers=>new Promise(resolve=>{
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
    control();
    self.postMessage({type:'ready',disk:null,...(watch?{debugWatchesSupported:true}:{}),
      ...(advanced?{debugAdvancedSupported:true}:{})});
    return;
  }
  if(!core)throw new Error('Atari800 debugger is not ready.');
  if(msg?.type==='frame'){
    if(inFrame)throw new Error('Overlapping Atari800 debug frames.');
    flushInput();inFrame=true;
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
