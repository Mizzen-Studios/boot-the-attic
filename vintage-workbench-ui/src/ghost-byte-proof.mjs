import { COMPILER_VERSION, SYMBOL_FORMAT, parseRGBDSSymbols } from './compilers/rgbds-symbols.mjs';

export const RECIPE = 'ghost-garden-start-x-v1';
export const RUNTIME_VERSION = 'binjgb 16621111ed0ee73bcc45c912a823bcebedcffc0f';
export const RUNTIME_SHA256 = '52c165069441a09180b4bd63464318aa7b861b1d36e0d05e8047b48619fd2f0b';
export const TARGET_TICKS = 4194304;
export const CANONICAL = Object.freeze({
  original: Object.freeze({ value: 80, source: 'b3346d3064034f82f6a504b1db326982f9e2959b8b94455ec48294303d17234b', rom: '747572a005f77ed5c8b4ba6c434921d3191189ef9b0fc6167e8ac33bf72afa57' }),
  edited: Object.freeze({ value: 96, source: 'b2900086ffe1e4fcaac724460311dab28beae2552c96f5e50a796cc47bb85dd8', rom: 'fbdf8adeec64ead8de24ea1dbcb5866f3a9e3d982aab72ac6f4c8e7e0d134b2e' }),
});
export const sha256 = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256', typeof value === 'string' ? new TextEncoder().encode(value) : value))].map(x => x.toString(16).padStart(2, '0')).join('');
const requireProof = (condition, message) => { if (!condition) throw new Error(message); };
const aborted = signal => { if (signal?.aborted) throw new DOMException('Byte replay cancelled.', 'AbortError'); };

// Copies belong to this request. Neither a live adapter nor a later build can
// mutate the cartridges or metadata being measured.
export function captureByteBuild(build) {
  requireProof(build?.kind === 'compiled' && typeof build.source === 'string' && build.source.length <= 32768 && build.program instanceof Uint8Array && build.program.length === 32768, 'This lens needs the original and edited source builds, not imported cartridges.');
  requireProof(typeof build.workspaceIdentity === 'string' && build.workspaceIdentity.length <= 65536, 'Captured workspace identity is unavailable. Rebuild this source.');
  requireProof(typeof build.debugInfo?.symbols === 'string' && build.debugInfo.symbols.length <= 131072, 'Compiler line symbols are unavailable. Rebuild this source.');
  return { kind: build.kind, source: build.source, program: build.program.slice(), sourceSha256: build.sourceSha256,
    binarySha256: build.binarySha256, workspaceIdentity: build.workspaceIdentity, workspaceSha256: build.workspaceSha256,
    compilerVersion: build.compilerVersion, debugInfo: { ...build.debugInfo } };
}
export async function validateByteBuild(build, role) {
  const expected = CANONICAL[role];
  requireProof(expected, 'Unknown byte lesson variant.');
  requireProof(build.kind === 'compiled' && build.compilerVersion === COMPILER_VERSION && build.debugInfo?.format === SYMBOL_FORMAT, 'This build is outside the pinned Ghost Garden recipe.');
  requireProof(typeof build.source === 'string' && build.source.length <= 32768 && build.program instanceof Uint8Array && build.program.length === 32768, 'Invalid captured source or cartridge.');
  requireProof(build.sourceSha256 === expected.source && await sha256(build.source) === expected.source, 'Only canonical Ghost Garden with START_X 80 → 96 is supported. Other edits still build normally.');
  requireProof(build.binarySha256 === expected.rom && await sha256(build.program) === expected.rom, 'These cartridge bytes do not match the verified source recipe.');
  requireProof(typeof build.workspaceIdentity === 'string' && build.workspaceIdentity.length <= 65536 && await sha256(build.workspaceIdentity) === build.workspaceSha256, 'Workspace identity no longer matches this build.');
  let workspace;
  try { workspace = JSON.parse(build.workspaceIdentity); } catch { throw new Error('Invalid captured workspace identity.'); }
  requireProof(workspace?.machineId === 'gameboy' && workspace.files?.length === 1 && workspace.entryFileId === workspace.files[0]?.id && workspace.files[0]?.source === build.source && typeof workspace.files[0]?.path === 'string', 'Only one captured Ghost Garden entry file is supported.');
  const { symbols, lines } = parseRGBDSSymbols(build.debugInfo.symbols);
  const named = name => {
    const symbol = symbols[name];
    requireProof(symbol?.bank === 0 && Number.isInteger(symbol.address), `Missing or banked symbol: ${name}.`);
    return symbol.address;
  };
  const sourceLines = build.source.split('\n');
  const anchor = (text, atLine = null) => {
    const matches = sourceLines.flatMap((value, index) => value.trim().split(';')[0].trim() === text && (atLine === null || index + 1 === atLine) ? [index + 1] : []);
    requireProof(matches.length === 1, 'Source anchor is missing or ambiguous.');
    const value = lines[matches[0]];
    requireProof(value?.bank === 0 && value.address < 32768, 'Source instruction has no unambiguous cartridge address.');
    return { line: matches[0], address: value.address };
  };
  const load = anchor('ld a, START_X'), store = anchor('ld [wGhostX], a', load.line + 1), shadow = anchor('ld [wShadowOAM+1], a'), copy = anchor('call CopyOAM');
  const wram = named('wGhostX'), shadowX = named('wShadowOAM') + 1, copyOAM = named('CopyOAM');
  requireProof(wram >= 0xc000 && wram < 0xe000 && shadowX >= 0xc000 && shadowX < 0xe000, 'Unsupported memory symbol locations.');
  const instruction = (address, bytes) => requireProof(bytes.every((byte, i) => build.program[address + i] === byte), 'Compiler symbols and instruction bytes disagree.');
  instruction(load.address, [0x3e, expected.value]);
  requireProof(store.address === load.address + 2, 'Expected immediate store is missing.');
  instruction(store.address, [0xea, wram & 255, wram >> 8]);
  instruction(shadow.address, [0xea, shadowX & 255, shadowX >> 8]);
  instruction(copy.address, [0xcd, copyOAM & 255, copyOAM >> 8]);
  return { role, value: expected.value, path: workspace.files[0].path, definitionLine: sourceLines.findIndex(line => /^DEF START_X\s+EQU/.test(line)) + 1,
    load, wram, shadowX, checkpoints: [load.address + 2, store.address + 3, shadow.address + 3, copy.address + 3],
    identity: { sourceSha256: expected.source, binarySha256: expected.rom, workspaceSha256: build.workspaceSha256, symbolsSha256: await sha256(build.debugInfo.symbols), compilerVersion: COMPILER_VERSION } };
}

