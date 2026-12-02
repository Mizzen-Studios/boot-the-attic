// Pure validation tests for the DOS dos-banner measured startup feedback in Guided Learning.
// Readings here are deterministic fixtures standing in for adapter observations. They are not output
// of the real NASM + v86 + FreeDOS run: that genuine measurement is covered by dos-learning-banner.test.mjs,
// and any live-browser display is separate acceptance. These tests never start an emulator, worker or DOM.
// The fixture banner strings are deliberately unrelated to the lesson's example text or any measured run,
// so a passing test cannot come from reading the source or from a value hardcoded in the implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {LEARNING_LESSONS} from '../src/learning-catalog.mjs';
import {
  DOS_BANNER_LESSON, DOS_BANNER_ORIGIN, DOS_BANNER_MAX_FRAMES,
  dosBannerStartupOwner, validDosBannerReading, dosBannerChangeText, dosBannerText, dosBannerPanels,
  measuredDosBanners, dosBannerReadingFrom, dosBannerSlot, acceptDosBannerSample,
  holdDosBannerSample, settleDosBannerSample, dosBannerReadingsEnded, dosBannerPendingEnded,
  measuredAtari2600Positions, measuredNesPositions, measuredSpectrumAttributes, measuredPositions,
  validAtari2600Reading, validNesReading, validSpectrumReading,
  atari2600PositionText, nesPositionText, rawPositionText,
} from '../src/learning-workbench.mjs';

const read = path => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const has = (text, fragment) => assert.ok(text.includes(fragment), `missing: ${fragment}`);
const lessonOf = id => LEARNING_LESSONS.find(item => item.id === id);
const dos = lessonOf(DOS_BANNER_LESSON);
const LESSON = 'dos-banner';
const FILE = 'lesson-dos-banner--0123456789abcdef0123456789abcdef';
const ORIGINAL_HASH = 'a'.repeat(64), EDITED_HASH = 'b'.repeat(64);
const ORIGINAL_SOURCE = 'c'.repeat(64), EDITED_SOURCE = 'd'.repeat(64);
// Banner fixtures are arbitrary ASCII strings, deliberately unrelated to the lesson's example text.
// Using them in a test does not imply they come from any real DOS run.
const ORIGINAL_BANNER = 'HELLO WORLD FIXTURE PROGRAM';
const EDITED_BANNER = 'CHANGED FIXTURE PROGRAM';
const ORIGINAL_SCREEN = ORIGINAL_BANNER + '\nmore screen text\nAND A THIRD LINE';
const EDITED_SCREEN = EDITED_BANNER + '\nother screen text';

const reading = (over = {}) => ({
  lessonId: LESSON, fileId: FILE, epoch: 5, binarySha256: ORIGINAL_HASH, sourceSha256: ORIGINAL_SOURCE,
  banner: ORIGINAL_BANNER, frames: 3, origin: DOS_BANNER_ORIGIN, ...over,
});
const editedReading = (over = {}) => reading({
  epoch: 6, binarySha256: EDITED_HASH, sourceSha256: EDITED_SOURCE, banner: EDITED_BANNER, ...over,
});
const scope = {
  lesson: dos, fileId: FILE, originalHash: ORIGINAL_HASH, editedHash: EDITED_HASH,
  originalSourceHash: ORIGINAL_SOURCE, editedSourceHash: EDITED_SOURCE, currentEdited: true,
};
const none = {original: null, edited: null};
const NOT_MEASURED = 'banner not measured. No valid VGA text reading arrived for this exact build.';
const MEASURED_NOTE = 'Read from the guest VGA text screen of the running DOS PC, not from the source text.';
const ORIGINAL_LINE = `Original run: banner "${ORIGINAL_BANNER}"`;
const EDITED_LINE = `Changed run: banner "${EDITED_BANNER}"`;
const CHANGE_LINE = `Banner changed: "${ORIGINAL_BANNER}" → "${EDITED_BANNER}"`;

test('the lesson is the single DOS banner lesson, tied to the example by text only', () => {
  assert.equal(DOS_BANNER_LESSON, 'dos-banner');
  assert.ok(dos);
  assert.equal(dos.machineId, 'dos');
  assert.equal(dos.sample, 'KEYPROOF.asm');
  assert.equal(dosBannerStartupOwner(LESSON, FILE, 7), `learning:${LESSON}:${FILE}:7`);
  assert.ok(dosBannerStartupOwner(LESSON, FILE, 999).length <= 120);
  // The lesson's from string must appear in the example file. The test does not reproduce its value.
  const example = read('../src/programs/dos/KEYPROOF.asm');
  assert.ok(example.includes(dos.from), `example must contain the lesson's from string`);
  // The origin constant matches the DOS adapter's report tag, verified here rather than assumed.
  assert.equal(DOS_BANNER_ORIGIN, 'v86-vga-text');
  // DOS_BANNER_MAX_FRAMES must equal browser-dos.js's report window (kept equal by that file's own test).
  assert.equal(typeof DOS_BANNER_MAX_FRAMES, 'number');
  assert.ok(DOS_BANNER_MAX_FRAMES > 0 && DOS_BANNER_MAX_FRAMES <= 300);
});

test('readings need a valid ASCII banner line, the right origin, frames 0–max and a non-negative epoch', () => {
  assert.equal(validDosBannerReading(reading()), true);
  assert.equal(validDosBannerReading(editedReading()), true);
  // frames 0 is valid: the banner may arrive before the first painted frame (synchronous early report).
  assert.equal(validDosBannerReading(reading({frames: 0})), true, 'frames 0 is a valid early banner');
  assert.equal(validDosBannerReading(reading({frames: DOS_BANNER_MAX_FRAMES})), true);
  assert.equal(validDosBannerReading(reading({epoch: 0})), true);
  // A banner line may contain spaces, digits and punctuation as long as one non-space char exists.
  assert.equal(validDosBannerReading(reading({banner: 'A'})), true, 'single char banner');
  assert.equal(validDosBannerReading(reading({banner: ' A '})), true, 'leading and trailing spaces');
  assert.equal(validDosBannerReading(reading({banner: 'MY PROGRAM / VERSION 1.0'})), true);
  assert.equal(validDosBannerReading(reading({banner: '~'.repeat(79)})), true, '79 printable chars');
  for (const bad of [
    null, undefined, {},
    reading({banner: ''}), reading({banner: '   '}),                         // no non-space char
    reading({banner: 'A'.repeat(80)}),                                       // too long
    reading({banner: '\x00TEST'}), reading({banner: 'TEST\x1f'}),            // non-printable char
    reading({banner: 'TEST\x7f'}),                                           // DEL
    reading({banner: null}), reading({banner: 42}),
    reading({origin: 'other'}), reading({origin: undefined}),
    reading({frames: -1}), reading({frames: DOS_BANNER_MAX_FRAMES + 1}),
    reading({frames: 1.5}), reading({frames: undefined}),
    reading({epoch: -1}), reading({epoch: 0.5}),
  ])
    assert.equal(validDosBannerReading(bad), false, JSON.stringify(bad));
});

