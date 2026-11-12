import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {generateVCSWorld} from '../src/world-foundry-vcs.mjs';
import {compileAtari2600InWorker} from '../src/compilers/atari2600-compiler-core.mjs';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
const tiles=Array(192).fill(0);tiles[18]=1;tiles[33]=2;tiles[34]=3;
const tilePixels=Array.from({length:6},()=>Array(64).fill(0));tilePixels[5]=Array.from({length:64},(_,i)=>(i%8===0||i%8===7)?0:3);
const input={world:{tiles,start:17},pixels:tilePixels[5],signalCount:1,exit:34,tilePixels};
const wasmBinary={};for(const name of ['ca65','ld65'])wasmBinary[name]=await readFile(new URL(`../src/vendor/cc65/${name}.wasm`,import.meta.url));
test('VCS real ca65 ROM and genuine CPU/TIA movement, collision, collect, win, restart',async()=>{
 const {program}=await compileAtari2600InWorker(generateWorldSource('atari2600',input.pixels,input.world).source,{wasmBinary});assert.equal(program.length,4096);
 const c=createAtari2600Core(program);
 try{
 c.frame(3);for(let i=0;i<12;i++)assert.equal(c.frame().scanlines,262,'stable NTSC frame');
 assert.equal(c.read(0x80),17);assert.equal(c.read(0x81),1);
 const f=c.frame();const colors=new Map();for(let i=0;i<f.rgba.length;i+=4){const k=Array.from(f.rgba.slice(i,i+3)).join(',');colors.set(k,(colors.get(k)||0)+1);}assert.equal(colors.get('252,252,84'),48,'authored six-column player rendered for eight rows');
 assert.equal(colors.get('66,72,200'),168,'wall and signal both visible');
 const red=[];for(let y=0;y<192;y++)for(let x=0;x<160;x++){let i=(y*160+x)*4;if(f.rgba[i]===200&&f.rgba[i+1]===72)red.push(x);}assert.equal(Math.min(...red),32,'exit aligns with its map column');assert.equal(Math.max(...red),39);
 const press=k=>{c.key(k,true);c.frame(2);c.key(k,false);c.frame(2);};
 press('ArrowRight');assert.equal(c.read(0x80),17,'wall blocks');
 press('ArrowUp');press('ArrowRight');press('ArrowRight');press('ArrowDown');press('ArrowDown');press('ArrowLeft');assert.equal(c.read(0x80),35,'locked exit blocks');
 press('Space');
 press('ArrowDown');assert.equal(c.read(0x80),33);assert.equal(c.read(0x81),0,'signal collected');
 press('ArrowUp');press('ArrowDown');assert.equal(c.read(0x81),0,'collected once');
 press('ArrowRight');assert.equal(c.read(0x80),34);assert.equal(c.read(0x82),1,'win');
 press('ArrowRight');assert.equal(c.read(0x80),34,'win freezes');
 press('Space');assert.equal(c.read(0x80),17);assert.equal(c.read(0x81),1);
assert.equal(c.read(0x82),0);
 c.key('ArrowLeft',true);c.frame(3);assert.equal(c.read(0x80),16,'held movement only one step');c.releaseKeys();
 }finally{c.dispose();}
});

test('VCS strict input validation',()=>{
 assert.throws(()=>generateVCSWorld({...input,world:{tiles:tiles.slice(1),start:17}}));
 assert.throws(()=>generateVCSWorld({...input,signalCount:2}));
 assert.throws(()=>generateVCSWorld({...input,world:{tiles,start:33}}));
 assert.throws(()=>generateVCSWorld({...input,tilePixels:[[]]}));
});
test('VCS all four boundaries, sixteen signals, edge-triggered fire and deterministic ROM',async()=>{
 const cells=Array(192).fill(0);for(let i=1;i<=16;i++)cells[i]=2;cells[174]=3;
 const opts={...input,world:{tiles:cells,start:0},signalCount:16,exit:174};
 const source=generateVCSWorld(opts);const a=await compileAtari2600InWorker(source,{wasmBinary}),b=await compileAtari2600InWorker(source,{wasmBinary});assert.deepEqual(a.program,b.program);
 const c=createAtari2600Core(a.program);
 try {
 c.frame(3);const press=k=>{c.key(k,true);c.frame();c.key(k,false);c.frame();};
 press('ArrowLeft');press('ArrowUp');assert.equal(c.read(0x80),0);
 for(let i=0;i<15;i++)press('ArrowRight');assert.equal(c.read(0x80),15);press('ArrowRight');assert.equal(c.read(0x80),15);
 press('ArrowDown');for(let i=0;i<15;i++)press('ArrowLeft');assert.equal(c.read(0x80),16);assert.equal(c.read(0x81),0);assert.equal(c.read(0x85),255);assert.equal(c.read(0x86),255);
 for(let i=0;i<10;i++)press('ArrowDown');assert.equal(c.read(0x80),176);press('ArrowDown');press('ArrowLeft');assert.equal(c.read(0x80),176);
 for(let i=0;i<15;i++)press('ArrowRight');assert.equal(c.read(0x80),191);press('ArrowRight');press('ArrowDown');assert.equal(c.read(0x80),191);
 press('ArrowUp');press('ArrowLeft');assert.equal(c.read(0x82),1);
 c.key('Space',true);c.frame(2);assert.equal(c.read(0x80),0);press('ArrowRight');press('ArrowDown');assert.equal(c.read(0x80),17,'held fire does not restart again');c.releaseKeys();c.frame();press('Space');assert.equal(c.read(0x80),0);assert.equal(c.read(0x81),16);
 for(let i=0;i<8;i++)assert.equal(c.frame().scanlines,262);
 }finally{c.dispose();}
});
test('VCS asymmetric playfield renders all sixteen native columns',async()=>{
 const cells=Array(192).fill(0);cells[1]=2;cells[191]=3;for(let x=0;x<16;x++)cells[64+x]=1;
 const {program}=await compileAtari2600InWorker(generateVCSWorld({...input,world:{tiles:cells,start:0},exit:191}),{wasmBinary});const c=createAtari2600Core(program);
 try{c.frame(3);const {rgba}=c.frame();for(let x=0;x<160;x++){const i=(70*160+x)*4;assert.equal(rgba[i+2]===200,x>=16&&x<144,`PF column ${x}`);}assert.equal(c.frame().scanlines,262);}finally{c.dispose();}
});
