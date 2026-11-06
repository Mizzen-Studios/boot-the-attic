// SECOND LIFE integration of the unmodified Javatari 6502/TIA/RIOT hardware.
// No BIOS, DOM, network, original Atari ROMs or high-level game simulation.
import jt from '../vendor/javatari/hardware.mjs';
import {ATARI2600_WIDTH, ATARI2600_HEIGHT, ATARI2600_KEYS, validateAtari2600ROM} from './atari2600-format.mjs';
export function createAtari2600Core(program) {
  const bytes = validateAtari2600ROM(program).slice();
  let disposed = false, frames = 0, line = 0, lastLines = 0;
  const pixels = new Uint32Array(ATARI2600_WIDTH * ATARI2600_HEIGHT);
  const cpu = new jt.M6502(), pia = new jt.Pia(), ram = new jt.Ram(), tia = new jt.Tia(cpu, pia);
  const bus = new jt.Bus(cpu, tia, pia, ram);
  const monitor = {
    setVideoStandard() {}, videoSignalOff() {}, showOSD() {}, refresh() {},
    currentLine() { return line; },
    nextLine(source, vsync) {
      // The NTSC homebrew lane uses 3 sync + 37 blank + 192 visible lines.
      // Keep horizontal TIA clocks 68..227, one native pixel per clock.
      if (line >= 40 && line < 40 + ATARI2600_HEIGHT) pixels.set(source.subarray ? source.subarray(68,228) : source.slice(68,228), (line - 40) * ATARI2600_WIDTH);
      line++;
      if ((vsync && line >= 250) || line >= 300) { lastLines = line; line = 0; return true; }
      return false;
    },
  };
  tia.getVideoOutput().connectMonitor(monitor);
  tia.setVideoStandard(jt.VideoStandard.NTSC);
  // Audio chips continue to tick, but this lane deliberately opens no output device.
  const audio = new Set();
  tia.getAudioOutput().connectAudioSocket({
    connectAudioSignal(signal) { signal.setFps(60); audio.add(signal); },
    disconnectAudioSignal(signal) { audio.delete(signal); },
    audioClockPulse() { for (const signal of audio) signal.audioClockPulse(); },
  });
  bus.setCartridge(new jt.Cartridge4K({content:bytes}, {name:'4K'}));
  bus.powerOn();
  const alive = () => { if (disposed) throw new Error('Atari 2600 core is disposed.'); };
  const control = (code, down) => { pia.controlStateChanged(code, down); tia.controlStateChanged(code, down); };
  const releaseKeys = () => { if (!disposed) for (const code of Object.values(ATARI2600_KEYS)) control(code, false); };
  return {
    frame(count = 1) {
      alive();
      if (!Number.isInteger(count) || count < 1 || count > 3) throw new Error('Atari 2600 frame batch must be between 1 and 3.');
      for (let n = 0; n < count; n++) {
        pixels.fill(0xff000000); tia.frame(); frames++;
        for (const signal of audio) { signal.audioFinishFrame(); signal.flush(); }
      }
      const rgba = new Uint8ClampedArray(pixels.length * 4);
      // Upstream palette words use ABGR for browser ImageData. Do not rely on host endian.
      for (let i = 0; i < pixels.length; i++) { const p = pixels[i], j = i * 4; rgba[j] = p & 255; rgba[j+1] = p >>> 8 & 255; rgba[j+2] = p >>> 16 & 255; rgba[j+3] = 255; }
      return {rgba, frames, scanlines:lastLines};
    },
    key(code, down) {
      alive(); if (typeof down !== 'boolean') throw new TypeError('Atari 2600 key expects a boolean state.');
      if (!Object.hasOwn(ATARI2600_KEYS, code)) return false;
      control(ATARI2600_KEYS[code], down); return true;
    },
    releaseKeys,
    // Read-only hardware inspection for reproducible Node evidence, not a forced CPU entry.
    read(address) { alive(); if (!Number.isInteger(address) || address < 0 || address > 65535) throw new RangeError('Invalid Atari address.'); return bus.read(address); },
    dispose() { if (!disposed) { releaseKeys(); bus.powerOff(); disposed = true; pixels.fill(0); } },
  };
}
