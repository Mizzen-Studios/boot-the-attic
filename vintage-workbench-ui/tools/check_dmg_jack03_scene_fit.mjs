/**
 * Compare the optically registered JACK 03 candidate to the real Three
 * teardown-case geometry. This is a non-mutating release gate, not a loader:
 *
 * node tools/check_dmg_jack03_scene_fit.mjs fitted.glb installed-optical.json
 *
 * Uses the project's exact Game Boy lower case. A blocked candidate produces
 * JSON findings, not a placement: optical XY can't supply seating height.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from '../src/vendor/three.module.js';
import { buildTeardownCase } from '../src/room-teardown-case.mjs';

const EXPECTED_COPPER_SOURCE = 'https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-JACK/DMG-JACK-03.svg';

function parseCandidate(input) {
  if (!Buffer.isBuffer(input) || input.length < 36 || input.toString('ascii',0,4) !== 'glTF'
      || input.readUInt32LE(4) !== 2 || input.readUInt32LE(8) !== input.length
      || input.readUInt32LE(16) !== 0x4e4f534a) {
    throw new Error('Expected a valid fitted GLB 2.0 candidate');
  }
  const jsonLength = input.readUInt32LE(12);
  const binaryAt = 20 + jsonLength;
  if (binaryAt + 8 > input.length || input.readUInt32LE(binaryAt + 4) !== 0x004e4942) {
    throw new Error('Expected one embedded GLB binary buffer');
  }
  const gltf = JSON.parse(input.toString('utf8',20,binaryAt));
  const body = gltf.nodes.find(n=>n.name === 'body');
  const copper = gltf.nodes.find(n=>n.name === 'backCopper');
  const tagged = new Set(gltf.nodes.filter(n=>n.extras?.pin)
    .map(n=>`${n.extras.reference}.${n.extras.pin}`));
  if (!body || !copper || body.extras?.originalCopperSource !== EXPECTED_COPPER_SOURCE
      || tagged.size !== 14
      || ['matrix','translation','rotation','scale'].some(k=>body[k] || copper[k])) {
    throw new Error('Expected JACK 03 optical copper, stationary laminate and 14 verified pin tags');
  }
  const attribute = gltf.meshes[body.mesh].primitives[0].attributes.POSITION;
  const ac = gltf.accessors[attribute], view = gltf.bufferViews[ac.bufferView];
  const start = (ac.byteOffset || 0) + (view.byteOffset || 0);
  const stride = view.byteStride || 12;
  const end = start + (ac.count-1) * stride + 12;
  if (ac.type !== 'VEC3' || ac.componentType !== 5126 || view.buffer !== 0
      || stride < 12 || ac.count < 20 || ac.count > 100000 || end > input.readUInt32LE(binaryAt)
      || binaryAt + 8 + end > input.length) {
    throw new Error('Unexpected JACK 03 laminate coordinate format');
  }
  const points = [];
  for (let i=0;i<ac.count;i++) {
    const b = binaryAt + 8 + start + i*stride;
    points.push([1000*input.readFloatLE(b),1000*input.readFloatLE(b+8)]);
  }
  return {laminate:points, pinNodes:tagged.size};
}

function buildCaseMeshes(builder) {
  const root = new THREE.Group();
  const mat = color => new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide});
  const mesh = (geometry, material, x, y, z, parent) => {
    const m = new THREE.Mesh(geometry,material);
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  };
  const box = (w,h,d,x,y,z,material,parent) => mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);
  const spec = builder({id:'gameboy',parent:root,mat,mesh,box});
  root.updateMatrixWorld(true);
  const wall = root.getObjectByName('teardown-case-walls');
  const floor = root.getObjectByName('teardown-case-floor');
  if (!wall?.isMesh || !floor?.isMesh) throw new Error('Missing actual Game Boy shell meshes');
  return {floor,wall,spec};
}

export function checkScene(input, seat, builder=buildTeardownCase) {
  const {laminate,pinNodes} = parseCandidate(input);
  if (seat.schemaVersion !== 1 || !seat.opticalGlbProjection
      || !seat.acceptance?.fullyVerifiedThreeDimensionalSeat?.startsWith('not verified:')) {
    throw new Error('Expected the explicit plan-only JACK 03 report');
  }
  const {caseOriginMm,localXBasis,localZBasis} = seat.opticalGlbProjection;
  const rearAperture = seat.matchedLandmarks.socketNoseProjected;
  const intervalX = [rearAperture.cutawayProjectionMm[0],rearAperture.stockProjectionMm[0]].sort((a,b)=>a-b);
  if (![...caseOriginMm,...localXBasis,...localZBasis,...intervalX].every(Number.isFinite)
      || localXBasis[0] >= 0 || localZBasis[1] <= 0 || intervalX[0] <= 0 || intervalX[1] >= 90) {
    throw new Error('Unexpected case frame or component-side mirror');
  }
  const {floor,wall,spec} = buildCaseMeshes(builder);
  const {w,d} = spec;
  const floorBounds = new THREE.Box3().setFromObject(floor);
  const wallBounds = new THREE.Box3().setFromObject(wall);
  const intoSceneX = mm=>w*(mm/90-.5);
  const intoSceneZ = mm=>d*(mm/148-.5);
  const posePlan = ([x,z]) => [
    intoSceneX(caseOriginMm[0]+localXBasis[0]*x+localZBasis[0]*z),
    intoSceneZ(caseOriginMm[1]+localXBasis[1]*x+localZBasis[1]*z),
  ];
  const xCentre = intoSceneX((intervalX[0]+intervalX[1])/2);
  const zInside = d*.40;
  const towardOpening = new THREE.Vector3(0,0,1);
  function cast(x,y) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x,y,zInside),towardOpening,0,d*.2);
    return ray.intersectObject(wall).map(h=>h.point.z).sort((a,b)=>a-b);
  }
  const low = Math.max(wallBounds.min.y, floorBounds.max.y);
  const high = wallBounds.max.y;
  if (!(low < high)) throw new Error('Invalid lower case shelf/rim interval');
  const sampleOffsets = [.02,.10,.25,.50,.75,.90,.98];
  const xCandidates = [intoSceneX(intervalX[0]),xCentre,intoSceneX(intervalX[1])];
  const portSweep = sampleOffsets.map(f=>{
    const height = low+(high-low)*f;
    return {height,blockedAcrossObservedX:xCandidates.every(x=>cast(x,height).length!==0)};
  });
  const yProbe = (low+high)/2;
  const unique = new Map(laminate.map(p=>[p.join(','),p]));
  const projected = [...unique.values()].map(posePlan);
  // Cases may round the corner; probe each X and compare the actual
  // inner/outer mesh boundary instead of using a rectangular estimate.
  const verticesInWallPlan = projected.filter(([x,z])=>{
    if (z<zInside) return false;
    const intersections = cast(x,yProbe);
    return intersections.length >= 2 && z>intersections[0]+1e-8 && z<intersections.at(-1)-1e-8;
  }).length;
  const evidence = {
    observedSocketProjectedCaseXmm:intervalX,
    solderFaceTowardOpenedCaseView:true,
    usesOriginalCopper:true,
    verifiedPassiveAndHarnessPinNodes:pinNodes,
  };
  return {
    admitted:false,
    evidence,
    missingPhysicalDatums:['mount boss seat height','port axis height/angle','fitted capacitor/lead clearance'],
    scene: {
      // These are scene-model units, not physical millimetres.
      roomCaseNominalXZ:[w,d], probedWallHeightY:[low,high], portSweep,
      laminateXZBounds:[
        [Math.min(...projected.map(p=>p[0])),Math.min(...projected.map(p=>p[1]))],
        [Math.max(...projected.map(p=>p[0])),Math.max(...projected.map(p=>p[1]))],
      ],
      sampledUniqueProjectedLaminateVertices:projected.length,
      verticesInWallPlan,
      interferingAtEveryProbedHeight:portSweep.every(p=>p.blockedAcrossObservedX),
      missingApertureOrRecess:portSweep.every(p=>p.blockedAcrossObservedX)&&verticesInWallPlan>0,
    },
    admissionPolicy:'A dimensionally surveyed mount, measured axis Z and a physical clearance test are required before insertion. A pass through sampled geometry alone does not establish those datums.',
  };
}

if (import.meta.url === (process.argv[1] && pathToFileURL(process.argv[1]).href)) {
  const [asset, mount] = process.argv.slice(2);
  if (!asset || !mount) throw new Error('Pass fitted.glb and installed-optical.json');
  console.log(JSON.stringify(checkScene(readFileSync(asset),JSON.parse(readFileSync(mount,'utf8'))),null,2));
}
