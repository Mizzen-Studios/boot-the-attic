// Test-only Node bridge: production modules always use browser Workers and fetch.
import { parentPort } from 'node:worker_threads';
import { readFile } from 'node:fs/promises';
globalThis.fetch = async url => {
  if (!/^file:/.test(String(url)) || !/\/vendor\/cc65\/(ca65|ld65)\.wasm$/.test(String(url))) throw new Error('Unexpected test fetch: ' + url);
  const bytes = await readFile(url);
  return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
};
globalThis.self = { postMessage(data, transfer) { parentPort.postMessage(data, transfer); } };
await import('../../src/compilers/atari2600-compiler-worker.js');
parentPort.on('message', data => self.onmessage({ data }));
