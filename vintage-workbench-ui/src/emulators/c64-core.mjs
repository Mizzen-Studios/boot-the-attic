import {createC64DebugClock} from './c64-debug-clock.mjs';
// Host-independent wrapper for the same freestanding WASM used by the browser.
// All CPU, VIC-II, SID and CIA behavior is emulated in unchanged floooh/chips.
import {C64_WIDTH, C64_HEIGHT, C64_KEYS, C64_JOYSTICK_KEYS, C64_KEYBOARD_KEYS, C64_KEYBOARD_SHORTCUTS, validateC64InputMode, validateC64JoystickPort, validateC64PRG} from './c64-format.mjs';
import {validateC64NativePRG, validateC64Launch, validateC64Firmware} from './c64-media.mjs';
import {c64Digest, encodeC64State, decodeC64State} from './c64-state.mjs';
export {C64_WIDTH, C64_HEIGHT, C64_FRAMERATE, validateC64PRG} from './c64-format.mjs';
const assets = Object.freeze({
  wasm: new URL('../vendor/chips/c64.wasm', import.meta.url),
  basic: new URL('../vendor/open-roms/basic_generic.rom', import.meta.url),
  kernal: new URL('../vendor/open-roms/kernal_generic.rom', import.meta.url),
  chargen: new URL('../vendor/open-roms/chargen_openroms.rom', import.meta.url),
});
const debugWasm = new URL('../vendor/chips/c64-debug.wasm', import.meta.url);
async function fetchAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`C64 runtime asset failed to load (${response.status}): ${url.pathname}`);
  return new Uint8Array(await response.arrayBuffer());
}
export async function createC64Core(program, {readAsset = fetchAsset, inputMode = 'joystick', joystickPort = 2, firmware, launch = 'auto', entryAddress = null, state, debug=false} = {}) {
  validateC64InputMode(inputMode); validateC64JoystickPort(joystickPort);
  if (program !== undefined) program = validateC64NativePRG(program).slice();
  validateC64Launch(launch,entryAddress,program);
  if (state && program) throw new Error('Choose a C64 program or a machine state, not both.');
  if (firmware) { validateC64Firmware(firmware); firmware=Object.fromEntries(Object.entries(firmware).map(([name,bytes])=>[name,bytes.slice()])); }
  if(debug&&(state||!program||!['run','auto'].includes(launch)))throw new Error('Build C64 source to start a debug session.');
  const entries = await Promise.all(Object.entries(assets).map(async ([name, url]) => [name, firmware?.[name] || await readAsset(name==='wasm'&&debug?debugWasm:url)]));
  const binaries = Object.fromEntries(entries);
  for (const [name, size] of [['basic', 8192], ['kernal', 8192], ['chargen', 4096]]) {
    if (!(binaries[name] instanceof Uint8Array) || binaries[name].length !== size) throw new Error(`Invalid replacement C64 ${name} ROM; expected ${size} bytes.`);
  }
  const firmwareBytes=new Uint8Array(20480); firmwareBytes.set(binaries.basic); firmwareBytes.set(binaries.kernal,8192); firmwareBytes.set(binaries.chargen,16384);
  const coreHash=await c64Digest(binaries.wasm), firmwareHash=await c64Digest(firmwareBytes);
  const restored=state ? await decodeC64State(state,{coreHash,firmwareHash}) : null;
  const result = await WebAssembly.instantiate(binaries.wasm, {});
  let e = result.instance.exports;
  let memory = new Uint8Array(e.memory.buffer), offset = e.input();
  for (const name of ['basic', 'kernal', 'chargen']) { memory.set(binaries[name], offset); offset += binaries[name].length; }
  e.init(); e.exec_us(2000000);
  const bootScreen = String.fromCharCode(...Array.from({length: 1000}, (_, i) => {
    const c = e.peek(0x400 + i) & 127; return c < 32 ? c + 64 : c;
  }));
  if (!firmware && !bootScreen.includes('READY.')) throw new Error('Replacement C64 firmware did not reach READY.');
  let frames = 0, disposed = false, initialDebug=null;
  // [screenBase LE16, glyphBase LE16, bg/border nibbles (2 bytes), 2 zero reserved,
  // 1000 screen codes, 1000 color nibbles, 2048 glyph bytes]
  const VIC_TEXT_RECORD_LENGTH=4056;
  /**
   * Adds read-only VIC-II logical text memory to a stopped debug sample.
   * Samples that are not at an instruction, or cores without the export, are returned as is.
   * @param {object} sample Debug sample from the clock.
   * @returns {object} The sample, or a copy with vicText: null (standard text off) or a standalone Uint8Array.
   */
  const withVicText=sample=>{
    if(!sample||sample.atInstruction!==true||typeof e.debug_vic_text_snapshot!=='function')return sample;
    const pointer=e.debug_vic_text_snapshot();
    if(pointer===0)return {...sample,vicText:null};
    if(!Number.isInteger(pointer)||pointer<0||pointer+VIC_TEXT_RECORD_LENGTH>e.memory.buffer.byteLength)throw new Error('Invalid C64 VIC text snapshot pointer.');
    return {...sample,vicText:new Uint8Array(e.memory.buffer,pointer,VIC_TEXT_RECORD_LENGTH).slice()};
  };
  const clock=debug?createC64DebugClock(e):null;
  if (restored) {
    if (restored.payload.length !== e.state_size()) throw new Error('C64 state layout does not match this core.');
    memory.set(restored.payload,e.state_ptr());
    if (!e.load_state(restored.version,restored.payload.length)) throw new Error('C64 core rejected the machine state.');
    frames=restored.frames; inputMode=restored.inputMode; joystickPort=restored.joystickPort;
  } else if (program !== undefined) {
    memory.set(program,e.input());
    if (!e.load_native(program.length)) throw new Error('C64 core rejected the native PRG.');
    if (launch === 'auto') {
      try { validateC64PRG(program); launch='run'; } catch { launch='load'; }
    }
    // Commands are consumed by the selected real firmware, not a forced PC.
    if (launch==='run') e.run();
    if (launch==='sys') e.sys(entryAddress);
    if(clock){
      if(launch!=='run')throw new Error('The C64 source debugger requires the BASIC SYS2061 program entry.');
      for(let n=0;n<25&&!initialDebug;n++){
        const result=clock.frame([0x080d],0x80);
        if(result.ended)clock.afterFrame();
        initialDebug=withVicText(result.sample);
      }
      if(!initialDebug)throw new Error('C64 debugger could not reach the compiled entry point.');
    }else if (launch!=='load') e.exec_us(100000);
  }
  const held = new Set(), keyboard = new Set();
  const alive = () => { if (disposed) throw new Error('C64 core is disposed.'); };
  const applyKeys = () => {
    let joystick = 0; const next = new Set();
    for (const code of held) {
      if (inputMode === 'joystick' && Object.hasOwn(C64_JOYSTICK_KEYS, code)) joystick |= C64_JOYSTICK_KEYS[code];
      else if (Object.hasOwn(C64_KEYBOARD_SHORTCUTS, code)) next.add(C64_KEYBOARD_SHORTCUTS[code]);
      else next.add(C64_KEYBOARD_KEYS[code]);
    }
    e.joystick(joystickPort, joystick);
    for (const code of keyboard) if (!next.has(code)) e.key(code, 0);
    for (const code of next) if (!keyboard.has(code)) e.key(code, 1);
    keyboard.clear(); for (const code of next) keyboard.add(code);
  };
  const releaseKeys = () => { if (!disposed) { held.clear(); applyKeys(); } };
  // One opaque, same-run debugger slot. The handle carries no readable bytes; the
  // payload lives only in this closure. The partial-frame PCM is saved privately with the
  // slot and added exactly once to the next completed frame after resume. Restore emits no
  // audio. Native load_state clears the host PCM count, so that prefix is kept here and
  // never emitted alone. A debug command that crosses a frame clears the prefix.
  const AUDIO_MAX=1024;
  let slot=null,pendingPrefix=new Float32Array(0);
  const liveAudio=()=>{
    const size=e.audio_size(),pointer=e.audio_ptr();
    if(!Number.isInteger(size)||size<0||size>AUDIO_MAX)throw new Error('Invalid C64 SID sample count.');
    if(!Number.isInteger(pointer)||pointer<0||pointer%4!==0||pointer+size*4>e.memory.buffer.byteLength)throw new Error('Invalid C64 SID sample pointer.');
    const live=new Float32Array(e.memory.buffer,pointer,size).slice();
    if(live.some(value=>!Number.isFinite(value)))throw new Error('Invalid C64 SID sample.');
    return live;
  };
  const capturePrefix=()=>{
    const live=liveAudio();
    if(pendingPrefix.length+live.length>AUDIO_MAX)throw new Error('C64 partial audio exceeds the bounded capture size.');
    const prefix=new Float32Array(pendingPrefix.length+live.length);
    prefix.set(pendingPrefix);prefix.set(live,pendingPrefix.length);
    return prefix;
  };
  const playStateSupported=!!clock&&['save_state','load_state','state_size','state_ptr'].every(name=>typeof e[name]==='function');
  const requirePlay=()=>{alive();if(!playStateSupported)throw new Error('C64 play state is not supported by this core.');};
  const copyScreen=()=>{
    const pointer=e.screen(),size=C64_WIDTH*C64_HEIGHT*4;
    if(!Number.isInteger(pointer)||pointer<0||pointer+size>e.memory.buffer.byteLength)throw new Error('Invalid C64 screen pointer.');
    return new Uint8ClampedArray(new Uint8Array(e.memory.buffer,pointer,size).slice());
  };
  const statePayloadRange=()=>{
    const pointer=e.state_ptr(),size=e.state_size();
    if(!Number.isInteger(pointer)||!Number.isInteger(size)||pointer<0||size<1||pointer+size>e.memory.buffer.byteLength)throw new Error('Invalid C64 state buffer.');
    return [pointer,size];
  };
  return {
    bootScreen,
    screen() { alive(); const pointer=e.screen();return new Uint8ClampedArray(memory.slice(pointer,pointer+C64_WIDTH*C64_HEIGHT*4)); },
    get status() { return {frames:clock?.frames??frames,inputMode,joystickPort,firmware:firmware?'user':'replacement',launch,
      ...(clock?{debugSupported:true,debugAdvancedSupported:true,debugWatchesSupported:true,debug:initialDebug,stateSupported:false,playStateSupported}:{})}; },
    capturePlayState(address=0x80){
      requirePlay();
      releaseKeys();
      const probe=withVicText(clock.command('inspect',address)); // validates address
      const clockState=clock.capture();
      const audioPrefix=capturePrefix();
      const [pointer,size]=statePayloadRange();
      const version=e.save_state();
      if(!Number.isInteger(version)||version<1)throw new Error('C64 core rejected play state capture.');
      const payload=new Uint8Array(e.memory.buffer,pointer,size).slice();
      const rgba=copyScreen();
      const handle=Object.freeze(Object.create(null));
      slot={handle,version,payload,clockState,rgba,audioPrefix};
      return {handle,frames:clock.frames,debug:probe,rgba:new Uint8ClampedArray(rgba)};
    },
    restorePlayState(handle,address=0x80){
      requirePlay();
      if(!slot||handle!==slot.handle)throw new Error('C64 play state handle is foreign or superseded.');
      const saved=slot;
      releaseKeys();
      const [pointer,size]=statePayloadRange();
      if(saved.payload.length!==size)throw new Error('C64 play state layout does not match this core.');
      new Uint8Array(e.memory.buffer,pointer,size).set(saved.payload);
      pendingPrefix=new Float32Array(0);
      if(!e.load_state(saved.version,size)){slot=null;throw new Error('C64 core rejected the play state.');}
      try{clock.restore(saved.clockState);}catch(error){slot=null;throw error;}
      pendingPrefix=saved.audioPrefix.slice();
      const debug=withVicText(clock.command('inspect',address));
      return {frames:clock.frames,debug,rgba:new Uint8ClampedArray(saved.rgba)};
    },
    async saveState() {
      alive();if(clock)throw new Error('Machine snapshots are only available in the regular C64 runtime.');releaseKeys();
      const version=e.save_state(), payload=memory.slice(e.state_ptr(),e.state_ptr()+e.state_size());
      return encodeC64State(payload,{version,coreHash,firmwareHash,frames,inputMode,joystickPort});
    },
    reset() { alive(); if(clock)throw new Error('Restart the source build to reset C64 debug.'); releaseKeys(); e.reset(); },
    setInputMode(mode) { alive(); validateC64InputMode(mode); releaseKeys(); inputMode = mode; },
    setJoystickPort(port) { alive(); validateC64JoystickPort(port); releaseKeys(); joystickPort = port; },
    /**
     * Runs 1-3 frames. With armed watches the clock retires instructions one at a time
     * and stops on the first RAM value change; otherwise this is the unchanged fast path.
     * @param {number} [count] @param {number[]} [breakpoints] @param {number} [address]
     * @param {number[]} [watches] RAM addresses 0002-9FFF, at most 8.
     * @param {boolean} [watchChanges] Stop when a watched byte changes.
     */
    frame(count = 1,breakpoints=[],address=0x80,watches=[],watchChanges=false) {
      alive();
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new Error('C64 frame batch must be between 1 and 3.');
      if(!clock&&(watches?.length||watchChanges))throw new Error('C64 watchpoints require a source debug session.');
      let pointer, hit=null; const chunks = [];
      for (let i = 0; i < count; i++) {
        if(clock){
          const result=clock.frame(breakpoints,address,watches,watchChanges);
          if(result.sample)hit=withVicText(result.sample);
          pointer=e.screen();
          if(!result.ended)break;
        }else{pointer=e.frame();frames++;}
        const samples = e.audio_size();
        if (samples > 1024) throw new Error('Invalid C64 SID sample count.');
        const chunk=new Float32Array(e.memory.buffer, e.audio_ptr(), samples).slice();
        if(clock&&pendingPrefix.length){
          if(pendingPrefix.length+chunk.length>AUDIO_MAX)throw new Error('Invalid C64 SID sample count.');
          const joined=new Float32Array(pendingPrefix.length+chunk.length);
          joined.set(pendingPrefix);joined.set(chunk,pendingPrefix.length);
          pendingPrefix=new Float32Array(0);
          chunks.push(joined);
        }else chunks.push(chunk);
        if(clock)clock.afterFrame();
        if(hit)break;
      }
      const audio = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
      let offset = 0;
      for (const chunk of chunks) { audio.set(chunk, offset); offset += chunk.length; }
      // Clamp only at the PCM boundary. The unmodified SID core retains its state.
      for (let i = 0; i < audio.length; i++) audio[i] = Math.max(-1, Math.min(1, audio[i]));
      // WASM is explicitly little-endian. The upstream palette is packed ABGR.
      const rgba = new Uint8ClampedArray(C64_WIDTH * C64_HEIGHT * 4);
      rgba.set(memory.subarray(pointer, pointer + rgba.length));
      return {frames:clock?.frames??frames, rgba, audio, sampleRate:44100,...(hit?{debug:hit}:{})};
    },
    /**
     * @param {'inspect'|'pause'|'step'|'over'|'out'} mode
     * @param {number} address RAM view start, 0000-FFF0.
     * @param {number[]} [breakpoints] Honored by over/out inside callees.
     * @param {number[]} [watches] @param {boolean} [watchChanges]
     */
    debugCommand(mode,address,breakpoints=[],watches=[],watchChanges=false){
      alive();if(!clock)throw new Error('C64 debug core is not enabled.');
      const before=clock.frames;
      const debug=withVicText(clock.command(mode,address,breakpoints,watches,watchChanges));
      // A crossed frame makes the clock discard its partial PCM, so the prefix is stale too.
      if(clock.frames!==before)pendingPrefix=new Float32Array(0);
      return {frames:clock.frames,debug};
    },
    key(code, down) {
      alive(); if (typeof down !== 'boolean') throw new TypeError('C64 key expects a boolean state.');
      if (!Object.hasOwn(C64_KEYS, code)) return false;
      if (down) held.add(code); else held.delete(code); applyKeys(); return true;
    },
    releaseKeys,
    // Deterministic evidence/debugging only; production adapter exposes no memory writes.
    inspect(address = 0, length = 1) {
      alive();
      if (!Number.isInteger(address) || !Number.isInteger(length) || address < 0 || length < 1 || address + length > 65536) throw new Error('Invalid C64 RAM range.');
      return {pc: e.pc(), border: e.border(), ram: Uint8Array.from({length}, (_, i) => e.peek(address + i))};
    },
    dispose() { if (!disposed) releaseKeys(); disposed = true; slot=null; e = null; memory = null; },
  };
}
