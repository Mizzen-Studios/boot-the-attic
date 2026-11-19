import test from 'node:test';
import assert from 'node:assert/strict';
import {installResizeHandle} from '../src/ide-refinements.mjs';

function gripDouble() {
  const element = new EventTarget();
  const classes = new Set();
  return Object.assign(element, {
    hidden: false, captured: null,
    classList: {add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name)},
    setPointerCapture(id) { this.captured = id; },
    hasPointerCapture(id) { return this.captured === id; },
    releasePointerCapture() { this.captured = null; },
    focus() {},
  });
}
function send(target, type, fields) {
  return target.dispatchEvent(Object.assign(new Event(type, {cancelable: true}), fields));
}
for (const axis of ['x', 'y']) {
  test(`Escape rolls back docked resize on ${axis}; pointerup still commits`, () => {
    const grip = gripDouble(), root = gripDouble();
    Object.assign(root, {clientWidth: 800, clientHeight: 600,
      getBoundingClientRect: () => ({width: 400, height: 300})});
    let size = 300;
    const resize = installResizeHandle({grip, root, axis,
      bounds: () => ({min: 100, max: 400}), getSize: () => size,
      setSize: value => {size = value;}, update: () => {}});
    const point = (type, x, y) => send(grip, type, {pointerId: 1, button: 0, clientX: x, clientY: y});
    try {
      point('pointerdown', 200, 200);
      point('pointermove', 175, 175);
      assert.equal(size, 350);
      assert.equal(send(grip, 'keydown', {key: 'Escape'}), false);
      assert.equal(size, 300);
      assert.equal(grip.captured, null);
      assert.equal(root.classList.contains('ide-panel-dragging'), false);
      point('pointerdown', 200, 200);
      point('pointermove', 175, 175);
      point('pointerup', 175, 175);
      assert.equal(size, 350);
    } finally {resize.dispose();}
  });
}
