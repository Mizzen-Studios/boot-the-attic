// Exact schema/state contracts and deterministic room integration. No browser,
// live Kiro service, GPU, or physical download acceptance is implied.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {environment,respond,flush,until}=require('./test_room_ui.cjs');
const source=async name=>readFile(new URL('../src/'+name,import.meta.url),'utf8');
const data=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const stateURL=data(await source('project-state.js'));
const {createProject,ProjectStore,parseProject,serializeProject,workspaceFiles,workspaceEntry,projectContentIdentity,replaceActiveSource,validWorkspacePath}=await import(stateURL);
const controllerURL=data((await source('room-controller.js')).replace("'./project-state.js'",JSON.stringify(stateURL)));
const {createRoomController}=await import(controllerURL);
const {prepareKiroRequest,requestIsCurrent,parseKiroProposal,approvedProposalSource}=await import(data((await source('kiro-proposals.mjs')).replace("'./project-state.js'",JSON.stringify(stateURL))));
const main={id:'main',path:'src/main.asm',source:'SECTION "Code", ROM0\nINCLUDE "lib/sprite.inc"\n'};
const dependency={id:'sprite',path:'src/lib/sprite.inc',source:'db 1\n'};
const unused={id:'notes',path:'notes.inc',source:'; unrelated source\n'};
function workspace({machineId='gameboy',files=[main,dependency,unused],entryFileId='main',activeFileId='main',...extra}={}) {
 return parseProject(JSON.stringify({...createProject(machineId),version:2,files,entryFileId,activeFileId,source:files.find(file=>file.id===activeFileId)?.source,...extra}));
}
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const sha=text=>createHash('sha256').update(text).digest('hex');
async function room(project=workspace()) {const e=environment();respond(e.requests[0],'initial example');await flush();load(e,project);return e;}
function load(e,project) {e.value(`controller.load(parseProject(${JSON.stringify(serializeProject(project))}),{discard:true})`);}
async function finishBuild(e,index=e.builds.length-1,diagnostics=[]) {e.builds[index].resolve({program:new Uint8Array([1,2,3]),diagnostics,compilerVersion:'test double'});await until(()=>!e.value('starting'));}
function reply(e,payload) {e.requests.at(-1).resolve({ok:true,status:200,headers:{get:()=> 'application/json'},json:async()=>payload});}
async function stageKiro(e) {
 e.e.kiroToken.value='t'.repeat(43);e.e.kiroPair.click();reply(e,{state:'disconnected'});await flush();
 e.e.kiroConnect.click();reply(e,{state:'ready',freeCredits:9});await flush();
 e.e.kiroInstruction.value='Change only this file';e.e.kiroInstruction.fire('input');e.e.kiroIncludeSource.checked=true;e.e.kiroPrepare.click();
 e.e.kiroShare.checked=true;e.e.kiroSend.click();
 reply(e,{text:JSON.stringify({format:'second-life-source-v1',machineId:'gameboy',summary:'Current file only',source:'db 2\n'}),status:{state:'ready',freeCredits:8}});await flush();
 assert.equal(e.e.kiroApply.disabled,false);
}

