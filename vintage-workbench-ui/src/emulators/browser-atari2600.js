// Authentic, browser-local 6502.ts adapter. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled cartridge.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {ATARI2600_WIDTH as WIDTH, ATARI2600_HEIGHT as HEIGHT, ATARI2600_FRAMERATE, ATARI2600_KEYS, atari2600CartridgeInfo} from './atari2600-format.mjs';
import {createAtari800Audio} from './atari800-audio.mjs';
export {validateAtari2600ROM} from './atari2600-format.mjs';

// Play State (private, optional). The worker advertises `playStateSupported` in its
// `ready` reply when the core exposes capturePlayState()/restorePlayState(handle).
// An old core or bundle omits it and the adapter stays fully usable without the
// status.playStateSupported/playStateBusy fields or the two methods succeeding.
//  - capturePlayState() -> Promise<opaque frozen handle>; restorePlayState(handle) -> Promise<true>.
//    Both need a paused session. Only the latest capture is valid (one slot); the raw
//    core state never leaves the worker, only a numeric token that is strictly newer
//    for each capture.
//  - Requests are serialized: one operation at a time, and while a snapshot operation
//    or a pending frame/debug drain exists (status.playStateBusy) the adapter refuses
//    Resume, frame ticks and debug commands.
//  - Capture may advance the core by at most one observable frame (2k/banked boards
//    look for a safe CPU fetch). The reply counter must be +0 or +1 and the exact
//    captured pixels are painted. Restore rolls the counter, scanlines and pixels back
//    exactly to the capture and leaves the session paused. No PCM is ever produced.
//  - A 4k session is already paused by its debugger: the operation first waits for the
//    pending debug pause to settle, then the worker returns a fresh inspectDebug sample
//    for the requested debug address, which replaces status.debug.
//  - Replies are validated for tag, id, generation, token, support flag, pixels,
//    counters and debug sample. Late replies for timed-out operations are ignored.
//    Timeouts are 5000 ms: a capture timeout drops the slot and stays paused; a
//    restore timeout or any restore failure stops the runtime (state is ambiguous).
//  - A frame still in flight when the user pauses is painted silently when play state
//    is supported, so the picture and frame counter match the saved state.

// Learning position observation (opt-in, no UI). observeLanternPosition() arms exactly one request.
// Nothing runs unless a request is armed: the normal frame path never scans pixels, no timer, worker
// message, pause, debug sample or play state is involved, and status gains no field. The one sample is
// taken synchronously from the first frame that the production Worker returns after the request AND
// that this adapter then paints in the same run generation while running (a frame already painted,
// a debugger stop, a paused/silent paint or a stale generation never counts). The scanned bytes are
// the adapter's own ImageData buffer that was just handed to putImageData, i.e. the native 160x192
// RGBA pixels the Worker returned. No canvas readback, ROM bytes, TIA registers or scaling are used.
// The lantern is the only 8x8 cell group whose 8-row GRP0 shape (below) is drawn in one uniform color
// while every unlit cell is a different color. Zero or several matches, a malformed frame
// (non-opaque pixels) or a frame number beyond the early window are rejected, never guessed.
// Resolves {x, frame, generation, width, height}; x is the leftmost painted column in native pixels,
// frame is the core frame counter of the sampled frame. Rejections carry error.code:
// not-running, busy, late, cancelled, invalid-frame, lantern-not-found, lantern-ambiguous.
const LANTERN_ROWS = Object.freeze([0b00111100, 0b01100110, 0b11111111, 0b11011011, 0b11011011, 0b11111111, 0b01100110, 0b00111100]);
const POSITION_EARLY_FRAMES = 300;
const positionError = (code, message) => Object.assign(new Error(message), {name: 'PositionObservationError', code});
function locateLantern(data) {
  if (!(data instanceof Uint8ClampedArray) || data.length !== WIDTH * HEIGHT * 4)
    throw positionError('invalid-frame', 'The painted Atari 2600 frame is not a native 160x192 RGBA buffer.');
  for (let i = 3; i < data.length; i += 4)
    if (data[i] !== 255) throw positionError('invalid-frame', 'The painted Atari 2600 frame is not fully opaque.');
  const rgb = (x, y) => { const i = (y * WIDTH + x) * 4; return data[i] << 16 | data[i + 1] << 8 | data[i + 2]; };
  let found = -1;
  for (let y = 0; y + LANTERN_ROWS.length <= HEIGHT; y++) {
    candidate: for (let x = 0; x + 8 <= WIDTH; x++) {
      const color = rgb(x + 2, y); // Row 0 of the lantern is lit at columns 2..5.
      for (let row = 0; row < LANTERN_ROWS.length; row++)
        for (let column = 0; column < 8; column++)
          if ((rgb(x + column, y + row) === color) !== ((LANTERN_ROWS[row] >> (7 - column) & 1) === 1)) continue candidate;
      if (found >= 0) throw positionError('lantern-ambiguous', 'More than one Atari 2600 lantern shape is painted.');
      found = x;
    }
  }
  if (found < 0) throw positionError('lantern-not-found', 'No complete Atari 2600 lantern is painted.');
  return found;
}

