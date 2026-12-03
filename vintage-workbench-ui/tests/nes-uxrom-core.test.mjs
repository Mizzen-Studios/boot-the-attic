// Core-level proof for mapper 2 (UxROM) in-memory Save/Restore. Run: node --test nes-uxrom-core.test.mjs
// Scope: createNesCore().captureState()/restoreState() only. It does not touch the adapter, the Worker,
// other mappers or the NROM debugger. Nothing here uses a commercial ROM, and nothing is skipped or
// gated: an import problem or a failed proof fails the file.
//
// Method. An original 128 KiB UxROM program switches the 16 KiB window at $8000 every 4 frames in a
// non-monotonic order, reads a marker from the selected bank ($8100 and $BFFF) into CPU RAM, and adds
// both markers into a running checksum that sets the backdrop colour. The checksum depends on the whole
// bank history, so a restore that selects the wrong bank, or loses any other state, changes later RAM
// and later pixels. Comparisons are exact equality of per-frame SHA-1 digests (pixels, 32 KiB PRG view
// at $8000-$FFFF) and of CPU RAM $00-$07 against an independent, uninterrupted twin core. There is no
// assumption that any single pixel, or the picture, repeats with some period.
import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createNesCore} from '../src/emulators/nes-core.mjs';
import {validateNesROM, inspectNesROM, NES_WIDTH, NES_HEIGHT} from '../src/emulators/nes-format.mjs';

const MARK = 0x11, END = 0xA0, BANK_BYTES = 16384;
const ORDER = [2, 5, 0, 6, 3, 1, 4, 2];   // bank chosen for counter>>2 & 7; never the fixed bank
const IDENT_AT = 0xC200, ORDER_AT = 0xC210;
const CAPTURE_BANK = 5, POST = 60, SEEK_LIMIT = 40, DIVERGE_LIMIT = 30, AGAIN = 20;
const RECORD_KEYS = ['version', 'mapper', 'frames', 'romLength', 'romSum', 'json'];
const META_KEYS = ['bank', 'banks', 'frames', 'rom', 'window'];
// The operational contract is the exact key set (nothing missing, nothing extra); property order of a
// plain record is not part of it. Sorting keeps the check strict about membership and count.
const assertKeySet = (object, expected, label) =>
  assert.deepEqual(Object.keys(object).sort(), [...expected].sort(), label);

// ---------------------------------------------------------------------------------------------
// Original synthetic cartridges.
//   RAM: $00 frame counter, $01 selected bank, $02 byte read from $8100, $03 byte read from $C100,
//        $04 running checksum, $05 byte read from $BFFF, $06-$07 unused (zero).
// ---------------------------------------------------------------------------------------------
function uxromCode() {
  const c = [];
  const op = (...bytes) => { c.push(...bytes); };
  op(0x78, 0xD8, 0xA2, 0xFF, 0x9A, 0xA9, 0x00);          // SEI CLD LDX #$FF TXS LDA #0
  for (let z = 0; z < 8; z++) op(0x85, z);               // STA $00..$07
  const loop = c.length;
  op(0xAD, 0x02, 0x20, 0x10, 0xFB);                      // wait: LDA $2002 ; BPL wait
  op(0xA5, 0x00, 0x4A, 0x4A, 0x29, 0x07, 0xAA);          // LDA $00 ; LSR ; LSR ; AND #7 ; TAX
  op(0xBD, ORDER_AT & 255, ORDER_AT >> 8);               // LDA ORDER,X
  op(0x85, 0x01, 0xAA);                                  // STA $01 ; TAX
  op(0x9D, IDENT_AT & 255, IDENT_AT >> 8);               // STA IDENT,X (ROM byte equals X: no bus conflict)
  op(0xAD, 0x00, 0x81, 0x85, 0x02);                      // LDA $8100 ; STA $02
  op(0xAD, 0xFF, 0xBF, 0x85, 0x05);                      // LDA $BFFF ; STA $05
  op(0xAD, 0x00, 0xC1, 0x85, 0x03);                      // LDA $C100 ; STA $03
  op(0x18, 0xA5, 0x04, 0x65, 0x02, 0x65, 0x05, 0x85, 0x04); // CLC ; LDA $04 ; ADC $02 ; ADC $05 ; STA $04
  op(0xA9, 0x3F, 0x8D, 0x06, 0x20, 0xA9, 0x00, 0x8D, 0x06, 0x20); // PPUADDR = $3F00
  op(0xA5, 0x04, 0x29, 0x3F, 0x8D, 0x07, 0x20);          // LDA $04 ; AND #$3F ; STA $2007 (backdrop)
  op(0xA9, 0x00, 0x8D, 0x05, 0x20, 0x8D, 0x05, 0x20);    // scroll 0,0
  op(0xA9, 0x1E, 0x8D, 0x01, 0x20);                      // rendering on
  op(0xE6, 0x00);                                        // INC $00
  op(0x4C, loop & 255, 0xC0 | (loop >> 8));              // JMP loop ($C000 + loop)
  if (c.length >= 0x100) throw new Error('synthetic code overlaps the marker area');
  return c;
}

