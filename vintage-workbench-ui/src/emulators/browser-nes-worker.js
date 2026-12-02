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
// Read-only sprite observation from a direct, fixed-size live OAM copy taken by the
// core at a completed frame boundary. Screen coordinates follow the PPU: x is the
// OAM X byte, y is the OAM Y byte + 1 (sprites render one line low).
// Any missing, malformed or hidden state throws so the caller fails closed.
function observeSprites(sample) {
  if (!sample || !Number.isSafeInteger(sample.frames) || sample.frames < 1 || !(sample.oam instanceof Uint8Array) || sample.oam.length !== 256)
    throw new Error('NES sprite observation needs a completed frame.');
  if (!sample.spritesVisible) throw new Error('NES sprites are disabled.');
  const oam = sample.oam, height = sample.tall ? 16 : 8;
  // JSNES blanks the left 8 columns when either layer's left clipping is off.
  const clipLeft = sample.clipLeft;
  const sprites = [];
  for (let index = 0; index < 64; index++) {
    const y = oam[index * 4] + 1, tile = oam[index * 4 + 1], attributes = oam[index * 4 + 2], x = oam[index * 4 + 3];
    if (y >= 240 || (clipLeft && x === 0)) continue; // Entirely off-screen or clipped.
    sprites.push({index, x, y, width: 8, height, tile, palette: attributes & 3,
      behindBackground: (attributes & 0x20) !== 0, flipH: (attributes & 0x40) !== 0, flipV: (attributes & 0x80) !== 0});
  }
  return {frames: sample.frames, spriteSize: height, sprites};
}
// Opt-in startup sample for one sprite, taken from the frame response that just finished.
// Reads the live OAM only; it never runs a frame. Returns null (no sample) when the window
// has passed, a debugger stop occurred, sprites are disabled, or the sprite is off-screen
// or clipped, so the caller never receives an invented position.
const STARTUP_SAMPLE_FRAMES = 30;
// An optional tile is an identity filter: a different tile is a silent no-sample, so the
// adapter keeps asking within the same bounded window without extra frames.
function sampleStartupSprite(index, result, tile) {
  if (tile !== undefined && (!Number.isInteger(tile) || tile < 0 || tile > 255)) return null;
  if (!Number.isInteger(index) || index < 0 || index > 63 || result.debug || !result.rgba ||
      !Number.isSafeInteger(result.frames) || result.frames < 1 || result.frames > STARTUP_SAMPLE_FRAMES) return null;
  try {
    const sample = core.readSpriteOam();
    if (sample.frames !== result.frames || !sample.spritesVisible) return null;
    const y = sample.oam[index * 4] + 1, x = sample.oam[index * 4 + 3];
    if (y >= 240 || (sample.clipLeft && x === 0)) return null;
    if (tile !== undefined && sample.oam[index * 4 + 1] !== tile) return null;
    const attributes = sample.oam[index * 4 + 2];
    return {index, frames: sample.frames, x, y, width: 8, height: sample.tall ? 16 : 8, tile: sample.oam[index * 4 + 1],
      palette: attributes & 3, behindBackground: (attributes & 0x20) !== 0, flipH: (attributes & 0x40) !== 0, flipV: (attributes & 0x80) !== 0};
  } catch { return null; }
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
      const result=core.frame(message.count,message.breakpoints,message.watches,message.watchChanges);
      if(message.sprite!==undefined){
        const startupSprite=sampleStartupSprite(message.sprite,result,message.spriteTile);
        if(startupSprite)result.startupSprite=startupSprite;
      }
      sendResult('frame',message.id,result);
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
        self.postMessage({type: 'sprites', id: message.id, ...observeSprites(core.readSpriteOam())});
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
