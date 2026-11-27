import test from 'node:test';
import assert from 'node:assert/strict';
import {createProject} from '../src/project-state.js';
import {WORKSPACE_META,exportWorkspace,importWorkspace,planWorkspaceWrite,validateReadMap} from '../src/workspace-sync-model.mjs';
import {applyDesktopWrite,previewDesktopWrite,readDesktopFolder} from '../src/workspace-local-folder.mjs';
import {createGithubWorkspace,githubTarget} from '../src/workspace-github.mjs';

const encoder=new TextEncoder(), noEntry=()=>new DOMException('Missing','NotFoundError');
const original={...createProject('nes'),version:2,name:'My NES project',source:'JSR Paint\n',entryFileId:'main',activeFileId:'main',
 files:[{id:'main',path:'Main.asm',source:'JSR Paint\n'},{id:'paint',path:'lib/paint.inc',source:'Paint: RTS\n'}]};
const desired=exportWorkspace(original,'Main.asm');

function directory(name='project'){
 const children=new Map();
 return {name,kind:'directory',children,async *entries(){yield* children.entries();},
  async removeEntry(key,{recursive}){assert.equal(recursive,false);if(!children.delete(key))throw noEntry();},
  async getDirectoryHandle(key,{create}={}){
   if(!children.has(key)&&create)children.set(key,directory(key));
   const entry=children.get(key);if(!entry)throw noEntry();
   if(entry.kind!=='directory')throw new DOMException('Not directory','TypeMismatchError');return entry;
  },
  async getFileHandle(key,{create}={}){
   if(!children.has(key)&&create)children.set(key,file(''));
   const entry=children.get(key);if(!entry)throw noEntry();
   if(entry.kind!=='file')throw new DOMException('Not file','TypeMismatchError');return entry;
  }};
}
function file(content){
 return {kind:'file',content,async getFile(){const bytes=encoder.encode(this.content);return {size:bytes.length,arrayBuffer:async()=>bytes.buffer};},
  async createWritable({mode}){assert.equal(mode,'exclusive');let staged;return {write:async value=>{staged=value;},close:async()=>{this.content=staged;},abort:async()=>{}};}};
}

test('desktop folder round trip writes real relative file names and never deletes unrelated objects',async()=>{
 const target=directory(), unrelated=directory('.git');
 unrelated.children.set('Config.txt',file('NO'));
 target.children.set('.git',unrelated);target.children.set('image.png',file('IGNORED'));
 const changes=planWorkspaceWrite(desired,await previewDesktopWrite(target,desired.keys()));
 assert.deepEqual(changes.map(x=>x.path),['Main.asm','lib/paint.inc',WORKSPACE_META]);
 assert.equal(await applyDesktopWrite(target,changes),3);
 const readback=await readDesktopFolder(target);
 assert.deepEqual(readback,desired);assert.ok(target.children.has('.git'));assert.ok(target.children.has('image.png'));
 const project=importWorkspace(readback,{...createProject('dos'),mainPath:'other.asm'});
 assert.equal(project.machineId,'nes');assert.equal(project.source,'JSR Paint\n');
 assert.equal(project.files.find(x=>x.id===project.entryFileId).path,'Main.asm');
 assert.deepEqual(exportWorkspace(project,'other.asm'),desired);
});

test('desktop refuses stale reviewed overwrites and preserves the new desktop content',async()=>{
 const target=directory(), model=file('OLD');
 target.children.set('Main.asm',model);
 const changes=planWorkspaceWrite(desired,await previewDesktopWrite(target,desired.keys()));
 model.content='NEW DATA';
 await assert.rejects(applyDesktopWrite(target,changes),/changed since review/);
 assert.equal(model.content,'NEW DATA');assert.equal(target.children.size,1);
 target.children.delete('Main.asm');target.children.set('MAIN.asm',model);
 await assert.rejects(previewDesktopWrite(target,desired.keys()),/capitalized/);
});

