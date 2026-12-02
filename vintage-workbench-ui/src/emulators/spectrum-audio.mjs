// Bounded local Web Audio playback for the 48K beeper. Created only from an
// explicit user gesture. PCM comes from real ULA writes, never a canned tune.
// Graph: buffer source -> high-pass filter -> master gain (volume) -> destination.
export function createSpectrumAudio({createContext = () => {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) throw new Error('Web Audio is unavailable.');
  return new Audio();
}} = {}) {
  const context = createContext(), sources = new Set();
  let next = 0, disposed = false;
  let filter, gain;
  const BASE_GAIN = 0.35; // loudness at volume 1; setVolume(0..1) scales this
  try {
    filter = context.createBiquadFilter();
    filter.type = 'highpass'; filter.frequency.value = 20;
    gain = context.createGain(); gain.gain.value = BASE_GAIN;
    filter.connect(gain); gain.connect(context.destination);
  } catch (error) {
    try { filter?.disconnect(); gain?.disconnect(); } catch {}
    Promise.resolve(context.close()).catch(() => {});
    throw error;
  }
  function clear() {
    for (const source of sources) { source.onended = null; try { source.stop(); } catch {} source.disconnect(); }
    sources.clear(); next = 0;
  }
  return {
    async resume() { if (disposed) return; await context.resume(); },
    silence() { if (disposed) return; clear(); },
    setVolume(volume) {
      if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Invalid Spectrum volume.');
      if (!disposed) gain.gain.value = BASE_GAIN * volume;
    },
    play(samples, sampleRate) {
      if (disposed || context.state !== 'running' || !samples.length) return;
      if (!(samples instanceof Float32Array) || samples.length > 4096 || sampleRate !== 44100) throw new Error('Invalid Spectrum audio buffer.');
      if (next > context.currentTime + 0.25) clear();
      next = Math.max(next, context.currentTime + 0.01);
      const buffer = context.createBuffer(1, samples.length, sampleRate);
      buffer.getChannelData(0).set(samples);
      const source = context.createBufferSource(); source.buffer = buffer; source.connect(filter);
      sources.add(source); source.onended = () => { sources.delete(source); source.disconnect(); };
      source.start(next); next += samples.length / sampleRate;
    },
    dispose() { if (disposed) return; clear(); disposed = true; filter.disconnect(); gain.disconnect(); context.close().catch(() => {}); },
  };
}
