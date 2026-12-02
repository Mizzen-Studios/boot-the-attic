// SECOND LIFE host-independent NES runtime. Upstream JSNES source stays unchanged.
import NES from '../vendor/jsnes/src/nes.js';
import {installMmc3} from './nes-mmc3.mjs';
import {installMmc1} from './nes-mmc1.mjs';
import {createNesInstructionRunner,nesOpcodeAddress} from './nes-instruction-runner.mjs';
import {installNesCiram} from './nes-nametable.mjs';

import {NES_WIDTH, NES_HEIGHT, NES_KEYS, validateNesROM} from './nes-format.mjs';
export {NES_WIDTH, NES_HEIGHT, NES_FRAMERATE, NES_KEYS, validateNesROM} from './nes-format.mjs';

// JSNES pixels are packed BGR integers, not RGB. Explicit byte writes avoid
// dependence on the host's Uint32Array endianness.
export function nesFrameToRGBA(frame) {
  if (!frame || frame.length !== NES_WIDTH * NES_HEIGHT) throw new Error('Invalid NES frame buffer.');
  const rgba = new Uint8ClampedArray(NES_WIDTH * NES_HEIGHT * 4);
  for (let i = 0, offset = 0; i < frame.length; i++, offset += 4) {
    const pixel = frame[i];
    rgba[offset] = pixel & 255;
    rgba[offset + 1] = (pixel >>> 8) & 255;
    rgba[offset + 2] = (pixel >>> 16) & 255;
    rgba[offset + 3] = 255;
  }
  return rgba;
}

