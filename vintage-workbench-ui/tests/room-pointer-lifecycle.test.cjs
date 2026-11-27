'use strict';
// Lifecycle regression for the real createRoomPointerControls export.
// Deterministic canvas/document/window doubles; not browser or device verification.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/room-pointer-controls.js'), 'utf8')
  .replace(/export function /g, 'function ');
const createRoomPointerControls = vm.runInNewContext(source + '\n;createRoomPointerControls', {});

function targetDouble(extra = {}) {
  const map = new Map();
  return Object.assign({
    addEventListener(type, fn) { if (!map.has(type)) map.set(type, []); map.get(type).push(fn); },
    removeEventListener(type, fn) { map.set(type, (map.get(type) || []).filter(f => f !== fn)); },
    count() { let n = 0; for (const list of map.values()) n += list.length; return n; },
    run(type, event) { for (const fn of [...(map.get(type) || [])]) { fn(event); if (event.immediate) break; } },
  }, extra);
}

function makeEvent(props) {
  const event = {
    button: 0, isPrimary: true, pointerType: 'touch', buttons: 1, detail: 0, cancelable: true,
    clientX: 0, clientY: 0, defaultPrevented: false, immediate: false, ...props,
  };
  event.preventDefault = () => { event.defaultPrevented = true; };
  event.stopPropagation = () => {};
  event.stopImmediatePropagation = () => { event.immediate = true; };
  return event;
}

function fixture(options = {}) {
  const captured = new Set();
  const canvas = targetDouble({
    style: {}, captured,
    setPointerCapture(id) { captured.add(id); },
    hasPointerCapture(id) { return captured.has(id); },
    releasePointerCapture(id) { captured.delete(id); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 300 }; },
  });
  const document = targetDouble({ hidden: false });
  const window = targetDouble();
  const looks = [], keys = [], taps = [];
  const controls = createRoomPointerControls(canvas, {
    hit: () => null,
    canDrag: () => true,
    canBackgroundTap: () => true,
    onLook: (x, y, active) => looks.push([x, y, active]),
    onBackgroundTap: () => taps.push(true),
    keyAt: event => event.key === undefined ? null : event.key,
    onKey: (code, down) => keys.push([code, down]),
    document, window, ...options,
  });
  const api = {
    canvas, document, window, controls, looks, keys, taps,
    down(props) { const e = makeEvent(props); document.run('pointerdown', e); canvas.run('pointerdown', e); return e; },
    canvasEvent(type, props) { const e = makeEvent(props); canvas.run(type, e); return e; },
    click(props) {
      const e = makeEvent({ detail: 1, ...props });
      document.run('click', e);
      if (!e.immediate) canvas.run('click', e);
      return e;
    },
  };
  return api;
}

test('pointercancel for another pointer leaves the active gesture alone; its own cancel ends it', () => {
  const f = fixture();
  f.down({ pointerId: 1, clientX: 10, clientY: 10 });
  f.canvasEvent('pointercancel', { pointerId: 9 });
  assert.equal(f.canvas.captured.has(1), true);
  f.canvasEvent('pointercancel', { pointerId: 1 });
  assert.equal(f.canvas.captured.size, 0);
  assert.deepEqual(f.looks.at(-1), [0, 0, false]);
  // A late pointerup for the cancelled pointer must not produce a tap.
  f.canvasEvent('pointerup', { pointerId: 1, clientX: 10, clientY: 10 });
  f.click({ pointerId: 1 });
  assert.equal(f.taps.length, 0);
});

test('lostpointercapture releases a held key exactly once', () => {
  const f = fixture();
  f.down({ pointerId: 4, key: 'KeyA' });
  f.canvasEvent('lostpointercapture', { pointerId: 4 });
  f.canvasEvent('pointercancel', { pointerId: 4 });
  f.canvasEvent('pointerup', { pointerId: 4 });
  assert.deepEqual(f.keys, [['KeyA', true], ['KeyA', false]]);
});

test('teardown target drag does not activate the board or part under release', () => {
  const picked = [];
  const f = fixture({
    canDrag: () => false,
    protectTargetPress: () => true,
    hit: e => () => picked.push(e.clientX < 30 ? 'part A' : 'part B'),
  });
  const a = {pointerId: 1, clientX: 20};
  const b = {pointerId: 1, clientX: 42};
  f.down(a);
  f.canvasEvent('pointerup', b); // final move can be coalesced by the browser
  assert.equal(f.click(b).defaultPrevented, true);
  assert.deepEqual(picked, []);
  f.down(a);
  f.canvasEvent('pointermove', b);
  f.canvasEvent('pointerup', a);
  assert.equal(f.click(a).defaultPrevented, true);
  assert.deepEqual(picked, []);
  f.down(a);
  f.canvasEvent('pointerup', {...a,clientX:22});
  assert.equal(f.click({...a,clientX:22}).defaultPrevented, false);
  assert.deepEqual(picked, ['part A']);
  assert.equal(f.canvas.captured.size, 0);
  assert.deepEqual(f.taps, []);
  assert.deepEqual(f.looks, []);
});

test('pointer events without an ID do not resolve a missing press as active',()=>{
 const f=fixture({protectTargetPress:()=>true});
 assert.doesNotThrow(()=>f.canvasEvent('pointermove',{clientX:33,clientY:27}));
 assert.doesNotThrow(()=>f.canvasEvent('pointerup',{clientX:33,clientY:27}));
 assert.doesNotThrow(()=>f.canvasEvent('pointercancel',{}));
 assert.deepEqual(f.taps,[]);
});

test('normal implicit touch capture release does not discard a component tap',()=>{
 const picked=[];
 const f=fixture({canDrag:()=>false,protectTargetPress:()=>true,hit:()=>()=>picked.push(true)});
 const finger={pointerId:7,clientX:180,clientY:110};
 f.down(finger);
 f.canvasEvent('pointerup',finger);
 // Chrome releases implicit touch capture between pointerup and click.
 f.canvasEvent('lostpointercapture',finger);
 assert.equal(f.click(finger).defaultPrevented,false);
 assert.equal(picked.length,1);
 f.down(finger);
 f.canvasEvent('lostpointercapture',finger);
 f.canvasEvent('pointerup',finger);
 assert.equal(f.click(finger).defaultPrevented,true,'premature capture loss cancels the hit');
 assert.equal(picked.length,1);
});

test('tool touch retains the pressed action through a camera reset and does not double-fire',()=>{
 let calls=0, hit;
 const action=()=>calls++;
 hit=action;
 const f=fixture({hit:()=>hit,latchTouchAction:candidate=>candidate===action});
 const at={pointerId:11,clientX:40,clientY:45};
 f.down(at);
 f.controls.cancel();
 hit=null; // pose moved before the browser synthesized click
 f.canvasEvent('pointerup',at);
 assert.equal(calls,1);
 assert.equal(f.click(at).defaultPrevented,true);
 assert.equal(calls,1);
});

test('dragging, cancellation and Escape never open the latched tool',()=>{
 let calls=0;
 const action=()=>calls++;
 const f=fixture({hit:()=>action,latchTouchAction:()=>true});
 for(const abort of ['move','cancel','escape']){
  const at={pointerId:12,clientX:40,clientY:45};
  f.down(at);
  if(abort==='move')f.canvasEvent('pointermove',{...at,clientX:80});
  if(abort==='cancel')f.canvasEvent('pointercancel',at);
  if(abort==='escape')f.document.run('keydown',makeEvent({key:'Escape'}));
  f.canvasEvent('pointerup',at);
  f.click(at);
  assert.equal(calls,0,abort);
 }
});
