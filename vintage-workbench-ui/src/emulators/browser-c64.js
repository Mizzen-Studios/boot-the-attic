// Authentic, browser-local chips WASM adapter. All CPU work runs in a disposable
// Worker so Stop and watchdogs remain available even for a stalled program.
// Only constants/validation are imported here; the core is loaded in the Worker.
import {C64_WIDTH as WIDTH, C64_HEIGHT as HEIGHT, C64_FRAMERATE, C64_KEYS, validateC64InputMode, validateC64JoystickPort, validateC64PRG} from './c64-format.mjs';
import {createC64Audio} from './c64-audio.mjs';
import {validateC64NativePRG, validateC64Launch, validateC64Firmware} from './c64-media.mjs';
import {validateViceMedia,validateViceFirmware,extractT64PRG} from './c64-vice-media.mjs';
import {validateViceState} from './c64-vice-state.mjs';
import {validateC64State} from './c64-state.mjs';
import {VICE_PROBE_CAPABILITIES, VICE_PROBE_R4_CAPABILITIES, VICE_PROBE_CODE_CAPABILITIES, VICE_PROBE_R4_CODE_CAPABILITIES, VICE_MAX_BREAKPOINTS} from './c64-vice-debug-boundary.mjs';
export {validateC64PRG} from './c64-format.mjs';

const word=value=>Number.isInteger(value)&&value>=0&&value<=0xffff;
const byte=value=>Number.isInteger(value)&&value>=0&&value<=255;
const validRam=value=>word(value)&&value<=0xfff0;
// VICE debug probe (opt-in start({viceProbe:true}) only). Worker replies are checked against the fixed capability record
// and the exact shape of the boundary observations. Nothing here knows a source line: `source` must be null.
/** @typedef {'run'|'step'|'resume'} ViceProbeRunCommand */
const PROBE_ENTRY = Object.freeze({run: 'frame', step: 'step', resume: 'resume'});
const PROBE_STOP_REASONS = Object.freeze({run: ['unspecified-stop', 'call-bound'], step: ['step'], resume: ['breakpoint', 'call-bound']});
// With the optional r4 native pause reason every stop reason is exact, so a frame-start stop is 'breakpoint' or 'call-bound'.
const PROBE_NATIVE_STOP_REASONS = Object.freeze({run: ['breakpoint', 'call-bound'], step: ['step'], resume: ['breakpoint', 'call-bound']});
const probeRejection = (code, command, message) => Object.assign(new Error(message), {name: 'ViceProbeRejection', code, command});
// The four capability records the boundary can negotiate (r3, r4, r5, r4+r5). Anything else is refused, never guessed.
const KNOWN_PROBE_CAPABILITIES = Object.freeze([VICE_PROBE_CAPABILITIES, VICE_PROBE_R4_CAPABILITIES, VICE_PROBE_CODE_CAPABILITIES, VICE_PROBE_R4_CODE_CAPABILITIES]);
const equalCapabilities = (value, expected) => !!value && typeof value === 'object' && Object.keys(value).length === Object.keys(expected).length &&
  Object.entries(expected).every(([key, wanted]) => value[key] === wanted);
const knownProbeCapabilities = value => KNOWN_PROBE_CAPABILITIES.find(expected => equalCapabilities(value, expected)) ?? null;
// A stop is compared by value everywhere it crosses the Worker; the Worker holds its own object identity.
const STOP_KEYS = Object.freeze(['observation', 'frame', 'reachedBy', 'reason', 'nextOpcodePc', 'registers', 'clock', 'frameEndSignalled', 'source']);
const REGISTER_KEYS = Object.freeze(['a', 'x', 'y', 'sp', 'p']);
const hasExactKeys = (value, keys) => !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const isStopShape = value => hasExactKeys(value, STOP_KEYS) && hasExactKeys(value.registers, REGISTER_KEYS);
const sameStop = (a, b) => isStopShape(a) && isStopShape(b) && STOP_KEYS.every(key => key === 'registers' ? REGISTER_KEYS.every(name => a.registers[name] === b.registers[name]) : a[key] === b[key]);
// What a no-cartridge C64 gives one fetched address under 6510 port configuration 0..7 (PROBE.md "Code byte query (r5)"); null where
// native code must refuse. This repeats the boundary's own rule so a reply that contradicts it is rejected here as well.
function codeBackingFor(address, config) {
  if (address <= 1) return null;
  if (address >= 0xa000 && address <= 0xbfff) return (config & 3) === 3 ? 'basic-rom' : 'ram';
  if (address >= 0xd000 && address <= 0xdfff) return (config & 3) === 0 ? 'ram' : null;
  if (address >= 0xe000) return (config & 2) !== 0 ? 'kernal-rom' : 'ram';
  return 'ram';
}
const CODE_REPLY_KEYS = Object.freeze(['kind', 'stop', 'pc', 'count', 'memoryConfig', 'bytes', 'backing', 'source']);
/**
 * Checks a worker code reply against the request and copies it. The data is the Worker's, so every field is validated:
 * the count, the stop fingerprint, the address, the memory configuration, each byte and what backs it.
 * @param {unknown} value @param {{count:number, stop:object}} op
 */
function validateProbeCode(value, op) {
  const bad = () => new Error('Invalid C64 VICE code query response.');
  if (!hasExactKeys(value, CODE_REPLY_KEYS) || value.kind !== 'cpu-view-code' || value.source !== null || value.count !== op.count || !(op.count >= 1 && op.count <= 3) ||
      !sameStop(value.stop, op.stop) || value.pc !== op.stop.nextOpcodePc || value.pc + op.count - 1 > 0xffff ||
      !Number.isInteger(value.memoryConfig) || value.memoryConfig < 0 || value.memoryConfig > 7 ||
      !Array.isArray(value.bytes) || value.bytes.length !== op.count || !Array.isArray(value.backing) || value.backing.length !== op.count) throw bad();
  const bytes = [], backing = [];
  for (let slot = 0; slot < op.count; slot++) {
    const data = value.bytes[slot], kind = value.backing[slot];
    if (!byte(data) || kind !== codeBackingFor(value.pc + slot, value.memoryConfig)) throw bad();
    bytes.push(data); backing.push(kind);
  }
  return Object.freeze({kind: 'cpu-view-code', stop: op.stop, pc: value.pc, count: op.count, memoryConfig: value.memoryConfig,
    bytes: Object.freeze(bytes), backing: Object.freeze(backing), source: null});
}
/**
 * @param {unknown} value Observation from the worker.
 * @param {ViceProbeRunCommand} command The command it answers.
 * @param {{breakpoint:number|null, breakpoints?:readonly number[], observation:{clock:bigint}|null}} previous Adapter view before this reply.
 * @param {{nativePauseReason?:boolean}} [capabilities] Negotiated capabilities; the r3 rules apply without the native pause reason.
 */
