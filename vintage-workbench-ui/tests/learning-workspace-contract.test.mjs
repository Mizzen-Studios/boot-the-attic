import test from 'node:test';
import assert from 'node:assert/strict';
import {createLearningState} from '../src/learning-state.mjs';
import {LEARNING_GOALS, LEARNING_LESSONS, LEARNING_PATHS, DEDICATED_SAMPLE_TARGETS, dedicatedSampleTarget, goalById, goalGaps, goalLesson, goalLessonId, goalNote, lessonById, lessonVariant} from '../src/learning-catalog.mjs';

// Goal mappings are restated here on purpose: a change to the catalog must be a deliberate change to this table.
const EXPECTED_GOALS = {
  move: {gameboy:'ghost-position', nes:'nes-position', c64:'c64-position', atari:'atari-position', atari2600:'atari2600-position', spectrum:'spectrum-cell', dos:'dos-position'},
  limit: {gameboy:'gameboy-boundary', nes:'nes-boundary', c64:'c64-boundary', atari:'atari-boundary', atari2600:'atari2600-boundary', spectrum:'spectrum-boundary', dos:'dos-boundary'},
  colour: {gameboy:'gameboy-palette', nes:'nes-palette', c64:'c64-background', atari:'atari-colour', atari2600:'atari2600-colour', spectrum:'spectrum-attributes', dos:'dos-colour'},
};

test('goal mappings are explicit, name each computer’s own existing lesson and leave real gaps unmapped', () => {
  assert.deepEqual(LEARNING_GOALS.map(goal => goal.id), ['move', 'limit', 'colour']);
  assert.equal(goalById('move').label, 'Move a character');
  assert.equal(goalById('limit').label, 'Stop at a wall');
  for (const [goalId, table] of Object.entries(EXPECTED_GOALS)) {
    assert.deepEqual({...goalById(goalId).lessons}, table, goalId);
    for (const [machineId, lessonId] of Object.entries(table)) {
      const lesson = goalLesson(goalId, machineId);
      assert.equal(lesson, lessonById(lessonId), `${goalId} on ${machineId}`);
      assert.equal(lesson.machineId, machineId);
      assert.equal(goalLessonId(goalId, machineId), lessonId);
    }
  }
  // Every goal now has a native lesson on all seven computers, so no goal reports a gap. Gaps stay computed, never filled by a near match.
  assert.deepEqual(goalGaps('move'), []);
  assert.deepEqual(goalGaps('limit'), []);
  assert.deepEqual(goalGaps('colour'), []);
  assert.deepEqual(goalGaps('unknown'), []);
  // Move a character, Stop at a wall and Change a colour support all seven computers. DOS uses its own native lesson file and sample for each, not KEYPROOF.asm.
  assert.equal(Object.keys(goalById('move').lessons).length, 7);
  assert.equal(Object.keys(goalById('limit').lessons).length, 7);
  assert.equal(Object.keys(goalById('colour').lessons).length, 7);
  assert.equal(LEARNING_PATHS.find(path => path.machineId === 'dos').lessons.length, 9);
  assert.equal(LEARNING_PATHS.find(path => path.machineId === 'atari2600').lessons.length, 7);
  assert.equal(LEARNING_PATHS.find(path => path.machineId === 'spectrum').lessons.length, 7);
  const dosMove = goalLesson('move', 'dos');
  assert.equal(dosMove.id, 'dos-position');
  assert.equal(dosMove.sample, 'dos-move.asm');
  assert.equal(dosMove.dedicatedSample, true);
  const dosColour = goalLesson('colour', 'dos');
  assert.equal(dosColour.id, 'dos-colour');
  assert.equal(dosColour.sample, 'dos-colour.asm');
  assert.equal(dosColour.dedicatedSample, true);
  assert.equal(dosColour.machineId, 'dos');
  assert.notEqual(dosColour.id, dosMove.id);
  // The three new boundary lessons: DOS and Spectrum have their own fixed samples, the Atari 2600 reuses the shared signal-garden.asm baseline.
  const dosBoundary = goalLesson('limit', 'dos');
  assert.equal(dosBoundary.id, 'dos-boundary');
  assert.equal(dosBoundary.sample, 'dos-boundary.asm');
  assert.equal(dosBoundary.dedicatedSample, true);
  assert.equal(dosBoundary.from, 'WALL_X equ 48');
  assert.equal(dosBoundary.to, 'WALL_X equ 36');
  const spectrumBoundary = goalLesson('limit', 'spectrum');
  assert.equal(spectrumBoundary.id, 'spectrum-boundary');
  assert.equal(spectrumBoundary.sample, 'spectrum-boundary.asm');
  assert.equal(spectrumBoundary.dedicatedSample, true);
  assert.equal(spectrumBoundary.from, 'WALL_X EQU 24');
  assert.equal(spectrumBoundary.to, 'WALL_X EQU 18');
  const atariBoundary = goalLesson('limit', 'atari2600');
  assert.equal(atariBoundary.id, 'atari2600-boundary');
  assert.equal(atariBoundary.sample, 'signal-garden.asm');
  assert.notEqual(atariBoundary.dedicatedSample, true);
  assert.equal(atariBoundary.from, 'cmp #142');
  assert.equal(atariBoundary.to, 'cmp #110');
  assert.equal(atariBoundary.sample, lessonById('atari2600-position').sample);
  assert.equal(goalNote('colour', 'gameboy').includes('four shades'), true);
  assert.equal(goalNote('colour', 'dos').includes('foreground'), true);
  assert.equal(goalNote('move', 'spectrum').includes('8-pixel'), true);
  assert.equal(goalNote('move', 'nes'), '');
  // The Atari 2600 note never implies a visible movable wall. The other new boundary lessons need no note.
  assert.equal(goalNote('limit', 'atari2600').includes('draws no wall'), true);
  assert.equal(goalNote('limit', 'dos'), '');
  assert.equal(goalNote('limit', 'spectrum'), '');
});

