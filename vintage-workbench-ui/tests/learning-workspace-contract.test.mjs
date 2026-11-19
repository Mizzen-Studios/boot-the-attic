import test from 'node:test';
import assert from 'node:assert/strict';
import {createLearningState} from '../src/learning-state.mjs';
import {lessonById, lessonVariant} from '../src/learning-catalog.mjs';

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