function ines(prgBanks, chrBanks, mapper, prg, chr = new Uint8Array(0)) {
  const rom = new Uint8Array(16 + prg.length + chr.length);
  rom.set([0x4E, 0x45, 0x53, 0x1A, prgBanks, chrBanks, (mapper & 0x0F) << 4, mapper & 0xF0], 0);
  rom.set(prg, 16); rom.set(chr, 16 + prg.length);
  return rom;
}

export function buildUxrom({banks = 8, seed = 0, tweak = false} = {}) {
  const prg = new Uint8Array(banks * BANK_BYTES);
  for (let n = 0; n < banks - 1; n++) {
    const base = n * BANK_BYTES;
    for (let i = 0; i < BANK_BYTES; i++) prg[base + i] = (n * 37 + i * 7 + seed) & 255; // every bank differs
    prg[base + 0x100] = MARK + n + seed;
    prg[base + 0x3FFF] = END + n + seed;
  }
  const fixed = (banks - 1) * BANK_BYTES;
  prg.set(uxromCode(), fixed);
  prg[fixed + 0x100] = 0x3C + seed;
  for (let i = 0; i < 8; i++) { prg[fixed + 0x200 + i] = i; prg[fixed + 0x210 + i] = ORDER[i]; }
  prg.set([0x00, 0xC0, 0x00, 0xC0, 0x00, 0xC0], fixed + 0x3FFA);           // NMI, RESET, IRQ -> $C000
  if (tweak) prg[BANK_BYTES + 0x2000] ^= 0x5A;                             // one byte of bank 1: same behaviour
  return ines(banks, 0, 2, prg);
}

// Minimal boards for the other mappers. They are only constructed, never run, except NROM.
const OTHER = {0: {prg: 1, chr: 1}, 1: {prg: 8, chr: 1}, 3: {prg: 2, chr: 4}, 4: {prg: 8, chr: 1}, 7: {prg: 8, chr: 0}};
function buildOther(mapper) {
  const {prg: prgBanks, chr: chrBanks} = OTHER[mapper];
  const prg = new Uint8Array(prgBanks * BANK_BYTES);
  prg.set([0x78, 0xA9, 0x1E, 0x8D, 0x01, 0x20, 0xE6, 0x00, 0x4C, 0x06, 0xC0]); // SEI ; rendering on ; loop: INC $00 ; JMP loop
  prg.set([0x00, 0xC0, 0x00, 0xC0, 0x00, 0xC0], prg.length - 6);
  return ines(prgBanks, chrBanks, mapper, prg, new Uint8Array(chrBanks * 8192));
}

