// Runtime resource limits for the pinned, unchanged RGBDS compiler assets.
// A Worker timeout alone cannot stop memory exhaustion before its next turn.
// The pinned linker needs about 300 MiB even for the original example. Keep
// compatibility while lowering its original 2 GiB ceiling; do not claim 64 MiB.
export const RGBDS_MAX_WASM_PAGES = 8192; // 512 MiB per fresh compiler stage.
export const RGBDS_MAX_FILE_BYTES = 2 * 1024 * 1024;
export const RGBDS_MAX_OUTPUT_BYTES = 65536;
const assets = Object.freeze({
  rgbasm: ['rgbasm-DJFpVymF.wasm', 'ed12616dec53ddd118e16a65738291b2da3444113e4c2b2fe96d093f5cb0228d'],
  rgblink: ['rgblink-w5-xozLA.wasm', '64ed9018ba5b974ddbe3a9e735ab03a43a3f4480830af8d19b7593f67760038c'],
  rgbfix: ['rgbfix-CIGuq3nM.wasm', '3af75c00acbfe8f751aeb7eb307e42a3d8795930340f1583e0e412f115c03e26'],
});
const invalid = () => new Error('Unexpected RGBDS compiler memory declaration.');
const leb = value => {
  const result = [];
  do { const byte = value & 127; value >>>= 7; result.push(byte | (value ? 128 : 0)); } while (value);
  return result;
};

// Reduce only section 5's declared maximum. Instructions, imports, exports,
// data and the files on disk remain byte-for-byte unchanged.
export function boundRgbdsMemory(input) {
  if (!(input instanceof Uint8Array) || input.length > RGBDS_MAX_FILE_BYTES ||
      ![0,97,115,109,1,0,0,0].every((byte, i) => input[i] === byte)) throw invalid();
  let position = 8, changed = false;
  const chunks = [input.subarray(0, 8)];
  function read(end) {
    let value = 0, shift = 0, byte;
    do {
      if (position >= end || shift > 28) throw invalid();
      byte = input[position++]; value += (byte & 127) * 2 ** shift; shift += 7;
    } while (byte & 128);
    if (value > 0xffffffff) throw invalid();
    return value;
  }
  while (position < input.length) {
    const start = position, id = input[position++], length = read(input.length), end = position + length;
    if (end > input.length) throw invalid();
    if (id === 5) {
      const count = read(end), flags = read(end), minimum = read(end), maximum = read(end);
      if (changed || count !== 1 || flags !== 1 || position !== end ||
          minimum > RGBDS_MAX_WASM_PAGES || maximum !== 32768) throw invalid();
      const body = [1, 1, ...leb(minimum), ...leb(RGBDS_MAX_WASM_PAGES)];
      chunks.push(Uint8Array.from([5, ...leb(body.length), ...body])); changed = true;
    } else chunks.push(input.subarray(start, end));
    position = end;
  }
  if (!changed) throw invalid();
  const result = new Uint8Array(chunks.reduce((size, chunk) => size + chunk.length, 0));
  let offset = 0; for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}

export async function loadBoundedRgbdsWasm(tool, supplied) {
  if (!Object.hasOwn(assets, tool)) throw new Error('Unknown RGBDS compiler stage.');
  const [filename, expected] = assets[tool];
  let bytes = supplied;
  if (!bytes) {
    const response = await fetch(new URL('../vendor/rgbds/' + filename, import.meta.url));
    if (!response.ok) throw new Error(`Could not load the local ${tool} compiler (HTTP ${response.status}).`);
    bytes = new Uint8Array(await response.arrayBuffer());
  }
  if (!(bytes instanceof Uint8Array) || bytes.length > RGBDS_MAX_FILE_BYTES) throw new Error('Invalid RGBDS compiler asset.');
  // The optional injected asset may belong to a caller. Hash the same owned
  // bytes that will be bounded and executed after the asynchronous digest.
  bytes = new Uint8Array(bytes);
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== expected) throw new Error(`${tool} compiler integrity check failed. Reload the original local assets.`);
  return boundRgbdsMemory(bytes);
}

// Emscripten's MEMFS and TTY buffers live outside WebAssembly linear memory.
// Check before their allocations, including PRINT without a trailing newline.
export function limitRgbdsFilesystem(fs) {
  let outputBytes = 0;
  const bounded = size => {
    if (!Number.isSafeInteger(size) || size < 0 || size > RGBDS_MAX_FILE_BYTES)
      throw new Error('RGBDS compiler output exceeds the 2 MiB working-file limit.');
  };
  const write = fs.write;
  fs.write = function(stream, buffer, offset, length, position, ...rest) {
    if (fs.isFile(stream.node.mode)) {
      const start = (stream.flags & 1024) ? stream.node.usedBytes : position === undefined ? stream.position : position;
      bounded(start + length);
    }
    else {
      outputBytes += length;
      if (!Number.isSafeInteger(outputBytes) || outputBytes > RGBDS_MAX_OUTPUT_BYTES)
        throw new Error('RGBDS compiler diagnostics exceed the 64 KiB output limit.');
    }
    return write.call(this, stream, buffer, offset, length, position, ...rest);
  };
  const setAttr = fs.doSetAttr;
  fs.doSetAttr = function(stream, node, attributes) {
    if (Object.hasOwn(attributes, 'size')) bounded(attributes.size);
    return setAttr.call(this, stream, node, attributes);
  };
}
