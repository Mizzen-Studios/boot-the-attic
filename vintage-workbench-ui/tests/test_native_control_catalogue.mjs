import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Execute the production closure without WebGL: control catalogues depend on
// scene visibility and labels, never on the renderer or projected coordinates.
const source = readFileSync(new URL('../src/room-scene.js', import.meta.url), 'utf8');
const start = source.indexOf('  let nativeControlMachine = null;');
const end = source.indexOf('  function physicalControlPoints()', start);
assert.ok(start > 0 && end > start, 'production catalogue closure exists');
function harness() {
  let traversals = 0;
  const c64 = { visible: false }, dos = { visible: true }, stick = { visible: false };
  const key = (code, parent, legend) => ({ code, object: { visible: true, parent, userData: { legend } } });
  const state = {
    machine: 'dos',
    controlRegions: [key('KeyA', dos, 'A'), key('ShiftLeft', dos, 'SHIFT'), key('ShiftRight', dos, 'SHIFT'), key('Numpad0', dos, '0'), key('C64Space', c64), key('C64Space', c64)],
    gameboyButtons: [key('KeyZ', null), key('KeyX', null)],
    joystickControls: [{ group: stick }],
    keyShort: code => code,
    visible: object => { traversals++; for (let node=object; node; node=node.parent) if (!node.visible) return false; return true; }
  };
  vm.createContext(state);
  vm.runInContext(source.slice(start, end) + '\nthis.catalogue=nativeControlKeys;', state);
  return { state, dos, c64, stick, traversals: () => traversals };
}
const plain = value => JSON.parse(JSON.stringify(value));

test('unchanged RAF reads reuse the catalogue without scene traversals', () => {
  const h = harness(), first = h.state.catalogue(), visits = h.traversals();
  assert.ok(visits > 0);
  for (let frame=0; frame<600; frame++) assert.equal(h.state.catalogue(), first);
  assert.equal(h.traversals(), visits);
  assert.deepEqual(plain(first), [
    {code:'KeyA',label:'A'}, {code:'ShiftLeft',label:'Left SHIFT'},
    {code:'ShiftRight',label:'Right SHIFT'}, {code:'Numpad0',label:'Keypad 0'}
  ]);
});
test('machine changes rebuild visible keys, deduplicate and preserve joystick labels', () => {
  const h=harness(), dosKeys=h.state.catalogue();
  h.dos.visible=false; h.c64.visible=true; h.stick.visible=true; h.state.machine='c64';
  const keys=h.state.catalogue();
  assert.notEqual(keys,dosKeys);
  assert.deepEqual(plain(keys), [
    {code:'C64Space',label:'SPACE'}, {code:'ArrowUp',label:'Joystick ↑'},
    {code:'ArrowDown',label:'Joystick ↓'}, {code:'ArrowLeft',label:'Joystick ←'}, {code:'ArrowRight',label:'Joystick →'}
  ]);
  h.dos.visible=true; h.c64.visible=false; h.stick.visible=false; h.state.machine='dos';
  assert.deepEqual(plain(h.state.catalogue()),plain(dosKeys));
});
test('handheld uses its own button catalogue rather than desktop keys', () => {
  const h=harness(); h.state.catalogue(); h.state.machine='gameboy'; h.dos.visible=false;
  assert.deepEqual(plain(h.state.catalogue()),[{code:'KeyZ',label:'A'},{code:'KeyX',label:'B'}]);
});
