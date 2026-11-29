// PAL machine clocks for the opt-in debugger. The passive state reader uses
// the original C64 Wasm and never takes this path.
const FRAME=63*312, INSTRUCTION_LIMIT=312;
function isAddress(value){return Number.isInteger(value)&&value>=0&&value<=0xffff;}
export function createC64DebugClock(e){
 if(e.debug_abi?.()!==1)throw new Error('Unsupported C64 debug core.');
 const pointers=new Uint16Array(e.memory.buffer,e.debug_points_ptr(),32);
 const raw=new Uint32Array(e.memory.buffer,e.debug_state_ptr(),10);
 let left=FRAME,frames=0,skip=false,safe=false;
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
 function capture(){
  checkMemory();
  if(!safe||raw[2]!==1)throw new Error('C64 debugger is not at a safe instruction boundary.');
  checkRaw(raw);
  if(!Number.isInteger(left)||left<1||left>FRAME||!Number.isSafeInteger(frames)||frames<0)throw new Error('Invalid C64 debug clock.');
  return Object.freeze({left,frames,skip,raw:Uint32Array.from(raw)});
 }
 // Copies raw fields and counters only. No debug ticks run and no keyboard frame is applied.
 function restore(snapshot){
  checkMemory();
  if(!snapshot||!(snapshot.raw instanceof Uint32Array))throw new Error('Invalid C64 debug snapshot.');
  checkRaw(snapshot.raw);
  if(snapshot.raw[2]!==1||!Number.isInteger(snapshot.left)||snapshot.left<1||snapshot.left>FRAME||
   !Number.isSafeInteger(snapshot.frames)||snapshot.frames<0||typeof snapshot.skip!=='boolean')throw new Error('Invalid C64 debug snapshot.');
  raw.set(snapshot.raw);left=snapshot.left;frames=snapshot.frames;skip=snapshot.skip;safe=true;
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
 function sample(reason,address){
  if(!isAddress(address)||address>0xfff0)throw new Error('Choose a RAM address from 0000 to FFF0.');
  const pc=raw[3];
  return {reason,atInstruction:raw[2]===1,pc,a:raw[4],x:raw[5],y:raw[6],sp:raw[7],flags:raw[8],address,
   bytes:Array.from({length:16},(_,index)=>e.peek(address+index)),
   fetchBytes:pc>=0x0800&&pc<0xa000?Array.from({length:Math.min(24,0xa000-pc)},(_,i)=>e.peek(pc+i)):null,
   opcode:Array.from({length:Math.min(3,0x10000-pc)},(_,index)=>e.peek(pc+index))};
 }
 function frame(points,address){
  const consumed=run(left,points,skip?1:0);
  skip=false;
  const ended=remaining(consumed),hit=raw[1]===1;
  if(hit)skip=true;
  safe=hit&&raw[2]===1;
  if(!ended&&!hit)throw new Error('C64 debug clock stopped before a frame without a breakpoint.');
  return {sample:hit?sample('breakpoint',address):null,ended};
 }
 function afterFrame(){e.debug_audio_begin();}
 function command(mode,address){
  if(mode==='inspect')return sample('inspect',address);
  if(!['pause','step'].includes(mode))throw new Error('Unknown C64 debug command.');
  const ticks=run(INSTRUCTION_LIMIT,[],mode==='pause'?3:2);
  if(remaining(ticks))afterFrame();
  const completed=mode==='pause'?raw[1]===1:raw[1]===2&&raw[9]===1;
  skip=raw[2]===1;
  safe=completed&&raw[2]===1;
  return sample(completed?mode:'unavailable',address);
 }
 return {frame,afterFrame,command,capture,restore,get safe(){return safe;},get frames(){return frames;}};
}
