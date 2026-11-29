// Narrow WASI Preview 1 host for the opt-in binjgb reactor. No directories,
// environment, network, host filesystem or process operations are exposed.
const SIDE_CAR = new URL('../vendor/binjgb/binjgb-debug.wasm', import.meta.url);
export async function createGameBoyDebugModule({readAsset=async url=>{
 const response=await fetch(url);
 if(!response.ok)throw new Error('Game Boy debug core could not be loaded.');
 return response.arrayBuffer();
}}={}){
 let memory;
 const view=()=>new DataView(memory.buffer);
 const fdOk=fd=>fd===1||fd===2;
 const wasi={
  clock_time_get(id,_precision,out){
   if(id!==0&&id!==1)return 28;
   view().setBigUint64(out,BigInt(id===0?Date.now():Math.floor(performance.now()))*1000000n,true);return 0;
  },
  fd_fdstat_get(fd,out){if(!fdOk(fd))return 8;const bytes=new Uint8Array(memory.buffer,out,24);bytes.fill(0);bytes[0]=2;return 0;},
  fd_write(fd,iovs,count,out){
   if(!fdOk(fd)||count>64)return 8;
   const data=view();let written=0;
   for(let i=0;i<count;i++){
    const address=data.getUint32(iovs+i*8,true),size=data.getUint32(iovs+i*8+4,true);
    if(address+size>memory.buffer.byteLength||written+size>65536)return 28;written+=size;
   }
   data.setUint32(out,written,true);return 0;
  },
  fd_close(){return 8;},
  fd_seek(){return 70;},
  proc_exit(){throw new Error('Game Boy debug core stopped.');},
 };
 const {instance:{exports:e}}=await WebAssembly.instantiate(await readAsset(SIDE_CAR),{wasi_snapshot_preview1:wasi});
 memory=e.memory;e._initialize();
 // ABI v1 is the original debugger; v2 adds opaque same-run checkpoints and must export all three calls.
 const abi=e.attic_debug_abi();
 if(abi!==1&&abi!==2)throw new Error('Unsupported Game Boy debugger build.');
 if(abi===2&&!['size','write','read'].every(name=>typeof e['attic_debug_checkpoint_'+name]==='function'))
  throw new Error('Unsupported Game Boy debugger build.');
 return {get HEAPU8(){return new Uint8Array(memory.buffer);},
  ...Object.fromEntries(Object.entries(e).map(([name,value])=>['_'+name,value]))};
}
