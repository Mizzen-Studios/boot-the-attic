import {createProject, parseProject, serializeProject} from './project-state.js';

/** Sprite Foundry edits indexed art, not emulator pixels. The generated source
 * uses the existing real compiler and runtime. No network, storage or DOM here.
 * Index 0 is transparent in both sprite formats; hardware palettes differ.
 */
export const FOUNDRY_TARGETS = Object.freeze(['gameboy', 'nes']);
export const FOUNDRY_PRESETS = Object.freeze([
  Object.freeze({id: 'spark', name: 'Signal spark'}),
  Object.freeze({id: 'ghost', name: 'Ghost Garden'}),
  Object.freeze({id: 'blank', name: 'Blank'}),
]);
const templates = Object.freeze({
  gameboy: Object.freeze({
    name: 'ghost-garden.asm',
    sha256: 'b3346d3064034f82f6a504b1db326982f9e2959b8b94455ec48294303d17234b',
    tile: '    DB $3C,$3C, $7E,$7E, $DB,$FF, $FF,$FF\n    DB $FF,$FF, $FF,$FF, $FF,$FF, $A5,$FF',
    description: 'Game Boy: low/high bitplanes interleaved per row (16 bytes).',
    controls: 'Arrows move; Z / A changes the background palette.',
  }),
  nes: Object.freeze({
    name: 'lantern-patrol.asm',
    sha256: 'fb1fbbd0720b21aa558771c4a4c36446ece031660be410fe1cde775a30d4c104',
    tile: '.byte $18,$3c,$7e,$42,$42,$7e,$3c,$18\n.byte $00,$00,$00,$3c,$3c,$00,$00,$00',
    description: 'NES: eight low-plane rows, then eight high-plane rows (16 bytes).',
    controls: 'Arrows move; Z / A changes the background palette.',
  }),
});
const target = machineId => {
  if (!FOUNDRY_TARGETS.includes(machineId)) throw new Error('Sprite Foundry supports Game Boy and NES only.');
  return templates[machineId];
};

