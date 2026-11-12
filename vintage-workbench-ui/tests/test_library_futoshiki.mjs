import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compileSpectrumInWorker as compile} from '../src/compilers/spectrum-compiler-core.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
import {validateSpectrumSNA} from '../src/emulators/spectrum-format.mjs';
const root=new URL('../src/library/games/spectrum-futoshiki/',import.meta.url);
const source=await readFile(new URL('main.asm',root),'utf8');
const provenance=JSON.parse(await readFile(new URL('provenance.json',root),'utf8'));
const hash=x=>createHash('sha256').update(x).digest('hex');
const build=()=>compile(source);
const run=(core,n=3)=>{let last;for(let i=0;i<n;i++)last=core.frame();return last;};
const boot=(s=source)=>{const core=createSpectrumCore(compile(s).program);run(core,10);return core;};
const press=(core,key)=>{core.key(key,true);const pressed=run(core,3);core.key(key,false);run(core,3);return pressed;};
const state=core=>{const m=core.inspect().memory;return {index:m[0x5b05],values:[...m.subarray(0x5b10,0x5b20)],won:m[0x5b21],border:core.inspect().border};};
const solution=[4,1,3,2,2,3,4,1,3,2,1,4,1,4,2,3];

test('pinned MIT rights, asset exclusion, source identity and bounded editable assembly',async()=>{
 assert.equal(provenance.upstream.repository,'jankmet/zx-futoshiki');
 assert.equal(provenance.upstream.commit,'cda52ce03b8558605836e3df84b3791339f5c51f');
 assert.equal(hash(source),provenance.adaptation.sha256);
 assert.equal(Buffer.byteLength(source),provenance.adaptation.bytes);
 assert.ok(source.length<32768);assert.match(source,/^[\x09\x0a\x0d\x20-\x7e]+$/);
 const licence=await readFile(new URL('LICENSE.txt',root));
 const original=licence.subarray(0,provenance.upstream.files.LICENSE.bytes);
 assert.equal(hash(original),provenance.upstream.files.LICENSE.sha256);
 assert.equal(createHash('sha1').update(`blob ${original.length}\0`).update(original).digest('hex'),provenance.upstream.files.LICENSE.gitBlob);
 assert.match(licence.toString(),/Copyright \(c\) 2018 Jan Kmet/);
 assert.match(licence.toString(),/Permission is hereby granted, free of charge/);
 assert.match(licence.toString(),/2026 Second Life contributors/);
 assert.match(await readFile(new URL('LICENSING.md',root),'utf8'),/block is completely excluded/);
 assert.doesNotMatch(source,/prettyuglycode|000,000,003,007,012/);
 assert.match(source,/Original seven-segment digit 1/);assert.match(source,/Original panel glyph/);
 assert.equal(provenance.adaptation.sourceLicense,'MIT');assert.equal(provenance.adaptation.assetLicense,'MIT');
});

test('editable source assembles deterministically into native ROM-free 48K SNA',()=>{
 const a=build(),b=build();assert.deepEqual(a.program,b.program);
 assert.equal(a.origin,40000);assert.equal(a.codeBytes,provenance.build.codeBytes);
 assert.equal(a.program.length,49179);assert.equal(hash(a.program),provenance.build.snapshotSha256);
 assert.equal(a.program[27+40000-0x4000],0xf3); // Real DI opcode at entry.
 const core=boot();assert.equal(core.inspect().hasROM,false);assert.equal(core.inspect().state.iff1,0);
 assert.equal(state(core).index,0);assert.equal(state(core).values[8],3);
 assert.ok(core.inspect().memory.subarray(0x4000,0x5800).some(Boolean));
 assert.equal(core.inspect().memory[0x5800],58);assert.equal(core.inspect().memory[0x5800+24],56);
});

test('keyboard movement changes pixels against equal-frame no-input control, including boundaries',()=>{
 const moved=boot(),control=boot();
 moved.key('ArrowRight',true);run(moved,3);run(control,3);
 moved.key('ArrowRight',false);const a=run(moved,3),b=run(control,3);
 assert.equal(moved.inspect().frames,control.inspect().frames);
 assert.equal(state(moved).index,1);assert.equal(state(control).index,0);
 assert.notEqual(hash(a.rgba),hash(b.rgba));assert.deepEqual(state(moved).values,state(control).values);
 press(moved,'KeyO');assert.equal(state(moved).index,0);
 press(moved,'ArrowLeft');press(moved,'KeyQ');assert.equal(state(moved).index,0);
 for(let i=0;i<5;i++)press(moved,'KeyP');assert.equal(state(moved).index,3);
 for(let i=0;i<5;i++)press(moved,'ArrowDown');assert.equal(state(moved).index,15);
 press(moved,'KeyA');press(moved,'ArrowRight');assert.equal(state(moved).index,15);
 press(moved,'ArrowUp');assert.equal(state(moved).index,11);
});