test('dedicated sample targets are one fixed table that exactly matches the dedicated lessons', () => {
  assert.deepEqual(Object.keys(DEDICATED_SAMPLE_TARGETS), ['dos-position', 'dos-colour', 'dos-boundary', 'spectrum-boundary']);
  assert.deepEqual(LEARNING_LESSONS.filter(lesson => lesson.dedicatedSample === true).map(lesson => lesson.id), Object.keys(DEDICATED_SAMPLE_TARGETS));
  assert.equal(Object.isFrozen(DEDICATED_SAMPLE_TARGETS), true);
  for (const [id, target] of Object.entries(DEDICATED_SAMPLE_TARGETS)) {
    const lesson = lessonById(id);
    assert.equal(Object.isFrozen(target), true, id);
    assert.equal(lesson.machineId, target.machineId, id);
    assert.equal(lesson.sample, target.sample, id);
    assert.equal(dedicatedSampleTarget(lesson), target, id);
    // The asset is a fixed relative path inside the bundled examples folder, named after the sample.
    assert.equal(target.asset, './examples/' + target.sample, id);
    assert.match(target.asset, /^\.\/examples\/[a-z0-9-]+\.asm$/, id);
  }
  assert.equal(new Set(Object.values(DEDICATED_SAMPLE_TARGETS).map(target => target.asset)).size, 4, 'each lesson has its own asset');
  // A copy of a lesson that disagrees with the table, or any other lesson, never gets a target.
  const colour = lessonById('dos-colour');
  for (const forged of [{...colour, id: 'dos-position'}, {...colour, sample: 'dos-move.asm'}, {...colour, machineId: 'nes'}, {...colour, dedicatedSample: false}, {...colour, id: '__proto__'}, {...colour, id: 'constructor'}, {...colour, id: 42}, null, undefined])
    assert.equal(dedicatedSampleTarget(forged), null, JSON.stringify(forged)?.slice(0, 60));
  assert.equal(dedicatedSampleTarget(lessonById('dos-banner')), null);
  assert.equal(dedicatedSampleTarget(lessonById('ghost-position')), null);
  // The new boundary lessons: exact targets, no crossing between DOS and Spectrum, and the Atari 2600 lesson (default sample) never gets one.
  const dosBoundary = lessonById('dos-boundary'), spectrumBoundary = lessonById('spectrum-boundary');
  assert.equal(dedicatedSampleTarget(dosBoundary), DEDICATED_SAMPLE_TARGETS['dos-boundary']);
  assert.equal(dedicatedSampleTarget(spectrumBoundary), DEDICATED_SAMPLE_TARGETS['spectrum-boundary']);
  assert.equal(DEDICATED_SAMPLE_TARGETS['dos-boundary'].asset, './examples/dos-boundary.asm');
  assert.equal(DEDICATED_SAMPLE_TARGETS['spectrum-boundary'].asset, './examples/spectrum-boundary.asm');
  for (const forged of [{...dosBoundary, machineId: 'spectrum'}, {...dosBoundary, sample: 'spectrum-boundary.asm'}, {...dosBoundary, id: 'spectrum-boundary'}, {...spectrumBoundary, machineId: 'dos'}, {...spectrumBoundary, sample: 'dos-boundary.asm'}, {...spectrumBoundary, id: 'dos-boundary'}, {...colour, id: 'dos-boundary'}, {...dosBoundary, dedicatedSample: false}])
    assert.equal(dedicatedSampleTarget(forged), null, JSON.stringify(forged)?.slice(0, 60));
  assert.equal(dedicatedSampleTarget(lessonById('atari2600-boundary')), null);
  assert.equal(Object.hasOwn(DEDICATED_SAMPLE_TARGETS, 'atari2600-boundary'), false);
  assert.equal(Object.isFrozen(DEDICATED_SAMPLE_TARGETS['dos-boundary']), true);
  assert.equal(Object.isFrozen(DEDICATED_SAMPLE_TARGETS['spectrum-boundary']), true);
});

