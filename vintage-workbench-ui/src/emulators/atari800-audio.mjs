// Bounded local Web Audio playback of genuine emulator-core mono PCM (Atari800 POKEY by default).
// The adapter creates this sink only after an explicit Unmute user gesture.
// Other cores pass their own exact sample rate; Atari800 keeps 44100 Hz and the 4096-sample bound.
export function createAtari800Audio({createContext = () => {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) throw new Error('Web Audio is unavailable.');
  return new Audio();
}, sampleRate: expectedRate = 44100} = {}) {
  if (!Number.isInteger(expectedRate) || expectedRate < 8000 || expectedRate > 96000) throw new RangeError('Audio sample rate must be an integer from 8000 to 96000 Hz.');
  const context = createContext(), sources = new Set();
  let next = 0, disposed = false;
  const filter = context.createBiquadFilter();
  filter.type = 'highpass'; filter.frequency.value = 20;
  const gain = context.createGain(); gain.gain.value = 1;
  filter.connect(gain); gain.connect(context.destination);
  function clear() {
    for (const source of sources) {
      source.onended = null;
      try { source.stop(); } catch { /* The buffer may already have ended. */ }
      source.disconnect();
    }
    sources.clear(); next = 0;
  }
  return {
    async resume() { if (!disposed) await context.resume(); },
    silence() { if (!disposed) clear(); },
    setVolume(volume) {
      if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Invalid audio volume.');
      if (!disposed) gain.gain.value = volume;
    },
    play(samples, sampleRate) {
      if (disposed) return;
      if (!(samples instanceof Float32Array) || samples.length > 4096 || sampleRate !== expectedRate || samples.some(value => !Number.isFinite(value) || Math.abs(value) > 1)) throw new Error('Invalid Atari800 audio buffer.');
      if (context.state !== 'running' || !samples.length) return;
      // Never accumulate more than a quarter-second of stale playback.
      if (next + samples.length / sampleRate > context.currentTime + 0.25) clear();
      next = Math.max(next, context.currentTime + 0.01);
      const buffer = context.createBuffer(1, samples.length, sampleRate);
      buffer.getChannelData(0).set(samples);
      const source = context.createBufferSource(); source.buffer = buffer; source.connect(filter);
      sources.add(source); source.onended = () => { sources.delete(source); source.disconnect(); };
      source.start(next); next += samples.length / sampleRate;
    },
    dispose() {
      if (disposed) return;
      clear(); disposed = true; filter.disconnect(); gain.disconnect();
      try { Promise.resolve(context.close()).catch(() => {}); } catch { /* Cleanup is idempotent. */ }
    },
  };
}