// Validate before copying or awaiting. Dense own data properties only: holes,
// getters, inherited cells, extra metadata and coercible values are not art.
function copyNumbers(value, count, maximum, label) {
  const typed = value instanceof Uint8Array;
  if ((!typed && (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype)) || value.length !== count) {
    throw new Error(`${label} must be a dense array or Uint8Array of exactly ${count} integers.`);
  }
  const keys = Reflect.ownKeys(value);
  if (keys.length !== count + (typed ? 0 : 1)) throw new Error(`${label} cannot contain extra properties or missing cells.`);
  const result = [];
  for (let index = 0; index < count; index++) {
    const cell = Object.getOwnPropertyDescriptor(value, String(index));
    if (!cell?.enumerable || !Object.hasOwn(cell, 'value') || !Number.isInteger(cell.value) || cell.value < 0 || cell.value > maximum) {
      throw new Error(`${label} values must be own integers from 0 to ${maximum}.`);
    }
    result.push(cell.value);
  }
  return result;
}
export function validateFoundryPixels(pixels) {
  return copyNumbers(pixels, 64, 3, 'Sprite pixels');
}
export function createFoundryPixels(preset = 'spark') {
  if (preset === 'blank') return Array(64).fill(0);
  if (preset === 'ghost') return decodeFoundryTile([0x3c, 0x3c, 0x7e, 0x7e, 0xdb, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xa5, 0xff], 'gameboy');
  if (preset !== 'spark') throw new Error('Unknown Sprite Foundry preset.');
  // Original assistant-authored asymmetric art; no third-party game assets.
  return ['00010000', '02013000', '00213300', '11133331', '02332100', '02312000', '00310000', '00000002'].join('').split('').map(Number);
}
export function encodeFoundryTile(pixels, machineId) {
  target(machineId);
  const values = validateFoundryPixels(pixels), bytes = new Uint8Array(16);
  for (let y = 0; y < 8; y++) {
    let low = 0, high = 0;
    for (let x = 0; x < 8; x++) {
      const value = values[y * 8 + x], bit = 7 - x;
      low |= (value & 1) << bit;
      high |= (value >> 1) << bit;
    }
    bytes[machineId === 'gameboy' ? y * 2 : y] = low;
    bytes[machineId === 'gameboy' ? y * 2 + 1 : y + 8] = high;
  }
  return bytes;
}
export function decodeFoundryTile(bytes, machineId) {
  target(machineId);
  const values = copyNumbers(bytes, 16, 255, 'Tile bytes'), pixels = [];
  for (let y = 0; y < 8; y++) {
    const low = values[machineId === 'gameboy' ? y * 2 : y], high = values[machineId === 'gameboy' ? y * 2 + 1 : y + 8];
    for (let x = 0; x < 8; x++) pixels.push(((low >> (7 - x)) & 1) | (((high >> (7 - x)) & 1) << 1));
  }
  return pixels;
}
export function formatFoundryAssembly(pixels, machineId) {
  const bytes = encodeFoundryTile(pixels, machineId), directive = machineId === 'gameboy' ? '    DB ' : '.byte ';
  const row = values => directive + Array.from(values, value => '$' + value.toString(16).padStart(2, '0').toUpperCase()).join(',');
  return row(bytes.subarray(0, 8)) + '\n' + row(bytes.subarray(8));
}
export async function generateFoundrySource(machineId, pixels, templateSource) {
  const recipe = target(machineId), captured = validateFoundryPixels(pixels);
  if (typeof templateSource !== 'string' || templateSource.length > 32768 || /[^\x20-\x7E\t\n]/.test(templateSource)) {
    throw new Error('Sprite Foundry needs the exact supported local source template.');
  }
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(templateSource))), value => value.toString(16).padStart(2, '0')).join('');
  if (digest !== recipe.sha256) throw new Error('Sprite Foundry template does not match the supported original. No source was generated.');
  if (templateSource.split(recipe.tile).length !== 2) throw new Error('Sprite Foundry tile anchor is missing or ambiguous. No source was generated.');
  const tileBytes = encodeFoundryTile(captured, machineId), assembly = formatFoundryAssembly(captured, machineId);
  const marker = [
    '; SPRITE FOUNDRY: original indexed drawing, generated locally.',
    '; Based on ' + recipe.name + '; template authorship remains below.',
    '; ' + recipe.description,
    '; Indices 0-3; 0 is transparent. Hardware colours differ by target.',
    '; ' + recipe.controls + ' Native controls and program code are unchanged.',
    '; Only the moving sprite tile data is replaced; editable full source follows.',
    '; Foundry generator is assistant-authored; this is not a new Kiro output.',
    '',
  ].join('\n');
  const source = marker + templateSource.replace(recipe.tile, assembly);
  return Object.freeze({source, assembly, tileBytes, templateName: recipe.name, templateSha256: digest});
}
export async function createFoundryProject(machineId, pixels, templateSource) {
  const {source} = await generateFoundrySource(machineId, pixels, templateSource);
  return parseProject(serializeProject({...createProject(machineId, source), name: 'Sprite Foundry'}));
}

/** Explicit portable drawing files are distinct from source projects and ROMs. */
export function serializeFoundryDrawing(pixels) {
  return JSON.stringify({format: 'second-life-sprite', version: 1, pixels: validateFoundryPixels(pixels)});
}
export function parseFoundryDrawing(text) {
  if (typeof text !== 'string' || text.length > 4096 || new TextEncoder().encode(text).length > 4096) throw new Error('Sprite drawing files must be text no larger than 4096 bytes.');
  let value;
  try { value = JSON.parse(text); } catch { throw new Error('Sprite drawing file is not valid JSON.'); }
  if (!value || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype || Object.keys(value).length !== 3 || !['format', 'version', 'pixels'].every(key => Object.hasOwn(value, key)) || value.format !== 'second-life-sprite' || value.version !== 1) {
    throw new Error('Unsupported sprite drawing format. Expected second-life-sprite version 1 with only format, version and pixels.');
  }
  return validateFoundryPixels(value.pixels);
}
