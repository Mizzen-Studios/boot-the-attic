import { runWorkerBuild } from './browser-worker-runner.js';

/** @type {import('./browser-worker-runner.js').WorkerRunTarget} */
const target = {
  createWorker: () => new Worker(new URL('./atari800-compiler-worker.js', import.meta.url), { type: 'module', name: 'second-life-ca65-atari800' }),
  maxBytes: 65536,
  messages: {
    empty: 'Enter Atari800 ca65 assembly source.',
    tooLarge: 'Source exceeds the 64 KiB limit.',
    failed: 'Atari800 compilation failed.',
    loadFailed: 'The local Atari800 compiler could not load.',
    unreadable: 'The local Atari800 compiler returned an unreadable result.',
  },
};

/**
 * @param {unknown} source
 * @param {import('./browser-worker-runner.js').WorkerRunOptions} [options]
 * @returns {Promise<import('./browser-worker-runner.js').NativeCompilerBuild>}
 */
export function compileAtari800(source, options = {}) {
  return runWorkerBuild(target, source, options);
}
