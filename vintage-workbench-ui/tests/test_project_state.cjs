'use strict';
// Run: node --test tests/test_project_state.cjs (no package.json changes required).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const code = fs.readFileSync(path.join(__dirname, '../src/project-state.js'), 'utf8');
const modulePromise = import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const sample = (extra = {}) => ({ format: 'second-life-project', version: 1,
  machineId: 'dos', source: '10 PRINT "HELLO"\n', input: 'A', name: 'Untitled', savedAt: null, ...extra });

test('factory defaults, five machines, explicit source types and byte boundaries', async () => {
  const { createProject } = await modulePromise;
  for (const machine of ['dos', 'c64', 'atari', 'gameboy', 'nes']) {
    const project = createProject(machine, 'x');
    assert.deepEqual(project, sample({ machineId: machine, source: 'x' }));
    assert.ok(Object.isFrozen(project));
  }
  assert.equal(createProject('dos').source, '');
  for (const machine of [null, undefined, '', 'DOS', 'amiga', 1, {}, ['dos']]) assert.throws(() => createProject(machine, ''));
  for (const source of [null, 2, {}, [], true]) assert.throws(() => createProject('dos', source));
  assert.equal(createProject('dos', 'x'.repeat(32768)).source.length, 32768);
  assert.throws(() => createProject('dos', 'x'.repeat(32769)));
  assert.equal(createProject('dos', '\t\n ~').source, '\t\n ~');
});

test('all ASCII source/input characters plus Unicode and newline rejection', async () => {
  const { createProject, serializeProject } = await modulePromise;
  for (let i = 0; i < 256; i++) {
    const ch = String.fromCharCode(i), printable = i >= 32 && i <= 126;
    if (printable || i === 9 || i === 10) assert.doesNotThrow(() => createProject('dos', ch));
    else assert.throws(() => createProject('dos', ch));
    if (printable) assert.doesNotThrow(() => serializeProject(sample({ input: ch })));
    else assert.throws(() => serializeProject(sample({ input: ch })));
  }
  for (const source of ['é', '😀', '\ud800', 'x\r\n']) assert.throws(() => createProject('dos', source));
  for (const input of ['', 'AB', 'A\n', '😀', null, 0, undefined]) assert.throws(() => serializeProject(sample({ input })));
});

test('strict schema and parse/serialize roundtrip without defaults', async () => {
  const { parseProject, serializeProject } = await modulePromise;
  const p = sample();
  assert.deepEqual(parseProject(serializeProject(p)), p);
  assert.ok(Object.isFrozen(parseProject(JSON.stringify(p))));
  for (const key of Object.keys(p)) {
    const missing = { ...p }; delete missing[key];
    assert.throws(() => parseProject(JSON.stringify(missing)), key);
  }
  for (const bad of [null, [], true, 3, 'hello', { ...p, extra: 1 }, { ...p, format: 'x' }, { ...p, version: '1' }, { ...p, version: 2 }]) {
    assert.throws(() => parseProject(JSON.stringify(bad)));
    assert.throws(() => serializeProject(bad));
  }
  for (const text of ['', '{', 'null trailing', undefined, null, {}, 42, JSON.stringify(p) + 'x']) assert.throws(() => parseProject(text));
  assert.throws(() => parseProject(JSON.stringify(p).replace('"version":1', '"__proto__":{},"version":1')));
  for (const hostile of [Object.assign(Object.create({ inherited: 1 }), p), { ...p, [Symbol('x')]: 1 }, Object.defineProperty({ ...p }, 'extra', { value: 1 })]) assert.throws(() => serializeProject(hostile));
  const accessor = { ...p }; Object.defineProperty(accessor, 'source', { enumerable: true, get() { throw new Error('getter executed'); } });
  assert.throws(() => serializeProject(accessor), /data properties/);
  assert.doesNotThrow(() => serializeProject(Object.assign(Object.create(null), p)));
});

