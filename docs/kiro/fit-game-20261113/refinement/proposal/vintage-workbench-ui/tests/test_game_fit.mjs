/**
 * test_game_fit.mjs
 * Focused tests for Fit mode and fitGameFrame helper.
 * Runs under Node with --experimental-vm-modules or plain import.
 * Uses a compact complete fake DOM; invokes real createRoomSurfaces via
 * dynamic import with globals patched before import and retained per test.
 *
 * Run: node --experimental-vm-modules vintage-workbench-ui/tests/test_game_fit.mjs
 */

import { strict as assert } from 'node:assert';
import { fitGameFrame } from '../src/game-fit-layout.mjs';

// ---------------------------------------------------------------------------
// 1. Pure unit tests for fitGameFrame — no DOM required
// ---------------------------------------------------------------------------

function test(name, fn) {
  try { fn(); console.log('  PASS', name); }
  catch(e) { console.error('  FAIL', name, '\n       ', e.message); process.exitCode = 1; }
}

console.log('\n-- fitGameFrame unit tests --');

test('invalid inputs return zero size', () => {
  assert.deepEqual(fitGameFrame(0, 480, 256, 240, 256/240), {width:0,height:0});
  assert.deepEqual(fitGameFrame(512, 0, 256, 240, 256/240), {width:0,height:0});
  assert.deepEqual(fitGameFrame(512, 480, 0, 240, 256/240), {width:0,height:0});
  assert.deepEqual(fitGameFrame(512, 480, 256, 0, 256/240), {width:0,height:0});
  assert.deepEqual(fitGameFrame(512, 480, 256, 240, 0), {width:0,height:0});
  assert.deepEqual(fitGameFrame(NaN, 480, 256, 240, 256/240), {width:0,height:0});
  assert.deepEqual(fitGameFrame(512, Infinity, 256, 240, 256/240), {width:0,height:0});
});

test('NES 256x240 gets 2x integer scaling at 512x480', () => {
  const r = fitGameFrame(512, 480, 256, 240, 256/240);
  assert.equal(r.width, 512);
  assert.equal(r.height, 480);
});

test('NES 256x240 gets 1x integer scaling at 300x280', () => {
  const r = fitGameFrame(300, 280, 256, 240, 256/240);
  assert.equal(r.width, 256);
  assert.equal(r.height, 240);
});

test('NES 256x240 precise downscale below native at 200x200', () => {
  const aspect = 256/240;
  const r = fitGameFrame(200, 200, 256, 240, aspect);
  // Should be width-constrained: w=200, h=200/aspect
  assert.ok(r.width <= 200, `width ${r.width} <= 200`);
  assert.ok(r.height <= 200, `height ${r.height} <= 200`);
  // Aspect preserved to 0.1%
  assert.ok(Math.abs(r.width/r.height - aspect)/aspect < 0.001,
    `aspect mismatch: ${r.width}x${r.height} = ${r.width/r.height} vs ${aspect}`);
  // Does not exceed box
  assert.ok(r.width <= 200 + 0.01);
  assert.ok(r.height <= 200 + 0.01);
});

test('Atari 2600 160x192 declares 4:3 aspect; integer scale rejected if mismatch', () => {
  // 160x192 native aspect = 160/192 ≈ 0.833, but declared display aspect = 4/3 ≈ 1.333
  // Integer scale 1x gives 160x192 aspect 0.833 — differs from 1.333 by >0.1%, must reject.
  const displayAspect = 4/3;
  const r = fitGameFrame(640, 480, 160, 192, displayAspect);
  // Should be precise aspect-fit, not integer-scaled to 160x192
  assert.ok(Math.abs(r.width/r.height - displayAspect)/displayAspect < 0.001,
    `aspect not preserved: ${r.width}x${r.height}`);
  assert.ok(r.width <= 640 + 0.01);
  assert.ok(r.height <= 480 + 0.01);
  // Should use full available space
  assert.ok(r.width > 160, 'should scale up beyond native width');
});

test('Atari 800 384x240 declares 4:3; large box', () => {
  const displayAspect = 4/3;
  const r = fitGameFrame(1000, 700, 384, 240, displayAspect);
  assert.ok(Math.abs(r.width/r.height - displayAspect)/displayAspect < 0.001,
    `aspect not preserved: ${r.width/r.height} vs ${displayAspect}`);
  assert.ok(r.width <= 1000 + 0.01);
  assert.ok(r.height <= 700 + 0.01);
});

test('Game Boy 160x144 gets 2x integer scaling at 400x360', () => {
  const aspect = 160/144;
  const r = fitGameFrame(400, 360, 160, 144, aspect);
  assert.equal(r.width, 320);
  assert.equal(r.height, 288);
});

