// Mature Atari8007.2.1 machine wrapper. The GPL-2.0-or-later WASM module and
// permitted Altirra firmware are separately pinned with corresponding source.
import createAtari800Module from '../vendor/atari800/atari800.mjs';
import {ATARI800_MACHINE_KEYS,ATARI800_MAX_ATR_BYTES,parseAtari800Media} from './atari800-media.mjs';

const WIDTH=384,HEIGHT=240,SAMPLE_RATE=44100;
const asciiCodes={Space:32,Enter:10,Backspace:8,Tab:9,Backquote:27,Minus:45,Equal:61,
  BracketLeft:91,BracketRight:93,Backslash:92,Semicolon:59,Quote:39,Comma:44,Period:46,Slash:47};
const shifted={'1':33,'2':64,'3':35,'4':36,'5':37,'6':94,'7':38,'8':42,'9':40,'0':41,
  '-':95,'=':43,'[':123,']':125,'\\':124,';':58,"'":34,',':60,'.':62,'/':63};
const rawCodes={ArrowUp:0x8e,ArrowDown:0x8f,ArrowLeft:0x86,ArrowRight:0x87,CapsLock:0x3c,Insert:0xb7,Delete:0xb4};
const modifiers=new Set(['ShiftLeft','ShiftRight','ControlLeft','ControlRight']);
const joystickBits={ArrowUp:1,ArrowDown:2,ArrowLeft:4,ArrowRight:8,Space:16};
const modes=new Set(['joystick','keyboard']);