test('measured text comes from the reading: not from the lesson text, a banner constant or a fixed result', () => {
  const seen = measuredDosBanners({...scope, readings: {original: reading(), edited: editedReading()}});
  assert.equal(seen.original.banner, ORIGINAL_BANNER);
  assert.equal(seen.edited.banner, EDITED_BANNER);
  const text = dosBannerText(seen);
  assert.equal(text, [ORIGINAL_LINE, EDITED_LINE, CHANGE_LINE, MEASURED_NOTE].join('\n'));
  // The text shows banners from readings, never the lesson's own from/to strings.
  assert.doesNotMatch(text, /SECOND LIFE|MY FIRST|BROWSER-BUILT DOS/i);
  // Other banners produce different text; the function does not cache or hardcode.
  assert.equal(dosBannerChangeText(reading({banner: 'FOO'}), reading({banner: 'BAR'})),
    'Banner changed: "FOO" → "BAR"');
  assert.equal(dosBannerChangeText(reading({banner: 'SAME'}), reading({epoch: 9, banner: 'SAME'})),
    'Banner unchanged: "SAME" in both runs.');
  assert.match(dosBannerText({original: reading({banner: 'ALPHA'}), edited: editedReading({banner: 'BETA'})}),
    /Banner changed: "ALPHA" → "BETA"/);
});

test('the implementation holds no banner text and never reads the lesson or example constants', () => {
  const source = read('../src/learning-workbench.mjs');
  const start = source.indexOf('// ---- Guided DOS startup banner');
  const end = source.indexOf('/** Native lesson controls');
  assert.ok(start > 0 && end > start);
  const code = source.slice(start, end).split('\n')
    .filter(line => !line.trim().startsWith('//')).join('\n');
  // No literal from/to example text, example filename, register address or lesson answer.
  assert.doesNotMatch(code, /SECOND LIFE|MY FIRST|BROWSER-BUILT DOS|KEYPROOF|lesson\.(from|to|sample)\b/i);
  // No timer, no prediction, no fabricated banner.
  assert.doesNotMatch(code, /setTimeout|setInterval|prediction|fabricat/i);
  // The measured note says VGA text screen, not a register or colour name.
  assert.doesNotMatch(code, /\$21h|\bINT 21\b|\bregister\b|\bcolou?r\b/i);
});

test('display text shows one run alone, both runs with change, or nothing', () => {
  assert.equal(dosBannerText(), '');
  assert.equal(dosBannerText({original: null, edited: null}), '');
  assert.deepEqual(dosBannerText({original: reading()}).split('\n'), [ORIGINAL_LINE, MEASURED_NOTE]);
  const editedOnly = dosBannerText({edited: editedReading()}).split('\n');
  assert.equal(editedOnly[0], EDITED_LINE);
  assert.ok(!editedOnly.some(line => /^Banner (changed|unchanged)/.test(line)),
    'no comparison without an original reading');
  // Invalid readings are never displayed.
  assert.equal(dosBannerText({original: reading({banner: ''}), edited: editedReading({frames: -1})}), '');
});

test('a completed run with no valid reading is shown as not measured, never as a banner text', () => {
  const text = dosBannerText({originalRan: true});
  assert.equal(text, `Original run: ${NOT_MEASURED}`);
  assert.doesNotMatch(text, /Banner (changed|unchanged)|guest VGA/);
  const mixed = dosBannerText({original: reading(), originalRan: true, editedRan: true}).split('\n');
  assert.equal(mixed[0], ORIGINAL_LINE);
  assert.equal(mixed[1], `Changed run: ${NOT_MEASURED}`);
  assert.ok(!mixed.some(line => /^Banner (changed|unchanged)/.test(line)),
    'an unmeasured changed run gets no comparison');
  // An invalid reading counts as no reading.
  assert.equal(dosBannerText({original: reading({banner: ''}), originalRan: true}),
    `Original run: ${NOT_MEASURED}`);
  // Nothing ran: nothing is claimed.
  assert.equal(dosBannerText({originalRan: false, editedRan: false}), '');
});

test('layout gates: the Rebuild ancestor is shown exactly when its result has text, in Run and Rebuild', () => {
  const hiddenAll = dosBannerPanels();
  assert.deepEqual([hiddenAll.run.hidden, hiddenAll.rebuild.hidden, hiddenAll.startup.hidden],
    [true, true, true]);
  const original = dosBannerPanels({original: reading()});
  assert.equal(original.run.hidden, false);
  assert.equal(original.rebuild.hidden, false);
  assert.equal(original.startup.hidden, false,
    '#learningStartup4 must be visible, not only its details child');
  assert.doesNotMatch(original.rebuild.text, /Banner changed/);
  const both = dosBannerPanels({original: reading(), edited: editedReading(), originalRan: true, editedRan: true});
  assert.equal(both.startup.hidden, false);
  assert.match(both.rebuild.text, /Banner changed:/);
  // The Run box shows the original run only: never the changed run or the comparison.
  assert.doesNotMatch(both.run.text, /Changed run|Banner changed/);
  assert.match(both.run.text, new RegExp(`^Original run: banner "${ORIGINAL_BANNER.replace(/[()[\]{}*+?.,\\^$|#]/g,'\\$&')}"`));
  // A "not measured" run is still a visible result.
  const unmeasured = dosBannerPanels({originalRan: true});
  assert.equal(unmeasured.run.text, `Original run: ${NOT_MEASURED}`);
  assert.equal(unmeasured.startup.hidden, false);
  // A changed reading alone: Run stays hidden, Rebuild and ancestor show it, no comparison.
  const onlyEdited = dosBannerPanels({edited: editedReading()});
  assert.equal(onlyEdited.run.hidden, true);
  assert.equal(onlyEdited.startup.hidden, false);
  assert.doesNotMatch(onlyEdited.rebuild.text, /Banner changed/);
  // Invariant over every combination: ancestor and Rebuild follow the Rebuild text.
  for (const o of [null, reading(), reading({banner: ''})]) {
    for (const e of [null, editedReading(), editedReading({frames: -1})]) {
      for (const oRan of [false, true]) {
        for (const eRan of [false, true]) {
          const panels = dosBannerPanels({original: o, edited: e, originalRan: oRan, editedRan: eRan});
          assert.equal(panels.startup.hidden, !panels.rebuild.text, JSON.stringify({o, e, oRan, eRan}));
          assert.equal(panels.rebuild.hidden, !panels.rebuild.text);
          assert.equal(panels.run.hidden, !panels.run.text);
          // A comparison requires two valid readings.
          assert.equal(/Banner (changed|unchanged)/.test(panels.rebuild.text),
            validDosBannerReading(o) && validDosBannerReading(e));
        }
      }
    }
  }
});