test('v1 remains exact on import/export; explicit workspace migration retains its source',()=>{
 const v1=createProject('dos','bits 16\nint 0x20');assert.equal(parseProject(serializeProject(v1)).version,1);assert.equal(Object.hasOwn(v1,'files'),false);
 assert.deepEqual(workspaceFiles(v1,'KEYPROOF.ASM'),[{id:'main',path:'KEYPROOF.ASM',source:v1.source}]);
 const store=new ProjectStore(v1);store.edit({files:[{id:'main',path:'KEYPROOF.ASM',source:v1.source},{id:'extra',path:'lib/data.inc',source:'db 1'}],entryFileId:'main',activeFileId:'extra'});
 assert.equal(store.snapshot.version,2);assert.equal(store.snapshot.source,'db 1');assert.equal(store.snapshot.files[0].source,v1.source);assert.equal(store.dirty,true);
});
test('v2 source, every file, entry and active ID round-trip as deeply immutable snapshots',()=>{
 const p=workspace({activeFileId:'sprite'}),copy=parseProject(serializeProject(p));assert.deepEqual(copy,p);
 for(const object of [copy,copy.files,...copy.files])assert.ok(Object.isFrozen(object));
 const files=[{...main},{...dependency}];const store=new ProjectStore(workspace());store.edit({files});files[1].source='external mutation';files.push({...unused});
 assert.equal(store.snapshot.files.length,2);assert.equal(store.snapshot.files[1].source,dependency.source);assert.throws(()=>{store.snapshot.files[0].source='bad';},TypeError);
});
test('strict v2 schema rejects missing fields, extra fields, bad IDs and source desynchronization',()=>{
 const p=JSON.parse(serializeProject(workspace()));
 for(const key of ['files','entryFileId','activeFileId']){const next={...p};delete next[key];assert.throws(()=>serializeProject(next));}
 for(const patch of [{extra:true},{source:'wrong active source'},{entryFileId:'absent'},{activeFileId:'absent'},{version:3},{files:[]},{files:'files'}])assert.throws(()=>serializeProject({...p,...patch}));
 for(const bad of [{...main,id:''},{...main,id:'../main'},{...main,id:'x'.repeat(65)},{...main,source:'\r'},{...main,source:'é'},{...main,extra:true}])assert.throws(()=>serializeProject({...p,files:[bad,dependency],source:bad.source}));
 assert.throws(()=>serializeProject({...p,files:[main,{...dependency,id:'main'}]}));
 assert.throws(()=>serializeProject({...p,files:[main,{...dependency,path:'SRC/MAIN.ASM'}]}));
});
test('workspace arrays and file fields reject accessors, sparse entries and metadata without invoking getters',()=>{
 const p=workspace();let reads=0;
 const file={...main};Object.defineProperty(file,'source',{enumerable:true,get(){reads++;return main.source;}});
 assert.throws(()=>serializeProject({...p,files:[file]}));
 const array=[main];Object.defineProperty(array,'0',{enumerable:true,get(){reads++;return main;}});
 assert.throws(()=>serializeProject({...p,files:array}));assert.throws(()=>new ProjectStore(p).edit({files:array}));
 const sparse=new Array(2);sparse[0]=main;assert.throws(()=>serializeProject({...p,files:sparse}));
 const extra=[main];extra.metadata='bad';assert.throws(()=>serializeProject({...p,files:extra}));
 const symbol=[main];symbol[Symbol('hidden')]=true;assert.throws(()=>serializeProject({...p,files:symbol}));
 const secret={...main};Object.defineProperty(secret,'source',{value:main.source,enumerable:false});assert.throws(()=>serializeProject({...p,files:[secret]}));assert.equal(reads,0);
});
test('safe paths permit nested source files but reject traversal, ambiguous names and device paths',()=>{
 for(const name of ['main.asm','lib/palette.inc','src-1/FILE_2.ASM','data/source.s'])assert.equal(validWorkspacePath(name),true,name);
 for(const name of ['', '/main.asm','../main.asm','src/../main.asm','src//main.asm','src\\main.asm','main.asm ','main file.asm','.hidden','http://file.asm','C:/main.asm','con.asm','lib/NUL.inc','COM1.asm','aux/file.asm','main.123456789','a'.repeat(120)+'.asm'])assert.equal(validWorkspacePath(name),false,name);
});
test('file and aggregate source limits plus file-count bounds are exact',()=>{
 const files=[{id:'main',path:'main.asm',source:'x'.repeat(32768)},{id:'other',path:'other.inc',source:'y'.repeat(32768)}];assert.doesNotThrow(()=>workspace({files}));
 assert.throws(()=>workspace({files:[...files,{id:'third',path:'third.inc',source:'a'}]}));
 assert.throws(()=>workspace({files:[{...files[0],source:'x'.repeat(32769)}]}));
 const many=Array.from({length:24},(_,n)=>({id:n===0?'main':'f'+n,path:`f${n}.inc`,source:''}));assert.doesNotThrow(()=>workspace({files:many}));assert.throws(()=>workspace({files:[...many,{id:'f24',path:'f24.inc',source:''}]}));
});
test('content identity excludes active tab and saved timestamp but includes files, entry and user metadata',()=>{
 const p=workspace(),baseline=projectContentIdentity(p);const store=new ProjectStore(p);store.edit({activeFileId:'sprite'});assert.equal(store.dirty,false);assert.equal(projectContentIdentity(store.snapshot),baseline);
 assert.equal(projectContentIdentity({...p,savedAt:'2026-01-01T00:00:00Z'}),baseline);
 for(const patch of [{entryFileId:'sprite'},{name:'Renamed'},{input:'B'},{files:p.files.map(file=>file.id==='notes'?{...file,source:'changed'}:file)},{files:p.files.map(file=>file.id==='sprite'?{...file,path:'renamed.inc'}:file)}]){const next=new ProjectStore(p);next.edit(patch);assert.notEqual(projectContentIdentity(next.snapshot),baseline);assert.equal(next.dirty,true);}
});
test('active and inactive file edits preserve all sibling contents and source mirror',()=>{
 const c=createRoomController({initialMachine:'gameboy',defaults:{gameboy:workspace()}});c.editFile('sprite','db 9');assert.equal(c.project.source,main.source);assert.equal(c.project.files[1].source,'db 9');
 c.activateFile('sprite');assert.equal(c.project.source,'db 9');c.edit({source:'db 10'});assert.equal(c.project.files[1].source,'db 10');assert.equal(c.project.files[0].source,main.source);
 const before=serializeProject(c.project);assert.throws(()=>c.editFile('absent','bad'));assert.throws(()=>c.activateFile('absent'));assert.throws(()=>c.updateWorkspace(c.project.files.filter(file=>file.id!=='sprite')));assert.equal(serializeProject(c.project),before);
 const replacement=replaceActiveSource(c.project,'db 11');assert.equal(replacement.files[1].source,'db 11');assert.equal(c.project.files[1].source,'db 10');
});
test('active tab changes during an asynchronous save do not dirty or supersede saved contents',async()=>{
 const pending=deferred();let saved;const c=createRoomController({initialMachine:'gameboy',defaults:{gameboy:workspace()},persistence:{save:project=>{saved=project;return pending.promise;}}});
 c.editFile('sprite','db 2');const result=c.save();c.activateFile('sprite');pending.resolve();assert.equal((await result).status,'saved');assert.equal(c.dirty,false);assert.equal(c.project.activeFileId,'sprite');assert.equal(c.project.source,'db 2');assert.equal(saved.activeFileId,'main');
});
test('dependency edits, rename, delete and edit-back races cannot let an older save mark newer work saved',async()=>{
 for(const mutate of [c=>c.editFile('sprite','db 3'),c=>c.updateWorkspace(c.project.files.map(f=>f.id==='sprite'?{...f,path:'changed.inc'}:f)),c=>c.updateWorkspace(c.project.files.filter(f=>f.id!=='notes')),c=>{c.editFile('sprite','other');c.editFile('sprite','db 2');}]){
  const pending=deferred();const c=createRoomController({initialMachine:'gameboy',defaults:{gameboy:workspace()},persistence:{save:()=>pending.promise}});c.editFile('sprite','db 2');const result=c.save();mutate(c);pending.resolve();assert.equal((await result).status,'superseded');assert.equal(c.dirty,true);
 }
});
test('automatic source initialization never populates or replaces a workspace file',()=>{
 const files=[{...main,source:''},dependency];const c=createRoomController({initialMachine:'gameboy',defaults:{gameboy:workspace({files})}});assert.equal(c.initializeSource('automatic'),false);assert.equal(c.project.files[0].source,'');assert.equal(c.project.files[1].source,dependency.source);assert.equal(c.dirty,false);
});
test('Kiro transmits only selected current-file source; candidates replace only that file',()=>{
 const p=workspace({activeFileId:'sprite'}),request=prepareKiroRequest({project:p,revision:1,mode:'build',instruction:'Edit this file',includeSource:true});
 assert.ok(request.text.includes(JSON.stringify(dependency.source)));assert.ok(request.text.includes(dependency.path));assert.ok(!request.text.includes(JSON.stringify(main.source)));assert.ok(!request.text.includes(unused.source.trim()));
 assert.match(request.text,/dependency fragment/);const proposal=parseKiroProposal(JSON.stringify({format:'second-life-source-v1',machineId:'gameboy',summary:'Edit',source:'db 3'}),request);
 assert.equal(approvedProposalSource(proposal,p,1,true),'db 3');assert.equal(request.project.files[0].source,main.source);assert.ok(Object.isFrozen(request.project.files));
});
test('complete Kiro snapshot and revision block file-switch, rename, delete, sibling edits and change-back races',()=>{
 const p=workspace({activeFileId:'sprite'}),request=prepareKiroRequest({project:p,revision:1,mode:'build',instruction:'Edit this file'}),proposal=parseKiroProposal(JSON.stringify({format:'second-life-source-v1',machineId:'gameboy',summary:'Edit',source:'db 3'}),request);
 for(const patch of [{activeFileId:'main'},{entryFileId:'sprite'},{files:p.files.map(file=>file.id==='sprite'?{...file,path:'renamed.inc'}:file)},{files:p.files.filter(file=>file.id!=='notes')},{files:p.files.map(file=>file.id==='main'?{...file,source:'new entry'}:file)}]){const store=new ProjectStore(p);store.edit(patch);assert.equal(requestIsCurrent(request,store.snapshot,1),false);assert.throws(()=>approvedProposalSource(proposal,store.snapshot,1,true),/changed/);}
 assert.equal(requestIsCurrent(request,p,2),false);assert.throws(()=>approvedProposalSource(proposal,p,2,true),/changed/);
});

