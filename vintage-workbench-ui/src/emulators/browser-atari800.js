// Browser-local genuine Atari800 adapter with bundled replacement OS/BASIC. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled program.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {ATARI800_WIDTH as WIDTH, ATARI800_HEIGHT as HEIGHT, ATARI800_FRAMERATE, ATARI800_KEYS} from './atari800-format.mjs';
import {ATARI800_MACHINE_KEYS, ATARI800_MAX_ATR_BYTES, validateAtari800Media} from './atari800-media.mjs';
import {createAtari800Audio} from './atari800-audio.mjs';
export {validateAtari800Media} from './atari800-media.mjs';
export {validateAtari800XEX} from './atari800-format.mjs';
const JOYSTICK_KEYS = Object.freeze({...ATARI800_KEYS, F2: true, F3: true, F4: true, F7: true});

// Learning beacon observation (opt-in, no UI). observeBeaconPosition() arms exactly one request for the
// unmodified-input startup of the Beacon Pond XEX. Nothing runs unless a request is armed: the ordinary frame path
// only tests one null variable, and arming posts no worker message and starts no timer, pause, debug sample,
// extra Worker or animation frame. The request is evaluated synchronously on each frame that the production Worker
// returned after arming AND that this adapter then painted while running in the same run (a discarded, paused,
// debugger or stale-generation frame never counts). A fresh cold start paints two transitional frames (Chrome
// shows a non-mode-E 336px picture on the first and unsettled rows on the second), so frames whose native frame
// number is below BEACON_FIRST_FRAME are neither scanned nor counted. At most ATARI800_BEACON_SAMPLE_LIMIT
// frames from that number on are examined; a frame without a recognisable scene keeps the request waiting for the
// next frame the run already schedules. Waiting uses only those scheduled frames: no timer, message or extra frame. The scanned bytes are the adapter's own ImageData buffer that was just handed to putImageData, i.e.
// the 384x240 RGBA frame the Worker returned. No canvas readback, CPU/register/memory sample, source constant or
// predicted palette colour is used.
//
// Coordinate definition (all derived from the pixels, none assumed):
//  - Side overscan: the real core paints a constant vertical border at both frame edges. It is ignored only when it is
//    verifiable: the leftmost and rightmost columns are each one uniform colour over every row, the two colours are
//    equal, and that colour differs from the background. The contiguous constant columns of that colour are then
//    excluded from the row analysis (x values stay raw frame coordinates). Anything else is left untouched, so a
//    border that is simply background coloured is never trimmed and an uneven or non-uniform edge is not guessed at.
//  - Background = the dominant colour of the frame. The ripple bands that Beacon Pond writes across all 40 bytes
//    of several mode-E rows are contiguous non-background spans of identical extent; that shared extent
//    [left, right] IS the native playfield, so the border is everything outside it.
//  - scale = playfield width / 160. ANTIC mode E has 160 pixels across the normal-width playfield. The width must
//    be an exact multiple of 160, otherwise the frame is rejected as 'viewport'; the physical emulation scale is
//    measured, never guessed.
//  - The beacon is the only run exactly 4*scale pixels wide (one packed byte of four mode-E pixels), aligned to
//    the byte grid, inside a ripple row that is otherwise one colour ("band"), with that band colour on both
//    flanks and on the rows directly above and below, and a colour different from both band and background.
//  - x      = (frameX - playfield.left) / scale: native mode-E pixel from the playfield's left edge (0..159).
//  - column = x / 4: the byte column, i.e. the program's xpos.
//  - frameX / frameY are raw coordinates in the 384x240 buffer and include the border offset.
// Zero or several matches, a non-opaque or wrong-sized buffer, a playfield clipped by the frame, conflicting
// playfield extents or a non-integer scale are rejected, never guessed. Resolves {x, column, frameX, frameY, scale,
// playfield, colors, frame, generation, width, height, attempts}. Rejections carry error.code: not-running, busy,
// unsupported, stale, late, cancelled, viewport, invalid-frame, playfield-not-found, beacon-not-found,
// beacon-ambiguous. Only a program-run key press, warm reset or disk mount makes a run 'stale'.
export const ATARI800_BEACON_SAMPLE_LIMIT = 6;
export const ATARI800_BEACON_EARLY_FRAMES = 300;
const BEACON_PIXELS_PER_BYTE = 4, BEACON_PLAYFIELD_PIXELS = 160, BEACON_MIN_BAND_ROWS = 6;
// Native frames 1 and 2 of a fresh run are transitional; the picture is stable from frame 3 (measured in Chrome).
const BEACON_FIRST_FRAME = 3;
const BEACON_RETRY_CODES = new Set(['playfield-not-found', 'beacon-not-found']);
const beaconError = (code, message) => Object.assign(new Error(message), {name: 'BeaconObservationError', code});
/**
 * Locates the unique placed Beacon Pond beacon in one painted 384x240 RGBA frame, or throws a coded error.
 * @param {Uint8ClampedArray} data
 */
export function locateAtari800Beacon(data) {
  if (!(data instanceof Uint8ClampedArray) || data.length !== WIDTH * HEIGHT * 4)
    throw beaconError('invalid-frame', `The painted Atari800 frame is not a ${WIDTH}x${HEIGHT} RGBA buffer.`);
  for (let i = 3; i < data.length; i += 4)
    if (data[i] !== 255) throw beaconError('invalid-frame', 'The painted Atari800 frame is not fully opaque.');
  const rgb = (x, y) => { const i = (y * WIDTH + x) * 4; return data[i] << 16 | data[i + 1] << 8 | data[i + 2]; };
  const counts = new Map();
  let background = 0, most = 0;
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const color = rgb(x, y), n = (counts.get(color) || 0) + 1;
    counts.set(color, n);
    if (n > most) { most = n; background = color; }
  }
  if (most * 2 <= WIDTH * HEIGHT) throw beaconError('playfield-not-found', 'The Atari800 frame has no dominant background colour.');
  // Invariant side overscan: a uniform non-background column colour shared by both frame edges is not part of the scene.
  const uniform = (x, color) => { for (let y = 0; y < HEIGHT; y++) if (rgb(x, y) !== color) return false; return true; };
  let lo = 0, hi = WIDTH - 1;
  const edge = rgb(0, 0);
  if (edge !== background && uniform(0, edge) && uniform(WIDTH - 1, edge)) {
    while (lo < WIDTH && uniform(lo, edge)) lo++;
    while (hi >= 0 && uniform(hi, edge)) hi--;
    if (lo >= hi) throw beaconError('playfield-not-found', 'The Atari800 frame has no scene between its side borders.');
  }
  // Non-background extent of each row inside [lo, hi]; "solid" means no background pixel inside it.
  const rows = [];
  for (let y = 0; y < HEIGHT; y++) {
    let left = -1, right = -1, lit = 0;
    for (let x = lo; x <= hi; x++) if (rgb(x, y) !== background) { if (left < 0) left = x; right = x; lit++; }
    rows.push(lit ? {left, right, solid: lit === right - left + 1} : null);
  }
  const groups = new Map();
  for (const row of rows) {
    if (!row?.solid) continue;
    const key = `${row.left}:${row.right}`;
    groups.set(key, {left: row.left, right: row.right, count: (groups.get(key)?.count || 0) + 1});
  }
  const fields = [...groups.values()].filter(group => group.count >= BEACON_MIN_BAND_ROWS);
  if (!fields.length) throw beaconError('playfield-not-found', 'No Atari800 ripple-band playfield is painted.');
  if (fields.length > 1) throw beaconError('viewport', 'The Atari800 frame shows conflicting playfield extents.');
  const {left: L, right: R} = fields[0], span = R - L + 1;
  if (span < BEACON_PLAYFIELD_PIXELS) throw beaconError('playfield-not-found', 'The painted Atari800 bands are narrower than a mode-E playfield.');
  if (L <= lo || R >= hi) throw beaconError('viewport', 'The Atari800 playfield touches the frame edge or its constant side border, so its border is clipped.');
  if (span % BEACON_PLAYFIELD_PIXELS) throw beaconError('viewport', `The Atari800 playfield is ${span} pixels wide, not a whole multiple of ${BEACON_PLAYFIELD_PIXELS} mode-E pixels.`);
  const scale = span / BEACON_PLAYFIELD_PIXELS, run = BEACON_PIXELS_PER_BYTE * scale;
  const found = [];
  for (let y = 1; y < HEIGHT - 1; y++) {
    const row = rows[y];
    if (!row?.solid || row.left !== L || row.right !== R) continue;
    for (let start = L; start <= R;) {
      const color = rgb(start, y);
      let end = start;
      while (end < R && rgb(end + 1, y) === color) end++;
      const first = start; start = end + 1;
      if (end - first + 1 !== run || (first - L) % run !== 0 || first === L || end === R) continue;
      const band = rgb(first - 1, y);
      if (color === background || band === background || band === color || rgb(end + 1, y) !== band) continue;
      // The row must be one band colour interrupted only by this run.
      let others = 0;
      for (let x = L; x <= R; x++) if (rgb(x, y) !== band) others++;
      if (others !== run) continue;
      let framed = true;
      for (let x = first - 1; x <= end + 1 && framed; x++) framed = rgb(x, y - 1) === band && rgb(x, y + 1) === band;
      if (framed) found.push({x: first, y, color, band});
    }
  }
  if (found.length > 1) throw beaconError('beacon-ambiguous', 'More than one Atari800 beacon shape is painted.');
  if (!found.length) throw beaconError('beacon-not-found', 'No complete Atari800 beacon is painted.');
  const [beacon] = found, offset = beacon.x - L;
  return Object.freeze({
    x: offset / scale, column: offset / run, frameX: beacon.x, frameY: beacon.y, scale,
    playfield: Object.freeze({left: L, right: R, width: span}),
    colors: Object.freeze({beacon: beacon.color, band: beacon.band, background}),
  });
}