test('true machine and lesson: only dos-banner on DOS accepts readings', () => {
  const readings = {original: reading(), edited: editedReading()};
  const accepted = LEARNING_LESSONS.filter(item => {
    const seen = measuredDosBanners({...scope, lesson: item, readings});
    return seen.original || seen.edited;
  }).map(item => item.id);
  assert.deepEqual(accepted, [LESSON]);
  assert.deepEqual(measuredDosBanners({...scope, lesson: {...dos, machineId: 'c64'}, readings}), none);
  assert.deepEqual(measuredDosBanners({...scope, lesson: {...dos, machineId: 'nes'}, readings}), none);
  assert.deepEqual(measuredDosBanners({...scope, lesson: {...dos, id: 'dos-other'}, readings}), none);
  assert.deepEqual(measuredDosBanners({...scope, lesson: null, readings}), none);
  assert.deepEqual(measuredDosBanners({...scope, wrongMachine: true, readings}), none);
});

test('original and changed truth: each reading needs its own file, bytes, source digest and edit currency', () => {
  const original = reading(), edited = editedReading();
  const call = over => measuredDosBanners({...scope, readings: {original, edited}, ...over});
  assert.deepEqual([!!call().original, !!call().edited], [true, true]);
  // The edit changed again after the run: the changed reading goes, the original stays.
  assert.deepEqual([!!call({currentEdited: false}).original, !!call({currentEdited: false}).edited], [true, false]);
  // Rebuilt bytes or a different source digest: the old readings no longer apply.
  assert.deepEqual([!!call({originalHash: 'e'.repeat(64)}).original, !!call({originalHash: 'e'.repeat(64)}).edited],
    [false, true]);
  assert.equal(call({originalSourceHash: 'e'.repeat(64)}).original, null);
  assert.equal(call({editedHash: 'e'.repeat(64)}).edited, null);
  assert.equal(call({editedSourceHash: 'e'.repeat(64)}).edited, null);
  // The changed run must always prove its source digest. The original may lack a recorded one.
  assert.equal(call({editedSourceHash: undefined}).edited, null);
  assert.ok(call({originalSourceHash: undefined}).original);
  assert.equal(call({readings: {original: reading({sourceSha256: ''}), edited: null}}).original, null);
  // Identical bytes in both roles: no changed run exists.
  assert.equal(call({editedHash: ORIGINAL_HASH, readings: {original, edited: reading()}}).edited, null);
  // Another file or lesson never borrows a reading. Missing identity fails closed.
  assert.deepEqual(call({fileId: 'lesson-dos-banner--ffffffffffffffffffffffffffffffff'}), none);
  assert.deepEqual(call({readings: {original: reading({fileId: 'other'}), edited: null}}), none);
  assert.deepEqual(call({readings: {original: reading({lessonId: 'dos-other'}), edited: null}}), none);
  assert.deepEqual(call({fileId: ''}), none);
  assert.deepEqual(call({originalHash: '', editedHash: ''}), none);
  assert.deepEqual(call({readings: null}), none);
  // Roles are not interchangeable: a changed-build reading in the original slot is rejected by hash.
  assert.equal(call({readings: {original: edited, edited: null}}).original, null);
  assert.equal(call({readings: {original: null, edited: original}}).edited, null);
});

// ---- dosBannerReadingFrom and dosBannerSlot tests ----
// These are the two novel exports DOS adds: identity+screen→reading and reading→slot, split from the
// single acceptXxxSample function used by all other machines.

const buildOf = (over = {}) => ({
  kind: 'compiled', lessonId: LESSON, fileId: FILE,
  binarySha256: ORIGINAL_HASH, sourceSha256: ORIGINAL_SOURCE, ...over,
});
const progressOf = (over = {}) => ({
  lesson: dos, wrongMachine: false,
  original: {binarySha256: ORIGINAL_HASH, sourceSha256: ORIGINAL_SOURCE},
  edited: {binarySha256: EDITED_HASH, sourceSha256: EDITED_SOURCE},
  currentEdited: true, ...over,
});
const eventOf = (build, over = {}) => {
  const epoch = over.epoch ?? 5;
  return {
    machineId: 'dos', lessonId: LESSON, fileId: FILE, epoch, build,
    owner: dosBannerStartupOwner(LESSON, FILE, epoch),
    banner: ORIGINAL_BANNER, screen: ORIGINAL_SCREEN,
    frames: 3, origin: DOS_BANNER_ORIGIN, ...over,
  };
};
const accept = (over = {}, eventOver = {}, buildOver = {}) => {
  const build = buildOf(buildOver);
  return acceptDosBannerSample({
    progress: progressOf(), link: {id: FILE}, event: eventOf(build, eventOver),
    pinnedBuild: build, latestEpoch: eventOver.epoch ?? 5, held: none, ...over,
  });
};

test('dosBannerReadingFrom validates identity, build.kind compiled, and screen-first-row equals banner', () => {
  const build = buildOf();
  const baseScope = {progress: progressOf(), link: {id: FILE}, missing: false, pinnedBuild: build, latestEpoch: undefined};
  const event = eventOf(build);
  // A fully valid event produces a frozen reading with no slot information.
  const result = dosBannerReadingFrom({...baseScope, event});
  assert.ok(result);
  assert.ok(Object.isFrozen(result));
  assert.equal(result.banner, ORIGINAL_BANNER);
  assert.equal(result.binarySha256, ORIGINAL_HASH);
  assert.equal(result.origin, DOS_BANNER_ORIGIN);
  // frames 0 passes: the banner may arrive synchronously before the first painted frame.
  assert.ok(dosBannerReadingFrom({...baseScope, event: eventOf(build, {frames: 0})}),
    'frames 0 must be accepted by readingFrom');
  // build.kind must be compiled: native imports, demos and debug runs are excluded.
  assert.equal(dosBannerReadingFrom({...baseScope, event: eventOf(buildOf({kind: 'imported'}))}), null,
    'imported build must be refused');
  assert.equal(dosBannerReadingFrom({...baseScope, event: eventOf(buildOf({kind: 'demo'}))}), null,
    'demo build must be refused');
  assert.equal(dosBannerReadingFrom({...baseScope, event: eventOf(buildOf({kind: undefined}))}), null);
  // Screen must exist and its first row must be the banner.
  assert.equal(dosBannerReadingFrom({...baseScope, event: {...event, screen: undefined}}), null,
    'missing screen must be refused');
  assert.equal(dosBannerReadingFrom({...baseScope, event: {...event, screen: 'DIFFERENT ROW\n' + ORIGINAL_BANNER}}), null,
    'screen first row must equal banner');
  assert.equal(dosBannerReadingFrom({...baseScope, event: {...event, screen: ''}}), null,
    'empty screen must be refused because first row does not equal non-empty banner');
  // screen too long.
  assert.equal(dosBannerReadingFrom({...baseScope, event: {...event, screen: ORIGINAL_BANNER + '\n' + 'x'.repeat(4096)}}), null,
    'screen exceeding max length refused');
  // too many rows (>50).
  const manyRows = ORIGINAL_BANNER + ('\nrow').repeat(51);
  assert.equal(dosBannerReadingFrom({...baseScope, event: {...event, screen: manyRows}}), null,
    'screen with more than 50 rows refused');
  // Owner mismatch.
  assert.equal(dosBannerReadingFrom({...baseScope, event: {...event, owner: 'wrong'}}), null);
  // pinnedBuild mismatch.
  assert.equal(dosBannerReadingFrom({...baseScope, pinnedBuild: buildOf(), event}), null,
    'different build identity must not match even with equal fields');
  // A superseded run is refused.
  assert.equal(dosBannerReadingFrom({...baseScope, latestEpoch: 10, event}), null,
    'epoch older than latestEpoch refused');
  assert.ok(dosBannerReadingFrom({...baseScope, latestEpoch: 5, event}),
    'same epoch as latestEpoch accepted');
});

