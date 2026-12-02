'use strict';
// Actual room, Library controller, bridge and IndexedDB protocol double.
// No browser rendering or full persistence/device certification is claimed.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ready,flush,respond,edit,until}=require('./test_room_ui.cjs');
const FAKE_ORIGIN='http://local',SRC_ROOT=path.resolve(__dirname,'../src');
function localSource(url){
 const parsed=new URL(String(url),FAKE_ORIGIN+'/room.js');
 assert.equal(parsed.origin,FAKE_ORIGIN,'Library fetch must stay on the fake local origin: '+url);
 const file=path.resolve(SRC_ROOT,decodeURIComponent(parsed.pathname).replace(/^\/+/,''));
 assert.ok(file.startsWith(SRC_ROOT+path.sep),'Library fetch must stay inside src: '+url);
 return fs.readFileSync(file,'utf8');
}
const LOADING=/^Loading and checking the pinned local source…/;
const isLibraryRequest=r=>{try{return new URL(String(r.url),FAKE_ORIGIN+'/room.js').pathname.includes('/examples/library/');}catch{return false;}};
// Wait for a request made after `start` for the Library data, ignoring earlier
// (already answered) startup requests. Cached reopen enables Copy with no request.
async function novelLibraryRequest(e,start,allowCached){
 let found;
 await until(()=>{found=e.requests.slice(start).find(isLibraryRequest);return found||(allowCached&&!e.e.libraryCopy.disabled);});
 return found;
}
async function browse(e){
 const start=e.requests.length;
 e.e.libraryOpen.focus();e.e.libraryOpen.click();
 const request=await novelLibraryRequest(e,start,true);
 if(request)respond(request,localSource(request.url));
 // Fetch completion and one fixed flush do not settle native WebCrypto work.
 // Use the harness's bounded state waiter; fail promptly on rejection/closure.
 await until(()=>!e.e.libraryCopy.disabled||e.e.gameLibraryPanel.hidden||(e.e.libraryStatus.textContent!==''&&!LOADING.test(e.e.libraryStatus.textContent)));
 assert.equal(e.e.libraryCopy.disabled,false,'Library must become Copy-ready: '+e.e.libraryStatus.textContent);
 return e;
}
const state=e=>e.value('JSON.stringify(controller.project)');
for(const compact of [false,true])test(`embedded Library ${compact?'compact':'wide'}: one panel, source/caret preserved and Escape returns focus`,async()=>{
 const e=await ready(false,{nesReady:true});e.value(`modernWorkbench.setCompact(${compact})`);e.e.source.setSelectionRange(2,7);const before=state(e),source=e.e.source.value;
 await browse(e);assert.equal(e.e.gameLibraryPanel.hidden,false);assert.ok(e.e.gameLibraryPanel.closest('#workbenchScreen')===e.e.workbenchScreen,'Library belongs to workbench');assert.equal(e.e.libraryOpen.getAttribute('aria-expanded'),'true');assert.equal(e.e.libraryOpen.getAttribute('aria-haspopup'),null);assert.equal(e.document.activeElement?.id,'librarySearch');
 assert.equal(state(e),before);assert.equal(e.e.source.value,source);assert.equal(e.e.source.selectionStart,2);assert.equal(e.e.source.selectionEnd,7);assert.equal(e.builds.length,0);
 e.e.workbenchScreen.fire('keydown',{key:'Escape'});assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.document.activeElement?.id,'libraryOpen');assert.equal(e.e.libraryOpen.getAttribute('aria-expanded'),'false');assert.equal(state(e),before);
});
// The Game Boy project is chosen in Learning's native #learningSelect: learningToggle opens Learning, then the
// project option is chosen explicitly (its value is the project id, offered on the Game Boy shelf).
const openStartHere=async e=>{
 e.e.learningToggle.click();await until(()=>e.e.learningPanel.hidden===false);await flush();
 assert.ok(e.e.learningSelect.children.some(option=>option.value==='project-gameboy-source'),'Game Boy project option rendered');
 e.e.learningSelect.value='project-gameboy-source';e.e.learningSelect.fire('change');await flush();
 assert.equal(e.e.learningProjectTitle.textContent,'Explore Game Boy source');
};
for(const [button,panel,open] of [['learningToggle','learningPanel',e=>e.e.learningToggle.click()],['learningGameBoyProject','creationGuide',openStartHere],['foundryToggle','foundryPanel',e=>e.e.foundryToggle.click()],['kiroToggle','kiroPanel',e=>e.e.kiroToggle.click()]])test('embedded Library switches reciprocally with '+button,async()=>{
 const e=await ready(false);await browse(e);const before=state(e);await open(e);await until(()=>e.e[panel].hidden===false);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e[panel].hidden,false);if(panel==='creationGuide')assert.equal(e.e.learningPanel.hidden,false,'The Game Boy project is shown inside its open Learning panel');assert.notEqual(e.document.activeElement,e.e.libraryOpen);e.e.libraryOpen.click();assert.equal(e.e[panel].hidden,true);if(panel==='creationGuide')assert.equal(e.e.learningPanel.hidden,true,'Learning closes with its embedded Game Boy project');assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(state(e),before);assert.equal(e.builds.length,0);
});
for(const compact of [false,true])test(`source navigation cancels pending Library fetch (${compact?'compact':'wide'})`,async()=>{
 const e=await ready(false);e.value(`modernWorkbench.setCompact(${compact})`);const before=state(e),start=e.requests.length;e.e.libraryOpen.click();const request=await novelLibraryRequest(e,start,false);e.value('modernWorkbench.showCode()');assert.equal(e.e.gameLibraryPanel.hidden,true);respond(request,localSource(request.url));await flush();assert.equal(e.e.libraryCopy.disabled,true);assert.equal(state(e),before);assert.equal(e.e.librarySource.value,'');
});
for(const guided of [false,true])test('actual room '+(guided?'guided':'ordinary')+' copy survives successful reveal exactly once',async()=>{
 const e=await ready(false,{nesReady:true});await browse(e);assert.equal(e.e.libraryTitle.textContent,'SNEK');let starts=0;e.document.addEventListener('second-life:library-remix-start',()=>starts++);
 e.e[guided?'libraryRemixCopy':'libraryCopy'].click();e.e[guided?'libraryRemixCopy':'libraryCopy'].click();await flush();assert.equal(e.value('controller.project.name'),'SNEK - My copy');assert.equal(e.value('controller.project.files.length'),4);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.remixGuide.hidden,!guided);assert.equal(starts,guided?1:0);assert.equal(e.document.activeElement?.id,guided?'remixAction':'source');assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});