function validateProbeObservation(value, command, previous, capabilities = VICE_PROBE_CAPABILITIES) {
  const bad = () => new Error('Invalid C64 VICE probe observation.');
  const regs = value?.registers, entry = PROBE_ENTRY[command];
  const armed = previous.breakpoints ?? (previous.breakpoint === null ? [] : [previous.breakpoint]);
  const exact = capabilities.nativePauseReason === true;
  if (!value || typeof value !== 'object' || value.source !== null || typeof value.clock !== 'bigint' || value.clock < 0n || value.clock >= 1n << 64n ||
      !regs || typeof regs !== 'object' || !['a', 'x', 'y', 'sp', 'p'].every(key => byte(regs[key]))) throw bad();
  if (previous.observation && value.clock < previous.observation.clock) throw bad();
  const registers = Object.freeze({a: regs.a, x: regs.x, y: regs.y, sp: regs.sp, p: regs.p}), clock = value.clock;
  if (value.observation === 'pre-opcode-stop') {
    if (value.frame !== 'partial' || value.reachedBy !== entry || !(exact ? PROBE_NATIVE_STOP_REASONS : PROBE_STOP_REASONS)[command].includes(value.reason) ||
        !word(value.nextOpcodePc) || typeof value.frameEndSignalled !== 'boolean') throw bad();
    const atArmed = armed.includes(value.nextOpcodePc);
    // A breakpoint-flavoured reason needs an armed address. Without the native reason, a frame-start bound stop at an armed address is never called a bound.
    if ((value.reason === 'unspecified-stop' || value.reason === 'breakpoint') && !atArmed) throw bad();
    if (!exact && command === 'run' && value.reason === 'call-bound' && atArmed) throw bad();
    return Object.freeze({observation: 'pre-opcode-stop', frame: 'partial', reachedBy: entry, reason: value.reason, nextOpcodePc: value.nextOpcodePc,
      registers, clock, frameEndSignalled: value.frameEndSignalled, source: null});
  }
  if (value.observation === 'after-frame') {
    if (value.frame !== 'complete' || value.completedBy !== entry || !word(value.pcAfterFrame) || value.atOpcodeBoundary !== false) throw bad();
    return Object.freeze({observation: 'after-frame', frame: 'complete', completedBy: entry, pcAfterFrame: value.pcAfterFrame,
      registers, clock, atOpcodeBoundary: false, source: null});
  }
  throw bad();
}
// Chips debug core caps: watches are plain RAM $0002-$9FFF, at most 8; over/out run at most 19656 instructions.
const validWatch=value=>Number.isInteger(value)&&value>=0x0002&&value<=0x9fff;
const MAX_COMMAND_INSTRUCTIONS=63*312,MAX_CALL_DEPTH=48;
// `watch` is the request snapshot {addresses,stop} or null. `expectWatches` says whether the core reports
// watch values for this response (always for debug commands with a request; only when armed for frames).
function validateWatchData(sample,watch,expectWatches){
 const addresses=watch?.addresses||[],hit=sample.watchHit;
 if(expectWatches&&addresses.length){
  if(!Array.isArray(sample.watches)||sample.watches.length!==addresses.length||
     !sample.watches.every((item,i)=>item&&item.address===addresses[i]&&byte(item.value)))throw new Error('Invalid C64 debug watches.');
 }else if(sample.watches!==undefined)throw new Error('Invalid C64 debug watches.');
 if(sample.reason==='watchpoint'){
  if(!addresses.length||watch.stop!==true||!expectWatches||!hit||typeof hit!=='object'||!addresses.includes(hit.address)||
     !byte(hit.before)||!byte(hit.value)||hit.before===hit.value||!word(hit.pc)||!word(hit.nextPc)||hit.nextPc!==sample.pc||
     sample.watches.find(item=>item.address===hit.address).value!==hit.value)throw new Error('Invalid C64 watchpoint.');
 }else if(hit!==undefined)throw new Error('Unexpected C64 watchpoint data.');
}
// Optional VIC text snapshot: absent (legacy worker), null (supported core, mode unavailable) or 4056 bytes.
// Layout: 0..1 screenBase LE16, 2..3 glyphBase LE16, 4 background, 5 border, 6..7 zero,
// 8..1007 screen codes, 1008..2007 colors (<=15), 2008..4055 glyphs.
const VIC_TEXT_BYTES=4056;
function validVicText(sample){
 const text=sample.vicText;
 if(text===undefined)return true;
 if(sample.atInstruction!==true)return false;
 if(text===null)return true;
 if(!(text instanceof Uint8Array)||text.length!==VIC_TEXT_BYTES)return false;
 const screen=text[0]|(text[1]<<8),glyph=text[2]|(text[3]<<8);
 if(screen%1024!==0||glyph%2048!==0||(screen>>>14)!==(glyph>>>14))return false;
 if(text[4]>15||text[5]>15||text[6]!==0||text[7]!==0)return false;
 for(let i=1008;i<2008;i++)if(text[i]>15)return false;
 return true;
}
// `ctx` is optional so older callers and mocks keep the original checks.
// {watch,expectWatches,breakpoints} also checks watch data and that a breakpoint stop sits on a requested address.
function validateDebug(sample,allowed,address,ctx){
 if(!sample||!allowed.includes(sample.reason)||!word(sample.pc)||typeof sample.atInstruction!=='boolean'||
    sample.address!==address||!['a','x','y','sp','flags'].every(key=>byte(sample[key]))||
    !Array.isArray(sample.bytes)||sample.bytes.length!==16||!sample.bytes.every(byte)||
    !Array.isArray(sample.opcode)||sample.opcode.length!==Math.min(3,65536-sample.pc)||!sample.opcode.every(byte)||
    !validVicText(sample)||
    (sample.canStepOut!==undefined&&typeof sample.canStepOut!=='boolean')||
    (sample.callDepth!==undefined&&(!Number.isInteger(sample.callDepth)||sample.callDepth<0||sample.callDepth>MAX_CALL_DEPTH)))
  throw new Error('Invalid C64 debugger response.');
 if(ctx){
  validateWatchData(sample,ctx.watch,ctx.expectWatches);
  if(sample.reason==='breakpoint'&&ctx.breakpoints&&(sample.atInstruction!==true||!ctx.breakpoints.includes(sample.pc)))
   throw new Error('Invalid C64 breakpoint stop.');
 }
 return sample;
}
// Step Over/Out report the frames and instructions they used; the frames must match the counter.
function validateTravel(sample,mode,advanced){
 const travel=mode==='over'||mode==='out';
 if(!travel){
  if(sample.framesAdvanced!==undefined||sample.instructions!==undefined)throw new Error('Unexpected C64 step statistics.');
  return;
 }
 if(sample.framesAdvanced!==advanced||!Number.isInteger(sample.instructions)||sample.instructions<0||sample.instructions>MAX_COMMAND_INSTRUCTIONS)
  throw new Error('Invalid C64 step statistics.');
}
// Equal-length RGBA comparison; 32-bit words when both views are aligned, bytes otherwise.
function sameRgba(a, b) {
  if (a.length !== b.length) return false;
  if (a.length % 4 === 0 && a.byteOffset % 4 === 0 && b.byteOffset % 4 === 0) {
    const x = new Uint32Array(a.buffer, a.byteOffset, a.length / 4), y = new Uint32Array(b.buffer, b.byteOffset, b.length / 4);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
// Learning background observation (opt-in, no UI). observeBackgroundColor() arms exactly one request.
// Nothing runs unless a request is armed: the normal frame path never scans pixels, and no timer, worker
// message, pause, debugger sample or play state is involved. status gains no field. The one sample is taken
// synchronously from the first frame that the production Worker returns after the request AND that this
// adapter then paints in the same run generation while running (a frame already painted, a paused/silent
// paint or a stale generation never counts). The scanned bytes are the adapter's own ImageData buffer that was
// just handed to putImageData: the native 392x272 RGBA pixels the Worker returned. No canvas readback,
// VIC-II register, ROM/source text, palette index or paused debugger export is used, so only the measured RGB
// is reported, never a C64 colour number.
// Supported session: the chips engine started from a PRG with the default replacement firmware, launched by
// RUN, without the debugger or a restored state. Any other session rejects with unsupported-session.
// The border and the sprite are not sampled. Firefly Field fills the 40x25 text window with one star glyph
// (ink pixels at (3,1) and (6,6) of each 8x8 cell, every other pixel is the VIC-II background). The window is
// located by that lattice alone: a cell is "clean" when its two ink pixels share a colour that differs from
// the colour of all 62 other pixels. Title and sprite cells are not clean and are skipped. At least
// BACKGROUND_MIN_CELLS clean cells must agree on one background colour at one unique window origin.
// Zero matches, several background colours, a tie between origins, a non-opaque frame or a frame number
// beyond the early window are rejected, never guessed.
// Resolves {rgb:{r,g,b}, frame, generation, width, height, window:{x,y,width,height}, cells}. Rejections carry
// error.code: not-running, unsupported-session, busy, late, cancelled, invalid-frame, background-not-found,
// background-ambiguous.
const BACKGROUND_EARLY_FRAMES = 300;
const BACKGROUND_CELL = 8, BACKGROUND_COLUMNS = 40, BACKGROUND_ROWS = 25, BACKGROUND_CELLS = BACKGROUND_COLUMNS * BACKGROUND_ROWS;
const BACKGROUND_WINDOW_WIDTH = BACKGROUND_COLUMNS * BACKGROUND_CELL, BACKGROUND_WINDOW_HEIGHT = BACKGROUND_ROWS * BACKGROUND_CELL;
// 1000 cells minus the 13 title cells minus at most 16 cells touched by the 24x21 sprite is 971.
const BACKGROUND_MIN_CELLS = 960;
const backgroundError = (code, message) => Object.assign(new Error(message), {name: 'BackgroundObservationError', code});
function locateBackground(data) {
  if (!(data instanceof Uint8ClampedArray) || data.length !== WIDTH * HEIGHT * 4)
    throw backgroundError('invalid-frame', 'The painted C64 frame is not a native 392x272 RGBA buffer.');
  for (let i = 3; i < data.length; i += 4)
    if (data[i] !== 255) throw backgroundError('invalid-frame', 'The painted C64 frame is not fully opaque.');
  const rgb = (x, y) => { const i = (y * WIDTH + x) * 4; return data[i] << 16 | data[i + 1] << 8 | data[i + 2]; };
  const allowedMisses = BACKGROUND_CELLS - BACKGROUND_MIN_CELLS;
  let best = null, runnerUp = -1;
  for (let y0 = 0; y0 + BACKGROUND_WINDOW_HEIGHT <= HEIGHT; y0++) {
    for (let x0 = 0; x0 + BACKGROUND_WINDOW_WIDTH <= WIDTH; x0++) {
      const papers = new Map(), inks = new Set(); let clean = 0, misses = 0;
      cells: for (let row = 0; row < BACKGROUND_ROWS; row++) {
        for (let column = 0; column < BACKGROUND_COLUMNS; column++) {
          const ox = x0 + column * BACKGROUND_CELL, oy = y0 + row * BACKGROUND_CELL;
          const ink = rgb(ox + 3, oy + 1), paper = rgb(ox, oy);
          let ok = rgb(ox + 6, oy + 6) === ink && paper !== ink;
          if (ok) {
            check: for (let dy = 0; dy < BACKGROUND_CELL; dy++) for (let dx = 0; dx < BACKGROUND_CELL; dx++) {
              if ((dx === 3 && dy === 1) || (dx === 6 && dy === 6)) continue;
              if (rgb(ox + dx, oy + dy) !== paper) { ok = false; break check; }
            }
          }
          if (ok) { papers.set(paper, (papers.get(paper) || 0) + 1); inks.add(ink); clean++; }
          else if (++misses > allowedMisses) break cells;
        }
      }
      if (clean < BACKGROUND_MIN_CELLS) continue;
      if (!best || clean > best.clean) { if (best) runnerUp = Math.max(runnerUp, best.clean); best = {x: x0, y: y0, clean, papers, inks}; }
      else runnerUp = Math.max(runnerUp, clean);
    }
  }
  if (!best) throw backgroundError('background-not-found', 'No Firefly Field text-window background lattice is painted.');
  if (best.clean === runnerUp) throw backgroundError('background-ambiguous', 'More than one C64 text-window origin matches equally.');
  if (best.papers.size !== 1) throw backgroundError('background-ambiguous', 'The C64 text window shows more than one background colour.');
  const [paper] = best.papers.keys();
  return {r: paper >> 16 & 255, g: paper >> 8 & 255, b: paper & 255, x: best.x, y: best.y, cells: best.clean, paper, inks: best.inks};
}

// Learning sprite position observation (opt-in, no UI). observeSpritePosition() arms one request that reuses the background
// request's slot, ownership, early-frame window and supported session (chips PRG, replacement firmware, no debugger or restored
// state). It reads only the adapter's own painted ImageData of a running frame in the same run generation, and only while a
// request is armed. No canvas readback, VIC-II register, source text, constant, colour or coordinate is used.
// The sprite is found from the frame alone. The 40x25 star lattice located above says what every pixel of the text window should
// be (the background, or one of the star ink colours at the two star offsets) and the most common colour outside the window is the
// border. A pixel that breaks that expectation is a violation. Violations are grouped by nearness on the 8x8 cell grid (cells at
// most SPRITE_NEAR_BLOCKS apart join one group). Text such as the title breaks the expectation too, but its group usually holds
// the background colour or another lattice colour as well, and a complete title is wider than a sprite. The sprite is a group
// whose violations all share one colour that appears nowhere in the lattice or border. Exactly one such group of at most the 24x21
// hardware sprite size must exist (a larger single-colour group is text), and it must lie inside the frame without touching its
// edge. Zero candidates, several, a clipped one or a non-uniform border are rejected, never guessed.
// The request stays armed across painted frames until two consecutive painted frames of the run measure the same sprite, so a
// frame painted before the program has drawn it, or while it is still being drawn, does not end the request. Any key, input mode,
// joystick port or reset sent to the run before the sample rejects it with 'interaction', since the sprite may then have moved.
// Resolves {sprite:{x,y,width,height,pixels}, window:{x,y,width,height}, cells, frame, firstFrame, generation, width, height}.
// x and y are the left and top painted pixel of the sprite in the native 392x272 frame (border included), not VIC-II coordinates.
// Rejections carry error.code: not-running, unsupported-session, busy, late, cancelled, invalid-frame, interaction,
// background-not-found, background-ambiguous, sprite-not-found, sprite-ambiguous. At the frame limit the last retriable
// rejection is reported, or 'late' when frames kept changing.
const SPRITE_MAX_WIDTH = 24, SPRITE_MAX_HEIGHT = 21, SPRITE_NEAR_BLOCKS = 2;
const SPRITE_RETRY_CODES = new Set(['background-not-found', 'background-ambiguous', 'sprite-not-found', 'sprite-ambiguous']);
function locateSprite(data) {
  const found = locateBackground(data);
  const wx = found.x, wy = found.y, paper = found.paper, inks = found.inks;
  const colourAt = i => data[i] << 16 | data[i + 1] << 8 | data[i + 2];
  const inWindow = (x, y) => x >= wx && x < wx + BACKGROUND_WINDOW_WIDTH && y >= wy && y < wy + BACKGROUND_WINDOW_HEIGHT;
  const outside = new Map(); let outsideTotal = 0;
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    if (inWindow(x, y)) { x = wx + BACKGROUND_WINDOW_WIDTH - 1; continue; }
    const colour = colourAt((y * WIDTH + x) * 4);
    outside.set(colour, (outside.get(colour) || 0) + 1); outsideTotal++;
  }
  let border = -1, borderCount = 0;
  for (const [colour, count] of outside) if (count > borderCount) { border = colour; borderCount = count; }
  if (borderCount * 2 <= outsideTotal) throw backgroundError('sprite-ambiguous', 'No single border colour surrounds the C64 text window.');
  const reference = new Set([border, paper, ...inks]);
  const vx = [], vy = [], vc = [];
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const colour = colourAt((y * WIDTH + x) * 4);
    let expected;
    if (inWindow(x, y)) {
      const cx = (x - wx) & 7, cy = (y - wy) & 7;
      expected = (cx === 3 && cy === 1) || (cx === 6 && cy === 6) ? inks.has(colour) : colour === paper;
    } else expected = colour === border;
    if (!expected) { vx.push(x); vy.push(y); vc.push(colour); }
  }
  if (!vx.length) throw backgroundError('sprite-not-found', 'No pixel of the painted C64 frame breaks the star lattice, so no sprite is painted.');
  const blockOf = (x, y) => (Math.floor((x - wx) / BACKGROUND_CELL) + 64) * 256 + Math.floor((y - wy) / BACKGROUND_CELL) + 64;
  const parent = new Map();
  for (let n = 0; n < vx.length; n++) { const key = blockOf(vx[n], vy[n]); if (!parent.has(key)) parent.set(key, key); }
  const root = key => { while (parent.get(key) !== key) { parent.set(key, parent.get(parent.get(key))); key = parent.get(key); } return key; };
  for (const key of [...parent.keys()]) for (let a = -SPRITE_NEAR_BLOCKS; a <= SPRITE_NEAR_BLOCKS; a++) for (let b = -SPRITE_NEAR_BLOCKS; b <= SPRITE_NEAR_BLOCKS; b++) {
    const other = key + a * 256 + b;
    if (parent.has(other)) parent.set(root(other), root(key));
  }
  const groups = new Map();
  for (let n = 0; n < vx.length; n++) {
    const key = root(blockOf(vx[n], vy[n]));
    let group = groups.get(key);
    if (!group) groups.set(key, group = {x0: vx[n], y0: vy[n], x1: vx[n], y1: vy[n], count: 0, colours: new Set()});
    group.x0 = Math.min(group.x0, vx[n]); group.x1 = Math.max(group.x1, vx[n]);
    group.y0 = Math.min(group.y0, vy[n]); group.y1 = Math.max(group.y1, vy[n]);
    group.count++; group.colours.add(vc[n]);
  }
  const pure = [...groups.values()].filter(group => group.colours.size === 1 && !reference.has(group.colours.values().next().value));
  // Text is wider than a sprite, so a single-coloured group larger than 24x21 is never a sprite candidate.
  const candidates = pure.filter(group => group.x1 - group.x0 + 1 <= SPRITE_MAX_WIDTH && group.y1 - group.y0 + 1 <= SPRITE_MAX_HEIGHT);
  if (!candidates.length) throw backgroundError('sprite-not-found', 'No isolated single-colour shape of sprite size is painted: every deviation from the star lattice shares a colour with the lattice or other text, or is larger than 24x21.');
  if (candidates.length > 1) throw backgroundError('sprite-ambiguous', 'More than one isolated single-colour sprite candidate is painted.');
  const [sprite] = candidates, width = sprite.x1 - sprite.x0 + 1, height = sprite.y1 - sprite.y0 + 1;
  if (sprite.x0 < 1 || sprite.y0 < 1 || sprite.x1 > WIDTH - 2 || sprite.y1 > HEIGHT - 2) throw backgroundError('sprite-ambiguous', 'The painted sprite touches the edge of the frame, so its position may be clipped.');
  return {x: sprite.x0, y: sprite.y0, width, height, pixels: sprite.count, colour: sprite.colours.values().next().value, windowX: wx, windowY: wy, cells: found.cells};
}
const sameSprite = (a, b) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height && a.pixels === b.pixels
  && a.colour === b.colour && a.windowX === b.windowX && a.windowY === b.windowY;