test('dosBannerSlot classifies a reading into original or edited, or returns null when ambiguous or stale', () => {
  const r = reading();
  // Original build.
  assert.equal(dosBannerSlot({progress: progressOf(), reading: r, held: none}), 'original');
  // Edited build.
  const e = editedReading();
  assert.equal(dosBannerSlot({progress: progressOf(), reading: e, held: none}), 'edited');
  // Not current edited: edited slot returns null.
  assert.equal(dosBannerSlot({progress: progressOf({currentEdited: false}), reading: e, held: none}), null);
  // Ambiguous bytes: same hash in both roles.
  const prog = progressOf({edited: {binarySha256: ORIGINAL_HASH, sourceSha256: ORIGINAL_SOURCE}});
  assert.equal(dosBannerSlot({progress: prog, reading: r, held: none}), null);
  // Model has no evidence yet: null.
  assert.equal(dosBannerSlot({progress: progressOf({original: null, edited: null}), reading: r, held: none}), null);
  // A prior reading in the same slot with a newer epoch blocks replacement.
  assert.equal(dosBannerSlot({progress: progressOf(), reading: r,
    held: {original: reading({epoch: 10}), edited: null}}), null, 'newer held blocks replacement');
  // A prior reading in the same slot with the same epoch and same hash is a duplicate.
  assert.equal(dosBannerSlot({progress: progressOf(), reading: r,
    held: {original: reading({epoch: 5}), edited: null}}), null, 'duplicate epoch/hash not re-recorded');
  // A prior reading with an older epoch is replaced.
  assert.equal(dosBannerSlot({progress: progressOf(), reading: r,
    held: {original: reading({epoch: 2}), edited: null}}), 'original', 'older held is refreshed');
  // null/missing inputs.
  assert.equal(dosBannerSlot({progress: null, reading: r, held: none}), null);
  assert.equal(dosBannerSlot({progress: progressOf(), reading: null, held: none}), null);
});

test('an original-run event becomes the original reading with the exact scope recorded', () => {
  const result = accept();
  assert.equal(result.slot, 'original');
  assert.deepEqual({...result.reading}, {
    lessonId: LESSON, fileId: FILE, epoch: 5, binarySha256: ORIGINAL_HASH, sourceSha256: ORIGINAL_SOURCE,
    banner: ORIGINAL_BANNER, frames: 3, origin: DOS_BANNER_ORIGIN,
  });
  assert.ok(Object.isFrozen(result.reading));
  // The stored banner is whatever the event reported.
  assert.equal(accept({}, {banner: 'ALT BANNER', screen: 'ALT BANNER\nmore'}).reading.banner, 'ALT BANNER');
  // frames 0 is preserved for an early synchronous report.
  assert.equal(accept({}, {frames: 0, screen: ORIGINAL_BANNER + '\n'}).reading.frames, 0,
    'frames 0 preserved for early synchronous banner');
});

test('a changed-run event becomes the edited reading only for the current edited source', () => {
  const edited = {binarySha256: EDITED_HASH, sourceSha256: EDITED_SOURCE};
  const result = accept({}, {epoch: 6, banner: EDITED_BANNER, screen: EDITED_SCREEN}, edited);
  assert.equal(result.slot, 'edited');
  assert.equal(result.reading.banner, EDITED_BANNER);
  assert.equal(result.reading.epoch, 6);
  // Late source edit: the model says the edited build is no longer current.
  assert.equal(accept({progress: progressOf({currentEdited: false})}, {epoch: 6}, edited), null);
  // A different source digest in the model: nothing matches.
  assert.equal(accept({progress: progressOf({edited: {binarySha256: EDITED_HASH, sourceSha256: 'e'.repeat(64)}})},
    {epoch: 6}, edited), null);
  // No evidence for the build.
  assert.equal(accept({progress: progressOf({original: null, edited: null})}), null);
  // An unrelated build (bytes the model never recorded) is never measured.
  assert.equal(accept({}, {}, {binarySha256: '9'.repeat(64), sourceSha256: '8'.repeat(64)}), null);
});

test('machine, lesson, file, owner, build.kind and build identity switches reject the event', () => {
  assert.equal(accept({progress: progressOf({wrongMachine: true})}), null);
  assert.equal(accept({link: null}), null);
  assert.equal(accept({link: {id: ''}}), null);
  assert.equal(accept({link: {id: 'lesson-dos-banner--ffffffffffffffffffffffffffffffff'}}), null);
  assert.equal(accept({missing: true}), null);
  for (const machineId of ['nes', 'spectrum', 'atari2600', 'atari', 'gameboy', 'c64', undefined])
    assert.equal(accept({}, {machineId}), null, String(machineId));
  assert.equal(accept({}, {lessonId: 'dos-other'}), null);
  assert.equal(accept({}, {fileId: 'other'}), null);
  assert.equal(accept({}, {owner: dosBannerStartupOwner(LESSON, FILE, 2)}), null);
  assert.equal(accept({}, {owner: undefined}), null);
  // build.kind must be compiled.
  assert.equal(accept({}, {}, {kind: 'imported'}), null, 'imported build refused');
  assert.equal(accept({}, {}, {kind: 'demo'}), null, 'demo build refused');
  assert.equal(accept({}, {}, {kind: 'prebuilt'}), null, 'prebuilt build refused');
  // The pinned build must be the exact same build object in the event, not an equal copy.
  assert.equal(accept({pinnedBuild: buildOf()}), null, 'different build object identity');
  assert.equal(accept({pinnedBuild: undefined}), null);
  // Screen first row must equal banner.
  assert.equal(accept({}, {screen: 'DIFFERENT\n' + ORIGINAL_BANNER}), null, 'screen first row mismatch');
  assert.equal(accept({}, {screen: undefined}), null, 'missing screen');
  // Every other catalog lesson is refused, even with otherwise matching identity.
  for (const item of LEARNING_LESSONS.filter(value => value.id !== LESSON)) {
    const build = buildOf({lessonId: item.id});
    assert.equal(acceptDosBannerSample({
      progress: progressOf({lesson: item}), link: {id: FILE},
      event: {...eventOf(build), lessonId: item.id, owner: dosBannerStartupOwner(item.id, FILE, 5)},
      pinnedBuild: build, held: none,
    }), null, item.id);
  }
});

