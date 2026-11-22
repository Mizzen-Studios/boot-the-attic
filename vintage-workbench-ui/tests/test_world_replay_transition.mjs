import test from 'node:test';
import assert from 'node:assert/strict';
import { findFirstObservedTransition } from '../src/world-replay-transition.mjs';

/** @typedef {import('../src/world-replay-transition.mjs').WorldCellCheckpoint} WorldCellCheckpoint */

/**
 * @param {number} step
 * @param {0 | 1 | 2 | 3} value
 * @param {0 | 1 | 2 | 3} [expectedValue]
 * @returns {WorldCellCheckpoint}
 */
function cp(step, value, expectedValue = value) {
  return Object.freeze({
    step,
    direction: step ? 'right' : null,
    frame: 60 + 8 * step,
    expectedValue,
    observedValue: value,
    position: step,
    remaining: 191 - step,
    won: 0,
  });
}

test('returns null for a single checkpoint', () => {
  assert.equal(findFirstObservedTransition([cp(0, 0)]), null);
});

test('returns null when observed value never changes', () => {
  assert.equal(findFirstObservedTransition([cp(0, 2), cp(1, 2), cp(2, 2)]), null);
});

test('returns the original adjacent checkpoints at the first change', () => {
  const cps = [cp(0, 0), cp(1, 0), cp(2, 2), cp(3, 3)];
  const result = findFirstObservedTransition(cps);
  assert.ok(result);
  assert.equal(result.before, cps[1]);
  assert.equal(result.after, cps[2]);
});

test('compares observedValue only, ignoring expectedValue', () => {
  const cps = [cp(0, 0, 1), cp(1, 0, 3), cp(2, 1, 0), cp(3, 2, 2)];
  const result = findFirstObservedTransition(cps);
  assert.ok(result);
  assert.equal(result.before, cps[1]);
  assert.equal(result.after, cps[2]);
});
