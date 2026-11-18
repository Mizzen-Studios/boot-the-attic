// Real pinned asset and native digest; intercept execution only at WASI load.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCc65Runner,boundWasmMemory,sha256,COMPILER_SHA256} from '../src/compilers/cc65-wasi.mjs';
import {WASIRunner} from '../src/vendor/cc65/wasishim.mjs';
const original=new Uint8Array(await readFile(new URL('../src/vendor/cc65/ca65.wasm',import.meta.url)));
const expected=await sha256(boundWasmMemory(original));
const supplied={
  Uint8Array:()=>new Uint8Array(original),
  Buffer:()=>Buffer.from(original),
  ArrayBuffer:()=>original.slice().buffer,
  DataView:()=>{const padded=new Uint8Array(original.length+6);padded.set(original,3);return new DataView(padded.buffer,3,original.length);},
  subarray:()=>{const padded=new Uint8Array(original.length+6);padded.set(original,3);return padded.subarray(3,3+original.length);},
};
for(const [name,make] of Object.entries(supplied))test(name+' compiler bytes are owned before asynchronous hashing',async()=>{
  const input=make(),view=ArrayBuffer.isView(input)?new Uint8Array(input.buffer,input.byteOffset,input.byteLength):new Uint8Array(input);
  assert.equal(await sha256(input),COMPILER_SHA256.ca65);
  const previous=WASIRunner.prototype.loadAsync,stop=new Error('intercepted before execution');let loaded;
  WASIRunner.prototype.loadAsync=async function(bytes){loaded=bytes;throw stop;};
  try{
    const pending=createCc65Runner({wasmBinary:{ca65:input}})('ca65',[],{});
    view[view.length-1]^=1;
    await assert.rejects(pending,error=>error===stop);
    assert.equal(await sha256(loaded),expected,'loaded bytes must match the verified snapshot, not later caller edits');
  }finally{WASIRunner.prototype.loadAsync=previous;}
});
test('already corrupted supplied bytes still fail integrity before WASI load',async()=>{
  const input=original.slice();input[input.length-1]^=1;let loaded=false;
  const previous=WASIRunner.prototype.loadAsync;WASIRunner.prototype.loadAsync=async()=>{loaded=true;};
  try{await assert.rejects(createCc65Runner({wasmBinary:{ca65:input}})('ca65',[],{}),/integrity check failed/);assert.equal(loaded,false);}
  finally{WASIRunner.prototype.loadAsync=previous;}
});