export function createNesCore(program) {
  validateNesROM(program);
  let latest = null, frames = 0, disposed = false, audioLength = 0;
  let runner=null;
  const pcm = new Float32Array(8192);
  // Capture actual APU output; device playback remains a separate user opt-in.
  // A fixed buffer bounds even malformed ROM output for the three-frame batch.
  function makeNes() {
    const instance = new NES({sampleRate: 48000, onFrame: frame => { latest = frame; },
      onAudioSample: (left, right) => {
        if (audioLength + 2 > pcm.length || !Number.isFinite(left) || !Number.isFinite(right) || Math.abs(left) > 1 || Math.abs(right) > 1) throw new Error('Invalid NES APU samples.');
        pcm[audioLength++] = left; pcm[audioLength++] = right;
      }});
    instance.loadROM(program);
    if (instance.rom.mapperType === 1) installMmc1(instance);
    else if (instance.rom.mapperType === 4) {
      installNesCiram(instance);
      installMmc3(instance);
    }
    else if (instance.rom.mapperType === 7) {
      installNesCiram(instance);
      instance.ppu.setMirroring(instance.rom.SINGLESCREEN_MIRRORING);
    }
    // Preserve all 256×240 emulated pixels, including the normally clipped border.
    instance.ppu.clipToTvSize = false;
    return instance;
  }
  let nes = makeNes();
  // Play-state snapshots: NROM only (no mapper-side state beyond JSNES toJSON).
  // Mid-frame debugger stops are not frame boundaries and cannot be captured.
  const STATE_MAX_CHARS = 24 * 1024 * 1024;
  let atBoundary = true;
  const romLength = program.length;
  const romSum = (() => {
    let hash = 0x811c9dc5;
    for (let i = 0; i < romLength; i++) {
      hash ^= (typeof program === 'string' ? program.charCodeAt(i) : program[i]) & 255;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash;
  })();
  // Builds a fresh core from serialized state and proves an exact round trip.
  function verifiedFresh(json) {
    const fresh = makeNes();
    if (fresh.rom.mapperType !== 0) throw new Error('NES play state supports NROM only.');
    fresh.fromJSON(JSON.parse(json));
    if (fresh.rom.mapperType !== 0 || JSON.stringify(fresh.toJSON()) !== json) throw new Error('NES state did not round-trip exactly.');
    fresh.ppu.clipToTvSize = false;
    return fresh;
  }
  const alive = () => { if (disposed) throw new Error('NES core is disposed.'); };
  const releaseKeys = () => {
    if (disposed) return;
    for (const button of Object.values(NES_KEYS)) nes.buttonUp(1, button);
  };
  const debugSupported=nes.rom.mapperType===0;
  function memoryAddress(address){
    if(!Number.isInteger(address)||address<0||address>0x7f0)throw new RangeError('NES debug memory must be within internal RAM.');
  }
  function snapshot(address,reason,pc=nesOpcodeAddress(nes.cpu),watchAddresses=[],watchHit=null){
    memoryAddress(address);
    const cpu=nes.cpu;
    return {reason,pc,a:cpu.REG_ACC,x:cpu.REG_X,y:cpu.REG_Y,sp:cpu.REG_SP&255,p:cpu.getStatus(),
      address,ram:Uint8Array.from(cpu.mem.slice(address,address+16)),
      fetchBytes:pc>=0x8000?Uint8Array.from(cpu.mem.slice(pc,Math.min(pc+24,65536))):null,
      patternBytes:Uint8Array.from(nes.ppu.vramMem.slice(0,8192)),canStepOut:!!runner?.trackedCall(),
      watches:watchAddresses.map(address=>({address,value:cpu.mem[address]})),watchHit};
  }
  function result(debug){
    return {rgba:latest?nesFrameToRGBA(latest):null,frames,audio:pcm.slice(0,audioLength),sampleRate:48000,debug};
  }
  function configuration(breakpoints,watches){
    if(!Array.isArray(breakpoints)||breakpoints.length>32||breakpoints.some(a=>!Number.isInteger(a)||a<0x8000||a>0xffff)||
       !Array.isArray(watches)||watches.length>8||watches.some(a=>!Number.isInteger(a)||a<0||a>0x7ff)||
       (!debugSupported&&(breakpoints.length||watches.length)))throw new RangeError('Invalid NES debugger configuration.');
    return new Set(breakpoints);
  }
  return {
    debugSupported,
    frame(count = 1, breakpoints = [], watches=[], watchChanges=false) {
      alive();
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new Error('NES frame batch must be between 1 and 3.');
      const stops=configuration(breakpoints,watches);
      latest=null; audioLength=0; atBoundary=false;
      if((breakpoints.length||watchChanges&&watches.length)&&!runner)runner=createNesInstructionRunner(nes,frames);
      if(runner){
        for(let i=0;i<count;i++){
          const stop=runner.run('frame',stops,watchChanges?watches:[]);frames=stop.frames;
          if(stop.reason!=='frame')return result(snapshot(0,stop.reason,stop.pc,watches,stop.watchHit));
        }
      }else for(let i=0;i<count;i++){nes.frame();frames++;}
      if(!latest)throw new Error('NES runtime produced no frame.');
      atBoundary=true;
      return result(null);
    },
    debug(mode,address,breakpoints=[],watches=[],watchChanges=false){
      alive();
      if(!debugSupported||!['step','over','out','inspect'].includes(mode))throw new Error('Unsupported NES debug request.');
      memoryAddress(address);
      latest=null;audioLength=0;
      const stops=configuration(breakpoints,watches);
      runner??=createNesInstructionRunner(nes,frames);
      if(mode==='inspect')return result(snapshot(address,'paused',undefined,watches));
      atBoundary=false;
      const stop=runner.runCommand(mode,stops,watchChanges?watches:[]);frames=stop.frames;
      return result(snapshot(address,stop.reason,stop.pc,watches,stop.watchHit));
    },
    key(code, down) {
      alive();
      if (typeof down !== 'boolean') throw new TypeError('NES key expects a boolean state.');
      if (!Object.hasOwn(NES_KEYS, code)) return false;
      if (down) nes.buttonDown(1, NES_KEYS[code]); else nes.buttonUp(1, NES_KEYS[code]);
      return true;
    },
    releaseKeys,
    playStateSupported: nes.rom.mapperType === 0,
    // Serializes with JSNES toJSON; never mutates the live core.
    captureState() {
      alive();
      if (nes.rom.mapperType !== 0) throw new Error('NES play state supports NROM only.');
      if (!atBoundary) throw new Error('NES play state can only be captured at a frame boundary.');
      const json = JSON.stringify(nes.toJSON());
      if (typeof json !== 'string' || json.length > STATE_MAX_CHARS) throw new Error('NES state is missing or too large.');
      verifiedFresh(json);
      return {version: 1, mapper: 0, romLength, romSum, frames, json};
    },
    // Builds and verifies a fresh core first; swaps only after every check passes.
    restoreState(state) {
      alive();
      if (!state || state.version !== 1 || state.mapper !== 0 || state.romLength !== romLength || state.romSum !== romSum ||
          !Number.isSafeInteger(state.frames) || state.frames < 0 || typeof state.json !== 'string' || state.json.length > STATE_MAX_CHARS)
        throw new Error('NES state does not match the loaded cartridge.');
      const fresh = verifiedFresh(state.json);
      releaseKeys();
      nes = fresh; runner = null; frames = state.frames; audioLength = 0; atBoundary = true;
      return {frames};
    },
    // Minimal read-only sprite observation: a fixed 256-byte copy of the live PPU OAM
    // plus the four sprite-related PPU flags. Only valid at a completed frame boundary
    // (never after a mid-frame debugger stop). No JSON, no fresh core and no references
    // into the PPU leave this function; the caller owns the returned copy.
    readSpriteOam() {
      alive();
      if (nes.rom.mapperType !== 0) throw new Error('NES sprite observation supports NROM only.');
      if (!atBoundary || frames < 1) throw new Error('NES sprite observation needs a completed frame.');
      const ppu = nes.ppu, oam = ppu.spriteMem;
      if (!oam || oam.length !== 256) throw new Error('NES sprite memory is unavailable.');
      const flags = [ppu.f_spVisibility, ppu.f_spriteSize, ppu.f_spClipping, ppu.f_bgClipping];
      if (flags.some(flag => flag !== 0 && flag !== 1)) throw new Error('NES sprite observation found malformed PPU flags.');
      const copy = new Uint8Array(256);
      for (let i = 0; i < 256; i++) {
        const byte = oam[i];
        if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new Error('NES sprite memory is malformed.');
        copy[i] = byte;
      }
      return {frames, spritesVisible: flags[0] === 1, tall: flags[1] === 1,
        clipLeft: flags[2] === 0 || flags[3] === 0, oam: copy};
    },
    // Read-only CPU address-space snapshot for original hardware diagnostics.
    // No mutable references, debugger writes or alternate execution path.
    inspect(address = 0, length = 128) {
      alive();
      if (!Number.isInteger(address) || !Number.isInteger(length) || address < 0 || length < 1 || address + length > 65536) throw new RangeError('Invalid NES memory range.');
      return {frames, mapper: nes.rom.mapperType, ram: Uint8Array.from(nes.cpu.mem.slice(address, address + length))};
    },
    dispose() { if (!disposed) releaseKeys(); disposed = true; latest = null; nes = null; },
  };
}
