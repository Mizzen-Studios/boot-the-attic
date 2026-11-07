import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {FOUNDRY_TARGETS, FOUNDRY_PRESETS, createFoundryPixels, validateFoundryPixels, encodeFoundryTile, decodeFoundryTile, formatFoundryAssembly, generateFoundrySource, createFoundryProject, serializeFoundryDrawing, parseFoundryDrawing} from '../src/sprite-foundry-core.mjs';
import {parseProject, serializeProject} from '../src/project-state.js';
const templates = Object.fromEntries(await Promise.all([['gameboy', 'ghost-garden.asm'], ['nes', 'lantern-patrol.asm']].map(async ([id, name]) => [id, await readFile(new URL('../src/examples/' + name, import.meta.url), 'utf8')])));
const sha = value => createHash('sha256').update(value).digest('hex');

test('two supported targets, owned original presets and independent editable copies', () => {
  assert.deepEqual(FOUNDRY_TARGETS, ['gameboy', 'nes']);
  for (const {id} of FOUNDRY_PRESETS) {
    const a = createFoundryPixels(id), b = createFoundryPixels(id);
    assert.deepEqual(validateFoundryPixels(a), b);
    a[0] = (a[0] + 1) % 4;
    assert.notDeepEqual(a, b);
  }
  assert.deepEqual(createFoundryPixels('blank'), Array(64).fill(0));
  assert.deepEqual([...new Set(createFoundryPixels('spark'))].sort(), [0, 1, 2, 3]);
  assert.throws(() => createFoundryPixels('unknown'), /preset/);
});

test('one asymmetric drawing has exact distinct native bitplane layouts and preserves all four indices', () => {
  const pixels = Array(64).fill(0);
  pixels[0] = 1; pixels[1] = 2; pixels[2] = 3; pixels[8 + 7] = 2; pixels[7 * 8] = 3;
  const gb = [0xa0, 0x60, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x80, 0x80];
  const nes = [0xa0, 0, 0, 0, 0, 0, 0, 0x80, 0x60, 1, 0, 0, 0, 0, 0, 0x80];
  assert.deepEqual([...encodeFoundryTile(pixels, 'gameboy')], gb);
  assert.deepEqual([...encodeFoundryTile(pixels, 'nes')], nes);
  for (const id of FOUNDRY_TARGETS) {
    assert.deepEqual(decodeFoundryTile(encodeFoundryTile(pixels, id), id), pixels);
    assert.deepEqual(decodeFoundryTile(encodeFoundryTile(new Uint8Array(pixels), id), id), pixels);
    const assembly = formatFoundryAssembly(pixels, id);
    assert.equal(assembly.split('\n').length, 2);
    assert.equal((assembly.match(/\$[0-9A-F]{2}/g) || []).length, 16);
  }
});

test('every individual cell and index survives both encodings without flips or shared state', () => {
  for (const id of FOUNDRY_TARGETS) for (let cell = 0; cell < 64; cell++) for (let value = 0; value < 4; value++) {
    const pixels = Array(64).fill(0); pixels[cell] = value;
    assert.deepEqual(decodeFoundryTile(encodeFoundryTile(pixels, id), id), pixels);
  }
});

test('malformed art is rejected instead of coerced, clipped or evaluated', () => {
  const getter = Array(64).fill(0); let called = false;
  Object.defineProperty(getter, '2', {enumerable: true, get() {called = true; return 0;}});
  const extra = Array(64).fill(0); extra.comment = 'not supported';
  const symbol = Array(64).fill(0); symbol[Symbol('hidden')] = 1;
  const holes = Array(64).fill(0); delete holes[3];
  for (const bad of [null, {}, '0'.repeat(64), [], Array(63).fill(0), Array(65).fill(0), holes, extra, symbol, getter, new DataView(new ArrayBuffer(64)), new Uint16Array(64)]) assert.throws(() => validateFoundryPixels(bad));
  for (const value of [-1, 4, NaN, Infinity, 1.5, '1', true, undefined, null]) {const bad = Array(64).fill(0); bad[20] = value; assert.throws(() => validateFoundryPixels(bad));}
  assert.equal(called, false, 'validation never invokes pixel getters');
  for (const id of ['c64', 'spectrum', '', '__proto__', null]) {
    assert.throws(() => encodeFoundryTile(Array(64).fill(0), id));
    assert.throws(() => decodeFoundryTile(new Uint8Array(16), id));
  }
  for (const bad of [Array(15).fill(0), Array(17).fill(0), Array(16).fill(256), Array(16).fill(-1), Array(16).fill('0')]) assert.throws(() => decodeFoundryTile(bad, 'nes'));
});

