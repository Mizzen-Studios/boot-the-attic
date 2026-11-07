import {createBrowserAtari800Adapter, validateAtari800Media} from './emulators/browser-atari800.js';
import {compileAtari800} from './compilers/browser-atari800-compiler.js';
import {createBrowserSpectrumAdapter, validateSpectrumSnapshot} from './emulators/browser-spectrum.js';
import {compileSpectrum} from './compilers/browser-spectrum-compiler.js';
import { createBrowserDosAdapter } from './emulators/browser-dos.js';
import { createBrowserGameBoyAdapter, validateGameBoyROM } from './emulators/browser-gameboy.js';
import { compileGameBoy } from './compilers/browser-rgbds.js';
import { compileDos, DEFAULT_DOS_ASM } from './compilers/browser-nasm.js';
import { createBrowserNesAdapter, validateNesROM } from './emulators/browser-nes.js';
import { compileNes } from './compilers/browser-cc65.js';
import {validateC64NativePRG} from './emulators/c64-media.mjs';
import { createBrowserC64Adapter, validateC64PRG } from './emulators/browser-c64.js';
import { compileC64 } from './compilers/browser-c64-compiler.js';

import {createBrowserAtari2600Adapter, validateAtari2600ROM} from './emulators/browser-atari2600.js';
import {compileAtari2600} from './compilers/browser-atari2600-compiler.js';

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
export const compilers = {atari:compileAtari800,spectrum:compileSpectrum,...(ATARI2600_READY ? {atari2600:compileAtari2600} : {}),gameboy: compileGameBoy, dos:compileDos, ...(NES_READY ? {nes:compileNes} : {}), ...(C64_READY ? {c64:compileC64} : {})};
export const adapters = {atari:createBrowserAtari800Adapter,spectrum:createBrowserSpectrumAdapter,...(ATARI2600_READY ? {atari2600:createBrowserAtari2600Adapter} : {}),dos:createBrowserDosAdapter, gameboy:createBrowserGameBoyAdapter, ...(NES_READY ? {nes:createBrowserNesAdapter} : {}), ...(C64_READY ? {c64:createBrowserC64Adapter} : {})};

export const validators = {atari:validateAtari800Media,spectrum:validateSpectrumSnapshot,atari2600:validateAtari2600ROM,gameboy:validateGameBoyROM, nes:validateNesROM, c64:validateC64NativePRG};
