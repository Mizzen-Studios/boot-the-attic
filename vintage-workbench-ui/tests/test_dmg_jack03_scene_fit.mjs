/** Run with JACK03_GLB and JACK03_SEAT JSON paths pointing to the offline study inputs. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildTeardownCase } from '../src/room-teardown-case.mjs';
import { checkScene } from '../tools/check_dmg_jack03_scene_fit.mjs';

const glbPath = process.env.JACK03_GLB;
const seatPath = process.env.JACK03_SEAT;
const haveInputs = Boolean(glbPath && seatPath);
const input = () => readFileSync(glbPath);
const evidence = () => JSON.parse(readFileSync(seatPath,'utf8'));

test('original fitted JACK 03 fails current case installation gate', {skip:!haveInputs}, () => {
  const report = checkScene(input(),evidence());
  assert.equal(report.admitted,false);
  assert.equal(report.evidence.verifiedPassiveAndHarnessPinNodes,14);
  assert.equal(report.scene.portSweep.length,7);
  assert.ok(report.scene.interferingAtEveryProbedHeight);
  assert.ok(report.scene.missingApertureOrRecess);
  assert.ok(report.scene.verticesInWallPlan>0);
  assert.ok(report.scene.sampledUniqueProjectedLaminateVertices>20);
});

test('clearing the projected aperture does not fabricate the missing depth', {skip:!haveInputs}, () => {
  function onlySideWalls(options) {
    const spec = buildTeardownCase(options);
    const walls = options.parent.getObjectByName('teardown-case-walls');
    const {floor,rim,w,d} = spec;
    const mat = walls.material;
    const parent = walls.parent;
    walls.removeFromParent();
    // Fixture proving that the ray probe can see clear space; NOT a
    // replacement case or a measured opening.
    options.box(.02,rim-floor,d,w/2-.01,(rim+floor)/2,0,mat,parent).name='teardown-case-walls';
    return spec;
  }
  const report = checkScene(input(),evidence(),onlySideWalls);
  assert.equal(report.scene.interferingAtEveryProbedHeight,false);
  assert.equal(report.scene.missingApertureOrRecess,false);
  assert.deepEqual(report.scene.portSweep.map(x=>x.blockedAcrossObservedX),Array(7).fill(false));
  assert.equal(report.admitted,false);
  assert.equal(report.missingPhysicalDatums.length,3);
});

test('mismatched model or mirrored mounting evidence is refused', {skip:!haveInputs}, () => {
  const wrong = input();
  wrong[0]=0;
  assert.throws(()=>checkScene(wrong,evidence()),/GLB/);
  const wrongSide = evidence();
  wrongSide.opticalGlbProjection.localXBasis[0]*=-1;
  assert.throws(()=>checkScene(input(),wrongSide),/mirror/);
});