test('digit entry, clearing, cycling and holding keys affect the actual board without repeat',()=>{
 const core=boot();
 for(let n=1;n<=4;n++){press(core,'Digit'+n);assert.equal(state(core).values[0],n);}
 press(core,'Digit0');assert.equal(state(core).values[0],0);
 core.key('Space',true);run(core,20);assert.equal(state(core).values[0],1);
 run(core,20);assert.equal(state(core).values[0],1);
 core.key('Space',false);run(core,3);
 for(let n=2;n<=4;n++){press(core,'Space');assert.equal(state(core).values[0],n);}
 press(core,'Space');assert.equal(state(core).values[0],0);
 core.key('ArrowRight',true);run(core,30);assert.equal(state(core).index,1);
 core.releaseKeys();run(core,3);press(core,'ArrowRight');assert.equal(state(core).index,2);
});

test('the fixed clue cannot be overwritten or erased; invalid boards do not win',()=>{
 const core=boot();press(core,'KeyA');press(core,'KeyA');assert.equal(state(core).index,8);
 for(const key of ['Digit0','Digit1','Digit2','Digit3','Digit4','Space'])press(core,key);
 assert.equal(state(core).values[8],3);assert.equal(state(core).won,0);
 press(core,'KeyR');for(let i=0;i<4;i++){press(core,'Digit1');press(core,'KeyP');}
 assert.equal(state(core).won,0);assert.equal(state(core).border,0);
});

test('original board has exactly one Latin-square solution and matches the game solution',()=>{
 const boardText=source.slice(source.indexOf('\nlevels:'),source.indexOf('\nlevels_solutions:'));
 const board=boardText.match(/DB ([\d, ]+)/)[1].split(',').map(Number);
 const solutionText=source.slice(source.indexOf('\nlevels_solutions:'),source.indexOf('\nnumbers:'));
 assert.deepEqual(solutionText.match(/DB ([\d, ]+)/)[1].split(',').map(Number),solution);
 const permutations=[];
 const permute=(prefix,remaining)=>{if(!remaining.length)permutations.push(prefix);else for(const n of remaining)permute([...prefix,n],remaining.filter(x=>x!==n));};
 permute([],[1,2,3,4]);let count=0;
 const valid=a=>board.every((cell,i)=>{
  if((cell&7)&&a[i]!== (cell&7))return false;
  if((cell&16)&&!(a[i]>a[i+1]))return false;
  if((cell&32)&&!(a[i]<a[i+1]))return false;
  if((cell&64)&&!(a[i]>a[i+4]))return false;
  if((cell&128)&&!(a[i]<a[i+4]))return false;
  return true;
 });
 const visit=(a,row)=>{if(row===4){if(valid(a)){count++;assert.deepEqual(a,solution);}return;}
  for(const p of permutations){if(p.some((n,col)=>Array.from({length:row},(_,r)=>a[r*4+col]).includes(n)))continue;visit([...a,...p],row+1);}};
 visit([],0);assert.equal(count,1);
});

test('solving the puzzle produces native WIN feedback; restart works after completion',()=>{
 const core=boot();
 for(let row=0;row<4;row++){
  for(let col=0;col<4;col++){const i=row*4+col;assert.equal(state(core).index,i);press(core,'Digit'+solution[i]);if(col<3)press(core,'KeyP');}
  if(row<3){press(core,'KeyA');for(let j=0;j<3;j++)press(core,'KeyO');}
 }
 assert.equal(state(core).won,1);assert.equal(state(core).border,4);assert.deepEqual(state(core).values,solution);
 const before=run(core).rgba;press(core,'Digit0');press(core,'Space');assert.deepEqual(state(core).values,solution);assert.equal(hash(run(core).rgba),hash(before));
 press(core,'KeyR');assert.equal(state(core).won,0);assert.equal(state(core).index,0);assert.equal(state(core).border,0);
 assert.deepEqual(state(core).values,Array.from({length:16},(_,i)=>i===8?3:0));
 assert.equal(hash(run(core).rgba),hash(run(boot()).rgba));
});

test('ink source edit changes actual build bytes and expected Spectrum attribute pixels',()=>{
 const editedSource=source.replace('SELECTION_INK EQU 2','SELECTION_INK EQU 4');assert.notEqual(source,editedSource);
 const original=boot(),edited=boot(editedSource);
 assert.notEqual(hash(build().program),hash(compile(editedSource).program));
 assert.equal(original.inspect().memory[0x5800],58);assert.equal(edited.inspect().memory[0x5800],60);
 const a=run(original).rgba,b=run(edited).rgba;assert.notEqual(hash(a),hash(b));
 const topLeft=((24*320)+32)*4;
 assert.deepEqual([...a.subarray(topLeft,topLeft+4)],[205,0,0,255]);
 assert.deepEqual([...b.subarray(topLeft,topLeft+4)],[0,205,0,255]);
 assert.deepEqual(state(original),state(edited));
});

test('ULA sound is generated by actual native execution; snapshot reimport is reproducible',()=>{
 const core=boot();core.key('Digit1',true);let nonzero=false,zero=false;
 for(let i=0;i<4;i++){const f=core.frame();nonzero ||= f.audio.some(v=>v>0);zero ||= f.audio.some(v=>v===0);}
 assert.ok(nonzero&&zero);core.releaseKeys();
 const a=createSpectrumCore(build().program),b=createSpectrumCore(validateSpectrumSNA(build().program.slice()));
 assert.equal(hash(run(a,10).rgba),hash(run(b,10).rgba));assert.equal(b.inspect().hasROM,false);
});
