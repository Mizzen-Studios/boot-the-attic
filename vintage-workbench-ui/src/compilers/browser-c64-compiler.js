import { runWorkerBuild } from './browser-worker-runner.js';

/** @type {import('./browser-worker-runner.js').WorkerRunTarget} */
const target = {
  createWorker: () => new Worker(new URL('./c64-compiler-worker.js', import.meta.url), { type: 'module', name: 'second-life-ca65-c64' }),
  maxBytes: 65536,
  messages: {
    empty: 'Enter C64 ca65 assembly source.',
    tooLarge: 'Source exceeds the 64 KiB limit.',
    failed: 'C64 compilation failed.',
    loadFailed: 'The local C64 compiler could not load.',
    unreadable: 'The local C64 compiler returned an unreadable result.',
  },
};

/**
 * @param {unknown} source
 * @param {import('./browser-worker-runner.js').WorkerRunOptions} [options]
 * @returns {Promise<import('./browser-worker-runner.js').NativeCompilerBuild>}
 */
export function compileC64(source, options = {}) {
  return runWorkerBuild(target, source, options);
}
