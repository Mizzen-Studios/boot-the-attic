/** Click-only input for level-sampled native machines. Frame delivery is a
 * runtime opportunity to sample, not proof that arbitrary guest code used input.
 * DOS instead queues make/break scancodes; its change-driven video is not an ack.
 */
export function createNativeTapController({getSession,press,release,onUnconfirmed=()=>{},
  setTimer=setTimeout,clearTimer=clearTimeout,timeoutMs=5000}={}) {
  const taps=new Map();
  const notify=(fn,value)=>{try{fn(value);}catch{/* Presentation cannot retain a native key. */}};
  const same=(tap,session)=>session?.runtime===tap.runtime&&session.epoch===tap.epoch&&session.state==='running';
  const frameNumber=session=>Number.isSafeInteger(session?.frames)&&session.frames>=0?session.frames:null;
  function cancel(owner){
    const tap=taps.get(owner);if(!tap)return;
    taps.delete(owner);if(tap.timer!==null)clearTimer(tap.timer);
    release(tap.code,tap.keyOwner);notify(tap.onState,false);
  }
  function cancelAll(){for(const owner of [...taps.keys()])cancel(owner);}
  function activate(code,owner,onState=()=>{}){
    const session=getSession();if(!session?.runtime||session.state!=='running')return false;
    const previous=taps.get(owner);
    if(previous){
      if(same(previous,session)&&previous.code===code){
        // Coalesce clicks that arrive before delivery. Keep the original safety
        // deadline so repeated activation can never extend a stalled hold forever.
        previous.lastFrame=frameNumber(session);previous.deliveries=0;return true;
      }
      cancel(owner);
    }
    const keyOwner={owner,kind:'native-tap'};
    if(!press(code,keyOwner))return false;
    if(session.machineId==='dos'){
      // PS/2 make/break edges are queued in order even without a new video frame.
      notify(onState,true);release(code,keyOwner);notify(onState,false);return true;
    }
    const tap={code,keyOwner,onState,runtime:session.runtime,epoch:session.epoch,lastFrame:frameNumber(session),deliveries:0,timer:null};
    taps.set(owner,tap);
    tap.timer=setTimer(()=>{
      if(taps.get(owner)!==tap)return;
      const current=same(tap,getSession());cancel(owner);
      if(current)onUnconfirmed();
    },timeoutMs);
    notify(onState,true);return true;
  }
  function frame(){
    const session=getSession(),number=frameNumber(session);
    for(const [owner,tap] of [...taps]){
      if(!same(tap,session)){cancel(owner);continue;}
      // C64 redraws can repeat the same frame. Ignore those and unnumbered data.
      if(number===null||tap.lastFrame===null||number<=tap.lastFrame)continue;
      tap.lastFrame=number;
      // Worker lanes allow one old frame in flight before the key message.
      // The next advancing delivery therefore follows a post-key frame request.
      if(++tap.deliveries>=2)cancel(owner);
    }
  }
  return {activate,frame,cancel,cancelAll};
}

/** Prevent a keyboard-generated synthetic click from adding a second tap.
 * preventDefault remains primary; this task-scoped guard also covers AT stacks
 * that dispatch both keyboard events and a semantic click for one activation.
 */
export function createNativeClickGuard({setTimer=setTimeout,clearTimer=clearTimeout}={}) {
  let keyboard=false,timer=null;
  const clear=()=>{if(timer!==null)clearTimer(timer);timer=null;keyboard=false;};
  return {
    down(){if(timer!==null)clearTimer(timer);timer=null;keyboard=true;},
    up(){if(timer!==null)clearTimer(timer);timer=setTimer(clear,0);},
    accepts(event){if(event.detail!==0)return false;if(keyboard){clear();return false;}return true;},
    clear,
  };
}
