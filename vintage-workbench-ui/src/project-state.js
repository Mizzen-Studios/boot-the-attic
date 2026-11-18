// Recovered from Kiro response; validation hardening by assistant is documented in recovery.json.
// project-state.js
// Pure ES module for a private vintage-computer 3D workbench.
// Handles SOURCE-PROJECT DOCUMENTS only (not floppy images / emulator snapshots).
//
// Core ideas:
//  - Immutable snapshots: every stored project is a frozen clone, so async save
//    races cannot mutate shared state. Editing produces a brand-new snapshot.
//  - Strict validation: imported/parsed JSON must match the exact schema with no
//    extra keys and no permissive silent defaults.
//  - Save-race safety: markSaved only promotes a baseline if the CURRENT content
//    still matches the snapshot that was saved, so a slow older save finishing
//    after a newer edit will NOT clear the dirty flag.
//
// No storage, network, DOM, auto-generated dates, filesystem or model calls.

const MACHINE_IDS = Object.freeze(['dos', 'c64', 'atari', 'gameboy', 'nes', 'atari2600', 'spectrum']);
const FORMAT = 'second-life-project';
const VERSION = 1;
const MAX_SOURCE_BYTES = 32768;
// Escaped ASCII source needs at most 196608 bytes (64 KiB workspace +
// duplicated 32 KiB active source, each at 2x), leaving room for metadata.
// The shared serialized cap also bounds otherwise variable timestamp precision.
export const MAX_PROJECT_BYTES = 256 * 1024;

// Exact set of allowed top-level keys.
const KEYS = Object.freeze([
  'format', 'version', 'machineId', 'source', 'input', 'name', 'savedAt'
]);

// --- helpers -------------------------------------------------------------

const utf8Bytes = (s) => {
  // TextEncoder is part of the JS runtime (not DOM/network/fs).
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
  return unescape(encodeURIComponent(s)).length;
};

// Printable ASCII (0x20-0x7E). Source additionally allows tab + newline.
const isPrintableSource = (s) => !/[^\x20-\x7E\t\n]/.test(s);
const isSinglePrintable = (c) => typeof c === 'string' && c.length === 1 && !/[^\x20-\x7E]/.test(c);

