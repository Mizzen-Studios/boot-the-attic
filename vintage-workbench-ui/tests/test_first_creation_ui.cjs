'use strict';
// Actual room/controller/guide sources, deterministic DOM and runtime doubles.
// Successful frame assertions here are wiring evidence, not browser acceptance.
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {environment,respond,flush,edit,until}=require('./test_room_ui.cjs');
const source=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8');
const variant=source.replace(/DEF START_X\s+EQU 80/,'DEF START_X           EQU 96');
async function ready(){const e=environment();respond(e.requests[0],source);await flush();e.e.source.setSelectionRange=(a,b)=>{e.selection=[a,b];};return e;}
// The Game Boy source lesson is a project lesson inside Learning. Open Learning, then choose
// "Explore Game Boy source" in the native #learningSelect; choosing it is the explicit opt-in. All
// frame/hash/import assertions below stay unchanged.
async function openStart(e){
 if(e.e.learningPanel.hidden){e.e.learningToggle.click();await until(()=>!e.e.learningPanel.hidden);}
 assert.ok(e.e.learningSelect.children.some(option=>option.value==='project-gameboy-source'),'the Game Boy lesson is offered on the Game Boy shelf');
 e.e.learningSelect.value='project-gameboy-source';e.e.learningSelect.fire('change');await flush();
 assert.equal(e.e.learningSelect.value,'project-gameboy-source');assert.equal(e.e.learningProjectTitle.textContent,'Explore Game Boy source');assert.equal(e.e.creationGuide.hidden,false);
}
async function openLesson(e){await openStart(e);assert.equal(e.e.learningProjectView.hidden,false);}
async function compile(e,fill=1){
 const count=e.builds.length;e.e.creationAction.click();await until(()=>e.builds.length>count);
 const job=e.builds.at(-1);job.resolve({program:new Uint8Array(32768).fill(fill),diagnostics:[],compilerVersion:'RGBDS-test'});
 await until(()=>e.value('starting')===false);return e.instances.at(-1);
}
async function original(e){await openLesson(e);const adapter=await compile(e);adapter.frame({width:160,height:144});await flush();return adapter;}
async function edited(e){await original(e);edit(e,variant);const adapter=await compile(e,2);adapter.frame({width:160,height:144});await flush();return adapter;}
async function importBytes(e,fill=2){const previous=e.value('lastBuild');const bytes=new Uint8Array(32768).fill(fill);e.e.programFile.fire('change',{target:{files:[{name:'PROGRAM.GB',size:bytes.length,arrayBuffer:async()=>bytes.buffer}],value:'file'}});await until(()=>e.value('lastBuild')!==previous&&e.value('lastBuild.kind')==='imported');await flush();}
test('guide is optional; opening/closing never edits, builds or steals play controls',async()=>{
 const e=await ready();assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.builds.length,0);
 const initial=e.e.source.value;await openStart(e);assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.source.value,initial);assert.equal(e.builds.length,0);
 e.e.learningClose.click();assert.equal(e.document.activeElement,e.e.learningToggle);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.source.value,initial);
});
test('full journey uses live editor, observed frame, build hashes and exact imported bytes',async()=>{
 const e=await ready();await openLesson(e);const first=await compile(e);
 assert.match(e.e.creationProgress.textContent,/Step 2/);first.frame({width:160,height:144});assert.match(e.e.creationProgress.textContent,/Step 3/);
 e.e.creationAction.click();assert.equal(e.e.source.value.slice(...e.selection),'80');assert.equal(e.e.source.value,source);
 edit(e,variant);assert.match(e.e.creationProgress.textContent,/Step 4/);const next=await compile(e,2);
 assert.match(e.e.creationProgress.textContent,/Step 4/);next.frame({width:160,height:144});assert.match(e.e.creationProgress.textContent,/Step 5/);
 e.e.creationAction.click();assert.match(e.e.creationProgress.textContent,/Step 6/);assert.match(e.e.creationEvidence.textContent,/32768 bytes/);
 assert.ok(e.e.creationEvidence.textContent.includes(e.value('lastBuild.binarySha256')));
 e.e.creationAction.click();await until(()=>/Step 7/.test(e.e.creationProgress.textContent));
 await importBytes(e,3);assert.match(e.e.creationProgress.textContent,/Step 7/);
 await importBytes(e,2);assert.match(e.e.creationProgress.textContent,/Step 8/);assert.equal(e.e.source.value,variant);
 const count=e.instances.length;e.e.creationAction.click();await until(()=>e.instances.length>count&&!e.value('starting'));
 assert.match(e.e.creationProgress.textContent,/Step 8/);e.instances.at(-1).frame({width:160,height:144});assert.match(e.e.creationProgress.textContent,/8 of 8/);
 assert.equal(e.value('lastBuild.kind'),'imported');assert.equal(e.builds.length,2);
 assert.ok(e.e.creationPhases.children.every(item=>item.attrs['data-state']==='done'&&!item.attrs['aria-current']));
});
test('close and reopen preserve checks; reset never changes source or stops runtime',async()=>{
 const e=await ready(),adapter=await original(e);e.e.learningClose.click();assert.equal(e.e.creationGuide.hidden,true);await openStart(e);assert.match(e.e.creationProgress.textContent,/Step 3/);
 const stops=adapter.stops;e.e.creationReset.click();assert.equal(adapter.stops,stops);assert.equal(e.e.source.value,source);assert.match(e.e.creationProgress.textContent,/Step 2/);
});
test('failed compilation, aborted work and stale frame never mark a run complete',async()=>{
 const e=await ready();await openLesson(e);e.e.creationAction.click();await until(()=>e.builds.length===1);
 e.builds[0].reject(new Error('bad assembly'));await until(()=>!e.value('starting'));assert.match(e.e.creationProgress.textContent,/Step 2/);
 e.e.creationAction.click();await until(()=>e.builds.length===2);e.e.stopBtn.click();e.builds[1].resolve({program:new Uint8Array(32768),diagnostics:[]});await flush();assert.equal(e.instances.length,0);assert.match(e.e.creationProgress.textContent,/Step 2/);
 const a=await compile(e);e.e.stopBtn.click();await flush();a.frame({width:160,height:144});assert.match(e.e.creationProgress.textContent,/Step 2/);
});
test('sample replacement cancellation and switching cancellation preserve source and runtime',async()=>{
 const e=await ready(),a=await original(e);edit(e,'my experiments');e.setConfirm(false);e.e.creationAction.click();respond(e.requests.at(-1),source);await flush();assert.equal(e.e.source.value,'my experiments');assert.equal(a.stops,0);
 e.machine('dos').click();e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(a.stops,0);assert.equal(e.e.source.value,'my experiments');
});
test('switch during guide restart teardown cannot start a different machine',async()=>{
 const e=await ready(),a=await original(e);edit(e,variant);let resolve;a.stop=()=>new Promise(r=>{resolve=r;});
 e.e.creationAction.click();await flush();e.machine('atari').click();e.e.discardSwitch.click();await flush();resolve();await flush();
 assert.equal(e.value('controller.current'),'atari');assert.equal(e.builds.length,1);assert.match(e.e.creationProgress.textContent,/Paused/);
});
test('mutated export cannot advance lesson and edited text invalidates next build check',async()=>{
 const e=await ready();await edited(e);e.e.creationAction.click();e.value('lastBuild.program[0]=99');e.e.creationAction.click();
 // Export awaits WebCrypto. A fixed flush does not establish digest completion.
 await until(()=>/hash mismatch/i.test(e.e.status.textContent));
 assert.match(e.e.creationProgress.textContent,/Step 6/);assert.match(e.e.status.textContent,/hash mismatch/i);
 edit(e,source);assert.match(e.e.creationProgress.textContent,/Step 3/);
});