test('dirty source refuses embedded copy without closing or losing the edit',async()=>{
 const e=await ready(false);edit(e,'; keep this unsaved edit');const before=state(e);await browse(e);e.e.libraryCopy.click();await flush();assert.match(e.e.libraryStatus.textContent,/Save the unsaved/);assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(state(e),before);assert.equal(e.e.source.value,'; keep this unsaved edit');assert.equal(e.builds.length,0);
});
for(const action of ['close','learning','source','files'])test('navigation '+action+' during authoritative copy read cancels replacement and guided start',async()=>{
 let hold=false,release,entered=0;const gate=new Promise(r=>release=r);
 const e=await ready(false,{nesReady:true,projectStorageFactory:actual=>options=>{const store=actual(options);return {...store,read:async()=>{if(hold){entered++;await gate;}return store.read();}};}});
 await browse(e);const before=state(e);let starts=0;e.document.addEventListener('second-life:library-remix-start',()=>starts++);hold=true;e.e.libraryRemixCopy.click();await flush();assert.equal(entered,1);
 if(action==='close')e.e.libraryClose.click();else if(action==='learning')e.e.learningToggle.click();else if(action==='files')e.e.ideFilesToggle.click();else e.value('modernWorkbench.openSource()');
 release();await flush();assert.equal(state(e),before);assert.equal(starts,0);assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(e.e.libraryCopy.disabled,true);assert.equal(e.builds.length,0);if(action==='learning')assert.equal(e.e.learningPanel.hidden,false);
});
test('filtering and close/reopen retain catalogue state without changing source',async()=>{
 const e=await ready(false);await browse(e);const before=state(e);e.e.librarySearch.value='no-game-matches-this';e.e.librarySearch.fire('input');assert.equal(e.e.libraryDetails.hidden,true);assert.equal(e.e.libraryEmpty.hidden,false);e.e.libraryClose.click();e.e.libraryOpen.click();assert.equal(e.e.librarySearch.value,'no-game-matches-this');assert.equal(e.e.libraryEmpty.hidden,false);assert.equal(e.document.activeElement?.id,'librarySearch');e.e.libraryReset.click();assert.match(e.e.libraryCount.textContent,/21/);assert.equal(state(e),before);
});

