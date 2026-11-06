import {V86} from '../vendor/v86/libv86.mjs';
import {createFat12,readFat12} from './dos-fat12.js';
import {createVgaScreen} from './v86-screen.js';
let emulator=null,disk=null,interval=null,started=false,guestReady=false,frameInFlight=false;
const send=(type,data={})=>postMessage({type,...data},type==='frame'?[data.rgba.buffer]:[]);
function fail(error){clearInterval(interval);emulator?.stop();send('error',{message:error.message||String(error)});}
async function boot({files,assets,render=true}){
 if(started)throw Error('Worker already booted.');started=true;
 disk=createFat12(assets.boot,[{name:'KERNEL.SYS',contents:assets.kernel},{name:'COMMAND.COM',contents:assets.command},...files]);
 emulator=new V86({wasm_fn:async env=>{try{return(await WebAssembly.instantiate(assets.wasm,env)).instance.exports;}catch(e){if(!(e instanceof WebAssembly.CompileError)||!assets.fallback)throw e;return(await WebAssembly.instantiate(assets.fallback,env)).instance.exports;}},
 bios:{buffer:assets.bios.buffer},vga_bios:{buffer:assets.vgabios.buffer},fda:{buffer:disk.buffer},memory_size:32*1024*1024,vga_memory_size:4*1024*1024,autostart:false,disable_keyboard:true,disable_mouse:true,disable_speaker:true,network_relay_url:undefined});
 emulator.add_listener('emulator-loaded',()=>{
  try{const vga=emulator.v86.cpu.devices.vga;
   const setGraphical=vga.set_size_graphical.bind(vga);vga.set_size_graphical=(w,h,vw,vh,bpp)=>{if([w,h,vw,vh].some(n=>!Number.isInteger(n)||n<0||n>2048)||Math.max(1,vw)*Math.max(1,vh)>4194304)throw Error('Guest VGA geometry exceeds prototype limits.');return setGraphical(w,h,vw,vh,bpp);};
   if(render){const screen=createVgaScreen(frame=>{frameInFlight=true;send('frame',frame);},text=>send('text',{text}));emulator.screen_adapter=screen;vga.screen=screen;vga.set_size_text(vga.max_cols||80,vga.max_rows||25);vga.set_font_bitmap(true);vga.complete_redraw();interval=setInterval(()=>{try{if(!guestReady&&readFat12(disk).get('SLREADY.OK')?.size){guestReady=true;send('ready');screen.continue();}vga.screen_fill_buffer();if(!frameInFlight)screen.render();}catch(e){fail(e);}},50);}
   if(!render)send('ready');emulator.run();
  }catch(error){fail(error);}
 });
}
self.onmessage=async({data})=>{try{
 switch(data.type){case 'boot':await boot(data);break;case 'frame-ack':frameInFlight=false;break;case 'key':await emulator?.keyboard_send_scancodes(data.codes);break;case 'pause':if(data.paused)await emulator?.stop();else emulator?.run();break;
 case 'files':{const files=readFat12(disk);send('response',{id:data.id,result:[...files.values()].map(({name,size})=>({name,size}))});break;}
 case 'read':{const entry=readFat12(disk).get(data.name);if(!entry)throw Error('Missing DOS file: '+data.name);send('response',{id:data.id,result:entry.read(data.max)});break;}
 default:throw Error('Unknown v86 worker command.');}
 }catch(error){if(data.id)send('response',{id:data.id,error:error.message});else fail(error);}};
self.addEventListener?.('unhandledrejection',event=>{event.preventDefault();fail(event.reason);});
