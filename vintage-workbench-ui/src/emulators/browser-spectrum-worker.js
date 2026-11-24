// Disposable worker owns every CPU cycle. Adapter bounds batches and watchdogs.
import {createSpectrumCore} from './spectrum-core.mjs';
let core = null;
self.onmessage = async event => {
  const message = event.data;
  try {
    if (!message || typeof message !== 'object') throw new Error('Invalid Spectrum worker message.');
    if (message.type === 'load') {
      core?.dispose(); core = await createSpectrumCore(message.program, {rom:message.rom,format:message.format});
      self.postMessage({type: 'ready'});
    } else if (message.type === 'frame') {
      if (!core) throw new Error('Spectrum SNA has not been loaded.');
      const result = core.frame(message.count, message.breakpoints, message.address);
      self.postMessage({type: 'frame', id: message.id, ...result}, [result.rgba?.buffer,result.audio.buffer,result.debug?.ram.buffer,result.debug?.opcode.buffer,result.debug?.fetchBytes?.buffer,result.debug?.screenBytes.buffer].filter(Boolean));
    } else if (message.type === 'debug') {
      if (!core) throw new Error('Spectrum SNA has not been loaded.');
      const result = core.debug(message.mode, message.address);
      self.postMessage({type: 'debug', id: message.id, ...result}, [result.rgba?.buffer,result.audio.buffer,result.debug.ram.buffer,result.debug.opcode.buffer,result.debug.fetchBytes?.buffer,result.debug.screenBytes.buffer].filter(Boolean));
    } else if (message.type === 'key') {
      if (!core) throw new Error('Spectrum SNA has not been loaded.');
      core.key(message.code, message.down);
    } else if (message.type === 'release') core?.releaseKeys();
    else throw new Error('Unknown Spectrum worker command.');
  } catch (error) {
    core?.dispose(); core = null;
    self.postMessage({type: 'error', error: String(error.message || error).slice(0, 1000)});
  }
};