export async function createAtari800Machine(program,{filename='PROGRAM.XEX',inputMode='joystick',diskWritable=false,basicEnabled=false,wasmBinary,moduleFactory=createAtari800Module,debug=false,readOnlyDisk}={}) {
  if(typeof diskWritable!=='boolean'||typeof basicEnabled!=='boolean')throw new TypeError('Atari800 disk options must be booleans.');
  if(!modes.has(inputMode))throw new Error('Atari800 input mode must be joystick or keyboard.');
  const media=program===undefined?null:parseAtari800Media(program,{format:filename?.split('.').at(-1).toLowerCase()||'xex'});
  if(debug&&media?.format!=='xex')throw new Error('Atari800 source debugging requires an XEX.');
  // Optional private D1 for the source debugger only. It is mounted boot=0 and writable=0, so the XEX stays the
  // program that runs and the guest can read the disk but never change it. parseAtari800Media returns an owned copy.
  let readOnly=null;
  if(readOnlyDisk!==undefined) {
    if(!debug||media?.format!=='xex')throw new Error('Atari800 read-only D1 needs a source-debug XEX launch.');
    if(diskWritable||basicEnabled)throw new Error('Atari800 read-only D1 cannot be combined with a writable disk or BASIC.');
    readOnly=parseAtari800Media(readOnlyDisk,{format:'atr'});
  }
  const module=await moduleFactory({...(wasmBinary?{wasmBinary}:{}),print:()=>{},printErr:()=>{}});
  if(readOnly&&!['_a8_load_xex','_a8_mount_atr','_a8_disk_size','_a8_disk_copy','_a8_disk_writable','_malloc','_free'].every(name=>typeof module[name]==='function'))
    throw new Error('This Atari800 debug runtime cannot mount a read-only D1 ATR.');
  let disposed=false,frames=0,startupFrames=0,mode=inputMode,debugFramesStarted=false,verifiedDisk=null;
  const held=new Set();
  // Play state: one opaque identity, one native slot. Old cores lack the exports.
  const stateExports=['_a8_state_available','_a8_save_state','_a8_restore_state','_a8_clear_state'].every(name=>typeof module[name]==='function');
  let playState=null;
  const invalidatePlayState=()=>{playState=null;if(stateExports){try{module._a8_clear_state();}catch{/* Disposal and reset must still proceed. */}}};
  // The wrapper only checks structure (not disposed, not debug, callback exports
  // present). Native _a8_state_available() decides semantic eligibility (XEX, ATR
  // or post-start mount, 180-frame readiness, BASIC off, kernel version) and is
  // independent of transient serial busy. Native refusals reach the caller unhidden.
  const structurallyEligible=()=>!disposed&&!debug&&stateExports;
  const nativeEligible=()=>{try{return module._a8_state_available()===1;}catch{return false;}};
  const playStateEligible=()=>structurallyEligible()&&nativeEligible();
  // coreCode is the native integer. playSlotRetained tells the Worker whether
  // the previous slot/handle is still valid after this failure.
  const playFailure=(operation,coreCode,playSlotRetained)=>Object.assign(
    new Error(`Atari800 play state ${operation} failed (core code ${coreCode}).`),{coreCode,playSlotRetained});
  const alive=()=>{if(disposed)throw new Error('Atari800 machine was disposed.');};
  const check=(value,operation)=>{if(value===105)throw new Error('Atari800 could not restore the previous D1 mount. Its disk bytes remain available: save or export them before restarting.');if(value!==0)throw new Error(`Atari800 ${operation} failed (core code ${value}).`);};
  const step=()=>check(module._a8_frame(),'frame execution');
  const range=(pointer,length)=>{
    if(!Number.isSafeInteger(pointer)||pointer<0||!Number.isSafeInteger(length)||length<0||pointer+length>module.HEAPU8.length)throw new Error('Invalid Atari800 WASM memory range.');
    return pointer;
  };
  const diskInfo=()=>{
    alive();
    // A debug frame can stay suspended inside WASM after it starts, so no disk export may run then.
    if(debug&&debugFramesStarted)throw new Error('Atari800 debugger frames may be suspended; disk exports are unavailable.');
    const size=module._a8_disk_size();
    if(size<0)throw new Error(`Atari800 disk snapshot failed (core code ${-size}).`);
    if(!size)return null;
    if(!Number.isSafeInteger(size)||size<16||size>ATARI800_MAX_ATR_BYTES)throw new Error('Invalid Atari800 mounted disk size.');
    const writable=module._a8_disk_writable();
    if(writable!==0&&writable!==1)throw new Error('Invalid Atari800 disk write state.');
    return {byteLength:size,writable:!!writable};
  };
  const captureDisk=()=>{
    const info=diskInfo();if(!info)return null;
    const pointer=module._malloc(info.byteLength);
    if(!pointer)throw new Error('Atari800 could not allocate disk snapshot memory.');
    try {
      range(pointer,info.byteLength);
      const length=module._a8_disk_copy(pointer,info.byteLength);
      if(length!==info.byteLength)throw new Error(`Atari800 disk snapshot failed (core code ${length}).`);
      const bytes=module.HEAPU8.slice(pointer,pointer+length);
      // Recovery/export must preserve self-formatted or damaged media even if
      // it no longer satisfies the stricter import/storage geometry contract.
      return {...info,bytes};
    }finally{module._free(pointer);}
  };
  // Sequence for a read-only D1 launch, all before the first frame: init, mount ATR (boot=0 returns before native code
  // touches BINLOAD or resets the CPU), load XEX (arms BINLOAD; its boot-sector read is served by the loader), then
  // compare the mounted bytes with the original. A mismatch aborts the start.
  const mountReadOnly=()=>{
    const pointer=module._malloc(readOnly.bytes.length);
    if(!pointer)throw new Error('Atari800 could not allocate read-only disk memory.');
    try {module.HEAPU8.set(readOnly.bytes,range(pointer,readOnly.bytes.length));check(module._a8_mount_atr(pointer,readOnly.bytes.length,0,0,0),'read-only ATR mount');}
    finally {module._free(pointer);}
  };
  const verifyReadOnly=()=>{
    const disk=captureDisk(),want=readOnly.bytes;
    if(!disk||disk.writable!==false||disk.byteLength!==want.length||disk.bytes.length!==want.length)
      throw new Error('Atari800 read-only D1 is not mounted read-only with the exact ATR length.');
    for(let i=0;i<want.length;i++)if(disk.bytes[i]!==want[i])throw new Error(`Atari800 read-only D1 differs from the original ATR at byte ${i}.`);
    verifiedDisk=Object.freeze({byteLength:want.length,writable:false});
  };
  try {
    check(module._a8_init(SAMPLE_RATE),'initialization');
    if(media?.format==='atr') {
      const pointer=module._malloc(media.bytes.length);
      if(!pointer)throw new Error('Atari800 could not allocate disk-image memory.');
      try {module.HEAPU8.set(media.bytes,range(pointer,media.bytes.length));check(module._a8_mount_atr(pointer,media.bytes.length,diskWritable?1:0,1,basicEnabled?1:0),'ATR boot');}
      finally {module._free(pointer);}
      for(;startupFrames<120;startupFrames++)step();
    }else if(media) {
      if(readOnly)mountReadOnly();
      const pointer=module._malloc(media.bytes.length);
      if(!pointer)throw new Error('Atari800 could not allocate native-file memory.');
      try {module.HEAPU8.set(media.bytes,range(pointer,media.bytes.length));check(module._a8_load_xex(pointer,media.bytes.length),'native XEX load');}
      finally {module._free(pointer);}
      if(readOnly)verifyReadOnly();
      // Tick the real replacement OS and BINLOAD, including INITAD routines.
      // An INITAD that never returns must not hang initialization indefinitely.
      if(!debug) {
        do {step();startupFrames++;}while(module._a8_loading() && startupFrames<600);
        if(module._a8_loading())throw new Error('Atari800 XEX initialization did not finish within 600 emulated frames.');
      }
    } else {
      // Cold-start RAM checks and BASIC entry are real CPU execution, not a
      // painted READY screen or synthetic replacement for the ROM's behavior.
      for(;startupFrames<120;startupFrames++)step();
    }
  }catch(error){
    // A boot program can write a disk before it crashes. Preserve those bytes
    // even though the asynchronous factory has not returned a core to Worker.
    try{if(error&&typeof error==='object')error.disk=captureDisk();}catch{}
    module._a8_shutdown?.();disposed=true;throw error;
  }
  invalidatePlayState();
  const updateInput=()=>{
    module._a8_release();
    let consoleMask=0;
    if(held.has('F4')||(mode==='joystick'&&held.has('Enter')))consoleMask|=1;
    if(held.has('F3'))consoleMask|=2;
    if(held.has('F2'))consoleMask|=4;
    module._a8_console(consoleMask);
    if(mode==='joystick') {
      let bits=0;for(const [code,bit]of Object.entries(joystickBits))if(held.has(code))bits|=bit;
      module._a8_joystick(0,bits);
    }
    if(held.has('F7')){module._a8_special(-5);return;}
    if(mode!=='keyboard')return;
    const shift=held.has('ShiftLeft')||held.has('ShiftRight'),control=held.has('ControlLeft')||held.has('ControlRight');
    const code=[...held].reverse().find(code=>!modifiers.has(code)&&!['F2','F3','F4'].includes(code));
    if(!code){module._a8_key(0,shift?1:0,control?1:0);return;}
    if(Object.hasOwn(rawCodes,code)) {
      // Caps needs real modifier bits to select lower/upper/graphics lock.
      // Host Shift+Insert/Delete selects Atari line rather than character edit.
      const raw=shift&&code==='Insert'?0x77:shift&&code==='Delete'?0x74:rawCodes[code];
      module._a8_special(raw|(shift?0x40:0)|(control?0x80:0));return;
    }
    let ascii=asciiCodes[code];
    if(code.startsWith('Key'))ascii=code.charCodeAt(3)+32;
    if(code.startsWith('Digit'))ascii=code.charCodeAt(5);
    if(ascii!==undefined) {
      // libatari800 maps ASCII punctuation into the Atari's different keyboard
      // layout. Supply its intended symbol, not the host's physical scan code.
      if(shift&&Object.hasOwn(shifted,String.fromCharCode(ascii)))ascii=shifted[String.fromCharCode(ascii)];
      module._a8_key(ascii,shift?1:0,control?1:0);
    }
  };
  const checkCount=count=>{
    alive();if(!Number.isInteger(count)||count<1||count>3)throw new Error('Atari800 frame count must be 1–3.');
  };
  const captureAudio=()=>{
    frames++;
    const samples=module._a8_audio_samples(),rate=module._a8_sample_rate();
    if(!Number.isSafeInteger(samples)||samples<0||samples>1024||rate!==SAMPLE_RATE)throw new Error('Invalid Atari800 PCM frame.');
    const pointer=range(module._a8_audio(),samples*2);
    if(pointer&1)throw new Error('Misaligned Atari800 PCM frame.');
    const chunk=new Float32Array(samples);
    for(let j=0;j<samples;j++)chunk[j]=module.HEAP16[(pointer>>>1)+j]/32768;
    return chunk;
  };
  const captureFrame=chunks=>{
    const total=chunks.reduce((sum,chunk)=>sum+chunk.length,0),audio=new Float32Array(total);
    let offset=0;
    for(const chunk of chunks){audio.set(chunk,offset);offset+=chunk.length;}
    const pointer=range(module._a8_rgba(),WIDTH*HEIGHT*4);
    return {frames,rgba:new Uint8ClampedArray(module.HEAPU8.slice(pointer,pointer+WIDTH*HEIGHT*4)),audio,sampleRate:SAMPLE_RATE};
  };
  return {
    diskInfo,captureDisk,
    /** Frozen {byteLength,writable:false} once the exact read-only D1 ATR was verified before the first frame, else null. Reads no WASM state. */
    get verifiedReadOnlyDisk(){return verifiedDisk;},
    mountDisk(program,{writable=false,boot=false,basicEnabled=false}={}) {
      alive();
      if(readOnly)throw new Error('Atari800 read-only D1 cannot be remounted, ejected or reset.');
      if([writable,boot,basicEnabled].some(value=>typeof value!=='boolean'))throw new TypeError('Atari800 disk options must be booleans.');
      const media=parseAtari800Media(program,{format:'atr'}),pointer=module._malloc(media.bytes.length);
      if(!pointer)throw new Error('Atari800 could not allocate disk-image memory.');
      // A mount attempt invalidates the prior slot. A later supported session may save again.
      invalidatePlayState();
      try {module.HEAPU8.set(media.bytes,range(pointer,media.bytes.length));check(module._a8_mount_atr(pointer,media.bytes.length,writable?1:0,boot?1:0,basicEnabled?1:0),'ATR mount');}
      finally{module._free(pointer);}
      held.clear();module._a8_release();
      if(boot){for(let i=0;i<120;i++){step();startupFrames++;}}
      return captureDisk();
    },
    /** Warm start the current machine without replacing its media or frame clock. */
    warmReset() {
      alive();
      if(readOnly)throw new Error('Atari800 read-only D1 cannot be remounted, ejected or reset.');
      invalidatePlayState();
      check(module._a8_reset(0),'warm reset');
      held.clear();
    },
    ejectDisk(){
      alive();
      if(readOnly)throw new Error('Atari800 read-only D1 cannot be remounted, ejected or reset.');
      invalidatePlayState();check(module._a8_eject_disk(),'disk eject');
    },
    /** True when the machine is live, non-debug, has the callback exports and native _a8_state_available() reports 1. */
    get playStateSupported(){return playStateEligible();},
    /** Save into the native slot. Returns a frozen opaque identity; it carries no state bytes. */
    capturePlayState() {
      alive();
      // Read-only check: it never clears the pending slot. Transient serial busy
      // does not affect it, so a native 106 remains reachable below.
      if(!playStateEligible())throw new Error('Atari800 play state is not supported for this machine.');
      const result=module._a8_save_state();
      if(result!==0) {
        // A real 106 keeps the previous slot only when state_available still
        // reports eligibility afterwards (native did not invalidate). Any other
        // code, including 103 (slot replaced or inactive), invalidates.
        const retained=result===106&&playState!==null&&nativeEligible();
        if(!retained)invalidatePlayState();
        throw playFailure('capture',result,retained);
      }
      const handle=Object.freeze(Object.create(null));
      playState={handle,frames,startupFrames};
      return handle;
    },
    /** Restore the latest captured identity (repeatable). Does not clock a frame or produce audio. Returns {frames,rgba}. */
    restorePlayState(handle) {
      alive();
      // Read-only check: unavailable native state is unsupported, but the slot is
      // left alone. A stale handle on an eligible mount still reports "no longer available".
      if(!playStateEligible())throw new Error('Atari800 play state is not supported for this machine.');
      if(!playState||handle!==playState.handle)throw new Error('Atari800 play state is no longer available.');
      const saved=playState;
      // Measured before native restore: a disk present now is recoverable afterwards.
      const hadDisk=diskInfo()!==null;
      held.clear();
      const result=module._a8_restore_state();
      if(result!==0) {
        // Unexpected 103 and temporary 106 with a disk leave the old state and
        // slot intact. 105 (CPU uncertain) and everything else drop the slot;
        // for 105 the exact prior disk stays readable through captureDisk.
        const retained=hadDisk&&(result===103||(result===106&&nativeEligible()));
        module._a8_release();
        if(!retained)invalidatePlayState();
        throw playFailure('restore',result,retained);
      }
      frames=saved.frames;startupFrames=saved.startupFrames;
      updateInput();
      const disk=diskInfo();
      const {rgba}=captureFrame([]);
      return {frames,rgba,disk};
    },
    frame(count=1) {
      if(debug)throw new Error('Use asynchronous frames for the Atari800 debugger.');
      checkCount(count);
      const chunks=[];
      for(let i=0;i<count;i++) {step();chunks.push(captureAudio());}
      return captureFrame(chunks);
    },
    async debugFrame(count=1) {
      if(!debug)throw new Error('Atari800 debug runtime is not active.');
      checkCount(count);
      debugFramesStarted=true;
      const chunks=[];
      for(let i=0;i<count;i++){
        check(await module.ccall('a8_frame','number',[],[],{async:true}),'frame execution');
        chunks.push(captureAudio());
      }
      return captureFrame(chunks);
    },
    key(code,down) {
      alive();if(typeof down!=='boolean')throw new TypeError('Atari800 key expects a boolean.');
      if(!Object.hasOwn(ATARI800_MACHINE_KEYS,code))return false;
      if(down)held.add(code);else held.delete(code);updateInput();return true;
    },
    setInputMode(value) {alive();if(!modes.has(value))throw new Error('Atari800 input mode must be joystick or keyboard.');held.clear();mode=value;updateInput();},
    releaseKeys(){if(disposed)return;held.clear();module._a8_release();},
    inspect(){alive();const pointer=range(module._a8_ram(),65536);return {memory:module.HEAPU8.slice(pointer,pointer+65536),frames,startupFrames,inputMode:mode,core:'Atari800 7.2.1',firmware:'Altirra replacement OS/BASIC'};},
    dispose(){if(disposed)return;held.clear();invalidatePlayState();module._a8_release();module._a8_shutdown();disposed=true;},
  };
}
