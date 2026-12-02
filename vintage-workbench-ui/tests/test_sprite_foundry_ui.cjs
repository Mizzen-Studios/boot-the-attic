'use strict';
// Actual room/controller/Foundry with deterministic DOM doubles, not browser QA.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {environment,respond,flush,edit,until}=require('./test_room_ui.cjs');
const gb=fs.readFileSync(path.join(__dirname,'../src/examples/ghost-garden.asm'),'utf8');
const nes=fs.readFileSync(path.join(__dirname,'../src/examples/lantern-patrol.asm'),'utf8');
async function ready(){const e=environment();respond(e.requests[0],gb);await flush();e.e.foundryToggle.click();return e;}
const cells=e=>e.e.foundryGrid.children.flatMap(row=>row.children);
const pixels=e=>Array.from(e.value('spriteFoundry.snapshot().pixels'));
async function prepare(e,machine='gameboy'){
  if(machine!=='gameboy'){e.e.foundryTarget.value=machine;e.e.foundryTarget.fire('change');}
  const before=e.requests.length;e.e.foundryPrepare.click();assert.equal(e.requests.length,before+1);
  respond(e.requests.at(-1),machine==='gameboy'?gb:nes);await until(()=>!e.value('spriteFoundry.snapshot().pending'));
  assert.equal(e.e.foundryReview.hidden,false);
}
test('open, drawing and target choice never change source, machine, storage, runtime or request Kiro',async()=>{
  const e=await ready(),source=e.e.source.value,requests=e.requests.length;
  assert.equal(e.e.foundryPanel.hidden,false);assert.equal(cells(e).length,64);assert.equal(e.document.activeElement,e.e.foundryPaint);
  cells(e)[0].fire('keydown',{key:'2'});e.e.foundryFlip.click();e.e.foundryTarget.value='nes';e.e.foundryTarget.fire('change');
  assert.equal(e.e.source.value,source);assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.requests.length,requests);assert.equal(e.storage.size,0);assert.equal(e.builds.length,0);assert.equal(e.instances.length,0);
});
test('keyboard grid paints all indices, moves roving focus, and explains real byte bit offsets',async()=>{
  const e=await ready(),grid=cells(e);grid[0].focus();grid[0].fire('keydown',{key:'ArrowRight'});assert.equal(e.document.activeElement,grid[1]);
  grid[1].fire('keydown',{key:'2'});assert.equal(pixels(e)[1],2);assert.match(e.e.foundryPixelBits.textContent,/Bit 6: low plane = 0, high plane = 1/);
  grid[1].fire('keydown',{key:'End',ctrlKey:true});assert.equal(e.document.activeElement,grid[63]);assert.equal(grid.filter(c=>c.tabIndex===0).length,1);
  grid[63].fire('keydown',{key:'0'});assert.match(grid[63].attrs['aria-label'],/Row 8, column 8, index 0, transparent/);
  grid[63].fire('keydown',{key:'Home',ctrlKey:true});assert.equal(e.document.activeElement,grid[0]);assert.equal(grid[0].fire('keydown',{key:'Tab'}).prevented,false);
});
test('mirror, rotate, undo, redo and preset replacement preserve a reversible drawing',async()=>{
  const e=await ready(),initial=pixels(e);e.e.foundryFlip.click();const flipped=pixels(e);assert.notDeepEqual(flipped,initial);
  e.e.foundryUndo.click();assert.deepEqual(pixels(e),initial);e.e.foundryRedo.click();assert.deepEqual(pixels(e),flipped);
  for(let i=0;i<4;i++)e.e.foundryRotate.click();assert.deepEqual(pixels(e),flipped);
  e.e.foundryPreset.value='blank';e.e.foundryReset.click();assert.ok(pixels(e).every(v=>v===0));e.e.foundryUndo.click();assert.deepEqual(pixels(e),flipped);
});
test('prepared real source is a separate review, and cancellation cannot edit the source',async()=>{
  const e=await ready();await prepare(e);assert.match(e.e.foundrySource.value,/SPRITE FOUNDRY/);assert.equal(e.e.source.value,gb);assert.equal(e.builds.length,0);
  e.setConfirm(false);e.e.foundryOpen.click();await flush();assert.equal(e.e.source.value,gb);assert.match(e.e.foundryStatus.textContent,/cancelled/);assert.equal(e.e.foundryReview.hidden,false);
  e.setConfirm(true);e.e.foundryOpen.click();await flush();assert.equal(e.e.source.value,e.e.foundrySource.value);assert.equal(e.value('controller.dirty'),true);assert.equal(e.builds.length,0);assert.equal(e.storage.size,0);
});
test('apply targets the build entry, preserves included files, and does not overwrite active split file',async()=>{
  const e=await ready();e.value(`controller.updateWorkspace([{id:'entry',path:'main.asm',source:'old entry'},{id:'data',path:'config.inc',source:'keep dependency'}],{entryFileId:'entry',activeFileId:'data'})`);
  await prepare(e);assert.match(e.e.foundryOpen.textContent,/main.asm/);e.e.foundryOpen.click();await flush();
  assert.match(e.value('controller.project.files[0].source'),/SPRITE FOUNDRY/);assert.equal(e.value('controller.project.files[1].source'),'keep dependency');assert.equal(e.value('controller.project.activeFileId'),'entry');
});
test('target changes use protected existing switch flow; cancel never applies or destroys a draft',async()=>{
  const e=await ready();edit(e,'private unsaved source');const drawing=pixels(e);await prepare(e,'nes');assert.equal(e.e.foundryOpen.disabled,true);
  e.e.foundryChoose.click();assert.equal(e.e.switchDialog.open,true);e.e.cancelSwitch.click();await flush();assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,'private unsaved source');assert.deepEqual(pixels(e),drawing);
  e.e.foundryChoose.click();e.e.discardSwitch.click();await flush();assert.equal(e.value('controller.current'),'nes');
  // Initial example fetch is not permission to apply Foundry source.
  assert.notEqual(e.e.source.value,e.e.foundrySource.value);assert.equal(e.builds.length,0);
});
test('source generation rejects changed templates and stale completion after redraw, close or target switch',async()=>{
  for(const action of ['redraw','close','target','bad-template']){
    const e=await ready();e.e.foundryPrepare.click();const request=e.requests.at(-1);
    if(action==='redraw')cells(e)[0].fire('keydown',{key:'1'});
    if(action==='close')e.e.foundryClose.click();
    if(action==='target'){e.e.foundryTarget.value='nes';e.e.foundryTarget.fire('change');}
    respond(request,action==='bad-template'?gb+'\n; altered':gb);await flush();
    assert.equal(e.e.foundryReview.hidden,true);assert.equal(e.e.source.value,gb);assert.equal(e.value('spriteFoundry.snapshot().prepared'),null);
  }
});
test('late file reads cannot overwrite newer art and invalid imports leave source and draft intact',async()=>{
  const e=await ready();let resolve;const read=new Promise(r=>resolve=r),before=pixels(e);
  e.e.foundryImport.fire('change',{target:{files:[{size:200,text:()=>read}],value:'drawing'}});cells(e)[0].fire('keydown',{key:'2'});const changed=pixels(e);
  resolve(JSON.stringify({format:'second-life-sprite',version:1,pixels:Array(64).fill(0)}));await flush();assert.deepEqual(pixels(e),changed);
  for(const file of [{size:5000,text:async()=>''},{size:200,text:async()=>'{"pixels":[1]}'}]){e.e.foundryImport.fire('change',{target:{files:[file],value:'invalid'}});await flush();assert.deepEqual(pixels(e),changed);assert.match(e.e.foundryStatus.textContent,/not imported/);}
  assert.notDeepEqual(changed,before);assert.equal(e.e.source.value,gb);
});
test('explicit drawing import is undoable and exporting never saves source or sends a request',async()=>{
  const e=await ready(),before=pixels(e),count=e.requests.length;
  e.e.foundryImport.fire('change',{target:{files:[{size:300,text:async()=>JSON.stringify({format:'second-life-sprite',version:1,pixels:Array(64).fill(1)})}],value:'draw'}});await flush();
  assert.ok(pixels(e).every(v=>v===1));e.e.foundryUndo.click();assert.deepEqual(pixels(e),before);
  e.e.foundryExport.click();assert.match(e.e.foundryStatus.textContent,/download started/);assert.equal(e.storage.size,0);assert.equal(e.requests.length,count);assert.equal(e.e.source.value,gb);
  await prepare(e);e.e.foundryDownload.click();assert.match(e.e.foundryStatus.textContent,/not a cartridge/);assert.equal(e.storage.size,0);
});
test('support-panel exclusivity, compact source return and closing preserve the draft',async()=>{
  const e=await ready();e.value('modernWorkbench.setCompact(true)');cells(e)[0].fire('keydown',{key:'1'});const art=pixels(e);
  e.e.learningToggle.click();await until(()=>e.e.learningPanel.hidden===false);assert.equal(e.e.foundryPanel.hidden,true);e.e.foundryToggle.click();assert.equal(e.e.learningPanel.hidden,true);assert.deepEqual(pixels(e),art);
  e.e.learningToggle.click();await until(()=>e.e.learningPanel.hidden===false);e.e.learningTabStart.click();assert.equal(e.e.creationGuide.hidden,false);assert.equal(e.e.foundryPanel.hidden,true);
  e.e.foundryToggle.click();assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.deepEqual(pixels(e),art);
  e.e.foundryClose.click();assert.equal(e.document.activeElement,e.e.foundryToggle);e.e.foundryToggle.click();assert.deepEqual(pixels(e),art);
  e.value('modernWorkbench.openSource()');assert.equal(e.e.foundryPanel.hidden,true);
});
test('compact resize relocates hidden source and explorer focus to the visible Foundry control',async()=>{
  for(const [parent,child] of [['ideWorkspace','source'],['ideExplorer','projectName']]){
    const e=await ready();e.e[parent].append(e.e[child]);e.e[child].focus();
    e.value('modernWorkbench.setCompact(true)');assert.equal(e.document.activeElement,e.e.foundryPaint);
    assert.equal(e.e.foundryPanel.hidden,false);
  }
});
test('browser modifier shortcuts do not paint or cancel defaults; Ctrl Home and End remain grid navigation',async()=>{
  const e=await ready(),grid=cells(e),art=pixels(e);
  for(const modifier of ['ctrlKey','metaKey','altKey'])for(const key of ['0','1','2','3','ArrowLeft']){
    const event=grid[0].fire('keydown',{key,[modifier]:true});assert.equal(event.prevented,false);assert.deepEqual(pixels(e),art);
  }
  assert.equal(grid[0].fire('keydown',{key:'End',ctrlKey:true}).prevented,true);assert.equal(e.document.activeElement,grid[63]);
  assert.equal(grid[63].fire('keydown',{key:'Home',ctrlKey:true}).prevented,true);assert.equal(e.document.activeElement,grid[0]);
});
test('all opaque small numeric ink labels exceed 4.5 to 1 contrast',()=>{
  const css=fs.readFileSync(path.join(__dirname,'../src/sprite-foundry.css'),'utf8');
  const luminance=hex=>{const raw=hex.length===3?hex.split('').map(c=>c+c).join(''):hex;const channels=raw.match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;};
  for(const shade of [1,2,3]){
    const rule=css.match(new RegExp(`\\[data-shade="${shade}"\\]\\{background:#([a-f0-9]+);color:#([a-f0-9]+)`));assert.ok(rule);
    const [a,b]=[luminance(rule[1]),luminance(rule[2])].sort((a,b)=>b-a);assert.ok((a+.05)/(b+.05)>=4.5,`index ${shade}`);
  }
});
test('a late automatic machine example cannot replace explicitly applied Foundry source',async()=>{
  const e=await ready();await prepare(e,'nes');e.e.foundryChoose.click();const late=e.requests.at(-1);
  assert.equal(e.value('controller.current'),'nes');e.e.foundryOpen.click();await flush();const applied=e.e.source.value;
  assert.match(applied,/SPRITE FOUNDRY/);respond(late,nes);await flush();assert.equal(e.e.source.value,applied);
});

