// Bounded local Web Audio playback for the 48K beeper. Created only from an
// explicit user gesture. PCM comes from real ULA writes, never a canned tune.
export function createSpectrumAudio({createContext = () => {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) throw new Error('Web Audio is unavailable.');
  return new Audio();
}} = {}) {
  const context = createContext(), sources = new Set();
  let next = 0, disposed = false;
  const filter = context.createBiquadFilter();
  filter.type = 'highpass'; filter.frequency.value = 20;
  filter.connect(context.destination);
  function clear() {
    for (const source of sources) { source.onended = null; try { source.stop(); } catch {} source.disconnect(); }
    sources.clear(); next = 0;
  }
  return {
    async resume() { if (disposed) return; await context.resume(); },
    silence() { if (disposed) return; clear(); },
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
    dispose() { if (disposed) return; clear(); disposed = true; filter.disconnect(); context.close().catch(() => {}); },
  };
}
