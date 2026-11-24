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
 const result=planSourceCommit(base,index);
 assert.equal(result.files.get('Main.asm'),'SEI\r\n');
 assert.equal(result.files.get(add.path),'CLI');
 assert.equal(result.files.get('Unrelated.txt'),'never edit');
 assert.ok(!result.changes.some(row=>['Unrelated.txt','lib/old.inc','Main.asm'].includes(row.path)));
});
test('explicit managed deletion and rename preserve unrelated remote source',()=>{
 const {base,local}=maps(), index=new Map();
 for(const row of sourceControlChanges(base,local))index.set(row.path,row.after);
 const {changes,files}=planSourceCommit(base,index);
 assert.deepEqual(changes.filter(row=>row.action==='Delete').map(row=>row.path),['lib/old.inc']);
 assert.equal(files.has('Unrelated.txt'),true);
 assert.deepEqual(JSON.parse(files.get(WORKSPACE_META)).paths,['Main.asm','lib/new.inc']);
 assert.throws(()=>planSourceCommit(base,new Map([['Unrelated.txt',undefined]])),/does not manage/);
 assert.deepEqual(checkoutSourceControl(files,{mainPath:'Main.asm'}).files.map(file=>file.path),['Main.asm','lib/new.inc']);
});
test('first commit requires an entry and can land only a staged part of the workspace',()=>{
 const {local}=maps();
 assert.throws(()=>planSourceCommit(new Map(),new Map([['lib/new.inc','CLI']])),/build entry/);
 const empty=new Map();
 const settings=sourceControlChanges(empty,local).find(row=>row.path===WORKSPACE_META);
 const result=planSourceCommit(empty,new Map([[WORKSPACE_META,settings.after],['Main.asm','SEI\n']]));
 assert.equal(result.files.has('lib/new.inc'),false);
 assert.deepEqual(JSON.parse(result.files.get(WORKSPACE_META)).paths,['Main.asm']);
});

test('entry-only edits have a diff, but unstaged settings cannot ride along with a file edit',()=>{
 const {base}=maps(),local=new Map(base);
 local.set(WORKSPACE_META,meta('lib/old.inc',['Main.asm','lib/old.inc']));
 let rows=sourceControlChanges(base,local);
 assert.deepEqual(rows.map(r=>r.path),[WORKSPACE_META]);
 assert.equal(JSON.parse(rows[0].after).entry,'lib/old.inc');
 local.set('Main.asm','NOP');
 rows=sourceControlChanges(base,local);
 const sourceOnly=stageSourceChange(new Map(),rows.find(r=>r.path==='Main.asm'),base);
 assert.equal(planSourceCommit(base,sourceOnly).files.get(WORKSPACE_META),base.get(WORKSPACE_META));
 const combined=stageSourceChange(sourceOnly,rows.find(r=>r.path===WORKSPACE_META),base);
 assert.equal(JSON.parse(planSourceCommit(base,combined).files.get(WORKSPACE_META)).entry,'lib/old.inc');
});
test('initial commit uses staged settings even after the working entry changes',()=>{
 const {local}=maps(),base=new Map();
 const index=new Map(sourceControlChanges(base,local).filter(r=>r.path!=='lib/new.inc').map(r=>[r.path,r.after]));
 local.set(WORKSPACE_META,meta('lib/new.inc',['Main.asm','lib/new.inc']));
 const rows=sourceControlChanges(base,local,index).filter(r=>r.path===WORKSPACE_META);
 assert.deepEqual(rows.map(r=>[r.staged,JSON.parse(r.after).entry]),[[true,'Main.asm'],[false,'lib/new.inc']]);
 const {files}=planSourceCommit(base,index);
 assert.deepEqual(JSON.parse(files.get(WORKSPACE_META)).paths,['Main.asm']);
 assert.equal(JSON.parse(files.get(WORKSPACE_META)).entry,'Main.asm');
});
test('deleting the committed build entry requires staging its replacement settings',()=>{
 const {base}=maps(),local=new Map([['lib/old.inc','CLC'],[WORKSPACE_META,meta('lib/old.inc',['lib/old.inc'])]]);
 const rows=sourceControlChanges(base,local);
 const index=stageSourceChange(new Map(),rows.find(r=>r.path==='Main.asm'),base);
 assert.throws(()=>planSourceCommit(base,index),/build entry/);
 const settings=rows.find(r=>r.path===WORKSPACE_META);
 const both=stageSourceChange(index,settings,base);
 const {files}=planSourceCommit(base,both);
 assert.equal(files.has('Main.asm'),false);
 assert.deepEqual(JSON.parse(files.get(WORKSPACE_META)).paths,['lib/old.inc']);
 assert.deepEqual(stageSourceChange(both,{...settings,staged:true},base),index);
});
