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
async function fetchAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`C64 runtime asset failed to load (${response.status}): ${url.pathname}`);
  return new Uint8Array(await response.arrayBuffer());
}
export async function createC64Core(program, {readAsset = fetchAsset, inputMode = 'joystick', joystickPort = 2, firmware, launch = 'auto', entryAddress = null, state} = {}) {
  validateC64InputMode(inputMode); validateC64JoystickPort(joystickPort);
  if (program !== undefined) program = validateC64NativePRG(program).slice();
  validateC64Launch(launch,entryAddress,program);
  if (state && program) throw new Error('Choose a C64 program or a machine state, not both.');
  if (firmware) { validateC64Firmware(firmware); firmware=Object.fromEntries(Object.entries(firmware).map(([name,bytes])=>[name,bytes.slice()])); }
  const entries = await Promise.all(Object.entries(assets).map(async ([name, url]) => [name, firmware?.[name] || await readAsset(url)]));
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
  let frames = 0, disposed = false;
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
    if (launch!=='load') e.exec_us(100000);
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
  return {
    bootScreen,
    screen() { alive(); const pointer=e.screen();return new Uint8ClampedArray(memory.slice(pointer,pointer+C64_WIDTH*C64_HEIGHT*4)); },
    get status() { return {frames,inputMode,joystickPort,firmware:firmware?'user':'replacement',launch}; },
    async saveState() {
      alive(); releaseKeys();
      const version=e.save_state(), payload=memory.slice(e.state_ptr(),e.state_ptr()+e.state_size());
      return encodeC64State(payload,{version,coreHash,firmwareHash,frames,inputMode,joystickPort});
    },
    reset() { alive(); releaseKeys(); e.reset(); },
    setInputMode(mode) { alive(); validateC64InputMode(mode); releaseKeys(); inputMode = mode; },
    setJoystickPort(port) { alive(); validateC64JoystickPort(port); releaseKeys(); joystickPort = port; },
    frame(count = 1) {
      alive();
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new Error('C64 frame batch must be between 1 and 3.');
      let pointer; const chunks = [];
      for (let i = 0; i < count; i++) {
        pointer = e.frame(); frames++;
        const samples = e.audio_size();
        if (samples > 1024) throw new Error('Invalid C64 SID sample count.');
        chunks.push(new Float32Array(e.memory.buffer, e.audio_ptr(), samples).slice());
      }
      const audio = new Float32Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
      let offset = 0;
      for (const chunk of chunks) { audio.set(chunk, offset); offset += chunk.length; }
      // Clamp only at the PCM boundary. The unmodified SID core retains its state.
      for (let i = 0; i < audio.length; i++) audio[i] = Math.max(-1, Math.min(1, audio[i]));
      // WASM is explicitly little-endian. The upstream palette is packed ABGR.
      const rgba = new Uint8ClampedArray(C64_WIDTH * C64_HEIGHT * 4);
      rgba.set(memory.subarray(pointer, pointer + rgba.length));
      return {frames, rgba, audio, sampleRate: 44100};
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
    dispose() { if (!disposed) releaseKeys(); disposed = true; e = null; memory = null; },
  };
}
