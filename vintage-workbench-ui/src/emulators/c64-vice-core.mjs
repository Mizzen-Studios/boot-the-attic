// SPDX-License-Identifier: GPL-2.0-or-later
// ROM-free, source-built VICE x64sc. Firmware/media live only in this instance's MEMFS.
import {validateViceFirmware, validateViceMedia, extractT64PRG} from './c64-vice-media.mjs';
import {validateC64InputMode, validateC64JoystickPort} from './c64-format.mjs';
import {c64Digest} from './c64-state.mjs';
import {encodeViceState,decodeViceState,inspectViceSnapshot,C64_VICE_MAX_NATIVE_BYTES} from './c64-vice-state.mjs';
import {validateC64Launch} from './c64-media.mjs';
import {negotiateViceProbe} from './c64-vice-debug-boundary.mjs';
const wasmURL = new URL('../vendor/vice/vice.wasm', import.meta.url);
// Opt-in debug probe build. Its wasm and its module factory are a matching pair, never mixed with the normal build.
const probeWasmURL = new URL('../vendor/vice/vice-probe.wasm', import.meta.url);
/**
 * A probe request refused before any native code ran. The session stays usable, except for 'adapter-failed'.
 * 'wrong-command' and 'reset-unsupported' are refusals made by this core, not by the boundary adapter.
 * @typedef {import('./c64-vice-debug-boundary.mjs').ViceRejection|Readonly<{ok:false,code:'wrong-command'|'reset-unsupported',message:string}>} ViceProbeRefusal
 * @typedef {Readonly<{kind:'frame',frames:number,observation:import('./c64-vice-debug-boundary.mjs').ViceNativeAfterFrame,
 *   rgba:Uint8ClampedArray,audio:Float32Array,sampleRate:number,width:number,height:number,frameRate:number}>} ViceProbeFrameResult
 * @typedef {Readonly<{kind:'stop',frames:number,observation:import('./c64-vice-debug-boundary.mjs').ViceNativeStop}>} ViceProbeStopResult
 */
