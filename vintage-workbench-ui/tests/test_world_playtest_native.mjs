// Independent comparison against genuine generated NES code executing in JSNES.
// This is Node-hosted compiler/CPU evidence, not physical-device/browser acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createWorldPlaytest} from '../src/world-playtest.mjs';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {createFoundryPixels} from '../src/sprite-foundry-core.mjs';
import {compileInWorker} from '../src/compilers/cc65-core.mjs';
import {createNesCore} from '../src/emulators/nes-core.mjs';
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async k=>[k,await readFile(new URL('../src/vendor/cc65/'+k+'.wasm',import.meta.url))])));
const sha=value=>createHash('sha256').update(value).digest('hex');
const frames=(core,n=4)=>{for(let i=0;i<n;i++)core.frame();};
const press=(core,key)=>{core.key(key,true);frames(core);core.releaseKeys();frames(core);};
const fixture=()=>{const tiles=Array(192).fill(1);for(const i of [17,18,19,20,33,34,35])tiles[i]=0;tiles[18]=3;tiles[19]=tiles[35]=2;return {tiles,start:17};};
const edgeFixture=()=>{const tiles=Array(192).fill(0);for(let i=16;i<32;i++)tiles[i]=2;tiles[191]=3;return {tiles,start:0};};
for(const [label,make] of [['locked exit and victory',fixture],['edges and sixteen signals',edgeFixture]])test('editor playtest matches actual NES native state: '+label,{timeout:30000},async()=>{
  const world=make(),game=createWorldPlaytest(world);
  const source=generateWorldSource('nes',createFoundryPixels(),world).source;
  const build=await compileInWorker(source,{wasmBinary}),core=await createNesCore(build.program);
  let steps=0;
  const compare=()=>{
    const state=game.snapshot(),at=address=>core.inspect(address).ram[0];
    assert.equal(at(0),state.position,'position at step '+steps);
    assert.equal(at(3),state.remaining,'remaining at step '+steps);
    assert.equal(at(4),Number(state.won),'victory at step '+steps);
    assert.deepEqual(Array.from(core.inspect(0x300,192).ram),state.tiles,'map at step '+steps);
  };
  const move=direction=>{game.move(direction);press(core,{up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[direction]);steps++;compare();};
  try{
    frames(core,60);compare();
    for(const direction of ['left','right','down','right','right','up','left','right'])move(direction);
    if(label==='locked exit and victory')assert.equal(game.snapshot().won,true);
    game.reset();press(core,'KeyZ');compare();
    // Deterministic route covers row boundaries, blocked movement and revisits.
    let seed=0x12345678;
    for(let i=0;i<192;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;move(['up','down','left','right'][(seed>>>0)%4]);}
    game.reset();press(core,'KeyZ');compare();
    assert.equal(game.snapshot().moves,0);
    console.log(JSON.stringify({target:'nes',fixture:label,comparedMoves:steps,sourceSha256:sha(source),nativeSha256:sha(build.program),checks:['native position','native remaining signals','native victory','all 192 native map bytes','restart'],scope:'Node-hosted actual ca65/ld65 and JSNES CPU; not browser/device or all-target evidence'}));
  }finally{await core.dispose();}
});
