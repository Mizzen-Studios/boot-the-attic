'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../src/kiro-workbench.js'),'utf8');
let diff;
test.before(async()=>{ ({sourceLineDiff:diff}=await import('../src/source-line-diff.mjs')); });
test('source diff shows exact replacement line numbers and counts',()=>{
 const d=diff('alpha\nbeta\ngamma','alpha\nBETA\ngamma');assert.equal(d.added,1);assert.equal(d.removed,1);assert.match(d.text,/- 2 → – \| beta/);assert.match(d.text,/\+ – → 2 \| BETA/);assert.equal(d.coarse,false);
});
test('empty sources, unchanged source, terminal newline and carriage returns are distinct',()=>{
 assert.equal(diff('','').summary,'No source changes.');assert.equal(diff('','x').added,1);assert.equal(diff('x','').removed,1);
 assert.equal(diff('a','a\n').added,1);assert.equal(diff('a\n','a').removed,1);assert.match(diff('a\r\n','a\n').text,/a␍/);
});
test('unchanged spans are condensed with context, never called changes',()=>{
 const before=Array.from({length:30},(_,i)=>'line'+i),after=[...before];after[15]='changed';const d=diff(before.join('\n'),after.join('\n'));
 assert.equal(d.added,1);assert.equal(d.removed,1);assert.match(d.text,/unchanged lines/);assert.match(d.text,/line14/);assert.match(d.text,/line16/);assert.doesNotMatch(d.text,/\| line0\n/);
});
test('large changes have explicit bounded fallback and full-source direction',()=>{
 const d=diff(Array(500).fill('old').join('\n'),Array(500).fill('new').join('\n'));assert.equal(d.coarse,true);assert.equal(d.added,500);assert.equal(d.removed,500);assert.match(d.summary,/large changed block/);
 const long=diff('x'.repeat(50000),'y'.repeat(50000));assert.equal(long.truncated,true);assert.ok(long.text.length<24200);assert.match(long.text,/Review the full source below/);
});
test('untrusted markup remains literal text, not transformed HTML',()=>{
 const d=diff('safe','<img src=x onerror=alert(1)>');assert.match(d.text,/<img src=x onerror=alert\(1\)>/);assert.doesNotMatch(src,/kiroDiff[^\n]*innerHTML/);
});
test('deterministic generated inputs match independent insertion/deletion distance',()=>{
 let seed=301;const rand=n=>(seed=(seed*1664525+1013904223)>>>0)%n;
 const distance=(a,b)=>{let prev=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row[j]=a[i-1]===b[j-1]?prev[j-1]:Math.min(prev[j]+1,row[j-1]+1);prev=row;}return prev[b.length];};
 for(let k=0;k<200;k++){const a=Array.from({length:1+rand(14)},()=>String(rand(5))),b=Array.from({length:1+rand(14)},()=>String(rand(5)));const d=diff(a.join('\n'),b.join('\n'));assert.equal(d.added+d.removed,distance(a,b));assert.equal(d.added-d.removed,b.length-a.length);}
});

test('terminal newline changes are explicitly labelled',()=>{
 assert.match(diff('x','x\n').summary,/final newline added/);
 assert.match(diff('x\n','x').summary,/final newline removed/);
});
test('bidi, invisible and control characters are made visible without damaging emoji',()=>{
 const d=diff('old','x\u202Ehidden\u2066\u200B\u061C\u0000\u001B😀\uD800');
 for(const code of ['202E','2066','200B','061C','0000','001B','D800'])assert.ok(d.text.includes('[U+'+code+']'));
 assert.doesNotMatch(d.text,/[\u202E\u2066\u200B\u061C\u0000\u001B]/);assert.match(d.text,/😀/);
});
test('bounded truncation never leaves a lone surrogate',()=>{
 for(let offset=0;offset<4;offset++){
  const d=diff('old','x'.repeat(23960+offset)+'😀'.repeat(80));assert.equal(d.truncated,true);
  assert.equal(Array.from(d.text).some(c=>c.length===1&&c.charCodeAt(0)>=0xd800&&c.charCodeAt(0)<=0xdfff),false);
 }
});
test('diff has region semantics and CSS overrides panel pre wrapping',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../src/kiro-workbench.css'),'utf8');
 assert.match(html,/id="kiroDiff"[^>]*role="region"[^>]*tabindex="0"[^>]*aria-label=/);
 assert.match(css,/#kiroPanel \.kiro-diff\{[^}]*white-space:pre;overflow-wrap:normal/);
});


test('pure module preserves the UI export and bounded LCS threshold',()=>{
 assert.match(src,/import \{ sourceLineDiff \} from '\.\/source-line-diff\.mjs'/);
 assert.match(src,/export \{ sourceLineDiff \}/);
 for(const [size,coarse] of [[399,false],[400,true]]){
  const d=diff(Array(size).fill('before').join('\n'),Array(size).fill('after').join('\n'));
  assert.equal(d.coarse,coarse);assert.equal(d.added,size);assert.equal(d.removed,size);
 }
});

test('shared source diff is deterministic and has no UI dependency',()=>{
 const pure=fs.readFileSync(path.join(__dirname,'../src/source-line-diff.mjs'),'utf8');
 assert.doesNotMatch(pure,/\b(?:document|window|localStorage|fetch)\b/);
 const before='first\nsecond\nthird',after='first\nnew\nthird\n';
 assert.deepEqual(diff(before,after),diff(before,after));
});
