import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from '../tools/build_pcb_mesh.mjs';
import {
  BOARD_DISCRETE_PARTS, BOARD_DISCRETE_UNRENDERED_KEYS, auditDiscretePartMetadata,
  describeDiscretePart, findDiscretePart,
} from '../src/room-board-metadata.mjs';

const square = (a, b) => [[a,a], [b,a], [b,b], [a,b]];
const input = () => ({
  schema: 'pcb-contours-v1', coordinateUnit: 'nm', thicknessNm: 1600000,
  sourceSha256: 'a'.repeat(64), curveToleranceNm: 5000,
  surfaces: {
    body: [[square(0, 10000000), square(2000000, 3000000)]],
    frontCopper: [[square(4000000, 5000000)]], backCopper: [[square(5000000, 6000000)]],
    frontMask: [[square(0, 10000000), square(4000000, 5000000)]],
    backMask: [[square(0, 10000000), square(5000000, 6000000)]],
  },
});

function decode({ glb }) {
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
  const start = 28 + glb.readUInt32LE(12);
  function accessor(index) {
    const a = json.accessors[index];
    const { byteOffset } = json.bufferViews[a.bufferView];
    return Array.from({ length: a.count * (a.type === 'VEC3' ? 3 : 1) },
      (_, i) => a.componentType === 5125 ? glb.readUInt32LE(start + byteOffset + i * 4)
        : glb.readFloatLE(start + byteOffset + i * 4));
  }
  return { json, accessor };
}

test('emits five material meshes and preserves drilled area', () => {
  const result = build(input());
  assert.equal(result.glb.subarray(0, 4).toString(), 'glTF');
  assert.equal(result.glb.readUInt32LE(8), result.glb.length);
  const { json } = decode(result);
  assert.equal(json.meshes.length, 5);
  assert.match(json.extras.modelScope, /not an original-hardware certification/);
  assert.ok(Math.abs(result.report.body.areaMm2 - 99) < 1e-9);
  assert.ok(result.report.body.triangles > result.report.body.faceTriangles * 2);
  assert.ok(result.report.backMask.max[1] < result.report.backCopper.min[1]);
  assert.ok(result.report.frontMask.min[1] > result.report.frontCopper.max[1]);
});

test('emitted indices use face and wall normals with the correct orientation', () => {
  const { json, accessor } = decode(build(input()));
  for (const { primitives } of json.meshes) {
    const [{ attributes, indices }] = primitives;
    const positions = accessor(attributes.POSITION), normals = accessor(attributes.NORMAL);
    const ix = accessor(indices);
    const point = (i, data) => data.slice(i * 3, i * 3 + 3);
    for (let i = 0; i < ix.length; i += 3) {
      const a = point(ix[i], positions), b = point(ix[i+1], positions), c = point(ix[i+2], positions);
      const [u,v,w] = b.map((n, axis) => n - a[axis]), [x,y,z] = c.map((n, axis) => n - a[axis]);
      const [nx,ny,nz] = point(ix[i], normals);
      assert.ok((v*z - w*y)*nx + (w*x - u*z)*ny + (u*y - v*x)*nz > 0);
    }
  }
});

test('refuses unsupported units and malformed contours', () => {
  assert.throws(() => build({ ...input(), coordinateUnit: 'mm' }), /Unsupported/);
  const data = input();
  data.surfaces.body[0][0][2] = [1.1, 2];
  assert.throws(() => build(data), /Invalid contour point/);
});

test('refuses a hole extending beyond its contour rather than exporting lost geometry', () => {
  const data = input();
  data.surfaces.body[0][1] = square(9800000, 10300000);
  assert.throws(() => build(data), /Triangulated area mismatch/);
});

test('optical study emits only observed rear copper with attribution', () => {
  const cad = input();
  const data = { ...cad, schema: 'pcb-optical-contours-v1',
    opticalScope: 'Optical study; no front copper', opticalCredit: 'Optical source author',
    opticalSource: 'https://example.com/rear.svg',
    opticalLicense: 'https://creativecommons.org/licenses/by/4.0/',
    surfaces: { body: cad.surfaces.body, backCopper: cad.surfaces.backCopper } };
  const proof = build(data);
  const { json } = decode(proof);
  assert.deepEqual(json.meshes.map(mesh=>mesh.name), ['body','backCopper']);
  assert.equal(json.extras.modelScope, data.opticalScope);
  assert.equal(json.asset.copyright, data.opticalCredit);
  assert.equal(json.extras.source, data.opticalSource);
  assert.equal(json.extras.license, data.opticalLicense);
  assert.ok(proof.glb.equals(build(data).glb));
  assert.throws(() => build({...data, opticalCredit:''}), /require provenance/);
  assert.throws(() => build({...data, surfaces:cad.surfaces}), /exactly the observed rear copper/);
  assert.throws(() => build({...data, schema:cad.schema}), /Missing frontCopper/);
});

