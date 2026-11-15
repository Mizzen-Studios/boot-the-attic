// Pure, bounded map-cell -> source -> cartridge byte -> RAM address linkage for one generated NROM-256 program.
// Debug text is trusted only if a fresh compiler Worker produced it; this module does not prove authenticity.
import { captureWorldRoute } from './world-native-proof.mjs';
import { generateWorldSource } from './world-foundry-core.mjs';
import { validateNesROM } from './emulators/nes-format.mjs';

export class WorldCellLinkageUnavailableError extends Error {
  constructor(message, options) {
    super('World cell linkage unavailable: ' + message, options);
    this.name = 'WorldCellLinkageUnavailableError';
    this.code = 'mapping-unavailable';
  }
}
const fail = message => { throw new WorldCellLinkageUnavailableError(message); };
const need = (ok, message) => { if (!ok) fail(message); };

const MAX_DEBUG_BYTES = 131072, MAX_RECORDS = 4096, MAX_LINE = 2048, MAX_FIELDS = 16;
const PROGRAM_LENGTH = 40976, FILE_PRG_START = 16, FILE_PRG_END = 32778;
const CELLS = 192, COLUMNS = 16, ROWS = 12;
const ROW_RE = /^\.byte \$[0-9A-F]{2}(?:,\$[0-9A-F]{2}){15}$/;
const KINDS = new Set(['version', 'info', 'file', 'mod', 'line', 'seg', 'span', 'scope', 'sym', 'type', 'csym', 'lib']);
const KEYS = {
  file: new Set(['id', 'name', 'size', 'mtime', 'mod']),
  line: new Set(['id', 'file', 'line', 'span', 'type', 'count']),
  seg: new Set(['id', 'name', 'start', 'size', 'addrsize', 'type', 'oname', 'ooffs']),
  span: new Set(['id', 'seg', 'start', 'size', 'type']),
  scope: new Set(['id', 'name', 'mod', 'size', 'span', 'type', 'sym', 'parent']),
  sym: new Set(['id', 'name', 'addrsize', 'size', 'scope', 'def', 'ref', 'val', 'seg', 'type', 'parent', 'exp', 'import'])
};

// Strict CSV-style tokenizer: key=value pairs; a quoted value may contain commas and \" or \\ escapes.
function fields(body) {
  need(body.length > 0 && !body.includes('\t'), 'malformed debug fields');
  const out = new Map(), n = body.length;
  let i = 0;
  for (;;) {
    const start = i;
    while (i < n && /[a-z_]/.test(body[i])) i++;
    const key = body.slice(start, i);
    need(key.length > 0 && key.length <= 16 && body[i] === '=', 'malformed debug field name');
    i++;
    let value = '', quoted = false;
    if (body[i] === '"') {
      quoted = true; i++;
      for (;;) {
        need(i < n, 'unterminated quoted debug field');
        const c = body[i++];
        if (c === '"') break;
        if (c === '\\') {
          const e = body[i++];
          need(e === '"' || e === '\\', 'unsupported debug escape');
          value += e;
        } else value += c;
        need(value.length <= 256, 'debug field too long');
      }
    } else {
      const s = i;
      while (i < n && body[i] !== ',' && body[i] !== '"') i++;
      value = body.slice(s, i);
      need(value.length > 0 && value.length <= 256 && body[i] !== '"', 'malformed plain debug field');
    }
    need(!out.has(key) && out.size < MAX_FIELDS, 'duplicate or excessive debug fields');
    out.set(key, { value, quoted });
    if (i === n) return out;
    need(body[i] === ',' && i + 1 < n, 'malformed debug field separator');
    i++;
  }
}

const field = (rec, key) => { const f = rec.get(key); need(f, 'missing debug field ' + key); return f; };
const int = (rec, key) => {
  const f = field(rec, key);
  need(!f.quoted && /^(?:0|[1-9][0-9]{0,9}|0x[0-9A-Fa-f]{1,8})$/.test(f.value), 'bad number in ' + key);
  const n = Number(f.value);
  need(Number.isSafeInteger(n) && n <= 0xFFFFFFFF, 'number out of range in ' + key);
  return n;
};
const text = (rec, key) => { const f = field(rec, key); need(f.quoted, key + ' must be quoted'); return f.value; };
const plain = (rec, key) => { const f = field(rec, key); need(!f.quoted, key + ' must be plain'); return f.value; };
const idList = (rec, key) => {
  const parts = plain(rec, key).split('+');
  need(parts.length <= 64 && parts.every(p => /^(?:0|[1-9][0-9]{0,5})$/.test(p)), 'bad reference list in ' + key);
  return parts.map(Number);
};
const allow = (rec, kind) => { for (const k of rec.keys()) need(KEYS[kind].has(k), 'unexpected ' + kind + ' field ' + k); };
const add = (map, id, value, what) => { need(!map.has(id), 'duplicate ' + what + ' id'); map.set(id, value); };

