// Browser-owned v86 PC + FreeDOS guest; no backend or js-dos wrapper.
import {createDosSession,abortError,DOS_RUNTIME_VERSION,DOS_RUNTIME_BUILD} from './v86-dos-session.js';
export {DOS_RUNTIME_VERSION,DOS_RUNTIME_BUILD};
export const DOS_KEY_CODES=Object.freeze({
 Escape:1,Digit1:2,Digit2:3,Digit3:4,Digit4:5,Digit5:6,Digit6:7,Digit7:8,Digit8:9,Digit9:10,Digit0:11,Minus:12,Equal:13,Backspace:14,Tab:15,
 KeyQ:16,KeyW:17,KeyE:18,KeyR:19,KeyT:20,KeyY:21,KeyU:22,KeyI:23,KeyO:24,KeyP:25,BracketLeft:26,BracketRight:27,Enter:28,ControlLeft:29,
 KeyA:30,KeyS:31,KeyD:32,KeyF:33,KeyG:34,KeyH:35,KeyJ:36,KeyK:37,KeyL:38,Semicolon:39,Quote:40,Backquote:41,ShiftLeft:42,Backslash:43,
 KeyZ:44,KeyX:45,KeyC:46,KeyV:47,KeyB:48,KeyN:49,KeyM:50,Comma:51,Period:52,Slash:53,ShiftRight:54,NumpadMultiply:55,AltLeft:56,Space:57,CapsLock:58,
 F1:59,F2:60,F3:61,F4:62,F5:63,F6:64,F7:65,F8:66,F9:67,F10:68,NumLock:69,ScrollLock:70,Numpad7:71,Numpad8:72,Numpad9:73,NumpadSubtract:74,Numpad4:75,Numpad5:76,Numpad6:77,NumpadAdd:78,Numpad1:79,Numpad2:80,Numpad3:81,Numpad0:82,NumpadDecimal:83,IntlBackslash:86,F11:87,F12:88,
 NumpadEnter:0x11C,ControlRight:0x11D,NumpadDivide:0x135,AltRight:0x138,Home:0x147,ArrowUp:0x148,PageUp:0x149,ArrowLeft:0x14B,ArrowRight:0x14D,End:0x14F,ArrowDown:0x150,PageDown:0x151,Insert:0x152,Delete:0x153,PrintScreen:0x137,Pause:0x245});
export const DOS_CONFIG='DOS=LOW\r\nFILES=20\r\nBUFFERS=8\r\nSHELL=A:\\COMMAND.COM A:\\ /P /E:512\r\n';
export function createDosConfig(filename='PROGRAM.COM'){if(!/^[A-Z0-9_]{1,8}\.COM$/.test(filename))throw Error('Use an 8.3 DOS .COM filename.');return '@echo off\r\necho READY>SLREADY.OK\r\ncls\r\n'+filename+'\r\n';}
const textFile=(name,text)=>({name,contents:new TextEncoder().encode(text)});
function scancodes(code,down){if(code===0x245)return down?[0xE1,0x1D,0x45,0xE1,0x9D,0xC5]:[];if(code===0x137)return down?[0xE0,0x2A,0xE0,0x37]:[0xE0,0xB7,0xE0,0xAA];const byte=(code&255)|(down?0:128);return code&256?[0xE0,byte]:[byte];}
export function createBrowserDosAdapter({onFrame=()=>{},onStatus=()=>{},onOutput=()=>{},createCanvas=()=>document.createElement('canvas'),startupTimeoutMs=20000,...dependencies}={}){
 let state='idle',error=null,run=0,disposed=false,session=null,frames=0,width=0,height=0,canvas=null,context=null,image=null,rejectStart=null,timer=null;const held=new Set();
 const status=()=>({state,error,frames,width,height,runtime:'v86 + FreeDOS',version:DOS_RUNTIME_VERSION,location:'browser-worker'});
 const notify=(fn,...args)=>{try{fn(...args);}catch(e){console.error('DOS consumer:',e);}};
 const setState=(next,detail=null)=>{state=next;error=detail;notify(onStatus,status());};
 function terminate(){clearTimeout(timer);timer=null;session?.terminate();session=null;held.clear();}
 function fail(e,g){if(g!==run||disposed)return;run++;const reject=rejectStart;rejectStart=null;terminate();reject?.(e);setState('error',e.message||String(e));}
 async function start({program,filename='PROGRAM.COM'}={}){
  if(disposed)throw Error('DOS adapter has been disposed.');if(['loading','running','paused','stopping'].includes(state))throw Error('Stop the current DOS session before starting another.');
  if(!(program instanceof Uint8Array)||program.length<1||program.length>65280)throw Error('A DOS .COM program must contain 1–65,280 bytes.');
  const batch=createDosConfig(filename),g=++run;frames=width=height=0;image=null;setState('loading');if(g!==run||disposed)throw abortError();
  const aborted=new Promise((_,reject)=>{rejectStart=reject;});
  const own=createDosSession({...dependencies,onError:e=>fail(e,g),onText:text=>{if(g===run)notify(onOutput,'[VGA text screen]\n'+text+'\n');},onFrame:frame=>{
   if(g!==run||!['running','paused'].includes(state))return;
   try{const {width:w,height:h,rgba}=frame;if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>2048||h>2048||!(rgba instanceof Uint8ClampedArray)||rgba.length!==w*h*4)throw Error('Invalid DOS framebuffer.');
    if(!canvas){canvas=createCanvas();context=canvas.getContext('2d',{alpha:false});}if(!context)throw Error('A 2D canvas is required for the DOS framebuffer.');
    if(w!==width||h!==height||!image){width=w;height=h;canvas.width=w;canvas.height=h;image=context.createImageData(w,h);}image.data.set(rgba);context.putImageData(image,0,0);frames++;notify(onFrame,canvas);if(frames===1)notify(onStatus,status());
   }catch(e){fail(e,g);}
  }});session=own;
  timer=setTimeout(()=>fail(Error('DOS startup timed out. Check local runtime assets and Worker support.'),g),startupTimeoutMs);
  try{await Promise.race([own.boot([textFile('FDCONFIG.SYS',DOS_CONFIG),textFile('AUTOEXEC.BAT',batch),{name:filename,contents:program.slice()}]),aborted]);if(g!==run)throw abortError();setState('running');}
  catch(e){if(g===run)fail(e,g);throw e;}finally{if(g===run){clearTimeout(timer);timer=null;rejectStart=null;}}
 }
 function releaseKeys(){for(const code of held)session?.key(scancodes(DOS_KEY_CODES[code],false));held.clear();}
 function key(code,down){if(state!=='running'||!session||!Object.hasOwn(DOS_KEY_CODES,code))return false;if(!!down===held.has(code))return true;session.key(scancodes(DOS_KEY_CODES[code],!!down));if(down)held.add(code);else held.delete(code);return true;}
 function pause(paused){if(!session||!['running','paused'].includes(state))return;releaseKeys();session.pause(!!paused);setState(paused?'paused':'running');}
 async function stop(){if(state==='idle'&&!session)return;setState('stopping');releaseKeys();run++;rejectStart?.(abortError());rejectStart=null;terminate();setState('idle');}
 async function dispose(){if(disposed)return;disposed=true;await stop();canvas=context=image=null;}
 return{start,key,pause,releaseKeys,stop,dispose,get status(){return status();}};
}
