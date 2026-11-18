import { runWorkerBuild } from './browser-worker-runner.js';

/** @type {import('./browser-worker-runner.js').WorkerRunTarget} */
const target = {
  createWorker: () => new Worker(new URL('./atari2600-compiler-worker.js', import.meta.url), { type: 'module', name: 'second-life-ca65-atari2600' }),
  maxBytes: 65536,
  messages: {
    empty: 'Enter Atari 2600 ca65 assembly source.',
    tooLarge: 'Source exceeds the 64 KiB limit.',
    failed: 'Atari2600 compilation failed.',
    loadFailed: 'The local Atari 2600 compiler could not load.',
    unreadable: 'The local Atari 2600 compiler returned an unreadable result.',
  },
};

/**
 * @param {unknown} source
 * @param {import('./browser-worker-runner.js').WorkerRunOptions} [options]
 * @returns {Promise<import('./browser-worker-runner.js').NativeCompilerBuild>}
 */
export function compileAtari2600(source, options = {}) {
  return runWorkerBuild(target, source, options);
}