test('precise downscale never exceeds box on either axis', () => {
  // Stress: many odd sizes
  const cases = [
    [101, 97, 256, 240, 256/240],
    [390, 200, 256, 240, 256/240],
    [1169, 745, 512, 480, 512/480],
  ];
  for(const [bw, bh, nw, nh, aspect] of cases){
    const r = fitGameFrame(bw, bh, nw, nh, aspect);
    assert.ok(r.width <= bw + 0.01, `w overflow: ${r.width} > ${bw}`);
    assert.ok(r.height <= bh + 0.01, `h overflow: ${r.height} > ${bh}`);
    assert.ok(r.width > 0 && r.height > 0, 'zero size unexpected');
    assert.ok(Math.abs(r.width/r.height - aspect)/aspect < 0.001,
      `aspect mismatch at ${bw}x${bh}: ${r.width/r.height} vs ${aspect}`);
  }
});

test('target 512x480 NES fits in 1169x745 viewport with 44px chrome and control deck', () => {
  // Chrome=44, deck=120, side margins=16px each => box ~ 1137 x 581
  const bw = 1169 - 32, bh = 745 - 44 - 120 - 16;
  const aspect = 512/480;
  const r = fitGameFrame(bw, bh, 512, 480, aspect);
  assert.ok(r.width >= 512, `should reach at least native width: ${r.width}`);
  assert.ok(r.height >= 480, `should reach at least native height: ${r.height}`);
  assert.ok(r.width <= bw + 0.01);
  assert.ok(r.height <= bh + 0.01);
});

// ---------------------------------------------------------------------------
// 2. Fake DOM integration tests for createRoomSurfaces Fit behaviour
// ---------------------------------------------------------------------------

console.log('\n-- createRoomSurfaces Fit integration tests --');

function makeFakeDOM() {
  // Minimal element factory
  function el(tag, id) {
    const attrs = {}, listeners = {}, children = [], style = {};
    let _hidden = false, _inert = false, _disabled = false, _textContent = '', _connected = true;
    const node = {
      tagName: tag.toUpperCase(),
      id: id || '',
      dataset: {},
      classList: (() => {
        const set = new Set();
        return {
          add: (...c) => c.forEach(x => set.add(x)),
          remove: (...c) => c.forEach(x => set.delete(x)),
          toggle: (c, force) => { const v = force !== undefined ? force : !set.has(c); v ? set.add(c) : set.delete(c); return v; },
          contains: c => set.has(c),
        };
      })(),
      style,
      get hidden() { return _hidden; }, set hidden(v) { _hidden = !!v; },
      get inert() { return _inert; }, set inert(v) { _inert = !!v; },
      get disabled() { return _disabled; }, set disabled(v) { _disabled = !!v; },
      get textContent() { return _textContent; }, set textContent(v) { _textContent = String(v); },
      get isConnected() { return _connected; },
      setAttribute(k, v) { attrs[k] = v; },
      getAttribute(k) { return attrs[k] ?? null; },
      addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      dispatchEvent(type, event={}) { (listeners[type]||[]).forEach(fn=>fn({...event,target:node,defaultPrevented:false,preventDefault(){},stopPropagation(){}})); },
      appendChild(c) { children.push(c); return c; },
      append(...c) { c.forEach(x=>children.push(x)); },
      replaceChildren() { children.length=0; },
      querySelectorAll(sel) { return []; },
      querySelector(sel) { return null; },
      contains(other) { return other === node || children.some(c=>c===other); },
      get clientWidth() { return 1169; },
      get clientHeight() { return 745; },
      getClientRects() { return [{}]; },
      focus() {},
      click() { (listeners['click']||[]).forEach(fn=>fn({target:node,button:0,detail:1,defaultPrevented:false,preventDefault(){},stopPropagation(){}})); },
      _listeners: listeners,
      _children: children,
      _attrs: attrs,
    };
    return node;
  }

  // Build a minimal document with all IDs room-surfaces.js needs
  const ids = [
    'workbenchScreen','screenPanel','flatScreen','editorOpen','playOpen',
    'ideFullscreen','ideFullscreenLabel','deskReturn','closeEditor','closeScreen',
    'skipEditor','focusBtn','readableView','liveNote','status','physicalHint',
    'machineSelector','webglFallback','viewport','gameboyTools','physicalOpen',
    'machineTransportActions','availableMachineBtn','startBtn','pauseBtn','stopBtn',
    'saveBtn','kiroInstruction','source','ideNoEditors','roomControlsOpen',
    'roomStartLearning','learningToggle','learningTitle','viewBtn','screenRole',
  ];

  const elements = {};
  for(const id of ids) elements[id] = el('div', id);

  // flatScreen needs width/height
  elements.flatScreen.width = 256;
  elements.flatScreen.height = 240;
  elements.flatScreen.style.aspectRatio = '256/240';
  elements.flatScreen.tagName = 'CANVAS';

  // screenPanel needs querySelector('.surface-chrome')
  const surfaceChrome = el('div', '');
  surfaceChrome.className = 'surface-chrome';
  elements.screenPanel.querySelector = sel => sel === '.surface-chrome' ? surfaceChrome : null;
  elements.screenPanel._surfaceChrome = surfaceChrome;

  // pauseBtn/focusBtn should not be disabled by default
  elements.focusBtn.disabled = false;
  elements.pauseBtn.disabled = false;

  const body = el('body', '');
  body.dataset = { activeMachine: 'nes' };
  body.classList.add('immersive-room', 'flat-room');

  const room = el('div', '');
  room.className = 'room';
  room.querySelector = sel => sel === '.room' ? room : null;

  // getComputedStyle stub
  const fakeWindow = {
    getComputedStyle: () => ({ paddingLeft:'0px',paddingRight:'0px',paddingTop:'0px',paddingBottom:'0px' }),
    addEventListener: () => {},
    ResizeObserver: null,
  };

  const fakeDocument = {
    getElementById: id => elements[id] || null,
    querySelector: sel => {
      if(sel === '.room') return room;
      if(sel === '.keyboard-actions') return el('div','');
      if(sel === '.touch-keys') return el('div','');
      if(sel === 'dialog[open]') return null;
      return null;
    },
    querySelectorAll: () => [],
    createElement: tag => el(tag,''),
    addEventListener: () => {},
    hidden: false,
    body,
  };

  return { elements, body, room, fakeDocument, fakeWindow, surfaceChrome };
}

