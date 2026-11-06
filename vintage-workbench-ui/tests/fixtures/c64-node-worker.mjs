// Node bridge runs the exact production Worker, WASM and replacement firmware.
// File reads stand in only for browser same-origin static asset fetches.
import {parentPort} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
const upstreamFetch = globalThis.fetch;
globalThis.fetch = async url => url instanceof URL && url.protocol === 'file:' ? new Response(await readFile(url)) : upstreamFetch(url);
globalThis.self = {postMessage: (data, transfer) => parentPort.postMessage(data, transfer)};
await import('../../src/emulators/browser-c64-worker.js');
parentPort.on('message', data => self.onmessage({data}));