export function createBrowserAtari800Adapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-atari800-worker.js', import.meta.url), {type: 'module'}),
  debugWorkerFactory = () => new Worker(new URL('./browser-atari800-debug-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = () => createAtari800Audio(),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT, muted: true, volume: 1, inputMode: 'joystick'};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let audioIntent = 0, frameId = 0, pendingFrame = null, pendingStart = null;
  let debugAction=null, stepBudget=0, watches=[], breakpoints=[];
  /** @type {{token:number, owner:object, attempts:number, resolve:Function, reject:Function}|null} Opt-in beacon request; never armed by default. */
  let observation = null;
  const STEPPING=['step','over','out'], ADVANCED_REASONS=['over','return','untracked','limit'], ADVANCED_FRAMES=32;
  let diskId = 0, pendingDisk = null, recoveryDisk = null;
  /** @type {{id:number, resolve:(value:boolean)=>void, timer:ReturnType<typeof setTimeout>}|null} */
  let pendingReset = null;
  let resetId = 0, retiredResetId = 0;
  const retiredDiskIds = new Set();
  // Play State: opaque handles map to adapter-private records. Only the latest capture is valid.
  /** @type {{id:number, kind:'capture'|'restore', frames:number, record?:{generation:number, owner:object, token:number, frames:number}, owner:object, resolve:(value:object|boolean)=>void, reject:(reason:Error)=>void, timer:ReturnType<typeof setTimeout>}|null} */
  let pendingPlay = null;
  /** @type {{generation:number, owner:object, token:number, frames:number}|null} */
  let playSlot = null;
  let playId = 0;
  const playHandles = new WeakMap(), retiredPlayIds = new Set();
  const PLAY_TIMEOUT_MS = 5000;
  const cancelled = () => Object.assign(new Error('Atari800 disk request cancelled because the runtime changed.'), {name: 'AbortError'});
  const settleDisk = (error, disk) => {
    const pending = pendingDisk; pendingDisk = null;
    if (!pending) return;
    clearTimer(pending.timer);
    retiredDiskIds.add(pending.id);
    if (retiredDiskIds.size > 128) retiredDiskIds.delete(retiredDiskIds.values().next().value);
    if (error) pending.reject(error); else pending.resolve(disk);
  };
  // Live SIO formats can produce geometry outside the import/storage contract.
  // Recovery/export preserve exact bounded bytes rather than revalidating imports.
  const validDiskSnapshot = disk => disk && disk.bytes instanceof Uint8Array && disk.bytes.length >= 16 && disk.bytes.length <= ATARI800_MAX_ATR_BYTES && typeof disk.writable === 'boolean' && (disk.byteLength === undefined || disk.byteLength === disk.bytes.length);
  const held = new Set();
  const safe = (callback, value) => { try { callback(value); } catch { /* Consumer exceptions cannot leak workers. */ } };
  const settleObservation = error => {
    const pending = observation; observation = null;
    if (pending && error) pending.reject(error);
  };
  // A key press, warm reset or disk mount means the run no longer shows the untouched startup; it stays stale.
  const markDirty = reason => {
    if (resource && !resource.dirty) resource.dirty = reason;
    settleObservation(beaconError('stale', `Atari800 beacon observation cancelled: ${reason} changed the run after startup.`));
  };
  // Takes the armed request's sample from the bytes just painted. Called only when a request exists.
  function sampleObservation(current, frames) {
    const request = observation;
    if (!request) return;
    try {
      if (request.token !== generation || request.owner !== current || resource !== current || status.state !== 'running' || current.dirty)
        throw beaconError('stale', 'Atari800 beacon observation no longer matches the painted run.');
      if (frames > ATARI800_BEACON_EARLY_FRAMES)
        throw beaconError('late', `Atari800 beacon observation is limited to the first ${ATARI800_BEACON_EARLY_FRAMES} frames.`);
      if (current.canvas.width !== WIDTH || current.canvas.height !== HEIGHT || current.image.data.length !== WIDTH * HEIGHT * 4)
        throw beaconError('viewport', 'The Atari800 viewport is not the native frame size.');
      // Transitional cold-start frame: skip without scanning or counting; the next scheduled frame is examined.
      if (frames < BEACON_FIRST_FRAME) return;
      request.attempts++;
      let located;
      try { located = locateAtari800Beacon(current.image.data); }
      catch (error) {
        if (!BEACON_RETRY_CODES.has(error.code)) throw error;
        // Wait for the next frame the run already schedules; never wake the runtime for it.
        if (request.attempts < ATARI800_BEACON_SAMPLE_LIMIT) return;
        throw Object.assign(error, {attempts: request.attempts});
      }
      observation = null;
      request.resolve(Object.freeze({...located, frame: frames, generation: request.token, width: WIDTH, height: HEIGHT, attempts: request.attempts}));
    } catch (error) { observation = null; request.reject(error); }
  }
  const update = (state, error) => {
    if (state !== 'running') settleObservation(beaconError('not-running', 'The Atari800 left the running state before a frame was observed.'));
    status = {...status, state};
    // A paused source-debug session always holds its suspended frame, so only a checkpoint operation is "busy" there.
    if (status.playStateSupported !== undefined) status.playStateBusy = status.playStateSupported === true && state === 'paused' && !!(pendingPlay || (!status.debugSupported && pendingFrame));
    if (error) status.error = String(error.message || error); else delete status.error;
    safe(onStatus, {...status});
  };
  const cancelWatchdog = () => { if (timer !== null) clearTimer(timer); timer = null; };
  // A throwing per-frame sink must not stop video: drop it, fail muted and cancel any pending unmute.
  // A later explicit setMuted(false) creates a fresh sink.
  const failAudio = (current, error) => {
    const failed = current.audio;
    current.audio = null; status.muted = true; audioIntent++;
    try { failed?.dispose(); } catch { /* Video owns an independent lifetime. */ }
    safe(onOutput, `POKEY audio unavailable; video continues muted: ${error?.message || error}`);
  };
  const release = () => {
    audioIntent++; held.clear(); resource?.audio?.silence();
    if (resource) resource.worker.postMessage({type: 'release'});
  };
  /** @param {boolean} completed */
  const settleReset = completed => {
    const pending = pendingReset; pendingReset = null;
    if (pending) {
      retiredResetId = pending.id;
      clearTimer(pending.timer); pending.resolve(completed);
    }
  };
  const discardWorker = worker => {
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    try { worker.terminate(); } catch { /* Already gone. */ }
  };
  const settlePlay = (error, value) => {
    const pending = pendingPlay; pendingPlay = null;
    if (!pending) return;
    clearTimer(pending.timer);
    // An unadopted checkpoint candidate never outlives its operation.
    if (pending.stage) { discardWorker(pending.stage.worker); pending.stage = null; }
    retiredPlayIds.add(pending.id);
    if (retiredPlayIds.size > 128) retiredPlayIds.delete(retiredPlayIds.values().next().value);
    if (error) pending.reject(error); else pending.resolve(value);
  };
  // Normal play (XEX-only, or XEX/ATR with a mounted disk) may be snapshot-eligible, but only when the
  // worker confirms it. The debugger never is. Disk bytes never cross to the UI; only size/writable do.
  const playEligible = () => !!resource && !status.debugSupported;
  const playDisk = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || 'bytes' in value || !Number.isSafeInteger(value.byteLength) ||
        value.byteLength < 16 || value.byteLength > ATARI800_MAX_ATR_BYTES || typeof value.writable !== 'boolean')
      throw new Error('Invalid Atari800 play state disk metadata.');
    return {byteLength: value.byteLength, writable: value.writable};
  };
  const sameDisk = (a, b) => a === b || (!!a && !!b && a.byteLength === b.byteLength && a.writable === b.writable);
  const applyPlaySupport = value => {
    if (value !== undefined && typeof value !== 'boolean') throw new Error('Invalid Atari800 play state support flag.');
    status.playStateSupported = value === true && playEligible();
  };
  // A media attempt or reset makes any saved state unusable; support returns only from a later worker reply.
  const invalidatePlay = () => {
    playSlot = null;
    if (status.playStateSupported !== undefined) status.playStateSupported = false;
  };
  const cleanup = () => {
    settleObservation(beaconError('cancelled', 'Atari800 beacon observation cancelled because the runtime changed.'));
    settlePlay(cancelled()); playSlot = null; retiredPlayIds.clear();
    delete status.playStateSupported; delete status.playStateBusy;
    debugAction=null;stepBudget=0;watches=[];breakpoints=[];delete status.debugWatchesSupported;delete status.debugAdvancedSupported;delete status.debugAnticSupported;status.debugSupported=false;status.debugBusy=false;status.debug=null;
    audioIntent++; status.muted = true;
    settleDisk(cancelled()); retiredDiskIds.clear();
    settleReset(false);
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null;
    cancelWatchdog(); held.clear();
    const old = resource; resource = null;
    if (old) {
      old.worker.onmessage = old.worker.onerror = old.worker.onmessageerror = null;
      old.worker.terminate();
      old.audio?.dispose();
    }
  };
  const settleStart = error => {
    const pending = pendingStart; pendingStart = null;
    if (pending) { if (error) pending.reject(error); else pending.resolve(); }
  };
  const fail = error => {
    settleObservation(error);
    settlePlay(error);
    if (status.disk?.writable && !recoveryDisk && !/unsaved disk writes may be lost/.test(error.message)) error = new Error(`${error.message || error} Runtime recovery is unavailable; unsaved disk writes may be lost.`);
    cleanup(); settleStart(error); update('error', error);
  };
  const armWatchdog = (token, ms, message) => {
    cancelWatchdog(); timer = setTimer(() => {
      timer = null;
      if (token === generation) fail(new Error(message));
    }, ms);
  };
  const schedule = token => {
    if (raf === null && resource && token === generation && status.state === 'running' && !pendingDisk && !pendingReset) raf = requestFrame(time => tick(time, token));
  };
  function tick(time, token) {
    raf = null;
    if (token !== generation || status.state !== 'running' || !resource || pendingFrame !== null || pendingReset) return;
    try {
      if (!Number.isFinite(time)) throw new Error('Invalid Atari800 animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * ATARI800_FRAMERATE / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      debt -= count;
      pendingFrame = {id: ++frameId, count, audioIntent, discard: false};
      armWatchdog(token, 2000, 'Atari800 frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type: 'frame', id: pendingFrame.id, count});
    } catch (error) { if (token === generation) fail(error); }
  }
  async function start({program, filename, inputMode = 'joystick', diskWritable = false, basicEnabled = false, debug = false, checkpoint = true, readOnlyDisk} = {}) {
    const token = ++generation;
    cleanup(); recoveryDisk = null; settleStart(); status.disk = null; status.frames = 0; update('loading');
    // A consumer may synchronously Stop or start another XEX from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      if (!['joystick', 'keyboard'].includes(inputMode)) throw new TypeError('Atari800 input mode must be joystick or keyboard.');
      if (typeof checkpoint !== 'boolean') throw new TypeError('Atari800 checkpoint option must be a boolean.');
      if (typeof diskWritable !== 'boolean' || typeof basicEnabled !== 'boolean') throw new TypeError('Atari800 disk/BASIC options must be booleans.');
      status.inputMode = inputMode;
      const format = filename?.split('.').at(-1).toLowerCase();
      const bytes = program === undefined ? undefined : new Uint8Array(validateAtari800Media(program, {format}));
      if(debug&&(format!=='xex'||!bytes))throw new Error('Atari800 source debugging requires an XEX build.');
      status.debugSupported=debug;status.debugBusy=debug;
      if (format === 'atr') status.disk = {byteLength: bytes.length, writable: diskWritable && bytes[15] === 0};
      // Optional read-only D1 ATR, only for an explicit source-debug XEX launch. The caller's array is only read.
      // diskBytes is a private copy that is transferred to this Worker; resource.disk (below) is a second private
      // copy that every cold candidate re-copies, so a transfer never detaches the retained original.
      let diskBytes, diskLength = 0;
      if (readOnlyDisk !== undefined) {
        if (!debug || format !== 'xex') throw new Error('Atari800 read-only D1 needs a source-debug XEX launch.');
        if (diskWritable || basicEnabled) throw new Error('Atari800 read-only D1 cannot be combined with a writable disk or BASIC.');
        diskBytes = new Uint8Array(validateAtari800Media(readOnlyDisk, {format: 'atr'}));
        diskLength = diskBytes.length;
        status.disk = {byteLength: diskLength, writable: false};
      }
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const worker = debug ? debugWorkerFactory() : workerFactory();
      // A private copy of the XEX lets a checkpoint candidate boot the same program (the original bytes are transferred).
      const useCheckpoint = debug && checkpoint;
      resource = {worker, canvas, context, image, xex: format === 'xex' && !!bytes && !debug, paintedFrames: -1, playToken: 0, basicEnabled, dirty: null,
        program: useCheckpoint ? bytes.slice() : null, disk: useCheckpoint && diskBytes ? diskBytes.slice() : null, filename, run: {}, rebind: null};
      const ready = new Promise((resolve, reject) => { pendingStart = {resolve, reject}; });
      // Observe synchronous postMessage failures as well as asynchronous startup.
      ready.catch(() => {});
      // Handlers are bound per Worker so a swapped-out Worker's late events are ignored (generation AND identity).
      const bind = target => {
      target.onmessage = event => {
        if (token !== generation || !resource || resource.worker !== target) return;
        try {
          const message = event.data;
          if (message?.type === 'diskSnapshot' || message?.type === 'diskMounted' || message?.type === 'diskError') {
            if (retiredDiskIds.has(message.id)) return;
            if (!pendingDisk || message.id !== pendingDisk.id) throw new Error('Unexpected Atari800 disk response.');
            const owner = resource;
            if (message.type === 'diskError') {
              settleDisk(new Error(String(message.error || 'Atari800 disk request failed.'))); applyPlaySupport(message.playStateSupported); update(status.state);
              if (token === generation && resource === owner) schedule(token);
              return;
            }
            if (message.type !== pendingDisk.reply) throw new Error('Invalid Atari800 disk response type.');
            const disk = message.disk;
            if (disk !== null && !validDiskSnapshot(disk)) throw new Error('Invalid Atari800 disk snapshot.');
            status.disk = disk && {byteLength: disk.bytes.length, writable: disk.writable};
            applyPlaySupport(message.playStateSupported);
            settleDisk(null, disk && {bytes: new Uint8Array(disk.bytes), writable: disk.writable});
            // Publish so consumers see the media change and any disabled play state capability.
            update(status.state);
            if (token === generation && resource === owner) schedule(token);
            return;
          }
          if (message?.type === 'warmResetDone') {
            if (Number.isSafeInteger(message.id) && message.id > 0 && message.id <= retiredResetId) return;
            if (!pendingReset || message.id !== pendingReset.id) throw new Error('Unexpected Atari800 warm reset response.');
            applyPlaySupport(message.playStateSupported);
            const owner = resource;
            settleReset(true); update(status.state);
            if (token === generation && resource === owner) schedule(token);
            return;
          }
          if (message?.type === 'playStateCaptured' || message?.type === 'playStateRestored' || message?.type === 'playStateError') {
            if (Number.isSafeInteger(message.id) && retiredPlayIds.has(message.id)) return;
            const op = pendingPlay;
            if (!op || message.id !== op.id || op.owner !== resource || status.state !== 'paused' || pendingFrame || pendingDisk || pendingReset)
              throw new Error('Unexpected Atari800 play state response.');
            if (message.type === 'playStateError') {
              const reason = String(message.error || 'Atari800 play state operation failed.').slice(0, 300);
              // Only an explicit recoverable 103/106 with the slot retained keeps the paused runtime and old slot.
              if (message.recoverable === true && (message.coreCode === 103 || message.coreCode === 106) && message.slotRetained === true &&
                  (op.kind === 'capture' || op.record === playSlot)) {
                settlePlay(new Error(reason)); update('paused'); return;
              }
              // 105 (lost D1 mount) is only handled by the worker's fatal error message carrying recovered bytes.
              if (message.coreCode === 105) { op.fatalPending = true; return; }
              // A failed restore may leave the machine out of step with the screen: stop rather than allow resume.
              if (op.kind === 'restore') throw new Error(`Atari800 play state restore failed; the runtime was stopped. ${reason}`);
              // The worker slot is ambiguous after a failed capture: drop the saved state.
              playSlot = null;
              settlePlay(new Error(reason)); update('paused'); return;
            }
            if (message.type !== (op.kind === 'capture' ? 'playStateCaptured' : 'playStateRestored')) throw new Error('Invalid Atari800 play state response type.');
            if (!playEligible() || !status.playStateSupported || !Number.isSafeInteger(message.token) || message.token < 1 ||
                !Number.isSafeInteger(message.frames) || message.frames < 0 || message.frames !== op.frames)
              throw new Error('Invalid Atari800 play state response.');
            if (op.kind === 'capture') {
              if (status.frames !== op.frames || resource.paintedFrames !== op.frames) throw new Error('Atari800 play state capture lost frame synchronization.');
              // Each capture must carry a strictly newer token than any this worker has issued.
              if (message.token <= resource.playToken) throw new Error('Atari800 reused a previous play state token.');
              resource.playToken = message.token;
              const handle = Object.freeze(Object.create(null));
              const disk = message.disk !== undefined && message.disk !== null ? playDisk(message.disk) : status.disk ? {...status.disk} : null;
              if (disk && !status.disk) throw new Error('Invalid Atari800 play state disk metadata.');
              const record = {generation: token, owner: resource, token: message.token, frames: message.frames, disk};
              playHandles.set(handle, record); playSlot = record;
              settlePlay(null, handle); update('paused'); return;
            }
            if (message.token !== op.record.token || op.record !== playSlot) throw new Error('Atari800 restored an unexpected play state.');
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid Atari800 restored RGBA frame buffer.');
            // Validate any restored disk metadata before mutating anything, then apply it with the frame.
            let restoredDisk = null;
            if (message.disk !== undefined && message.disk !== null) {
              restoredDisk = playDisk(message.disk);
              if (!status.disk || !sameDisk(restoredDisk, op.record.disk)) throw new Error('Atari800 restored disk metadata does not match the saved state.');
            }
            const current = resource;
            current.audio?.silence(); held.clear();
            if (restoredDisk) status.disk = restoredDisk;
            current.image.data.set(message.rgba);
            current.context.putImageData(current.image, 0, 0);
            current.paintedFrames = message.frames;
            status.frames = message.frames; lastTime = null; debt = 0;
            settlePlay(null, true);
            safe(onFrame, current.canvas);
            // onFrame may synchronously Stop or restart; never touch newer state.
            if (token === generation && resource === current && status.state === 'paused') update('paused');
            return;
          }
          if (debug && (message?.type === 'probeCapture' || message?.type === 'probeRefused')) { finishCapture(message); return; }
          if (message?.type === 'error') {
            if (validDiskSnapshot(message.disk)) {
              recoveryDisk = {bytes: new Uint8Array(message.disk.bytes), writable: message.disk.writable};
            }
            throw new Error(String(message.error || 'Atari800 worker failed.') + (recoveryDisk ? ' Current ATR recovered; export or save it before stopping.' : status.disk?.writable ? ' Runtime recovery is unavailable; unsaved disk writes may be lost.' : ''));
          }
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected Atari800 worker startup message.');
            if (message.disk !== undefined && message.disk !== null && (typeof message.disk.writable !== 'boolean' || !Number.isSafeInteger(message.disk.byteLength))) throw new Error('Invalid Atari800 disk metadata.');
            status.disk = message.disk ? {...message.disk} : null;
            // A source-debug Worker reports a disk only for the explicit read-only request, and only after it compared the
            // mounted bytes with the original ATR before its first frame. Anything else is a protocol error.
            if (debug && (diskLength
              ? !(plain(message.disk) && message.disk.byteLength === diskLength && message.disk.writable === false && message.readOnlyDiskVerified === true)
              : (message.disk !== undefined && message.disk !== null) || message.readOnlyDiskVerified !== undefined))
              throw new Error('Atari800 did not report the verified read-only D1 ATR it was asked to mount.');
            applyPlaySupport(message.playStateSupported);
            if(message.debugWatchesSupported!==undefined&&typeof message.debugWatchesSupported!=='boolean')throw new Error('Invalid Atari800 debug watch support flag.');
            // Only source-debug sessions expose the flag; normal play and legacy workers never gain it.
            if(debug&&message.debugWatchesSupported!==undefined)status.debugWatchesSupported=message.debugWatchesSupported;
            if(message.debugAdvancedSupported!==undefined&&typeof message.debugAdvancedSupported!=='boolean')throw new Error('Invalid Atari800 debug advanced support flag.');
            // Source-debug sessions only; normal play and legacy workers never advertise advanced stepping.
            if(debug&&message.debugAdvancedSupported!==undefined)status.debugAdvancedSupported=message.debugAdvancedSupported;
            if(message.debugAnticSupported!==undefined&&typeof message.debugAnticSupported!=='boolean')throw new Error('Invalid Atari800 debug ANTIC support flag.');
            // Source-debug sessions only; a legacy worker omits the flag and the status never gains it.
            if(debug&&message.debugAnticSupported!==undefined)status.debugAnticSupported=message.debugAnticSupported;
            if(message.checkpointProbeSupported!==undefined&&typeof message.checkpointProbeSupported!=='boolean')throw new Error('Invalid Atari800 checkpoint support flag.');
            // Eligibility is advertised only for a source-debug session whose Worker confirmed the checkpoint feature.
            if(useCheckpoint&&message.checkpointProbeSupported===true&&resource.program&&(!diskLength||resource.disk))status.playStateSupported=true;
            cancelWatchdog(); if(!debug)settleStart(); update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename || (bytes ? 'Native XEX' : 'Replacement BASIC')}: running locally in Atari800 7.2.1 (GPL-2.0-or-later), with Altirra replacement OS/BASIC. POKEY audio muted. Browser and general-game compatibility acceptance remains unverified.`);
            if(debug)tick(0,token);else schedule(token);
          } else if (debug&&message?.type==='debug') {
            if(!pendingFrame)throw new Error('Unexpected Atari800 debugger stop.');
            const sample=message.debug;
            if(!validSample(sample))throw new Error('Invalid Atari800 debugger sample.');
            if(raf!==null)cancelFrame(raf);
            raf=null;lastTime=null;debt=0;
            // A watch install settles only on its own paused reply: an inspect stop, or a native stop carrying a hit.
            if(debugAction==='watches'&&(!Array.isArray(sample.watchValues)||(sample.reason!=='inspect'&&sample.watchHit===undefined)))
              throw new Error('Atari800 debugger did not acknowledge the watch list.');
            cancelWatchdog();debugAction=null;
            status.debug=ownAntic(sample);status.debugBusy=false;
            if(status.state!=='paused')release();
            settleStart();update('paused');
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected Atari800 worker frame.');
            if (!Number.isSafeInteger(message.frames) || message.frames !== status.frames + pendingFrame.count) throw new Error('Invalid Atari800 frame count.');
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== WIDTH * HEIGHT * 4) throw new Error('Invalid Atari800 RGBA frame buffer.');
            if (message.audio !== undefined && (!(message.audio instanceof Float32Array) || message.audio.length > 4096 || message.sampleRate !== 44100 || message.audio.some(value => !Number.isFinite(value) || Math.abs(value) > 1))) throw new Error('Invalid Atari800 audio frame.');
            // Legacy workers omit the flag and leave support unchanged; a present flag is validated and applied.
            const hasSupport = message.playStateSupported !== undefined;
            if (hasSupport) applyPlaySupport(message.playStateSupported);
            const completed = pendingFrame;
            cancelWatchdog(); pendingFrame = null; status.frames = message.frames;
            // An ordinary frame started before eligibility may be observed after Pause once support flips true.
            // Paint it silently so the screenshot and counter match for Play State capture.
            const paintPaused = hasSupport && status.playStateSupported === true && !status.debugSupported;
            if (!completed.discard && (status.state === 'running' || (status.state === 'paused' && (completed.drain || paintPaused)))) {
              // A drained or newly eligible paused frame finishes silently so the picture matches the counter.
              const wasRunning = status.state === 'running';
              const current = resource;
              if (!wasRunning) current.audio?.silence();
              if (wasRunning && !status.muted && completed.audioIntent === audioIntent && message.audio) {
                try { current.audio?.play(message.audio, message.sampleRate); }
                catch (error) {
                  failAudio(current, error);
                  // onOutput may synchronously Stop or restart; never touch newer state.
                  if (token !== generation || resource !== current) return;
                }
              }
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image, 0, 0);
              resource.paintedFrames = message.frames;
              if (wasRunning && observation) sampleObservation(current, message.frames);
              safe(onFrame, resource.canvas);
              if (token !== generation || resource !== current) return;
              if (status.state === 'running') safe(onStatus, {...status});
              else if (status.state === 'paused') { update('paused'); return; }
            } else if (status.state === 'paused' && status.playStateSupported !== undefined) update('paused');
            // Each open-frame continuation is one frame at a time (tick never overlaps a pending frame).
            if(STEPPING.includes(debugAction)&&--stepBudget<=0)throw new Error(debugAction==='step'?'Atari800 did not retire another instruction within the step limit.':`Atari800 did not finish the ${debugAction} command within the frame limit.`);
            schedule(token);
          } else throw new Error('Invalid Atari800 worker response.');
        } catch (error) { if (token === generation) fail(error); }
      };
      target.onerror = event => {
        if (token !== generation || resource?.worker !== target) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local Atari800 worker could not be loaded.'));
      };
      target.onmessageerror = () => { if (token === generation && resource?.worker === target) fail(new Error('The Atari800 worker returned unreadable data.')); };
      };
      resource.rebind = bind; bind(worker);
      armWatchdog(token, 10000, 'Atari800 startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', program: bytes, filename, inputMode, diskWritable, basicEnabled, ...(diskBytes ? {readOnlyDisk: diskBytes} : {}), ...(useCheckpoint ? {checkpointProbe: true} : {})}, bytes ? (diskBytes ? [bytes.buffer, diskBytes.buffer] : [bytes.buffer]) : []);
      await ready;
    } catch (error) {
      if (token === generation && status.state !== 'error') fail(error);
      if (token === generation) throw error;
    }
  }
  async function stop() {
    const token = ++generation;
    cleanup(); recoveryDisk = null; settleStart(); update('stopping');
    if (token === generation) update('idle');
  }
  function requestDisk(type, extra = {}) {
    if(status.debugSupported)return Promise.reject(new Error('Stop Atari800 debugging before mounting or saving a disk.'));
    if (!resource || !['running', 'paused'].includes(status.state)) return Promise.reject(new Error('Start the Atari800 before using its disk.'));
    if (pendingReset) return Promise.reject(new Error('Wait for Atari800 warm reset to finish before using the disk.'));
    if (pendingPlay) return Promise.reject(new Error('Wait for the Atari800 play state operation to finish before using the disk.'));
    if (pendingDisk) return Promise.reject(new Error('An Atari800 disk request is already in progress.'));
    const current = resource, token = generation, id = ++diskId;
    // Only a mutating mount invalidates saved play state; a read-only snapshot leaves it intact.
    if (type === 'mountDisk') { invalidatePlay(); markDirty('disk mount'); }
    if (raf !== null) cancelFrame(raf);
    raf = null;
    const promise = new Promise((resolve, reject) => {
      pendingDisk = {id, resolve, reject, reply: type === 'diskSnapshot' ? 'diskSnapshot' : 'diskMounted', timer: setTimer(() => {
        if (generation !== token || resource !== current || pendingDisk?.id !== id) return;
        retiredDiskIds.add(id);
        const error = new Error('Atari800 disk request timed out. The runtime is paused; retry capture before discarding any disk.');
        settleDisk(error);
        if (type === 'mountDisk') fail(error);
        else { if (raf !== null) cancelFrame(raf); raf = null; try { release(); update('paused'); } catch (failure) { fail(failure); } }
      }, 10000)};
      try { current.worker.postMessage({type, id, ...extra}); }
      catch (error) { settleDisk(error); schedule(token); }
    });
    // Publish only after the request is registered; onStatus may synchronously Stop or restart.
    if (type === 'mountDisk' && token === generation && resource === current) update(status.state);
    return promise;
  }
  const word=(value,max=0xffff)=>Number.isInteger(value)&&value>=0&&value<=max;
  function startPlay(kind, handle) {
    const current = resource, token = generation;
    if (!current || !status.playStateSupported || !playEligible() || status.state !== 'paused')
      return Promise.reject(new Error('Atari800 play state needs a paused normal-play XEX session that supports it.'));
    if (pendingFrame || pendingPlay || pendingDisk || pendingReset)
      return Promise.reject(new Error('Atari800 is busy; wait for the pending frame, reset or media operation to finish.'));
    let record, frames;
    if (kind === 'capture') {
      // The picture must be exactly the frame being saved; a discarded frame leaves them out of step.
      if (!(status.frames > 0) || current.paintedFrames !== status.frames)
        return Promise.reject(new Error('Atari800 has not displayed its current frame yet; resume briefly and pause again.'));
      frames = status.frames;
    } else {
      record = handle && typeof handle === 'object' ? playHandles.get(handle) : undefined;
      if (!record || record !== playSlot || record.generation !== token || record.owner !== current)
        return Promise.reject(new Error('Atari800 play state handle is not valid for this session.'));
      frames = record.frames;
    }
    return new Promise((resolve, reject) => {
      const id = ++playId;
      const timeout = setTimer(() => {
        if (generation !== token || resource !== current || pendingPlay?.id !== id) return;
        if (kind === 'restore' || pendingPlay.fatalPending) { fail(new Error('Atari800 play state restore timed out; the runtime was stopped.')); return; }
        // A lost capture leaves the worker slot unknown: drop the saved state and stay paused.
        playSlot = null;
        settlePlay(new Error('Atari800 play state capture timed out.'));
        update('paused');
      }, PLAY_TIMEOUT_MS);
      pendingPlay = {id, kind, frames, record, owner: current, resolve, reject, timer: timeout};
      try {
        current.worker.postMessage(kind === 'capture' ? {type: 'capturePlayState', id} : {type: 'restorePlayState', id, token: record.token});
        if (token === generation && resource === current) update('paused');
      } catch (error) { if (token === generation) fail(error); }
    });
  }
  const bytes=(list,min,max)=>Array.isArray(list)&&list.length>=min&&list.length<=max&&list.every(value=>word(value,255));
  const watchOk=value=>Number.isInteger(value)&&value>=0x2000&&value<=0xbfff;
  const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
  // Watch fields are checked against the list most recently sent to this worker; legacy samples omit them.
  const validWatch=value=>{
    const on=status.debugWatchesSupported===true, {watchValues,watchHit,watchStatus}=value;
    if(!on)return watchValues===undefined&&watchHit===undefined&&watchStatus===undefined&&value.reason!=='watch';
    if(watchValues!==undefined&&(!Array.isArray(watchValues)||watchValues.length!==watches.length||
      !watchValues.every((entry,index)=>plain(entry)&&entry.address===watches[index]&&word(entry.value,255))))return false;
    // Only numeric 2 (native rejection) is a valid watch status.
    if(watchStatus!==undefined&&watchStatus!==2)return false;
    if(watchHit===undefined)return value.reason!=='watch';
    // A hit may accompany the watch reason or a higher-priority pause/step/breakpoint stop.
    if(!['watch','pause','step','breakpoint',...(status.debugAdvancedSupported===true?ADVANCED_REASONS:[])].includes(value.reason)||!plain(watchHit)||!watches.includes(watchHit.address)||
      !word(watchHit.before,255)||!word(watchHit.after,255)||watchHit.before===watchHit.after||!Array.isArray(watchValues))return false;
    return watchValues.find(entry=>entry.address===watchHit.address)?.value===watchHit.after;
  };
  // ANTIC packet: absent unless advertised; when advertised it is null (no packet) or a complete valid packet.
  const anticPacket=value=>plain(value)&&Number.isInteger(value.cursor)&&value.cursor>=0x2000&&value.cursor<=0xbfff&&
    word(value.dmactl,255)&&(value.dmactl&0x20)!==0&&word(value.chbase,255)&&value.bytes instanceof Uint8Array&&value.bytes.length===96;
  const anticOk=value=>status.debugAnticSupported===true?(value.antic===null||anticPacket(value.antic)):value.antic===undefined;
  const copyAntic=a=>a&&{cursor:a.cursor,dmactl:a.dmactl,chbase:a.chbase,bytes:new Uint8Array(a.bytes)};
  // Own the native bytes; null and absent keep their distinct meanings.
  const ownAntic=sample=>sample.antic===undefined?sample:{...sample,antic:copyAntic(sample.antic)};
  const validSample=value=>value&&word(value.pc)&&anticOk(value)&&word(value.address,0xfff0)&&
    ['a','x','y','sp','flags'].every(key=>word(value[key],255))&&bytes(value.memory,16,16)&&
    bytes(value.instruction,1,3)&&value.atInstruction===true&&
    ['entry','pause','step','breakpoint','watch','inspect',...(status.debugAdvancedSupported===true?ADVANCED_REASONS:[])].includes(value.reason)&&
    (value.canStepOut===undefined||(status.debugAdvancedSupported===true&&typeof value.canStepOut==='boolean'))&&validWatch(value);
  // ---- Private source-debug checkpoint (cold replay) ---------------------------------------------------------
  // Memory only, one opaque latest handle per logical run, no disk/portable form. The original paused Worker and
  // its picture stay active until a fresh candidate Worker has replayed, been adopt-acknowledged and produced the
  // expected ordinary paused samples. Only then is Worker ownership swapped. Any refusal, timeout, Stop or
  // replacement discards the candidate and leaves the original paused and untouched.
  const REGS = ['pc', 'a', 'x', 'y', 'sp', 'flags'], MODES = ['joystick', 'keyboard'];
  const CP_MAX_FRAMES = 1800, CP_MAX_KEYS = 32;
  const CP_MS = {ready: 10000, replay: 30000, adopt: 5000, settings: 5000};
  const sameRegs = (a, b) => REGS.every(key => a[key] === b[key]);
  const sameList = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);
  const regsOk = value => plain(value) && word(value.pc) && ['a', 'x', 'y', 'sp', 'flags'].every(key => word(value[key], 255));
  const codeState = s => ({pc: s.pc, a: s.a, x: s.x, y: s.y, sp: s.sp, flags: s.flags, address: s.address, memory: [...s.memory],
    instruction: [...s.instruction], fetchBytes: Array.isArray(s.fetchBytes) ? [...s.fetchBytes] : null, atInstruction: true,
    ...(s.antic === undefined ? {} : {antic: copyAntic(s.antic)})});
  const sameAntic = (a, b) => a === undefined || b === undefined || a === null || b === null ? a === b :
    a.cursor === b.cursor && a.dmactl === b.dmactl && a.chbase === b.chbase && sameList(a.bytes, b.bytes);
  const sameCode = (a, b) => sameRegs(a, b) && a.address === b.address && sameList(a.memory, b.memory) && sameAntic(a.antic, b.antic) &&
    sameList(a.instruction, b.instruction) && (a.fetchBytes === null || b.fetchBytes === null ? a.fetchBytes === b.fetchBytes : sameList(a.fetchBytes, b.fetchBytes));
  const cleanTranscript = t => {
    if (!plain(t) || t.version !== 1 || !MODES.includes(t.initialMode) || !Array.isArray(t.batches) || t.batches.length < 1 || t.batches.length > CP_MAX_FRAMES) return null;
    let frames = 0; const batches = [];
    for (const b of t.batches) {
      if (!plain(b) || !Number.isSafeInteger(b.count) || b.count < 1 || (frames += b.count) > CP_MAX_FRAMES || typeof b.apply !== 'boolean' ||
          !MODES.includes(b.mode) || !Array.isArray(b.keys) || b.keys.length > CP_MAX_KEYS || new Set(b.keys).size !== b.keys.length ||
          !b.keys.every(key => typeof key === 'string' && Object.hasOwn(ATARI800_MACHINE_KEYS, key))) return null;
      batches.push({count: b.count, apply: b.apply, mode: b.mode, keys: [...b.keys]});
    }
    return t.frames === frames ? {version: 1, initialMode: t.initialMode, frames, batches} : null;
  };
  // The mode the Worker actually holds after replaying the transcript: the last applied batch mode, else the initial one.
  const appliedMode = t => t.batches.reduce((mode, b) => b.apply ? b.mode : mode, t.initialMode);
  // An ordinary paused sample: no watch hit/status and no Step Out proof. list is the watch list the Worker holds.
  const ordinary = (s, reasons, list) => {
    if (!(plain(s) && word(s.pc) && word(s.address, 0xfff0) && ['a', 'x', 'y', 'sp', 'flags'].every(key => word(s[key], 255)) &&
        bytes(s.memory, 16, 16) && bytes(s.instruction, 1, 3) && (s.fetchBytes === null || bytes(s.fetchBytes, 0, 24)) &&
        anticOk(s) && s.atInstruction === true && reasons.includes(s.reason) && s.watchHit === undefined && s.watchStatus === undefined &&
        s.canStepOut === undefined)) return false;
    if (status.debugWatchesSupported !== true) return s.watchValues === undefined;
    return Array.isArray(s.watchValues) && s.watchValues.length === list.length &&
      s.watchValues.every((entry, index) => plain(entry) && entry.address === list[index] && word(entry.value, 255));
  };
  const opLive = op => pendingPlay === op && generation === op.token && resource === op.owner && resource.worker === op.worker;
  function endOp(op, text) {
    if (pendingPlay !== op) return;
    const {token, owner, worker} = op;
    settlePlay(new Error(text));
    if (generation === token && resource === owner && owner.worker === worker && status.state === 'paused') update('paused');
  }
  function armOp(op, ms) {
    clearTimer(op.timer);
    op.timer = setTimer(() => {
      if (!opLive(op)) return;
      endOp(op, op.kind === 'capture' ? 'Atari800 checkpoint capture timed out.' :
        `Atari800 checkpoint restore timed out during ${op.stage?.phase || 'start'}; the original session was kept.`);
    }, ms);
  }
  // Reply from the ORIGINAL Worker to probeCapture. Inconsistent data refuses the capture; the old slot is kept.
  function finishCapture(message) {
    const id = message.id, op = pendingPlay, current = resource;
    if (Number.isSafeInteger(id) && retiredPlayIds.has(id)) return;
    if (!op || !op.probe || op.kind !== 'capture' || op.id !== id || op.owner !== current || op.worker !== current.worker || status.state !== 'paused')
      throw new Error('Unexpected Atari800 checkpoint response.');
    if (message.type === 'probeRefused') {
      if (message.op !== 'capture') throw new Error('Unexpected Atari800 checkpoint refusal.');
      const reason = String(message.reason ?? 'refused').slice(0, 60);
      if (reason === 'transcript-capped') invalidatePlay();
      endOp(op, `Atari800 checkpoint capture refused: ${reason}.`); return;
    }
    const sample = status.debug, pending = pendingFrame, transcript = cleanTranscript(message.transcript);
    const good = message.ok === true && message.version === 1 && Number.isSafeInteger(message.target) && message.target >= 1 &&
      message.ordinal === message.target && regsOk(message.registers) && message.ram instanceof ArrayBuffer && message.ram.byteLength === 65536 &&
      !!transcript && !!sample && !!pending && !pending.discard && pending.id === op.pendingId && status.frames === op.frames &&
      current.paintedFrames === status.frames && !status.debugBusy && sameRegs(message.registers, sample) &&
      transcript.frames === status.frames + pending.count && transcript.batches.at(-1).count === pending.count;
    if (!good) { endOp(op, 'Atari800 checkpoint capture returned an inconsistent state; nothing was saved.'); return; }
    const record = {generation: op.token, run: current.run, serial: ++current.playToken, frames: status.frames, painted: current.paintedFrames,
      pending: {id: pending.id, count: pending.count}, rgba: new Uint8ClampedArray(current.image.data), sample: codeState(sample),
      target: message.target, registers: {...message.registers}, ram: new Uint8Array(message.ram), transcript,
      // The displayed requested mode can differ from the last transcript-applied mode; remember both.
      inputMode: MODES.includes(status.inputMode) ? status.inputMode : appliedMode(transcript)};
    const handle = Object.freeze(Object.create(null));
    playHandles.set(handle, record); playSlot = record;
    settlePlay(null, handle); update('paused');
  }
  function stageAbort(op, stage, text) {
    if (op.stage !== stage || !opLive(op)) return;
    endOp(op, `Atari800 checkpoint restore failed (${text}); the original paused session was kept.`);
  }
  function stageRestore(op) {
    const {record, owner} = op;
    const worker = debugWorkerFactory();
    const stage = op.stage = {worker, phase: 'ready', adoptId: 0, expect: 0, inputMode: null};
    worker.onmessage = event => stageMessage(op, stage, event.data);
    worker.onerror = event => { event?.preventDefault?.(); stageAbort(op, stage, 'candidate worker failed'); };
    worker.onmessageerror = () => stageAbort(op, stage, 'candidate worker returned unreadable data');
    const program = new Uint8Array(owner.program);
    // The retained read-only D1 copy is copied again for every candidate; the transfer detaches only this copy.
    const disk = owner.disk ? new Uint8Array(owner.disk) : null;
    worker.postMessage({type: 'load', program, filename: owner.filename, inputMode: record.transcript.initialMode, diskWritable: false,
      basicEnabled: false, checkpointProbe: true, ...(disk ? {readOnlyDisk: disk} : {})}, disk ? [program.buffer, disk.buffer] : [program.buffer]);
  }
  function stageMessage(op, stage, message) {
    // Stale candidate or original events (other generation, other Worker, finished operation) are ignored.
    if (op.stage !== stage || !opLive(op)) return;
    const {record} = op, refuse = text => { throw new Error(text); };
    try {
      if (message?.type === 'error') refuse('candidate worker error');
      if (message?.type === 'probeRefused') refuse(`candidate refused ${String(message.op).slice(0, 20)}: ${String(message.reason).slice(0, 60)}`);
      if (stage.phase === 'ready') {
        if (message?.type !== 'ready' || message.checkpointProbeSupported !== true ||
            (op.owner.disk
              ? !(plain(message.disk) && message.disk.byteLength === op.owner.disk.length && message.disk.writable === false && message.readOnlyDiskVerified === true)
              : (message.disk !== undefined && message.disk !== null) || message.readOnlyDiskVerified !== undefined) ||
            (message.debugWatchesSupported === true) !== (status.debugWatchesSupported === true) ||
            (message.debugAdvancedSupported === true) !== (status.debugAdvancedSupported === true) ||
            message.debugAnticSupported !== status.debugAnticSupported) refuse('candidate capabilities differ');
        stage.phase = 'replay'; armOp(op, CP_MS.replay);
        stage.worker.postMessage({type: 'probeReplay', id: op.id, target: record.target, transcript: record.transcript});
      } else if (stage.phase === 'replay') {
        const m = message;
        if (m?.type !== 'probeReplay' || m.id !== op.id || m.ok !== true || m.candidate !== true || m.target !== record.target ||
            m.ordinal !== record.target || m.state !== 3 || m.reason !== 5 || m.finalBatch !== true ||
            m.batchCount !== record.transcript.batches.length || m.batchIndex !== m.batchCount - 1 || !regsOk(m.registers) ||
            !sameRegs(m.registers, record.registers) || !(m.ram instanceof ArrayBuffer) || m.ram.byteLength !== 65536 ||
            !sameList(new Uint8Array(m.ram), record.ram)) refuse('replay did not reproduce the saved state');
        stage.phase = 'adopt'; stage.adoptId = ++playId; armOp(op, CP_MS.adopt);
        stage.worker.postMessage({type: 'probeAdopt', id: stage.adoptId, expectedRegisters: {...record.registers},
          expectedRam: record.ram.slice().buffer, expectedTarget: record.target, frameId: record.pending.id});
      } else if (stage.phase === 'adopt') {
        const m = message;
        if (m?.type !== 'probeAdopt' || m.id !== stage.adoptId || m.ok !== true || m.adopted !== true || m.target !== record.target ||
            m.state !== 3 || m.frameId !== record.pending.id || m.frames !== record.transcript.frames ||
            m.batchCount !== record.transcript.batches.length || m.inputMode !== appliedMode(record.transcript)) refuse('adoption was not acknowledged');
        stage.inputMode = m.inputMode; stage.phase = 'sample';
      } else if (stage.phase === 'sample') {
        // The candidate's own ordinary pause sample, before any current setting is applied to it.
        if (message?.type !== 'debug' || !ordinary(message.debug, ['pause'], []) || !sameRegs(message.debug, record.registers)) refuse('candidate pause sample is not ordinary');
        // Current breakpoints/watches are applied explicitly; a final inspect at the saved view address proves the code state.
        const w = stage.worker;
        stage.expect = (watches.length ? 1 : 0) + 1; stage.phase = 'settings'; armOp(op, CP_MS.settings);
        w.postMessage({type: 'debugBreakpoints', addresses: [...breakpoints]});
        // The original released held keys on pause; the candidate's adopted held set must match.
        w.postMessage({type: 'release'});
        // Restore the displayed requested mode while still paused; this is a worker message only and leaves any in-flight native input alone.
        if (record.inputMode !== stage.inputMode) w.postMessage({type: 'inputMode', inputMode: record.inputMode});
        if (watches.length) w.postMessage({type: 'debugWatches', addresses: [...watches]});
        w.postMessage({type: 'debugCommand', mode: 'inspect', address: record.sample.address});
      } else if (stage.phase === 'settings') {
        if (message?.type !== 'debug' || !ordinary(message.debug, watches.length ? ['inspect'] : ['pause', 'inspect'], watches) || !sameRegs(message.debug, record.registers)) refuse('candidate settings were not acknowledged');
        if (--stage.expect > 0) return;
        if (!sameCode(codeState(message.debug), record.sample)) refuse('candidate code state differs from the saved state');
        commitRestore(op, stage, message.debug);
      } else refuse('unexpected candidate message');
    } catch (error) { stageAbort(op, stage, String(error.message || error).slice(0, 200)); }
  }
  // Synchronous swap. Nothing here awaits; consumer callbacks run last and never touch newer state afterwards.
  function commitRestore(op, stage, finalSample) {
    const {record, owner: current, token} = op, old = current.worker, next = stage.worker;
    const backup = new Uint8ClampedArray(current.image.data);
    try {
      current.image.data.set(record.rgba);
      current.context.putImageData(current.image, 0, 0);
    } catch (error) {
      try { current.image.data.set(backup); current.context.putImageData(current.image, 0, 0); } catch { /* Best effort. */ }
      stageAbort(op, stage, 'saved picture could not be painted'); return;
    }
    op.stage = null;
    next.onmessage = next.onerror = next.onmessageerror = null;
    current.worker = next; current.rebind(next);
    discardWorker(old);
    current.audio?.silence(); held.clear(); audioIntent++;
    current.paintedFrames = record.painted; status.frames = record.frames;
    status.inputMode = record.inputMode;
    pendingFrame = {id: record.pending.id, count: record.pending.count, audioIntent, discard: false};
    status.debug = {...codeState(record.sample), reason: 'pause',
      ...(status.debugWatchesSupported === true ? {watchValues: finalSample.watchValues.map(({address, value}) => ({address, value}))} : {})};
    status.debugBusy = false; debugAction = null; stepBudget = 0;
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; cancelWatchdog();
    settlePlay(null, true);
    safe(onFrame, current.canvas);
    if (token === generation && resource === current && current.worker === next && status.state === 'paused') update('paused');
  }
  function startCheckpoint(kind, handle) {
    const current = resource, token = generation;
    if (!current || !status.debugSupported || status.playStateSupported !== true || status.state !== 'paused' || !current.program || !current.rebind)
      return Promise.reject(new Error('Atari800 checkpoints need a paused source-debug session that supports them.'));
    if (status.debugBusy || pendingPlay || pendingFrame === null || pendingFrame.discard || !status.debug || pendingDisk || pendingReset)
      return Promise.reject(new Error('Atari800 is busy; wait for the pending debugger operation to finish.'));
    let record = null;
    if (kind === 'capture') {
      if (!(status.frames > 0) || current.paintedFrames !== status.frames)
        return Promise.reject(new Error('Atari800 has not displayed its current frame yet; resume briefly and pause again.'));
    } else {
      record = handle && typeof handle === 'object' ? playHandles.get(handle) : undefined;
      if (!record || record !== playSlot || record.generation !== token || record.run !== current.run)
        return Promise.reject(new Error('Atari800 checkpoint handle is not valid for this session.'));
    }
    return new Promise((resolve, reject) => {
      const op = {id: ++playId, kind, probe: true, token, frames: status.frames, pendingId: pendingFrame.id, record, owner: current,
        worker: current.worker, stage: null, resolve, reject, timer: null};
      pendingPlay = op;
      armOp(op, kind === 'capture' ? PLAY_TIMEOUT_MS : CP_MS.ready);
      try {
        if (kind === 'capture') current.worker.postMessage({type: 'probeCapture', id: op.id});
        else stageRestore(op);
      } catch (error) { endOp(op, `Atari800 checkpoint ${kind} could not start: ${String(error.message || error).slice(0, 100)}`); return; }
      // onStatus may synchronously Stop or restart; the operation then already settled.
      if (opLive(op)) update('paused');
    });
  }
  function debugCommand(mode,address=status.debug?.address??0x4000){
    if(!resource||!status.debugSupported||status.debugBusy||pendingPlay||!word(address))return false;
    const paused=status.state==='paused';
    const advanced=mode==='over'||mode==='out';
    if(advanced&&(status.debugAdvancedSupported!==true||!paused||(mode==='out'&&status.debug?.canStepOut!==true)))return false;
    if(mode==='pause'?status.state!=='running':!paused||!['step','resume','inspect','over','out'].includes(mode))return false;
    try {
      resource.worker.postMessage({type:'debugCommand',mode,address});
      debugAction=mode==='resume'?null:mode;
      status.debugBusy=mode!=='resume';
      if(mode==='step')stepBudget=12;
      if(advanced)stepBudget=ADVANCED_FRAMES;
      if(mode==='step'||mode==='resume'||advanced){
        status.debug=null;lastTime=null;debt=0;
        armWatchdog(generation,2000,'Atari800 debugger did not resume its suspended frame.');
        update('running');
      }else update(status.state);
      return true;
    }catch(error){fail(error);return false;}
  }
  return {
    start, stop, dispose: stop,debugCommand,
    setDebugBreakpoints(addresses){
      if(!resource||!status.debugSupported||!Array.isArray(addresses)||addresses.length>32||!addresses.every(value=>word(value))||pendingPlay)return false;
      try{resource.worker.postMessage({type:'debugBreakpoints',addresses});breakpoints=[...new Set(addresses)];return true;}
      catch(error){fail(error);return false;}
    },
    /** Replace the debugger watch list (max 8 distinct addresses in 2000-BFFF; [] clears). Paused only. */
    setDebugWatches(addresses){
      if(!resource||!status.debugSupported||status.debugWatchesSupported!==true||status.state!=='paused'||status.debugBusy||pendingPlay||
        !Array.isArray(addresses)||addresses.length>8||!addresses.every(watchOk)||new Set(addresses).size!==addresses.length)return false;
      const list=[...addresses];
      // Pending is recorded before posting. The open frame stays suspended; only a matching paused sample settles it.
      const {watchStatus,watchHit,...rest}=status.debug||{};
      watches=list;debugAction='watches';status.debugBusy=true;
      if(status.debug)status.debug=rest;
      try{
        resource.worker.postMessage({type:'debugWatches',addresses:list});
        armWatchdog(generation,2000,'Atari800 debugger did not acknowledge the watch list.');
        update('paused');return true;
      }catch(error){fail(error);return false;}
    },
    /** @returns {Promise<boolean>} Whether the current worker acknowledged the warm start. */
    warmReset() {
      const current = resource, token = generation;
      if (!current || status.debugSupported || !['running', 'paused'].includes(status.state) || pendingDisk || pendingReset || pendingPlay) return Promise.resolve(false);
      return new Promise(resolve => {
        const id = ++resetId;
        markDirty('reset');
        invalidatePlay();
        pendingReset = {id, resolve, timer: setTimer(() => {
          if (token !== generation || resource !== current || pendingReset?.id !== id) return;
          settleReset(false);
          // Keep the only live writable ATR available for a capture retry.
          update('paused', new Error('Atari800 warm reset timed out. Save or export the mounted disk before stopping.'));
        }, 2500)};
        try {
          release();
          if (pendingFrame) pendingFrame.discard = true;
          if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0;
          current.worker.postMessage({type: 'warmReset', id});
        } catch (error) { fail(error); }
      });
    },
    captureDisk() { return recoveryDisk ? Promise.resolve({bytes: new Uint8Array(recoveryDisk.bytes), writable: recoveryDisk.writable}) : requestDisk('diskSnapshot'); },
    mountDisk(program, {writable = false, boot = false, basicEnabled = false} = {}) {
      if ([writable, boot, basicEnabled].some(value => typeof value !== 'boolean')) return Promise.reject(new TypeError('Atari800 disk options must be booleans.'));
      try { program = new Uint8Array(validateAtari800Media(program, {format: 'atr'})); }
      catch (error) { return Promise.reject(error); }
      return requestDisk('mountDisk', {program, writable, boot, basicEnabled});
    },
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('Atari800 mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      if (status.state !== 'running') return false;
      try {
        current.audio ||= audioFactory();
        current.audio.setVolume?.(status.volume);
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent || status.state !== 'running') return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        current.audio?.dispose(); current.audio = null; status.muted = true;
        safe(onOutput, `POKEY audio unavailable: ${error.message || error}`); update(status.state); return false;
      }
    },
    setVolume(volume) {
      if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Atari800 volume must be a number from 0 to 1.');
      status.volume = volume; resource?.audio?.setVolume?.(volume); update(status.state); return true;
    },
    setInputMode(inputMode) {
      if (!['joystick', 'keyboard'].includes(inputMode)) throw new TypeError('Atari800 input mode must be joystick or keyboard.');
      if (!resource || !['running', 'paused'].includes(status.state) || pendingReset || pendingPlay) return false;
      try {
        release();
        resource.worker.postMessage({type: 'inputMode', inputMode});
        status.inputMode = inputMode; update(status.state); return true;
      } catch (error) { fail(error); return false; }
    },
    capturePlayState() { return status.debugSupported ? startCheckpoint('capture') : startPlay('capture'); },
    restorePlayState(handle) { return status.debugSupported ? startCheckpoint('restore', handle) : startPlay('restore', handle); },
    get status() { return {...status, ...(status.disk ? {disk: {...status.disk}} : {})}; },
    /** Opt-in, non-pausing beacon position from the next painted native frame(s). See the header comment. */
    observeBeaconPosition() {
      if (!resource || status.state !== 'running') return Promise.reject(beaconError('not-running', 'Atari800 beacon observation needs a running session.'));
      if (!resource.xex || resource.basicEnabled || status.debugSupported || status.disk || pendingDisk || pendingReset || pendingPlay)
        return Promise.reject(beaconError('unsupported', 'Atari800 beacon observation needs a plain native XEX run without BASIC, a disk or the debugger.'));
      if (resource.dirty) return Promise.reject(beaconError('stale', `Atari800 beacon observation is unavailable after ${resource.dirty}.`));
      if (observation) return Promise.reject(beaconError('busy', 'An Atari800 beacon observation is already pending.'));
      if (status.frames > ATARI800_BEACON_EARLY_FRAMES) return Promise.reject(beaconError('late', `Atari800 beacon observation is limited to the first ${ATARI800_BEACON_EARLY_FRAMES} frames.`));
      return new Promise((resolve, reject) => { observation = {token: generation, owner: resource, attempts: 0, resolve, reject}; });
    },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('Atari800 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      // A snapshot request owns the paused machine until the worker answers.
      if (pendingPlay) return;
      if(status.debugSupported){debugCommand(paused?'pause':'resume');return;}
      try {
        if (paused) {
          release();
          // Supported sessions finish the in-flight frame silently so a later snapshot is not mislabeled.
          if (pendingFrame) { if (status.playStateSupported) pendingFrame.drain = true; else pendingFrame.discard = true; }
          if (raf !== null) cancelFrame(raf);
          raf = null; lastTime = null; debt = 0; update('paused');
        } else if (status.state === 'paused') {
          update('running'); if (pendingFrame === null) schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('Atari800 key expects a boolean state.');
      if (!Object.hasOwn(status.inputMode === 'keyboard' ? ATARI800_MACHINE_KEYS : JOYSTICK_KEYS, code) || !resource || status.state !== 'running' || pendingReset) return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down});
        if (down) { held.add(code); markDirty('input'); } else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