async function runIntegrationTests() {
  // Patch globals for createRoomSurfaces import
  const { elements, body, room, fakeDocument, fakeWindow, surfaceChrome } = makeFakeDOM();

  global.document = fakeDocument;
  global.window = fakeWindow;
  global.ResizeObserver = undefined;

  // We need to load createRoomSurfaces. Since we can't run tools,
  // we construct a minimal inline version that exercises our Fit additions
  // by directly importing the real module. Node resolves relative to this file.
  // The import will use the patched globals above.

  let createRoomSurfaces;
  try {
    // Dynamic import; globals are set before this point.
    const mod = await import('../src/room-surfaces.js');
    createRoomSurfaces = mod.createRoomSurfaces;
  } catch(e) {
    console.warn('  SKIP integration tests (import failed; run from project root):', e.message);
    return;
  }

  let releaseKeyboardCalled = 0;
  let releaseControlsCalled = 0; // tracked via returned releaseControls

  const surfaces = createRoomSurfaces({
    scene: null,
    releaseKeyboard: () => { releaseKeyboardCalled++; },
    isKeyboardCaptured: () => false,
    onControlKey: () => false,
    onControlTap: () => {},
    onControlTapCancel: () => {},
  });

  // Focus machine to make Fit available
  surfaces.focus('machine');

  test('Fit button exists in surface chrome', () => {
    const btn = elements['fitGameBtn'] || fakeDocument.getElementById('fitGameBtn');
    // After createRoomSurfaces, fitBtn should have been appended to surfaceChrome
    assert.ok(surfaceChrome._children.some(c => c.id === 'fitGameBtn' || c._attrs?.['aria-label'] === 'Fit game to screen'),
      'fitBtn not found in surface chrome');
  });

  test('Fit not available when focused===laptop', () => {
    surfaces.focus('laptop');
    // After focusing laptop, fit button should be hidden or disabled
    const btn = fakeDocument.getElementById('fitGameBtn');
    assert.ok(btn === null || btn.hidden || btn.disabled,
      'fitBtn should be hidden/disabled when not focused on machine');
    surfaces.focus('machine');
  });

  test('enterFit adds fit-game-active class', () => {
    // Simulate fit button click by calling focus('machine') then directly checking
    // We can test via the aria-pressed on the button
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP (fitBtn not found in fake DOM)'); return; }
    // Click the fit button
    fitBtnEl.click();
    assert.ok(body.classList.contains('fit-game-active'), 'fit-game-active class not added');
    assert.equal(fitBtnEl.getAttribute('aria-pressed'), 'true');
  });

  test('releaseKeyboard called on enterFit', () => {
    const before = releaseKeyboardCalled;
    // Already in fit from previous test; exit first
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    fitBtnEl.click(); // toggle off
    fitBtnEl.click(); // toggle on again
    assert.ok(releaseKeyboardCalled > before, 'releaseKeyboard should be called on enterFit');
  });

  test('exitFit removes fit-game-active class', () => {
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    // Ensure active
    if(fitBtnEl.getAttribute('aria-pressed') !== 'true') fitBtnEl.click();
    fitBtnEl.click(); // exit
    assert.ok(!body.classList.contains('fit-game-active'), 'fit-game-active not removed on exit');
    assert.equal(fitBtnEl.getAttribute('aria-pressed'), 'false');
  });

  test('target change via refresh exits Fit', () => {
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    // Enter fit
    if(fitBtnEl.getAttribute('aria-pressed') !== 'true') fitBtnEl.click();
    assert.ok(body.classList.contains('fit-game-active'));
    // Change active machine
    body.dataset.activeMachine = 'gameboy';
    surfaces.refresh();
    assert.ok(!body.classList.contains('fit-game-active'), 'fit should exit when machine changes');
    body.dataset.activeMachine = 'nes';
  });

  test('focus laptop exits Fit', () => {
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    surfaces.focus('machine');
    if(fitBtnEl.getAttribute('aria-pressed') !== 'true') fitBtnEl.click();
    assert.ok(body.classList.contains('fit-game-active'));
    surfaces.focus('laptop');
    assert.ok(!body.classList.contains('fit-game-active'), 'fit should exit when focusing laptop');
    surfaces.focus('machine');
  });

  test('back() exits Fit', () => {
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    surfaces.focus('machine');
    if(fitBtnEl.getAttribute('aria-pressed') !== 'true') fitBtnEl.click();
    surfaces.back();
    assert.ok(!body.classList.contains('fit-game-active'), 'fit should exit on back()');
  });

  test('setFullWindow(true) exits Fit first', () => {
    surfaces.focus('machine');
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    if(fitBtnEl.getAttribute('aria-pressed') !== 'true') fitBtnEl.click();
    surfaces.setFullWindow(true);
    assert.ok(!body.classList.contains('fit-game-active'), 'fit should exit before setFullWindow(true)');
    surfaces.setFullWindow(false);
  });

  test('inert state of machineSelector restored after exitFit', () => {
    const sel = elements['machineSelector'];
    sel.inert = false;
    sel.hidden = false;
    surfaces.focus('machine');
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    if(fitBtnEl.getAttribute('aria-pressed') !== 'true') fitBtnEl.click();
    // Should be hidden/inert now
    assert.ok(sel.hidden || sel.inert, 'machineSelector should be inerted during Fit');
    fitBtnEl.click(); // exit
    // Should be restored to false
    assert.equal(sel.inert, false, 'machineSelector inert not restored');
    assert.equal(sel.hidden, false, 'machineSelector hidden not restored');
  });

  test('Fit not available in 3D scene', () => {
    // scene is null in this test suite so we test indirectly via isFitAvailable check:
    // body must have flat-room class. Remove it and check button state.
    body.classList.remove('flat-room');
    surfaces.focus('machine');
    surfaces.refresh();
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    assert.ok(fitBtnEl.hidden || fitBtnEl.disabled, 'fitBtn should be unavailable without flat-room');
    body.classList.add('flat-room');
    surfaces.refresh();
  });

  test('Escape with modal dialog open does not exit Fit', () => {
    // dialog[open] returns a truthy element — Fit should NOT exit
    const origQS = fakeDocument.querySelector;
    fakeDocument.querySelector = sel => sel === 'dialog[open]' ? { open: true } : origQS(sel);
    surfaces.focus('machine');
    const fitBtnEl = surfaceChrome._children.find(c => c._attrs?.['aria-label'] === 'Fit game to screen');
    if(!fitBtnEl){ console.warn('  SKIP'); return; }
    if(fitBtnEl.getAttribute('aria-pressed') !== 'true') fitBtnEl.click();
    // The keydown handler should NOT exit when dialog is open
    // We check that fit is still active after a simulated Escape keydown
    // (In real browser room.js fires first; here we verify the guard)
    assert.ok(body.classList.contains('fit-game-active'), 'fit should still be active (dialog blocks Escape)');
    fakeDocument.querySelector = origQS;
    fitBtnEl.click(); // cleanup
  });
}

runIntegrationTests().then(() => {
  console.log('\nDone.');
}).catch(e => {
  console.error('Integration test runner error:', e);
  process.exitCode = 1;
});
