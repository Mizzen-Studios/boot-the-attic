import assert from 'node:assert/strict';
import { test } from 'node:test';
import {firstWorkspaceDiagnosticLocation,mapWorkspaceDiagnostics,workspaceDiagnosticProblems,workspaceDiagnosticReport,MAX_BUILD_PROBLEMS} from '../src/workspace-source.mjs';
const map=[{fileId:'entry',path:'garden.asm',line:2},{fileId:'included',path:'actors/check.inc',line:1}];
test('trusts only recognized virtual assembler source and captured line map',()=>{
 for(const raw of ['error: main.asm(2): syntax error','PROGRAM.ASM:2: error','main.asm:99\nmain.asm:2: error']){
  const location=firstWorkspaceDiagnosticLocation(raw,map);
  assert.deepEqual(location,map[1]);
  assert.ok(Object.isFrozen(location));
 }
 for(const raw of ['actors/check.inc:1', 'other/main.asm:2','other\\PROGRAM.ASM:2','main.asm:0','main.asm(3)','main.asm:9007199254740993']){
  assert.equal(firstWorkspaceDiagnosticLocation(raw,map),null);
 }
 assert.equal(mapWorkspaceDiagnostics('main.asm(2): error',map),'actors/check.inc:1: error');
});

test('seven browser assembler error formats resolve through the same mapped location',()=>{
 const byMachine={
  atari:'main.asm:2: Error: Hexadecimal digit expected',
  spectrum:'main.asm:2: Invalid assembly syntax.',
  atari2600:'main.asm:2: Error: Hexadecimal digit expected',
  gameboy:'error: Undefined macro `QATESTINVALID_OPCODE`\n    at main.asm(2)',
  dos:'PROGRAM.ASM:2: error: parser: instruction expected',
  nes:'main.asm:2: Error: Hexadecimal digit expected',
  c64:'main.asm:2: Error: Hexadecimal digit expected',
 };
 for(const [id,raw] of Object.entries(byMachine)){
  assert.deepEqual(firstWorkspaceDiagnosticLocation(raw,map),map[1],id);
  assert.match(mapWorkspaceDiagnostics(raw,map),/actors\/check\.inc:1/,id);
 }
 assert.equal(mapWorkspaceDiagnostics('sub/main.asm:2: untouched',map),'sub/main.asm:2: untouched');
});

test('RGBDS warning then two errors excludes the warning and deduplicates combined and split messages',()=>{
 const lineMap=Array.from({length:9},(_,i)=>({fileId:'actors',path:'actors/check.inc',line:i+1}));
 const raw=['warning: QA warning before errors [-Wuser]','    at main.asm(6)','error: syntax error, unexpected end of line','    at main.asm(7)','error: syntax error, unexpected end of line','    at main.asm(9)','Assembly aborted with 2 errors'];
 for(const values of [raw,[raw.join('\n'),...raw]]){
  const problems=workspaceDiagnosticProblems(values,lineMap);
  assert.deepEqual(problems.map(({kind,line})=>[kind,line]),[['error',7],['error',9]]);
  assert.ok(problems.every(item=>Object.isFrozen(item)&&item.path==='actors/check.inc'));
 }
});
test('NASM and ca65 errors beat warnings and output is bounded without inventing paths',()=>{
 const lineMap=Array.from({length:20},(_,i)=>({fileId:'src',path:'actors/check.inc',line:i+1}));
 const lines=['PROGRAM.ASM:1: warning: QA warning','other/main.asm:2: Error: not the virtual input',...Array.from({length:12},(_,n)=>'main.asm:'+(n+3)+': Error: Expected expression')];
 const problems=workspaceDiagnosticProblems(lines,lineMap);
 assert.equal(problems.length,MAX_BUILD_PROBLEMS);
 assert.deepEqual(problems.map(({line})=>line),Array.from({length:MAX_BUILD_PROBLEMS},(_,n)=>n+3));
});

test('report signals omitted diagnostics without changing the navigable result order',()=>{
 const lineMap=Array.from({length:12},(_,i)=>({fileId:'src',path:'actors/check.inc',line:i+1}));
 const raw=['main.asm:1: warning: QA',...Array.from({length:10},(_,n)=>'main.asm:'+(n+2)+': error: Expected expression')];
 const report=workspaceDiagnosticReport(raw,lineMap);
 assert.equal(report.truncated,true);
 assert.equal(report.problems.length,MAX_BUILD_PROBLEMS);
 assert.deepEqual(report.problems,workspaceDiagnosticProblems(raw,lineMap));
 assert.equal(workspaceDiagnosticReport(['main.asm:1: error: QA'],lineMap).truncated,false);
 assert.equal(workspaceDiagnosticReport(['main.asm:1: error: QA',...Array(1001).fill('plain log')],lineMap).truncated,true);
});
