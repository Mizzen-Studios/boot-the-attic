'use strict';
// Actual application handlers with DOM/adapter doubles. No screen-reader or browser claim.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ready,start,flush}=require('./test_room_ui.cjs');
const read=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const key=e=>e.document.querySelectorAll('[data-key]').find(button=>button.dataset.key==='ArrowRight');
const pulses=e=>[...e.timers.entries()].filter(([,timer])=>timer.ms===5000);
const finishPulse=e=>{const a=e.instances.at(-1);for(let n=0;n<2;n++){a.status.frames=(a.status.frames||0)+1;a.frame({width:160,height:144});}};
const startWithFrames=async e=>{const a=await start(e);a.status.frames=0;return a;};
test('Full workspace is visibly labelled and both window controls have an explicit contrasting foreground',()=>{
 const html=read('room.html'),css=read('clean-workbench.css');
 assert.match(html,/<span id="ideFullscreenLabel">Full workspace<\/span>/);
 assert.match(html,/id="ideFullscreen"[^>]*aria-label="Full workspace"/);
 assert.match(css,/\.modern-workbench \.ide-window-actions \.ide-icon-button\{[^}]*color:var\(--ide-text\)/);
 assert.match(css,/\.modern-workbench\.ide-compact \.ide-titlebar\{grid-template-columns:minmax\(84px,1fr\) minmax\(52px,\.65fr\) auto;gap:4px\}/);
 const luminance=hex=>hex.match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 assert.ok((luminance('e4eaf3')+.05)/(luminance('202733')+.05)>=3,'explicit icon foreground exceeds non-text contrast threshold');
 assert.match(html,/id="roomStartLearning"[^>]*aria-controls="learningPanel"[^>]*>Learn in full workspace/);
 assert.match(css,/body\[data-screen\] \.room-start-learning,body\.ide-full-window \.room-start-learning\{display:none\}/);
});
test('click-only touch-key activation delivers a bounded native press rather than a zero-frame tap',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('click',{detail:0});
 assert.deepEqual(a.keys,[['ArrowRight',true]]);assert.equal(pulses(e).length,1);
 finishPulse(e);assert.deepEqual(a.keys,[['ArrowRight',true],['ArrowRight',false]]);assert.equal(e.value('held.size'),0);
});
test('pointer and keyboard events retain their hold semantics without a duplicate pointer click',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('pointerdown',{pointerId:1});button.fire('pointerup',{pointerId:1});button.fire('click',{detail:1});
 assert.deepEqual(a.keys,[['ArrowRight',true],['ArrowRight',false]]);assert.equal(pulses(e).length,0);
 button.fire('keydown',{key:'Enter'});button.fire('keyup',{key:'Enter'});assert.deepEqual(a.keys.slice(2),[['ArrowRight',true],['ArrowRight',false]]);
});
test('repeated assistive activation coalesces one frame-aware pulse and does not release a held pointer',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('pointerdown',{pointerId:7});button.fire('click',{detail:0});button.fire('click',{detail:0});
 assert.equal(pulses(e).length,1);finishPulse(e);assert.deepEqual(a.keys,[['ArrowRight',true]]);button.fire('pointercancel',{pointerId:7});assert.deepEqual(a.keys.at(-1),['ArrowRight',false]);
});
for(const exit of ['blur','pause','hidden','stop'])test(`assistive pulse is released and its timer cleared on ${exit}`,async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('click',{detail:0});
 if(exit==='blur')button.fire('blur');else if(exit==='pause')e.e.pauseBtn.click();else if(exit==='hidden'){e.document.hidden=true;e.document.fire('visibilitychange');}else{e.e.stopBtn.click();await flush();}
 assert.equal(pulses(e).length,0);assert.equal(e.value('held.size'),0);assert.deepEqual(a.keys.at(-1),['ArrowRight',false]);
});
test('paused and stopped controls reject assistive activation',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);e.e.pauseBtn.click();const count=a.keys.length;button.fire('click',{detail:0});assert.equal(a.keys.length,count);assert.equal(pulses(e).length,0);e.e.stopBtn.click();await flush();button.fire('click',{detail:0});assert.equal(a.keys.length,count);
});
test('native delivery, not duplicate redraw or a numeric frame batch, clears aria-pressed',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('click',{detail:0});assert.equal(button.attrs['aria-pressed'],'true');
 a.status.frames=50;a.frame({width:160,height:144});assert.equal(button.attrs['aria-pressed'],'true');a.frame({width:160,height:144});assert.equal(button.attrs['aria-pressed'],'true');
 a.status.frames=51;a.frame({width:160,height:144});assert.equal(button.attrs['aria-pressed'],'false');assert.equal(pulses(e).length,0);
});
test('keyboard Enter plus its semantic click cannot start a second touch-key pulse',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('keydown',{key:'Enter'});button.fire('keyup',{key:'Enter'});button.fire('click',{detail:0});
 assert.deepEqual(a.keys,[['ArrowRight',true],['ArrowRight',false]]);assert.equal(pulses(e).length,0);
 button.fire('click',{detail:0});assert.equal(pulses(e).length,1);finishPulse(e);
});
for(const state of ['paused','error','idle'])test('adapter status '+state+' cancels native tap even outside the Pause button',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('click',{detail:0});a.status.state=state;a.emitStatus();
 assert.equal(pulses(e).length,0);assert.equal(e.value('held.size'),0);assert.equal(button.attrs['aria-pressed'],'false');
});
test('machine switching cancels a tap without transferring input to the new machine',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('click',{detail:0});e.machine('dos').click();await flush();
 assert.equal(pulses(e).length,0);assert.equal(e.value('held.size'),0);assert.deepEqual(a.keys.at(-1),['ArrowRight',false]);assert.equal(e.value('controller.current'),'dos');
});
test('stopped runtime callbacks and cancelled timers cannot complete a rebuilt runtime tap',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('click',{detail:0});const oldTimer=pulses(e)[0][1].fn;
 e.e.stopBtn.click();await flush();const next=await startWithFrames(e);button.fire('click',{detail:0});oldTimer();a.status.frames=100;a.frame({width:160,height:144});a.status.frames=101;a.frame({width:160,height:144});
 assert.equal(button.attrs['aria-pressed'],'true');assert.deepEqual(next.keys,[['ArrowRight',true]]);finishPulse(e);assert.equal(button.attrs['aria-pressed'],'false');
});
test('watchdog release reports uncertainty instead of fabricating successful input',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);button.fire('click',{detail:0});pulses(e)[0][1].fn();
 assert.equal(e.value('held.size'),0);assert.equal(button.attrs['aria-pressed'],'false');assert.match(e.e.status.textContent,/before native delivery was confirmed/);assert.match(e.e.status.textContent,/may not have registered/);assert.deepEqual(a.keys.at(-1),['ArrowRight',false]);
});
for(const owner of ['button-keyboard','captured-keyboard-and-tap'])for(const exit of ['pause','blur','stop'])test(`${owner} aria state clears after global ${exit}`,async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);
 if(owner==='button-keyboard')button.fire('keydown',{key:'Enter'});
 else{e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowRight'});button.fire('click',{detail:0});}
 assert.equal(button.attrs['aria-pressed'],'true');
 if(exit==='pause')e.e.pauseBtn.click();else if(exit==='blur')e.window.fire('blur');else{e.e.stopBtn.click();await flush();}
 assert.equal(e.value('held.size'),0);assert.equal(e.value('keyOwners.size'),0);assert.equal(button.attrs['aria-pressed'],'false');assert.deepEqual(a.keys.at(-1),['ArrowRight',false]);assert.equal(pulses(e).length,0);
 if(exit==='pause'){e.e.pauseBtn.click();assert.equal(button.attrs['aria-pressed'],'false','Resume cannot restore a stale held indicator');}
});
test('tap completion preserves captured keyboard ownership and its final keyup clears every key indicator',async()=>{
 const e=await ready(false),a=await startWithFrames(e),button=key(e);e.e.focusBtn.click();e.document.fire('keydown',{code:'ArrowRight'});button.fire('click',{detail:0});finishPulse(e);
 assert.equal(button.attrs['aria-pressed'],'true');assert.deepEqual(a.keys,[['ArrowRight',true]]);e.document.fire('keyup',{code:'ArrowRight'});
 assert.equal(button.attrs['aria-pressed'],'false');assert.equal(e.value('held.size'),0);assert.deepEqual(a.keys.at(-1),['ArrowRight',false]);
});