test('goal lookups ignore inherited names and unknown goals, and leave the lesson catalog untouched', () => {
  for (const key of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '']) {
    assert.equal(goalLesson('move', key), null, key);
    assert.equal(goalLessonId('move', key), null, key);
    assert.equal(goalNote('move', key), '', key);
  }
  assert.equal(goalById('constructor'), null);
  assert.equal(goalLesson('nope', 'nes'), null);
  assert.equal(LEARNING_LESSONS.length, 47);
  assert.equal(new Set(LEARNING_LESSONS.map(lesson => lesson.id)).size, 47);
  assert.equal(Object.isFrozen(LEARNING_GOALS), true);
  assert.equal(Object.isFrozen(goalById('move').lessons), true);
  // Every goal lesson is reachable from its own computer's path, so selecting it never leaves that course.
  for (const goal of LEARNING_GOALS) for (const [machineId, lessonId] of Object.entries(goal.lessons)) {
    assert.ok(LEARNING_PATHS.find(path => path.machineId === machineId).lessons.includes(lessonId), `${goal.id}:${lessonId}`);
  }
});

test('workspace lessons ignore missing or malformed dependency evidence and still accept a valid run', () => {
  const state = createLearningState();
  const lesson = lessonById('gameboy-files');
  const source = lesson.from + '\n';
  const variant = lessonVariant(lesson, source);
  assert.equal(typeof variant, 'string');
  state.select(lesson.id);
  state.observe('sample', {machineId:lesson.machineId, source});
  state.predict(0);
  const run = (epoch, build) => {
    const evidence = {epoch, machineId:lesson.machineId, build};
    state.observe('started', evidence);
    state.observe('frame', evidence);
  };
  const build = (source, binary) => ({source, kind:'compiled', sourceSha256:'a'.repeat(64), binarySha256:binary.repeat(64)});
  run(1, build(source,'b'));
  const config = {fileId:'settings', path:'config.inc'};
  const evidence = {...build(variant,'c'), entryFileId:'main', lineMap:[config]};
  const display = build => state.snapshot({machineId:lesson.machineId, source:variant, build, buildCurrent:true});
  run(2, evidence);
  assert.equal(display(evidence).step, 4);
  run(3, {...evidence, dependencies:'not an array'});
  assert.equal(display(evidence).step, 4);
  const valid = {...evidence, dependencies:[{id:'main',path:'main.asm'},{id:'settings',path:'config.inc'}]};
  run(4, valid);
  assert.equal(display(valid).currentEdited, true);
  assert.equal(display(valid).step, 5);
});