const word = value => Number.isInteger(value) && value >= 0 && value <= 0xffff;
const byte = value => Number.isInteger(value) && value >= 0 && value <= 0xff;
const ramAddress = value => byte(value) && value >= 0x80 && value <= 0xf0;
const watchAddress = value => byte(value) && value >= 0x80;
const validWatchList = list => Array.isArray(list) && list.length <= 8 && new Set(list).size === list.length && list.every(watchAddress);
const sameList = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
const STEP_REASONS = ['step', 'watch', 'breakpoint', 'limit', 'unavailable'];
// Optional advanced fields are checked strictly when present; samples from older cores omit them.
// `banks` is 0 for unbanked boards. For banked boards (2/4/8 banks) the sample must carry an
// integer bank inside the cartridge and fetchBytes must be exactly null; the host never
// switches banks, and `pc` stays the raw CPU address.
// `bankedCalls` is the session-gated Over/Out capability; without it a banked sample may not claim canStepOut.
// `tiaActivity` is the session-gated TIA write log: when true the sample must carry `tiaWrites`
// (0..32 chronological entries); when false the field must be absent so legacy workers are unchanged.
function validateDebugSample(sample, address, reasons, armed = [], banks = 0, bankedCalls = false, tiaActivity = false) {
  if (!sample || !word(sample.pc) || !['a','x','y','sp','flags'].every(key=>byte(sample[key])) ||
      typeof sample.atInstruction!=='boolean' || typeof sample.halted!=='boolean' ||
      sample.address!==address || !reasons.includes(sample.reason) ||
      !(sample.bytes instanceof Uint8Array) || sample.bytes.length!==16)
    throw new Error('Invalid Atari 2600 debug snapshot.');
  const bad = () => { throw new Error('Invalid Atari 2600 advanced debug snapshot.'); };
  if (sample.depth !== undefined && !(Number.isInteger(sample.depth) && sample.depth >= 0 && sample.depth <= 64)) bad();
  if (banks) {
    if (!Number.isInteger(sample.bank) || sample.bank < 0 || sample.bank >= banks || sample.fetchBytes !== null || (sample.canStepOut === true && !bankedCalls)) bad();
  } else if (sample.bank !== undefined) bad();
  if (sample.canStepOut !== undefined && (typeof sample.canStepOut !== 'boolean' || (sample.canStepOut && !(sample.depth > 0)))) bad();
  if (sample.fetchBytes !== undefined && sample.fetchBytes !== null && (!(sample.fetchBytes instanceof Uint8Array) || sample.fetchBytes.length < 1 || sample.fetchBytes.length > 24)) bad();
  if (sample.watchValues !== undefined && (!Array.isArray(sample.watchValues) || sample.watchValues.length !== armed.length ||
      !sample.watchValues.every((entry, i) => entry && entry.address === armed[i] && byte(entry.value)))) bad();
  if (sample.watches !== undefined) {
    const seen = new Set();
    if (sample.reason === 'inspect' || !Array.isArray(sample.watches) || !sample.watches.length || sample.watches.length > armed.length ||
        !sample.watches.every(hit => {
          const index = hit ? armed.indexOf(hit.address) : -1;
          if (index < 0 || seen.has(hit.address) || !byte(hit.before) || !byte(hit.after) || hit.before === hit.after) return false;
          seen.add(hit.address);
          return sample.watchValues === undefined || sample.watchValues[index].value === hit.after;
        })) bad();
  }
  if (sample.reason === 'watch' && sample.watches === undefined) bad();
  if (sample.detail !== undefined && (sample.reason !== 'unavailable' || typeof sample.detail !== 'string' || !/^[a-z][a-z-]{0,31}$/.test(sample.detail))) bad();
  if (!tiaActivity) {
    if (sample.tiaWrites !== undefined) bad();
    return sample;
  }
  if (!Array.isArray(sample.tiaWrites) || sample.tiaWrites.length > 32) bad();
  let previous = 0;
  const tiaWrites = Array.from(sample.tiaWrites, entry => {
    if (!entry || typeof entry !== 'object' || !Number.isInteger(entry.address) || entry.address < 0 || entry.address > 0x1fff ||
        (entry.address & 0x1080) !== 0 || !Number.isInteger(entry.register) || entry.register < 0 || entry.register > 0x2c ||
        entry.register !== (entry.address & 0x3f) || !byte(entry.value) ||
        !Number.isSafeInteger(entry.clock) || entry.clock < 0 || entry.clock < previous) bad();
    previous = entry.clock;
    return Object.freeze({address: entry.address, register: entry.register, value: entry.value, clock: entry.clock});
  });
  return {...sample, tiaWrites: Object.freeze(tiaWrites)};
}
export function createBrowserAtari2600Adapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-atari2600-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = options => createAtari800Audio(options),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT, volume: 1};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let frameId = 0, pendingFrame = null, pendingStart = null;
  let pendingDebug = null, points = [], debugAddress = 0x80, watchArmed = [];
  let audioIntent = 0, audioEnabled = false, bankCount = 0, bankedCalls = false;
  /** @type {{token:number, owner:object, resolve:Function, reject:Function}|null} Opt-in position request; never armed by default. */
  let observation = null;
  const settleObservation = error => {
    const pending = observation; observation = null;
    if (pending && error) pending.reject(error);
  };
  const held = new Set();
  const PLAY_TIMEOUT_MS = 5000;
  /** @type {{id:number, kind:'capture'|'restore', record?:object, owner:object, posted:boolean, address:number, resolve:Function, reject:Function, timer:any}|null} */
  let pendingPlay = null;
  /** @type {{generation:number, owner:object, token:number, frames:number, scanlines:number}|null} */
  let playSlot = null;
  let playId = 0;
  const playHandles = new WeakMap(), retiredPlayIds = new Set();
  const playBusy = () => !!pendingPlay || (status.playStateSupported === true && !!(pendingFrame || pendingDebug));
  const safe = (callback, value) => { try { callback(value); } catch { /* Consumer exceptions cannot leak workers. */ } };
  const settlePlay = (error, value) => {
    const pending = pendingPlay; pendingPlay = null;
    if (!pending) return;
    clearTimer(pending.timer);
    retiredPlayIds.add(pending.id);
    if (retiredPlayIds.size > 128) retiredPlayIds.delete(retiredPlayIds.values().next().value);
    if (error) pending.reject(error); else pending.resolve(value);
  };
  const update = (state, error) => {
    if (state !== 'running') settleObservation(positionError('not-running', 'The Atari 2600 left the running state before a frame was observed.'));
    status = {...status, state};
    if (status.playStateSupported !== undefined) status.playStateBusy = status.playStateSupported === true && state === 'paused' && playBusy();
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
    safe(onOutput, `Atari 2600 audio unavailable; video continues muted: ${error?.message || error}`);
  };
  const release = () => {
    held.clear(); audioIntent++; resource?.audio?.silence();
    if (resource) resource.worker.postMessage({type: 'release'});
  };
  const cleanup = () => {
    settleObservation(positionError('cancelled', 'Atari 2600 position observation cancelled because the runtime changed.'));
    settlePlay(Object.assign(new Error('Atari 2600 play state request cancelled because the runtime changed.'), {name: 'AbortError'}));
    playSlot = null; retiredPlayIds.clear();
    delete status.playStateSupported; delete status.playStateBusy;
    bankCount = 0; bankedCalls = false;
    audioIntent++; audioEnabled = false; delete status.muted; delete status.audioSupported;
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null;
    cancelWatchdog(); held.clear(); pendingDebug = null; points = []; debugAddress = 0x80; watchArmed = [];
    delete status.debug; delete status.debugSupported; delete status.debugBusy;
    delete status.debugOverSupported; delete status.debugOutSupported; delete status.debugWatchSupported;
    delete status.debugAdvancedSupported; delete status.debugWatchesSupported; delete status.debugTiaActivitySupported;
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
    cleanup(); settleStart(error); update('error', error);
  };
  const armWatchdog = (token, ms, message) => {
    cancelWatchdog(); timer = setTimer(() => {
      timer = null;
      if (token === generation) fail(new Error(message));
    }, ms);
  };
  const schedule = token => {
    if (raf === null && resource && token === generation && status.state === 'running') raf = requestFrame(time => tick(time, token));
  };
  function tick(time, token) {
    raf = null;
    if (token !== generation || status.state !== 'running' || !resource || pendingFrame !== null || pendingPlay) return;
    try {
      if (!Number.isFinite(time)) throw new Error('Invalid Atari 2600 animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * ATARI2600_FRAMERATE / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      debt -= count;
      pendingFrame = {id: ++frameId, count, address:debugAddress, audioIntent, wantAudio: audioEnabled && status.muted === false};
      armWatchdog(token, 2000, 'Atari 2600 frame timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type:'frame', id:pendingFrame.id, count, breakpoints:points, address:debugAddress, ...(pendingFrame.wantAudio ? {audio:true} : {})});
    } catch (error) { if (token === generation) fail(error); }
  }
  function sendDebug(mode, address=debugAddress, watches) {
    if (!resource || pendingFrame || pendingDebug || pendingPlay?.posted || status.state !== 'paused' || !status.debugSupported) return false;
    const token=generation;
    try {
      pendingDebug={id:++frameId,mode,address,...(watches?{watches}:{})}; status.debugBusy=true;
      armWatchdog(token,2000,'Atari 2600 debugger timed out; the runtime worker was stopped.');
      resource.worker.postMessage({type:'debug',...pendingDebug});
      if (token===generation) { if (status.playStateSupported !== undefined) status.playStateBusy = status.playStateSupported === true; safe(onStatus,{...status}); }
      return true;
    } catch(error) { if(token===generation)fail(error); return false; }
  }
  // Sends a waiting play state request once the frame/debug drain has settled.
  function pumpPlay() {
    const op = pendingPlay, current = resource, token = generation;
    if (!op || op.posted || !current || op.owner !== current || status.state !== 'paused' || pendingFrame || pendingDebug) return;
    if (status.debugSupported && (status.debugBusy || !status.debug)) {
      settlePlay(new Error('Atari 2600 has no settled debugger stop to save or restore.')); update('paused'); return;
    }
    try {
      op.posted = true; op.address = debugAddress;
      current.worker.postMessage(op.kind === 'capture'
        ? {type: 'capturePlayState', id: op.id, generation: token, address: op.address}
        : {type: 'restorePlayState', id: op.id, generation: token, address: op.address, token: op.record.token});
    } catch (error) { if (token === generation) fail(error); }
  }
  function startPlay(kind, handle) {
    const current = resource, token = generation;
    if (!current || status.playStateSupported !== true || status.state !== 'paused')
      return Promise.reject(new Error('Atari 2600 play state needs a paused session that supports it.'));
    if (pendingPlay) return Promise.reject(new Error('An Atari 2600 play state operation is already in progress.'));
    let record;
    if (kind === 'restore') {
      record = handle && typeof handle === 'object' ? playHandles.get(handle) : undefined;
      if (!record || record !== playSlot || record.generation !== token || record.owner !== current)
        return Promise.reject(new Error('Atari 2600 play state handle is not valid for this session.'));
    }
    return new Promise((resolve, reject) => {
      const id = ++playId;
      const timer = setTimer(() => {
        if (generation !== token || resource !== current || pendingPlay?.id !== id) return;
        const op = pendingPlay;
        if (kind === 'restore' && op.posted) { fail(new Error('Atari 2600 play state restore timed out; the runtime was stopped.')); return; }
        // A lost capture leaves the worker slot unknown: drop the saved state and stay paused.
        if (kind === 'capture' && op.posted) playSlot = null;
        settlePlay(new Error(`Atari 2600 play state ${kind} timed out.`));
        update('paused');
      }, PLAY_TIMEOUT_MS);
      pendingPlay = {id, kind, record, owner: current, posted: false, address: debugAddress, resolve, reject, timer};
      pumpPlay();
      if (token === generation && resource === current && pendingPlay?.id === id) update('paused');
    });
  }
  // Takes the single requested sample from the bytes just painted. Called only for the armed request.
  function sampleObservation(request, frames) {
    observation = null;
    try {
      if (request.token !== generation || request.owner !== resource || status.state !== 'running')
        throw positionError('cancelled', 'Atari 2600 position observation no longer matches the painted runtime.');
      if (frames > POSITION_EARLY_FRAMES)
        throw positionError('late', `Atari 2600 position observation is limited to the first ${POSITION_EARLY_FRAMES} frames.`);
      const x = locateLantern(request.owner.image.data);
      request.resolve(Object.freeze({x, frame: frames, generation: request.token, width: WIDTH, height: HEIGHT}));
    } catch (error) { request.reject(error); }
  }
  function paint(buffer) {
    if (!(buffer instanceof Uint8ClampedArray) || buffer.length!==WIDTH*HEIGHT*4) throw new Error('Invalid Atari 2600 RGBA frame buffer.');
    resource.image.data.set(buffer);
    resource.context.putImageData(resource.image,0,0);
    safe(onFrame,resource.canvas);
  }
  async function start({program, filename = 'PROGRAM.A26', board = 'auto', audio = false} = {}) {
    const token = ++generation;
    cleanup(); settleStart(); status.frames = 0; delete status.board; update('loading');
    // A consumer may synchronously Stop or start another ROM from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      if (typeof audio !== 'boolean') throw new TypeError('Atari 2600 audio option must be a boolean.');
      const cartridge = atari2600CartridgeInfo(program, {board});
      const bytes = program.slice();
      status.board = cartridge.board;
      if (audio) { audioEnabled = true; status.muted = true; status.audioSupported = false; }
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const worker = workerFactory();
      resource = {worker, canvas, context, image, audio: null, audioRate: 0, playToken: 0};
      const ready = new Promise((resolve, reject) => { pendingStart = {resolve, reject}; });
      // Observe synchronous postMessage failures as well as asynchronous startup.
      ready.catch(() => {});
      worker.onmessage = event => {
        if (token !== generation || !resource) return;
        try {
          const message = event.data;
          if (message?.type === 'error') throw new Error(String(message.error || 'Atari 2600 worker failed.'));
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected Atari 2600 worker startup message.');
            // Unbanked 2k/4k boards need debugSupported. Banked f8/f6/f4 boards additionally need the
            // worker's explicit debugBankSupported===true handshake; legacy workers omit it and stay undebuggable.
            const banked = ['f8','f6','f4'].includes(cartridge.board);
            if (message.debugBankSupported !== undefined && typeof message.debugBankSupported !== 'boolean') throw new Error('Invalid Atari 2600 debugBankSupported flag.');
            status.debugSupported = banked
              ? message.debugSupported===true && message.debugBankSupported===true && [2,4,8].includes(cartridge.banks)
              : (cartridge.board==='2k' || cartridge.board==='4k') && message.debugSupported===true;
            bankCount = banked && status.debugSupported ? cartridge.banks : 0;
            for (const flag of ['debugBankedCallsSupported','debugOverSupported','debugOutSupported','debugWatchSupported','debugTiaActivitySupported'])
              if (message[flag] !== undefined && typeof message[flag] !== 'boolean') throw new Error(`Invalid Atari 2600 ${flag} flag.`);
            // Banked Over/Out needs the explicit banked-calls flag plus complete Over and Out support;
            // legacy or partial workers stay raw-only for this session.
            bankedCalls = banked && status.debugSupported && message.debugBankedCallsSupported === true &&
              message.debugOverSupported === true && message.debugOutSupported === true;
            for (const flag of ['debugOverSupported','debugOutSupported','debugWatchSupported']) {
              if (banked && flag !== 'debugWatchSupported' && !bankedCalls) continue;
              if (status.debugSupported && message[flag] === true) status[flag] = true;
            }
            if (status.debugOverSupported === true && status.debugOutSupported === true) status.debugAdvancedSupported = true;
            if (status.debugWatchSupported === true) status.debugWatchesSupported = true;
            if (status.debugSupported && message.debugTiaActivitySupported === true) status.debugTiaActivitySupported = true;
            if (message.playStateSupported !== undefined) {
              if (typeof message.playStateSupported !== 'boolean') throw new Error('Invalid Atari 2600 play state support flag.');
              status.playStateSupported = message.playStateSupported && (cartridge.board !== '4k' || status.debugSupported);
            }
            if (audio) {
              if (message.audioSupported !== true || !Number.isInteger(message.audioSampleRate) || message.audioSampleRate < 8000 || message.audioSampleRate > 96000)
                throw new Error('The Atari 2600 worker did not report a usable PCM audio channel.');
              resource.audioRate = message.audioSampleRate; status.audioSupported = true;
            }
            cancelWatchdog(); settleStart(); update('running');
            if (token !== generation || status.state !== 'running') return;
            safe(onOutput, `${filename}: running locally in 6502.ts (NTSC ${cartridge.board.toUpperCase()}, ${cartridge.byteLength} bytes, audio muted).`);
            schedule(token);
          } else if (message?.type === 'frame') {
            if (!pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected Atari 2600 worker frame.');
            const stopped = message.debug !== undefined;
            const advanced=message.frames-status.frames;
            if (!Number.isSafeInteger(message.frames) || (stopped
              ? !status.debugSupported || advanced<0 || advanced>=pendingFrame.count
              : advanced!==pendingFrame.count)) throw new Error('Invalid Atari 2600 frame count.');
            if (message.audio !== undefined && (!pendingFrame.wantAudio || stopped || !(message.audio instanceof Float32Array) || message.audio.length > 4096 ||
                message.sampleRate !== resource.audioRate || message.audio.some(value => !Number.isFinite(value) || Math.abs(value) > 1)))
              throw new Error('Invalid Atari 2600 audio frame.');
            const sample=stopped?validateDebugSample(message.debug,pendingFrame.address,['breakpoint','watch'],watchArmed,bankCount,bankedCalls,status.debugTiaActivitySupported===true):null;
            const completed=pendingFrame;
            cancelWatchdog();pendingFrame=null;status.frames=message.frames;
            // Only a running, non-debugger frame can satisfy a request armed before this frame was painted.
            const armed=!stopped&&status.state==='running'?observation:null;
            if (sample) {
              status.debug=sample;status.debugBusy=false;
              if(raf!==null)cancelFrame(raf);raf=null;lastTime=null;debt=0;
              release();update('paused');
            }
            if(token!==generation||!resource)return;
            if(message.rgba || !stopped || advanced>0) {
              if(status.state==='running'||sample||(status.state==='paused'&&status.playStateSupported===true&&!stopped))paint(message.rgba);
              else if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length!==WIDTH*HEIGHT*4)
                throw new Error('Invalid Atari 2600 RGBA frame buffer.');
            }
            if(token!==generation||!resource)return;
            if(armed&&observation===armed)sampleObservation(armed,message.frames);
            if (message.audio && status.state==='running' && status.muted===false && completed.audioIntent===audioIntent) {
              const current = resource;
              try { current.audio?.play(message.audio, message.sampleRate); }
              catch (error) {
                failAudio(current, error);
                // onOutput may synchronously Stop or restart; never touch newer state.
                if (token !== generation || resource !== current) return;
              }
            }
            if(status.state==='running'){safe(onStatus,{...status});schedule(token);}
            else if(!sample){
              if(status.debugSupported)sendDebug('pause');
              else if(status.playStateSupported!==undefined)update('paused');
            }
            if(status.state==='paused')pumpPlay();
          } else if(message?.type==='debug') {
            if(!pendingDebug || message.id!==pendingDebug.id || status.state!=='paused')throw new Error('Unexpected Atari 2600 debug response.');
            const {mode,address,watches}=pendingDebug;
            const reasons=mode==='inspect'||mode==='watch'?['inspect']:mode==='over'||mode==='out'?STEP_REASONS:[mode,'unavailable'];
            const sample=validateDebugSample(message.debug,address,reasons,watches||watchArmed,bankCount,bankedCalls,status.debugTiaActivitySupported===true);
            const advanced=message.frames-status.frames;
            if(!Number.isSafeInteger(message.frames)||advanced<0||advanced>(mode==='inspect'||mode==='watch'?0:mode==='over'||mode==='out'?4:1))
              throw new Error('Invalid Atari 2600 debug frame count.');
            cancelWatchdog();pendingDebug=null;status.frames=message.frames;status.debug=sample;status.debugBusy=false;
            if(watches)watchArmed=watches;
            if(advanced||message.rgba)paint(message.rgba);
            if(token===generation&&resource)update('paused');
            pumpPlay();
          } else if (message?.type==='playStateCaptured'||message?.type==='playStateRestored'||message?.type==='playStateError') {
            if (Number.isSafeInteger(message.id) && retiredPlayIds.has(message.id)) return;
            const op = pendingPlay;
            if (!op || !op.posted || message.id !== op.id || op.owner !== resource || status.state !== 'paused' || pendingFrame || pendingDebug)
              throw new Error('Unexpected Atari 2600 play state response.');
            if (message.generation !== token) throw new Error('Atari 2600 play state response belongs to another runtime.');
            if (message.type === 'playStateError') {
              const reason = String(message.error || 'Atari 2600 play state operation failed.').slice(0, 300);
              if (op.kind === 'restore') throw new Error(`Atari 2600 play state restore failed; the runtime was stopped. ${reason}`);
              playSlot = null; settlePlay(new Error(reason)); update('paused'); return;
            }
            if (message.type !== (op.kind === 'capture' ? 'playStateCaptured' : 'playStateRestored')) throw new Error('Invalid Atari 2600 play state response type.');
            if (message.playStateSupported !== true || status.playStateSupported !== true || !Number.isSafeInteger(message.token) || message.token < 1 ||
                !Number.isSafeInteger(message.frames) || message.frames < 0 || !Number.isInteger(message.scanlines) || message.scanlines < 0 || message.scanlines > 1024 ||
                !(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== WIDTH * HEIGHT * 4)
              throw new Error('Invalid Atari 2600 play state response.');
            const sample = status.debugSupported ? validateDebugSample(message.debug, op.address, ['inspect'], watchArmed, bankCount, bankedCalls, status.debugTiaActivitySupported === true) : null;
            if (!status.debugSupported && message.debug !== undefined) throw new Error('Unexpected Atari 2600 play state debug sample.');
            let record = op.record;
            if (op.kind === 'capture') {
              const advanced = message.frames - status.frames;
              if (advanced < 0 || advanced > 1) throw new Error('Invalid Atari 2600 play state frame count.');
              // Each capture must carry a strictly newer token than any this worker has issued.
              if (message.token <= resource.playToken) throw new Error('Atari 2600 reused a previous play state token.');
              record = {generation: token, owner: resource, token: message.token, frames: message.frames, scanlines: message.scanlines};
            } else if (message.token !== record.token || record !== playSlot || message.frames !== record.frames || message.scanlines !== record.scanlines)
              throw new Error('Atari 2600 restored an unexpected play state.');
            const current = resource;
            current.audio?.silence(); held.clear(); audioIntent++;
            current.image.data.set(message.rgba);
            current.context.putImageData(current.image, 0, 0);
            status.frames = message.frames; lastTime = null; debt = 0;
            if (sample) { status.debug = sample; status.debugBusy = false; }
            let result = true;
            if (op.kind === 'capture') {
              current.playToken = message.token;
              result = Object.freeze(Object.create(null));
              playHandles.set(result, record); playSlot = record;
            }
            settlePlay(null, result);
            safe(onFrame, current.canvas);
            // onFrame may synchronously Stop or restart; never touch newer state.
            if (token === generation && resource === current && status.state === 'paused') update('paused');
          } else throw new Error('Invalid Atari 2600 worker response.');
        } catch (error) { if (token === generation) fail(error); }
      };
      worker.onerror = event => {
        if (token !== generation) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local Atari 2600 worker could not be loaded.'));
      };
      worker.onmessageerror = () => { if (token === generation) fail(new Error('The Atari 2600 worker returned unreadable data.')); };
      armWatchdog(token, 10000, 'Atari 2600 startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', program: bytes, board:cartridge.board, ...(audio ? {audio:true} : {})}, [bytes.buffer]);
      await ready;
    } catch (error) {
      if (token === generation && status.state !== 'error') fail(error);
      if (token === generation) throw error;
    }
  }
  async function stop() {
    const token = ++generation;
    cleanup(); settleStart(); update('stopping');
    if (token === generation) update('idle');
  }
  return {
    start, stop, dispose: stop,
    get status() { return {...status}; },
    /** Optional audio only; resolves true when audible. Must be called from a user gesture to unmute. */
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('Atari 2600 mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !audioEnabled || !status.audioSupported || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      if (status.state !== 'running') return false;
      try {
        current.audio ||= audioFactory({sampleRate: current.audioRate});
        current.audio.setVolume?.(status.volume);
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent || status.state !== 'running') return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        current.audio?.dispose(); current.audio = null; status.muted = true;
        safe(onOutput, `Atari 2600 audio unavailable: ${error.message || error}`); update(status.state); return false;
      }
    },
    setVolume(volume) {
      if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('Atari 2600 volume must be a number from 0 to 1.');
      status.volume = volume; resource?.audio?.setVolume?.(volume); update(status.state); return true;
    },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    /** Opt-in, non-pausing, one-sample lantern X from the next painted native frame. See the header comment. */
    observeLanternPosition() {
      if (!resource || status.state !== 'running') return Promise.reject(positionError('not-running', 'Atari 2600 position observation needs a running session.'));
      if (observation) return Promise.reject(positionError('busy', 'An Atari 2600 position observation is already pending.'));
      if (status.frames > POSITION_EARLY_FRAMES) return Promise.reject(positionError('late', `Atari 2600 position observation is limited to the first ${POSITION_EARLY_FRAMES} frames.`));
      return new Promise((resolve, reject) => { observation = {token: generation, owner: resource, resolve, reject}; });
    },
    capturePlayState() { return startPlay('capture'); },
    restorePlayState(handle) { return startPlay('restore', handle); },
    setDebugBreakpoints(addresses) {
      if (!status.debugSupported || !resource || !['running','paused'].includes(status.state) ||
          !Array.isArray(addresses) || addresses.length>32 || addresses.some(address=>!word(address)||!(address&0x1000))) return false;
      points=[...new Set(addresses)]; return true;
    },
    setDebugWatches(addresses) {
      if (!status.debugWatchSupported || !resource || status.state !== 'paused' || pendingPlay || pendingFrame || pendingDebug ||
          !status.debug || status.debugBusy || !status.debug.atInstruction || !validWatchList(addresses)) return false;
      // An identical list keeps the existing baseline; only a changed list rebaselines.
      if (sameList(addresses, watchArmed)) return true;
      return sendDebug('watch', debugAddress, addresses.slice());
    },
    debugCommand(mode,address=0x80) {
      if (!['step','over','out','inspect'].includes(mode) || !ramAddress(address) || pendingPlay ||
          !status.debug || (mode!=='inspect'&&!status.debug.atInstruction) ||
          (bankCount>0&&!bankedCalls&&(mode==='over'||mode==='out')) ||
          (mode==='over'&&status.debugOverSupported!==true) ||
          (mode==='out'&&(status.debugOutSupported!==true||status.debug.canStepOut!==true)))return false;
      if (!sendDebug(mode,address))return false;
      debugAddress=address;return true;
    },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('Atari 2600 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused && status.state==='running') {
          const token=generation;
          release(); if (raf !== null) cancelFrame(raf);
          raf=null; lastTime=null; debt=0;
          if(status.debugSupported)status.debugBusy=true;
          update('paused');
          if(token===generation && status.debugSupported && !pendingFrame)sendDebug('pause');
        } else if (!paused && status.state==='paused' && !status.debugBusy && !playBusy()) {
          if(status.debugSupported)resource.worker.postMessage({type:'resume-debug'});
          delete status.debug;update('running');if(pendingFrame===null)schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('Atari 2600 key expects a boolean state.');
      if (!Object.hasOwn(ATARI2600_KEYS, code) || !resource || status.state !== 'running') return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down});
        if (down) held.add(code); else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
