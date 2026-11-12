// Actual RGBDS/ca65 WASM and production binjgb/JSNES CPU/video execution.
// Node-hosted canvas capture is not browser, Worker/CSP or hardware acceptance.
import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeStageRunner} from './helpers/native-stage-runner.mjs';
import {NATIVE_STAGES, DRAWING_NAMES, STAGE_TIMEOUT_MS} from './helpers/sprite-native-protocol.mjs';

// One reusable test worker retains the original cold first invocation and
// natural later module reuse. No warm-up, precompiled ROM or cached fixture.
// Every stage is bounded externally, so even a stuck synchronous WASM call can
// be terminated. run() waits for worker exit before rejecting a timed-out case.
const runner = createNativeStageRunner({
  workerUrl: new URL('./helpers/sprite-native-worker.mjs', import.meta.url),
  stageNames: NATIVE_STAGES, timeoutMs: STAGE_TIMEOUT_MS,
  startupTimeoutMs: STAGE_TIMEOUT_MS,
});
after(() => runner.close());

for (const targetId of ['gameboy', 'nes']) for (const [drawingIndex, name] of DRAWING_NAMES.entries()) {
  // The configured product gate also retains its process-group kill deadline.
  // Individual phases, not an arbitrary sum of five builds and six cores,
  // carry the 30-second functional watchdog. Production build timers unchanged.
  test(`${targetId}: ${name} compiles, reaches exact framebuffer cells, moves and reimports`, async context => {
    const phases = [];
    const result = await runner.run({targetId, drawingIndex}, {
      signal: context.signal,
      onPhase(event) {
        if (event.type === 'stage-end') {
          phases.push({name: event.name, elapsedMs: event.elapsedMs});
          context.diagnostic(JSON.stringify({target: targetId, drawing: name, phase: event.name, elapsedMs: event.elapsedMs}));
        }
      },
    });
    assert.deepEqual(phases.map(phase => phase.name), NATIVE_STAGES, 'all native phases complete in order');
    assert.deepEqual(result.workload, {compiles: 5, cores: 6, frames: 418});
    assert.deepEqual(result.cleanup, {disposedCores: 6});
    console.log(JSON.stringify({...result, phases}));
  });
}