for(const action of ['file','files','run','output'])test('explicit '+action+' navigation leaves Library and preserves workspace',async()=>{
 const e=await ready(false);await browse(e);const before=state(e);
 if(action==='file')e.value('workspaceWorkbench.openEntry()');else e.e[action==='run'?'ideRunToggle':action==='files'?'ideFilesToggle':'ideOutputToggle'].click();
 assert.equal(e.e.gameLibraryPanel.hidden,true);assert.equal(state(e),before);assert.equal(e.builds.length,0);
});

for(const target of ['flatScreen','viewport'])test('native focus '+target+' cancels pending copy even after returning to Library',async()=>{
 let hold=false,release;const gate=new Promise(r=>release=r);
 const e=await ready(false,{nesReady:true,projectStorageFactory:actual=>options=>{const store=actual(options);return {...store,read:async()=>{if(hold)await gate;return store.read();}};}});
 await browse(e);const before=state(e);let starts=0;e.document.addEventListener('second-life:library-remix-start',()=>starts++);
 hold=true;e.e.libraryRemixCopy.click();await flush();e.e[target].focus();e.e.librarySearch.focus();release();await flush();
 assert.equal(state(e),before);assert.equal(starts,0);assert.equal(e.e.gameLibraryPanel.hidden,false);assert.equal(e.e.libraryCopy.disabled,false);assert.match(e.e.libraryStatus.textContent,/cancelled/);assert.equal(e.builds.length,0);
});
test('legacy flat Kiro placement excludes modern IDE grids',()=>{
 const css=fs.readFileSync(path.join(__dirname,'../src/kiro-workbench.css'),'utf8');
 assert.match(css,/body\.flat-room \.workbench:not\(\.modern-workbench\)>#kiroPanel/);
 assert.match(css,/body\.readable-screens \.workbench:not\(\.modern-workbench\)>#kiroPanel/);
});

test('browse waits for verified Copy readiness rather than a fixed event-loop flush',async()=>{
 const e=await ready(false),actual=e.ctx.crypto;let release,entered=0,settled=false;
 const gate=new Promise(resolve=>release=resolve);
 e.ctx.crypto={randomUUID:()=>actual.randomUUID(),subtle:{digest:async(...args)=>{entered++;await gate;return actual.subtle.digest(...args);}}};
 const pending=browse(e).finally(()=>{settled=true;});pending.catch(()=>{});
 try{
  await until(()=>entered===1);await flush();
  assert.equal(e.e.libraryCopy.disabled,true,'Source must remain guarded while its digest is pending');
  assert.equal(settled,false,'A fixed flush must not finish browse while verification is pending');
 }finally{release();}
 await pending;
 assert.equal(e.e.libraryCopy.disabled,false);assert.match(e.e.libraryStatus.textContent,/Source ready/);
 assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});

test('browse fails promptly with the verification error rather than accepting an unverified source',async()=>{
 const e=await ready(false);e.ctx.crypto={subtle:{digest:async()=>new Uint8Array(32).buffer}};
 await assert.rejects(browse(e),/Library must become Copy-ready: Library source does not match its pinned revision/);
 assert.equal(e.e.libraryCopy.disabled,true);assert.equal(e.e.librarySource.value,'');assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});