// ---------------------------------------------------------------------------------------------
// Harness.
// ---------------------------------------------------------------------------------------------
const cores = [];
const make = rom => { const core = createNesCore(Uint8Array.from(rom)); cores.push(core); return core; };
after(() => { for (const core of cores) { try { core.dispose(); } catch { /* best effort */ } } });

const sha = bytes => createHash('sha1').update(bytes).digest('hex');
function observe(core, result) {
  assert.ok(result.rgba instanceof Uint8ClampedArray && result.rgba.length === NES_WIDTH * NES_HEIGHT * 4, 'core.frame returned no full RGBA frame');
  return {frames: result.frames, pixels: sha(result.rgba),
    ram: Array.from(core.inspect(0, 8).ram).join(','), prg: sha(core.inspect(0x8000, 0x8000).ram)};
}
function step(core, count, out) {
  for (let i = 0; i < count; i++) { const r = core.frame(1, [], [], false); out.push(observe(core, r)); }
}
const ramOf = core => Array.from(core.inspect(0, 8).ram);
// SHA-1 of what $8000-$FFFF must hold for a given switchable bank: that bank's bytes read straight from
// the iNES image (16-byte header skipped), followed by the last (fixed) bank.
const expectedPrgView = (rom, bank) => {
  const banks = (rom.length - 16) / BANK_BYTES, at = n => 16 + n * BANK_BYTES;
  return sha(Buffer.concat([rom.subarray(at(bank), at(bank + 1)), rom.subarray(at(banks - 1), at(banks))]));
};
const byteAt = (core, address) => core.inspect(address, 1).ram[0];

let built = null;
function scenario() {
  if (built) { if (built.error) throw built.error; return built; }
  try {
    const rom = buildUxrom();
    const a = make(rom), b = make(rom), twin = make(rom), twin2 = make(rom);
    const traceA = [];
    // 1. Run A until bank CAPTURE_BANK is selected and its marker is in RAM (bounded).
    let seeking = true;
    for (let i = 0; i < SEEK_LIMIT && seeking; i++) {
      step(a, 1, traceA);
      const ram = ramOf(a);
      if (ram[1] === CAPTURE_BANK && ram[2] === MARK + CAPTURE_BANK) seeking = false;
    }
    assert.equal(seeking, false, `bank ${CAPTURE_BANK} was not selected within ${SEEK_LIMIT} frames`);
    const K = traceA.length;
    const captureView = {ram: ramOf(a), prg: traceA[K - 1].prg, window: byteAt(a, 0x8100), end: byteAt(a, 0xBFFF)};
    // 2. Capture twice (the capture must not change the live core), then keep running A.
    const rec = Object.freeze({...a.captureState()});
    const again = a.captureState();
    // 3. Diverge: run until another bank is selected (bounded).
    let diverging = true, diverged = 0;
    for (; diverged < DIVERGE_LIMIT && diverging; diverged++) {
      step(a, 1, traceA);
      if (ramOf(a)[1] !== CAPTURE_BANK) diverging = false;
    }
    assert.equal(diverging, false, `bank never left ${CAPTURE_BANK} within ${DIVERGE_LIMIT} frames`);
    const divergedView = {ram: ramOf(a), prg: traceA[traceA.length - 1].prg, window: byteAt(a, 0x8100)};
    // 4. Independent uninterrupted twins, run for the whole length.
    const twinTrace = [], twin2Trace = [];
    step(twin, K + POST, twinTrace); step(twin2, K + POST, twin2Trace);
    // 5. Restore into the diverged core, check before any frame runs, then run POST frames.
    const restored = a.restoreState(rec);
    const afterRestore = {frames: restored.frames, ram: ramOf(a), window: byteAt(a, 0x8100), end: byteAt(a, 0xBFFF),
      prg: sha(a.inspect(0x8000, 0x8000).ram), inspectFrames: a.inspect(0, 1).frames, recaptured: a.captureState().json};
    const traceA2 = []; step(a, POST, traceA2);
    // 6. Restore the same record again, same core, shorter run.
    a.restoreState(rec);
    const traceA3 = []; step(a, AGAIN, traceA3);
    // 7. Fresh independent core, which starts on bank 0, restored from the same record.
    const bootWindow = byteAt(b, 0x8100);
    const bRestored = b.restoreState(rec);
    const bAfter = {frames: bRestored.frames, ram: ramOf(b), window: byteAt(b, 0x8100), end: byteAt(b, 0xBFFF),
      prg: sha(b.inspect(0x8000, 0x8000).ram), recaptured: b.captureState().json};
    const traceB = []; step(b, POST, traceB);
    built = {rom, rec, again, K, captureView, divergedView, traceA, twinTrace, twin2Trace, afterRestore, traceA2, traceA3, bootWindow, bAfter, traceB};
  } catch (error) { built = {error}; throw error; }
  return built;
}

