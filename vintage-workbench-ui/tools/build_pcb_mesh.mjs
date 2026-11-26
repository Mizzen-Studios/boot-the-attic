// Offline KiCad contour-to-GLB converter. It deliberately does not model
// fitted packages, solder, plating thickness, silkscreen or OEM provenance.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ShapeUtils, Vector2 } from '../src/vendor/three.module.js';

const SURFACES = {
  body: [0.21, 0.12, 0.036, 1],
  frontCopper: [0.57, 0.29, 0.095, 1],
  backCopper: [0.57, 0.29, 0.095, 1],
  frontMask: [0.057, 0.25, 0.12, 1],
  backMask: [0.057, 0.25, 0.12, 1],
};
const NM_PER_METRE = 1e9;
const SHEET_OFFSET = 1e-7; // Rendering separation only, not layer thickness.

function polygonRings(input, ox, oy) {
  if (!Array.isArray(input) || input.length === 0) throw Error('Expected polygon rings');
  return input.map((ring) => {
    if (!Array.isArray(ring) || ring.length < 3) throw Error('Invalid ring');
    return ring.map((p) => {
      if (!Array.isArray(p) || p.length !== 2 || p.some((n) => !Number.isSafeInteger(n) || Math.abs(n) > 1e9)) {
        throw Error('Invalid contour point');
      }
      return new Vector2((p[0] - ox) / NM_PER_METRE, (p[1] - oy) / NM_PER_METRE);
    });
  });
}

