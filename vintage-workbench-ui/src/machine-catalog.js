// Only this constant and the small C64 PRG check are loaded statically. The
// DOS default source is needed synchronously for the controller defaults, and
// it lives in the NASM compiler module, so that one module stays eager.
// Every compiler and emulator below loads through import() on first use.
import { DEFAULT_DOS_ASM } from './compilers/dos-default-source.mjs';
import {validateC64NativePRG} from './emulators/c64-media.mjs';

/**
 * Cache a dynamic import. A failed load is retried once immediately, then the
 * cache is cleared so a later call starts a fresh attempt.
 * @template T
 * @param {() => Promise<T>} load
 * @returns {() => Promise<T>}
 */
function memo(load) {
  /** @type {Promise<T> | null} */
  let pending = null;
  return () => {
    if (!pending) {
      const attempt = (async () => {
        try { return await load(); } catch { return await load(); }
      })();
      pending = attempt;
      attempt.catch(() => { if (pending === attempt) pending = null; });
    }
    return pending;
  };
}

/**
 * Wrap a loader as an async function with the original call signature.
 * @template {(...args: never[]) => unknown} F
 * @param {() => Promise<F>} load
 * @returns {(...args: Parameters<F>) => Promise<Awaited<ReturnType<F>>>}
 */
function lazy(load) {
  return async (...args) => {
    const fn = /** @type {(...values: Parameters<F>) => Awaited<ReturnType<F>>} */ (/** @type {unknown} */ (await load()));
    return fn(...args);
  };
}

const compilerImports = {
  atari: memo(() => import('./compilers/browser-atari800-compiler.js').then(m => m.compileAtari800)),
  spectrum: memo(() => import('./compilers/browser-spectrum-compiler.js').then(m => m.compileSpectrum)),
  atari2600: memo(() => import('./compilers/browser-atari2600-compiler.js').then(m => m.compileAtari2600)),
  gameboy: memo(() => import('./compilers/browser-rgbds.js').then(m => m.compileGameBoy)),
  dos: memo(() => import('./compilers/browser-nasm.js').then(m => m.compileDos)),
  nes: memo(() => import('./compilers/browser-cc65.js').then(m => m.compileNes)),
  c64: memo(() => import('./compilers/browser-c64-compiler.js').then(m => m.compileC64)),
};
const adapterImports = {
  atari: memo(() => import('./emulators/browser-atari800.js').then(m => m.createBrowserAtari800Adapter)),
  spectrum: memo(() => import('./emulators/browser-spectrum.js').then(m => m.createBrowserSpectrumAdapter)),
  atari2600: memo(() => import('./emulators/browser-atari2600.js').then(m => m.createBrowserAtari2600Adapter)),
  dos: memo(() => import('./emulators/browser-dos.js').then(m => m.createBrowserDosAdapter)),
  gameboy: memo(() => import('./emulators/browser-gameboy.js').then(m => m.createBrowserGameBoyAdapter)),
  nes: memo(() => import('./emulators/browser-nes.js').then(m => m.createBrowserNesAdapter)),
  c64: memo(() => import('./emulators/browser-c64.js').then(m => m.createBrowserC64Adapter)),
};

// Enable only after the real compiler and runtime integration tests pass.
export const NES_READY = true;
export const C64_READY = true;
export const ATARI2600_READY = true;

