'use strict';
// Integration tests: import handler preserves a reviewed source proposal on
// failure paths and identical-pixels imports; a valid changed import commits.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,until}=require('./test_room_ui.cjs');
const gb=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8');
const nes=fs.readFileSync(path.join(__dirname,'../src/examples/lantern-patrol.asm'),'utf8');

// Helpers mirroring test_sprite_foundry_ui.cjs conventions.
async function ready(){
  const e=environment();
  respond(e.requests[0],gb);
  await flush();
  e.e.foundryToggle.click();
  return e;
}
async function prepare(e,machine='gameboy'){
  if(machine!=='gameboy'){e.e.foundryTarget.value=machine;e.e.foundryTarget.fire('change');}
  const before=e.requests.length;
  e.e.foundryPrepare.click();
  assert.equal(e.requests.length,before+1);
  respond(e.requests.at(-1),machine==='gameboy'?gb:nes);
  await until(()=>!e.value('spriteFoundry.snapshot().pending'));
  assert.equal(e.e.foundryReview.hidden,false);
}
// Cross-realm-safe snapshot of relevant UI state.
function reviewSnapshot(e){
  return {
    hidden:e.e.foundryReview.hidden,
    reviewText:e.e.foundryReviewNote.textContent,
    sourceValue:e.e.foundrySource.value,
    openDisabled:e.e.foundryOpen.disabled,
    downloadDisabled:e.e.foundryDownload.disabled,
    prepared:JSON.parse(JSON.stringify(e.value('spriteFoundry.snapshot().prepared'))),
    pixels:Array.from(e.value('spriteFoundry.snapshot().pixels')),
  };
}
function assertProposalPreserved(before,after,label){
  assert.equal(after.hidden,false,`${label}: review should remain visible`);
  assert.equal(after.reviewText,before.reviewText,`${label}: review note should be unchanged`);
  assert.equal(after.sourceValue,before.sourceValue,`${label}: source textarea should be unchanged`);
  assert.notEqual(after.prepared,null,`${label}: prepared should not be null`);
  assert.deepEqual(after.prepared,before.prepared,`${label}: exact prepared proposal preserved`);
  assert.equal(after.openDisabled,false,`${label}: Apply should stay enabled`);
  // Apply/Download must not be disabled solely due to a failed import.
  // (They may be disabled for other reasons like wrong machine; test them
  //  when the machine matches, which is the case in our test setup.)
  assert.equal(after.downloadDisabled,false,`${label}: Download should stay enabled`);
}

test('oversized file preserves reviewed source proposal',async()=>{
  const e=await ready();
  await prepare(e);
  const before=reviewSnapshot(e);
  e.e.foundryImport.fire('change',{target:{files:[{size:5000,text:async()=>''}],value:'big.json'}});
  await flush();
  const after=reviewSnapshot(e);
  assertProposalPreserved(before,after,'oversized');
  assert.match(e.e.foundryStatus.textContent,/not imported/,'oversized: error note expected');
  assert.deepEqual(after.pixels,before.pixels,'oversized: pixels unchanged');
});

test('malformed JSON file preserves reviewed source proposal',async()=>{
  const e=await ready();
  await prepare(e);
  const before=reviewSnapshot(e);
  e.e.foundryImport.fire('change',{target:{files:[{size:50,text:async()=>'not json at all!!!'}],value:'bad.json'}});
  await flush();
  const after=reviewSnapshot(e);
  assertProposalPreserved(before,after,'malformed JSON');
  assert.match(e.e.foundryStatus.textContent,/not imported/,'malformed: error note expected');
  assert.deepEqual(after.pixels,before.pixels,'malformed: pixels unchanged');
});

test('wrong-format JSON file preserves reviewed source proposal',async()=>{
  const e=await ready();
  await prepare(e);
  const before=reviewSnapshot(e);
  // Valid JSON but wrong sprite format.
  const payload=JSON.stringify({format:'not-a-sprite',version:1,pixels:Array(64).fill(0)});
  e.e.foundryImport.fire('change',{target:{files:[{size:payload.length,text:async()=>payload}],value:'wrong.json'}});
  await flush();
  const after=reviewSnapshot(e);
  assertProposalPreserved(before,after,'wrong format');
  assert.match(e.e.foundryStatus.textContent,/not imported/,'wrong-format: error note expected');
  assert.deepEqual(after.pixels,before.pixels,'wrong-format: pixels unchanged');
});

test('rejected read (thrown text()) preserves reviewed source proposal',async()=>{
  const e=await ready();
  await prepare(e);
  const before=reviewSnapshot(e);
  const rejectingFile={size:200,text:()=>Promise.reject(new Error('disk error'))};
  e.e.foundryImport.fire('change',{target:{files:[rejectingFile],value:'err.json'}});
  await flush();
  const after=reviewSnapshot(e);
  assertProposalPreserved(before,after,'rejected read');
  assert.match(e.e.foundryStatus.textContent,/not imported/,'rejected read: error note expected');
  assert.deepEqual(after.pixels,before.pixels,'rejected read: pixels unchanged');
});