function parseDebug(debugText) {
  need(typeof debugText === 'string' && debugText.length <= MAX_DEBUG_BYTES, 'debug text missing or too large');
  need(!/[\u0000-\u0008\u000B-\u001F\u007F]/.test(debugText), 'debug text contains control characters');
  need(new TextEncoder().encode(debugText).length <= MAX_DEBUG_BYTES, 'debug text exceeds 128 KiB');
  const rows = debugText.split('\n');
  if (rows[rows.length - 1] === '') rows.pop();
  need(rows.length > 0 && rows.length <= MAX_RECORDS, 'debug record count out of bounds');
  const d = { files: new Map(), lines: new Map(), byNumber: new Map(), segs: new Map(), spans: new Map(), syms: [] };
  const symIds = new Set();
  let scope0 = 0;
  rows.forEach((row, index) => {
    const tab = row.indexOf('\t');
    need(tab > 0 && row.length <= MAX_LINE, 'malformed debug record');
    const kind = row.slice(0, tab), rec = fields(row.slice(tab + 1));
    need(KINDS.has(kind), 'unknown debug record kind');
    need((index === 0) === (kind === 'version'), 'version must be the single first record');
    if (kind === 'version') {
      need(rec.size === 2 && plain(rec, 'major') === '2' && plain(rec, 'minor') === '0', 'debug format is not exactly 2.0');
    } else if (kind === 'file') {
      allow(rec, 'file');
      add(d.files, int(rec, 'id'), { name: text(rec, 'name') }, 'file');
    } else if (kind === 'line') {
      allow(rec, 'line');
      const item = { id: int(rec, 'id'), file: int(rec, 'file'), line: int(rec, 'line'), spans: rec.has('span') ? idList(rec, 'span') : [] };
      add(d.lines, item.id, item, 'line');
      const key = item.file + ':' + item.line;
      if (!d.byNumber.has(key)) d.byNumber.set(key, []);
      d.byNumber.get(key).push(item);
    } else if (kind === 'seg') {
      allow(rec, 'seg');
      const item = { id: int(rec, 'id'), name: text(rec, 'name'), start: int(rec, 'start'), size: int(rec, 'size'),
        addrsize: plain(rec, 'addrsize'), type: plain(rec, 'type'),
        oname: rec.has('oname') ? text(rec, 'oname') : null, ooffs: rec.has('ooffs') ? int(rec, 'ooffs') : null };
      add(d.segs, item.id, item, 'segment');
    } else if (kind === 'span') {
      allow(rec, 'span');
      add(d.spans, int(rec, 'id'), { seg: int(rec, 'seg'), start: int(rec, 'start'), size: int(rec, 'size') }, 'span');
    } else if (kind === 'scope') {
      allow(rec, 'scope');
      if (int(rec, 'id') === 0) { need(text(rec, 'name') === '' && !rec.has('parent'), 'scope 0 must be global'); scope0++; }
    } else if (kind === 'sym') {
      allow(rec, 'sym');
      const id = int(rec, 'id'), name = text(rec, 'name');
      need(!symIds.has(id), 'duplicate symbol id');
      symIds.add(id);
      if (name === 'WorldData' || name === 'world') d.syms.push({ name, rec });
    }
  });
  need(scope0 === 1, 'global scope 0 record missing or duplicated');
  return d;
}

