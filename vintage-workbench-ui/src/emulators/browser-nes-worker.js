// No timers or animation loop live here. The owning adapter sends bounded work
// and terminates this disposable Worker if the core hangs or the user stops.
import {createNesCore} from './nes-core.mjs';
let core = null;
function sendResult(type,id,result){
  const transfer=[result.audio.buffer];
  if(result.rgba)transfer.push(result.rgba.buffer);
  if(result.debug){
    transfer.push(result.debug.ram.buffer,result.debug.patternBytes.buffer);
    if(result.debug.fetchBytes)transfer.push(result.debug.fetchBytes.buffer);
  }
  self.postMessage({type,id,...result},transfer);
}
// Read-only sprite observation derived from the core's verified frame-boundary
// snapshot (JSNES PPU OAM plus $2000/$2001 flags). Screen coordinates follow the
// PPU: x is the OAM X byte, y is the OAM Y byte + 1 (sprites render one line low).
// Any missing, malformed or hidden state throws so the caller fails closed.
function oamBytes(value, length) {
  const isArray = Array.isArray(value);
  if (!isArray && (value === null || typeof value !== 'object')) throw new Error('NES sprite memory is unavailable.');
  if ((isArray ? value.length : Object.keys(value).length) !== length) throw new Error('NES sprite memory is unavailable.');
  const bytes = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    const byte = value[i];
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new Error('NES sprite memory is malformed.');
    bytes[i] = byte;
  }
  return bytes;
}
function observeSprites(state) {
  if (!state || state.version !== 1 || state.mapper !== 0 || !Number.isSafeInteger(state.frames) || typeof state.json !== 'string')
    throw new Error('NES sprite observation needs a supported frame snapshot.');
  if (state.frames < 1) throw new Error('NES sprite observation needs a completed frame.');
  const ppu = JSON.parse(state.json)?.ppu;
  if (!ppu || typeof ppu !== 'object') throw new Error('NES sprite observation could not read the PPU.');
  for (const flag of ['f_spVisibility', 'f_spriteSize', 'f_spClipping', 'f_bgClipping'])
    if (ppu[flag] !== 0 && ppu[flag] !== 1) throw new Error('NES sprite observation found malformed PPU flags.');
  if (ppu.f_spVisibility !== 1) throw new Error('NES sprites are disabled.');
  const oam = oamBytes(ppu.spriteMem, 256);
  const height = ppu.f_spriteSize === 1 ? 16 : 8;
  // JSNES blanks the left 8 columns when either layer's left clipping is off.
  const clipLeft = ppu.f_spClipping === 0 || ppu.f_bgClipping === 0;
  const sprites = [];
  for (let index = 0; index < 64; index++) {
    const y = oam[index * 4] + 1, tile = oam[index * 4 + 1], attributes = oam[index * 4 + 2], x = oam[index * 4 + 3];
    if (y >= 240 || (clipLeft && x === 0)) continue; // Entirely off-screen or clipped.
    sprites.push({index, x, y, width: 8, height, tile, palette: attributes & 3,
      behindBackground: (attributes & 0x20) !== 0, flipH: (attributes & 0x40) !== 0, flipV: (attributes & 0x80) !== 0});
  }
  return {frames: state.frames, spriteSize: height, sprites};
}
self.onmessage = event => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid NES worker message.');
    if (message.type === 'load') {
      core?.dispose(); core = createNesCore(message.program);
      self.postMessage({type: 'ready',debugSupported:core.debugSupported,playStateSupported:core.playStateSupported});
    } else if (message.type === 'frame') {
      if (!core) throw new Error('NES cartridge has not been loaded.');
      sendResult('frame',message.id,core.frame(message.count,message.breakpoints,message.watches,message.watchChanges));
    } else if(message.type==='debug'){
      if(!core)throw new Error('NES cartridge has not been loaded.');
      sendResult('debug',message.id,core.debug(message.mode,message.address,message.breakpoints,message.watches,message.watchChanges));
    } else if (message.type === 'key') {
      if (!core) throw new Error('NES cartridge has not been loaded.');
      core.key(message.code, message.down);
    } else if (message.type === 'release') {
      core?.releaseKeys();
    } else if (message.type === 'sprites') {
      // Observation failures are reported without disposing the active core.
      try {
        if (!core) throw new Error('NES cartridge has not been loaded.');
        if (!Number.isSafeInteger(message.id)) throw new Error('Invalid NES sprite request.');
        self.postMessage({type: 'sprites', id: message.id, ...observeSprites(core.captureState())});
      } catch (error) {
        self.postMessage({type: 'spritesError', id: Number.isSafeInteger(message.id) ? message.id : -1,
          error: String(error.message || error).slice(0, 500)});
      }
    } else if (message.type === 'capture' || message.type === 'restore') {
      // Snapshot failures are reported without disposing the active core.
      try {
        if (!core) throw new Error('NES cartridge has not been loaded.');
        if (!Number.isSafeInteger(message.id)) throw new Error('Invalid NES state request.');
        if (message.type === 'capture') self.postMessage({type: 'captured', id: message.id, state: core.captureState()});
        else { const {frames} = core.restoreState(message.state); self.postMessage({type: 'restored', id: message.id, frames}); }
      } catch (error) {
        self.postMessage({type: 'stateError', id: Number.isSafeInteger(message.id) ? message.id : -1,
          error: String(error.message || error).slice(0, 500)});
      }
    } else throw new Error('Unknown NES worker command.');
  } catch (error) {
    core?.dispose(); core = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
