import assert from 'node:assert/strict';
import { test } from 'node:test';
import {firstWorkspaceDiagnosticLocation,mapWorkspaceDiagnostics} from '../src/workspace-source.mjs';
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
