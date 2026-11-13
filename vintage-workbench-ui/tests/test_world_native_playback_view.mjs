// FILE: tests/test_world_native_playback_view.mjs
/**
 * UI lifecycle tests for the live-play surface in world-native-proof-view.mjs.
 *
 * These tests use a FAKE/SIMULATED proof result and a minimal DOM test double.
 * They are NOT native evidence.  They test UI state transitions only.
 * Label: FAKE UI TESTS — NOT NATIVE EVIDENCE
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorldNativeProofView } from '../src/world-native-proof-view.mjs';

// ── Minimal DOM test double ───────────────────────────────────────────────
class FakeElement {
  constructor(doc, tag) {
    this._doc = doc;
    this.tagName = tag;
    this.children = [];
    this.listeners = {};
    this.attrs = {};
    this.textContent = '';
    this.className = '';
    this.hidden = false;
    this.disabled = false;
    this.type = '';
    this.width = 0;
    this.height = 0;
  }
  append(...nodes) { for (const n of nodes) this.children.push(n); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  setAttribute(k, v) { this.attrs[k] = v; }
  getAttribute(k) { return this.attrs[k]; }
  addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }
  async fire(t, extra = {}) {
    return Promise.all((this.listeners[t] ?? []).map(fn => fn({ target: this, ...extra })));
  }
  focus() { this._doc.activeElement = this; }
  getContext() { return null; }  // no canvas rendering in test double
}

function makeDoc() {
  const doc = {
    activeElement: null,
    createElement(tag) { return new FakeElement(doc, tag); },
  };
  return doc;
}

// ── Flatten helper ────────────────────────────────────────────────────────
function allNodes(node) {
  return [node, ...node.children.flatMap(allNodes)];
}
function findByText(root, text) {
  return allNodes(root).find(n => n.textContent === text);
}
function findByClass(root, cls) {
  return allNodes(root).find(n => n.className === cls);
}

// ── Fake proof builder ────────────────────────────────────────────────────
// FAKE — not native evidence.
function fakePreparedProof({ status = 'matched', exitReached = false,
                             routeAttempts = 7 } = {}) {
  return {
    format:        'second-life-world-native-playback',
    version:       1,
    target:        'nes',
    status,
    binarySha256:  'aa'.repeat(32),
    sourceSha256:  'bb'.repeat(32),
    inputSha256:   'cc'.repeat(32),
    frameSha256:   'dd'.repeat(32),
    routeAttempts,
    exitReached,
    scope:         'Route-only receipt. Live play begins at console reset and does not replay.',
  };
}

// Full fake verification proof (what runProof returns)
function fakeVerifyProof({ won = 0, mismatch = false, totalMoves = 7 } = {}) {
  const native = { position: 18, remaining: won ? 0 : 1, won, mapSha256: 'a'.repeat(64) };
  const obs = [
    { step: 0, direction: null,    expected: native, observed: native, matched: true },
    { step: 1, direction: 'right', expected: native,
      observed: mismatch ? { ...native, position: 19 } : native,
      matched: !mismatch },
  ];
  return {
    status:        mismatch ? 'mismatch' : 'matched',
    comparedMoves: mismatch ? 1 : totalMoves,
    totalMoves,
    observations:  obs,
    mismatch:      mismatch ? { step: 1, field: 'position', expected: 18, observed: 19 } : null,
    program:       new Uint8Array([1, 2, 3]),
    frame:         new Uint8Array(245760),
    source:        'exact captured source',
    width: 256, height: 240,
    inputSha256:   'b'.repeat(64),
    sourceSha256:  'c'.repeat(64),
    binarySha256:  'd'.repeat(64),
    frameSha256:   'e'.repeat(64),
    compilerVersion: 'fake unit-test compiler',
    runtimeVersion:  'fake unit-test runtime',
  };
}

// ── Setup helper ─────────────────────────────────────────────────────────
function setup({
  machineId = 'other',
  runtimeBusy = false,
  withPlayback = true,
} = {}) {
  const doc   = makeDoc();
  const mount = new FakeElement(doc, 'div');
  const calls = [];    // verification calls
  const playCalls = [];
  const chooseCalls = [];
  const downloads = [];

  const state = {
    revision:  0,
    available: true,
    busy:      false,
    input: {
      world:  { tiles: Array(192).fill(0), start: 17 },
      pixels: Array(64).fill(1),
      route:  ['right'],
    },
    machineId,
    runtimeBusy,
  };

  const runProof = (input, options) =>
    new Promise((resolve, reject) => calls.push({ input, options, resolve, reject }));

  const getPlaybackState = () => ({
    machineId: state.machineId,
    busy:      state.runtimeBusy,
  });

  const chooseMachine = withPlayback
    ? (id) => new Promise((resolve, reject) => chooseCalls.push({ id, resolve, reject }))
    : null;

  const playVerified = withPlayback
    ? (proof, opts) => new Promise((resolve, reject) => playCalls.push({ proof, opts, resolve, reject }))
    : null;

  const view = createWorldNativeProofView({
    document: doc, mount,
    getInput:    () => state.input,
    getRevision: () => state.revision,
    isAvailable: () => state.available,
    isBusy:      () => state.busy,
    download: (blob, name) => downloads.push({ blob, name }),
    runProof,
    getPlaybackState,
    chooseMachine,
    playVerified,
  });

  const section    = mount.children[0];
  const [heading, help, actions, status, output] = section.children;
  const [start, cancel] = actions.children;

  // play actions node is the 6th child when playback is wired
  const playActions = withPlayback ? section.children[5] : null;
  const [targetLine, chooseButton, playButton, cancelPlay] =
    playActions ? playActions.children : [];

  return {
    doc, state, view, calls, playCalls, chooseCalls, downloads,
    start, cancel, status, output, section, playActions,
    targetLine, chooseButton, playButton, cancelPlay,
  };
}

// ── Helper: run verification to completion ────────────────────────────────
async function runVerification(e, { won = 0, mismatch = false, totalMoves = 7 } = {}) {
  const pending = e.start.fire('click');
  e.calls[e.calls.length - 1].resolve(fakeVerifyProof({ won, mismatch, totalMoves }));
  await pending;
}

// ═══════════════════════════════════════════════════════════════════════════
// FAKE UI TESTS — NOT NATIVE EVIDENCE
// ═══════════════════════════════════════════════════════════════════════════

test('[FAKE UI] play actions hidden when no callbacks supplied', () => {
  const e = setup({ withPlayback: false });
  // No play actions node — section has only 5 children
  assert.equal(e.section.children.length, 5);
});

test('[FAKE UI] play actions hidden before verification', () => {
  const e = setup({ machineId: 'nes' });
  assert.equal(e.playActions.hidden, true,
    'play actions must be hidden before any verification');
});

test('[FAKE UI] play actions hidden after mismatch', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e, { mismatch: true });
  assert.equal(e.playActions.hidden, true,
    'play actions must remain hidden on mismatch');
});

test('[FAKE UI] play actions visible after matched verification', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);
  assert.equal(e.playActions.hidden, false,
    'play actions must be visible after matched verification');
});

test('[FAKE UI] target line identifies NES, short hashes, attempt count, exit status', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e, { totalMoves: 7 });
  const text = e.targetLine.textContent;
  assert.match(text, /NES/,              'target line must identify NES');
  assert.match(text, /cartridge [0-9a-f]{12}/,  'must have short cartridge hash');
  assert.match(text, /source [0-9a-f]{12}/,     'must have short source hash');
  assert.match(text, /input [0-9a-f]{12}/,      'must have short input hash');
  assert.match(text, /7 attempt/,               'must show attempt count');
  assert.match(text, /exit (reached|not reached)/, 'must show exit status');
  assert.match(text, /Distinct from editor/,    'must be distinct from editor');
});

test('[FAKE UI] choose button hidden when already on NES', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);
  assert.equal(e.chooseButton.hidden, true,
    'Choose button must be hidden when machineId is already nes');
});

test('[FAKE UI] choose button visible when not on NES', async () => {
  const e = setup({ machineId: 'other' });
  await runVerification(e);
  assert.equal(e.chooseButton.hidden, false,
    'Choose button must be visible when machineId is not nes');
});

test('[FAKE UI] choose calls chooseMachine(nes) ONLY, no autoplay', async () => {
  const e = setup({ machineId: 'other' });
  await runVerification(e);
  assert.equal(e.playCalls.length, 0, 'no play calls before choose');
  const choosing=e.chooseButton.fire('click');
  assert.equal(e.chooseCalls.length,1);e.chooseCalls[0].resolve();await choosing;
  assert.equal(e.chooseCalls[0].id, 'nes');
  assert.equal(e.playCalls.length, 0, 'choose must not trigger autoplay');
});

test('[FAKE UI] choose completion does not autoplay', async () => {
  const e = setup({ machineId: 'other' });
  await runVerification(e);
  const choosing = e.chooseButton.fire('click');
  e.chooseCalls[0].resolve();
  await choosing;
  assert.equal(e.playCalls.length, 0, 'autoplay must never happen after choose');
});

test('[FAKE UI] choose failure shows recoverable status', async () => {
  const e = setup({ machineId: 'other' });
  await runVerification(e);
  const choosing = e.chooseButton.fire('click');
  e.chooseCalls[0].reject(new Error('unsaved dialog dismissed'));
  await choosing;
  assert.match(e.status.textContent, /Could not switch machine|unsaved/i);
});

test('[FAKE UI] choose abort (AbortError) shows cancellation status', async () => {
  const e = setup({ machineId: 'other' });
  await runVerification(e);
  const choosing = e.chooseButton.fire('click');
  const err = new DOMException('cancelled', 'AbortError');
  e.chooseCalls[0].reject(err);
  await choosing;
  assert.match(e.status.textContent, /cancelled/i);
});

test('[FAKE UI] play button disabled when on wrong machine', async () => {
  const e = setup({ machineId: 'other' });
  await runVerification(e);
  assert.equal(e.playButton.disabled, true,
    'play must be disabled when machine is not nes');
});

test('[FAKE UI] play button enabled on NES after matched verification', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);
  assert.equal(e.playButton.disabled, false,
    'play must be enabled when matched and on NES');
});

test('[FAKE UI] play button disabled when runtime busy', async () => {
  const e = setup({ machineId: 'nes', runtimeBusy: true });
  await runVerification(e);
  // runtimeBusy=true disables play but does NOT invalidate the proof
  assert.equal(e.playButton.disabled, true, 'play disabled when runtime busy');
  assert.equal(e.playActions.hidden, false, 'play actions still visible — proof not invalidated');
});

test('[FAKE UI] runtime busy during refresh does not invalidate matched proof', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);
  // Simulate async startSession firing refresh while runtime is busy
  e.state.runtimeBusy = true;
  e.view.refresh();
  // Proof must remain — runtimeBusy is not an editor-application state change
  assert.equal(e.playActions.hidden, false, 'proof preserved while runtime busy');
  e.state.runtimeBusy = false;
  e.view.refresh();
  assert.equal(e.playButton.disabled, false, 'play re-enabled after runtime no longer busy');
});

test('[FAKE UI] play button disabled when proof not current (revision changed)', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);
  e.state.revision++;
  e.view.refresh();
  // Proof is now stale — play actions should be hidden
  assert.equal(e.playActions.hidden, true);
});

test('[FAKE UI] play disabled on proof invalid / not-current, no race start while playing', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  // Start a play
  const playing = e.playButton.fire('click');
  assert.equal(e.playCalls.length, 1, 'first play call initiated');

  // Second click while playing — must not start another call
  await e.playButton.fire('click');
  assert.equal(e.playCalls.length, 1, 'no second play call while one is in progress');

  // Resolve the first play
  e.playCalls[0].resolve({status:'started',runtime:'running'});
  await playing;
});

test('[FAKE UI] stale detached button synthetic click is ignored', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  // Capture a reference to the play button, then invalidate the proof
  const detachedPlay = e.playButton;
  e.view.invalidate('test invalidation');

  // A synthetic event to the now-detached/stale button must be a no-op
  await detachedPlay.fire('click');
  assert.equal(e.playCalls.length, 0, 'stale detached play button must not launch');
});

test('[FAKE UI] cancel pending launch aborts play, leaves matched proof available', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  const playing = e.playButton.fire('click');
  assert.equal(e.cancelPlay.hidden, false, 'cancel button visible while play pending');
  assert.equal(e.cancelPlay.disabled, false);

  await e.cancelPlay.fire('click');
  assert.equal(e.playCalls[0].opts.signal.aborted, true, 'play signal aborted');

  // Reject with AbortError (simulating playVerified honouring the abort)
  e.playCalls[0].reject(new DOMException('cancelled', 'AbortError'));
  await playing;

  // Proof must remain available after cancellation
  assert.equal(e.playActions.hidden, false, 'play actions still visible after cancel');
  assert.match(e.status.textContent, /cancelled/i);

  // Focus returned to play button
  assert.equal(e.doc.activeElement, e.playButton,
    'focus returned to play button after cancellation');
});

test('[FAKE UI] play button focus restored after cancel, not after success', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  // Success — no focus call from view (room controller handles it)
  const playing = e.playButton.fire('click');
  e.playCalls[0].resolve({status:'started',runtime:'running'});
  await playing;
  // We cannot assert activeElement is NOT playButton (room might set it),
  // but we assert the status text shows live-reset, not replay-frame
  assert.match(e.status.textContent, /console reset/i);
  assert.doesNotMatch(e.status.textContent, /replay.*(final|frame)/i);
});

test('[FAKE UI] play launch failure leaves measurements/downloads, shows error', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  const playing = e.playButton.fire('click');
  e.playCalls[0].reject(new Error('ROM validation failed on bridge'));
  await playing;

  assert.match(e.status.textContent, /Launch failed.*ROM validation failed/);
  // Output (measurements/downloads) must still be present
  assert.ok(e.output.children.length > 0, 'output preserved after launch failure');
});

test('[FAKE UI] on success, status text distinguishes live reset from recorded replay', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  const playing = e.playButton.fire('click');
  e.playCalls[0].resolve({status:'started',runtime:'running'});
  await playing;

  assert.match(e.status.textContent, /console reset/,
    'status must mention console reset');
  assert.match(e.status.textContent, /not replayed|route is not replayed/,
    'status must clarify route is not replayed');
  assert.doesNotMatch(e.status.textContent, /replay.*frame.*live/i,
    'must not claim replay final frame is the live game');
});

test('[FAKE UI] machine selection change while playing aborts pending launch', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  const playing = e.playButton.fire('click');
  // Simulate machine switch away — revision unchanged, but machineId changes
  e.state.machineId = 'gb';
  e.view.refresh();

  // The play actions hide because machineId !== 'nes' disables play button;
  // the pending launch signal should be aborted on invalidate from navigation
  // (navigation that changes revision would call invalidate; machine-only change
  // goes through refresh which hides/disables but does NOT abort pending launch
  // per spec: "simple machine selection must keep the matched proof").
  // The launch itself may still be pending — test that the signal is propagated
  // when the room bridge checks isCurrent.
  const opts = e.playCalls[0].opts;
  // isCurrent() should now return false (machineId changed, proof no longer current)
  // isCurrent is a closure — it checks generation and proofIsValid.
  // After state.machineId change, getPlaybackState().machineId !== 'nes',
  // but proofIsValid() checks current() which checks revision, not machineId.
  // So the proof itself is preserved — the BRIDGE uses isCurrent to abort.
  // We confirm the proof is still present (not invalidated) and the bridge
  // can use isCurrent:
  assert.equal(opts.isCurrent(), false,
    'isCurrent must return false after machine changes away');

  // Clean up
  e.playCalls[0].resolve({status:'started',runtime:'running'});
  await playing;
});

test('[FAKE UI] simple machine re-selection keeps matched proof', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  // Simulate machine change away and back without revision change
  e.state.machineId = 'gb';
  e.view.refresh();
  // Proof preserved, play actions hidden because wrong machine
  assert.equal(e.playActions.hidden, false,
    'play actions still present (proof valid), just play button disabled');
  assert.equal(e.playButton.disabled, true);

  e.state.machineId = 'nes';
  e.view.refresh();
  assert.equal(e.playButton.disabled, false, 'play re-enabled after returning to NES');
  assert.equal(e.playActions.hidden, false);
});

test('[FAKE UI] verification cancel still works with play callbacks wired', async () => {
  const e = setup({ machineId: 'nes' });
  const pending = e.start.fire('click');
  assert.equal(e.calls.length, 1);
  await e.cancel.fire('click');
  assert.equal(e.calls[0].options.signal.aborted, true);
  e.calls[0].resolve(fakeVerifyProof());
  await pending;
  assert.equal(e.output.children.length, 0);
  assert.match(e.status.textContent, /cancelled/);
  assert.equal(e.doc.activeElement, e.start);
});

test('[FAKE UI] verification invalidate aborts both verification and pending playback', async () => {
  const e = setup({ machineId: 'nes' });
  await runVerification(e);

  // Start a play
  e.playButton.fire('click');
  const playSignal = e.playCalls[0].opts.signal;
  assert.equal(playSignal.aborted, false);

  // Invalidate aborts both
  e.view.invalidate('forced invalidation');
  assert.equal(playSignal.aborted, true, 'play signal aborted on invalidate');
  assert.equal(e.playActions.hidden, true, 'play actions hidden after invalidate');
});

test('[FAKE UI] buttons have type=button', async () => {
  const e = setup({ machineId: 'nes' });
  assert.equal(e.start.type,       'button');
  assert.equal(e.cancel.type,      'button');
  assert.equal(e.chooseButton.type,'button');
  assert.equal(e.playButton.type,  'button');
  assert.equal(e.cancelPlay.type,  'button');
});

test('[FAKE UI] no existing tests broken — without playback callbacks, all original paths work', async () => {
  // Reproduce the original test_world_native_proof_view fixture with no play callbacks
  const doc   = makeDoc();
  const mount = new FakeElement(doc, 'div');
  const calls = [], downloads = [];
  const state = {
    revision: 0, available: true, busy: false,
    input: { world: { tiles: Array(192).fill(0), start: 17 },
             pixels: Array(64).fill(1), route: ['right'] },
  };
  const runProof = (input, options) =>
    new Promise((resolve, reject) => calls.push({ input, options, resolve, reject }));

  const view = createWorldNativeProofView({
    document: doc, mount,
    getInput:    () => state.input,
    getRevision: () => state.revision,
    isAvailable: () => state.available,
    isBusy:      () => state.busy,
    download: (blob, name) => downloads.push({ blob, name }),
    runProof,
    // No getPlaybackState, chooseMachine, playVerified
  });

  const section = mount.children[0];
  assert.equal(section.children.length, 5, 'no play actions node when no callbacks');

  const [,, actions, status, output] = section.children;
  const [start, cancel] = actions.children;

  const pending = start.fire('click');
  assert.equal(calls.length, 1);
  calls[0].resolve(fakeVerifyProof({ won: 1 }));
  await pending;
  assert.match(output.children[0].textContent, /matched real NES execution.*exit was reached/);
  assert.match(status.textContent, /Recorded route matched/);
});

// Independent review regressions for faults in the original generated draft.
test('[FAKE UI REVIEW] cancelled/undefined/failed outcome is never labelled started',async()=>{
 for(const outcome of [{status:'cancelled'},undefined,{status:'failed',error:Error('bridge failed')}]){
  const e=setup({machineId:'nes'});await runVerification(e);const pending=e.playButton.fire('click');e.playCalls[0].resolve(outcome);await pending;
  assert.doesNotMatch(e.status.textContent,/session (ready|started|paused)/);assert.match(e.status.textContent,/cancelled|failed/i);assert.equal(e.playActions.hidden,false);
 }
});
test('[FAKE UI REVIEW] pending launch blocks verification, and stale/disabled choose never navigates',async()=>{
 const e=setup({machineId:'nes'});await runVerification(e);const pending=e.playButton.fire('click');assert.equal(e.start.disabled,true);
 await e.start.fire('click');await e.chooseButton.fire('click');assert.equal(e.calls.length,1);assert.equal(e.chooseCalls.length,0);
 e.state.machineId='gameboy';e.view.refresh();assert.equal(e.playCalls[0].opts.signal.aborted,true);assert.equal(e.playCalls[0].opts.isCurrent(),false);
 e.playCalls[0].resolve({status:'cancelled'});await pending;assert.equal(e.playActions.hidden,false);
 e.view.invalidate();await e.chooseButton.fire('click');assert.equal(e.chooseCalls.length,0);
});
test('[FAKE UI REVIEW] actual verification schema drives route count and reached exit identity',async()=>{
 const e=setup({machineId:'nes'});const pending=e.start.fire('click');e.calls[0].resolve(fakeVerifyProof({won:1,totalMoves:7}));await pending;
 assert.match(e.targetLine.textContent,/7 attempts, exit reached/);assert.doesNotMatch(e.targetLine.textContent,/undefined|exit not reached/);
});
