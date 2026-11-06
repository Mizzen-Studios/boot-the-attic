/* Browser-only DOSBox adapter. Application glue, not an emulator simulation.
 * Vendored emulators 8.3.6: GPL-2.0, see vendor/js-dos/README.md and LICENSE.txt.
 * The owned Worker runs the genuine DOSBox WASM CPU. No server runtime routes.
 */
export const DOS_RUNTIME_VERSION = '8.3.6';
export const DOS_RUNTIME_BUILD = '8.3.6 (e53399960a9c5c4b9d26d6b757dccbf1)';
export const DOS_KEY_CODES = Object.freeze({
  ...Object.fromEntries(Array.from({length:26},(_,i)=>['Key'+String.fromCharCode(65+i),65+i])),
  ...Object.fromEntries(Array.from({length:10},(_,i)=>['Digit'+i,48+i])),
  ...Object.fromEntries(Array.from({length:12},(_,i)=>['F'+(i+1),290+i])),
  ...Object.fromEntries(Array.from({length:10},(_,i)=>['Numpad'+i,320+i])),
  Escape:256, Enter:257, Tab:258, Backspace:259, Space:32,
  Insert:260, Delete:261, ArrowRight:262, ArrowLeft:263, ArrowDown:264, ArrowUp:265,
  PageUp:266, PageDown:267, Home:268, End:269, CapsLock:280, ScrollLock:281,
  NumLock:282, PrintScreen:283, Pause:284, ShiftLeft:340, ShiftRight:344,
  ControlLeft:341, ControlRight:345, AltLeft:342, AltRight:346,
  Backquote:96, Minus:45, Equal:61, Backslash:92, BracketLeft:91, BracketRight:93,
  Semicolon:59, Quote:39, Period:46, Comma:44, Slash:47,
  NumpadDecimal:330, NumpadDivide:331, NumpadMultiply:332, NumpadSubtract:333,
  NumpadAdd:334, NumpadEnter:335, IntlBackslash:348,
});
export function createDosConfig(filename = 'PROGRAM.COM') {
  if (!/^[A-Z0-9_]{1,8}\.COM$/.test(filename)) throw new Error('Use an 8.3 DOS .COM filename.');
  return `[sdl]\nautolock=false\n[dosbox]\nmachine=svga_s3\nmemsize=16\n[render]\nframeskip=0\naspect=false\nscaler=none\n[cpu]\ncore=normal\ncputype=auto\ncycles=3000\n[mixer]\nnosound=true\n[sblaster]\nsbtype=none\n[dos]\nkeyboardlayout=none\nxms=true\nems=true\numb=true\n[ipx]\nipx=false\n[autoexec]\n@echo off\nmount c .\nc:\ncls\n${filename}\n`;
}
const cancelled = () => Object.assign(new Error('DOS startup was cancelled.'), {name:'AbortError'});
const defaultLoad = async () => {
  await import('../vendor/js-dos/emulators.js');
  return globalThis.emulators;
};

/** onFrame receives an owned reusable canvas, valid synchronously until next frame.
 * Dependencies may be replaced by tests; production defaults require a browser.
 * `key` takes KeyboardEvent.code, not browser keyCode or a Unicode character.
 */
