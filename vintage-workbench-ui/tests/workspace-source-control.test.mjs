import assert from 'node:assert/strict';
import test from 'node:test';
import {sourceControlChanges,stageSourceChange,planSourceCommit,checkoutSourceControl} from '../src/workspace-source-control.mjs';
import {WORKSPACE_META} from '../src/workspace-sync-model.mjs';
const meta=(entry,paths)=>JSON.stringify({version:1,name:'Retro',machineId:'nes',input:'A',entry,paths},null,2)+'\n';
const maps=()=>{
 const base=new Map([['Main.asm','SEI\r\n'],['lib/old.inc','CLC'],['Unrelated.txt','never edit'],
   [WORKSPACE_META,meta('Main.asm',['Main.asm','lib/old.inc'])]]);
 const local=new Map([['Main.asm','SEI\n'],['lib/new.inc','CLI'],[WORKSPACE_META,meta('Main.asm',['Main.asm','lib/new.inc'])]]);
 return {base,local};
};
test('stage freezes content, keeps subsequent edits unstaged and preserves untouched CRLF',()=>{
 const {base,local}=maps();
 const add=sourceControlChanges(base,local).find(row=>row.path==='lib/new.inc');
 const index=stageSourceChange(new Map(),add,base);
 local.set(add.path,'CLD');
 const rows=sourceControlChanges(base,local,index);
 assert.deepEqual(rows.filter(r=>r.path===add.path).map(({before,after,staged})=>[before,after,staged]),[[undefined,'CLI',true],['CLI','CLD',false]]);
 assert.ok(!rows.some(row=>row.path==='Main.asm'));
 const result=planSourceCommit(base,local,index);
 assert.equal(result.files.get('Main.asm'),'SEI\r\n');
 assert.equal(result.files.get(add.path),'CLI');
 assert.equal(result.files.get('Unrelated.txt'),'never edit');
 assert.ok(!result.changes.some(row=>['Unrelated.txt','lib/old.inc','Main.asm'].includes(row.path)));
});
test('explicit managed deletion and rename preserve unrelated remote source',()=>{
 const {base,local}=maps(), index=new Map();
 for(const row of sourceControlChanges(base,local))index.set(row.path,row.after);
 const {changes,files}=planSourceCommit(base,local,index);
 assert.deepEqual(changes.filter(row=>row.action==='Delete').map(row=>row.path),['lib/old.inc']);
 assert.equal(files.has('Unrelated.txt'),true);
 assert.deepEqual(JSON.parse(files.get(WORKSPACE_META)).paths,['Main.asm','lib/new.inc']);
 assert.throws(()=>planSourceCommit(base,local,new Map([['Unrelated.txt',undefined]])),/does not manage/);
 assert.deepEqual(checkoutSourceControl(files,{mainPath:'Main.asm'}).files.map(file=>file.path),['Main.asm','lib/new.inc']);
});
test('first commit requires an entry and can land only a staged part of the workspace',()=>{
 const {local}=maps();
 assert.throws(()=>planSourceCommit(new Map(),local,new Map([['lib/new.inc','CLI']])),/build entry/);
 const result=planSourceCommit(new Map(),local,new Map([['Main.asm','SEI\n']]));
 assert.equal(result.files.has('lib/new.inc'),false);
 assert.deepEqual(JSON.parse(result.files.get(WORKSPACE_META)).paths,['Main.asm']);
});