// ---------------------------------------------------------------------------------------------
// Tests.
// ---------------------------------------------------------------------------------------------
test('synthetic UxROM cartridges are valid iNES for mapper 2 and are distinct', () => {
  const variants = [buildUxrom(), buildUxrom({seed: 8}), buildUxrom({tweak: true}), buildUxrom({banks: 4})];
  for (const rom of variants) { validateNesROM(rom); assert.equal(inspectNesROM(rom).mapper, 2); }
  assert.equal(new Set(variants.map(sha)).size, variants.length);
  assert.equal(variants[0].length, 16 + 8 * BANK_BYTES);
});

test('the twin is a valid reference: two uninterrupted cores agree, and the ROM really switches banks', () => {
  const {twinTrace, twin2Trace, K} = scenario();
  assert.deepEqual(twin2Trace, twinTrace, 'two uninterrupted cores of one ROM disagree; the harness is not deterministic');
  const live = twinTrace.filter(t => t.ram.split(',')[0] !== '0');
  assert.ok(live.length >= twinTrace.length - 3, 'the program did not run once per frame');
  const banks = new Set(), markers = new Set();
  for (const t of live) {
    const ram = t.ram.split(',').map(Number);
    assert.equal(ram[2], MARK + ram[1], `frame ${t.frames}: $8100 does not hold the marker of selected bank ${ram[1]}`);
    assert.equal(ram[5], END + ram[1], `frame ${t.frames}: $BFFF does not hold the end marker of selected bank ${ram[1]}`);
    assert.equal(ram[3], 0x3C, 'fixed bank marker changed');
    banks.add(ram[1]); markers.add(ram[2]);
  }
  assert.ok(banks.size >= 6 && markers.size >= 6, `only ${banks.size} banks were observed in ${twinTrace.length} frames`);
  assert.ok(!banks.has(7), 'the fixed bank was selected as a switchable bank');
  assert.ok(new Set(twinTrace.map(t => t.prg)).size >= 6, 'the 32 KiB PRG view did not change across banks');
  assert.ok(new Set(twinTrace.map(t => t.pixels)).size >= 8, 'frames barely change, so the pixel comparison would be vacuous');
  assert.ok(K >= 1 && K <= SEEK_LIMIT);
});

test('captureState: record shape, mapper 2, frame count, no change to the live core', () => {
  const {rec, again, K, traceA, twinTrace} = scenario();
  assertKeySet(rec, RECORD_KEYS, 'UxROM record key set');
  assert.equal(rec.version, 1);
  assert.equal(rec.mapper, 2);
  assert.equal(rec.frames, K);
  assert.equal(typeof rec.json, 'string');
  assert.equal(again.json, rec.json, 'a second capture of an idle core differs');
  const meta = JSON.parse(rec.json).uxrom;
  assertKeySet(meta, META_KEYS, 'UxROM meta key set');
  assert.equal(meta.bank, CAPTURE_BANK);
  assert.equal(meta.banks, 8);
  assert.equal(meta.frames, K);
  // A kept running after two captures and stayed on the twin's path, so capture is read-only.
  assert.deepEqual(traceA, twinTrace.slice(0, traceA.length), 'capturing changed the live core');
});