test('late or superseded runs are rejected and never replace a newer reading', () => {
  // A newer run of this file has started: this event belongs to an older one.
  assert.equal(accept({latestEpoch: 6}), null);
  assert.ok(accept({latestEpoch: 5}));
  assert.ok(accept({latestEpoch: undefined}));
  // A newer reading of the same slot stays; an older observation cannot replace it.
  assert.equal(accept({held: {original: reading({epoch: 10}), edited: null}, latestEpoch: undefined}), null);
  assert.equal(accept({held: {original: reading({epoch: 5}), edited: null}}), null);
  // A new run of the same bytes (later epoch, same latestEpoch) refreshes the slot.
  assert.equal(accept({held: {original: reading({epoch: 2}), edited: null}}).reading.epoch, 5);
  // Invalid epochs are always refused.
  assert.equal(accept({}, {epoch: -1, owner: dosBannerStartupOwner(LESSON, FILE, -1)}), null);
  assert.equal(accept({}, {epoch: 1.5, owner: dosBannerStartupOwner(LESSON, FILE, 1.5)}), null);
  assert.equal(accept({event: null}), null);
});

test('a rejected or malformed event leaves the run unmeasured, with no false measurement', () => {
  for (const bad of [
    {banner: ''}, {banner: '   '}, {banner: 'A'.repeat(80)}, {banner: null},
    {frames: -1}, {frames: DOS_BANNER_MAX_FRAMES + 1}, {origin: 'other'},
    {screen: undefined}, {screen: 'DIFFERENT ROW\n' + ORIGINAL_BANNER},
  ])
    assert.equal(accept({}, bad), null, JSON.stringify(bad));
  // With no reading recorded, a finished run says "not measured" and gives no banner text.
  const seen = measuredDosBanners({...scope, readings: {original: null, edited: null}});
  assert.deepEqual(seen, none);
  assert.equal(dosBannerText({...seen, originalRan: true}), `Original run: ${NOT_MEASURED}`);
  const panels = dosBannerPanels({...seen, originalRan: true, editedRan: true});
  assert.equal(panels.startup.hidden, false);
  assert.doesNotMatch(panels.rebuild.text, /Banner (changed|unchanged)/);
});

test('a report buffered before model ownership is settled exactly once when the model records the build', () => {
  // Phase 1: build is pinned (the host called observe("started", ...)) but the model has not yet
  // classified it as original or edited. The event passes all identity and screen checks.
  const build = buildOf();
  const baseScope = {
    progress: progressOf({original: null, edited: null, currentEdited: false}),
    link: {id: FILE}, missing: false, pinnedBuild: build, latestEpoch: undefined,
  };
  const event = eventOf(build, {frames: 0}); // frames 0: synchronous early report
  // holdDosBannerSample: event passes dosBannerReadingFrom (identity+screen), returns pending.
  const pending = holdDosBannerSample({...baseScope, pending: null, event});
  assert.ok(pending, 'valid event must be held as pending');
  assert.equal(pending.banner, ORIGINAL_BANNER);
  assert.ok(Object.isFrozen(pending));
  // The pending object is a snapshot of the event fields needed for classification.
  assert.equal(pending.epoch, 5);
  assert.equal(pending.build, build, 'pending retains exact build reference for later slot check');
  // settleDosBannerSample: classification fails while model has no evidence; pending is kept.
  const settled1 = settleDosBannerSample({...baseScope, pending, held: none});
  assert.equal(settled1.accepted, null, 'must stay pending until model records the build');
  assert.equal(settled1.pending, pending, 'pending must not be dropped while unclassified');
  // Phase 2: model records the original build. Classification now succeeds.
  const withOriginal = {
    ...baseScope,
    progress: progressOf({original: {binarySha256: ORIGINAL_HASH, sourceSha256: ORIGINAL_SOURCE},
      edited: null, currentEdited: false}),
  };
  const settled2 = settleDosBannerSample({...withOriginal, pending, held: none});
  assert.ok(settled2.accepted, 'must be accepted once original build is recorded');
  assert.equal(settled2.accepted.slot, 'original');
  assert.equal(settled2.accepted.reading.banner, ORIGINAL_BANNER);
  assert.equal(settled2.accepted.reading.frames, 0, 'frames 0 preserved through the buffered path');
  assert.equal(settled2.pending, null, 'pending must be cleared on acceptance');
  // Phase 3: the caller sets dosPending = settled2.pending = null, so it cannot classify twice.
  // Passing the already-consumed pending again would succeed again: the "once" constraint is maintained
  // by the caller, not the pure function. Verify the caller pattern holds in workbench.mjs.
  const settled3 = settleDosBannerSample({...withOriginal, pending: null, held: none});
  assert.equal(settled3.accepted, null, 'null pending always returns nothing');
  assert.equal(settled3.pending, null);
});

test('a newer pending report replaces an older one; a stale latestEpoch drops it', () => {
  const build = buildOf();
  const baseScope = {progress: progressOf(), link: {id: FILE}, missing: false, pinnedBuild: build, latestEpoch: undefined};
  const event5 = eventOf(build, {epoch: 5, frames: 2});
  const event7 = eventOf(build, {epoch: 7, frames: 1,
    owner: dosBannerStartupOwner(LESSON, FILE, 7),
    screen: ORIGINAL_BANNER + '\nnewer run'});
  // First report is held.
  const p5 = holdDosBannerSample({...baseScope, pending: null, event: event5});
  assert.ok(p5);
  assert.equal(p5.epoch, 5);
  // A newer epoch replaces the held pending.
  const p7 = holdDosBannerSample({...baseScope, pending: p5, event: event7});
  assert.ok(p7);
  assert.equal(p7.epoch, 7, 'newer epoch must replace older pending');
  // An older epoch does not replace a newer pending.
  const p5again = holdDosBannerSample({...baseScope, pending: p7, event: event5});
  assert.equal(p5again.epoch, 7, 'older epoch must not replace newer pending');
  // latestEpoch > pending.epoch drops the pending during settle.
  const dropped = settleDosBannerSample({...baseScope, pending: p5, latestEpoch: 10, held: none});
  assert.equal(dropped.pending, null, 'stale pending dropped by latestEpoch');
  assert.equal(dropped.accepted, null);
  // An invalid event is not held; the existing pending is returned unchanged.
  const badEvent = {...event5, screen: 'WRONG ROW\n' + ORIGINAL_BANNER};
  const unchanged = holdDosBannerSample({...baseScope, pending: p5, event: badEvent});
  assert.equal(unchanged, p5, 'invalid event must leave pending unchanged');
});