test('desktop Add refuses a file created after review instead of overwriting it',async()=>{
 const target=directory(), open=target.getFileHandle.bind(target);
 const changes=planWorkspaceWrite(desired,await previewDesktopWrite(target,desired.keys()));
 target.getFileHandle=async(key,options)=>{
  if(options?.create&&key==='Main.asm'&&!target.children.has(key))target.children.set(key,file('RACE'));
  return open(key,options);
 };
 await assert.rejects(applyDesktopWrite(target,changes),/0 of \d+ files written\. Desktop file changed/);
 assert.equal(target.children.get('Main.asm').content,'RACE');
});

test('desktop removes only explicitly reviewed managed files, and never deletes extra source',async()=>{
 const target=directory();
 const previous=new Map(desired), metadata=JSON.parse(previous.get(WORKSPACE_META));
 metadata.paths.push('obsolete.asm');
 previous.set(WORKSPACE_META,JSON.stringify(metadata));
 previous.set('obsolete.asm','RTS');
 previous.set('unrelated.asm','NOP');
 await applyDesktopWrite(target,planWorkspaceWrite(previous,new Map()));
 const listing=await readDesktopFolder(target);
 assert.ok(!planWorkspaceWrite(desired,listing).some(x=>x.action==='Delete'));
 const plan=planWorkspaceWrite(desired,listing,{removeManaged:true});
 assert.deepEqual(plan.filter(x=>x.action==='Delete').map(x=>x.path),['obsolete.asm']);
 await applyDesktopWrite(target,plan);
 assert.ok(target.children.has('unrelated.asm'));
 assert.ok(!target.children.has('obsolete.asm'));
});
test('workspace input rejects traversal, Windows aliases and path collisions; CRLF opens in editor',()=>{
 assert.throws(()=>validateReadMap(new Map([['../Bad.asm','NOP']])),/unsafe/);
 assert.throws(()=>validateReadMap(new Map([['Lib/a.asm','NOP'],['lib/b.asm','NOP']])),/Case collision/);
 assert.throws(()=>validateReadMap(new Map([['nul.asm','NOP']])),/unsafe/);
 const p=importWorkspace(new Map([['Main.asm','LDA #1\r\n']]),{...createProject('nes'),mainPath:'Main.asm'});
 assert.equal(p.source,'LDA #1\n');
});

const A='a'.repeat(40), B='b'.repeat(40), C='c'.repeat(40), D='d'.repeat(40), E='e'.repeat(40), F='f'.repeat(40);
function githubFixture({symlink=false,managed=false}={}){
 const meta=JSON.parse(desired.get(WORKSPACE_META));meta.paths.push('obsolete.asm');
 const metadata=JSON.stringify(meta);
 let current=A;const calls=[];
 const send=async(url,init)=>{
  assert.ok(url.startsWith('https://api.github.com/repos/test/project/'));
  assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.equal(init.cache,'no-store');
  const path=url.split('test/project')[1], method=init.method, body=init.body&&JSON.parse(init.body);
  calls.push({path,method,body});
  const response=data=>({ok:true,text:async()=>JSON.stringify(data)});
  if(method==='GET'&&path==='/git/ref/heads/main')return response({ref:'refs/heads/main',object:{sha:current,type:'commit'}});
  if(method==='GET'&&path==='/git/commits/'+A)return response({tree:{sha:B}});
  if(method==='GET'&&path==='/git/trees/'+B)return response({tree:[{path:'project',type:'tree',sha:C}]});
  if(method==='GET'&&path==='/git/trees/'+C+'?recursive=1')return response({tree:[
   {path:'Main.asm',type:'blob',mode:symlink?'120000':'100644',sha:D,size:3},
   {path:'unmanaged.png',type:'blob',mode:'100644',sha:F,size:1},
   ...(managed?[{path:WORKSPACE_META,type:'blob',mode:'100644',sha:E,size:metadata.length},{path:'obsolete.asm',type:'blob',mode:'100644',sha:F,size:3}]:[]),
  ]});
  if(method==='GET'&&path==='/git/blobs/'+D)return response({sha:D,encoding:'base64',content:btoa('OLD')});
  if(managed&&method==='GET'&&path==='/git/blobs/'+E)return response({sha:E,encoding:'base64',content:btoa(metadata)});
  if(managed&&method==='GET'&&path==='/git/blobs/'+F)return response({sha:F,encoding:'base64',content:btoa('RTS')});
  if(method==='POST'&&path==='/git/trees')return response({sha:E});
  if(method==='POST'&&path==='/git/commits')return response({sha:F});
  if(method==='PATCH'&&path==='/git/refs/heads/main'){current=body.sha;return response({object:{sha:current}});}
  throw new Error('Unexpected GitHub request: '+method+' '+path);
 };
 const target=githubTarget('test/project','main','project');
 return {calls,client:createGithubWorkspace(target,'github_pat_'+'t'.repeat(40),{fetch:send}),advance(){current=E;}};
}
test('GitHub stages only reviewed files in one tree and commits with a non-force branch update',async()=>{
 const fixture=githubFixture(), snapshot=await fixture.client.read();
 assert.equal(snapshot.files.get('Main.asm'),'OLD');
 assert.ok(!snapshot.files.has('unmanaged.png'));
 const changes=planWorkspaceWrite(desired,snapshot.files);
 assert.equal(fixture.calls.filter(c=>c.method!=='GET').length,0);
 assert.equal(await fixture.client.push(snapshot,changes),F);
 const writes=fixture.calls.filter(c=>c.method!=='GET');
 assert.equal(writes[0].body.base_tree,B);
 assert.ok(writes[0].body.tree.every(row=>row.path.startsWith('project/')&&typeof row.content==='string'));
 assert.deepEqual(writes[1].body.parents,[A]);
 assert.deepEqual(writes[2].body,{sha:F,force:false});
});