test('before the restore the live core had moved to a different bank', () => {
  const {captureView, divergedView} = scenario();
  assert.equal(captureView.ram[1], CAPTURE_BANK);
  assert.equal(captureView.window, MARK + CAPTURE_BANK);
  assert.notEqual(divergedView.ram[1], CAPTURE_BANK);
  assert.notEqual(divergedView.window, captureView.window);
  assert.notEqual(divergedView.prg, captureView.prg);
});

test('restore (same core): selected bank and CPU RAM markers are back before any frame runs', () => {
  const {afterRestore, captureView, K, rec, rom} = scenario();
  assert.equal(afterRestore.frames, K);
  assert.equal(afterRestore.inspectFrames, K);
  assert.equal(afterRestore.window, MARK + CAPTURE_BANK, '$8100 is not the captured bank');
  assert.equal(afterRestore.end, END + CAPTURE_BANK, '$BFFF is not the captured bank');
  assert.deepEqual(afterRestore.ram, captureView.ram, 'CPU RAM differs from the captured moment');
  assert.equal(afterRestore.prg, captureView.prg, '$8000-$FFFF differs from the captured moment');
  assert.equal(afterRestore.prg, expectedPrgView(rom, CAPTURE_BANK), '$8000-$FFFF is not the real ROM bytes of the captured bank plus the fixed bank');
  assert.equal(afterRestore.recaptured, rec.json, 'capture after restore differs from the restored record');
});

test(`restore (same core): ${POST} frames equal an independent uninterrupted twin, frame by frame`, () => {
  const {traceA2, twinTrace, K} = scenario();
  assert.equal(traceA2.length, POST);
  assert.deepEqual(traceA2, twinTrace.slice(K, K + POST));
});

test(`restoring the same record twice works: ${AGAIN} frames equal the twin again`, () => {
  const {traceA3, twinTrace, K} = scenario();
  assert.deepEqual(traceA3, twinTrace.slice(K, K + AGAIN));
});

test('restore into a fresh core that booted on bank 0: bank, RAM and future frames equal the twin', () => {
  const {bootWindow, bAfter, captureView, traceB, twinTrace, K, rec, rom} = scenario();
  assert.equal(bootWindow, MARK + 0, 'a freshly booted core should have bank 0 selected');
  assert.equal(bAfter.frames, K);
  assert.equal(bAfter.window, MARK + CAPTURE_BANK);
  assert.equal(bAfter.end, END + CAPTURE_BANK);
  assert.deepEqual(bAfter.ram, captureView.ram);
  assert.equal(bAfter.prg, captureView.prg);
  assert.equal(bAfter.prg, expectedPrgView(rom, CAPTURE_BANK), 'fresh core $8000-$FFFF is not the real ROM bytes of the captured bank plus the fixed bank');
  assert.equal(bAfter.recaptured, rec.json);
  assert.deepEqual(traceB, twinTrace.slice(K, K + POST));
});

// ---- stale, foreign and tampered states ----------------------------------------------------

function rejectsCleanly(rom, bad, label) {
  const target = make(rom), control = make(rom), t = [], c = [];
  step(target, 3, t); step(control, 3, c);
  assert.throws(() => target.restoreState(bad), {message: /^NES /}, label);
  step(target, 2, t); step(control, 2, c);
  assert.deepEqual(t, c, `${label}: a rejected restore changed the live core`);
}
const withFields = (rec, patch) => Object.freeze({...rec, ...patch});
const rebuild = (rec, mutate) => {
  const parsed = JSON.parse(rec.json);
  mutate(parsed);
  return withFields(rec, {json: `{"uxrom":${JSON.stringify(parsed.uxrom)},"nes":${JSON.stringify(parsed.nes)}}`});
};

