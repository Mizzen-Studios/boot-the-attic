import { runWorkerBuild } from './browser-worker-runner.js';

/** @type {import('./browser-worker-runner.js').WorkerRunTarget} */
const target = {
  createWorker: () => new Worker(new URL('./cc65-worker.js', import.meta.url), { type: 'module', name: 'second-life-ca65' }),
  maxBytes: 65536,
  messages: {
    empty: 'Enter NES ca65 assembly source.',
    tooLarge: 'Source exceeds the 64 KiB limit.',
    failed: 'NES compilation failed.',
    loadFailed: 'The local NES compiler could not load.',
    unreadable: 'The local NES compiler returned an unreadable result.',
  },
};

/**
 * @param {unknown} source
 * @param {import('./browser-worker-runner.js').WorkerRunOptions} [options]
 * @returns {Promise<import('./browser-worker-runner.js').NativeCompilerBuild>}
 */
export function compileNes(source, options = {}) {
  return runWorkerBuild(target, source, options);
}
