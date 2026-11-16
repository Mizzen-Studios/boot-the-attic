// Local stereo APU playback. Construction must originate from an explicit gesture.
export function validateNesAudio(samples, sampleRate) {
  if (!(samples instanceof Float32Array) || samples.length > 8192 || samples.length % 2 || sampleRate !== 48000 || samples.some(x => !Number.isFinite(x) || Math.abs(x) > 1)) throw new Error('Invalid NES audio buffer.');
}
export function createNesAudio({createContext = () => {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) throw new Error('Web Audio is unavailable.');
  return new Audio();
}} = {}) {
  const context = createContext(), sources = new Set();
  let next = 0, disposed = false;
  let gain;
  try { gain = context.createGain(); gain.gain.value = 0.35; gain.connect(context.destination); }
  catch (error) { try { gain?.disconnect(); } catch {} Promise.resolve(context.close()).catch(() => {}); throw error; }
  function clear() {
    for (const source of sources) { source.onended = null; try { source.stop(); } catch {} source.disconnect(); }
    sources.clear(); next = 0;
  }
  return {
    async resume() { if (disposed) throw new Error('NES audio is disposed.'); await context.resume(); if (disposed || context.state !== 'running') throw new Error('Browser did not enable sound.'); },
    silence() { if (!disposed) clear(); },
    setVolume(volume) { if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Invalid NES volume.'); if (!disposed) gain.gain.value = volume; },
    play(samples, sampleRate) {
      validateNesAudio(samples, sampleRate);
      if (disposed || context.state !== 'running' || !samples.length) return;
      if (next > context.currentTime + 0.15 || sources.size >= 16) clear();
      next = Math.max(next, context.currentTime + 0.01);
      const frames = samples.length / 2, buffer = context.createBuffer(2, frames, sampleRate);
      const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
      for (let i = 0; i < frames; i++) { left[i] = samples[i * 2]; right[i] = samples[i * 2 + 1]; }
      const source = context.createBufferSource(); source.buffer = buffer; source.connect(gain);
      sources.add(source); source.onended = () => { sources.delete(source); source.disconnect(); };
      try { source.start(next); } catch (error) { sources.delete(source); source.disconnect(); throw error; }
      next += frames / sampleRate;
    },
    dispose() { if (disposed) return; clear(); disposed = true; gain.disconnect(); context.close().catch(() => {}); },
  };
}