for(const mutated of [false,true])test(`export waits for deferred SHA-256 before ${mutated?'rejecting mutated bytes':'advancing with verified bytes'}`,async()=>{
 const e=await ready();await edited(e);e.e.creationAction.click();
 const webcrypto=require('node:crypto').webcrypto;
 let release,entered=false;
 const gate=new Promise(resolve=>{release=resolve;});
 // Replace only this VM's crypto reference, not the shared WebCrypto object.
 e.ctx.crypto={subtle:{async digest(...args){entered=true;const digest=await webcrypto.subtle.digest(...args);await gate;return digest;}}};
 if(mutated)e.value('lastBuild.program[0]=99');
 const downloads=e.document.downloads.length;
 e.e.creationAction.click();await flush();
 assert.equal(entered,true);assert.match(e.e.creationProgress.textContent,/Step 6/);
 assert.equal(e.document.downloads.length,downloads);
 assert.doesNotMatch(e.e.status.textContent,/hash mismatch|Verified native download started/i);
 release();
 if(mutated){
  await until(()=>/hash mismatch/i.test(e.e.status.textContent));
  assert.match(e.e.creationProgress.textContent,/Step 6/);
  assert.equal(e.document.downloads.length,downloads);
 }else{
  await until(()=>/Step 7/.test(e.e.creationProgress.textContent));
  assert.match(e.e.status.textContent,/Verified native download started/);
  assert.equal(e.document.downloads.length,downloads+1);
 }
});

test('replacing a matching import with wrong bytes returns to the file-choice step',async()=>{
 const e=await ready();await edited(e);e.e.creationAction.click();e.e.creationAction.click();await until(()=>/Step 7/.test(e.e.creationProgress.textContent));
 await importBytes(e,2);assert.match(e.e.creationProgress.textContent,/Step 8/);
 await importBytes(e,3);assert.match(e.e.creationProgress.textContent,/Step 7/);assert.equal(e.e.creationAction.textContent,'Choose downloaded .GB');assert.equal(e.e.creationImportNote.hidden,false);assert.match(e.e.creationImportNote.textContent,/does not match/);
 await importBytes(e,2);assert.match(e.e.creationProgress.textContent,/Step 8/);
});

test('programmatic panel closing preserves the initiating control focus',async()=>{
 const e=await ready();await openStart(e);e.e.source.focus();e.value('firstCreationGuide.setOpen(false)');
 assert.equal(e.document.activeElement,e.e.source);assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.source.value,source);
 e.e.learningClose.click();assert.equal(e.document.activeElement,e.e.learningToggle);assert.equal(e.e.creationGuide.hidden,true);
});

for(const compact of [false,true])test(`Guide START_X selection reveals the line in ${compact?'compact':'wide'} mode`,async()=>{
 const e=await ready();e.value(`modernWorkbench.setCompact(${compact})`);await original(e);
 e.e.source.clientHeight=compact?260:480;e.e.source.scrollTop=4000;e.e.source.scrollLeft=250;e.e.creationAction.click();
 const [start,end]=e.selection,line=source.slice(0,start).split('\n').length,lineHeight=compact?25.6:22.4;
 assert.equal(source.slice(start,end),'80');assert.equal(e.document.activeElement,e.e.source);
 assert.ok((line-1)*lineHeight>=e.e.source.scrollTop);assert.ok(line*lineHeight<=e.e.source.scrollTop+e.e.source.clientHeight);
 assert.equal(e.e.source.scrollLeft,0);assert.equal(e.e.ideLineNumbers.scrollTop,e.e.source.scrollTop);assert.equal(e.builds.length,1);
});
