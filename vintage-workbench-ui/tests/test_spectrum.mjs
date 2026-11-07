import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compileSpectrumInWorker as compile} from '../src/compilers/spectrum-compiler-core.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
import {validateSpectrumSNA,makeSpectrumSNA} from '../src/emulators/spectrum-format.mjs';
const source=await readFile(new URL('../src/examples/spectrum-lights.asm',import.meta.url),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
const code=s=>compile(s).program.subarray(27+0x4000,27+0x4000+compile(s).codeBytes);
test('assembler emits independently known real Z80 opcode bytes, including forward and relative labels',()=>{
 assert.deepEqual([...code('LD SP,$FF00\nLD HL,$4000\nLD A,6\nOUT ($FE),A\nLD (HL),A\nINC HL\nLD BC,6144\nDEC BC\nLD A,B\nOR C\nJR NZ,done\nLDIR\ndone: JP done')],[0x31,0,255,0x21,0,64,0x3e,6,0xd3,254,0x77,0x23,1,0,24,0x0b,0x78,0xb1,0x20,2,0xed,0xb0,0xc3,0x16,0x80]);
 assert.deepEqual([...code('X EQU 5+2\nLD A,X\nDB 1,2\nDW $1234\nDS 3,9')],[0x3e,7,1,2,0x34,0x12,9,9,9]);
 assert.deepEqual([...code('BIT 3,A\nRES 2,(HL)\nSET 1,B\nSLA A\nPUSH AF\nPOP HL\nIN A,(C)\nOUT (C),E')],[0xcb,0x5f,0xcb,0x96,0xcb,0xc8,0xcb,0x27,0xf5,0xe1,0xed,0x78,0xed,0x59]);
});
test('bad source and unsupported syntax fail instead of creating canned code',()=>{
 for(const s of ['','FOOBAR','LD A,999','JP missing','JR far\nDS 200\nfar: NOP','x:NOP\nx:NOP','ORG $4000\nNOP','ORG $FEFF\nDW 1','ORG $8000\nNOP\nORG $9000','before:\nORG $9000\nJP before','LD IX,12','INCLUDE "x"','DB globalThis.hacked=1','X EQU missing\nNOP','DS 999999'])assert.throws(()=>compile(s));
 assert.throws(()=>compile('NOP\n'.repeat(9000)),/32 KiB/);
 assert.throws(()=>compile('NOP\nLD A,999'),/main.asm:2/);
});
test('snapshot packing is standard 48K SNA and rejects malformed / ROM entry imports',()=>{
 const sna=compile('NOP').program;assert.equal(sna.length,49179);assert.equal(sna[25],1);assert.equal(sna[19],0);assert.equal(sna[23]|sna[24]<<8,0xfffe);assert.equal(sna.at(-2)|sna.at(-1)<<8,0x8000);
 for(const n of [0,27,49178,49180])assert.throws(()=>validateSpectrumSNA(new Uint8Array(n)));
 for(const [i,v] of [[19,1],[25,3],[26,8],[24,1],[49178,0]]){const x=sna.slice();x[i]=v;assert.throws(()=>validateSpectrumSNA(x));}
 assert.throws(()=>makeSpectrumSNA(new Uint8Array(0)));
});
test('real CPU executes RAM writes and ULA port; ROM calls fail explicitly',()=>{
 const core=createSpectrumCore(compile('LD A,2\nOUT ($FE),A\nLD A,255\nLD ($4000),A\nLD A,70\nLD ($5800),A\nloop: JP loop').program);
 const frame=core.frame();assert.equal(core.inspect().border,2);assert.equal(core.inspect().memory[0x4000],255);
 const pixel=(x,y)=>[...frame.rgba.subarray((y*320+x)*4,(y*320+x)*4+4)];
 assert.deepEqual(pixel(0,0),[205,0,0,255]);assert.deepEqual(pixel(32,24),[255,255,0,255]);assert.deepEqual(pixel(40,24),[0,0,0,255]);
 assert.throws(()=>createSpectrumCore(compile('JP $0000').program).frame(),/missing Spectrum ROM/);
 assert.throws(()=>core.frame(4));core.dispose();assert.throws(()=>core.frame());
});
test('bitmap scanline interleave and BRIGHT/FLASH attributes follow Spectrum layout',()=>{
 const p=compile('loop: JP loop').program;
 p[27]=0x80;p[27+0x100]=0x80;p[27+0x20]=0x80;p[27+0x800]=0x80;p[27+0x1800]=0x81;
 const core=createSpectrumCore(p),a=core.frame().rgba;
 const at=(f,x,y)=>[...f.subarray(((y+24)*320+x+32)*4,((y+24)*320+x+32)*4+4)];
 assert.deepEqual(at(a,0,0),[0,0,205,255]);assert.deepEqual(at(a,0,1),[0,0,205,255]);assert.deepEqual(at(a,1,0),[0,0,0,255]);
 for(let i=0;i<15;i++)core.frame();const b=core.frame().rgba;assert.deepEqual(at(b,0,0),[0,0,0,255]);assert.deepEqual(at(b,1,0),[0,0,205,255]);
});
test('keyboard matrix and Kempston directions/fire/release have active-low/active-high semantics',()=>{
 const c=createSpectrumCore(compile('loop: JP loop').program);
 assert.equal(c.readPort(0xfefe)&31,31);c.key('KeyZ',true);assert.equal(c.readPort(0xfefe)&31,29);assert.equal(c.readPort(0xfdfe)&31,31);
 c.key('ArrowRight',true);c.key('Space',true);assert.equal(c.readPort(31),17);assert.equal(c.readPort(0x7ffe)&31,30);c.releaseKeys();assert.equal(c.readPort(31),0);assert.equal(c.readPort(0x7ffe)&31,31);
});
test('example is deterministic, source edits change native pixels, joystick changes machine state, export/reimport works',()=>{
 const a=compile(source),b=compile(source),edited=compile(source.replace('INK EQU 6','INK EQU 2'));assert.equal(hash(a.program),hash(b.program));assert.notEqual(hash(a.program),hash(edited.program));
 const core=createSpectrumCore(a.program),other=createSpectrumCore(edited.program);let first,red;
 for(let i=0;i<12;i++){first=core.frame().rgba;red=other.frame().rgba;}assert.notEqual(hash(first),hash(red));
 core.key('ArrowRight',true);for(let i=0;i<12;i++)core.frame();core.releaseKeys();const moved=core.frame().rgba;assert.notEqual(hash(first),hash(moved));
 core.key('Space',true);core.frame(3);assert.equal(core.inspect().border,1);core.releaseKeys();core.frame(3);assert.equal(core.inspect().border,0);
 const imported=createSpectrumCore(validateSpectrumSNA(a.program.slice()));let again;for(let i=0;i<12;i++)again=imported.frame().rgba;assert.equal(hash(first),hash(again));
});
test('pinned MIT CPU source and reproducible adaptation match recorded provenance',async()=>{
 const root=new URL('../src/vendor/minzx/',import.meta.url),manifest=JSON.parse(await readFile(new URL('provenance.json',root),'utf8'));
 for(const [name,expected] of Object.entries(manifest.files))assert.equal(hash(await readFile(new URL(name,root))),expected,name);
 const raw=await readFile(new URL('Z80.js',root));assert.equal(createHash('sha1').update(`blob ${raw.length}\0`).update(raw).digest('hex'),manifest.upstreamGitBlob);
 let expected=raw.toString().replace('if (this === window)','if (typeof window !== "undefined" && this === window)');for(const fix of JSON.parse(await readFile(new URL('cpu-fixes.json',root),'utf8'))){assert.equal(expected.split(fix.before).length,2,fix.name);expected=expected.replace(fix.before,fix.after);}expected+='\nexport default Z80;\n';assert.equal(await readFile(new URL('z80.mjs',root),'utf8'),expected);
 assert.match(await readFile(new URL('LICENSE',root),'utf8'),/MIT License/);assert.match(await readFile(new URL('MOLLY-HOWELL-LICENSE.md',root),'utf8'),/Molly Howell/);
});

test('ADD HL requires exactly two operands; extra source is never silently ignored',()=>{
 for(const [i,pair] of ['BC','DE','HL','SP'].entries()){assert.deepEqual([...code('ADD HL,'+pair)],[9+i*16]);assert.throws(()=>compile('ADD HL,'+pair+',garbage'),/main.asm:1.*Unsupported instruction or operands/);}
});
