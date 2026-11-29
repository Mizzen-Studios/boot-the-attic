'use strict';
// Capability wiring only: does not replace the actual compiler/runtime tests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/machine-catalog.js'), 'utf8')
  .replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
// Compilers, adapters and validators are lazy wrappers around import(). They are
// never identical to the loaded functions, so the test checks the enabled key set,
// that each entry is callable, and (with a synthetic import callback) that a call
// dispatches to the right module export. No real module or network is loaded.
const IDS = ['gameboy', 'nes', 'spectrum', 'c64', 'dos', 'atari', 'atari2600'];
const MODULES = {
  './compilers/browser-atari800-compiler.js': ['compileAtari800'],
  './compilers/browser-spectrum-compiler.js': ['compileSpectrum'],
  './compilers/browser-atari2600-compiler.js': ['compileAtari2600'],
  './compilers/browser-rgbds.js': ['compileGameBoy'],
  './compilers/browser-nasm.js': ['compileDos'],
  './compilers/browser-cc65.js': ['compileNes'],
  './compilers/browser-c64-compiler.js': ['compileC64'],
  './emulators/browser-atari800.js': ['createBrowserAtari800Adapter', 'validateAtari800Media'],
  './emulators/browser-spectrum.js': ['createBrowserSpectrumAdapter', 'validateSpectrumSnapshot'],
  './emulators/browser-atari2600.js': ['createBrowserAtari2600Adapter', 'validateAtari2600ROM'],
  './emulators/browser-dos.js': ['createBrowserDosAdapter'],
  './emulators/browser-gameboy.js': ['createBrowserGameBoyAdapter', 'validateGameBoyROM'],
  './emulators/browser-nes.js': ['createBrowserNesAdapter', 'validateNesROM'],
  './emulators/browser-c64.js': ['createBrowserC64Adapter'],
  './emulators/dos-media.mjs': ['validateDosExecutable'],
};
const EXPORT_BY_ID = {
  compilers: {atari: ['./compilers/browser-atari800-compiler.js', 'compileAtari800'], spectrum: ['./compilers/browser-spectrum-compiler.js', 'compileSpectrum'], atari2600: ['./compilers/browser-atari2600-compiler.js', 'compileAtari2600'], gameboy: ['./compilers/browser-rgbds.js', 'compileGameBoy'], dos: ['./compilers/browser-nasm.js', 'compileDos'], nes: ['./compilers/browser-cc65.js', 'compileNes'], c64: ['./compilers/browser-c64-compiler.js', 'compileC64']},
  adapters: {atari: ['./emulators/browser-atari800.js', 'createBrowserAtari800Adapter'], spectrum: ['./emulators/browser-spectrum.js', 'createBrowserSpectrumAdapter'], atari2600: ['./emulators/browser-atari2600.js', 'createBrowserAtari2600Adapter'], dos: ['./emulators/browser-dos.js', 'createBrowserDosAdapter'], gameboy: ['./emulators/browser-gameboy.js', 'createBrowserGameBoyAdapter'], nes: ['./emulators/browser-nes.js', 'createBrowserNesAdapter'], c64: ['./emulators/browser-c64.js', 'createBrowserC64Adapter']},
  validators: {atari: ['./emulators/browser-atari800.js', 'validateAtari800Media'], spectrum: ['./emulators/browser-spectrum.js', 'validateSpectrumSnapshot'], atari2600: ['./emulators/browser-atari2600.js', 'validateAtari2600ROM'], gameboy: ['./emulators/browser-gameboy.js', 'validateGameBoyROM'], nes: ['./emulators/browser-nes.js', 'validateNesROM']},
};
const sorted = list => [...list].sort();
const pendingDispatches = [];
for (const ready of [false, true]) for (const c64Ready of [false, true]) for (const atariReady of [false,true]) {
  const imports = [];
  const calls = [];
  const modules = {};
  for (const [specifier, names] of Object.entries(MODULES)) {
    modules[specifier] = {};
    for (const name of names) modules[specifier][name] = (...args) => { calls.push([name, args]); return `${name}:${args.join(',')}`; };
  }
  const context = vm.createContext({
    DEFAULT_DOS_ASM: 'bits 16\nint 0x20',
    // The two C64 validators must stay distinct so the strict comparison below is meaningful.
    validateC64PRG() {}, validateC64NativePRG() {},
    __import: async specifier => { imports.push(specifier); if (!modules[specifier]) throw new Error(`Unexpected import ${specifier}`); return modules[specifier]; },
  });
  vm.runInContext(source.replace(/\bimport\(/g, '__import(').replace(/const NES_READY = (true|false);/, `const NES_READY = ${ready};`).replace(/const C64_READY = (true|false);/, `const C64_READY = ${c64Ready};`).replace(/const ATARI2600_READY = (true|false);/, `const ATARI2600_READY = ${atariReady};`), context);
  const value = code => vm.runInContext(code, context);
  const enabled = IDS.filter(id => ({nes: ready, c64: c64Ready, atari2600: atariReady}[id] ?? true));
  assert.deepEqual(sorted(value('Object.keys(MACHINES)')), sorted(IDS));
  assert.deepEqual(sorted(value('Object.keys(compilers)')), sorted(enabled), 'exact compiler set');
  assert.deepEqual(sorted(value('Object.keys(adapters)')), sorted(enabled), 'exact adapter set');
  assert.deepEqual(sorted(value('Object.keys(adapterLoaders)')), sorted(enabled), 'exact adapter loader set');
  assert.deepEqual(sorted(value('Object.keys(validators)')), sorted(IDS), 'validators are always present');
  for (const table of ['compilers', 'adapters', 'adapterLoaders']) {
    for (const id of enabled) assert.equal(value(`typeof ${table}.${id}`), 'function', `${table}.${id} must be callable`);
  }
  for (const id of IDS) assert.equal(value(`typeof validators.${id}`), 'function', `validators.${id} must be callable`);
  for (const id of IDS) {
    const live = value(`MACHINES.${id}.live`);
    assert.equal(live, enabled.includes(id));
    assert.equal(value(`'${id}' in compilers`), live);
    assert.equal(value(`'${id}' in adapters`), live);
    assert.equal(value(`'${id}' in adapterLoaders`), live);
  }
  assert.equal(value('validators.c64 === validateC64NativePRG'), true, 'C64 native validator is the direct eager function, not a wrapper');
  assert.equal(value('validators.c64 === validateC64PRG'), false, 'Native imports use the broader validator without changing the compiler contract');
  assert.equal(value('MACHINES.dos.defaultSource'), 'bits 16\nint 0x20');
  assert.deepEqual(imports, [], 'nothing loads before first use');
  // Dispatch through the synthetic import callback: right module, right export, original arguments.
  const dispatch = async () => {
    for (const id of enabled) {
      const [compilerSpec, compilerName] = EXPORT_BY_ID.compilers[id];
      const before = imports.filter(s => s === compilerSpec).length;
      assert.equal(await value(`compilers.${id}('src', 1)`), `${compilerName}:src,1`);
      assert.equal(await value(`compilers.${id}('src', 2)`), `${compilerName}:src,2`);
      assert.equal(imports.filter(s => s === compilerSpec).length - before, 1, `${id} compiler module loads once`);
      const [adapterSpec, adapterName] = EXPORT_BY_ID.adapters[id];
      assert.equal(await value(`adapters.${id}('opts')`), `${adapterName}:opts`);
      assert.equal(await value(`adapterLoaders.${id}()`), modules[adapterSpec][adapterName], `${id} loader resolves the factory itself`);
    }
    for (const id of Object.keys(EXPORT_BY_ID.validators)) {
      const [spec, name] = EXPORT_BY_ID.validators[id];
      assert.equal(await value(`validators.${id}('bytes')`), `${name}:bytes`);
      assert.ok(imports.includes(spec));
    }
    // DOS imports are always checked as PROGRAM.COM (never as a standalone .EXE),
    // with the exact existing validateDosExecutable, a single caller argument and
    // one lazy module load.
    const dosSpec = './emulators/dos-media.mjs';
    const dosBefore = imports.filter(s => s === dosSpec).length;
    const callsBefore = calls.length;
    assert.equal(await value(`validators.dos('bytes', 'IGNORED.EXE')`), 'validateDosExecutable:bytes,PROGRAM.COM');
    assert.equal(await value(`validators.dos('more')`), 'validateDosExecutable:more,PROGRAM.COM');
    assert.deepEqual(calls.slice(callsBefore), [['validateDosExecutable', ['bytes', 'PROGRAM.COM']], ['validateDosExecutable', ['more', 'PROGRAM.COM']]]);
    assert.equal(imports.filter(s => s === dosSpec).length - dosBefore, 1, 'dos validator module loads once');
  };
  pendingDispatches.push(dispatch());
  assert.match(value('MACHINES.atari.runtime'), /Atari800 7.2.1/);
  assert.match(value('MACHINES.atari.info'), /native .XEX \+ D1 .ATR disks/);
  assert.equal(value('MACHINES.atari.extension'), 'xex');
  assert.equal(value('MACHINES.nes.live'), ready);
  assert.equal(value('MACHINES.nes.capability'), ready ? 'source-build-run-export' : 'planned');
  assert.equal(value('MACHINES.nes.extension'), 'nes');
  assert.equal(value('MACHINES.nes.language'), 'ca65 / 6502');
  assert.match(value('MACHINES.nes.info'), /NTSC NROM/);
  assert.equal(value('MACHINES.nes.sample'), './examples/lantern-patrol.asm');
  assert.equal(value('MACHINES.c64.live'), c64Ready);
  assert.equal(value('MACHINES.c64.capability'), c64Ready ? 'source-build-run-export' : 'planned');
  assert.equal(value('MACHINES.c64.extension'), 'prg');
  assert.equal(value('MACHINES.c64.language'), 'ca65 / 6510');
  assert.equal(value('MACHINES.c64.sample'), './examples/firefly-field.asm');
  assert.equal(value('MACHINES.atari2600.live'), atariReady);
  assert.equal(value('MACHINES.atari2600.extension'), 'a26');
}
Promise.all(pendingDispatches).then(() => {
  console.log('Machine catalog: seven machines, exact enabled sets, callable lazy wrappers, synthetic-import dispatch, strict C64 validator identity and all readiness gate states passed.');
}, error => { console.error(error); process.exitCode = 1; });
