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
  self.postMessage({type:'debug',debug:{pc,a,x,y,sp,flags,address:start,memory:[...memory],
    instruction:[...instruction],fetchBytes:pc>=0x2000&&pc<0xc000?[...module.HEAPU8.slice(pointers.ram+pc,pointers.ram+Math.min(pc+24,0xc000))]:null,reason,atInstruction:true}});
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
      const reason=entering?'entry':instructionReasons[registers.reason];
      entering=false;stop={registers,reason,resolve};control();sample();
    });
    control();
    self.postMessage({type:'ready',disk:null});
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
    if(msg.mode!=='resume'&&msg.mode!=='step')throw new Error('Unsupported Atari800 debugger command.');
    const {resolve}=stop;stop=null;resolve(Number(msg.mode==='step'));
  }else if(msg?.type==='debugBreakpoints'){
    if(!Array.isArray(msg.addresses)||msg.addresses.length>32||!msg.addresses.every(uint16))throw new Error('Invalid Atari800 breakpoints.');
    breakpoints=[...new Set(msg.addresses)];control();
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
