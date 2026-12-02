import test from 'node:test';
import assert from 'node:assert/strict';
import {createLearningState} from '../src/learning-state.mjs';
import {LEARNING_GOALS, LEARNING_LESSONS, LEARNING_PATHS, goalById, goalGaps, goalLesson, goalLessonId, goalNote, lessonById, lessonVariant} from '../src/learning-catalog.mjs';

// Goal mappings are restated here on purpose: a change to the catalog must be a deliberate change to this table.
const EXPECTED_GOALS = {
  move: {gameboy:'ghost-position', nes:'nes-position', c64:'c64-position', atari:'atari-position', atari2600:'atari2600-position', spectrum:'spectrum-cell', dos:'dos-position'},
  limit: {gameboy:'gameboy-boundary', nes:'nes-boundary', c64:'c64-boundary', atari:'atari-boundary'},
  colour: {gameboy:'gameboy-palette', nes:'nes-palette', c64:'c64-background', atari:'atari-colour', atari2600:'atari2600-colour', spectrum:'spectrum-attributes'},
};

test('goal mappings are explicit, name each computer’s own existing lesson and leave real gaps unmapped', () => {
  assert.deepEqual(LEARNING_GOALS.map(goal => goal.id), ['move', 'limit', 'colour']);
  assert.equal(goalById('move').label, 'Move a character');
  for (const [goalId, table] of Object.entries(EXPECTED_GOALS)) {
    assert.deepEqual({...goalById(goalId).lessons}, table, goalId);
    for (const [machineId, lessonId] of Object.entries(table)) {
      const lesson = goalLesson(goalId, machineId);
      assert.equal(lesson, lessonById(lessonId), `${goalId} on ${machineId}`);
      assert.equal(lesson.machineId, machineId);
      assert.equal(goalLessonId(goalId, machineId), lessonId);
    }
  }
  // Movement is offered for DOS through its native text-coordinate lesson. Boundaries are missing for the Atari 2600,
  // Spectrum and DOS, and colour is missing for DOS. No other lesson stands in for them.
  assert.deepEqual(goalGaps('move'), []);
  assert.deepEqual(goalGaps('limit'), ['dos', 'atari2600', 'spectrum']);
  assert.deepEqual(goalGaps('colour'), ['dos']);
  for (const [goalId, machineId] of [['limit', 'dos'], ['limit', 'atari2600'], ['limit', 'spectrum'], ['colour', 'dos']]) {
    assert.equal(goalLesson(goalId, machineId), null, `${goalId} on ${machineId}`);
    assert.equal(goalLessonId(goalId, machineId), null);
  }
  assert.deepEqual(goalGaps('unknown'), []);
  // Move a character supports all seven computers. DOS uses its own native lesson file and sample, not KEYPROOF.asm.
  assert.equal(Object.keys(goalById('move').lessons).length, 7);
  assert.equal(LEARNING_PATHS.find(path => path.machineId === 'dos').lessons.length, 7);
  const dosMove = goalLesson('move', 'dos');
  assert.equal(dosMove.id, 'dos-position');
  assert.equal(dosMove.sample, 'dos-move.asm');
  assert.equal(dosMove.dedicatedSample, true);
  assert.equal(goalNote('colour', 'gameboy').includes('four shades'), true);
  assert.equal(goalNote('move', 'spectrum').includes('8-pixel'), true);
  assert.equal(goalNote('move', 'nes'), '');
});

test('goal lookups ignore inherited names and unknown goals, and leave the lesson catalog untouched', () => {
  for (const key of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '']) {
    assert.equal(goalLesson('move', key), null, key);
    assert.equal(goalLessonId('move', key), null, key);
    assert.equal(goalNote('move', key), '', key);
  }
  assert.equal(goalById('constructor'), null);
  assert.equal(goalLesson('nope', 'nes'), null);
  assert.equal(LEARNING_LESSONS.length, 43);
  assert.equal(new Set(LEARNING_LESSONS.map(lesson => lesson.id)).size, 43);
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