export async function replayByteBuild(build, recipe, { runtimeFactory, signal, now = () => performance.now(), maxSteps = 100000, maxWallMs = 6000 } = {}) {
  aborted(signal);
  const started = now();
  requireProof(typeof runtimeFactory === 'function', 'The local byte replay runtime is unavailable.');
  const m = await runtimeFactory();
  let rom = 0, emulator = 0, joypad = 0;
  try {
    aborted(signal);
    rom = m._malloc(build.program.length);
    requireProof(rom, 'Replay ROM allocation failed.');
    m.HEAPU8.set(build.program, rom);
    emulator = m._emulator_new_simple(rom, build.program.length, 48000, 4096, 2);
    requireProof(emulator, 'Replay could not initialize this cartridge.');
    joypad = m._joypad_new();
    requireProof(joypad, 'Replay input allocation failed.');
    m._emulator_set_default_joypad_callback(emulator, joypad);
    m._emulator_set_builtin_palette(emulator, 79);
    const read = address => m._emulator_read_mem(emulator, address);
    const ticks = () => m._emulator_get_ticks_f64(emulator);
    const snapshot = () => ({ ticks: ticks(), pc: m._emulator_get_PC(emulator), A: m._emulator_get_A(emulator), wram: read(recipe.wram), shadowX: read(recipe.shadowX), oamX: read(0xfe01), oamY: read(0xfe00), ly: read(0xff44) });
    const guard = () => { aborted(signal); requireProof(now() - started <= Math.min(6000, maxWallMs), 'Byte replay exceeded its time budget.'); };
    const checkpoints = [], fields = ['A', 'wram', 'shadowX', 'oamX'];
    let steps = 0;
    // Breakpoint exports in this core are no-ops. Observe actual PCs using a
    // bounded four-tick run request instead. Never write CPU registers or RAM.
    while (checkpoints.length < 4) {
      guard();
      requireProof(steps++ < Math.min(100000, maxSteps) && ticks() < 500000, 'Byte replay did not reach the required instruction within its budget.');
      if (m._emulator_get_PC(emulator) === recipe.checkpoints[checkpoints.length]) {
        const point = snapshot();
        requireProof(point[fields[checkpoints.length]] === recipe.value && (!checkpoints.length || point.ticks > checkpoints.at(-1).ticks), 'The runtime did not propagate the expected byte.');
        checkpoints.push(point);
        if (checkpoints.length === 4) break;
      }
      const previous = ticks(), event = m._emulator_run_until_f64(emulator, previous + 4);
      requireProof(!(event & 0x10) && ticks() > previous, 'The replay encountered an invalid instruction or stopped advancing.');
    }
    let completed = false, frames = 0;
    for (let events = 0; events < 512; events++) {
      guard();
      const event = m._emulator_run_until_f64(emulator, TARGET_TICKS);
      requireProof(!(event & 0x10), 'Invalid instruction during frame replay.');
      if (event & 1) frames++;
      if (event & 4) { completed = true; break; }
    }
    requireProof(completed && frames > 0 && ticks() === TARGET_TICKS, 'The replay did not produce a complete frame at the requested tick.');
    const ptr = m._get_frame_buffer_ptr(emulator), length = m._get_frame_buffer_size(emulator);
    requireProof(Number.isInteger(ptr) && ptr >= 0 && length === 160 * 144 * 4 && ptr + length <= m.HEAPU8.length, 'Invalid replay framebuffer.');
    const frame = m.HEAPU8.slice(ptr, ptr + length), final = snapshot();
    requireProof(final.oamX === recipe.value && final.oamY === checkpoints[3].oamY, 'The no-input replay did not preserve the starting position.');
    return { checkpoints, final, frame, frameSha256: await sha256(frame), frames, steps, recipe };
  } finally {
    try { if (emulator) m._emulator_delete(emulator); } finally { try { if (joypad) m._joypad_delete(joypad); } finally { if (rom) m._free(rom); } }
  }
}
export function compareByteFrames(original, edited) {
  const a = original.frame, b = edited.frame;
  requireProof(a?.length === 92160 && b?.length === 92160, 'Missing replay frame.');
  const oldX = original.final.oamX - 8, newX = edited.final.oamX - 8, y = original.final.oamY - 16;
  requireProof(newX - oldX === 16 && edited.final.oamY - 16 === y && oldX >= 0 && newX + 8 <= 160 && y >= 0 && y + 8 <= 144, 'Unexpected sprite geometry.');
  let changedPixels = 0, minX = 160, minY = 144, maxX = -1, maxY = -1;
  const samePixel = (i, j) => [0, 1, 2, 3].every(c => a[i + c] === b[j + c]);
  for (let py = 0; py < 144; py++) for (let x = 0; x < 160; x++) {
    const i = (py * 160 + x) * 4;
    if (!samePixel(i, i)) {
      requireProof(py >= y && py < y + 8 && ((x >= oldX && x < oldX + 8) || (x >= newX && x < newX + 8)), 'Pixels changed outside the two sprite positions.');
      changedPixels++; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
  }
  for (let py = y; py < y + 8; py++) for (let x = oldX; x < oldX + 8; x++) requireProof(samePixel((py * 160 + x) * 4, (py * 160 + x + 16) * 4), 'The complete sprite pixels did not translate by 16 pixels.');
  requireProof(changedPixels > 0, 'No visible sprite change was measured.');
  return { changedPixels, oldX, newX, y, shift: newX - oldX, bounds: { minX, maxX, minY, maxY } };
}
export async function proveGhostByte(pair, options) {
  aborted(options?.signal);
  // Validate both complete immutable inputs before creating either machine.
  const original = captureByteBuild(pair.original), edited = captureByteBuild(pair.edited);
  const recipes = [await validateByteBuild(original, 'original'), await validateByteBuild(edited, 'edited')];
  aborted(options?.signal);
  const differences = [];
  for (let address = 0; address < original.program.length; address++) if (original.program[address] !== edited.program[address]) differences.push({ address, before: original.program[address], after: edited.program[address] });
  requireProof(differences.length === 2 && differences.some(d => d.address === recipes[0].load.address + 1) && differences.some(d => d.address === 0x14f), 'Unexpected cartridge diff: this recipe requires only the immediate and global checksum byte.');
  const first = await replayByteBuild(original, recipes[0], options), second = await replayByteBuild(edited, recipes[1], options);
  aborted(options?.signal);
  return { recipe: RECIPE, runtimeVersion: RUNTIME_VERSION, runtimeSha256: RUNTIME_SHA256, input: 'none', palette: 79, hardware: 2, targetTicks: TARGET_TICKS,
    original: first, edited: second, differences, picture: compareByteFrames(first, second) };
}