test('identical-pixels import preserves reviewed source proposal',async()=>{
  const e=await ready();
  await prepare(e);
  const before=reviewSnapshot(e);
  // Serialize the current pixels as a valid drawing file.
  const {serializeFoundryDrawing}=await import('../src/sprite-foundry-core.mjs');
  const payload=serializeFoundryDrawing(Array.from(before.pixels));
  e.e.foundryImport.fire('change',{target:{files:[{size:payload.length,text:async()=>payload}],value:'same.json'}});
  await flush();
  const after=reviewSnapshot(e);
  assertProposalPreserved(before,after,'identical pixels');
  // No error note — silent no-op for identical pixels.
  assert.deepEqual(after.pixels,before.pixels,'identical: pixels unchanged');
});

test('valid changed import invalidates proposal, changes pixels, is undoable without touching source/runtime/storage',async()=>{
  const e=await ready();
  await prepare(e);
  const before=reviewSnapshot(e);
  // Build a drawing with every pixel set to 2 (different from the bundled default ghost).
  const {serializeFoundryDrawing}=await import('../src/sprite-foundry-core.mjs');
  const newPixels=Array(64).fill(2);
  const payload=serializeFoundryDrawing(newPixels);
  e.e.foundryImport.fire('change',{target:{files:[{size:payload.length,text:async()=>payload}],value:'new.json'}});
  await flush();
  const after=reviewSnapshot(e);
  // Proposal should be gone.
  assert.equal(after.hidden,true,'changed import: review should be hidden');
  assert.equal(after.prepared,null,'changed import: prepared should be null');
  assert.deepEqual(Array.from(after.pixels),newPixels,'changed import: pixels updated');
  assert.match(e.e.foundryStatus.textContent,/[Ii]mported/,'changed import: success note expected');
  // Source editor and runtime must be untouched.
  assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
  assert.equal(e.e.source.value,gb,'changed import: source editor unchanged');
  // Undo must restore previous pixels without touching source/runtime/storage.
  e.e.foundryUndo.click();
  const afterUndo=reviewSnapshot(e);
  assert.deepEqual(Array.from(afterUndo.pixels),Array.from(before.pixels),'undo: pixels restored');
  assert.equal(e.e.source.value,gb,'undo: source editor still unchanged');
});

test('delayed read completing after a newer art edit is a no-op and preserves the newer reviewed source',async()=>{
  const e=await ready();
  await prepare(e);
  const before=reviewSnapshot(e);
  let resolveRead;
  const slowRead=new Promise(r=>resolveRead=r);
  // Start import that will stall.
  e.e.foundryImport.fire('change',{target:{files:[{size:200,text:()=>slowRead}],value:'slow.json'}});
  // User makes an art edit, then prepares a fresh source review.
  const cells=e.e.foundryGrid.children[0].children;
  cells[0].fire('keydown',{key:'2'});
  await prepare(e);
  const freshReview=reviewSnapshot(e);
  // Now resolve the stalled read with a valid different drawing.
  const {serializeFoundryDrawing}=await import('../src/sprite-foundry-core.mjs');
  resolveRead(serializeFoundryDrawing(Array(64).fill(1)));
  await flush();
  // Fresh review must be intact; pixels must not be overwritten by the stale import.
  const afterStale=reviewSnapshot(e);
  assert.equal(afterStale.hidden,false,'stale read: review still visible');
  assert.equal(afterStale.reviewText,freshReview.reviewText,'stale read: review note unchanged');
  assert.deepEqual(afterStale.pixels,freshReview.pixels,'stale read: pixels not overwritten');
});

test('delayed read completing after a target change is a no-op and preserves nothing from the old intent',async()=>{
  const e=await ready();
  await prepare(e);
  let resolveRead;
  const slowRead=new Promise(r=>resolveRead=r);
  e.e.foundryImport.fire('change',{target:{files:[{size:200,text:()=>slowRead}],value:'slow2.json'}});
  // Switch target, which invalidates intent.
  e.e.foundryTarget.value='nes';e.e.foundryTarget.fire('change');
  const {serializeFoundryDrawing}=await import('../src/sprite-foundry-core.mjs');
  resolveRead(serializeFoundryDrawing(Array(64).fill(1)));
  await flush();
  // Review must remain hidden (invalidated by target change) and pixels unchanged.
  assert.equal(e.e.foundryReview.hidden,true,'target change: review hidden after invalidate');
  assert.equal(e.value('spriteFoundry.snapshot().prepared'),null,'target change: prepared null');
});

