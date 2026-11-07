import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Event} from '../src/vendor/6502ts/event-csp.mjs';
import {createAtari2600Core} from '../src/emulators/atari2600-core.mjs';
import {compileAtari2600InWorker} from '../src/compilers/atari2600-compiler-core.mjs';
const base=new URL('../src/vendor/6502ts/',import.meta.url);

test('CSP-safe Event preserves duplicate, context, removal and snapshot semantics',()=>{
 const event=new Event(),calls=[],ctx={id:1};
 const a=(payload,context)=>calls.push(['a',payload,context]),b=(payload,context)=>calls.push(['b',payload,context]);
 assert.equal(event.hasHandlers,false);event.dispatch(0);
 assert.equal(event.addHandler(a),event);assert.equal(event.dispatch,a);
 event.addHandler(a);assert.equal(event.isHandlerAttached(a),true);assert.equal(event.hasHandlers,true);
 event.addHandler(a,ctx).addHandler(b,ctx);event.dispatch(1);
 assert.deepEqual(calls,[['a',1,undefined],['a',1,ctx],['b',1,ctx]]);
 event.removeHandler(a).removeHandler(a);assert.equal(event.isHandlerAttached(a),false);assert.equal(event.isHandlerAttached(a,ctx),true);
 event.removeHandler(a,ctx).removeHandler(b,ctx);assert.equal(event.hasHandlers,false);
 calls.length=0;
 const modifying=()=>{calls.push('modify');event.removeHandler(b,ctx).addHandler(a,ctx);};
 event.addHandler(modifying).addHandler(b,ctx);event.dispatch(2);
 assert.deepEqual(calls,['modify',['b',2,ctx]],'changes apply to next dispatch, not its captured snapshot');
 calls.length=0;event.dispatch(3);assert.deepEqual(calls,['modify',['a',3,ctx]]);
});

test('runtime bundle is self-contained and excludes optional upstream code and dynamic evaluation',async()=>{
 const code=await readFile(new URL('hardware.mjs',base),'utf8');
 const inputs=JSON.parse(await readFile(new URL('build-inputs.json',base),'utf8'));
 assert.equal(Object.keys(inputs.outputs).length,1);
 assert.deepEqual(Object.values(inputs.outputs)[0].imports,[]);
 for(const name of Object.keys(inputs.inputs)) {
  assert.ok(name.startsWith('src/vendor/6502ts/'),name);
  assert.doesNotMatch(name,/\/aux\/|\/assets\/|\/frontend\/|\/web\/|\/cli\/|Cartridge(?:CDF|DPC|Supercharger|Factory|Detector)|dependencies\/microevent\/|dependencies\/seedrandom\/seedrandom.js/);
 }
 assert.ok(Object.keys(inputs.inputs).some(p=>p.endsWith('event-csp.mjs')));
 assert.ok(Object.keys(inputs.inputs).some(p=>p.endsWith('dependencies/seedrandom/lib/alea.js')));
 assert.doesNotMatch(code.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,''),/\bnew Function\b|\beval\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/);
 for(const name of ['Christian Speckner','Johannes Baagøe','Adam Wozniak','Permission is hereby granted'])assert.ok(code.includes(name));
 const tone=await readFile(new URL('upstream/src/machine/stella/tia/ToneGenerator.ts',base),'utf8');
 const notice=tone.match(/\/\*[^]*?\*\//g).find(comment=>comment.includes('Copyright (c) 2003 Adam Wozniak'));
 assert.ok(notice && code.includes(notice),'the complete supplemental tone-generator copyright header remains intact');
});

test('new core owns its cartridge and inspection never mutates the machine',async()=>{
 const source=await readFile(new URL('../src/examples/signal-garden.asm',import.meta.url),'utf8');
 const wasmBinary={};for(const n of ['ca65','ld65'])wasmBinary[n]=await readFile(new URL(`../src/vendor/cc65/${n}.wasm`,import.meta.url));
 const {program}=await compileAtari2600InWorker(source,{wasmBinary});
 const a=createAtari2600Core(program),b=createAtari2600Core(program);
 program.fill(0);
 try {
  a.frame(3);b.frame(3);
  for(let n=0;n<1000;n++){a.read(0x284);a.read(0xc);a.read(0x280);}
  const hash=data=>createHash('sha256').update(data).digest('hex');
  assert.equal(hash(a.frame().rgba),hash(b.frame().rgba));
  assert.equal(a.read(0xf000),0x78,'ROM is isolated from caller mutation');
  for(const address of [-1,65536,1.5,NaN])assert.throws(()=>a.read(address),/Invalid Atari address/);
 }finally{a.dispose();b.dispose();}
});