function twiceTriangleArea(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function geometry(polygons, kind, height, ox, oy) {
  if (!Array.isArray(polygons) || polygons.length === 0) throw Error(`Missing ${kind} polygons`);
  const positions = [], indices = [], normals = [];
  const solid = kind === 'body';
  const back = kind.startsWith('back');
  const delta = kind.endsWith('Mask') ? SHEET_OFFSET * 2 : SHEET_OFFSET;
  let area = 0, triangles = 0;
  function point(p, y, nx, ny, nz) {
    positions.push(p.x, y, p.y);
    normals.push(nx, ny, nz);
  }
  for (const polygon of polygons) {
    const [contour, ...holes] = polygonRings(polygon, ox, oy);
    const polygonArea = Math.abs(ShapeUtils.area(contour))
      - holes.reduce((total, ring) => total + Math.abs(ShapeUtils.area(ring)), 0);
    if (!(polygonArea > 0)) throw Error('Nonpositive contour area');
    const faces = ShapeUtils.triangulateShape(contour, holes);
    const loops = [contour, ...holes];
    const points = loops.flat();
    const base = positions.length / 3;
    for (const p of points) point(p, back ? -delta : height + (solid ? 0 : delta), 0, back ? -1 : 1, 0);
    if (solid) for (const p of points) point(p, 0, 0, -1, 0);
    let faceArea = 0;
    for (const [a, b, c] of faces) {
      const ta = twiceTriangleArea(points[a], points[b], points[c]);
      if (ta === 0) continue;
      const [u, v] = (ta > 0) === back ? [b, c] : [c, b];
      indices.push(base + a, base + u, base + v);
      if (solid) indices.push(base + points.length + a, base + points.length + v, base + points.length + u);
      faceArea += Math.abs(ta) / 2;
      triangles++;
    }
    if (Math.abs(faceArea - polygonArea) > Math.max(2e-14, polygonArea * 1e-8)) {
      throw Error(`Triangulated area mismatch in ${kind}: ${faceArea} vs ${polygonArea}`);
    }
    area += polygonArea;
    if (!solid) continue;
    for (const [i, loop] of loops.entries()) {
      const outward = (ShapeUtils.area(loop) > 0) === (i === 0) ? 1 : -1;
      for (let j = 0; j < loop.length; j++) {
        const p = loop[j], q = loop[(j + 1) % loop.length];
        const dx = q.x - p.x, dz = q.y - p.y;
        const len = Math.hypot(dx, dz);
        if (!len) throw Error('Duplicate adjacent wall vertices');
        const nx = outward * dz / len, nz = -outward * dx / len;
        const k = positions.length / 3;
        point(p, 0, nx, 0, nz); point(q, 0, nx, 0, nz);
        point(p, height, nx, 0, nz); point(q, height, nx, 0, nz);
        if (outward > 0) indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        else indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
  }
  return { positions, indices, normals, area, faceTriangles: triangles };
}

function bounds3(positions) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    const a = i % 3, n = Math.fround(positions[i]);
    min[a] = Math.min(min[a], n);
    max[a] = Math.max(max[a], n);
  }
  return { min, max };
}

function chunk(content, type) {
  const header = Buffer.alloc(8);
  header.writeUInt32LE(content.length, 0);
  header.writeUInt32LE(type, 4);
  return [header, content];
}

export function build(data) {
  const optical = data?.schema === 'pcb-optical-contours-v1';
  if ((!optical && data?.schema !== 'pcb-contours-v1') || data.coordinateUnit !== 'nm'
    || !Number.isSafeInteger(data.thicknessNm) || data.thicknessNm <= 0 || data.thicknessNm > 1e7
    || !Number.isSafeInteger(data.curveToleranceNm) || data.curveToleranceNm <= 0 || data.curveToleranceNm > 50000
    || !/^[0-9a-f]{64}$/.test(data.sourceSha256 ?? '') || !data.surfaces) throw Error('Unsupported input');
  if (optical && (typeof data.opticalScope !== 'string' || !data.opticalScope.trim()
    || ![data.opticalCredit, data.opticalSource, data.opticalLicense].every(s => typeof s === 'string' && s.trim())
    || Object.keys(data.surfaces).sort().join(',') !== 'backCopper,body')) {
    throw Error('Optical studies require provenance, a scope note and exactly the observed rear copper and laminate');
  }
  polygonRings(data.surfaces.body?.[0], 0, 0);
  const [ox, oy] = data.surfaces.body[0][0][0];
  const gltf = { asset: { version: '2.0', generator: 'Boot the Attic PCB mesh proof' }, scene: 0,
    scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [],
    extras: { sourceSha256: data.sourceSha256, curveToleranceNm: data.curveToleranceNm,
      cadOriginNm: [ox, oy],
      modelScope: optical ? data.opticalScope
        : 'Unfitted bare-board geometry from CAD; not an original-hardware certification' } };
  if (optical) {
    gltf.asset.copyright = data.opticalCredit;
    Object.assign(gltf.extras, { source: data.opticalSource, license: data.opticalLicense });
  }
  const binaries = [], report = {};
  let byteLength = 0;
  function accessor(input, integer, type, range = {}) {
    const buf = Buffer.alloc(input.length * 4);
    for (let i = 0; i < input.length; i++) {
      if (integer) buf.writeUInt32LE(input[i], i * 4);
      else buf.writeFloatLE(input[i], i * 4);
    }
    const bufferView = gltf.bufferViews.length;
    gltf.bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: buf.length,
      target: integer ? 34963 : 34962 });
    binaries.push(buf);
    byteLength += buf.length;
    return gltf.accessors.push({ bufferView, componentType: integer ? 5125 : 5126,
      count: input.length / (type === 'SCALAR' ? 1 : 3), type, ...range }) - 1;
  }
  for (const [kind, baseColorFactor] of Object.entries(SURFACES)) {
    if (optical && kind !== 'body' && kind !== 'backCopper') continue;
    const g = geometry(data.surfaces[kind], kind, data.thicknessNm / NM_PER_METRE,
      ox, oy);
    const bounds = bounds3(g.positions);
    const material = gltf.materials.push({ name: kind,
      pbrMetallicRoughness: { baseColorFactor, metallicFactor: kind.endsWith('Copper') ? 0.6 : 0,
        roughnessFactor: kind === 'body' ? 0.9 : 0.55 } }) - 1;
    const mesh = gltf.meshes.push({ name: kind, primitives: [{
      attributes: { POSITION: accessor(g.positions, false, 'VEC3', bounds),
        NORMAL: accessor(g.normals, false, 'VEC3') },
      indices: accessor(g.indices, true, 'SCALAR'), material, mode: 4 }] }) - 1;
    gltf.scenes[0].nodes.push(gltf.nodes.push({ mesh, name: kind }) - 1);
    report[kind] = { triangles: g.indices.length / 3, faceTriangles: g.faceTriangles,
      vertices: g.positions.length / 3, areaMm2: g.area * 1e6, ...bounds };
  }
  gltf.buffers = [{ byteLength }];
  const json = JSON.stringify(gltf);
  const content = Buffer.from(json + ' '.repeat((4 - Buffer.byteLength(json) % 4) % 4));
  const header = Buffer.alloc(12);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + content.length + byteLength, 8);
  return { glb: Buffer.concat([header, ...chunk(content, 0x4e4f534a),
    ...chunk(Buffer.concat(binaries), 0x004e4942)]), report };
}

if (import.meta.url === (process.argv[1] && pathToFileURL(process.argv[1]).href)) {
  const [source, output] = process.argv.slice(2);
  if (!source || !output || statSync(source).size > 32_000_000) throw Error('Usage: build_pcb_mesh.mjs contours.json output.glb');
  const { glb, report } = build(JSON.parse(readFileSync(source, 'utf8')));
  writeFileSync(output, glb, { flag: 'wx' });
  console.log(JSON.stringify(report, null, 2));
}
