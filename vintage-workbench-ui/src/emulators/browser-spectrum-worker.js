// Disposable worker owns every CPU cycle. Adapter bounds batches and watchdogs.
import {createSpectrumCore, SPECTRUM_STARTUP_ATTRIBUTE_ADDRESS, SPECTRUM_STARTUP_ATTRIBUTE_FRAMES, SPECTRUM_STARTUP_CELL_BASE, SPECTRUM_STARTUP_CELL_COUNT} from './spectrum-core.mjs';
let core = null;
// The real core handle never leaves this worker. Only one latest slot exists; the adapter sees just its token.
let slot = null, nativeFrames = 0, tokenCounter = 0;
const playSupported = () => typeof core?.captureState === 'function' && typeof core?.restoreState === 'function';
const currentFrames = fallback => {
  let frames; try { frames = core.inspect?.().frames; } catch { frames = undefined; }
  return Number.isSafeInteger(frames) && frames >= 0 ? frames : fallback;
};
// Opt-in startup sample of the ULA attribute at 0x598F, read from live RAM right after the frame
// response that was just produced. It never runs a frame. Returns null (no sample) outside the early
// window, on a debugger stop, without a painted frame, or while the attribute is not bright (the
// reset value 0 is rejected), so the caller never receives an invented colour.
function sampleStartupAttribute(result) {
  if (!core || result.debug || !result.rgba || !Number.isSafeInteger(result.frames) || result.frames < 1 ||
      result.frames > SPECTRUM_STARTUP_ATTRIBUTE_FRAMES) return null;
  try {
    const sample = core.readStartupAttribute();
    if (sample.frames !== result.frames || sample.address !== SPECTRUM_STARTUP_ATTRIBUTE_ADDRESS ||
        !Number.isInteger(sample.attribute) || sample.attribute < 0 || sample.attribute > 255 || (sample.attribute & 0x40) === 0) return null;
    return {frames: sample.frames, address: sample.address, attribute: sample.attribute};
  } catch { return null; }
}
// Opt-in startup cell witness (the cell lesson). It scans all 768 live attribute bytes and reports a cell only when it is the single
// non-zero one, so no address is assumed. The window is one contiguous run of single completed, painted frames from frame 1, and the
// first frame in which any attribute is non-zero decides it: exactly one bright cell is reported, anything else (several cells, a
// non-bright byte, boot garbage) ends the witness with no sample. A frame that was not asked for, a skipped frame, a debugger stop,
// a restore or any key press also ends it for good, so a later or moved cell can never stand in for the startup one.
let cellWatch = null;
function sampleStartupCell(message, result) {
  const watch = cellWatch;
  if (!core || !watch || watch.ended) return null;
  const frames = result.frames;
  if (message.startupCell !== true || message.count !== 1 || result.debug || !result.rgba || !Number.isSafeInteger(frames) ||
      frames !== watch.next || frames > SPECTRUM_STARTUP_ATTRIBUTE_FRAMES) { watch.ended = true; return null; }
  try {
    const scan = core.readStartupCell();
    if (scan.frames !== frames || !Number.isInteger(scan.cells)) { watch.ended = true; return null; }
    if (scan.cells === 0) { watch.next = frames + 1; return null; }
    watch.ended = true;
    if (scan.cells !== 1) return null;
    const {address, attribute, row, column} = scan, offset = address - SPECTRUM_STARTUP_CELL_BASE;
    if (!Number.isInteger(address) || offset < 0 || offset >= SPECTRUM_STARTUP_CELL_COUNT || !Number.isInteger(attribute) || attribute < 0 || attribute > 255 ||
        (attribute & 0x40) === 0 || row !== offset >> 5 || column !== (offset & 31)) return null;
    return {frames, address, attribute, row, column};
  } catch { watch.ended = true; return null; }
}
const endCellWatch = () => { if (cellWatch) cellWatch.ended = true; };
self.onmessage = async event => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid Spectrum worker message.');
    if (message.type === 'load') {
      core?.dispose(); slot = null; nativeFrames = 0; cellWatch = {next: 1, ended: false};
      core = await createSpectrumCore(message.program, {rom:message.rom,format:message.format});
      self.postMessage({type: 'ready', playStateSupported: playSupported(), debugAdvancedSupported: core.debugAdvancedSupported === true, debugWatchesSupported: core.debugWatchesSupported === true});
    } else if (message.type === 'capture') {
      if (!core) throw new Error('Spectrum SNA has not been loaded.');
      if (!playSupported()) throw new Error('Spectrum core does not support play state.');
      let handle, frames;
      try {
        handle = core.captureState();
        if (handle === undefined || handle === null) throw new Error('Spectrum core returned no play state.');
        frames = currentFrames(nativeFrames);
      } catch (error) {
        // Ordinary failed snapshot: keep the worker and the previous slot.
        self.postMessage({type: 'capture', id: message.id, ok: false, error: String(error.message || error).slice(0, 300)});
        return;
      }
      slot = {handle, token: `s${++tokenCounter}`, frames};
      self.postMessage({type: 'capture', id: message.id, ok: true, token: slot.token, frames});
    } else if (message.type === 'restore') {
      if (!core) throw new Error('Spectrum SNA has not been loaded.');
      if (!playSupported()) throw new Error('Spectrum core does not support play state.');
      if (!slot || message.token !== slot.token) {
        self.postMessage({type: 'restore', id: message.id, ok: false, error: 'Spectrum play state is no longer available.'});
        return;
      }
      // A throwing restore may leave the core half-written, so it falls through to the fatal handler.
      // A restore replaces the frame counter and memory: the startup cell witness is over.
      endCellWatch();
      if (core.restoreState(slot.handle) !== true) throw new Error('Spectrum play state restore failed.');
      nativeFrames = slot.frames;
      const frames = currentFrames(slot.frames);
      if (frames !== slot.frames) throw new Error('Spectrum restored an unexpected frame counter.');
      self.postMessage({type: 'restore', id: message.id, ok: true, frames});
    } else if (message.type === 'frame') {
      if (!core) throw new Error('Spectrum SNA has not been loaded.');
      const watching = message.watches !== undefined;
      if (watching && core.debugWatchesSupported !== true) throw new Error('Spectrum core does not support debug watches.');
      const result = watching ? core.frame(message.count, message.breakpoints, message.address, message.watches, message.watchChanges === true)
        : core.frame(message.count, message.breakpoints, message.address);
      if (Number.isSafeInteger(result.frames)) nativeFrames = result.frames;
      if (message.startupAttribute === true) {
        const startupAttribute = sampleStartupAttribute(result);
        if (startupAttribute) result.startupAttribute = startupAttribute;
      }
      const startupCell = sampleStartupCell(message, result);
      if (startupCell) result.startupCell = startupCell;
      self.postMessage({type: 'frame', id: message.id, ...result}, [result.rgba?.buffer,result.audio.buffer,result.debug?.ram.buffer,result.debug?.opcode.buffer,result.debug?.fetchBytes?.buffer,result.debug?.screenBytes.buffer].filter(Boolean));
    } else if (message.type === 'debug') {
      if (!core) throw new Error('Spectrum SNA has not been loaded.');
      endCellWatch();
      const advanced = message.mode === 'over' || message.mode === 'out';
      if (advanced && core.debugAdvancedSupported !== true) throw new Error('Spectrum core does not support advanced debugging.');
      const watching = message.watches !== undefined;
      if (watching && core.debugWatchesSupported !== true) throw new Error('Spectrum core does not support debug watches.');
      const result = watching ? core.debug(message.mode, message.address, message.breakpoints ?? [], message.watches, message.watchChanges === true)
        : advanced ? core.debug(message.mode, message.address, message.breakpoints) : core.debug(message.mode, message.address);
      if (Number.isSafeInteger(result.frames)) nativeFrames = result.frames;
      self.postMessage({type: 'debug', id: message.id, ...result}, [result.rgba?.buffer,result.audio.buffer,result.debug.ram.buffer,result.debug.opcode.buffer,result.debug.fetchBytes?.buffer,result.debug.screenBytes.buffer].filter(Boolean));
    } else if (message.type === 'key') {
      if (!core) throw new Error('Spectrum SNA has not been loaded.');
      // Any key press may move the lit square, so it ends the startup cell witness.
      if (message.down === true) endCellWatch();
      core.key(message.code, message.down);
    } else if (message.type === 'release') core?.releaseKeys();
    else throw new Error('Unknown Spectrum worker command.');
  } catch (error) {
    core?.dispose(); core = null; slot = null; cellWatch = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
