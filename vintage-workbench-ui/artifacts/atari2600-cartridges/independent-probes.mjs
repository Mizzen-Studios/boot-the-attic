// Independent review probes. Run with the UI directory as argv[2]. No repository writes.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const root=path.resolve(process.argv[2] || process.cwd());
const local=file=>import(pathToFileURL(path.join(root,file)).href);
const {Board,Config}=await local('src/vendor/6502ts/hardware.mjs');
const {Atari2600Cartridge}=await local('src/emulators/atari2600-cartridge.mjs');
const {createAtari2600Core}=await local('src/emulators/atari2600-core.mjs');
for(const [scheme,banks,hotspot] of [['f8',2,0x1ff8],['f6',4,0x1ff6],['f4',8,0x1ff4]]) {
 const rom=new Uint8Array(banks*4096);
 for(let b=0;b<banks;b++) {
  rom.fill(b+0x40,b*4096,(b+1)*4096);
  rom.set([0,0xf0],b*4096+4092);
 }
 const cart=new Atari2600Cartridge(rom,{board:scheme});
 const board=new Board(Config.create({enableAudio:false,randomSeed:2600}),cart),bus=board.getBus();
 for(let b=0;b<banks;b++) {
  bus.write(hotspot+b,0);assert.equal(bus.peek(0x1300),b+0x40);
  for(let other=0;other<banks;other++) {
   bus.write((hotspot+other)&0xfff,0);bus.read((hotspot+other)&0xfff);
  }
  assert.equal(bus.peek(0x1300),b+0x40,`${scheme}: A12-clear aliases cannot change the bank`);
 }
 for(let mirror=0;mirror<8;mirror++)for(let b=0;b<banks;b++) {
  bus.read(hotspot+b+mirror*0x2000);
  assert.equal(bus.peek(0x1300),b+0x40,`${scheme}: read mirror ${mirror}, bank ${b}`);
  const next=(b+1)%banks;
  bus.write(hotspot+next+mirror*0x2000,0x5a);
  assert.equal(bus.peek(0x1300),next+0x40,`${scheme}: write mirror ${mirror}, bank ${next}`);
 }
 board.suspend();board.getTimer().stop();
 // Actual CPU selects bank zero and then stays in a loop that ignores Reset.
 // A mistaken cartridge power-cycle would return to the final bank and be detected.
 const code=[0x78,0xd8,0xad,hotspot&255,0x1f,0x4c,5,0xf0];
 for(let b=0;b<banks;b++)rom.set(code,b*4096);
 const core=createAtari2600Core(rom,{board:scheme});
 try {
  core.frame();assert.equal(core.read(0x1300),0x40,`${scheme}: CPU selected bank zero`);
  core.key('Enter',true);assert.equal(core.read(0x1300),0x40,`${scheme}: Reset press does not power-cycle cartridge`);
  core.frame();assert.equal(core.read(0x1300),0x40,`${scheme}: Reset held does not power-cycle cartridge`);
  core.key('Enter',false);core.frame();assert.equal(core.read(0x1300),0x40,`${scheme}: Reset release preserves bank zero`);
 } finally {core.dispose();}
 console.log(`PASS ${scheme.toUpperCase()}: A12 bus gating; all eight read/write CPU mirrors, all ${banks} banks; Reset press/hold/release retains CPU-selected nonstartup bank.`);
}
console.log('Independent review probes passed. Real CPU/bus under Node; no browser or physical-hardware claim.');