export function createBrowserDosAdapter({onFrame=()=>{}, onStatus=()=>{}, onOutput=()=>{},
  loadEmulators=defaultLoad, createWorker=url=>new Worker(url),
  createCanvas=()=>document.createElement('canvas'), startupTimeoutMs=20000,
  workerUrl=new URL('../vendor/js-dos/wdosbox.js', import.meta.url)}={}) {
  let state='idle', error=null, generation=0, worker=null, ci=null, disposed=false;
  let width=0, height=0, frames=0, canvas=null, context=null, image=null, rejectStart=null, timer=null;
  const held=new Set();
  const status=()=>({state,error,frames,width,height,runtime:'DOSBox WASM',version:DOS_RUNTIME_VERSION,location:'browser-worker'});
  // Consumer failures must not break emulator teardown or corrupt its lifecycle.
  const notify=(fn,...args)=>{try{fn(...args);}catch(e){console.error('DOS adapter consumer:',e);}};
  function setState(next, detail=null){state=next;error=detail;notify(onStatus,status());}
  function terminate(){if(worker){worker.terminate();worker=null;}ci=null;clearTimeout(timer);timer=null;}
  function fail(reason, run){
    if(run!==generation || disposed) return;
    generation++;held.clear();terminate();setState('error',reason.message||String(reason));
    rejectStart?.(reason);rejectStart=null;
  }
  function dimensions(w,h) {
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>2048||h>2048) throw new Error('Invalid DOS framebuffer size.');
    if(width===w && height===h && image) return;
    width=w;height=h;
    if(!canvas){canvas=createCanvas();context=canvas.getContext('2d',{alpha:false});}
    if(!context)throw new Error('A 2D canvas is required for the DOS framebuffer.');
    canvas.width=w;canvas.height=h;image=context.createImageData(w,h);
  }
  function frame(rgb,rgba,run) {
    if(run!==generation || !ci || !['running','paused'].includes(state))return;
    try {
      dimensions(ci.width(),ci.height());
      const pixels=rgb||rgba, stride=rgb?3:4;
      if(!pixels||pixels.length!==width*height*stride)throw new Error('Incomplete DOS framebuffer.');
      for(let s=0,t=0;t<image.data.length;s+=stride,t+=4){
        image.data[t]=pixels[s];image.data[t+1]=pixels[s+1];image.data[t+2]=pixels[s+2];image.data[t+3]=255;
      }
      context.putImageData(image,0,0);frames++;notify(onFrame,canvas);
      if(frames===1)notify(onStatus,status());
    }catch(e){fail(e,run);}
  }
  function releaseKeys(){for(const code of held)ci?.sendKeyEvent(DOS_KEY_CODES[code],false);held.clear();}
  async function start({program, filename='PROGRAM.COM'}={}) {
    if(disposed)throw new Error('DOS adapter has been disposed.');
    if(['loading','running','paused','stopping'].includes(state))throw new Error('Stop the current DOS session before starting another.');
    if(!(program instanceof Uint8Array)||program.length<1||program.length>65280)throw new Error('A DOS .COM program must contain 1–65,280 bytes.');
    const config=createDosConfig(filename), bytes=program.slice(),run=++generation;
    width=height=frames=0;image=null;setState('loading');
    let abort;
    const aborted=new Promise((_,reject)=>{abort=reject;rejectStart=reject;});
    const boot=(async()=>{
      const emulators=await loadEmulators();
      if(run!==generation)throw cancelled();
      if(!emulators||emulators.version!==DOS_RUNTIME_BUILD||typeof emulators.backend!=='function')throw new Error('Pinned DOS runtime is missing or has the wrong version.');
      const sessionId='second-life-dos-'+run+'-'+Date.now();
      worker=createWorker(workerUrl);
      const ownWorker=worker;
      let handler=null;
      const queued=[];
      const transport={sessionId,
        sendMessageToServer(name,props,transfer){if(run===generation&&worker===ownWorker)ownWorker.postMessage({name,props},transfer||[]);},
        initMessageHandler(next){handler=next;for(const m of queued)handler(m.name,m.props);queued.length=0;},
        exit(){
          if(run!==generation)return;
          held.clear();terminate();
          if(state==='loading'){fail(new Error('DOS exited during startup.'),run);}
          else if(state!=='error')setState('idle');
        }
      };
      ownWorker.onmessage=({data})=>{
        if(run!==generation||worker!==ownWorker||!data?.name)return;
        if(handler)handler(data.name,data.props);else queued.push(data);
      };
      ownWorker.onerror=event=>{event.preventDefault?.();fail(new Error(event.message||'DOS worker failed to load.'),run);};
      ownWorker.onmessageerror=()=>fail(new Error('DOS worker message could not be decoded.'),run);
      // backend attaches the protocol handler before the native worker is booted.
      const ready=emulators.backend([{path:filename,contents:bytes},config],transport);
      ownWorker.postMessage({name:'wc-install',props:{sessionId}});
      const instance=await ready;
      if(run!==generation || state!=='loading'){ownWorker.terminate();throw cancelled();}
      ci=instance;ci.mute();
      const events=ci.events();
      events.onStdout(text=>{if(run===generation)notify(onOutput,String(text));});
      events.onFrame((rgb,rgba)=>frame(rgb,rgba,run));
      events.onMessage((type,...args)=>{if(type==='error'&&run===generation){const detail=args.join(' ');if(detail.startsWith('[panic]'))fail(new Error(detail),run);else notify(onOutput,'[DOS diagnostic] '+detail+'\n');}});
      if(run!==generation||state!=='loading')throw new Error(error||'DOS failed during startup.');
      setState('running');
      // A static screen may have rendered before listeners were attached.
      if(ci.width()>0&&ci.height()>0){
        const initial=await ci.screenshot();
        if(run===generation&&frames===0)frame(null,initial.data,run);
      }
    })();
    timer=setTimeout(()=>fail(new Error('DOS startup timed out. Check the local JS/WASM files and Worker support.'),run),startupTimeoutMs);
    try{await Promise.race([boot,aborted]);}
    catch(e){if(run===generation&&state!=='error')fail(e,run);throw e;}
    finally{if(run===generation){clearTimeout(timer);timer=null;if(rejectStart===abort)rejectStart=null;}}
  }
  function key(code,down){
    if(state!=='running'||!ci||!Object.hasOwn(DOS_KEY_CODES,code))return false;
    if(!!down===held.has(code))return true;
    ci.sendKeyEvent(DOS_KEY_CODES[code],!!down);
    if(down)held.add(code);else held.delete(code);
    return true;
  }
  function pause(paused){
    if(!ci||!['running','paused'].includes(state))return;
    releaseKeys();
    if(paused){ci.pause();setState('paused');}else{ci.resume();setState('running');}
  }
  async function stop(){
    if(state==='idle'&&!worker&&!rejectStart)return;
    setState('stopping');releaseKeys();generation++;
    rejectStart?.(cancelled());rejectStart=null;terminate();setState('idle');
  }
  async function dispose(){if(disposed)return;await stop();disposed=true;canvas=context=image=null;}
  return {start,pause,key,stop,dispose,releaseKeys,get status(){return status();}};
}