test('a stopped run clears only its own changed reading and pending, and keeps the original', () => {
  const readings = {original: reading(), edited: editedReading()};
  const identity = {machineId: 'dos', lessonId: LESSON, fileId: FILE, epoch: 6};
  // dosBannerReadingsEnded: drops the edited reading whose run ended.
  const ended = dosBannerReadingsEnded(readings, identity);
  assert.equal(ended.edited, null);
  assert.equal(ended.original, readings.original);
  for (const other of [
    {...identity, epoch: 7}, {...identity, fileId: 'other'}, {...identity, lessonId: 'dos-other'},
    {...identity, machineId: 'c64'}, {...identity, machineId: 'nes'}, null, undefined,
  ])
    assert.equal(dosBannerReadingsEnded(readings, other), readings, JSON.stringify(other));
  // Ending the original run's epoch does not drop the original reading.
  assert.equal(dosBannerReadingsEnded(readings, {...identity, epoch: 5}), readings);
  // dosBannerPendingEnded: drops the pending whose run ended.
  const build = buildOf();
  const pending = holdDosBannerSample({
    progress: progressOf(), link: {id: FILE}, missing: false, pinnedBuild: build,
    latestEpoch: undefined, pending: null, event: eventOf(build, {epoch: 5}),
  });
  assert.ok(pending);
  const afterEnd = dosBannerPendingEnded(pending, {machineId: 'dos', lessonId: LESSON, fileId: FILE, epoch: 5});
  assert.equal(afterEnd, null, 'pending for the ended run must be dropped');
  // A different run does not drop it.
  const otherEnd = dosBannerPendingEnded(pending, {machineId: 'dos', lessonId: LESSON, fileId: FILE, epoch: 6});
  assert.equal(otherEnd, pending, 'pending for a different epoch is kept');
  assert.equal(dosBannerPendingEnded(pending, null), pending);
  assert.equal(dosBannerPendingEnded(null, identity), null);
  // A readings object with no edited reading is returned unchanged (same reference).
  const noEdited = {original: reading(), edited: null};
  assert.equal(dosBannerReadingsEnded(noEdited, identity), noEdited,
    'null-edited readings must return the same object');
  assert.equal(dosBannerReadingsEnded(noEdited, {...identity, epoch: 3}), noEdited,
    'null-edited with any epoch still returns same object');
  assert.equal(noEdited.original.epoch, 5, 'original reading is preserved when no edited reading exists');
});

test('session replay: original, changed run, stop, later edit and new rebuild never mix runs', () => {
  let held = {original: null, edited: null};
  let pending = null;
  const record = (progress, build, eventOver) => {
    const event = eventOf(build, eventOver);
    pending = holdDosBannerSample({
      progress, link: {id: FILE}, missing: false, pinnedBuild: build,
      latestEpoch: eventOver.epoch, pending, event,
    });
    const settled = settleDosBannerSample({
      progress, link: {id: FILE}, missing: false, pinnedBuild: build,
      latestEpoch: eventOver.epoch, pending, held,
    });
    pending = settled.pending;
    if (settled.accepted) held = {...held, [settled.accepted.slot]: settled.accepted.reading};
    return settled.accepted;
  };
  const show = progress => {
    const seen = measuredDosBanners({
      lesson: dos, fileId: FILE,
      originalHash: progress.original?.binarySha256, editedHash: progress.edited?.binarySha256,
      originalSourceHash: progress.original?.sourceSha256, editedSourceHash: progress.edited?.sourceSha256,
      currentEdited: !!progress.edited && progress.currentEdited === true, readings: held,
    });
    return dosBannerPanels({
      ...seen, originalRan: !!progress.original,
      editedRan: !!progress.edited && progress.currentEdited === true &&
        progress.original?.binarySha256 !== progress.edited?.binarySha256,
    });
  };
  // Original run: original reading arrives.
  const originalOnly = progressOf({edited: null, currentEdited: false});
  assert.ok(record(originalOnly, buildOf(), {epoch: 5, frames: 0}),
    'early synchronous banner must classify after model records original');
  let panels = show(originalOnly);
  assert.match(panels.run.text, new RegExp(`"${ORIGINAL_BANNER}"`));
  assert.doesNotMatch(panels.rebuild.text, /Banner changed/);
  // Changed run: both readings, real comparison appears.
  const both = progressOf();
  const editedBuild = buildOf({binarySha256: EDITED_HASH, sourceSha256: EDITED_SOURCE});
  assert.ok(record(both, editedBuild, {
    epoch: 6, banner: EDITED_BANNER, screen: EDITED_SCREEN,
  }));
  panels = show(both);
  assert.match(panels.rebuild.text, new RegExp(`"${EDITED_BANNER}"`));
  assert.match(panels.rebuild.text, /Banner changed:/);
  assert.equal(panels.startup.hidden, false);
  // Stopping the changed run drops its reading; the original stays and no comparison is claimed.
  const keptEdited = held.edited;
  held = dosBannerReadingsEnded(held, {machineId: 'dos', lessonId: LESSON, fileId: FILE, epoch: 6});
  panels = show(both);
  assert.match(panels.rebuild.text, new RegExp(`"${ORIGINAL_BANNER}"`));
  assert.match(panels.rebuild.text, new RegExp(`Changed run: ${NOT_MEASURED.replace(/\./g, '\\.')}`));
  assert.doesNotMatch(panels.rebuild.text, /Banner changed/);
  // The learner edits again: currentEdited false, only original shown.
  held = {...held, edited: keptEdited};
  panels = show(progressOf({currentEdited: false}));
  assert.doesNotMatch(panels.rebuild.text, /Changed run|Banner changed/);
  assert.match(panels.rebuild.text, new RegExp(`"${ORIGINAL_BANNER}"`));
  // A new rebuild with other bytes must not reuse the earlier changed reading.
  const rebuilt = progressOf({edited: {binarySha256: 'f'.repeat(64), sourceSha256: '9'.repeat(64)}});
  panels = show(rebuilt);
  assert.match(panels.rebuild.text, new RegExp(`Changed run: ${NOT_MEASURED.replace(/\./g, '\\.')}`));
  assert.doesNotMatch(panels.rebuild.text, /Banner changed/);
  // Its own later observation (newer epoch) is accepted and shows the new change.
  const rebuiltBuild = buildOf({binarySha256: 'f'.repeat(64), sourceSha256: '9'.repeat(64)});
  const rebuiltBanner = 'REBUILT PROGRAM';
  assert.ok(record(rebuilt, rebuiltBuild, {
    epoch: 8, banner: rebuiltBanner, screen: rebuiltBanner + '\nrebuilt screen',
  }));
  panels = show(rebuilt);
  assert.match(panels.rebuild.text, new RegExp(`"${rebuiltBanner}"`));
  assert.match(panels.rebuild.text, /Banner changed:/);
  // An observation from the older changed run (epoch 6) arriving now is refused.
  assert.equal(record(rebuilt, rebuiltBuild, {epoch: 6, banner: 'OLD BANNER', screen: 'OLD BANNER\n'}), null);
});

