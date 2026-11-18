import { runWorkerBuild } from './browser-worker-runner.js';

/** @type {import('./browser-worker-runner.js').WorkerRunTarget} */
const target = {
  createWorker: () => new Worker(new URL('./spectrum-compiler-worker.js', import.meta.url), { type: 'module', name: 'second-life-z80-spectrum' }),
  maxBytes: 32768,
  messages: {
    empty: 'Enter Spectrum z80 assembly source.',
    tooLarge: 'Source exceeds the 32 KiB limit.',
    failed: 'Spectrum compilation failed.',
    loadFailed: 'The local Spectrum compiler could not load.',
    unreadable: 'The local Spectrum compiler returned an unreadable result.',
  },
};

/**
 * @param {unknown} source
 * @param {import('./browser-worker-runner.js').WorkerRunOptions} [options]
 * @returns {Promise<import('./browser-worker-runner.js').SpectrumCompilerBuild>}
 */
export function compileSpectrum(source, options = {}) {
  return runWorkerBuild(target, source, options);
}
