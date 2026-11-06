import { createBrowserDosAdapter } from './emulators/browser-dos.js';
import { createBrowserGameBoyAdapter, validateGameBoyROM } from './emulators/browser-gameboy.js';
import { compileGameBoy } from './compilers/browser-rgbds.js';
import { compileDos, DEFAULT_DOS_ASM } from './compilers/browser-nasm.js';
import { createBrowserNesAdapter, validateNesROM } from './emulators/browser-nes.js';
import { compileNes } from './compilers/browser-cc65.js';
import { createBrowserC64Adapter, validateC64PRG } from './emulators/browser-c64.js';
import { compileC64 } from './compilers/browser-c64-compiler.js';

// Enable only after the real compiler and runtime integration tests pass.
export const NES_READY = true;
export const C64_READY = true;

// Explicit capabilities, never a simulated fallback for a missing runtime.
export const MACHINES = Object.freeze({
  gameboy: {name:'Nintendo Game Boy',title:'A whole world in your hands.',era:'1989 / 8-BIT',info:'RGBDS assembly · browser WASM · native .GB cartridges',file:'GARDEN.ASM',language:'RGBDS / SM83',live:true,extension:'gb',sample:'./examples/ghost-garden.asm',runtime:'binjgb',capability:'source-build-run-export'},
  dos: {name:'IBM-compatible PC',title:'The personal computer.',era:'1981 / 16-BIT',info:'NASM 8086 assembly · browser DOSBox · native .COM exports',file:'KEYPROOF.ASM',language:'NASM / 8086',live:true,extension:'com',sample:'./programs/dos/KEYPROOF.asm',defaultSource:DEFAULT_DOS_ASM,runtime:'DOSBox',capability:'source-build-run-export'},
  c64: {name:'Commodore 64',title:'A home-computing classic.',era:'1982 / 8-BIT',info:C64_READY?'ca65 assembly · PAL C64 WASM · native .PRG programs':'Planned · ca65 / C64 integration under validation',file:'FIREFLY.ASM',language:'ca65 / 6510',live:C64_READY,extension:'prg',sample:'./examples/firefly-field.asm',runtime:'chips WASM (PAL C64)',capability:C64_READY?'source-build-run-export':'planned'},
  atari: {name:'Atari 800',title:'A different kind of play.',era:'1979 / 8-BIT',info:'Planned · archive preview · no runtime or compiler',file:'PROJECT NOTES',language:'PREVIEW ONLY',live:false,capability:'planned'},
  nes: {name:'Nintendo Entertainment System',title:'An adventure on the big screen.',era:'1985 / 8-BIT',info:NES_READY?'ca65 assembly · browser NES · NTSC NROM .NES cartridges':'Planned · ca65 / NTSC NROM integration under validation',file:'LANTERN.ASM',language:'ca65 / 6502',live:NES_READY,extension:'nes',sample:'./examples/lantern-patrol.asm',runtime:'JSNES',capability:NES_READY?'source-build-run-export':'planned'},
});
// Add a compiler here only when its real browser implementation is available.
export const compilers = {gameboy: compileGameBoy, dos:compileDos, ...(NES_READY ? {nes:compileNes} : {}), ...(C64_READY ? {c64:compileC64} : {})};
export const adapters = {dos:createBrowserDosAdapter, gameboy:createBrowserGameBoyAdapter, ...(NES_READY ? {nes:createBrowserNesAdapter} : {}), ...(C64_READY ? {c64:createBrowserC64Adapter} : {})};

export const validators = {gameboy:validateGameBoyROM, nes:validateNesROM, c64:validateC64PRG};