test('machine scoping: DOS readings never feed other machines and theirs never feed DOS', () => {
  const nes = lessonOf('nes-position'), spectrum = lessonOf('spectrum-attributes');
  const ghost = lessonOf('ghost-position'), atari = lessonOf('atari2600-position');
  const readings = {original: reading(), edited: editedReading()};
  assert.deepEqual(
    measuredNesPositions({lesson: nes, fileId: FILE, originalHash: ORIGINAL_HASH, editedHash: EDITED_HASH,
      currentEdited: true, positions: readings}), none);
  assert.deepEqual(
    measuredPositions({lesson: ghost, fileId: FILE, originalHash: ORIGINAL_HASH, editedHash: EDITED_HASH,
      currentEdited: true, positions: readings}), none);
  assert.deepEqual(
    measuredSpectrumAttributes({lesson: spectrum, fileId: FILE, originalHash: ORIGINAL_HASH, editedHash: EDITED_HASH,
      originalSourceHash: ORIGINAL_SOURCE, editedSourceHash: EDITED_SOURCE, currentEdited: true, readings}), none);
  if (atari)
    assert.deepEqual(
      measuredAtari2600Positions({lesson: atari, fileId: FILE, originalHash: ORIGINAL_HASH, editedHash: EDITED_HASH,
        originalSourceHash: ORIGINAL_SOURCE, editedSourceHash: EDITED_SOURCE, currentEdited: true, readings}), none);
  // The other machines' validators refuse a DOS reading.
  for (const check of [validAtari2600Reading, validNesReading, validSpectrumReading])
    assert.equal(check(reading()), false, check.name);
  // The other machines' text functions are unaffected.
  const nesReading = {lessonId: 'nes-position', fileId: FILE, epoch: 5, binarySha256: ORIGINAL_HASH,
    sourceSha256: ORIGINAL_SOURCE, index: 0, tile: 2, x: 128, y: 112, frames: 2};
  const atariReading = {lessonId: 'atari2600-position', fileId: FILE, epoch: 5, binarySha256: ORIGINAL_HASH,
    sourceSha256: ORIGINAL_SOURCE, x: 48, frame: 2, generation: 3, width: 160, height: 192};
  assert.equal(nesPositionText({original: nesReading}),
    'Original run: screen X 128, Y 112\nMeasured from sprite 0 in the running NES, in screen pixels.');
  assert.match(atari2600PositionText({original: atariReading}), /^Original run: lantern left edge at native x 48\n/);
  assert.match(rawPositionText({original: {lessonId: 'ghost-position', fileId: 'f',
    binarySha256: ORIGINAL_HASH, oamX: 88, oamY: 72, screenX: 80, screenY: 56}}),
    /^Original run: OAM X 88, Y 72/);
});

test('plain DOS runs and other DOS lessons are unaffected: no link, no lesson match, no measurement', () => {
  assert.equal(accept({link: null}), null);
  assert.equal(accept({progress: undefined}), null);
  assert.equal(accept({progress: {}}), null);
  assert.deepEqual(measuredDosBanners({...scope, fileId: undefined, readings: {original: reading(), edited: null}}), none);
  assert.deepEqual(measuredDosBanners({...scope, readings: undefined}), none);
  assert.equal(dosBannerText(measuredDosBanners({...scope, fileId: undefined, readings: {original: reading(), edited: null}})), '');
  // Any other DOS lesson in the catalog stays out of this display.
  for (const item of LEARNING_LESSONS.filter(value => value.machineId === 'dos' && value.id !== LESSON)) {
    assert.deepEqual(measuredDosBanners({...scope, lesson: item, readings: {original: reading(), edited: null}}), none, item.id);
    assert.equal(acceptDosBannerSample({
      progress: progressOf({lesson: item}), link: {id: FILE},
      event: eventOf(buildOf()), pinnedBuild: undefined, held: none,
    }), null, item.id);
  }
});