function targetSymbol(d, name) {
  const found = d.syms.filter(s => s.name === name);
  need(found.length === 1, 'symbol ' + name + ' is missing or ambiguous');
  const rec = found[0].rec;
  need(int(rec, 'scope') === 0 && plain(rec, 'type') === 'lab' && plain(rec, 'addrsize') === 'absolute', name + ' is not a global absolute label');
  return rec;
}
function uniqueSegment(d, name, id) {
  const found = [...d.segs.values()].filter(s => s.name === name);
  need(found.length === 1 && found[0].id === id, 'segment ' + name + ' is missing, ambiguous or not the symbol segment');
  return found[0];
}
function lineAt(d, fileId, number) {
  const found = d.byNumber.get(fileId + ':' + number);
  need(found && found.length === 1, 'source line ' + number + ' has no unique debug line record');
  return found[0];
}
function singleSpan(d, lineRecord) {
  need(lineRecord.spans.length === 1, 'source line ' + lineRecord.line + ' has no single span');
  const span = d.spans.get(lineRecord.spans[0]);
  need(span, 'span reference is dangling');
  return span;
}
function checkProgram(program) {
  need(program instanceof Uint8Array && Reflect.ownKeys(program).length === PROGRAM_LENGTH && Reflect.ownKeys(program).every((key, i) => key === String(i)) && Object.getPrototypeOf(program) === Uint8Array.prototype && program.buffer instanceof ArrayBuffer, 'program must be an ordinary Uint8Array');
  need(program.length === PROGRAM_LENGTH, 'program must be exactly 40,976 bytes');
  try { validateNesROM(program); } catch (error) { throw new WorldCellLinkageUnavailableError('cartridge validation failed', { cause: error }); }
  need(program[0] === 0x4e && program[1] === 0x45 && program[2] === 0x53 && program[3] === 0x1a && program[4] === 2 && program[5] === 1 &&
    (program[6] & 0xfe) === 0 && program.subarray(7, 16).every(x => x === 0), 'cartridge header is not the pinned NROM-256 format');
  for (let i = FILE_PRG_END; i < FILE_PRG_END + 6; i += 2) {
    const vector = program[i] | program[i + 1] << 8;
    need(vector >= 0x8000 && vector < 0xfffa, 'cartridge vector is outside PRG ROM');
  }
}

