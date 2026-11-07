// SPDX-License-Identifier: GPL-2.0-or-later
// Original adapter tests. No proprietary Atari ROMs or commercial programs.
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root = path.dirname(new URL(import.meta.url).pathname);
const out = process.env.A8_OUT || path.join(root, 'build');
const {default: create} = await import(pathToFileURL(path.join(out, 'atari800.mjs')));
const binary = await readFile(path.join(out, 'atari800.wasm'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {core: 'Atari800 7.2.1 / Emscripten 4.0.10', machine: '400/800 NTSC 48K, Altirra OS/BASIC', tests: []};
function pass(name) { report.tests.push(name); console.log('PASS', name); }
const fresh = () => create({wasmBinary: binary, printErr: () => {}});
const ram = m => m.HEAPU8.subarray(m._a8_ram(), m._a8_ram() + 65536);
function frames(m,n) { for (let i=0;i<n;i++) assert.equal(m._a8_frame(),0, `frame ${i}: error ${m._a8_last_error()}`); }
function screenText(m) {const r=ram(m),a=r[88]+256*r[89];return Array.from(r.subarray(a,a+960),v=>{v&=127;return String.fromCharCode(v<64?v+32:v<96?v-64:v)}).join('');}
function load(m, bytes, method='_a8_load_xex') {const p=m._malloc(bytes.length);assert.ok(p);try {m.HEAPU8.set(bytes,p);return m[method](p,bytes.length);}finally {m._free(p);}}
function finishLoad(m) {let n=0;while(m._a8_loading() && n<600){frames(m,1);n++;}assert.equal(m._a8_loading(),0);frames(m,3);return n;}
const record=(address,data)=>[address&255,address>>8,(address+data.length-1)&255,(address+data.length-1)>>8,...data];
// Original hardware probe: genuine INIT vector writes $5A; RUN configures PIA,
// reads joystick/trigger/console/RANDOM/keyboard, and generates a POKEY tone.
const code=[0x78,0xd8];
const store=(address,value)=>code.push(0xa9,value,0x8d,address&255,address>>8);
store(0xd40e,0); store(0xd302,0x38); store(0xd300,0); store(0xd302,0x3c);
store(0xd20f,3); store(0xd200,24); store(0xd201,0xaf);
const loop=0x2000+code.length;
for(const [index,address] of [0xd300,0xd010,0xd01f,0xd20a,0xd209,0xd20f].entries()) code.push(0xad,address&255,address>>8,0x8d,1+index,0x30);
code.push(0x4c,loop&255,loop>>8);
const original=Uint8Array.from([255,255,
 ...record(0x2100,[0xa9,0x5a,0x8d,0,0x30,0x60]), ...record(0x2e2,[0,0x21]),
 ...record(0x2000,code), ...record(0x2e0,[0,0x20])]);
await mkdir(out,{recursive:true});
await writeFile(path.join(out,'original-hardware-probe.xex'),original);
{
 const m=await fresh(); assert.equal(m._a8_frame(),100); assert.equal(m._a8_init(0),101);assert.equal(m._a8_init(44100),0);
 assert.equal(m._a8_init(44100),100);assert.equal(m._a8_sample_rate(),44100);assert.ok(Math.abs(m._a8_fps()-59.922743)<0.00001);
 frames(m,180); assert.match(screenText(m),/Altirra 8K BASIC/);assert.match(screenText(m),/Ready/);
 pass('Genuine redistributable Altirra BASIC boot and machine timing');
 const before=screenText(m);m._a8_key(65,0,0);frames(m,4);m._a8_release();frames(m,4);assert.notEqual(screenText(m),before);
 assert.match(screenText(m),/Ready\s+A/);pass('Keyboard reaches replacement OS/BASIC through POKEY');
 m._a8_joystick(0,17);frames(m,3);assert.equal(ram(m)[632],14);assert.equal(ram(m)[644],0);
 m._a8_release();frames(m,3);assert.equal(ram(m)[632],15);assert.equal(ram(m)[644],1);pass('Joystick/fire and release reach OS hardware shadows');
 const rgba=m.HEAPU8.subarray(m._a8_rgba(),m._a8_rgba()+384*240*4),pixels=m.HEAPU8.subarray(m._a8_screen(),m._a8_screen()+384*240),palette=m.HEAPU8.subarray(m._a8_palette(),m._a8_palette()+1024);
 assert.ok(new Set(pixels).size>1);for(let i=0;i<pixels.length;i+=113)assert.deepEqual(rgba.subarray(i*4,i*4+4),palette.subarray(pixels[i]*4,pixels[i]*4+4));
 pass('384x240 native ANTIC frame and upstream palette map exactly to RGBA');
 const count=m._a8_frame_number();assert.equal(load(m,Uint8Array.from([255,255,0,32,255,31,1])),104);assert.equal(m._a8_frame_number(),count);pass('Malformed XEX rejected without changing running machine');
 assert.equal(load(m,original),0);const loadFrames=finishLoad(m);assert.equal(ram(m)[0x3000],0x5a);report.xex_boot_frames=loadFrames;pass('Real SIO/XEX loader honors INIT then RUN vectors');
 assert.equal(ram(m)[0x3001]&15,15);assert.equal(ram(m)[0x3002],1);
 m._a8_joystick(0,20);m._a8_console(3);frames(m,2);assert.equal(ram(m)[0x3001]&15,11);assert.equal(ram(m)[0x3002],0);assert.equal(ram(m)[0x3003]&7,4);
 m._a8_release();frames(m,2);assert.equal(ram(m)[0x3001]&15,15);assert.equal(ram(m)[0x3002],1);assert.equal(ram(m)[0x3003]&7,7);pass('Original 6502 program reads real PIA, GTIA trigger and console registers');
 m._a8_key(97,0,0);frames(m,2);assert.equal(ram(m)[0x3005]&63,0x3f);assert.equal(ram(m)[0x3006]&4,0);
 m._a8_release();frames(m,2);assert.equal(ram(m)[0x3006]&4,4);pass('POKEY KBCODE and SKSTAT reflect key press/release');
 let total=0,min=32767,max=-32768;for(let i=0;i<120;i++){frames(m,1);const n=m._a8_audio_samples();assert.ok(n===735||n===736);total+=n;const a=m.HEAP16.subarray(m._a8_audio()>>1,(m._a8_audio()>>1)+n);for(const v of a){min=Math.min(min,v);max=Math.max(max,v)}}
 assert.ok(Math.abs(total-120*44100/m._a8_fps())<=1);assert.ok(max-min>1000);report.audio={frames:120,samples:total,min,max};pass('Real POKEY tone PCM and fractional NTSC sample cadence');
 assert.equal(m._a8_reset(0),0);frames(m,30);assert.equal(m._a8_reset(1),0);frames(m,60);pass('Warm/cold hardware resets execute without bridge failure');
 m._a8_shutdown();m._a8_shutdown();assert.equal(m._a8_frame(),100);assert.equal(m._a8_init(44100),100);pass('Shutdown idempotent; terminated instances cannot accidentally restart');
}
{
 const m=await fresh();assert.equal(m._a8_init(44100),0);frames(m,180);
 const beacon=await readFile(new URL('../../artifacts/browser-atari800/BEACON.XEX',import.meta.url));assert.equal(load(m,beacon),0);finishLoad(m);frames(m,60);
 const first=hash(m.HEAPU8.subarray(m._a8_rgba(),m._a8_rgba()+384*240*4));
 m._a8_joystick(0,8);frames(m,8);m._a8_release();frames(m,1);
 const moved=hash(m.HEAPU8.subarray(m._a8_rgba(),m._a8_rgba()+384*240*4));assert.notEqual(first,moved);
 m._a8_joystick(0,16);frames(m,2);const fire=hash(m.HEAPU8.subarray(m._a8_rgba(),m._a8_rgba()+384*240*4));assert.notEqual(moved,fire);
 report.beacon={initial:first,moved,fire};pass('Existing original BEACON.XEX renders, moves, and changes color on genuine hardware');
 m._a8_shutdown();
}
await writeFile(path.join(out,'test-report.json'),JSON.stringify(report,null,2)+'\n');
console.log(`${report.tests.length} integration checks passed.`);