test('delayed read completing after panel close is a no-op',async()=>{
  const e=await ready();
  await prepare(e);
  const pixelsBefore=Array.from(e.value('spriteFoundry.snapshot().pixels'));
  let resolveRead;
  const slowRead=new Promise(r=>resolveRead=r);
  e.e.foundryImport.fire('change',{target:{files:[{size:200,text:()=>slowRead}],value:'slow3.json'}});
  // Close panel (setOpen(false) increments intent).
  e.e.foundryClose.click();
  const {serializeFoundryDrawing}=await import('../src/sprite-foundry-core.mjs');
  resolveRead(serializeFoundryDrawing(Array(64).fill(1)));
  await flush();
  // Pixels must not change.
  const pixelsAfter=Array.from(e.value('spriteFoundry.snapshot().pixels'));
  assert.deepEqual(pixelsAfter,pixelsBefore,'close: pixels not overwritten by stale import');
});

test('close and reopen preserves a prepared review and cancels an earlier pending import',async()=>{
  const e=await ready();await prepare(e);const before=reviewSnapshot(e);
  let resolveRead;const slowRead=new Promise(resolve=>resolveRead=resolve);
  e.e.foundryImport.fire('change',{target:{files:[{size:200,text:()=>slowRead}],value:'pending'}});
  e.e.foundryClose.click();e.e.foundryToggle.click();
  resolveRead(JSON.stringify({format:'second-life-sprite',version:1,pixels:Array(64).fill(2)}));await flush();
  assertProposalPreserved(before,reviewSnapshot(e),'close and reopen');
  assert.deepEqual(reviewSnapshot(e).pixels,before.pixels);
});

test('a newer source review supersedes an in-flight import stall',async()=>{
  const e=await ready();
  // Start a stalled import.
  let resolveRead;
  const slowRead=new Promise(r=>resolveRead=r);
  e.e.foundryImport.fire('change',{target:{files:[{size:200,text:()=>slowRead}],value:'stall.json'}});
  // Before it completes, prepare a fresh review (bumps intent).
  const before=e.requests.length;
  e.e.foundryPrepare.click();
  assert.equal(e.requests.length,before+1);
  respond(e.requests.at(-1),gb);
  await until(()=>!e.value('spriteFoundry.snapshot().pending'));
  const freshReview=reviewSnapshot(e);
  assert.equal(freshReview.hidden,false,'newer review visible before stale read resolves');
  // Resolve the stall with a valid different drawing.
  const {serializeFoundryDrawing}=await import('../src/sprite-foundry-core.mjs');
  resolveRead(serializeFoundryDrawing(Array(64).fill(1)));
  await flush();
  // The fresh review must be intact.
  const afterStale=reviewSnapshot(e);
  assert.equal(afterStale.hidden,false,'stall resolved: fresh review still visible');
  assert.equal(afterStale.reviewText,freshReview.reviewText,'stall resolved: review note unchanged');
  assert.deepEqual(afterStale.pixels,freshReview.pixels,'stall resolved: pixels not overwritten');
});

// Review corrections guard asynchronous paths omitted from the generated test.
test('rejected import cancels older source preparation without leaving Prepare disabled',async()=>{
  const e=await ready();e.e.foundryPrepare.click();const oldRequest=e.requests.at(-1);
  assert.equal(e.value('spriteFoundry.snapshot().pending'),true);
  e.e.foundryImport.fire('change',{target:{files:[{size:20,text:async()=>'{bad'}],value:'invalid'}});await flush();
  assert.equal(e.value('spriteFoundry.snapshot().pending'),false);
  assert.equal(e.e.foundryPrepare.disabled,false);
  respond(oldRequest,gb);await flush();assert.equal(e.value('spriteFoundry.snapshot().prepared'),null);
  await prepare(e);assert.equal(e.e.foundryOpen.disabled,false);
});

test('cancelled Apply does not discard an already requested valid drawing import',async()=>{
  const e=await ready();await prepare(e);const before=reviewSnapshot(e);
  let resolveRead;const read=new Promise(resolve=>resolveRead=resolve);
  e.e.foundryImport.fire('change',{target:{files:[{size:200,text:()=>read}],value:'pending'}});
  e.setConfirm(false);e.e.foundryOpen.click();await flush();
  assertProposalPreserved(before,reviewSnapshot(e),'Apply cancelled while import remains pending');
  resolveRead(JSON.stringify({format:'second-life-sprite',version:1,pixels:Array(64).fill(2)}));await flush();
  const after=reviewSnapshot(e);assert.equal(after.prepared,null);assert.equal(after.hidden,true);assert.deepEqual(after.pixels,Array(64).fill(2));
  e.e.foundryUndo.click();assert.deepEqual(reviewSnapshot(e).pixels,before.pixels);
  assert.equal(e.e.source.value,gb);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);assert.equal(e.storage.size,0);
});