test('room.js arms the banner gate once, only for a fresh compiled linked lesson run, with hold/release', () => {
  const room = read('../src/room.js');
  has(room, "const ROOM_DOS_BANNER_LESSON='dos-banner',ROOM_DOS_BANNER_MAX_FRAMES=120;");
  // The gate definition is inline in room.js, not in a separate module.
  has(room, 'function createDosBannerGate(');
  has(room, 'report(report){');
  has(room, 'release(){');
  has(room, 'close(){closed=true;held=null;},');
  // Identity derivation excludes demo, debug, firmware-boot, restored-state and native-only runs.
  // Also requires learningTag.kind === 'compiled': native imports are not DOS lesson builds.
  const ownerStart = room.indexOf('const dosOwner=');
  assert.ok(ownerStart > 0, 'dosOwner derivation must exist');
  const dosIdentityEnd = room.indexOf('const dosBannerGate=dosIdentity?', ownerStart);
  assert.ok(dosIdentityEnd > ownerStart);
  const dosIdentity = room.slice(ownerStart, dosIdentityEnd);
  has(dosIdentity, "id==='dos'&&!autoDemo&&!bootFirmware&&!c64State&&!debugDos&&demoSource===null");
  has(dosIdentity, "learningTag&&learningTag.kind==='compiled'&&learningTag.lessonId===ROOM_DOS_BANNER_LESSON");
  has(dosIdentity, "typeof learningTag.fileId==='string'&&learningTag.fileId");
  // Gate created with ROOM_DOS_BANNER_MAX_FRAMES and delivers to the workbench.
  const gateStart = room.indexOf('const dosBannerGate=dosIdentity?createDosBannerGate(');
  assert.ok(gateStart > 0);
  const gateBlock = room.slice(gateStart, room.indexOf('const callbacks=', gateStart));
  has(gateBlock, 'maxFrames:ROOM_DOS_BANNER_MAX_FRAMES');
  has(gateBlock, "learningWorkbench?.dosBannerSample?.({machineId:'dos',");
  // The report callback is passed to the adapter start (never to another adapter or machine).
  assert.equal(room.split('onBanner:dosBannerGate.report').length - 1, 1,
    'onBanner must be passed to the adapter exactly once');
  has(room, '...(dosBannerGate?{onBanner:dosBannerGate.report}:{})');
  // release() is called right after the started evidence (not before, not after the hidden-tab pause).
  const startedEvidence = room.indexOf("learningWorkbench?.observe('started',{machineId:id,build,epoch});");
  const releaseCall = room.indexOf('dosBannerGate?.release();', startedEvidence);
  assert.ok(releaseCall > startedEvidence, 'release must come after started evidence');
  const hiddenPause = room.indexOf('if(document.hidden || diskBusy || diskGuard){releaseKeyboard();current.pause(true);}',
    releaseCall);
  assert.ok(hiddenPause > releaseCall, 'release must come before the hidden-tab pause');
  // The run ending closes the gate and notifies the workbench.
  has(room, "if(dosIdentity&&['stopping','idle','error'].includes(status.state)){dosBannerGate.close();learningWorkbench?.dosBannerEnded?.(dosIdentity);}");
  // The lazy panel forwards both entry points.
  has(room, 'dosBannerSample:value=>lazyLearning.real?.dosBannerSample(value),');
  has(room, 'dosBannerEnded:value=>lazyLearning.real?.dosBannerEnded(value),');
  // No timer, pause, debugger or hardcoded banner in the gate or identity paths.
  for (const part of [dosIdentity, gateBlock])
    assert.doesNotMatch(part, /setTimeout|setInterval|requestAnimationFrame|\.pause\(|debugCommand|capturePlayState|\bawait\b|updateWorkspace|SECOND LIFE|MY FIRST/);
  // The other machines' probes remain untouched.
  has(room, 'startupSprite:nesStartupSprite');
  has(room, '...(spectrumStartupAttribute?{startupAttribute:spectrumStartupAttribute}:{})');
  has(room, 'learningWorkbench?.c64BackgroundEnded?.(c64Identity);');
  has(room, 'learningWorkbench?.atari2600PositionEnded?.(atari2600Identity);');
});

test('the workbench routes observations through the two-step hold/settle path and keeps other displays intact', () => {
  const source = read('../src/learning-workbench.mjs');
  // DOS uses the split holdDosBannerSample / settleDosBannerSample path instead of the direct
  // acceptXxx path used by the other machines.
  has(source, 'holdDosBannerSample({...dosScope(state,progress,link,event?.epoch),pending:dosPending,event});');
  has(source, 'settleDosBannerSample({...dosScope(state,progress,link,dosPending.epoch),pending:dosPending,held:dosReadings});');
  has(source, 'dosBannerReadingsEnded(dosReadings,event)');
  has(source, 'dosBannerPendingEnded(dosPending,event)');
  // Both are cleared in clearDosBanner and clearPositions.
  has(source, 'function clearDosBanner(){dosReadings={original:null,edited:null};dosDisclosed={run:null,rebuild:null};dosPending=null;}');
  // clearPositions must call clearDosBanner somewhere in its body. Its position among the other clears is not checked.
  const clearStart = source.indexOf('function clearPositions(){');
  assert.ok(clearStart > 0, 'clearPositions must exist');
  let depth = 0, clearEnd = -1;
  for (let i = source.indexOf('{', clearStart); i < source.length && clearEnd < 0; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) clearEnd = i + 1;
  }
  assert.ok(clearEnd > clearStart, 'clearPositions body must close');
  const clearBody = source.slice(clearStart, clearEnd);
  assert.ok(clearBody.includes('clearDosBanner();'), 'clearPositions must call clearDosBanner');
  // The settle call runs on every render, before the rest of the display, so the pending never sits idle.
  const settlePos = source.indexOf('settleDosBanner({state,progress,link});');
  const renderPos = source.indexOf('function render(){');
  assert.ok(renderPos > 0 && settlePos > renderPos, 'settleDosBanner must run inside render()');
  // The layout override follows the same ancestor/startup4 rules as the other machines.
  has(source, "const dosLesson=lesson.machineId==='dos'&&lesson.id===DOS_BANNER_LESSON;");
  has(source, "$('learningStartup4').hidden=dosPanels.startup.hidden;");
  has(source, "if(!dosPanels.rebuild.hidden){text('learningStartup4Label','MEASURED STARTUP BANNER');");
  has(source, "$('learningMeasuredRun').hidden=dosPanels.run.hidden;text('learningMeasuredRunText',dosPanels.run.text);");
  has(source, "$('learningMeasuredRebuild').hidden=dosPanels.rebuild.hidden;text('learningMeasuredRebuildText',dosPanels.rebuild.text);");
  // The Run and Rebuild statuses use the linked-file run flag only.
  has(source, 'const dosLinked=!progress.wrongMachine&&!!linkOf(state)&&!isMissing(state);');
  has(source, 'originalRan:dosLinked&&!!progress.original,');
  // The returned API exposes both DOS entry points alongside the other machines'. Each required method must be a top-level key of
  // the returned object; where it sits, and which other handlers (for example Atari 800) follow it, is not checked.
  const returnStart = source.indexOf('render();return {');
  assert.ok(returnStart > 0, 'the workbench must return its public object after the first render');
  const objectStart = source.indexOf('{', returnStart);
  const keys = [];
  {
    let depth = 0, segment = '';
    for (let i = objectStart; i < source.length; i++) {
      const ch = source[i];
      if (ch === '{' || ch === '(' || ch === '[') { depth++; if (depth === 1) continue; }
      else if (ch === '}' || ch === ')' || ch === ']') {
        depth--;
        if (depth === 0) { keys.push(segment); break; }
      } else if (ch === ',' && depth === 1) { keys.push(segment); segment = ''; continue; }
      segment += ch;
    }
  }
  const exposed = new Set(keys.map(part => part.trim().match(/^(?:async\s+)?([A-Za-z_$][\w$]*)/)?.[1]).filter(Boolean));
  for (const name of ['dosBannerSample', 'dosBannerEnded', 'c64BackgroundSample', 'c64BackgroundEnded', 'snapshot',
    'atari2600PositionSample', 'atari2600PositionEnded'])
    assert.ok(exposed.has(name), `the returned workbench must expose ${name}`);
  // Existing outputs remain intact: they still select their own lessons.
  has(source, "const c64Lesson=lesson.machineId==='c64'&&lesson.id===C64_BACKGROUND_LESSON;");
  has(source, 'nesPositionSample,nesPositionEnded,spectrumAttributeSample,spectrumAttributeEnded,refreshStorage');
});