export function createBrowserC64Adapter({onFrame = () => {}, onStatus = () => {}, onOutput = () => {},
  workerFactory = () => new Worker(new URL('./browser-c64-worker.js', import.meta.url), {type: 'module'}),
  audioFactory = () => createC64Audio(),
  createCanvas = () => document.createElement('canvas'),
  requestFrame = callback => requestAnimationFrame(callback), cancelFrame = id => cancelAnimationFrame(id),
  setTimer = (callback, ms) => setTimeout(callback, ms), clearTimer = id => clearTimeout(id),
} = {}) {
  let status = {state: 'idle', frames: 0, width: WIDTH, height: HEIGHT, muted: true, volume: 1, inputMode: 'joystick', joystickPort: 2};
  let generation = 0, resource = null, raf = null, timer = null, lastTime = null, debt = 0;
  let audioIntent = 0, frameId = 0, pendingFrame = null, pendingStart = null, pendingState = null, stateId = 0;
  let recoveryDisk = null, pendingDebug=null, breakpoints=[], debugAddress=0x80;
  // VICE debug probe: at most one user command (breakpoint, step, resume, capabilities) in flight. Frame runs use pendingFrame.
  let pendingProbe = null;
  // A code query that timed out keeps the session, so its ID is retired and a late reply is ignored instead of answering a newer request.
  const retiredProbeIds = new Set();
  // Probe sessions refuse input mode, port and reset changes while a frame is in flight or partial, because the worker
  // would refuse them mid-frame and the adapter's own state would drift from the worker's.
  const probeLocked = () => status.viceProbeSupported === true && (status.viceProbe?.frame !== 'complete' || pendingFrame !== null || pendingProbe !== null);
  /** @type {{token:number, owner:object, resolve:Function, reject:Function, kind?:'sprite', candidate?:object|null, last?:Error|null}|null} Opt-in background or sprite request; never armed by default. */
  let observation = null;
  const settleObservation = error => {
    const pending = observation; observation = null;
    if (pending && error) pending.reject(error);
  };
  let watchAddresses=[], watchStop=false;
  // Snapshot of the active watch request, or null so older cores and mocks see unchanged messages.
  const watchRequest=()=>status.debugWatchesSupported===true&&watchAddresses.length?{addresses:[...watchAddresses],stop:watchStop}:null;
  // Play State (opt-in chips source debugger only). Handles are opaque frozen objects mapped to adapter-private
  // records; only the latest capture of the current run is valid. One operation at a time.
  let pendingPlay = null, playSlot = null, playId = 0;
  const playHandles = new WeakMap(), retiredPlayIds = new Set();
  const PLAY_TIMEOUT_MS = 5000;
  // Raw RAM page inspection (VICE only, paused only, one read at a time). The request ID is verified on the
  // response. A timed-out ID is retired so a late reply is ignored instead of failing or answering a newer request.
  let pendingRam = null, ramId = 0;
  const retiredRamIds = new Set();
  const RAM_TIMEOUT_MS = 3000;
  const held = new Set();
  const publicStatus=()=>({...status,disk:status.disk?{...status.disk}:null,t64Entry:status.t64Entry?{...status.t64Entry}:null,
    ...(status.viceProbe?{viceProbe:{...status.viceProbe}}:{}),...(status.viceProbeCapabilities?{viceProbeCapabilities:{...status.viceProbeCapabilities}}:{})});
  const safe = (callback, value) => { try { callback(value); } catch { /* Consumer exceptions cannot leak workers. */ } };
  const update = (state, error) => {
    if (state !== 'running') settleObservation(backgroundError('not-running', 'The C64 left the running state before a frame was observed.'));
    status = {...status, state};
    if (status.viceProbeSupported === true) status.viceProbeBusy = !!(pendingProbe || pendingFrame);
    if (status.playStateSupported === true) status.playStateBusy = state === 'paused' && !!(pendingPlay || pendingFrame || pendingDebug || pendingState || status.debugBusy);
    if (error) status.error = String(error.message || error); else delete status.error;
    safe(onStatus, publicStatus());
  };
  const cancelWatchdog = () => { if (timer !== null) clearTimer(timer); timer = null; };
  // A throwing per-frame sink must not stop video: drop it, fail muted and cancel any pending unmute.
  // A later explicit setMuted(false) creates a fresh sink.
  const failAudio = (current, error) => {
    const failed = current.audio;
    current.audio = null; status.muted = true; audioIntent++;
    try { failed?.dispose(); } catch { /* Video owns an independent lifetime. */ }
    safe(onOutput, `SID audio unavailable; video continues muted: ${error?.message || error}`);
  };
  const release = () => {
    held.clear();
    if (resource) resource.worker.postMessage({type: 'release'});
  };
  const settlePlay = (error, value) => {
    const pending = pendingPlay; pendingPlay = null;
    if (!pending) return;
    clearTimer(pending.timer);
    retiredPlayIds.add(pending.id);
    if (retiredPlayIds.size > 128) retiredPlayIds.delete(retiredPlayIds.values().next().value);
    if (error) pending.reject(error); else pending.resolve(value);
  };
  const settleRam = (error, value, retire = false) => {
    const pending = pendingRam; pendingRam = null;
    if (!pending) return;
    clearTimer(pending.timer);
    if (retire) {
      retiredRamIds.add(pending.id);
      if (retiredRamIds.size > 128) retiredRamIds.delete(retiredRamIds.values().next().value);
    }
    if (error) pending.reject(error); else pending.resolve(value);
  };
  const settleProbe = (error, value) => {
    const pending = pendingProbe; pendingProbe = null;
    if (!pending) return;
    clearTimer(pending.timer);
    if (error) pending.reject(error); else pending.resolve(value);
  };
  const cleanup = () => {
    settleObservation(backgroundError('cancelled', 'C64 background observation cancelled because the runtime changed.'));
    settlePlay(new Error('C64 play state request cancelled because the runtime changed.')); playSlot = null; retiredPlayIds.clear();
    settleRam(new Error('C64 RAM inspection cancelled because the runtime changed.')); retiredRamIds.clear();
    settleProbe(new Error('C64 VICE probe request cancelled because the runtime changed.')); retiredProbeIds.clear();
    delete status.playStateSupported; delete status.playStateBusy; delete status.ramInspectSupported;
    delete status.viceProbeSupported; delete status.viceProbe; delete status.viceProbeBusy; delete status.viceProbeCapabilities;
    audioIntent++; status.muted = true;status.disk=null;status.t64Entry=null;status.stateSupported=false;status.capturePending=false;status.captureStalled=false;
    if (pendingState) { clearTimer(pendingState.timer); pendingState.reject(new Error('C64 state capture cancelled.')); pendingState=null; }
    if (raf !== null) cancelFrame(raf);
    raf = null; lastTime = null; debt = 0; pendingFrame = null;
    cancelWatchdog(); held.clear();pendingDebug=null;breakpoints=[];debugAddress=0x80;watchAddresses=[];watchStop=false;
    delete status.debug;delete status.debugBusy;delete status.debugSupported;delete status.debugAdvancedSupported;delete status.debugWatchesSupported;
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
    settleRam(error);
    settleProbe(error);
    const disk=status.disk;
    if(recoveryDisk)error=new Error(`${error.message || error} Current D64 recovered; download it before stopping.`);
    else if(disk?.writable)error=new Error(`${error.message || error} Runtime recovery is unavailable; unsaved disk writes may be lost.`);
    cleanup();
    // Keep the discard warning even when recovery is impossible. A runtime
    // failure is never evidence that the writable disk was safely saved.
    if(disk)status.disk={...disk,recovered:!!recoveryDisk};
    settleStart(error); update('error', error);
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
  // Sprite request (see locateSprite). Unlike the one-frame background sample it may span several painted frames of one run.
  function sampleSprite(request, frames) {
    try {
      if (request.token !== generation || request.owner !== resource || status.state !== 'running')
        throw backgroundError('cancelled', 'C64 sprite observation no longer matches the painted runtime.');
      if (resource.inputs !== 0)
        throw backgroundError('interaction', 'Input reached the C64 before the sprite was measured, so the sprite may have moved.');
      if (frames > BACKGROUND_EARLY_FRAMES)
        throw request.last || backgroundError('late', `C64 sprite observation is limited to the first ${BACKGROUND_EARLY_FRAMES} frames.`);
      let found;
      try { found = locateSprite(request.owner.image.data); }
      catch (error) {
        if (!SPRITE_RETRY_CODES.has(error?.code)) throw error;
        request.last = error; request.candidate = null; return;
      }
      const prior = request.candidate;
      if (prior && sameSprite(prior.found, found)) {
        observation = null;
        request.resolve(Object.freeze({
          sprite: Object.freeze({x: found.x, y: found.y, width: found.width, height: found.height, pixels: found.pixels}),
          window: Object.freeze({x: found.windowX, y: found.windowY, width: BACKGROUND_WINDOW_WIDTH, height: BACKGROUND_WINDOW_HEIGHT}),
          cells: found.cells, frame: frames, firstFrame: prior.frame, generation: request.token, width: WIDTH, height: HEIGHT}));
        return;
      }
      request.last = null; request.candidate = {found, frame: frames};
    } catch (error) { if (observation === request) observation = null; request.reject(error); }
  }
  // Takes the single requested sample from the bytes just painted. Called only for the armed request.
  function sampleObservation(request, frames) {
    if (request.kind === 'sprite') { sampleSprite(request, frames); return; }
    observation = null;
    try {
      if (request.token !== generation || request.owner !== resource || status.state !== 'running')
        throw backgroundError('cancelled', 'C64 background observation no longer matches the painted runtime.');
      if (frames > BACKGROUND_EARLY_FRAMES)
        throw backgroundError('late', `C64 background observation is limited to the first ${BACKGROUND_EARLY_FRAMES} frames.`);
      const found = locateBackground(request.owner.image.data);
      request.resolve(Object.freeze({rgb: Object.freeze({r: found.r, g: found.g, b: found.b}), frame: frames, generation: request.token, width: WIDTH, height: HEIGHT,
        window: Object.freeze({x: found.x, y: found.y, width: BACKGROUND_WINDOW_WIDTH, height: BACKGROUND_WINDOW_HEIGHT}), cells: found.cells}));
    } catch (error) { request.reject(error); }
  }
  function tick(time, token) {
    raf = null;
    if (token !== generation || status.state !== 'running' || !resource || pendingFrame !== null || status.viceProbe?.frame === 'partial') return;
    try {
      if (!Number.isFinite(time)) throw new Error('Invalid C64 animation timestamp.');
      debt = Math.min(3, debt + (lastTime === null ? 1 : Math.max(0, time - lastTime) * (status.frameRate||C64_FRAMERATE) / 1000));
      lastTime = time;
      const count = Math.floor(debt + 1e-8);
      if (!count) { schedule(token); return; }
      const probe = status.viceProbeSupported === true; debt -= probe ? 1 : count;
      const watch=status.debugSupported?watchRequest():null;
      pendingFrame = {id: ++frameId, count: probe ? 1 : count, command: probe ? 'run' : 'frame',address:debugAddress,watch,breakpoints:[...breakpoints]};
      armWatchdog(token, 2000, 'C64 frame timed out; the runtime worker was stopped.');
      // A probe session runs exactly one frame per request: a stop ends the request and nothing after it is published.
      if (probe) { resource.worker.postMessage({type: 'viceProbeRun', id: pendingFrame.id}); return; }
      resource.worker.postMessage({type: 'frame', id:pendingFrame.id, count,...(status.debugSupported?{breakpoints,address:debugAddress}:{}),
        ...(watch?{watches:watch.addresses,watchChanges:watch.stop}:{})});
    } catch (error) { if (token === generation) fail(error); }
  }
  function debugRequest(mode,address=debugAddress){
    if(!resource||!status.debugSupported||status.state!=='paused'||pendingFrame||pendingDebug||pendingPlay)return false;
    const token=generation;
    try {
      const advanced=mode==='over'||mode==='out',watch=watchRequest();
      pendingDebug={id:++frameId,mode,address,watch,breakpoints:[...breakpoints]};status.debugBusy=true;
      if(status.playStateSupported===true)status.playStateBusy=true;
      armWatchdog(token,2000,'C64 debugger timed out; the worker was stopped.');
      const {watch:_watch,breakpoints:_points,...request}=pendingDebug;
      resource.worker.postMessage({type:'debug',...request,
        ...(advanced||watch?{breakpoints:[...breakpoints]}:{}),
        ...(watch?{watches:watch.addresses,watchChanges:watch.stop}:{})});
      if(token===generation)safe(onStatus,publicStatus());
      return true;
    }catch(error){if(token===generation)fail(error);return false;}
  }
  async function start({program, filename, inputMode = 'joystick', joystickPort = 2, firmware, launch = 'auto', entryAddress = null, state, engine='chips',region='pal',diskWritable=false,t64EntryIndex,debug=false,viceProbe=false} = {}) {
    const token = ++generation;
    cleanup(); recoveryDisk=null; settleStart(); status.frames = 0; status.width=WIDTH; status.height=HEIGHT;status.frameRate=C64_FRAMERATE;status.engine=engine;status.disk=null;status.t64Entry=null;status.stateSupported=false;status.diskWritableSupported=false;update('loading');
    // A consumer may synchronously Stop or start another PRG from onStatus.
    if (token !== generation || status.state !== 'loading') return;
    try {
      validateC64InputMode(inputMode); validateC64JoystickPort(joystickPort);
      status.inputMode = inputMode; status.joystickPort = joystickPort;
      if(engine==='chips'&&program!==undefined&&filename!==undefined&&!/\.prg$/i.test(filename))throw new Error('The chips engine accepts PRG files only. Select VICE for disk, tape or cartridge media.');
      if(!['chips','vice'].includes(engine))throw new Error('Unknown C64 engine.');
      if(debug&&(engine!=='chips'||state))throw new Error('C64 debugging requires the chips source runtime.');
      if(typeof viceProbe!=='boolean')throw new TypeError('VICE probe expects a boolean.');
      if(viceProbe&&(engine!=='vice'||debug||state!==undefined))throw new Error('The VICE debug probe needs the VICE engine, without the chips debugger or a restored state.');
      if(!['pal','ntsc'].includes(region))throw new Error('C64 region must be PAL or NTSC.');
      const media=engine==='vice'&&program!==undefined?validateViceMedia(program,filename||'PROGRAM.PRG'):null;
      if(t64EntryIndex!==undefined&&media?.extension!=='t64')throw new Error('T64 entry selection requires T64 media.');
      const extracted=media?.extension==='t64'?extractT64PRG(media.bytes,t64EntryIndex):null;
      if(extracted){t64EntryIndex=extracted.entry.index;validateC64Launch(launch,entryAddress,extracted.program);}
      const bytes = program === undefined ? undefined : media?.bytes || validateC64NativePRG(program).slice();
      if(!media||media.kind==='prg')validateC64Launch(launch,entryAddress,bytes);
      if(typeof diskWritable!=='boolean')throw new TypeError('C64 disk writable expects a boolean.');
      if(diskWritable&&(engine!=='vice'||media?.extension!=='d64'))throw new Error('Writable copies are supported only for VICE D64 disks.');
      const saved=state===undefined?undefined:(engine==='vice'?validateViceState:validateC64State)(state).slice();
      if (saved && bytes) throw new Error('Choose a C64 program or a machine state, not both.');
      const roms=engine==='vice'?validateViceFirmware(firmware):firmware ? Object.fromEntries(Object.entries(validateC64Firmware(firmware)).map(([name,data])=>[name,data.slice()])) : undefined;
      if(media?.kind==='disk'&&!roms.drive1541)throw new Error('Choose a lawful 16 KiB 1541 firmware ROM before starting disk media.');
      const canvas = createCanvas(); canvas.width = WIDTH; canvas.height = HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas2D is unavailable.');
      const image = context.createImageData(WIDTH, HEIGHT);
      const resize = message => {
        const w=message.width??status.width,h=message.height??status.height,rate=message.frameRate??status.frameRate;
        if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>1024||h>768||!Number.isFinite(rate)||rate<40||rate>70)throw new Error('Invalid C64 frame geometry.');
        if(engine==='chips'&&(w!==WIDTH||h!==HEIGHT))throw new Error('Invalid C64 homebrew frame geometry.');
        if(w!==resource.canvas.width||h!==resource.canvas.height){resource.canvas.width=w;resource.canvas.height=h;resource.image=resource.context.createImageData(w,h);resource.shown=false;}
        status.width=w;status.height=h;status.frameRate=rate;
      };
      // Probe reply for a frame run, step or resume. Only a finished frame is counted, played and painted. A stop keeps
      // the last complete picture and the frame counter, and carries no picture or audio.
      const acceptProbeResult = message => {
        const previous = status.viceProbe;
        const frameOp = pendingFrame && message.command === 'run' && message.id === pendingFrame.id ? pendingFrame : null;
        const userOp = !frameOp && pendingProbe && message.command === pendingProbe.command && message.id === pendingProbe.id ? pendingProbe : null;
        if (status.viceProbeSupported !== true || !previous || !(frameOp || userOp) || !['run', 'step', 'resume'].includes(message.command))
          throw new Error('Unexpected C64 VICE probe response.');
        if (userOp ? status.state !== 'paused' || previous.frame !== 'partial' : !['running', 'paused'].includes(status.state) || previous.frame !== 'complete')
          throw new Error('Unexpected C64 VICE probe response.');
        const observation = validateProbeObservation(message.observation, message.command, previous, status.viceProbeCapabilities);
        const finished = observation.observation === 'after-frame';
        if (!Number.isSafeInteger(message.frames) || message.frames !== status.frames + (finished ? 1 : 0)) throw new Error('Invalid C64 VICE probe frame count.');
        if (finished) {
          resize(message);
          if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== status.width * status.height * 4) throw new Error('Invalid C64 RGBA frame buffer.');
          if (!(message.audio instanceof Float32Array) || message.audio.length > 24576 || message.sampleRate !== 44100 || message.audio.some(x => !Number.isFinite(x) || Math.abs(x) > 1)) throw new Error('Invalid C64 audio frame.');
        } else if (message.rgba !== undefined || message.audio !== undefined) throw new Error('A stopped VICE frame must not carry a picture or audio.');
        const current = resource;
        if (frameOp) { cancelWatchdog(); pendingFrame = null; }
        status.viceProbe = {...previous, frame: finished ? 'complete' : 'partial', observation};
        if (finished) {
          status.frames = message.frames;
          // Sound only for a frame the running loop asked for. A step or resume completes silently.
          if (frameOp && status.state === 'running' && !status.muted && current.audio) {
            try { current.audio.play(message.audio, message.sampleRate); }
            catch (error) { failAudio(current, error); if (token !== generation || resource !== current) return; }
          }
          current.image.data.set(message.rgba);
          current.context.putImageData(current.image, 0, 0); current.shown = true;
        } else if (frameOp) {
          // The frame stopped mid-way: stop the loop, drop held keys (the worker releases them when the frame completes) and keep the picture.
          lastTime = null; debt = 0;
          if (raf !== null) cancelFrame(raf);
          raf = null; release(); current.audio?.silence();
        }
        if (userOp) settleProbe(null, Object.freeze({frame: status.viceProbe.frame, frames: status.frames, observation}));
        if (finished) safe(onFrame, current.canvas);
        if (token !== generation || resource !== current) return;
        if (!finished && frameOp) update('paused');
        else if (status.state === 'running') safe(onStatus, publicStatus());
        else update('paused');
        if (token === generation && resource === current && frameOp) schedule(token);
      };
      const worker = workerFactory();
      resource = {worker, canvas, context, image, playToken: 0, shown: false, inputs: 0,
        backgroundSupported: engine === 'chips' && !debug && saved === undefined && roms === undefined && bytes !== undefined && ['auto', 'run'].includes(launch)};
      const ready = new Promise((resolve, reject) => { pendingStart = {resolve, reject}; });
      // Observe synchronous postMessage failures as well as asynchronous startup.
      ready.catch(() => {});
      worker.onmessage = event => {
        if (token !== generation || !resource) return;
        try {
          const message = event.data;
          if (message?.type === 'error') {
            const disk=message.disk;
            if(engine==='vice' && status.disk && disk && disk.name===status.disk.name && disk.writable===status.disk.writable){
              try{const media=validateViceMedia(disk.bytes,disk.name);if(media.extension==='d64')recoveryDisk={bytes:media.bytes,name:media.name,writable:disk.writable};}
              catch{/* Invalid recovery bytes must never be offered as a backup. */}
            }
            throw new Error(String(message.error || 'C64 worker failed.'));
          }
          if (message?.type === 'ready') {
            if (status.state !== 'loading' || !pendingStart) throw new Error('Unexpected C64 worker startup message.');
            cancelWatchdog();resize(message);
            if (message.frames!==undefined) { if (!Number.isSafeInteger(message.frames) || message.frames<0 || message.frames>0xffffffff) throw new Error('Invalid C64 startup frame count.'); status.frames=message.frames; }
            if (message.inputMode) status.inputMode=validateC64InputMode(message.inputMode);
            if (message.joystickPort) status.joystickPort=validateC64JoystickPort(message.joystickPort);
            if(message.rgba!==undefined){if(!(message.rgba instanceof Uint8ClampedArray)||message.rgba.length!==status.width*status.height*4)throw new Error('Invalid C64 startup frame buffer.');resource.image.data.set(message.rgba);resource.context.putImageData(resource.image,0,0);}
            status.t64Entry=extracted?{...extracted.entry}:null;
            status.region=message.region||region;status.debugSupported=debug&&engine==='chips'&&message.debugSupported===true;
            if(debug&&!status.debugSupported)throw new Error('C64 debug core did not start.');
            for(const flag of ['debugAdvancedSupported','debugWatchesSupported'])
              if(message[flag]!==undefined&&typeof message[flag]!=='boolean')throw new Error('Invalid C64 debug support flag.');
            // Extra debugger features exist only for the chips source debugger and need an explicit true.
            status.debugAdvancedSupported=status.debugSupported&&message.debugAdvancedSupported===true;
            status.debugWatchesSupported=status.debugSupported&&message.debugWatchesSupported===true;
            if(!status.debugSupported){delete status.debugAdvancedSupported;delete status.debugWatchesSupported;}
            if(status.debugSupported)status.debug=validateDebug(message.debug,['breakpoint'],debugAddress);
            if(message.viceProbeSupported!==undefined&&typeof message.viceProbeSupported!=='boolean')throw new Error('Invalid VICE probe support flag.');
            if(viceProbe){
              // Opt-in only. A worker that did not negotiate the probe is an error, never a quiet downgrade to normal VICE.
              const negotiated = knownProbeCapabilities(message.viceProbeCapabilities);
              if(message.viceProbeSupported!==true||!negotiated)throw new Error('The VICE debug probe did not start.');
              if(message.stateSupported===true||message.playStateSupported===true||message.debugSupported===true)throw new Error('The VICE debug probe reported unsupported features.');
              status.viceProbeSupported=true;status.viceProbeCapabilities={...negotiated};
              // The breakpoint list exists only with the optional r4 capability; r3 sessions keep the single-address status shape.
              status.viceProbe={frame:'complete',breakpoint:null,observation:null,...(negotiated.breakpointList?{breakpoints:Object.freeze([])}:{})};status.viceProbeBusy=false;
            }
            if(message.playStateSupported!==undefined&&typeof message.playStateSupported!=='boolean')throw new Error('Invalid C64 play state support flag.');
            // Debug sessions require the debugger; regular sessions use the worker's declaration alone.
            if(message.playStateSupported===true){status.playStateSupported=true;status.playStateBusy=false;}
            if(message.ramInspectSupported!==undefined&&typeof message.ramInspectSupported!=='boolean')throw new Error('Invalid C64 RAM inspection support flag.');
            // Only the VICE worker may declare it; a chips worker claiming it is ignored.
            if(engine==='vice'&&message.ramInspectSupported===true)status.ramInspectSupported=true;
            status.stateSupported=engine==='chips'?!status.debugSupported:message.stateSupported===true;status.diskWritableSupported=message.diskWritableSupported===true;
            if(message.disk){if(engine!=='vice'||typeof message.disk.writable!=='boolean'||typeof message.disk.name!=='string')throw new Error('Invalid C64 disk status.');status.disk={...message.disk};}
            status.firmware=message.firmware || (firmware?'user':'replacement'); status.launch=message.launch || launch;
            settleStart(); update(saved||status.debugSupported||status.viceProbeSupported===true?'paused':'running');
            if (token !== generation || !['running','paused'].includes(status.state)) return;
            safe(onOutput, engine==='vice'?`${filename||'Local firmware'}: running locally in source-built VICE x64sc (${status.region.toUpperCase()}, user-provided firmware, audio muted). ${saved?'State restored, paused.':status.disk?.writable?'D64 writes use a temporary copy. Finish guest saves, then explicitly download the disk or state.':'Media is read-only.'} ${extracted?`T64 entry ${extracted.entry.index+1} loaded through the PRG path; original archive unchanged. Snapshots preserve the loaded machine, not tape-device state.`:status.stateSupported?'VICE snapshots are available.':'Snapshots for this media are unsupported.'} Stop discards unsaved progress.`:`${filename || (bytes ? 'PROGRAM.PRG' : 'Replacement firmware')}: running locally in chips WASM (PAL C64, ${firmware?'user-provided firmware':'MEGA65 Open ROMs'}, audio muted). ${saved?'State restored, paused.':status.launch==='load'?'PRG loaded into RAM; choose keyboard mode to enter RUN or SYS.':''}`);
            if(status.viceProbeSupported===true){const caps=status.viceProbeCapabilities;safe(onOutput,`VICE debug probe active: ${caps.breakpointList?`up to ${caps.maxBreakpoints} breakpoints`:'one breakpoint'}, instruction step and resume${caps.cpuViewCodeQuery?', and a read-only code query at the stop':''} only. Snapshots, reset, step over/out and source lines are unavailable. Started paused; arm a breakpoint, then run.`);}
            if(token!==generation || !resource || !['running','paused'].includes(status.state))return;
            if((saved||status.debugSupported||status.viceProbeSupported===true) && message.rgba!==undefined){const shownResource=resource;safe(onFrame,shownResource.canvas);if(token===generation&&resource===shownResource)shownResource.shown=true;}
            schedule(token);
          } else if (message?.type === 'playStateCaptured' || message?.type === 'playStateRestored' || message?.type === 'playStateError') {
            if (Number.isSafeInteger(message.id) && retiredPlayIds.has(message.id)) return;
            const op = pendingPlay;
            if (!op || message.id !== op.id || op.owner !== resource || status.state !== 'paused' || pendingFrame || pendingDebug || pendingState || status.debugBusy)
              throw new Error('Unexpected C64 play state response.');
            if (message.type === 'playStateError') {
              const reason = String(message.error || 'C64 play state operation failed.').slice(0, 300);
              // A failed debug restore may leave machine and screen out of step: stop rather than allow resume.
              if (op.kind === 'restore' && status.debugSupported) throw new Error(`C64 play state restore failed; the runtime was stopped. ${reason}`);
              // The regular worker keeps its previous slot on a failed capture or restore, so the adapter
              // keeps it too. Debug sessions clear the slot on every error. A failed regular restore
              // leaves the Worker and the paused screen untouched.
              if (status.debugSupported) playSlot = null;
              settlePlay(new Error(reason)); update('paused'); return;
            }
            if (message.type !== (op.kind === 'capture' ? 'playStateCaptured' : 'playStateRestored')) throw new Error('Invalid C64 play state response type.');
            if (!status.playStateSupported || !Number.isSafeInteger(message.token) || message.token < 1 ||
                !Number.isSafeInteger(message.frames) || message.frames < 0 || message.frames !== op.frames)
              throw new Error('Invalid C64 play state response.');
            // Debug sessions need a debugger sample; regular sessions accept none but validate one if present.
            let sample = null;
            if (status.debugSupported) {
              sample = validateDebug(message.debug, ['inspect'], op.address);
              if (sample.atInstruction !== true) throw new Error('Invalid C64 play state debugger sample.');
            } else if (message.debug !== undefined) validateDebug(message.debug, ['inspect'], op.address);
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== resource.canvas.width * resource.canvas.height * 4)
              throw new Error('Invalid C64 play state RGBA frame buffer.');
            // The worker re-applies current input preferences itself. Optional metadata must agree with the adapter.
            if (message.inputMode !== undefined && validateC64InputMode(message.inputMode) !== status.inputMode)
              throw new Error('C64 play state response input mode disagrees with the adapter.');
            if (message.joystickPort !== undefined && validateC64JoystickPort(message.joystickPort) !== status.joystickPort)
              throw new Error('C64 play state response joystick port disagrees with the adapter.');
            if (message.disk !== undefined) {
              const d = message.disk;
              if (d === null) {
                if (status.disk !== null) throw new Error('C64 play state response disk metadata disagrees with the adapter.');
              } else if (!d || typeof d.writable !== 'boolean' || typeof d.name !== 'string' || !status.disk ||
                  d.name !== status.disk.name || d.writable !== status.disk.writable)
                throw new Error('C64 play state response disk metadata disagrees with the adapter.');
            }
            if (op.kind === 'capture') {
              if (status.frames !== op.frames) throw new Error('C64 play state capture lost frame synchronization.');
              if (message.token <= resource.playToken) throw new Error('C64 reused a previous play state token.');
              // A regular capture must match the settled frame already on screen.
              // With no frame shown yet (paused at zero frames), the saved image is shown once, silently.
              let paint = false;
              if (!status.debugSupported) {
                if (resource.shown) {
                  if (!sameRgba(resource.image.data, message.rgba)) throw new Error('C64 play state capture does not match the displayed frame.');
                } else if (op.frames === 0) paint = true;
                else throw new Error('C64 play state capture has no displayed frame to verify.');
              }
              resource.playToken = message.token;
              const handle = Object.freeze(Object.create(null));
              const record = {generation: token, owner: resource, token: message.token, frames: message.frames};
              playHandles.set(handle, record); playSlot = record;
              const current = resource;
              if (paint) { current.image.data.set(message.rgba); current.context.putImageData(current.image, 0, 0); current.shown = true; }
              settlePlay(null, handle); update('paused');
              if (paint && token === generation && resource === current) {
                safe(onFrame, current.canvas);
                if (token === generation && resource === current && status.state === 'paused') update('paused');
              }
              return;
            }
            if (message.token !== op.record.token || op.record !== playSlot) throw new Error('C64 restored an unexpected play state.');
            const current = resource;
            current.audio?.silence(); held.clear();
            current.image.data.set(message.rgba);
            current.context.putImageData(current.image, 0, 0); current.shown = true;
            status.frames = message.frames; lastTime = null; debt = 0;
            if (status.debugSupported) { status.debug = sample; status.debugBusy = false; }
            settlePlay(null, true);
            safe(onFrame, current.canvas);
            // onFrame may synchronously Stop or restart; never touch newer state.
            if (token === generation && resource === current && status.state === 'paused') update('paused');
          } else if (message?.type === 'ramPage' || message?.type === 'ramError') {
            if (Number.isSafeInteger(message.id) && retiredRamIds.has(message.id)) return;
            const op = pendingRam;
            // The ID, the session and the paused, idle state must all still match the request.
            if (!op || message.id !== op.id || op.token !== token || op.owner !== resource || status.state !== 'paused' ||
                pendingFrame || pendingDebug || pendingState || pendingPlay)
              throw new Error('Unexpected C64 RAM response.');
            // A rejected read is nonfatal: the Worker and the paused session are untouched.
            if (message.type === 'ramError') { settleRam(new Error(String(message.error || 'C64 RAM inspection failed.').slice(0, 300))); return; }
            const bytes = message.bytes;
            if (message.page !== op.page || message.frames !== op.frames || status.frames !== op.frames ||
                !(bytes instanceof Uint8Array) || bytes.length !== 256)
              throw new Error('Invalid C64 RAM response.');
            settleRam(null, Object.freeze({page: op.page, address: op.page * 256, frames: op.frames, generation: token, bytes: bytes.slice()}));
          } else if (message?.type === 'state') {
            if (!pendingState || message.id!==pendingState.id) throw new Error('Unexpected C64 state response.');
            if(pendingState.kind!=='state')throw new Error('Unexpected C64 state response.');
            const bytes=(engine==='vice'?validateViceState:validateC64State)(message.bytes).slice(), pending=pendingState; pendingState=null; clearTimer(pending.timer);status.capturePending=false;status.captureStalled=false;update(status.state);pending.resolve(bytes);
          } else if (message?.type === 'disk') {
            if(!pendingState||pendingState.kind!=='disk'||message.id!==pendingState.id)throw new Error('Unexpected C64 disk response.');
            const disk=message.disk;if(!disk||typeof disk.writable!=='boolean')throw new Error('Invalid C64 disk response.');
            const media=validateViceMedia(disk.bytes,disk.name);if(media.extension!=='d64')throw new Error('Invalid C64 disk type.');
            const pending=pendingState;pendingState=null;clearTimer(pending.timer);status.capturePending=false;status.captureStalled=false;update(status.state);pending.resolve({bytes:media.bytes,name:media.name,writable:disk.writable});
          } else if (message?.type === 'captureError') {
            if(!pendingState||message.id!==pendingState.id)throw new Error('Unexpected C64 capture error.');
            const pending=pendingState;pendingState=null;clearTimer(pending.timer);status.capturePending=false;status.captureStalled=false;update(status.state);pending.reject(new Error(String(message.error||'C64 capture failed.')));
          } else if (message?.type === 'frame') {
            if (status.viceProbeSupported === true || !pendingFrame || message.id !== pendingFrame.id) throw new Error('Unexpected C64 worker frame.');
            const advanced=message.frames-status.frames, hit=message.debug!==undefined;
            if (!Number.isSafeInteger(message.frames) || (hit
              ? !status.debugSupported||advanced<0||advanced>pendingFrame.count
              : advanced!==pendingFrame.count)) throw new Error('Invalid C64 frame count.');
            const sample=hit?validateDebug(message.debug,pendingFrame.watch?.stop?['breakpoint','watchpoint']:['breakpoint'],pendingFrame.address,
              {watch:pendingFrame.watch,expectWatches:pendingFrame.watch?.stop===true,breakpoints:pendingFrame.watch?pendingFrame.breakpoints:undefined}):null;
            resize(message);
            if (!(message.rgba instanceof Uint8ClampedArray) || message.rgba.length !== status.width * status.height * 4) throw new Error('Invalid C64 RGBA frame buffer.');
            if (message.audio !== undefined && (!(message.audio instanceof Float32Array) || message.audio.length > (engine==='vice'?24576:3072) || message.sampleRate !== 44100 || message.audio.some(x => !Number.isFinite(x) || Math.abs(x) > 1))) throw new Error('Invalid C64 audio frame.');
            cancelWatchdog(); pendingFrame = null; status.frames = message.frames;
            if(sample){
              status.debug=sample;status.debugBusy=false;lastTime=null;debt=0;
              if(raf!==null)cancelFrame(raf);raf=null;
              release();resource.audio?.silence();update('paused');
            }
            if(token!==generation||!resource)return;
            // A regular play state session paints the final in-flight frame after Pause, silently.
            const settledPause = !sample && status.state === 'paused' && status.playStateSupported === true && !status.debugSupported;
            // Only a running, non-debugger frame can satisfy a request armed before this frame was painted.
            const armed = !sample && status.state === 'running' ? observation : null;
            if (status.state === 'running' || sample || settledPause) {
              if (!sample && !settledPause && !status.muted && message.audio) {
                const current = resource;
                try { current.audio?.play(message.audio, message.sampleRate); }
                catch (error) {
                  failAudio(current, error);
                  // onOutput may synchronously Stop or restart; never touch newer state.
                  if (token !== generation || resource !== current) return;
                }
              }
              resource.image.data.set(message.rgba);
              resource.context.putImageData(resource.image, 0, 0); resource.shown = true;
              if (armed && observation === armed) sampleObservation(armed, message.frames);
              safe(onFrame, resource.canvas);
              if (token === generation && status.state === 'running') safe(onStatus, publicStatus());
              else if (settledPause && token === generation && resource && status.state === 'paused' && pendingFrame === null) update('paused');
            }
            if(token!==generation||!resource)return;
            if(!sample&&status.state==='paused'&&status.debugBusy)debugRequest('pause');
            schedule(token);
          } else if(message?.type==='debug'){
            if(!pendingDebug||message.id!==pendingDebug.id||status.state!=='paused')throw new Error('Unexpected C64 debugger message.');
            const {mode,address}=pendingDebug,isAdvanced=mode==='over'||mode==='out',watch=pendingDebug.watch;
            const reasons=isAdvanced?['breakpoint','watchpoint','limit','untracked','unavailable',mode==='over'?'step':'return']
              :mode==='step'?[mode,'watchpoint','unavailable']:[mode,'unavailable'];
            const sample=validateDebug(message.debug,reasons,address,
              {watch,expectWatches:!!watch,breakpoints:isAdvanced||watch?pendingDebug.breakpoints:undefined});
            const advanced=message.frames-status.frames;
            if(!Number.isSafeInteger(message.frames)||advanced<0||advanced>(mode==='inspect'?0:isAdvanced?3:1))
              throw new Error('Invalid C64 debugger frame count.');
            validateTravel(sample,mode,advanced);
            cancelWatchdog();pendingDebug=null;status.frames=message.frames;status.debug=sample;status.debugBusy=false;update('paused');
          } else if (message?.type === 'viceProbeResult') {
            acceptProbeResult(message);
          } else if (message?.type === 'viceProbeBreakpointSet') {
            const op = pendingProbe;
            if (status.viceProbeSupported !== true || !op || op.command !== 'breakpoint' || message.id !== op.id || message.breakpoint !== op.pc)
              throw new Error('Invalid C64 VICE probe breakpoint response.');
            status.viceProbe = {...status.viceProbe, breakpoint: op.pc, ...(status.viceProbe.breakpoints ? {breakpoints: Object.freeze(op.pc === null ? [] : [op.pc])} : {})};
            settleProbe(null, op.pc); update(status.state);
          } else if (message?.type === 'viceProbeBreakpointsSet') {
            // Optional r4 list: the worker must echo exactly the validated list this request armed.
            const op = pendingProbe, echoed = message.breakpoints;
            if (status.viceProbeSupported !== true || status.viceProbeCapabilities?.breakpointList !== true || !op || op.command !== 'breakpoints' || message.id !== op.id ||
                !Array.isArray(echoed) || echoed.length !== op.addresses.length || !echoed.every((address, index) => address === op.addresses[index]))
              throw new Error('Invalid C64 VICE probe breakpoint list response.');
            const list = Object.freeze([...op.addresses]);
            status.viceProbe = {...status.viceProbe, breakpoint: list.length === 1 ? list[0] : null, breakpoints: list};
            settleProbe(null, list); update(status.state);
          } else if (message?.type === 'viceProbeCodeResult') {
            // A reply to a query that timed out is dropped by ID; it can never be taken for a later query or a later stop.
            if (Number.isSafeInteger(message.id) && retiredProbeIds.has(message.id)) return;
            const op = pendingProbe;
            if (status.viceProbeSupported !== true || status.viceProbeCapabilities?.cpuViewCodeQuery !== true || !op || op.command !== 'code' || message.id !== op.id ||
                op.owner !== resource || status.state !== 'paused' || pendingFrame || status.viceProbe.frame !== 'partial' || status.viceProbe.observation !== op.stop)
              throw new Error('Unexpected C64 VICE code query response.');
            settleProbe(null, validateProbeCode(message.code, op)); update(status.state);
          } else if (message?.type === 'viceProbeCapabilities') {
            const op = pendingProbe;
            if (status.viceProbeSupported !== true || !op || op.command !== 'capabilities' || message.id !== op.id || !equalCapabilities(message.capabilities, status.viceProbeCapabilities))
              throw new Error('Invalid C64 VICE probe capabilities response.');
            settleProbe(null, Object.freeze({...status.viceProbeCapabilities})); update(status.state);
          } else if (message?.type === 'viceProbeError') {
            // A typed refusal. The worker kept its session, so the adapter keeps it too.
            if (status.viceProbeSupported !== true || typeof message.command !== 'string' || typeof message.code !== 'string' || !/^[a-z][a-z-]{1,39}$/.test(message.code))
              throw new Error('Invalid C64 VICE probe error.');
            if (message.command === 'code' && Number.isSafeInteger(message.id) && retiredProbeIds.has(message.id)) return;
            const text = String(message.error || 'VICE probe request refused.').slice(0, 300);
            if (message.id === null) { safe(onOutput, `VICE probe refused ${message.command.slice(0, 40)}: ${text}`); return; }
            if (pendingProbe && message.id === pendingProbe.id && message.command === pendingProbe.command) {
              settleProbe(probeRejection(message.code, message.command, text)); update(status.state); return;
            }
            if (pendingFrame && message.id === pendingFrame.id && message.command === 'run') {
              // A refused run leaves the worker idle: stop the loop and report, do not wait for a frame that will not come.
              cancelWatchdog(); pendingFrame = null; lastTime = null; debt = 0;
              if (raf !== null) cancelFrame(raf);
              raf = null; release(); resource.audio?.silence();
              safe(onOutput, `VICE probe refused run: ${text}`);
              if (token === generation) update('paused');
              return;
            }
            throw new Error('Unexpected C64 VICE probe error.');
          } else throw new Error('Invalid C64 worker response.');
        } catch (error) { if (token === generation) fail(error); }
      };
      worker.onerror = event => {
        if (token !== generation) return;
        event.preventDefault?.();
        fail(new Error(event.message || 'The local C64 worker could not be loaded.'));
      };
      worker.onmessageerror = () => { if (token === generation) fail(new Error('The C64 worker returned unreadable data.')); };
      armWatchdog(token, 10000, 'C64 startup timed out; check that the local runtime files are available.');
      worker.postMessage({type: 'load', ...(engine==='vice'?{engine,region,filename,diskWritable,...(t64EntryIndex!==undefined?{t64EntryIndex}:{})}:{}), program: bytes, inputMode, joystickPort, firmware:roms, launch, entryAddress, state:saved,...(debug?{debug:true}:{}),...(viceProbe?{viceProbe:true}:{})}, [...(bytes?[bytes.buffer]:[]),...(saved?[saved.buffer]:[])]);
      await ready;
    } catch (error) {
      if (token === generation && status.state !== 'error') fail(error);
      if (token === generation) throw error;
    }
  }
  async function stop() {
    const token = ++generation;
    cleanup(); recoveryDisk=null; settleStart(); update('stopping');
    if (token === generation) update('idle');
  }
  function capture(kind){
    if(!resource||status.state!=='paused')return Promise.reject(new Error('Pause the C64 before saving its '+kind+'.'));
    if(kind==='state'&&!status.stateSupported)return Promise.reject(new Error('VICE snapshots currently support firmware, PRG (including selected T64 entries) and D64 sessions only.'));
    if(kind==='disk'&&!status.disk)return Promise.reject(new Error('No D64 disk is mounted.'));
    if(status.viceProbe?.frame==='partial')return Promise.reject(new Error('Finish the stopped VICE frame before saving the disk.'));
    if(pendingProbe)return Promise.reject(new Error('Wait for the VICE probe request to finish.'));
    if(pendingState)return Promise.reject(new Error('C64 capture is already pending.'));
    if(pendingPlay)return Promise.reject(new Error('Wait for the C64 play state operation to finish.'));
    if(pendingRam)return Promise.reject(new Error('Wait for the C64 RAM inspection to finish.'));
    const id=++stateId,token=generation;
    return new Promise((resolve,reject)=>{
      const timeout=setTimer(()=>{if(token===generation&&pendingState?.id===id){status.captureStalled=true;update(status.state);reject(new Error('C64 capture is taking too long. The paused session is retained; wait for it to finish, or explicitly Stop to discard it.'));}},10000);
      pendingState={id,kind,resolve,reject,timer:timeout};status.capturePending=true;
      try{release();resource.worker.postMessage({type:kind==='state'?'saveState':'captureDisk',id});}catch(error){fail(error);}
    });
  }
  const PROBE_TIMEOUT_MS = 5000;
  // One user probe command at a time. Breakpoint(s) and capabilities may be queued behind a running frame (the worker is serial);
  // step, resume and the code query need a paused session with a stopped frame and nothing else in flight. Rejections carry error.code.
  // `extra` is {addresses} for 'breakpoints' and {observation, count} for 'code'.
  function probeCommand(command, pc, extra = {}) {
    const current = resource, token = generation;
    const refuse = (code, text) => Promise.reject(probeRejection(code, command, text));
    if (!current || status.viceProbeSupported !== true) return refuse('not-probe-session', 'The VICE debug probe is not running.');
    if (pendingProbe || pendingStart || pendingState || pendingRam || pendingPlay) return refuse('busy', 'C64 is busy; wait for the pending request to finish.');
    let stop = null;
    if (command === 'breakpoint' || command === 'breakpoints' || command === 'capabilities') {
      if (!['running', 'paused'].includes(status.state)) return refuse('not-running', 'The VICE probe needs a running or paused session.');
    } else {
      if (status.state !== 'paused') return refuse('not-paused', 'Pause the C64 before stepping, resuming or querying code.');
      if (pendingFrame) return refuse('busy', 'A frame is still in flight; wait for it to finish.');
      if (status.viceProbe.frame !== 'partial') return refuse('not-partial', 'No VICE frame is stopped at an opcode boundary.');
      if (command === 'code') {
        // The query is for the exact stop the adapter holds now. A stale or cloned-then-changed observation is refused before any message is sent.
        stop = status.viceProbe.observation;
        if (!stop || stop.observation !== 'pre-opcode-stop') return refuse('not-partial', 'No VICE frame is stopped at an opcode boundary.');
        if (!sameStop(extra.observation, stop)) return refuse('stale-observation', 'The observation is not the current stop. Query only at the stop the probe reported last.');
        if (stop.nextOpcodePc + extra.count - 1 > 0xffff) return refuse('code-range-overflow', 'The code range would pass $FFFF.');
      }
    }
    return new Promise((resolve, reject) => {
      const id = ++frameId;
      const timer = setTimer(() => {
        if (generation !== token || resource !== current || pendingProbe?.id !== id) return;
        // The query is read-only and the worker is serial, so a lost one keeps the paused session. Its ID is retired so a late reply is dropped.
        if (command === 'code') {
          retiredProbeIds.add(id);
          if (retiredProbeIds.size > 128) retiredProbeIds.delete(retiredProbeIds.values().next().value);
          settleProbe(probeRejection('timeout', command, 'C64 VICE code query timed out; the paused session was kept.')); update(status.state);
        } else fail(new Error('C64 VICE probe request timed out; the worker was stopped.'));
      }, PROBE_TIMEOUT_MS);
      pendingProbe = {id, command, pc, owner: current, resolve, reject, timer, ...(command === 'breakpoints' ? {addresses: extra.addresses} : {}), ...(command === 'code' ? {stop, count: extra.count} : {})};
      try {
        current.worker.postMessage(command === 'breakpoint' ? {type: 'viceProbeBreakpoint', id, pc}
          : command === 'breakpoints' ? {type: 'viceProbeBreakpoints', id, addresses: [...extra.addresses]}
          : command === 'code' ? {type: 'viceProbeCode', id, count: extra.count, stop: {...stop, registers: {...stop.registers}}}
          : {type: command === 'capabilities' ? 'viceProbeCapabilities' : command === 'step' ? 'viceProbeStep' : 'viceProbeResume', id});
        if (token === generation && resource === current) update(status.state);
      } catch (error) { if (token === generation) fail(error); }
    });
  }
  function startPlay(kind, handle) {
    const current = resource, token = generation;
    let record, frames;
    // Handle ownership is checked first so a stale handle is always reported as invalid.
    if (kind === 'restore') {
      record = handle && typeof handle === 'object' ? playHandles.get(handle) : undefined;
      if (!record || !current || record !== playSlot || record.generation !== token || record.owner !== current)
        return Promise.reject(new Error('C64 play state handle is not valid for this session.'));
    }
    if (!current || !status.playStateSupported || status.state !== 'paused')
      return Promise.reject(new Error('C64 play state needs a paused session that supports it.'));
    if (pendingFrame || pendingDebug || pendingPlay || pendingState || pendingStart || pendingRam || status.debugBusy)
      return Promise.reject(new Error('C64 is busy; wait for the pending frame, debugger or capture request to finish.'));
    if (kind === 'capture') {
      if ((status.debugSupported && status.debug?.atInstruction !== true) || !Number.isSafeInteger(status.frames) || status.frames < 0)
        return Promise.reject(new Error('C64 has not stopped at an instruction boundary yet.'));
      frames = status.frames;
    } else {
      frames = record.frames;
    }
    const address = debugAddress;
    return new Promise((resolve, reject) => {
      const id = ++playId;
      const timeout = setTimer(() => {
        if (generation !== token || resource !== current || pendingPlay?.id !== id) return;
        if (kind === 'restore') { fail(new Error('C64 play state restore timed out; the runtime was stopped.')); return; }
        // A lost capture leaves the worker slot unknown: drop the ambiguous saved state and stay paused.
        playSlot = null;
        settlePlay(new Error('C64 play state capture timed out.'));
        update('paused');
      }, PLAY_TIMEOUT_MS);
      pendingPlay = {id, kind, frames, address, record, owner: current, resolve, reject, timer: timeout};
      // Debug captures are provisional: the previous handle is invalid from here on. A regular worker keeps
      // its previous slot until the new capture succeeds.
      if (kind === 'capture' && status.debugSupported) playSlot = null;
      try {
        release();
        current.worker.postMessage(kind === 'capture' ? {type: 'capturePlayState', id, address} : {type: 'restorePlayState', id, token: record.token, address});
        if (token === generation && resource === current) update('paused');
      } catch (error) { if (token === generation) fail(error); }
    });
  }
  return {
    start, stop, dispose: stop,
    capturePlayState() { return startPlay('capture'); },
    restorePlayState(handle) { return startPlay('restore', handle); },
    /**
     * Read-only raw 64 KiB RAM page (256 bytes at page*256) from a paused VICE session. Not the CPU's mapped view:
     * no I/O, ROM or colour RAM. Resolves {page, address, frames, generation, bytes}. Rejects while running, busy,
     * unsupported (chips) or after the session changes; a timeout keeps the paused session and retires the request ID.
     */
    inspectRamPage(page) {
      if (!Number.isInteger(page) || page < 0 || page > 255) return Promise.reject(new RangeError('C64 RAM page must be an integer from 0 to 255.'));
      const current = resource, token = generation;
      if (!current || status.ramInspectSupported !== true || status.state !== 'paused')
        return Promise.reject(new Error('C64 RAM inspection needs a paused VICE session.'));
      if (pendingFrame || pendingDebug || pendingPlay || pendingState || pendingStart || pendingRam || pendingProbe)
        return Promise.reject(new Error('C64 is busy; wait for the pending frame or request to finish.'));
      return new Promise((resolve, reject) => {
        const id = ++ramId, frames = status.frames;
        const timeout = setTimer(() => {
          if (generation === token && resource === current && pendingRam?.id === id)
            settleRam(new Error('C64 RAM inspection timed out; the paused session was kept.'), undefined, true);
        }, RAM_TIMEOUT_MS);
        pendingRam = {id, page, frames, token, owner: current, resolve, reject, timer: timeout};
        try { current.worker.postMessage({type: 'inspectRam', id, page}); }
        catch (error) { if (token === generation) fail(error); }
      });
    },
    /** Opt-in, non-pausing, one-sample native background RGB from the next painted frame. See the header comment. */
    observeBackgroundColor() {
      if (!resource || status.state !== 'running') return Promise.reject(backgroundError('not-running', 'C64 background observation needs a running session.'));
      if (!resource.backgroundSupported) return Promise.reject(backgroundError('unsupported-session', 'C64 background observation supports only a chips PRG session with replacement firmware, without debugger or restored state.'));
      if (observation) return Promise.reject(backgroundError('busy', 'A C64 background observation is already pending.'));
      if (status.frames > BACKGROUND_EARLY_FRAMES) return Promise.reject(backgroundError('late', `C64 background observation is limited to the first ${BACKGROUND_EARLY_FRAMES} frames.`));
      return new Promise((resolve, reject) => { observation = {token: generation, owner: resource, resolve, reject}; });
    },
    /** Opt-in sprite position from consecutive painted frames of the run. See locateSprite. Shares the background request's slot. */
    observeSpritePosition() {
      if (!resource || status.state !== 'running') return Promise.reject(backgroundError('not-running', 'C64 sprite observation needs a running session.'));
      if (!resource.backgroundSupported) return Promise.reject(backgroundError('unsupported-session', 'C64 sprite observation supports only a chips PRG session with replacement firmware, without debugger or restored state.'));
      if (observation) return Promise.reject(backgroundError('busy', 'A C64 observation is already pending.'));
      if (resource.inputs !== 0) return Promise.reject(backgroundError('interaction', 'Input reached the C64 before the sprite observation was armed.'));
      if (status.frames > BACKGROUND_EARLY_FRAMES) return Promise.reject(backgroundError('late', `C64 sprite observation is limited to the first ${BACKGROUND_EARLY_FRAMES} frames.`));
      return new Promise((resolve, reject) => { observation = {kind: 'sprite', token: generation, owner: resource, resolve, reject, candidate: null, last: null}; });
    },
    redraw() { if(resource && ['running','paused'].includes(status.state)) safe(onFrame,resource.canvas); },
    captureState(){return capture('state');},
    captureDisk(){
      if(recoveryDisk)return Promise.resolve({...recoveryDisk,bytes:recoveryDisk.bytes.slice()});
      if(status.state==='error'&&status.disk)return Promise.reject(new Error('Runtime recovery is unavailable; unsaved disk writes may be lost. No stale imported bytes will be exported.'));
      return capture('disk');
    },
    reset() {
      if (!resource || !['running','paused'].includes(status.state) || pendingState || pendingRam || status.debugSupported || status.viceProbeSupported === true) return false;
      try { release(); resource.audio?.silence(); resource.worker.postMessage({type:'reset'}); resource.inputs++; return true; } catch(error) { fail(error);return false; }
    },
    async setMuted(muted = true) {
      if (typeof muted !== 'boolean') throw new TypeError('C64 mute expects a boolean.');
      const current = resource, token = generation, intent = ++audioIntent;
      if (!current || !['running', 'paused'].includes(status.state)) return false;
      if (muted) { current.audio?.silence(); status.muted = true; update(status.state); return true; }
      try {
        current.audio ||= audioFactory();
        current.audio.setVolume?.(status.volume);
        await current.audio.resume();
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        status.muted = false; update(status.state); return true;
      } catch (error) {
        if (token !== generation || resource !== current || intent !== audioIntent) return false;
        current.audio?.dispose(); current.audio = null; status.muted = true;
        safe(onOutput, `SID audio unavailable: ${error.message || error}`); update(status.state); return false;
      }
    },
    setVolume(volume) {
      if (typeof volume !== 'number' || !Number.isFinite(volume) || volume < 0 || volume > 1) throw new RangeError('C64 volume must be a number from 0 to 1.');
      status.volume = volume; resource?.audio?.setVolume?.(volume); update(status.state); return true;
    },
    setInputMode(inputMode) {
      validateC64InputMode(inputMode);
      if (!resource || !['running', 'paused'].includes(status.state) || pendingPlay) return false;
      if (probeLocked()) return false;
      try { release(); resource.worker.postMessage({type: 'inputMode', inputMode}); resource.inputs++; status.inputMode = inputMode; update(status.state); return true; }
      catch (error) { fail(error); return false; }
    },
    setJoystickPort(joystickPort) {
      validateC64JoystickPort(joystickPort);
      if (!resource || !['running', 'paused'].includes(status.state) || pendingPlay) return false;
      if (probeLocked()) return false;
      try { release(); resource.worker.postMessage({type: 'joystickPort', joystickPort}); resource.inputs++; status.joystickPort = joystickPort; update(status.state); return true; }
      catch (error) { fail(error); return false; }
    },
    /** Re-reads the fixed capability record from the worker. Resolves a copy. Probe sessions only. */
    viceProbeCapabilities() { return probeCommand('capabilities', null); },
    /** Arms the one native breakpoint (0..65535). Resolves the armed address. */
    viceProbeSetBreakpoint(pc) {
      return word(pc) ? probeCommand('breakpoint', pc) : Promise.reject(probeRejection('invalid-argument', 'breakpoint', 'A breakpoint address must be an integer from 0 to 65535.'));
    },
    /** Clears the breakpoint. Resolves null. */
    viceProbeClearBreakpoint() { return probeCommand('breakpoint', null); },
    /**
     * Optional r4: arms 0..32 distinct addresses atomically (all or none). Rejects 'batch-unsupported' without the capability and
     * 'invalid-argument' for a bad list, before any message is sent. Resolves a frozen copy of the armed list.
     */
    viceProbeSetBreakpoints(addresses) {
      const refuse = (code, text) => Promise.reject(probeRejection(code, 'breakpoints', text));
      if (status.viceProbeSupported === true && status.viceProbeCapabilities?.breakpointList !== true)
        return refuse('batch-unsupported', 'This VICE build does not offer a breakpoint list. Use viceProbeSetBreakpoint for one address.');
      let list;
      try { list = Array.isArray(addresses) ? Array.from(addresses) : null; } catch { list = null; }
      if (!list || list.length > VICE_MAX_BREAKPOINTS || !list.every(word) || new Set(list).size !== list.length)
        return refuse('invalid-argument', `A breakpoint list holds at most ${VICE_MAX_BREAKPOINTS} distinct addresses from 0 to 65535.`);
      return probeCommand('breakpoints', null, {addresses: list});
    },
    /**
     * Optional r5: reads 1 to 3 bytes at the pc of the current pre-opcode stop with the CPU's own view, and what backs each byte.
     * `observation` must be the stop the probe reported last (status.viceProbe.observation or a step/resume result); it is matched by
     * value, so a stale or changed stop is rejected 'stale-observation' before anything is sent. There is no address argument.
     * Needs a paused, idle session. Resolves a frozen {kind:'cpu-view-code', stop, pc, count, memoryConfig, bytes, backing, source:null}.
     * 'unproven-mapping' means native could not prove the bytes are RAM or BASIC/KERNAL ROM; the session is unchanged.
     */
    viceProbeQueryCode(observation, count) {
      if (status.viceProbeSupported === true) {
        if (status.viceProbeCapabilities?.cpuViewCodeQuery !== true) return Promise.reject(probeRejection('code-query-unsupported', 'code', 'This VICE build does not offer the code query.'));
        if (count !== 1 && count !== 2 && count !== 3) return Promise.reject(probeRejection('invalid-argument', 'code', 'A code query count must be 1, 2 or 3.'));
        if (!isStopShape(observation)) return Promise.reject(probeRejection('invalid-argument', 'code', 'A code query needs the stop observation it asks about.'));
      }
      return probeCommand('code', null, {observation, count});
    },
    /** Executes one opcode of a stopped frame. Resolves {frame, frames, observation}. */
    viceProbeStep() { return probeCommand('step', null); },
    /** Finishes or continues the stopped frame to the next stop or its end. Resolves {frame, frames, observation}. */
    viceProbeResume() { return probeCommand('resume', null); },
    get status() { return publicStatus(); },
    releaseKeys() { try { release(); } catch (error) { fail(error); } },
    setDebugBreakpoints(points){
      if(!resource||!status.debugSupported||!Array.isArray(points)||points.length>32||!points.every(word))return false;
      breakpoints=[...new Set(points)];return true;
    },
    setDebugWatches(addresses,stopOnChange=false){
      if(!resource||status.debugWatchesSupported!==true||!['running','paused'].includes(status.state)||
         !Array.isArray(addresses)||addresses.length>8||typeof stopOnChange!=='boolean'||!addresses.every(validWatch))return false;
      watchAddresses=[...new Set(addresses)];watchStop=watchAddresses.length?stopOnChange:false;return true;
    },
    debugCommand(mode,address=0x80){
      const advanced=mode==='over'||mode==='out';
      if(!['step','inspect'].includes(mode)&&!(advanced&&status.debugAdvancedSupported===true))return false;
      if(!validRam(address)||!status.debug||
         (mode!=='inspect'&&!status.debug.atInstruction)||(mode==='out'&&status.debug.canStepOut!==true))return false;
      if(!debugRequest(mode,address))return false;
      debugAddress=address;return true;
    },
    pause(paused = true) {
      if (typeof paused !== 'boolean') throw new TypeError('C64 pause expects a boolean.');
      if (!resource || !['running', 'paused'].includes(status.state)) return;
      try {
        if (paused && status.state==='running') {
          const token=generation;
          release(); resource.audio?.silence(); if (raf !== null) cancelFrame(raf);
          raf = null; lastTime=null;debt=0;
          if(status.debugSupported)status.debugBusy=true;
          update('paused');
          if(token===generation&&status.debugSupported&&!pendingFrame)debugRequest('pause');
        } else if (!paused && status.state==='paused' && !pendingState && !pendingPlay && !pendingRam && !status.debugBusy && !pendingProbe && status.viceProbe?.frame !== 'partial') {
          delete status.debug;update('running');if(pendingFrame===null)schedule(generation);
        }
      } catch (error) { fail(error); }
    },
    key(code, down) {
      if (typeof down !== 'boolean') throw new TypeError('C64 key expects a boolean state.');
      if (!Object.hasOwn(C64_KEYS, code) || !resource || status.state !== 'running' || status.viceProbe?.frame === 'partial') return false;
      if (down === held.has(code)) return true;
      try {
        resource.worker.postMessage({type: 'key', code, down}); resource.inputs++;
        if (down) held.add(code); else held.delete(code);
        return true;
      } catch (error) { fail(error); return false; }
    },
  };
}