test('GitHub refuses stale branches, unknown destinations and symbolic links without writing',async()=>{
 const fixture=githubFixture(), snapshot=await fixture.client.read();
 fixture.advance();
 await assert.rejects(fixture.client.push(snapshot,planWorkspaceWrite(desired,snapshot.files)),/branch changed/);
 assert.equal(fixture.calls.filter(c=>c.method!=='GET').length,0);
 await assert.rejects(githubFixture({symlink:true}).client.read(),/normal source file/);
 assert.throws(()=>githubTarget('test/project','../main','project'),/branch/);
 assert.throws(()=>githubTarget('test/project','main','.git'),/dedicated/);
});


test('GitHub only stages reviewed deletes of managed source paths, not inferred deletes',async()=>{
 const fixture=githubFixture({managed:true}), snapshot=await fixture.client.read();
 const changes=planWorkspaceWrite(desired,snapshot.files,{removeManaged:true});
 await fixture.client.push(snapshot,changes);
 const tree=fixture.calls.find(call=>call.method==='POST'&&call.path==='/git/trees').body.tree;
 assert.deepEqual(tree.filter(row=>row.sha===null),[{path:'project/obsolete.asm',mode:'100644',type:'blob',sha:null}]);
 const other=githubFixture({managed:true}), fresh=await other.client.read();
 await assert.rejects(other.client.push(fresh,[{path:'Main.asm',before:'OLD',text:null,action:'Delete'}]),/Invalid GitHub sync plan/);
});

test('creating a draft commit does not move the branch; only explicit push can fast-forward',async()=>{
 const fixture=githubFixture(), snapshot=await fixture.client.read();
 const draft=await fixture.client.commit(snapshot,planWorkspaceWrite(desired,snapshot.files),'Add vintage code');
 assert.equal(fixture.calls.some(c=>c.method==='PATCH'),false);
 assert.equal(fixture.calls.find(c=>c.path==='/git/commits'&&c.method==='POST').body.message,'Add vintage code');
 await assert.rejects(fixture.client.publish({...draft}),/No valid commit/);
 fixture.advance();
 await assert.rejects(fixture.client.publish(draft),/branch changed/);
 assert.equal(fixture.calls.some(c=>c.method==='PATCH'),false);
 const clean=githubFixture(), base=await clean.client.read();
 assert.equal(await clean.client.publish(await clean.client.commit(base,planWorkspaceWrite(desired,base.files),'Ready')),F);
 assert.deepEqual(clean.calls.find(c=>c.method==='PATCH').body,{sha:F,force:false});
});
