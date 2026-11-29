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