for (const id of FOUNDRY_TARGETS) {
  test(`${id}: generation pins the complete template and replaces only the intended sprite bytes`, async () => {
    const pixels = createFoundryPixels('spark'), built = await generateFoundrySource(id, pixels, templates[id]);
    assert.equal(built.templateSha256, sha(templates[id]));
    assert.match(built.source, /^; SPRITE FOUNDRY:/);
    assert.match(built.source, /Hardware colours differ/);
    assert.match(built.source, /not a new Kiro output/);
    assert.equal(built.assembly, formatFoundryAssembly(pixels, id));
    assert.deepEqual(decodeFoundryTile(built.tileBytes, id), pixels);
    const original = id === 'gameboy' ? '    DB $3C,$3C, $7E,$7E, $DB,$FF, $FF,$FF\n    DB $FF,$FF, $FF,$FF, $FF,$FF, $A5,$FF' : '.byte $18,$3c,$7e,$42,$42,$7e,$3c,$18\n.byte $00,$00,$00,$3c,$3c,$00,$00,$00';
    assert.equal(built.source.slice(built.source.indexOf(templates[id].slice(0, 30))).replace(built.assembly, original), templates[id], 'all executable code and other assets stay byte-for-byte unchanged');
    for (const altered of [templates[id] + '\n', templates[id].replace('START_X', 'START_Z'), templates[id].replaceAll('\n', '\r\n'), built.source, '']) {
      await assert.rejects(generateFoundrySource(id, pixels, altered), /template|original/);
    }
  });

  test(`${id}: in-flight mutation cannot change generated art or its exportable project`, async () => {
    const pixels = createFoundryPixels('spark'), captured = pixels.slice();
    const promise = generateFoundrySource(id, pixels, templates[id]); pixels.fill(0);
    const built = await promise;
    assert.deepEqual(decodeFoundryTile(built.tileBytes, id), captured);
    const project = await createFoundryProject(id, captured, templates[id]);
    assert.equal(project.source, built.source); assert.equal(project.machineId, id);
    assert.equal(project.name, 'Sprite Foundry'); assert.equal(project.savedAt, null);
    assert.deepEqual(parseProject(serializeProject(project)), project);
    assert.equal(Object.isFrozen(project), true);
  });
}


test('explicit drawing files roundtrip separately from source projects with bounded exact schema', () => {
  const pixels = createFoundryPixels('spark'), text = serializeFoundryDrawing(pixels);
  assert.deepEqual(JSON.parse(text), {format: 'second-life-sprite', version: 1, pixels});
  const decoded = parseFoundryDrawing(text); assert.deepEqual(decoded, pixels);
  decoded[0] = 3; assert.notDeepEqual(decoded, pixels);
  assert.ok(new TextEncoder().encode(text).length < 4096);
  assert.deepEqual(parseFoundryDrawing(' '.repeat(4096 - text.length) + text), pixels);
  for (const bad of [null, '{}', '[]', 'null', 'not json', ' '.repeat(4097), ' '.repeat(4097 - text.length) + text,
    JSON.stringify({format: 'second-life-sprite', version: 2, pixels}),
    JSON.stringify({format: 'second-life-project', version: 1, pixels}),
    JSON.stringify({format: 'second-life-sprite', version: 1, pixels, source: 'extra'}),
    JSON.stringify({format: 'second-life-sprite', pixels}),
    JSON.stringify({format: 'second-life-sprite', version: 1, pixels: pixels.slice(1)}),
    JSON.stringify({format: 'second-life-sprite', version: 1, pixels: Array(64).fill(4)}),
  ]) assert.throws(() => parseFoundryDrawing(bad));
  assert.throws(() => serializeFoundryDrawing(Array(63).fill(0)));
});