test('trimmed name length and strict calendar timestamps', async () => {
  const { serializeProject } = await modulePromise;
  for (const name of ['x', 'a'.repeat(80), 'A project', '😀'.repeat(80)]) assert.doesNotThrow(() => serializeProject(sample({ name })));
  for (const name of ['', ' ', ' x', 'x ', 'x\n', 'x'.repeat(81), '😀'.repeat(81), null, 1, undefined]) assert.throws(() => serializeProject(sample({ name })));
  for (const savedAt of [null, '2024-02-29T23:59:59Z', '2000-02-29T00:00:00.000Z', '2026-11-05T12:30:01+05:30', '2026-11-05T12:30:01.123456-08:00']) assert.doesNotThrow(() => serializeProject(sample({ savedAt })));
  for (const savedAt of ['', 0, undefined, '2023-02-29T00:00:00Z', '1900-02-29T00:00:00Z', '2026-02-30T00:00:00Z', '2026-04-31T00:00:00Z', '2026-00-01T00:00:00Z', '2026-13-01T00:00:00Z', '2026-11-00T00:00:00Z', '2026-11-05T24:00:00Z', '2026-11-05T23:60:00Z', '2026-11-05T23:59:60Z', '2026-11-05T12:30:01+24:00', '2026-11-05T12:30:01+01:60', '2026-11-05', '2026-11-05T12:30:01', '2026-11-05T12:30:01Z\n']) assert.throws(() => serializeProject(sample({ savedAt })), String(savedAt));
});

test('immutable clones, dirty fields, edit validation and atomic failure', async () => {
  const { ProjectStore } = await modulePromise;
  const initial = sample(), store = new ProjectStore(initial);
  initial.source = 'mutated externally';
  assert.deepEqual(store.snapshot, sample());
  assert.equal(store.dirty, false);
  assert.notEqual(store.snapshot, store.snapshot);
  assert.throws(() => { store.snapshot.name = 'leak'; });
  for (const [field, value] of [['source', 'new'], ['input', 'Z'], ['name', 'Renamed']]) {
    const before = store.snapshot;
    const edited = store.edit({ [field]: value });
    assert.ok(Object.isFrozen(edited)); assert.equal(store.dirty, true);
    assert.equal(before[field], sample()[field]);
    store.edit({ [field]: before[field] }); assert.equal(store.dirty, false);
  }
  for (const patch of [null, [], 'x', 1, { source: undefined }, { input: null }, { name: '' }, { machineId: 'c64' }, { savedAt: null }, { x: 1 }, { [Symbol('x')]: 1 }, Object.create({ source: 'x' })]) {
    const before = store.snapshot; assert.throws(() => store.edit(patch)); assert.deepEqual(store.snapshot, before); assert.equal(store.dirty, false);
  }
  const accessor = Object.defineProperty({}, 'source', { enumerable: true, get() { throw new Error('getter ran'); } });
  assert.throws(() => store.edit(accessor), /data properties/);
  assert.deepEqual(store.edit(), sample());
});

test('replace establishes clean baseline and does not retain caller references', async () => {
  const { ProjectStore } = await modulePromise;
  const store = new ProjectStore(sample()); store.edit({ source: 'changed' });
  const loaded = sample({ machineId: 'atari', name: 'Loaded' });
  assert.ok(Object.isFrozen(store.replace(loaded))); assert.equal(store.dirty, false);
  loaded.source = 'external'; assert.notEqual(store.snapshot.source, loaded.source);
  const before = store.snapshot;
  assert.throws(() => store.replace({ ...loaded, input: '' })); assert.deepEqual(store.snapshot, before);
  assert.throws(() => new ProjectStore({}));
});

test('markSaved content matching excludes timestamp and rejects invalid snapshots atomically', async () => {
  const { ProjectStore } = await modulePromise;
  const store = new ProjectStore(sample()); store.edit({ source: 'new' });
  const saved = { ...store.snapshot, savedAt: '2026-11-05T12:00:00.000Z' };
  assert.equal(store.markSaved(saved), true); assert.equal(store.dirty, false); assert.equal(store.snapshot.savedAt, saved.savedAt);
  saved.source = 'leak'; assert.equal(store.snapshot.source, 'new');
  for (const changes of [{ source: 'old' }, { input: 'B' }, { name: 'Other' }, { machineId: 'c64' }]) {
    assert.equal(store.markSaved({ ...store.snapshot, ...changes }), false); assert.equal(store.dirty, false);
  }
  store.edit({ source: 'newer' });
  const before = store.snapshot;
  assert.throws(() => store.markSaved({ ...before, savedAt: 'bad' })); assert.deepEqual(store.snapshot, before); assert.equal(store.dirty, true);
});