export class ViceProbeRejectedError extends Error {
  /** @param {ViceProbeRefusal} rejection */
  constructor(rejection) {
    super(rejection.message);
    this.name = 'ViceProbeRejectedError';
    /** @type {ViceProbeRefusal} */
    this.rejection = rejection;
  }
}
// A stop crosses the Worker boundary as a value fingerprint (the fields of the frozen observation), never as an object.
// The boundary refuses a code query unless it is handed its own last observation by identity, so this core looks that
// object up itself after the fingerprint has matched it exactly.
const STOP_KEYS=Object.freeze(['observation','frame','reachedBy','reason','nextOpcodePc','registers','clock','frameEndSignalled','source']);
const REGISTER_KEYS=Object.freeze(['a','x','y','sp','p']);
const hasExactKeys=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const isStopFingerprint=value=>hasExactKeys(value,STOP_KEYS)&&hasExactKeys(value.registers,REGISTER_KEYS);
const sameStop=(held,fingerprint)=>STOP_KEYS.every(key=>key==='registers'?REGISTER_KEYS.every(name=>held.registers[name]===fingerprint.registers[name]):held[key]===fingerprint[key]);
const refusal=(code,message)=>new ViceProbeRejectedError(Object.freeze({ok:false,code,message}));
const KEYS = Object.freeze({
  ...Object.fromEntries(Array.from({length:26},(_,i)=>['Key'+String.fromCharCode(65+i),97+i])),
  ...Object.fromEntries(Array.from({length:10},(_,i)=>['Digit'+i,48+i])),
  Enter:13,Backspace:8,Delete:8,Escape:27,Home:278,Insert:277,
  ArrowUp:273,ArrowDown:274,ArrowLeft:276,ArrowRight:275,Space:32,
  C64CursorUp:273,C64CursorDown:274,C64CursorLeft:276,C64CursorRight:275,C64Space:32,C64Restore:280,
  ShiftLeft:304,ShiftRight:303,ControlLeft:306,ControlRight:306,AltLeft:308,
  Minus:45,Equal:61,Semicolon:59,Comma:44,Period:46,Slash:47,
  ...Object.fromEntries(Array.from({length:8},(_,i)=>['F'+(i+1),282+i])),
});
const JOY={ArrowUp:1<<4,ArrowDown:1<<5,ArrowLeft:1<<6,ArrowRight:1<<7,Space:1};
async function fetchAsset(url) {const r=await fetch(url);if(!r.ok)throw new Error(`VICE asset could not load (${r.status}).`);return new Uint8Array(await r.arrayBuffer());}
export async function createC64ViceCore(program,{firmware,filename='PROGRAM.PRG',region='pal',inputMode='joystick',joystickPort=2,launch='auto',entryAddress=null,state,diskWritable=false,t64EntryIndex,readAsset=fetchAsset,moduleFactory,probe=false}={}) {
  if(typeof probe!=='boolean')throw new TypeError('VICE probe expects a boolean.');
  if(probe&&state!==undefined)throw new Error('VICE probe sessions do not support machine states.');
  if(typeof diskWritable!=='boolean')throw new TypeError('C64 disk writable expects a boolean.');
  if(state!==undefined&&program!==undefined)throw new Error('Choose a VICE program or machine state, not both.');
  if(!['pal','ntsc'].includes(region))throw new Error('C64 region must be PAL or NTSC.');
  validateC64InputMode(inputMode);validateC64JoystickPort(joystickPort);
  const roms=validateViceFirmware(firmware);
  const originalMedia=program===undefined?null:validateViceMedia(program,filename);
  if(t64EntryIndex!==undefined&&originalMedia?.extension!=='t64')throw new Error('T64 entry selection requires T64 media.');
  const extracted=originalMedia?.extension==='t64'?extractT64PRG(originalMedia.bytes,t64EntryIndex):null;
  if(extracted)validateC64Launch(launch,entryAddress,extracted.program);
  if(originalMedia?.kind==='disk'&&!roms.drive1541)throw new Error('Choose a lawful 16 KiB 1541 firmware ROM before starting disk media.');
  if(diskWritable&&originalMedia?.extension!=='d64'&&state===undefined)throw new Error('Writable copies are supported only for D64 disks.');
  const wasmBinary=await readAsset(probe?probeWasmURL:wasmURL);
  const firmwareBytes=new Uint8Array(20480+(roms.drive1541?16384:0));
  firmwareBytes.set(roms.basic);firmwareBytes.set(roms.kernal,8192);firmwareBytes.set(roms.chargen,16384);if(roms.drive1541)firmwareBytes.set(roms.drive1541,20480);
  const coreHash=await c64Digest(wasmBinary),firmwareHash=await c64Digest(firmwareBytes);
  const restored=state===undefined?null:await decodeViceState(state,{coreHash,firmwareHash});
  if(restored){region=restored.region;inputMode=restored.inputMode;joystickPort=restored.joystickPort;diskWritable=!!restored.disk?.writable;}
  const media=restored?.disk?validateViceMedia(restored.disk.bytes,restored.disk.name):extracted?{bytes:extracted.program,name:'T64-entry-'+(extracted.entry.index+1)+'.PRG',kind:'prg',extension:'prg'}:originalMedia;
  if(diskWritable&&media?.extension!=='d64')throw new Error('Writable copies are supported only for D64 disks.');
  if(media?.kind==='disk'&&!roms.drive1541)throw new Error('Choose a lawful 16 KiB 1541 firmware ROM before starting disk media.');
  if(!media||media.kind==='prg')validateC64Launch(launch,entryAddress,media?.bytes);
  const loadModule=moduleFactory||(await (probe?import('../vendor/vice/vice-probe.mjs'):import('../vendor/vice/vice.mjs'))).default;
  let m=await loadModule({wasmBinary,print:()=>{},printErr:()=>{}});
  for(const path of ['/system','/system/vice','/system/vice/C64','/system/vice/DRIVES','/save','/content'])m.FS.mkdir(path);
  const names={basic:'basic-901226-01.bin',kernal:'kernal-901227-03.bin',chargen:'chargen-901225-01.bin',drive1541:'dos1541ii-251968-03.bin'};
  for(const [key,bytes]of Object.entries(roms)) {
    m.FS.writeFile('/system/vice/'+names[key],bytes);
    m.FS.writeFile('/system/vice/'+(key==='drive1541'?'DRIVES':'C64')+'/'+names[key],bytes);
    if(key==='drive1541')m.FS.writeFile('/system/vice/dos1541-325302-01+901229-05.bin',bytes);
  }
  const error=()=>m.UTF8ToString(m._sl_error())||'VICE initialization failed.';
  const withString=(text,fn)=>{const p=m._malloc(m.lengthBytesUTF8(text)+1);if(!p)throw new Error('VICE memory allocation failed.');try{m.stringToUTF8(text,p,m.lengthBytesUTF8(text)+1);return fn(p);}finally{m._free(p);}};
  if(!m._sl_init(region==='ntsc'?1:0,roms.drive1541?1:0))throw new Error(error());
  // Opt-in probe: verify the module's exports before offering any debugging. An unsupported module is rejected, never replaced by normal VICE.
  const negotiation=probe?negotiateViceProbe(m):null;
  if(negotiation&&!negotiation.supported)throw new Error('The VICE debug probe is not available ('+negotiation.code+'): '+negotiation.message);
  const probeSession=negotiation&&negotiation.supported?negotiation:null;
  const diskWritableSupported=['_sl_disk_writable','_sl_disk_flush','_sl_disk_attach'].every(name=>typeof m[name]==='function');
  if(diskWritable&&!diskWritableSupported)throw new Error('This VICE core build does not support writable D64 copies.');
  const path=media?(media.extension==='d64'?'/content/WORKBENCH.d64':'/content/'+media.name):null;
  // PRGs use explicit load/RUN/SYS selection. Selected T64 PRGs use this same path; raw disk/TAP/cartridge startup is VICE's own.
  if(media&&media.kind!=='prg')m.FS.writeFile(path,media.bytes);
  if(!(media&&media.kind!=='prg'&&!restored?withString(path,p=>m._sl_load(p)):m._sl_load(0)))throw new Error(error());
  if(!m._sl_protect_disks())throw new Error('VICE disk write protection could not be enabled.');
  for(let i=0;i<150;i++)if(!m._sl_frame())throw new Error(error());
  if(probeSession&&m._sl_probe_state()!==0)throw new Error('The VICE debug probe stopped during startup.');
  if(restored?.disk){if(!diskWritableSupported||!withString(path,p=>m._sl_disk_attach(8,p)))throw new Error('VICE could not attach the snapshot D64.');}
  if(media?.extension==='d64'&&diskWritableSupported&&!m._sl_disk_writable(8,diskWritable?1:0))throw new Error('VICE disk write protection could not be configured.');
  if(media?.kind==='prg') {
    if(launch==='auto')launch=media.bytes[0]===1&&media.bytes[1]===8?'run':'load';
    const p=m._malloc(media.bytes.length);if(!p)throw new Error('VICE memory allocation failed.');
    try{m.HEAPU8.set(media.bytes,p);if(!m._sl_prg(p,media.bytes.length,launch==='run'?1:launch==='sys'?2:0,entryAddress||0))throw new Error('VICE rejected the PRG.');}finally{m._free(p);}
  }
  let restoredPicture=null;
  if(restored){
    const p=m._malloc(restored.payload.length);if(!p)throw new Error('VICE state memory allocation failed.');
    try{m.HEAPU8.set(restored.payload,p);if(!m._sl_restore(p,restored.payload.length))throw new Error('VICE rejected the machine state.');}finally{m._free(p);}
    if(!m._sl_protect_disks())throw new Error('VICE disk protection could not be restored.');
    if(restored.disk&&diskWritableSupported&&!m._sl_disk_writable(8,diskWritable?1:0))throw new Error('VICE disk write protection could not be restored.');
    if(restored.width!==m._sl_width()||restored.height!==m._sl_height())throw new Error('VICE state picture does not match the machine region.');
    restoredPicture=restored.rgba;
  }
  m._sl_port(joystickPort);
  let frames=restored?.frames||0,disposed=false;const held=new Set();
  const alive=()=>{if(disposed)throw new Error('VICE core is disposed.');};
  // Probe sessions only: ask the boundary before any call that native code refuses or ignores while a frame is partial.
  const gate=name=>{if(!probeSession)return;const verdict=probeSession.boundary.checkAction(name);if(!verdict.ok)throw new ViceProbeRejectedError(verdict);};
  let releaseDeferred=false;
  const screen=()=>{alive();if(restoredPicture)return restoredPicture.slice();const n=m._sl_width()*m._sl_height()*4;return new Uint8ClampedArray(m.HEAPU8.slice(m._sl_pixels(),m._sl_pixels()+n));};
  const geometry=()=>({width:m._sl_width(),height:m._sl_height(),frameRate:m._sl_fps()});
  const apply=()=>{m._sl_release();let joy=0;const active=new Set();for(const code of held){if(inputMode==='joystick'&&Object.hasOwn(JOY,code))joy|=JOY[code];else active.add(KEYS[code]);}for(const code of active)m._sl_key(code,1);m._sl_joystick(0,joy);};
  // While a probe frame is partial native release is refused. Forget the keys now and release them natively as soon as the frame completes.
  const releaseKeys=()=>{if(disposed)return;held.clear();if(probeSession&&probeSession.boundary.frame!=='complete'){releaseDeferred=true;return;}m._sl_release();};
  const disk=media?.extension==='d64'?{name:media.name,writable:diskWritable}:null;
  const stateSupported=!probeSession&&(!media||media.kind==='prg'||media.extension==='d64');
  /** Publishes a finished frame. It is counted, heard and shown only here, never for a stop. @param {import('./c64-vice-debug-boundary.mjs').ViceNativeAfterFrame} observation @returns {ViceProbeFrameResult} */
  const publishProbeFrame=observation=>{
    const n=m._sl_audio_count();
    if(!Number.isInteger(n)||n<0||n>8192)throw new Error('Invalid VICE audio size.');
    const pcm=m.HEAP16.slice(m._sl_audio()/2,m._sl_audio()/2+n),rgba=screen();
    if(releaseDeferred){m._sl_release();releaseDeferred=false;}
    frames++;
    return Object.freeze({kind:'frame',frames,observation,rgba,audio:Float32Array.from(pcm,x=>x/32768),sampleRate:m._sl_sample_rate(),...geometry()});
  };
  /** @param {import('./c64-vice-debug-boundary.mjs').ViceObserved|import('./c64-vice-debug-boundary.mjs').ViceRejection} verdict @returns {ViceProbeFrameResult|ViceProbeStopResult} */
  const probeOutcome=verdict=>{
    if(!verdict.ok)throw new ViceProbeRejectedError(verdict);
    const observation=verdict.observation;
    return observation.observation==='after-frame'?publishProbeFrame(observation):Object.freeze({kind:'stop',frames,observation});
  };
  /** Boundary rejections throw ViceProbeRejectedError; ViceBoundaryError and native traps propagate and are fatal. */
  const probeApi=probeSession?Object.freeze({
    capabilities:probeSession.capabilities,
    get frame(){return probeSession.boundary.frame;},
    get breakpoint(){return probeSession.boundary.breakpoint;},
    setBreakpoint(pc){alive();const verdict=probeSession.boundary.setBreakpoint(pc);if(!verdict.ok)throw new ViceProbeRejectedError(verdict);},
    clearBreakpoint(){alive();const verdict=probeSession.boundary.clearBreakpoint();if(!verdict.ok)throw new ViceProbeRejectedError(verdict);},
    // Optional r4 list: the boundary refuses with 'batch-unsupported' unless the complete capability exists. It arms all or none.
    get breakpoints(){return probeSession.boundary.breakpoints;},
    setBreakpoints(addresses){alive();const verdict=probeSession.boundary.setBreakpoints(addresses);if(!verdict.ok)throw new ViceProbeRejectedError(verdict);},
    // Optional r5 query at the stop the boundary holds. `stop` is a value fingerprint from the host; it must equal the held stop
    // field for field, so a stale or cancelled request cannot read code at a later stop. No address argument exists.
    // Returns the boundary's frozen copy. 'unproven-mapping' and the other refusals throw ViceProbeRejectedError (nonfatal);
    // ViceBoundaryError (a native contract violation) propagates and is fatal.
    queryCode(stop,count){
      alive();
      if(!probeSession.capabilities.cpuViewCodeQuery)throw refusal('code-query-unsupported','This VICE build does not offer the code query.');
      if(!isStopFingerprint(stop))throw refusal('invalid-argument','A code query needs the exact fingerprint of the stop it asks about.');
      const boundary=probeSession.boundary,held=boundary.observation;
      if(boundary.frame==='partial'&&held?.observation==='pre-opcode-stop'&&!sameStop(held,stop))throw refusal('stale-observation','The requested stop is not the current stop.');
      const verdict=boundary.queryCode(held,count);
      if(!verdict.ok)throw new ViceProbeRejectedError(verdict);
      return verdict.code;
    },
    run(){alive();return probeOutcome(probeSession.boundary.runFrame());},
    step(){alive();return probeOutcome(probeSession.boundary.step());},
    resume(){alive();return probeOutcome(probeSession.boundary.resume());},
  }):null;
  const captureDisk=()=>{
    alive();gate('diskFlush');if(!disk)throw new Error('No D64 disk is mounted.');
    if(diskWritableSupported&&!m._sl_disk_flush(8))throw new Error('VICE disk flush failed; the disk was not exported.');
    return {...disk,bytes:validateViceMedia(new Uint8Array(m.FS.readFile(path)),disk.name).bytes};
  };
  return {
    captureDisk,
    get status(){return{frames,inputMode,joystickPort,firmware:'user',engine:'vice',region,launch,diskReadOnly:!diskWritable,disk:disk?{...disk}:null,diskWritableSupported,stateSupported,t64Entry:extracted?{...extracted.entry}:null,...(probeSession?{viceProbeSupported:true,viceProbeCapabilities:probeSession.capabilities}:{}),...geometry()};},
    screen,releaseKeys,...(probeApi?{probe:probeApi}:{}),
    frame(count=1){alive();if(probeSession)throw new ViceProbeRejectedError({ok:false,code:'wrong-command',message:'A VICE probe session runs frames through the probe commands.'});if(!Number.isInteger(count)||count<1||count>3)throw new Error('C64 frame batch must be between 1 and 3.');const chunks=[];
      restoredPicture=null;for(let i=0;i<count;i++){if(!m._sl_frame())throw new Error(error());frames++;const n=m._sl_audio_count();if(n>8192)throw new Error('Invalid VICE audio size.');const pcm=m.HEAP16.slice(m._sl_audio()/2,m._sl_audio()/2+n);chunks.push(Float32Array.from(pcm,x=>x/32768));}
      const audio=new Float32Array(chunks.reduce((n,c)=>n+c.length,0));let at=0;for(const c of chunks){audio.set(c,at);at+=c.length;}
      return{frames,rgba:screen(),audio,sampleRate:m._sl_sample_rate(),...geometry()};
    },
    key(code,down){alive();gate('key');if(typeof down!=='boolean')throw new TypeError('C64 key expects a boolean.');if(!Object.hasOwn(KEYS,code))return false;if(down)held.add(code);else held.delete(code);apply();return true;},
    setInputMode(mode){alive();gate('release');validateC64InputMode(mode);releaseKeys();inputMode=mode;},
    setJoystickPort(port){alive();gate('port');validateC64JoystickPort(port);releaseKeys();joystickPort=port;m._sl_port(port);},
    // A reset restarts the native clock, which the probe boundary would report as a contract violation. Not offered in probe sessions.
    reset(){alive();if(probeSession)throw new ViceProbeRejectedError({ok:false,code:'reset-unsupported',message:'Reset is not available in a VICE probe session.'});releaseKeys();restoredPicture=null;m._sl_reset();},
    async saveState(){
      alive();gate('save');if(!stateSupported)throw new Error('VICE snapshots currently support firmware, PRG (including selected T64 entries) and D64 sessions only.');
      releaseKeys();const rgba=screen(),size=m._sl_state_size();
      if(!Number.isInteger(size)||size<58||size>C64_VICE_MAX_NATIVE_BYTES)throw new Error('VICE returned an invalid snapshot size.');
      const p=m._malloc(size);if(!p)throw new Error('VICE state memory allocation failed.');let payload;
      try{if(!m._sl_save(p,size))throw new Error('VICE snapshot capture failed.');payload=m.HEAPU8.slice(p,p+size);}finally{m._free(p);}
      inspectViceSnapshot(payload);const savedDisk=disk?captureDisk():null;
      return encodeViceState({payload,rgba,disk:savedDisk,coreHash,firmwareHash,frames,inputMode,joystickPort,region,...geometry()});
    },
    peek(address){alive();gate('peek');if(!Number.isInteger(address)||address<0||address>65535)throw new Error('Invalid memory address.');return m._sl_peek(address);},
    // Read-only raw 64 KiB system RAM (not the CPU's banked view, so no I/O, ROM or colour RAM). One 256-byte page
    // of existing _sl_peek reads: no frame, key, state or media side effects. The copy is the caller's to keep.
    inspectRamPage(page){
      alive();gate('peek');if(!Number.isInteger(page)||page<0||page>255)throw new RangeError('C64 RAM page must be an integer from 0 to 255.');
      const bytes=new Uint8Array(256),base=page*256;for(let i=0;i<256;i++)bytes[i]=m._sl_peek(base+i)&255;return bytes;
    },
    dispose(){if(!disposed){releaseKeys();disposed=true;m=null;}},
  };
}