test('tampered outer record fields are rejected and the live core is untouched', () => {
  const {rom, rec} = scenario();
  const cases = {
    'version 2': withFields(rec, {version: 2}),
    'version as string': withFields(rec, {version: '1'}),
    'mapper 0': withFields(rec, {mapper: 0}),
    'mapper 7': withFields(rec, {mapper: 7}),
    'mapper as string': withFields(rec, {mapper: '2'}),
    'romLength + 1': withFields(rec, {romLength: rec.romLength + 1}),
    'romSum changed': withFields(rec, {romSum: (rec.romSum ^ 1) >>> 0}),
    'frames + 1 (outer only)': withFields(rec, {frames: rec.frames + 1}),
    'frames negative': withFields(rec, {frames: -1}),
    'frames fractional': withFields(rec, {frames: 1.5}),
    'frames not a number': withFields(rec, {frames: 'x'}),
    'json not a string': withFields(rec, {json: {}}),
    'json empty': withFields(rec, {json: ''}),
    'json truncated': withFields(rec, {json: rec.json.slice(0, -5)}),
    'json unterminated': withFields(rec, {json: '{'}),
    'null record': null,
    'undefined record': undefined,
    'string record': 'state',
  };
  for (const [label, bad] of Object.entries(cases)) rejectsCleanly(rom, bad, label);
});

test('tampered or non-canonical UxROM json is rejected and the live core is untouched', () => {
  const {rom, rec, K} = scenario();
  const cases = {
    'trailing space': withFields(rec, {json: `${rec.json} `}),
    'leading space': withFields(rec, {json: ` ${rec.json}`}),
    'extra top-level key': withFields(rec, {json: `${rec.json.slice(0, -1)},"x":1}`}),
    'extra meta key': rebuild(rec, p => { p.uxrom.extra = 1; }),
    'wrapper removed (raw NES json)': withFields(rec, {json: JSON.stringify(JSON.parse(rec.json).nes)}),
    'bank changed to another valid bank': rebuild(rec, p => { p.uxrom.bank = (p.uxrom.bank + 1) % 7; }),
    'bank equals the fixed bank': rebuild(rec, p => { p.uxrom.bank = 7; }),
    'bank out of range': rebuild(rec, p => { p.uxrom.bank = 8; }),
    'bank negative': rebuild(rec, p => { p.uxrom.bank = -1; }),
    'bank fractional': rebuild(rec, p => { p.uxrom.bank = 1.5; }),
    'bank as string': rebuild(rec, p => { p.uxrom.bank = String(p.uxrom.bank); }),
    'bank missing': rebuild(rec, p => { delete p.uxrom.bank; }),
    'bank count wrong': rebuild(rec, p => { p.uxrom.banks = 7; }),
    'cartridge checksum wrong': rebuild(rec, p => { p.uxrom.rom = (p.uxrom.rom ^ 1) >>> 0; }),
    'window checksum wrong': rebuild(rec, p => { p.uxrom.window = (p.uxrom.window ^ 1) >>> 0; }),
    'inner frames differ from outer frames': rebuild(rec, p => { p.uxrom.frames = K + 1; }),
    'nes section missing': withFields(rec, {json: `{"uxrom":${JSON.stringify(JSON.parse(rec.json).uxrom)}}`}),
    'uxrom section missing': withFields(rec, {json: `{"nes":${JSON.stringify(JSON.parse(rec.json).nes)}}`}),
    'nes section not an object': rebuild(rec, p => { p.nes = 5; }),
  };
  for (const [label, bad] of Object.entries(cases)) rejectsCleanly(rom, bad, label);
});