test('save races: stale completion never marks newer content saved or overwrites latest baseline', async () => {
  const { ProjectStore } = await modulePromise;
  const store = new ProjectStore(sample());
  const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { resolve, promise }; };
  store.edit({ source: 'first' }); const first = store.snapshot;
  const firstSave = deferred(); const firstDone = firstSave.promise.then(() => store.markSaved(first));
  store.edit({ source: 'second' }); const second = store.snapshot;
  firstSave.resolve(); assert.equal(await firstDone, false); assert.equal(store.dirty, true); assert.equal(store.snapshot.source, 'second');
  assert.equal(store.markSaved(second), true); assert.equal(store.dirty, false);
  assert.equal(store.markSaved(first), false); assert.equal(store.dirty, false);
  store.edit({ source: 'third' }); assert.equal(store.markSaved(second), false); assert.equal(store.dirty, true);
  store.edit({ source: 'second' }); assert.equal(store.dirty, false);
  store.replace(sample({ machineId: 'c64' })); assert.equal(store.markSaved(first), false); assert.equal(store.dirty, false);
});


test('NES source projects keep version 1 and old machine documents round-trip unchanged', async () => {
  const { createProject, parseProject, serializeProject } = await modulePromise;
  for (const machineId of ['dos', 'c64', 'atari', 'gameboy', 'nes']) {
    const project = createProject(machineId, machineId === 'nes' ? '.segment "CODE"\nreset: sei\n' : 'old source');
    const encoded = serializeProject(project);
    assert.deepEqual(parseProject(encoded), project);
    assert.equal(project.version, 1);
    assert.equal(JSON.parse(encoded).machineId, machineId);
  }
});

test('maximum escaped workspace export fits the shared import byte budget', async () => {
  const {serializeProject,parseProject,MAX_PROJECT_BYTES}=await modulePromise;
  const files=Array.from({length:24},(_,i)=>({id:'f'+i,path:'x'.repeat(110)+i+'.asm',source:i===0?'\t'.repeat(32768):i===1?'\n'.repeat(32768):''}));
  const project=sample({version:2,files,source:files[0].source,entryFileId:'f0',activeFileId:'f0',name:'😀'.repeat(80)});
  const text=serializeProject(project),bytes=Buffer.byteLength(text);
  assert.ok(bytes>200000);
  assert.ok(bytes<=MAX_PROJECT_BYTES);
  assert.deepEqual(parseProject(text),project);
});

test('project parsing caps UTF-8 bytes before JSON parsing, including whitespace', async () => {
  const {parseProject,MAX_PROJECT_BYTES}=await modulePromise;
  assert.equal(MAX_PROJECT_BYTES,256*1024);
  const text=JSON.stringify(sample({name:'😀'.repeat(80)}));
  const padded=text+' '.repeat(MAX_PROJECT_BYTES-Buffer.byteLength(text));
  assert.equal(Buffer.byteLength(padded),MAX_PROJECT_BYTES);
  assert.doesNotThrow(()=>parseProject(padded));
  assert.throws(()=>parseProject(padded+' '),/serialized project exceeds/);
  assert.throws(()=>parseProject(' '.repeat(MAX_PROJECT_BYTES+1)),/serialized project exceeds/);
});

test('serialization cannot produce an export larger than the import budget', async () => {
  const {serializeProject,parseProject,MAX_PROJECT_BYTES}=await modulePromise;
  assert.equal(MAX_PROJECT_BYTES,256*1024);
  const project=sample({savedAt:'2026-11-18T00:00:00.'+'0'.repeat(MAX_PROJECT_BYTES)+'Z'});
  assert.throws(()=>serializeProject(project),/serialized project exceeds/);
  assert.throws(()=>parseProject(JSON.stringify(project)),/serialized project exceeds/);
});
