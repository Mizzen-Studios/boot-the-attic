'use strict';
// Capability wiring only: does not replace the actual compiler/runtime tests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/machine-catalog.js'), 'utf8')
  .replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
for (const ready of [false, true]) for (const c64Ready of [false, true]) for (const atariReady of [false,true]) {
  const context = vm.createContext({
    compileAtari800() {}, createBrowserAtari800Adapter() {}, validateAtari800Media() {},
    compileSpectrum() {}, createBrowserSpectrumAdapter() {}, validateSpectrumSnapshot() {},
    compileAtari2600() {}, createBrowserAtari2600Adapter() {}, validateAtari2600ROM() {},
    DEFAULT_DOS_ASM: 'bits 16\nint 0x20',
    createBrowserDosAdapter() {}, createBrowserGameBoyAdapter() {}, createBrowserNesAdapter() {}, createBrowserC64Adapter() {},
    validateGameBoyROM() {}, validateNesROM() {}, compileGameBoy() {}, compileDos() {}, compileNes() {}, compileC64() {}, validateC64PRG() {}, validateC64NativePRG() {},
  });
  vm.runInContext(source.replace(/const NES_READY = (true|false);/, `const NES_READY = ${ready};`).replace(/const C64_READY = (true|false);/, `const C64_READY = ${c64Ready};`).replace(/const ATARI2600_READY = (true|false);/, `const ATARI2600_READY = ${atariReady};`), context);
  const value = code => vm.runInContext(code, context);
  assert.equal(value('Object.keys(MACHINES).length'), 7);
  assert.equal(value('validators.atari === validateAtari800Media'), true);
  assert.match(value('MACHINES.atari.runtime'), /Atari800 7.2.1/);
  assert.match(value('MACHINES.atari.info'), /native .XEX \+ D1 .ATR disks/);
  assert.equal(value('MACHINES.atari.extension'), 'xex');
  assert.equal(value('MACHINES.nes.live'), ready);
  assert.equal(value('MACHINES.nes.capability'), ready ? 'source-build-run-export' : 'planned');
  assert.equal(value('MACHINES.nes.extension'), 'nes');
  assert.equal(value('MACHINES.nes.language'), 'ca65 / 6502');
  assert.match(value('MACHINES.nes.info'), /NTSC NROM/);
  assert.equal(value('MACHINES.nes.sample'), './examples/lantern-patrol.asm');
  assert.equal(value('validators.nes === validateNesROM'), true);
  assert.equal(value('compilers.nes === compileNes'), ready);
  assert.equal(value('adapters.nes === createBrowserNesAdapter'), ready);
  assert.equal(value('MACHINES.c64.live'), c64Ready);
  assert.equal(value('MACHINES.c64.capability'), c64Ready ? 'source-build-run-export' : 'planned');
  assert.equal(value('MACHINES.c64.extension'), 'prg');
  assert.equal(value('MACHINES.c64.language'), 'ca65 / 6510');
  assert.equal(value('MACHINES.c64.sample'), './examples/firefly-field.asm');
  assert.equal(value('validators.c64 === validateC64NativePRG'), true);
  assert.equal(value('validators.c64 === validateC64PRG'), false, 'Native imports use the broader validator without changing the compiler contract');
  assert.equal(value('compilers.c64 === compileC64'), c64Ready);
  assert.equal(value('adapters.c64 === createBrowserC64Adapter'), c64Ready);
  assert.equal(value('MACHINES.atari2600.live'),atariReady);
  assert.equal(value('MACHINES.atari2600.extension'),'a26');
  assert.equal(value('validators.atari2600 === validateAtari2600ROM'),true);
  assert.equal(value('compilers.atari2600 === compileAtari2600'),atariReady);
  assert.equal(value('adapters.atari2600 === createBrowserAtari2600Adapter'),atariReady);
  for (const id of ['gameboy', 'dos', 'nes', 'c64', 'atari', 'atari2600', 'spectrum']) {
    const live = value(`MACHINES.${id}.live`);
    assert.equal(value(`typeof compilers.${id} === 'function'`), live);
    assert.equal(value(`typeof adapters.${id} === 'function'`), live);
  }
}
console.log('Machine catalog: seven machines, native formats, validators and all readiness gate states passed.');
