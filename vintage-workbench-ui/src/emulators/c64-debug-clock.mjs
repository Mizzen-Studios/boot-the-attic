// PAL machine clocks for the opt-in debugger. The passive state reader uses
// the original C64 Wasm and never takes this path.
//
// Source-debug extras (Step Over, Step Out, RAM value-change watches) are built only
// from the existing debug ABI: one-instruction steps (mode 2) plus the raw sample
// (pc, registers, instruction-boundary flag, retired-instruction count). Plain play
// without armed watches still uses the original single run() call per frame.

/**
 * One tracked JSR. `id` is unique per call, so recursion cannot collide: a return
 * matches only the exact frame object plus its stack position.
 * @typedef {{id:number,from:number,ret:number,pushed:number,spEntry:number,spAfter:number}} C64Call
 */
/** @typedef {{address:number,before:number,value:number,pc:number,nextPc:number}} C64WatchHit */
/** @typedef {{address:number,value:number}} C64WatchValue */
/** @typedef {'inspect'|'pause'|'step'|'over'|'out'} C64DebugMode */
/** @typedef {'breakpoint'|'inspect'|'pause'|'step'|'return'|'watchpoint'|'limit'|'untracked'|'unavailable'} C64StopReason */
/**
 * @typedef {object} C64DebugSample
 * @property {C64StopReason} reason
 * @property {boolean} atInstruction
 * @property {number} pc
 * @property {number} a @property {number} x @property {number} y @property {number} sp @property {number} flags
 * @property {number} address
 * @property {number[]} bytes
 * @property {number[]|null} fetchBytes
 * @property {number[]} opcode
 * @property {number} callDepth Tracked JSR frames. Zero when nothing is verified.
 * @property {boolean} canStepOut True only when the top frame is verified intact now.
 * @property {C64WatchValue[]} [watches] Present when watches were requested.
 * @property {C64WatchHit} [watchHit] Present only for reason 'watchpoint'.
 * @property {number} [framesAdvanced] Present for Step Over/Out.
 * @property {number} [instructions] Present for Step Over/Out.
 */
/**
 * @typedef {object} C64Watches
 * @property {number[]} list Validated, unique RAM addresses.
 * @property {boolean} armed True when value changes can stop execution.
 */
/** @typedef {{sample:C64DebugSample|null,ended:boolean}} C64FrameResult */

const FRAME=63*312, INSTRUCTION_LIMIT=312;
const MAX_CALLS=48, MAX_WATCHES=8, MAX_BREAKPOINTS=32;
// Step Over/Out budget: two frames of machine time. Every instruction takes at least two ticks.
const COMMAND_TICKS=2*FRAME, COMMAND_INSTRUCTIONS=FRAME;
// Watches cover plain RAM only: $0002-$9FFF (not the CPU port, ROM or I/O windows).
const WATCH_MIN=0x0002, WATCH_MAX=0x9fff;
/** @param {unknown} value @returns {value is number} */
function isAddress(value){return Number.isInteger(value)&&value>=0&&value<=0xffff;}
/**
 * Validates a watch request. Throws before anything runs.
 * @param {unknown} watches @param {unknown} changes @returns {C64Watches}
 */
