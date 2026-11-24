import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createC64Core} from '../src/emulators/c64-core.mjs';

const readAsset=async url=>new Uint8Array(await readFile(url));
test('the untouched production core restores its saved payload with the same production ROMs',async()=>{
 const wasm=await readAsset(new URL('../src/vendor/chips/c64.wasm',import.meta.url));
 const coreHash='d6603a30943df2fc9990127b848c3d6beb01a24f8fdc67c23a5377944a08beb8';
 assert.equal(createHash('sha256').update(wasm).digest('hex'),coreHash);
 const prg=Uint8Array.from([0x00,0xc0,0xa9,5,0x8d,0,0xc1,0x4c,5,0xc0]);
 const first=await createC64Core(prg,{readAsset,launch:'sys',entryAddress:0xc000});
 try{
  first.frame();
  const state=await first.saveState();
  assert.equal(Buffer.from(state.slice(16,48)).toString('hex'),coreHash);
  const reopened=await createC64Core(undefined,{readAsset,state});
  try{
    assert.deepEqual(reopened.inspect(0xc100,1),first.inspect(0xc100,1));
    const baseline=first.frame(), restored=reopened.frame();
    assert.deepEqual(restored,baseline);
  } finally {reopened.dispose();}
 } finally {first.dispose();}
});