export function deriveWorldCellLinkage(args) {
  const keys = ['input', 'source', 'program', 'debugText', 'cellIndex'];
  need(args !== null && typeof args === 'object' && Object.getPrototypeOf(args) === Object.prototype && Reflect.ownKeys(args).length === keys.length, 'arguments must be a plain exact record');
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(args, key);
    need(descriptor?.enumerable && Object.hasOwn(descriptor, 'value'), 'argument must be an enumerable data field');
  }
  const { input, source, program, debugText, cellIndex } = args;
  need(Number.isInteger(cellIndex) && !Object.is(cellIndex, -0) && cellIndex >= 0 && cellIndex < CELLS, 'cellIndex must be an integer from 0 to 191');
  let captured;
  try { captured = captureWorldRoute(input); } catch (error) { throw new WorldCellLinkageUnavailableError('input capture failed', { cause: error }); }
  const tiles = captured.world.tiles;
  need(tiles.length === CELLS && tiles.every(v => Number.isInteger(v) && v >= 0 && v <= 255), 'captured map is not 192 byte tiles');
  need(typeof source === 'string' && source === generateWorldSource('nes', captured.pixels, captured.world).source, 'source is not the generated source for this input');
  checkProgram(program);

  // Source table: exactly one label, exactly 12 rows of 16 values, nothing more.
  const lines = source.split('\n');
  const labels = [];
  lines.forEach((l, i) => { if (l === 'WorldData:') labels.push(i); });
  need(labels.length === 1, 'WorldData label is missing or ambiguous');
  const labelIndex = labels[0], labelLine = labelIndex + 1;
  for (let r = 0; r < ROWS; r++) {
    const row = lines[labelIndex + 1 + r];
    need(typeof row === 'string' && ROW_RE.test(row), 'WorldData row ' + r + ' is not sixteen $XX bytes');
    row.slice(6).split(',').forEach((t, c) => need(parseInt(t.slice(1), 16) === tiles[r * COLUMNS + c], 'source table differs from map at ' + (r * COLUMNS + c)));
  }
  const after = lines[labelIndex + 1 + ROWS];
  need(after === undefined || after.startsWith('.segment '), 'WorldData has extra rows');
  const reservations = [];
  lines.forEach((l, i) => { if (/^world\s*:/.test(l)) reservations.push(i); });
  need(reservations.length === 1 && /^world:\s*\.res\s+192$/.test(lines[reservations[0]]), 'world RAM reservation is missing or ambiguous');
  const worldLine = reservations[0] + 1;

  // Debug metadata.
  const d = parseDebug(debugText);
  const mains = [...d.files].filter(([, f]) => f.name === 'main.asm');
  need(mains.length === 1, 'main.asm file record missing or ambiguous');
  const mainId = mains[0][0];

  const wd = targetSymbol(d, 'WorldData');
  if (wd.has('size')) need(int(wd, 'size') === CELLS, 'WorldData size disagrees');
  const ro = uniqueSegment(d, 'RODATA', int(wd, 'seg'));
  need(ro.type === 'ro' && ro.addrsize === 'absolute' && ro.oname === 'program.nes' && ro.ooffs !== null, 'RODATA is not a program.nes ROM segment');
  need(ro.start >= 0x8000 && ro.start + ro.size <= 0xfffa, 'RODATA is outside PRG CPU space');
  need(ro.ooffs === FILE_PRG_START + ro.start - 0x8000, 'RODATA breaks the NROM CPU/file relation');
  const tableCpuAddress = int(wd, 'val'), tableOffsetInSegment = tableCpuAddress - ro.start;
  need(tableOffsetInSegment >= 0 && tableOffsetInSegment + CELLS <= ro.size, 'WorldData range is outside RODATA');
  const tableRomOffset = ro.ooffs + tableOffsetInSegment;
  need(tableRomOffset === FILE_PRG_START + tableCpuAddress - 0x8000 && tableRomOffset >= FILE_PRG_START && tableRomOffset + CELLS <= FILE_PRG_END, 'WorldData file range is outside PRG');
  const def = d.lines.get(idList(wd, 'def').length === 1 ? idList(wd, 'def')[0] : -1);
  need(def && def.file === mainId && def.line === labelLine && lineAt(d, mainId, labelLine) === def, 'WorldData definition is not the source label line');
  for (let r = 0; r < ROWS; r++) {
    const span = singleSpan(d, lineAt(d, mainId, labelLine + 1 + r));
    need(span.seg === ro.id && span.start === tableOffsetInSegment + r * COLUMNS && span.size === COLUMNS, 'row span ' + r + ' does not match WorldData');
  }
  for (let i = 0; i < CELLS; i++) need(program[tableRomOffset + i] === tiles[i], 'cartridge byte differs from map at ' + i);

  const ws = targetSymbol(d, 'world');
  need(int(ws, 'size') === CELLS, 'world RAM symbol is not 192 bytes');
  const bss = uniqueSegment(d, 'BSS', int(ws, 'seg'));
  need(bss.type === 'rw' && bss.addrsize === 'absolute' && bss.oname === null && bss.ooffs === null && bss.start >= 0x200 && bss.start + bss.size <= 0x800, 'BSS is not native RAM $0200-$07FF');
  const ramBase = int(ws, 'val'), ramOffset = ramBase - bss.start;
  need(ramOffset >= 0 && ramOffset + CELLS <= bss.size && ramBase >= 0x200 && ramBase + CELLS <= 0x800, 'world RAM range is outside BSS');
  const wdef = d.lines.get(idList(ws, 'def').length === 1 ? idList(ws, 'def')[0] : -1);
  need(wdef && wdef.file === mainId && wdef.line === worldLine && lineAt(d, mainId, worldLine) === wdef, 'world definition is not the reservation line');
  const wspan = singleSpan(d, wdef);
  need(wspan.seg === bss.id && wspan.start === ramOffset && wspan.size === CELLS, 'world span does not match its reservation');

  const row = cellIndex >> 4, column = cellIndex & 15;
  const sourceLine = lines[labelIndex + 1 + row], tokenColumn = 7 + 4 * column;
  const sourceToken = sourceLine.slice(tokenColumn - 1, tokenColumn + 2);
  need(/^\$[0-9A-F]{2}$/.test(sourceToken), 'selected source token not found');
  return Object.freeze({
    cellIndex, row, column, tileValue: tiles[cellIndex],
    sourceLineNumber: labelLine + 1 + row, sourceLine, tokenColumn, sourceToken,
    tableCpuAddress, tableRomOffset,
    cpuAddress: tableCpuAddress + cellIndex, romOffset: tableRomOffset + cellIndex, romValue: program[tableRomOffset + cellIndex],
    ramBase, ramAddress: ramBase + cellIndex
  });
}
