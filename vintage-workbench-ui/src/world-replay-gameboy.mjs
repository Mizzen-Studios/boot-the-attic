import {validateGameBoyROM} from './emulators/browser-gameboy.js';

const directions={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'};
/** Dedicated replay core: no canvas, animation timer or live Game Boy state. */
export async function createGameBoyReplayCore(program,{factory,wasmBinary}={}){
 validateGameBoyROM(program);
 const url=new URL('./vendor/binjgb/binjgb.js',import.meta.url);
 if(!factory){
   if(typeof globalThis.importScripts!=='function')throw Error('Game Boy replay requires a classic Worker.');
   if(typeof globalThis.Binjgb!=='function')globalThis.importScripts(url.href);
   factory=globalThis.Binjgb;
 }
 if(!wasmBinary){
  const response=await fetch(new URL('./binjgb.wasm',url));
  if(!response.ok)throw Error('Game Boy replay runtime could not load.');
  wasmBinary=await response.arrayBuffer();
 }
 const m=await factory({wasmBinary});
 let rom=0,emulator=0,joypad=0;
 const dispose=()=>{
  if(emulator){m._emulator_delete(emulator);emulator=0;}
  if(joypad){m._joypad_delete(joypad);joypad=0;}
  if(rom){m._free(rom);rom=0;}
 };
 try{
  rom=m._malloc(program.length);if(!rom)throw Error('Could not allocate the Game Boy cartridge.');
  m.HEAPU8.set(program,rom);
  emulator=m._emulator_new_simple(rom,program.length,48000,4096,2);joypad=m._joypad_new();
  if(!emulator||!joypad)throw Error('Could not start the Game Boy replay.');
  m._emulator_set_default_joypad_callback(emulator,joypad);
 }catch(error){dispose();throw error;}
 return {frame(){
   const tick=m._emulator_get_ticks_f64(emulator)+70224;
   for(let i=0;i<128;i++){
    const event=m._emulator_run_until_f64(emulator,tick);
    if(event&16)throw Error('Invalid Game Boy replay instruction.');
    if(event&4)return;
   }
   throw Error('Game Boy replay exceeded its frame event budget.');
 },key(code,down){m['_set_joyp_'+directions[code]](emulator,down?1:0);},
 inspect(address,length){return {ram:Uint8Array.from({length},(_,i)=>m._emulator_read_mem(emulator,address+i))};},dispose};
}