// Explicit capabilities, never a simulated fallback for a missing runtime.
export const MACHINES = Object.freeze({
  spectrum: {name:'ZX Spectrum 48K',title:'Color beyond the ordinary.',era:'1982 / 8-BIT',info:'Z80 subset assembly · 48K .SNA / .Z80 · optional local firmware',file:'LIGHTS.ASM',language:'Z80 subset',live:true,extension:'sna',sample:'./examples/spectrum-lights.asm',runtime:'MIT Z80 / focused Spectrum 48K',capability:'source-build-run-export'},
  gameboy: {name:'Nintendo Game Boy',title:'A whole world in your hands.',era:'1989 / 8-BIT',info:'RGBDS assembly · browser WASM · native .GB cartridges',file:'GARDEN.ASM',language:'RGBDS / SM83',live:true,extension:'gb',sample:'./examples/ghost-garden.asm',runtime:'binjgb',capability:'source-build-run-export'},
  dos: {name:'IBM-compatible PC',title:'The personal computer.',era:'1981 / 16-BIT',info:'NASM 8086 assembly · browser v86 + FreeDOS · native .COM exports',file:'KEYPROOF.ASM',language:'NASM / 8086',live:true,extension:'com',sample:'./programs/dos/KEYPROOF.asm',defaultSource:DEFAULT_DOS_ASM,runtime:'v86 + FreeDOS',capability:'source-build-run-export'},
  c64: {name:'Commodore 64',title:'A home-computing classic.',era:'1982 / 8-BIT',info:C64_READY?'ca65 assembly · chips homebrew / VICE compatibility · local media':'Planned · ca65 / C64 integration under validation',file:'FIREFLY.ASM',language:'ca65 / 6510',live:C64_READY,extension:'prg',sample:'./examples/firefly-field.asm',runtime:'chips PAL / optional VICE PAL-NTSC',capability:C64_READY?'source-build-run-export':'planned'},
  atari2600: {name:'Atari 2600 VCS',title:'Make every scanline count.',era:'1977 / 8-BIT',info:ATARI2600_READY?'ca65 assembly · browser 6502.ts · NTSC 2K/4K/F8/F6/F4 .A26 imports':'Planned · Atari 2600 integration under validation',file:'SIGNAL.ASM',language:'ca65 / 6507',live:ATARI2600_READY,extension:'a26',sample:'./examples/signal-garden.asm',runtime:'6502.ts (NTSC 2K/4K/F8/F6/F4)',capability:ATARI2600_READY?'source-build-run-export':'planned'},
  atari: {name:'Atari 800',title:'A different kind of play.',era:'1979 / 8-BIT',info:'ca65 assembly · Atari800 + replacement OS/BASIC · native .XEX + D1 .ATR disks',file:'BEACON.ASM',language:'ca65 / 6502',live:true,extension:'xex',sample:'./examples/beacon-pond.asm',runtime:'Atari800 7.2.1 / replacement OS+BASIC',capability:'source-build-run-export'},
  nes: {name:'Nintendo Entertainment System',title:'An adventure on the big screen.',era:'1985 / 8-BIT',info:NES_READY?'ca65 NROM builds · browser NES · NTSC NROM/MMC1/UxROM/CNROM/MMC3/AxROM imports':'Planned · ca65 / NTSC NROM integration under validation',file:'LANTERN.ASM',language:'ca65 / 6502',live:NES_READY,extension:'nes',sample:'./examples/lantern-patrol.asm',runtime:'JSNES',capability:NES_READY?'source-build-run-export':'planned'},
});
// Add a compiler here only when its real browser implementation is available.
// Entries keep their original arguments but return a Promise, because the
// module loads on first call. Key presence still reports availability.
export const compilers = {atari:lazy(compilerImports.atari),spectrum:lazy(compilerImports.spectrum),...(ATARI2600_READY ? {atari2600:lazy(compilerImports.atari2600)} : {}),gameboy:lazy(compilerImports.gameboy), dos:lazy(compilerImports.dos), ...(NES_READY ? {nes:lazy(compilerImports.nes)} : {}), ...(C64_READY ? {c64:lazy(compilerImports.c64)} : {})};
// Resolve the adapter factory itself, so a caller can finish loading before it
// commits to a state change and then create the adapter synchronously.
export const adapterLoaders = {atari:adapterImports.atari,spectrum:adapterImports.spectrum,...(ATARI2600_READY ? {atari2600:adapterImports.atari2600} : {}),dos:adapterImports.dos, gameboy:adapterImports.gameboy, ...(NES_READY ? {nes:adapterImports.nes} : {}), ...(C64_READY ? {c64:adapterImports.c64} : {})};
export const adapters = {atari:lazy(adapterImports.atari),spectrum:lazy(adapterImports.spectrum),...(ATARI2600_READY ? {atari2600:lazy(adapterImports.atari2600)} : {}),dos:lazy(adapterImports.dos), gameboy:lazy(adapterImports.gameboy), ...(NES_READY ? {nes:lazy(adapterImports.nes)} : {}), ...(C64_READY ? {c64:lazy(adapterImports.c64)} : {})};

// Validators return a Promise (the format check runs after the module loads),
// except C64, whose validator is already loaded. Await every result.
export const validators = {
  atari:lazy(memo(() => import('./emulators/browser-atari800.js').then(m => m.validateAtari800Media))),
  spectrum:lazy(memo(() => import('./emulators/browser-spectrum.js').then(m => m.validateSpectrumSnapshot))),
  atari2600:lazy(memo(() => import('./emulators/browser-atari2600.js').then(m => m.validateAtari2600ROM))),
  gameboy:lazy(memo(() => import('./emulators/browser-gameboy.js').then(m => m.validateGameBoyROM))),
  nes:lazy(memo(() => import('./emulators/browser-nes.js').then(m => m.validateNesROM))),
  // The shared room launches every DOS import as PROGRAM.COM and accepts only .COM.
  // Standalone .EXE rules stay in validateDosExecutable and are not used here.
  dos:lazy(memo(() => import('./emulators/dos-media.mjs').then(m => bytes => m.validateDosExecutable(bytes, 'PROGRAM.COM')))),
  c64:validateC64NativePRG,
};
