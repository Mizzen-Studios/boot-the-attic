// No timers or animation loop live here. The owning adapter sends bounded work
// and terminates this disposable Worker if the core hangs or the user stops.
import {createNesCore} from './nes-core.mjs';
let core = null;
// Exact identity of a non-NROM cartridge, echoed to the adapter so it can prove the Worker holds the
// bytes it sent. NROM (mapper 0) has no identity and its messages are unchanged.
// Keep cartridgeDigest identical to nesCartridgeDigest in browser-nes.js (a test compares them).
let identity = null;
function cartridgeDigest(bytes) {
  let a = 0x811c9dc5, b = 5381;
  for (let i = 0; i < bytes.length; i++) {
    a = Math.imul(a ^ bytes[i], 0x01000193) >>> 0;
    b = (Math.imul(b, 33) ^ bytes[i]) >>> 0;
  }
  return `${a.toString(16).padStart(8, '0')}-${b.toString(16).padStart(8, '0')}`;
}
function identityOf(program) {
  if (!(program instanceof Uint8Array) || program.length < 8) return null;
  const mapper = (program[6] >> 4) | (program[7] & 0xf0);
  return mapper === 0 ? null : {mapper, length: program.length, digest: cartridgeDigest(program)};
}
// Ordinary save/restore is offered for NROM (identity null) and UxROM (mapper 2) only, whatever the core says.
const PLAY_STATE_MAPPERS = Object.freeze([2]);
const playStateAllowed = () => identity === null || PLAY_STATE_MAPPERS.includes(identity.mapper);
const PLAY_STATE_REFUSED = 'NES play state supports NROM and UxROM (mapper 2) only.';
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
      const next = identityOf(message.program);
      core?.dispose(); core = null; identity = null;
      core = createNesCore(message.program); identity = next;
      const ready = {type: 'ready',debugSupported:core.debugSupported,playStateSupported:core.playStateSupported&&playStateAllowed()};
      if (identity) ready.cartridge = identity;
      self.postMessage(ready);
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
        if (!playStateAllowed()) throw new Error(PLAY_STATE_REFUSED);
        if (message.type === 'capture') {
          const state = core.captureState();
          if (identity && state?.mapper !== identity.mapper) throw new Error('NES core recorded the wrong mapper in the state.');
          self.postMessage(identity ? {type: 'captured', id: message.id, state, cartridge: identity} : {type: 'captured', id: message.id, state});
        } else {
          if (identity && message.state?.mapper !== identity.mapper) throw new Error('NES state belongs to a different mapper.');
          const {frames} = core.restoreState(message.state);
          self.postMessage(identity ? {type: 'restored', id: message.id, frames, cartridge: identity} : {type: 'restored', id: message.id, frames});
        }
      } catch (error) {
        self.postMessage({type: 'stateError', id: Number.isSafeInteger(message.id) ? message.id : -1,
          error: String(error.message || error).slice(0, 500)});
      }
    } else throw new Error('Unknown NES worker command.');
  } catch (error) {
    core?.dispose(); core = null; identity = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
