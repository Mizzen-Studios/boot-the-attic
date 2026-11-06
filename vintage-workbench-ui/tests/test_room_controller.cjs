'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const asURL = s => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64');
const projectURL = asURL(fs.readFileSync(path.join(root, 'src/project-state.js'), 'utf8'));
const roomURL = asURL(fs.readFileSync(path.join(root, 'src/room-controller.js'), 'utf8')
  .replace("'./project-state.js'", JSON.stringify(projectURL)));
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => {resolve=a;reject=b;}); return {promise,resolve,reject}; };
(async () => {
 const {createRoomController} = await import(roomURL);
 const {createProject, serializeProject} = await import(projectURL);
 let count = 0;
 function eq(actual,expected) {count++;assert.deepEqual(actual,expected);}
 function setup() {
   const jobs=[];
   const c=createRoomController({defaults:{dos:'DOS',c64:'C64',atari:'ATARI'},persistence:{save:p=>{const job=deferred();jobs.push({...job,project:p});return job.promise;}}});
   return {c,jobs};
 }
 {
   const {c}=setup();eq(c.current,'dos');eq(c.dirty,false);
   eq(c.requestSwitch('c64').status,'switched');eq(c.project.source,'C64');
   eq(c.requestSwitch('atari').status,'switched');eq(c.project.source,'ATARI');
   eq(c.requestSwitch('dos').status,'switched');eq(c.project.source,'DOS');
   c.edit({source:'changed'});const snapshot=c.project;
   eq(c.requestSwitch('c64').requiresConfirmation,true);
   eq((await c.resolveSwitch('cancel')).status,'cancelled');eq(c.current,'dos');eq(c.project,snapshot);eq(c.dirty,true);
   c.requestSwitch('atari');eq((await c.resolveSwitch('discard')).status,'switched');
   c.requestSwitch('dos');eq(c.project.source,'DOS');eq(c.dirty,false);
 }
 {
   const {c,jobs}=setup();c.edit({source:'saved'});c.requestSwitch('c64');
   const saving=c.resolveSwitch('save');eq(c.current,'dos');eq(c.saving,true);eq(jobs[0].project.source,'saved');
   jobs[0].resolve();eq((await saving).status,'switched');eq(c.current,'c64');eq(c.saving,false);
   c.requestSwitch('dos');eq(c.project.source,'saved');eq(c.dirty,false);
   c.edit({source:'discard me'});c.requestSwitch('atari');await c.resolveSwitch('discard');c.requestSwitch('dos');eq(c.project.source,'saved');
 }
 {
   const {c,jobs}=setup();
   eq(c.requestSwitch('gameboy').status,'switched');eq(c.project.machineId,'gameboy');
   c.edit({source:'SECTION "Code", ROM0',name:'Garden'});const save=c.save();jobs[0].resolve();await save;
   c.edit({source:'changed'});c.requestSwitch('dos');await c.resolveSwitch('discard');
   c.requestSwitch('gameboy');eq(c.project.source,'SECTION "Code", ROM0');eq(c.dirty,false);
   const document=serializeProject(c.project);c.requestSwitch('atari');eq(c.load(document).status,'loaded');eq(c.current,'gameboy');eq(c.dirty,false);
 }
 {
   const c=createRoomController({initialMachine:'gameboy'});
   eq(c.initializeSource('default source'),true);eq(c.dirty,false);
   eq(c.initializeSource('overwrite'),false);eq(c.project.source,'default source');
   c.edit({source:'user edit'});c.requestSwitch('dos');await c.resolveSwitch('discard');
   c.requestSwitch('gameboy');eq(c.project.source,'default source');eq(c.dirty,false);
   c.requestSwitch('dos');c.edit({name:'my project'});eq(c.initializeSource('late default'),false);eq(c.project.source,'');
   const empty=createRoomController({initialMachine:'gameboy'});assert.throws(()=>empty.initializeSource('invalid\rsource'));eq(empty.project.source,'');eq(empty.dirty,false);
 }
 for (const outcome of ['reject','false','cancelled','abort']) {
   const {c,jobs}=setup();c.edit({source:'work'});c.requestSwitch('c64');const promise=c.resolveSwitch('save');
   if(outcome==='reject') jobs[0].reject(new Error('disk unavailable'));
   if(outcome==='false') jobs[0].resolve(false);
   if(outcome==='cancelled') jobs[0].resolve({cancelled:true});
   if(outcome==='abort') jobs[0].reject(Object.assign(new Error('aborted'),{name:'AbortError'}));
   eq((await promise).status,outcome==='reject'?'failed':'cancelled');eq(c.current,'dos');eq(c.dirty,true);eq(c.project.source,'work');eq(c.saving,false);
 }
 // Every type of intervening intent must prevent obsolete completion switching.
 for (const action of ['edit','edit-revert','cancel','retarget','same-target','current-target','discard','load']) {
   const {c,jobs}=setup();c.edit({source:'work'});c.requestSwitch('c64');const promise=c.resolveSwitch('save');
   if(action==='edit') c.edit({source:'new work'});
   if(action==='edit-revert') {c.edit({source:'temporary'});c.edit({source:'work'});}
   if(action==='cancel') await c.resolveSwitch('cancel');
   if(action==='retarget') c.requestSwitch('atari');
   if(action==='same-target') c.requestSwitch('c64');
   if(action==='current-target') c.requestSwitch('dos');
   if(action==='discard') await c.resolveSwitch('discard');
   if(action==='load') c.load(createProject('atari','loaded'),{discard:true});
   const before=c.state;jobs[0].resolve();eq((await promise).status,'superseded');eq(c.current,before.current);eq(c.project,before.project);eq(c.dirty,before.dirty);
 }
 {
   const {c,jobs}=setup();c.edit({source:'work'});c.requestSwitch('c64');const first=c.resolveSwitch('save');
   c.requestSwitch('atari');eq((await c.resolveSwitch('save')).status,'busy');eq(jobs.length,1);
   jobs[0].resolve();await first;eq(c.current,'dos');eq(c.pendingSwitch.target,'atari');
   const second=c.resolveSwitch('save');jobs[1].resolve();eq((await second).status,'switched');eq(c.current,'atari');
 }
 {
   const {c,jobs}=setup();c.edit({source:'one'});const saving=c.save();c.edit({source:'two'});eq(jobs[0].project.source,'one');jobs[0].resolve();eq((await saving).status,'superseded');eq(c.dirty,true);eq(c.project.source,'two');
   const retry=c.save();jobs[1].resolve();eq((await retry).status,'saved');eq(c.dirty,false);
 }
 {
   const {c}=setup();const before=c.state;
   for(const bad of ['garbage',{}, {...createProject('dos'),machineId:'unknown'}, {...createProject('dos'),extra:true}]) {
     count++;assert.throws(()=>c.load(bad));eq(c.state,before);
   }
   eq(c.load(serializeProject(createProject('c64','loaded'))).status,'loaded');eq(c.current,'c64');eq(c.dirty,false);
   c.edit({source:'retain'});const edited=c.state;
   eq(c.load(createProject('atari')).requiresConfirmation,true);eq(c.state,edited);
   eq(c.load(createProject('atari','new'),{discard:true}).status,'loaded');eq(c.current,'atari');eq(c.dirty,false);
   c.requestSwitch('c64');eq(c.project.source,'loaded');
   count++;assert.throws(()=>c.requestSwitch('bad'));eq(c.current,'c64');
 }
 {
   const c=createRoomController();eq((await c.save()).status,'failed');
   const events=[];const unsub=c.subscribe((state,type)=>events.push([state,type]));
   c.edit({source:'hello'});eq(events.length,1);eq(events[0][1],'edit');unsub();c.edit({source:'other'});eq(events.length,1);
   c.subscribe(()=>{throw new Error('broken view');});c.edit({source:'view-safe'});eq(c.project.source,'view-safe');
   eq(c.project===c.project,false);eq(c.projectFor('dos')===c.project,false);
   count++;assert.throws(()=>c.edit({machineId:'c64'}));eq(c.current,'dos');
 }
 {
   const {c,jobs}=setup();eq(c.requestSwitch('nes').status,'switched');
   eq(c.project.machineId,'nes');eq(c.initializeSource('.segment "CODE"\nreset: sei'),true);
   eq(c.dirty,false);c.edit({name:'Lantern Patrol'});c.requestSwitch('gameboy');
   const saving=c.resolveSwitch('save');eq(jobs[0].project.machineId,'nes');
   c.requestSwitch('dos');jobs[0].resolve();eq((await saving).status,'superseded');eq(c.current,'nes');
   eq(c.dirty,true);await c.resolveSwitch('cancel');
   const retry=c.save();jobs[1].resolve();eq((await retry).status,'saved');
   const saved=serializeProject(c.project);c.requestSwitch('dos');eq(c.load(saved).status,'loaded');
   eq(c.current,'nes');eq(c.project.name,'Lantern Patrol');eq(c.dirty,false);
   c.edit({source:'changed'});c.requestSwitch('gameboy');await c.resolveSwitch('discard');
   c.requestSwitch('nes');eq(c.project.source,'.segment "CODE"\nreset: sei');
 }
 console.log(`Room controller: ${count} deterministic assertions passed.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