// Board part metadata. These tests read the static generator tables only; they
// do not build Three meshes, run WebGL or open a browser, and they say nothing
// about parts that room-board-mesh-core.mjs takes from machine-specific modules.
const loadSources = async () => (await import('../src/room-board-mesh-core.mjs')).boardDiscreteSources;
const stockRows = sources => Object.values(sources).reduce((n, rows) => n + rows.length, 0);

test('every rendered discrete part has metadata that matches its generator row', async () => {
  const boardDiscreteSources = await loadSources();
  for (const key of Object.keys(BOARD_DISCRETE_PARTS)) {
    assert.deepEqual(auditDiscretePartMetadata(key, boardDiscreteSources(key)), [], key);
  }
});

test('discrete part ids stay stable and each carries a short label and info', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(BOARD_DISCRETE_PARTS).map(([k, list]) => [k, list.map(p => p.id)])), {
    gameboy: ['gameboy-slot-0', 'gameboy-knob-0', 'gameboy-jack-0', 'gameboy-jack-1', 'gameboy-switch-0',
      'gameboy-crystal-0', 'gameboy-cap-0', 'gameboy-spring-0', 'gameboy-plug-0', 'gameboy-cap-1'],
    'gameboy-lcd': ['gameboy-lcd-plug-0', 'gameboy-lcd-knob-0', 'gameboy-lcd-cap-0'],
    dos: ['dos-crystal-0'],
    atari: ['atari-edge-0', 'atari-logic-0', 'atari-logic-1', 'atari-logic-2', 'atari-logic-3'],
  });
  const all = Object.values(BOARD_DISCRETE_PARTS).flat();
  assert.equal(new Set(all.map(p => p.id)).size, all.length);
  for (const part of all) {
    for (const field of ['label', 'info']) {
      assert.equal(typeof part[field], 'string', part.id + ' ' + field);
      assert.ok(part[field].trim().length > 0 && part[field].length <= 200, part.id + ' ' + field + ' length');
    }
    assert.equal(findDiscretePart(part.id), part);
    assert.equal(describeDiscretePart(part.id.split('-')[0] === 'gameboy' && part.id.startsWith('gameboy-lcd-') ? 'gameboy-lcd'
      : part.id.split('-')[0], part.source, part.index), part);
  }
});

test('unrendered NES stock rows have no metadata and are not pickable', async () => {
  const boardDiscreteSources = await loadSources();
  assert.deepEqual([...BOARD_DISCRETE_UNRENDERED_KEYS], ['nes']);
  assert.equal(Object.hasOwn(BOARD_DISCRETE_PARTS, 'nes'), false);
  for (const [source, rows] of Object.entries(boardDiscreteSources('nes'))) {
    rows.forEach((_, index) => assert.equal(describeDiscretePart('nes', source, index), null));
  }
  for (const id of ['nes-rf-0', 'nes-shield-0', 'nes-crystal-0', 'nes-logic-5']) assert.equal(findDiscretePart(id), null, id);
  assert.deepEqual(auditDiscretePartMetadata('nes', boardDiscreteSources('nes')), []);
});

test('metadata audit still reports a missing, mismatched or unrendered-stock entry', () => {
  assert.deepEqual(auditDiscretePartMetadata('dos', { extra: [['crystal', []], ['cap', []]], visibleMetal: [], logic: [] }),
    ['dos extra[1] has no metadata']);
  assert.match(auditDiscretePartMetadata('dos', { extra: [['cap', []]], visibleMetal: [], logic: [] }).join('\n'), /kind crystal != cap/);
  assert.match(auditDiscretePartMetadata('dos', { extra: [], visibleMetal: [], logic: [] }).join('\n'), /missing generator row/);
});

// Per-system gap report. "stock" counts rows in the static extra/visibleMetal/logic
// tables; "described" counts BOARD_DISCRETE_PARTS entries. A zero in both columns means
// that system's parts come from region maps or optical modules, so this metadata does
// not cover them and no full part coverage is claimed. The dos "logic" table is filled
// at runtime from ibmSupportPackages and is not counted here.
test('per-system metadata coverage matches the static generator tables', async () => {
  const boardDiscreteSources = await loadSources();
  const expected = {
    nes: [13, 0], gameboy: [10, 10], 'gameboy-lcd': [3, 3], dos: [1, 1], atari: [5, 5],
    c64: [0, 0], spectrum: [0, 0], atari2600: [0, 0], 'atari-cpu': [0, 0], 'atari-os': [0, 0], 'atari-ram': [0, 0],
  };
  for (const [key, [stock, described]] of Object.entries(expected)) {
    assert.equal(stockRows(boardDiscreteSources(key)), stock, key + ' stock');
    assert.equal(Object.hasOwn(BOARD_DISCRETE_PARTS, key) ? BOARD_DISCRETE_PARTS[key].length : 0, described, key + ' described');
  }
});
