// Node bridge runs the exact browser worker/core, not a substitute emulator.
// It cannot establish browser Worker loading, CSP, Canvas, or WebGL behavior.
import {parentPort} from 'node:worker_threads';
globalThis.self = {postMessage: (data, transfer) => parentPort.postMessage(data, transfer)};
await import('../../src/emulators/browser-atari2600-worker.js');
parentPort.on('message', data => self.onmessage({data}));