test('room builds the entry while dependency tab is active and captures exact expanded hash and maps',async()=>{
 const e=await room(workspace({activeFileId:'sprite'}));e.e.startBtn.click();assert.equal(e.builds[0].source,'SECTION "Code", ROM0\ndb 1\n\n');assert.equal(e.e.source.value,dependency.source);await finishBuild(e,0,['warning: main.asm:2: detail']);
 assert.equal(e.value('lastBuild.source'),e.builds[0].source);assert.equal(e.value('lastBuild.sourceSha256'),sha(e.builds[0].source));assert.equal(e.value('lastBuild.workspaceSha256'),sha(e.value('lastBuild.workspaceIdentity')));
 assert.equal(e.value('lastBuild.entryFileId'),'main');assert.equal(e.value('lastBuild.entryPath'),main.path);assert.equal(e.value('lastBuild.dependencies.length'),2);assert.equal(e.value('buildIsCurrent(lastBuild)'),true);assert.doesNotMatch(e.e.binaryBtn.textContent,/older/);assert.match(e.e.diagnostics.textContent,/src\/lib\/sprite.inc:1/);
});
test('room captures dependency edits during compile as older output, independent of the open tab',async()=>{
 const e=await room();e.e.startBtn.click();const captured=e.builds[0].source;e.value("controller.editFile('sprite','db 8\\n')");assert.equal(e.value('buildIsCurrent(buildingWorkspace)'),false);await finishBuild(e);assert.equal(e.value('lastBuild.source'),captured);assert.equal(e.value('buildIsCurrent(lastBuild)'),false);assert.match(e.e.binaryBtn.textContent,/older source/);assert.match(e.e.status.textContent,/dependencies/);
});
test('room active-tab and unused-file edits do not make native dependency evidence stale',async()=>{
 const e=await room();e.e.startBtn.click();e.value("controller.activateFile('sprite')");assert.equal(e.value('buildIsCurrent(buildingWorkspace)'),true);await finishBuild(e);e.value("controller.editFile('notes','; updated notes')");assert.equal(e.value('buildIsCurrent(lastBuild)'),true);e.value("controller.updateWorkspace(controller.project.files,{entryFileId:'sprite',activeFileId:'notes'})");assert.equal(e.value('buildIsCurrent(lastBuild)'),false);
});
test('room maps failed compiler lines to captured dependency source even after files change',async()=>{
 const e=await room();e.e.startBtn.click();e.value("controller.editFile('sprite','db 7\\ndb 8')");const error=Object.assign(new Error('main.asm:2: bad opcode'),{diagnostics:['main.asm(3): second line']});e.builds[0].reject(error);await until(()=>!e.value('starting'));
 assert.match(e.e.diagnostics.textContent,/src\/lib\/sprite.inc:1: bad opcode/);assert.match(e.e.diagnostics.textContent,/src\/lib\/sprite.inc:2: second line/);assert.equal(e.instances.length,0);assert.equal(e.value('lastBuild'),null);
});
test('room blocks missing workspace includes before calling a compiler',async()=>{
 const e=await room(workspace({files:[main]}));e.e.startBtn.click();await flush();assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.match(e.e.diagnostics.textContent,/src\/main.asm:2: Missing workspace include/);assert.equal(e.value('starting'),false);
});
test('room saves all files and entry; changing tabs retains browser-saved identity',async()=>{
 const e=await room();e.value("controller.editFile('sprite','db 2')");e.e.saveBtn.click();await flush();const saved=e.authority('second-life.project-disks.v1')[0];assert.equal(saved.version,2);assert.equal(saved.entryFileId,'main');assert.equal(saved.files.length,3);assert.equal(saved.files[1].source,'db 2');
 e.value("controller.activateFile('sprite')");assert.equal(e.value('controller.dirty'),false);assert.equal(e.value('savedProjectContents.get(projectSlot(controller.project))===projectContent(controller.project)'),true);
 e.value("controller.editFile('notes','; new notes')");assert.equal(e.value('savedProjectContents.get(projectSlot(controller.project))===projectContent(controller.project)'),false);
});
test('room automatic and manual examples respect workspace boundaries and cancellation',async()=>{
 const e=await room(workspace({activeFileId:'sprite'})),count=e.requests.length;e.value('loadSample(true)');await flush();assert.equal(e.requests.length,count);assert.equal(e.e.source.value,dependency.source);
 e.setConfirm(false);e.e.sampleBtn.click();respond(e.requests.at(-1),'new example');await flush();assert.equal(e.value('controller.project.files[0].source'),main.source);assert.equal(e.value('controller.project.files[1].source'),dependency.source);
 e.setConfirm(true);e.e.sampleBtn.click();respond(e.requests.at(-1),'new example');await flush();assert.equal(e.value('controller.project.activeFileId'),'main');assert.equal(e.e.source.value,'new example');assert.equal(e.value('controller.project.files[1].source'),dependency.source);
});
test('room secondary-editor Kiro proposals apply to its actual file without replacing the entry',async()=>{
 const e=await room();e.value("workspaceWorkbench.openFile('sprite',{secondary:true})");await stageKiro(e);assert.ok(e.e.kiroBefore.value===dependency.source);e.e.kiroApprove.checked=true;e.e.kiroApply.click();assert.equal(e.value('controller.project.files[1].source'),'db 2\n');assert.equal(e.value('controller.project.files[0].source'),main.source);assert.equal(e.value('controller.project.activeFileId'),'main');
 e.e.kiroUndo.click();assert.equal(e.value('controller.project.files[1].source'),dependency.source);assert.equal(e.e.source.value,main.source);
});
test('room Kiro proposal is invalid after context switch-back or dependency edit, even with forced Apply click',async()=>{
 for(const change of ["workspaceWorkbench.openFile('sprite');workspaceWorkbench.openFile('main')","controller.editFile('sprite','db 9')","controller.updateWorkspace(controller.project.files.map(f=>f.id==='sprite'?{...f,path:'renamed.inc'}:f))"]){
  const e=await room();await stageKiro(e);e.value(change);assert.equal(e.e.kiroApply.disabled,true);e.e.kiroApprove.checked=true;e.e.kiroApply.click();assert.equal(e.value('controller.project.files[0].source'),main.source);assert.match(e.e.kiroStatus.textContent,/changed/);
 }
});
test('guide opens the build entry before selecting START_X while dependency is active',async()=>{
 const sample=await source('examples/ghost-garden.asm');const e=environment();respond(e.requests[0],sample);await flush();load(e,workspace({files:[{...main,source:sample},dependency],activeFileId:'sprite'}));
 // The Game Boy guide is a project in Learning's existing chooser: learningToggle opens Learning, learningPicker opens the chooser,
 // and the rendered Game Boy card in learningProjectCards starts it explicitly. There is no separate Start here tab or details.
 e.e.learningToggle.click();await flush();assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,true);
 assert.equal(e.e.startHereLesson,undefined);assert.equal(e.e.learningTabStart,undefined);
 e.e.learningPicker.click();assert.equal(e.e.learningBrowse.hidden,false);
 const card=e.e.learningProjectCards.children.find(child=>child.children.some(part=>part.tagName==='STRONG'&&part.textContent==='Explore Game Boy source'));assert.ok(card,'rendered Game Boy project card');
 assert.equal(e.builds.length,0);card.click();assert.equal(e.e.learningProjectView.hidden,false);assert.equal(e.e.creationGuide.hidden,false);
 // Selecting only shows the lesson: nothing is built or switched until the guide's own action.
 assert.equal(e.builds.length,0);assert.equal(e.value('controller.project.activeFileId'),'sprite');
 e.e.creationAction.click();await until(()=>e.builds.length===1);await finishBuild(e);e.instances[0].frame({width:160,height:144});assert.match(e.e.creationProgress.textContent,/Step 3/);assert.equal(e.value('controller.project.activeFileId'),'sprite');
 e.e.creationAction.click();assert.equal(e.value('controller.project.activeFileId'),'main');assert.equal(e.e.source.value,sample);assert.equal(e.e.source.value.slice(e.e.source.selectionStart,e.e.source.selectionEnd),'80');assert.equal(e.value('controller.project.files[1].source'),dependency.source);
});
test('secondary-file switch-back cannot reactivate a previously reviewed Kiro proposal',async()=>{
 const e=await room();e.value("workspaceWorkbench.openFile('sprite',{secondary:true})");await stageKiro(e);const before=e.value('documentRevision');
 e.value("workspaceWorkbench.openFile('notes',{secondary:true});workspaceWorkbench.openFile('sprite',{secondary:true})");assert.ok(e.value('documentRevision')>before);assert.equal(e.e.kiroApply.disabled,true);e.e.kiroApprove.checked=true;e.e.kiroApply.click();assert.equal(e.value('controller.project.files[1].source'),dependency.source);
});
test('workspace imports preserve all files, while asynchronous import cannot overwrite an intervening tab change',async()=>{
 const e=await room(),replacement=workspace({files:[{...main,source:'new entry'},dependency],activeFileId:'sprite'}),pending=deferred();
 e.e.importFile.fire('change',{target:{files:[{name:'workspace.second-life.json',size:500,text:()=>pending.promise}],value:'file'}});e.value("controller.activateFile('sprite')");pending.resolve(serializeProject(replacement));await flush();assert.match(e.e.diskError.textContent,/changed while the file was loading/);assert.equal(e.value('controller.project.files[0].source'),main.source);
 e.e.importFile.fire('change',{target:{files:[{name:'workspace.second-life.json',size:500,text:async()=>serializeProject(replacement)}],value:'file'}});await flush();assert.equal(e.value('controller.project.files.length'),2);assert.equal(e.value('controller.project.entryFileId'),'main');assert.equal(e.value('controller.project.activeFileId'),'sprite');assert.equal(e.value('controller.project.files[0].source'),'new entry');assert.equal(e.value('controller.dirty'),false);
});
test('discard after a failed workspace save restores every saved file and the saved entry',async()=>{
 const e=await room();e.value("controller.editFile('sprite','db 2')");e.e.saveBtn.click();await flush();e.value("controller.updateWorkspace(controller.project.files.map(f=>f.id==='sprite'?{...f,path:'changed.inc',source:'db 8'}:f),{entryFileId:'sprite',activeFileId:'sprite'})");e.setStorageError(true);e.e.saveBtn.click();await flush();assert.equal(e.value('controller.dirty'),true);assert.equal(e.value('savedProjectContents.get(projectSlot(controller.project))===projectContent(controller.project)'),false);
 e.machine('dos').click();e.e.discardSwitch.click();await flush();e.machine('gameboy').click();await flush();assert.equal(e.value('controller.project.entryFileId'),'main');assert.equal(e.value('controller.project.files[1].source'),'db 2');assert.equal(e.value('controller.project.files[1].path'),dependency.path);assert.equal(e.value('controller.dirty'),false);
});
test('Kiro clearly names the replacement file separately from the entry that Apply/build/run assembles',async()=>{
 const e=await room();e.value("workspaceWorkbench.openFile('sprite',{secondary:true})");assert.match(e.e.kiroFileContext.textContent,/Current file: src\/lib\/sprite.inc/);assert.match(e.e.kiroFileContext.textContent,/Build entry: src\/main.asm/);await stageKiro(e);
 assert.match(e.e.kiroReplacementTarget.textContent,/Replaces only src\/lib\/sprite.inc/);assert.match(e.e.kiroReplacementTarget.textContent,/Build & run uses src\/main.asm/);assert.match(e.e.kiroApplyRun.attrs['aria-label'],/sprite.inc, then build and run entry src\/main.asm/);
 e.e.kiroApprove.checked=true;e.e.kiroApplyRun.click();await until(()=>e.builds.length===1);assert.equal(e.builds[0].source,'SECTION "Code", ROM0\ndb 2\n\n');assert.match(e.e.kiroStatus.textContent,/to src\/lib\/sprite.inc/);assert.match(e.e.kiroStatus.textContent,/Building entry src\/main.asm/);await finishBuild(e);
});
test('a stale Kiro review retains its original named replacement target while live context shows the new file',async()=>{
 const e=await room();e.value("workspaceWorkbench.openFile('sprite',{secondary:true})");await stageKiro(e);e.value("workspaceWorkbench.openFile('notes',{secondary:true})");assert.match(e.e.kiroFileContext.textContent,/Current file: notes.inc/);assert.match(e.e.kiroReplacementTarget.textContent,/Replaces only src\/lib\/sprite.inc/);assert.equal(e.e.kiroApply.disabled,true);
});
test('closing Kiro restores the visible compact secondary editor, including with no primary tabs',async()=>{
 for(const closePrimary of [false,true]){
  const e=await room();e.value("workspaceWorkbench.openFile('sprite',{secondary:true});modernWorkbench.setCompact(true)");
  if(closePrimary)while(e.e.ideFileTabs.children.length)e.e.ideFileTabs.children[0].children[1].click();
  e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,false);e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,true);assert.equal(e.document.activeElement,e.e.ideSecondarySource);assert.equal(e.e.workbenchScreen.classList.contains('secondary-active'),true);assert.equal(e.e.ideSecondarySource.value,dependency.source);
 }
});
