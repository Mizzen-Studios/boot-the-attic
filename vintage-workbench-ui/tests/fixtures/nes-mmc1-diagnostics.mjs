// Original explicit-byte 6502 diagnostic builder. The CPU itself copies the
// probe from cartridge to internal RAM, allowing every PRG mode to be switched
// without changing the instructions currently executing. No third-party ROM.
import {cartridge} from './nes-mapper-diagnostics.mjs';
export function mmc1Diagnostic(build, {prg = 16, chr = 0} = {}) {
  const rom = cartridge(1, prg, chr), bytes = [], ram = 0x0200;
  const lda = value => bytes.push(0xa9, value & 255);
  const sta = address => bytes.push(0x8d, address & 255, address >> 8);
  const load = address => bytes.push(0xad, address & 255, address >> 8);
  const store = (address, value) => { lda(value); sta(address); };
  const sample = (address, index) => { load(address); bytes.push(0x85, index); };
  const serial = (address, value) => { for (let bit = 0; bit < 5; bit++) store(address, value >>> bit & 1); };
  const ppuAddress = address => { load(0x2002); store(0x2006,address >> 8); store(0x2006,address & 255); };
  const ppuSample = (address, index) => { ppuAddress(address); load(0x2007); sample(0x2007,index); };
  const ppuStore = (address,value) => { ppuAddress(address); store(0x2007,value); };
  bytes.push(0x78,0xd8,0xa2,0xff,0x9a); // SEI, CLD, LDX #$FF, TXS.
  build({bytes,lda,sta,load,store,sample,serial,ppuAddress,ppuSample,ppuStore});
  store(0x007f,0xa5);
  const end = ram + bytes.length; bytes.push(0x4c,end & 255,end >> 8);
  if(bytes.length > 1536)throw new Error('Probe exceeds internal RAM allocation.');
  for(let bank=0;bank<prg;bank++)rom[16+bank*16384]=0x20+bank;
  for(let bank=0;bank<chr*2;bank++)rom.fill(0x40+bank,16+prg*16384+bank*4096,16+prg*16384+(bank+1)*4096);
  const last = 16+(prg-1)*16384;
  rom[last+0x2fff]=0; rom[last+0x2ffe]=0x7f; // INC write-suppression/reset probes.
  rom.set(bytes,last+0x0400);
  const boot=[];
  for(let page=0;page<Math.ceil(bytes.length/256);page++)boot.push(0xa2,0,0xbd,0,0xc4+page,0x9d,0,2+page,0xe8,0xd0,0xf7);
  boot.push(0x4c,0,2); rom.set(boot,last+0x100);
  for(let offset=0x3ffa;offset<0x4000;offset+=2){rom[last+offset]=0;rom[last+offset+1]=0xc1;}
  return rom;
}