test('a state from a different cartridge is rejected: another seed, one changed byte, another size', () => {
  const {rom, rec} = scenario();
  const foreign = {'another seed (same length)': buildUxrom({seed: 8}), 'one byte of bank 1 changed': buildUxrom({tweak: true}), 'half the PRG size': buildUxrom({banks: 4})};
  for (const [label, other] of Object.entries(foreign)) {
    // The saved record into the foreign cartridge's core, and the foreign record into the saved cartridge's core.
    rejectsCleanly(other, rec, `record rejected by: ${label}`);
    const source = make(other), warm = [];
    step(source, 5, warm);
    const theirs = Object.freeze({...source.captureState()});
    assert.equal(theirs.mapper, 2, label);
    rejectsCleanly(rom, theirs, `foreign record rejected by the original cartridge: ${label}`);
    // Outer fields valid for this cartridge but the json is from the other one.
    rejectsCleanly(rom, withFields(rec, {frames: theirs.frames, json: theirs.json}), `json spliced from: ${label}`);
  }
});

test('an NROM record and a UxROM record never cross', () => {
  const {rom, rec} = scenario();
  const nromRom = buildOther(0), nrom = make(nromRom), warm = [];
  step(nrom, 5, warm);
  const nromRec = Object.freeze({...nrom.captureState()});
  assert.equal(nromRec.mapper, 0);
  rejectsCleanly(rom, nromRec, 'NROM record into UxROM core');
  rejectsCleanly(nromRom, rec, 'UxROM record into NROM core');
});

test('after Dispose the core refuses capture and restore', () => {
  const {rom, rec} = scenario();
  const core = createNesCore(Uint8Array.from(rom));
  core.dispose();
  assert.throws(() => core.captureState(), /disposed/);
  assert.throws(() => core.restoreState(rec), /disposed/);
});

// ---- scope: nothing else was enabled --------------------------------------------------------

test('UxROM debugger and sprite observation stay disabled (NROM-only)', () => {
  const core = make(buildUxrom());
  assert.equal(core.playStateSupported, true);
  assert.equal(core.debugSupported, false);
  step(core, 2, []);
  assert.throws(() => core.debug('inspect', 0), /Unsupported NES debug request/);
  assert.throws(() => core.frame(1, [0x8000], [], false), RangeError);
  assert.throws(() => core.readSpriteOam(), /NROM only/);
});

test('mappers 1, 3, 4 and 7 remain refused for capture and restore', () => {
  const {rec} = scenario();
  for (const mapper of [1, 3, 4, 7]) {
    const rom = buildOther(mapper);
    validateNesROM(rom);
    assert.equal(inspectNesROM(rom).mapper, mapper);
    const core = make(rom);
    assert.equal(core.playStateSupported, false, `mapper ${mapper}`);
    assert.throws(() => core.captureState(), {message: /NROM and UxROM/}, `mapper ${mapper} capture`);
    assert.throws(() => core.restoreState(rec), {message: /NROM and UxROM/}, `mapper ${mapper} restore of a UxROM record`);
    assert.throws(() => core.restoreState({...rec, mapper}), {message: /NROM and UxROM/}, `mapper ${mapper} restore of a relabelled record`);
  }
});

test('NROM play state is unchanged: same record shape, plain NES json, exact twin match', () => {
  const rom = buildOther(0), a = make(rom), twin = make(rom), ta = [], tt = [];
  step(a, 5, ta);
  assert.equal(a.playStateSupported, true);
  assert.equal(a.debugSupported, true);
  const rec = Object.freeze({...a.captureState()});
  assertKeySet(rec, RECORD_KEYS, 'NROM record key set');
  assert.equal(rec.mapper, 0);
  assert.equal(Object.hasOwn(JSON.parse(rec.json), 'uxrom'), false, 'NROM json gained a UxROM wrapper');
  step(a, 7, ta);
  assert.equal(a.restoreState(rec).frames, 5);
  const resumed = []; step(a, 20, resumed);
  step(twin, 25, tt);
  assert.deepEqual(resumed, tt.slice(5, 25));
});