// Calendar validation avoids Date.parse's rollover of dates such as February 30.
const isIsoTimestamp = (v) => {
  if (typeof v !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(v);
  if (!m || m[0] !== v) return false;
  const [, year, month, day, hour, minute, second, zone, , zoneHour, zoneMinute] = m;
  const y = Number(year), mo = Number(month), d = Number(day);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= days[mo - 1] &&
    Number(hour) <= 23 && Number(minute) <= 59 && Number(second) <= 59 &&
    (zone === 'Z' || (Number(zoneHour) <= 23 && Number(zoneMinute) <= 59)) &&
    Number.isFinite(Date.parse(v));
};

const fail = (msg) => { throw new Error('Invalid project: ' + msg); };

/** @param {string} text @returns {void} */
function assertProjectTextSize(text) {
  // Avoid allocating an encoded copy when code units alone exceed the budget.
  if (text.length > MAX_PROJECT_BYTES || utf8Bytes(text) > MAX_PROJECT_BYTES) {
    fail('serialized project exceeds ' + MAX_PROJECT_BYTES + ' UTF-8 bytes');
  }
}

function validateFiles(files) {
  if (!Array.isArray(files) || Object.getPrototypeOf(files)!==Array.prototype || files.length<1 || files.length>24) fail('workspace must contain 1–24 files');
  if(Reflect.ownKeys(files).length!==files.length+1)fail('workspace files must be a dense array without extra properties');
  const ids=new Set(),paths=new Set();let bytes=0;
  for(let index=0;index<files.length;index++) {
    const item=Object.getOwnPropertyDescriptor(files,String(index));
    if(!item?.enumerable || !Object.hasOwn(item,'value'))fail('workspace entries must be enumerable data properties');
    const file=item.value;
    if (!file || Array.isArray(file) || ![Object.prototype, null].includes(Object.getPrototypeOf(file))) fail('file must be a plain object');
    const names=Reflect.ownKeys(file);
    if(names.length!==3 || names.some(key=>!['id','path','source'].includes(key)))fail('file keys must be id, path and source');
    for(const key of names){const d=Object.getOwnPropertyDescriptor(file,key);if(!d.enumerable || !Object.hasOwn(d,'value'))fail('file fields must be enumerable data properties');}
    if(typeof file.id!=='string' || !/^[A-Za-z0-9_-]{1,64}$/.test(file.id) || ids.has(file.id))fail('file IDs must be unique and safe');
    if(!validWorkspacePath(file.path) || paths.has(file.path.toLowerCase()))fail('file paths must be unique, relative and safe');
    if(typeof file.source!=='string' || !isPrintableSource(file.source) || utf8Bytes(file.source)>MAX_SOURCE_BYTES)fail('each file must be printable ASCII and at most 32768 bytes');
    bytes+=utf8Bytes(file.source);ids.add(file.id);paths.add(file.path.toLowerCase());
  }
  if(bytes>65536)fail('workspace exceeds 65536 source bytes');
  return ids;
}

// Validate an exact-shape project object. Throws on any deviation.
function validateProject(p) {
  if (p === null || typeof p !== 'object' || Array.isArray(p)) fail('must be an object');

  if (Object.getPrototypeOf(p) !== Object.prototype && Object.getPrototypeOf(p) !== null) fail('must be a plain object');
  const keys = Reflect.ownKeys(p);
  for (const k of keys) {
    if (typeof k !== 'string') fail('symbol keys are not allowed');
    const descriptor = Object.getOwnPropertyDescriptor(p, k);
    if (!descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) fail('keys must be enumerable data properties');
  }
  const allowedKeys = p.version === 2 ? [...KEYS, 'files', 'entryFileId', 'activeFileId'] : KEYS;
  for (const k of keys) if (!allowedKeys.includes(k)) fail('unexpected key: ' + k);
  for (const k of allowedKeys) if (!Object.prototype.hasOwnProperty.call(p, k)) fail('missing key: ' + k);

  if (p.format !== FORMAT) fail('format must be ' + FORMAT);
  if (![1, 2].includes(p.version)) fail('version must be 1 or 2');
  if (!MACHINE_IDS.includes(p.machineId)) fail('machineId must be one of ' + MACHINE_IDS.join(','));

  if (typeof p.source !== 'string') fail('source must be a string');
  if (utf8Bytes(p.source) > MAX_SOURCE_BYTES) fail('source exceeds ' + MAX_SOURCE_BYTES + ' bytes');
  if (!isPrintableSource(p.source)) fail('source must be printable ASCII (tabs/newlines allowed)');

  if (!isSinglePrintable(p.input)) fail('input must be exactly one printable ASCII character');

  if (typeof p.name !== 'string') fail('name must be a string');
  const trimmed = p.name.trim();
  if (trimmed !== p.name || [...trimmed].length < 1 || [...trimmed].length > 80) fail('name must be 1-80 trimmed characters');

  if (p.savedAt !== null && !isIsoTimestamp(p.savedAt)) fail('savedAt must be null or an ISO timestamp');
  if (p.version === 2) {
    const ids=validateFiles(p.files);
    if (!ids.has(p.entryFileId) || !ids.has(p.activeFileId)) fail('entry and active file must exist');
    if (p.source !== p.files.find(file=>file.id===p.activeFileId).source) fail('active source must match its workspace file');
  }


  return p;
}

export function validWorkspacePath(path) {
  return typeof path==='string' && path.length<=120 && /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[A-Za-z0-9]{1,8}$/.test(path) && !/(?:^|\/)(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|\/|$)/i.test(path);
}
export function workspaceFiles(project, mainPath='main.asm') {
  return project.version===2 ? project.files : Object.freeze([Object.freeze({id:'main',path:mainPath,source:project.source})]);
}
export function workspaceEntry(project, mainPath='main.asm') {
  return workspaceFiles(project,mainPath).find(file=>file.id===(project.entryFileId||'main'));
}
export function projectContentIdentity(project) {
  return JSON.stringify([project.machineId,project.input,project.name,project.version,project.version===2 ? [project.entryFileId,project.files.map(file=>[file.id,file.path,file.source])] : project.source]);
}
export function replaceActiveSource(project, source) {
  const next={...project,source};
  if(project.version===2)next.files=project.files.map(file=>file.id===project.activeFileId?{...file,source}:file);
  validateProject(next);return freezeSnapshot(next);
}
// Deep immutable snapshots keep every source file independent of caller mutations.
function freezeSnapshot(p) {
  return Object.freeze({
    format: p.format,
    version: p.version,
    machineId: p.machineId,
    source: p.source,
    input: p.input,
    name: p.name,
    savedAt: p.savedAt,
    ...(p.version===2 ? {files:Object.freeze(p.files.map(file=>Object.freeze({...file}))),entryFileId:p.entryFileId,activeFileId:p.activeFileId} : {})
  });
}

// Content identity = fields that define dirtiness (excludes savedAt).
function contentEquals(a, b) {
  return projectContentIdentity(a) === projectContentIdentity(b);
}

// --- factory -------------------------------------------------------------

// createProject may supply shape defaults; the result is validated + frozen.
export function createProject(machineId, source = '') {
  if (!MACHINE_IDS.includes(machineId)) fail('machineId must be one of ' + MACHINE_IDS.join(','));
  const project = {
    format: FORMAT,
    version: VERSION,
    machineId,
    source,
    input: 'A',
    name: 'Untitled',
    savedAt: null
  };
  validateProject(project);
  return freezeSnapshot(project);
}

// --- (de)serialization ---------------------------------------------------

// Parse JSON text into a validated frozen project. No silent defaults.
export function parseProject(text) {
  if (typeof text !== 'string') fail('parseProject expects a string');
  assertProjectTextSize(text);
  let obj;
  try { obj = JSON.parse(text); } catch (e) { fail('not valid JSON'); }
  validateProject(obj);
  return freezeSnapshot(obj);
}

// Serialize a validated project to canonical JSON text.
export function serializeProject(project) {
  validateProject(project);
  const text = JSON.stringify({
    format: project.format,
    version: project.version,
    machineId: project.machineId,
    source: project.source,
    input: project.input,
    name: project.name,
    savedAt: project.savedAt,
    ...(project.version===2 ? {files:project.files.map(file=>({...file})),entryFileId:project.entryFileId,activeFileId:project.activeFileId} : {})
  });
  assertProjectTextSize(text);
  return text;
}

// --- store ---------------------------------------------------------------

// ProjectStore wraps a current snapshot and a last-saved baseline.
// Dirtiness compares current content against the saved baseline.
export class ProjectStore {
  #current;   // frozen snapshot: the live editable state
  #saved;     // frozen snapshot: last clean baseline

  constructor(initialProject) {
    validateProject(initialProject);
    this.#current = freezeSnapshot(initialProject);
    // A fresh project is clean until edited.
    this.#saved = this.#current;
  }

  // Returns a clone so external mutation cannot leak into store state.
  get snapshot() {
    return freezeSnapshot(this.#current);
  }

  // Dirty when current content differs from the saved baseline.
  get dirty() {
    return !contentEquals(this.#current, this.#saved);
  }

  // Apply a partial edit; validates the resulting project, stores a new snapshot.
  edit(patch = {}) {
    if (patch === null || typeof patch !== 'object' || Array.isArray(patch) ||
        (Object.getPrototypeOf(patch) !== Object.prototype && Object.getPrototypeOf(patch) !== null)) fail('edit must be a plain object');
    for (const key of Reflect.ownKeys(patch)) {
      if (!['source', 'input', 'name', 'files', 'entryFileId', 'activeFileId'].includes(key)) fail('unexpected edit key: ' + String(key));
      const descriptor = Object.getOwnPropertyDescriptor(patch, key);
      if (!descriptor.enumerable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) fail('edit keys must be enumerable data properties');
      if (descriptor.value === undefined) fail('edit values must not be undefined');
    }
    const { source, input, name } = patch;
    let next = {...this.#current,
      source: source !== undefined ? source : this.#current.source,
      input: input !== undefined ? input : this.#current.input,
      name: name !== undefined ? name : this.#current.name,
    };
    if (patch.files !== undefined || this.#current.version === 2) {
      next.version=2;next.files=patch.files!==undefined?patch.files:this.#current.files;
      validateFiles(next.files);
      next.entryFileId=patch.entryFileId!==undefined?patch.entryFileId:this.#current.entryFileId;
      next.activeFileId=patch.activeFileId!==undefined?patch.activeFileId:this.#current.activeFileId;
      if(source!==undefined)next.files=next.files.map(file=>file.id===next.activeFileId?{...file,source}:file);
      next.source=next.files.find(file=>file.id===next.activeFileId)?.source;
    } else if(patch.entryFileId!==undefined || patch.activeFileId!==undefined) fail('workspace files are required');
    validateProject(next);
    this.#current = freezeSnapshot(next);
    return this.#current;
  }

  // Mark a baseline as saved ONLY if the current content still matches the
  // snapshot that was saved. This prevents an older save that resolves after a
  // newer edit from clearing the dirty flag.
  markSaved(snapshot) {
    validateProject(snapshot);
    if (!contentEquals(this.#current, snapshot)) {
      return false; // content moved on; preserve dirty state.
    }
    // Promote baseline using current content (+ the saved timestamp if present).
    const baseline = {...this.#current,savedAt:snapshot.savedAt};
    validateProject(baseline);
    this.#current = freezeSnapshot(baseline);
    this.#saved = this.#current;
    return true;
  }

  // Replace the project entirely, establishing a loaded clean baseline.
  replace(project) {
    validateProject(project);
    this.#current = freezeSnapshot(project);
    this.#saved = this.#current;
    return this.#current;
  }
}

export default { createProject, parseProject, serializeProject, ProjectStore };