export function validateC64Watches(watches=[],changes=false){
 if(!Array.isArray(watches)||watches.length>MAX_WATCHES||typeof changes!=='boolean'||
  watches.some((a,i)=>!Number.isInteger(a)||a<WATCH_MIN||a>WATCH_MAX||watches.indexOf(a)!==i))
  throw new Error('Invalid C64 watchpoints.');
 return {list:watches.slice(),armed:changes&&watches.length>0};
}
/** @param {unknown} points @returns {number[]} */
function validatePoints(points){
 if(!Array.isArray(points)||points.length>MAX_BREAKPOINTS||points.some(x=>!isAddress(x)))throw new Error('Invalid C64 breakpoint list.');
 return points.slice();
}
/** Expected stack-pointer change for an opcode. Undefined means "cannot be trusted". */
function stackDelta(op){
 if(op===0x20)return 254;
 if(op===0x60)return 2;
 if(op===0x48||op===0x08)return 255;
 if(op===0x68||op===0x28)return 1;
 if(op===0x40||op===0x00||op===0x9a)return undefined; // RTI, BRK, TXS
 return 0;
}
/** @param {any} e C64 debug Wasm exports */
export function createC64DebugClock(e){
 if(e.debug_abi?.()!==1)throw new Error('Unsupported C64 debug core.');
 const pointers=new Uint16Array(e.memory.buffer,e.debug_points_ptr(),32);
 const raw=new Uint32Array(e.memory.buffer,e.debug_state_ptr(),10);
 let left=FRAME,frames=0,skip=false,safe=false,callSeq=0;
 /** @type {C64Call[]} */ let calls=[];
 e.debug_audio_begin();
 function checkRaw(values){
  if(values.length!==10||values[0]>FRAME||values[1]>2||values[2]>1||!isAddress(values[3])||
   Array.from(values.subarray(4,9)).some(value=>value>255)||values[9]>values[0])throw new Error('Invalid C64 debug sample.');
 }
 function checkMemory(){
  const buffer=e.memory.buffer;
  if(raw.buffer!==buffer||pointers.buffer!==buffer)throw new Error('C64 debug memory changed; restart the debugger.');
 }
 // A play state may be captured only at an actual instruction boundary reached by an
 // entry/breakpoint hit or a completed safe pause/step. `safe` is cleared otherwise.
 // Call frames and watch baselines are never part of a snapshot.
 function capture(){
  checkMemory();
  if(!safe||raw[2]!==1)throw new Error('C64 debugger is not at a safe instruction boundary.');
  checkRaw(raw);
  if(!Number.isInteger(left)||left<1||left>FRAME||!Number.isSafeInteger(frames)||frames<0)throw new Error('Invalid C64 debug clock.');
  return Object.freeze({left,frames,skip,raw:Uint32Array.from(raw)});
 }
 // Copies raw fields and counters only. No debug ticks run and no keyboard frame is applied.
 // The restored machine's stack is unknown, so every tracked frame is dropped.
 function restore(snapshot){
  checkMemory();
  if(!snapshot||!(snapshot.raw instanceof Uint32Array))throw new Error('Invalid C64 debug snapshot.');
  checkRaw(snapshot.raw);
  if(snapshot.raw[2]!==1||!Number.isInteger(snapshot.left)||snapshot.left<1||snapshot.left>FRAME||
   !Number.isSafeInteger(snapshot.frames)||snapshot.frames<0||typeof snapshot.skip!=='boolean')throw new Error('Invalid C64 debug snapshot.');
  raw.set(snapshot.raw);left=snapshot.left;frames=snapshot.frames;skip=snapshot.skip;safe=true;
  calls=[];
  e.debug_audio_begin();
 }
 function run(ticks,points,mode){
  if(points.length>32||points.some(x=>!isAddress(x)))throw new Error('Invalid C64 breakpoint list.');
  pointers.set(points);
  if(!e.debug_advance(ticks,points.length,mode))throw new Error('C64 debug clock rejected a request.');
  if(raw[0]>ticks || raw[1]>2 || raw[2]>1 || !isAddress(raw[3]) || raw.subarray(4,9).some(value=>value>255))
   throw new Error('Invalid C64 debug clock result.');
  return raw[0];
 }
 function remaining(ticks){left-=ticks; if(left>0)return false;left+=FRAME;frames++;e.debug_keyboard_frame();return true;}
 const stackByte=sp=>e.peek(0x100|(sp&255));
 /** Saved return bytes of a JSR frame are still on the stack. @param {C64Call} f */
 const savedIntact=f=>stackByte(f.spAfter+1)===(f.pushed&255)&&stackByte(f.spAfter+2)===(f.pushed>>>8);
 /** The stack pointer is at or below the top frame's slot (modular, 256-byte page). */
 const depthOk=()=>{const top=calls[calls.length-1];if(!top)return false;const d=(raw[7]-top.spAfter)&255;return d===0||d>=128;};
 const stepOutReady=()=>{
  const top=calls[calls.length-1];
  return !!top&&raw[2]===1&&depthOk()&&savedIntact(top);
 };
 /**
  * @param {C64StopReason} reason @param {number} address
  * @param {{watch?:C64Watches,hit?:C64WatchHit|null,stats?:{framesAdvanced:number,instructions:number}}} [extra]
  * @returns {C64DebugSample}
  */
 function sample(reason,address,extra={}){
  if(!isAddress(address)||address>0xfff0)throw new Error('Choose a RAM address from 0000 to FFF0.');
  const pc=raw[3];
  /** @type {C64DebugSample} */
  const out={reason,atInstruction:raw[2]===1,pc,a:raw[4],x:raw[5],y:raw[6],sp:raw[7],flags:raw[8],address,
   bytes:Array.from({length:16},(_,index)=>e.peek(address+index)),
   fetchBytes:pc>=0x0800&&pc<0xa000?Array.from({length:Math.min(24,0xa000-pc)},(_,i)=>e.peek(pc+i)):null,
   opcode:Array.from({length:Math.min(3,0x10000-pc)},(_,index)=>e.peek(pc+index)),
   callDepth:calls.length,canStepOut:stepOutReady()};
  if(extra.watch?.list.length)out.watches=extra.watch.list.map(a=>({address:a,value:e.peek(a)}));
  if(extra.hit)out.watchHit=extra.hit;
  if(extra.stats)Object.assign(out,extra.stats);
  return out;
 }
 /**
  * Retires exactly one instruction and classifies its call-stack effect from the
  * pre-step opcode, the sp change and the pushed/popped bytes. Anything that does not
  * match exactly (interrupt entry, RTI, BRK, TXS, stack overwrite, unknown boundary)
  * drops every tracked frame: tracking fails closed.
  */
 function stepOne(){
  const boundary=raw[2]===1,pc=raw[3],sp=raw[7],op=boundary?e.peek(pc):-1;
  const target=op===0x20?e.peek((pc+1)&0xffff)|(e.peek((pc+2)&0xffff)<<8):0;
  const top=op===0x60?calls[calls.length-1]??null:null;
  const returnOk=!!top&&top.spAfter===sp&&savedIntact(top);
  const ticks=run(INSTRUCTION_LIMIT,[],2);
  const done=raw[1]===2&&raw[9]===1;
  const crossed=remaining(ticks);
  /** @type {{kind:'none'|'call'|'return'|'invalid',frame?:C64Call}} */
  let event={kind:'none'};
  const want=boundary?stackDelta(op):undefined;
  if(!done||raw[2]!==1||want===undefined||((raw[7]-sp)&255)!==want){calls=[];event={kind:'invalid'};}
  else if(op===0x20){
   const pushed=(pc+2)&0xffff;
   if(raw[3]===target&&stackByte(sp)===(pushed>>>8)&&stackByte(sp-1)===(pushed&255)){
    /** @type {C64Call} */
    const frame={id:++callSeq,from:pc,ret:(pc+3)&0xffff,pushed,spEntry:sp,spAfter:raw[7]};
    calls.push(frame);if(calls.length>MAX_CALLS)calls.shift();
    event={kind:'call',frame};
   }else{calls=[];event={kind:'invalid'};}
  }else if(op===0x60){
   if(returnOk&&raw[3]===top.ret&&raw[7]===top.spEntry){calls.pop();event={kind:'return',frame:top};}
   else{calls=[];event={kind:'invalid'};}
  }
  if(event.kind!=='invalid'&&calls.length&&event.kind!=='call'&&!(depthOk()&&savedIntact(calls[calls.length-1]))){calls=[];event={kind:'invalid'};}
  return {done,crossed,event,pc,ticks};
 }
 /** @param {C64Watches} watch */
 const baseline=watch=>watch.armed?watch.list.map(a=>e.peek(a)):[];
 /** @returns {C64WatchHit|null} */
 function changed(watch,base,pc){
  if(!watch.armed)return null;
  for(let i=0;i<watch.list.length;i++){
   const value=e.peek(watch.list[i]);
   if(value!==base[i])return {address:watch.list[i],before:base[i],value,pc,nextPc:raw[3]};
  }
  return null;
 }
 function afterFrame(){e.debug_audio_begin();}
 /**
  * Original one-call frame path, used whenever no value-change watch is armed.
  * Execution is untracked, so frames are dropped.
  * @param {number[]} points @param {number} address @returns {C64FrameResult}
  */
 function plainFrame(points,address){
  calls=[];
  const consumed=run(left,points,skip?1:0);
  skip=false;
  const ended=remaining(consumed),hit=raw[1]===1;
  if(hit)skip=true;
  safe=hit&&raw[2]===1;
  if(!ended&&!hit)throw new Error('C64 debug clock stopped before a frame without a breakpoint.');
  return {sample:hit?sample('breakpoint',address):null,ended};
 }
 /** Instruction-stepped frame with breakpoints and value-change watches. */
 function watchedFrame(points,address,watch){
  const skipFirst=skip&&raw[2]===1;skip=false;safe=false;
  let ended=false;
  if(raw[2]!==1){
   // A plain frame can stop mid-opcode. Finish only that opcode (mode 3, which retires
   // nothing extra), keep clock/audio/frame accounting, and never skip a breakpoint here.
   calls=[];
   const ticks=run(INSTRUCTION_LIMIT,[],3);
   if(remaining(ticks))ended=true;
   if(raw[1]!==1||raw[2]!==1)throw new Error('C64 debug clock could not reach an instruction boundary.');
   if(ended)return {sample:null,ended:true};
  }
  const base=baseline(watch); // Taken only at an actual instruction boundary.
  for(let n=0;n<COMMAND_INSTRUCTIONS;n++){
   if(raw[2]===1&&!(n===0&&skipFirst)&&points.includes(raw[3])){
    skip=true;safe=true;
    return {sample:sample('breakpoint',address,{watch}),ended:false};
   }
   const s=stepOne();
   if(!s.done)throw new Error('C64 debug clock stopped before a frame without a breakpoint.');
   ended=s.crossed;
   const hit=changed(watch,base,s.pc);
   if(hit){
    skip=raw[2]===1;safe=raw[2]===1;
    return {sample:sample('watchpoint',address,{watch,hit}),ended};
   }
   if(ended)return {sample:null,ended:true};
  }
  throw new Error('C64 debug clock exceeded its instruction budget.');
 }
 /**
  * @param {number[]} points @param {number} address
  * @param {number[]} [watches] @param {boolean} [changes] @returns {C64FrameResult}
  */
 function frame(points,address,watches=[],changes=false){
  const watch=validateC64Watches(watches,changes);
  return watch.armed?watchedFrame(validatePoints(points),address,watch):plainFrame(points,address);
 }
 /** Step Over / Step Out. Bounded by COMMAND_TICKS and COMMAND_INSTRUCTIONS. */
 function travel(mode,address,points,watch){
  const startFrames=frames;
  let used=0,count=0,done=true,target=null;
  const end=(reason,hit=null)=>{
   skip=raw[2]===1;safe=done&&raw[2]===1;
   return sample(reason,address,{watch,hit,stats:{framesAdvanced:frames-startFrames,instructions:count}});
  };
  skip=false;safe=false;
  // Mode 2 from mid-opcode would finish that opcode and run one more instruction.
  // Refuse without executing anything.
  if(raw[2]!==1){calls=[];return end('untracked');}
  const base=baseline(watch);
  if(mode==='out'){
   if(!stepOutReady()){calls=[];return end('untracked');}
   target=calls[calls.length-1];
  }
  for(;;){
   if(count>0){
    if(raw[2]!==1){calls=[];return end('untracked');}
    if(points.includes(raw[3]))return end('breakpoint');
    if(used>=COMMAND_TICKS||count>=COMMAND_INSTRUCTIONS)return end('limit');
   }
   const s=stepOne();count++;used+=s.ticks;done=s.done;
   if(s.crossed)afterFrame();
   if(!s.done){calls=[];return end('unavailable');}
   const hit=changed(watch,base,s.pc);
   if(hit)return end('watchpoint',hit);
   if(s.event.kind==='invalid')return end('untracked');
   if(count===1&&mode==='over'){
    if(s.event.kind!=='call')return end('step');
    target=s.event.frame;
   }
   if(target&&s.event.kind==='return'&&s.event.frame===target)return end(mode==='out'?'return':'step');
   // The target frame was evicted by the frame cap or dropped: it can no longer be observed.
   if(target&&!calls.includes(target)){calls=[];return end('untracked');}
  }
 }
 /**
  * @param {C64DebugMode} mode @param {number} address
  * @param {number[]} [points] @param {number[]} [watches] @param {boolean} [changes]
  * @returns {C64DebugSample}
  */
 function command(mode,address,points=[],watches=[],changes=false){
  const watch=validateC64Watches(watches,changes);
  if(mode==='inspect')return sample('inspect',address,{watch});
  if(!['pause','step','over','out'].includes(mode))throw new Error('Unknown C64 debug command.');
  const list=validatePoints(points);
  if(mode==='over'||mode==='out')return travel(mode,address,list,watch);
  if(mode==='step'){
   if(raw[2]!==1){ // Same mode-2 hazard as travel: refuse, nothing executes.
    calls=[];skip=false;safe=false;
    return sample('unavailable',address,{watch});
   }
   const base=baseline(watch);
   skip=false;safe=false;
   const s=stepOne();
   if(s.crossed)afterFrame();
   skip=raw[2]===1;safe=s.done&&raw[2]===1;
   const hit=s.done?changed(watch,base,s.pc):null;
   return sample(!s.done?'unavailable':hit?'watchpoint':'step',address,{watch,hit});
  }
  calls=[]; // Pause runs untracked to the next boundary.
  const ticks=run(INSTRUCTION_LIMIT,[],3);
  if(remaining(ticks))afterFrame();
  const completed=raw[1]===1;
  skip=raw[2]===1;
  safe=completed&&raw[2]===1;
  return sample(completed?mode:'unavailable',address,{watch});
 }
 return {frame,afterFrame,command,capture,restore,get safe(){return safe;},get frames(){return frames;},get callDepth(){return calls.length;}};
}