test('sprite import releases the picked input before Prepare supersedes its read',async()=>{
 for(const rejectRead of [false,true]){
  const e=await ready(),before=pixels(e);let resolve,reject;
  const read=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const input={files:[{size:200,text:()=>read}],value:'same-drawing.json'};
  e.e.foundryImport.fire('change',{target:input});
  e.e.foundryPrepare.click();
  if(rejectRead)reject(Error('late read failed'));else resolve(JSON.stringify({format:'second-life-sprite',version:1,pixels:Array(64).fill(0)}));
  await flush();
  assert.equal(input.value,'','the canceled read must not prevent choosing the same file again');
  assert.deepEqual(pixels(e),before);assert.equal(e.e.source.value,gb);
  respond(e.requests.at(-1),gb);await until(()=>!e.value('spriteFoundry.snapshot().pending'));
  assert.equal(e.e.foundryReview.hidden,false);assert.doesNotMatch(e.e.foundryStatus.textContent,/late read failed/);
 }
});

test('sprite no-op editing preserves redo while a new drawing edit branches history',async()=>{
 const e=await ready(),initial=pixels(e),grid=cells(e);grid[0].fire('keydown',{key:'2'});
 e.e.foundryUndo.click();grid[0].fire('keydown',{key:String(initial[0])});assert.equal(e.e.foundryRedo.disabled,false);
 e.e.foundryRedo.click();assert.equal(pixels(e)[0],2);
 e.e.foundryUndo.click();grid[1].fire('keydown',{key:'2'});assert.equal(e.e.foundryRedo.disabled,true);
 e.e.foundryUndo.click();assert.deepEqual(pixels(e),initial);
});
