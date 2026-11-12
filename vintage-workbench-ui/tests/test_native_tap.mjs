import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativeTapController,createNativeClickGuard} from '../src/native-tap.mjs';
function setup(machineId='gameboy'){
 let session={runtime:{},epoch:1,machineId,state:'running',frames:10},next=0;const timers=new Map(),events=[],warnings=[],held=new Map(),states=[];
 const press=(code,owner)=>{if(!held.has(code)){held.set(code,new Set());events.push([code,true]);}held.get(code).add(owner);return true;};
 const release=(code,owner)=>{const owners=held.get(code);if(!owners?.delete(owner))return;if(!owners.size){held.delete(code);events.push([code,false]);}};
 const options={getSession:()=>session,press,release,onUnconfirmed:()=>warnings.push('unconfirmed'),setTimer:(fn,ms)=>{timers.set(++next,{fn,ms});return next;},clearTimer:id=>timers.delete(id)};
 const api=createNativeTapController(options),owner={};
 const expire=()=>{for(const [id,timer] of [...timers]){timers.delete(id);timer.fn();}};
 return {api,owner,timers,events,warnings,held,states,press,release,expire,get session(){return session},set session(v){session=v},activate:()=>api.activate('ArrowRight',owner,value=>states.push(value)),frame:count=>{session.frames=count;api.frame();}};
}
for(const machine of ['gameboy','nes','c64','atari','atari2600','spectrum'])test(machine+' holds across one old pending delivery and releases on a second advancing native delivery',()=>{
 const e=setup(machine);assert(e.activate());assert.deepEqual(e.events,[['ArrowRight',true]]);assert.deepEqual(e.states,[true]);assert.equal([...e.timers.values()][0].ms,5000);
 e.frame(100);assert.equal(e.events.length,1,'one batched delivery is still only one delivery');
 e.frame(100);e.frame(100);assert.equal(e.events.length,1,'C64 redraw/duplicate frame is not CPU progress');
 e.frame(101);assert.deepEqual(e.events,[['ArrowRight',true],['ArrowRight',false]]);assert.deepEqual(e.states,[true,false]);assert.equal(e.timers.size,0);
});
test('wall time is only a safety cap, and stalled delivery is explicitly unconfirmed',()=>{
 const e=setup();e.activate();e.frame(11);e.expire();assert.deepEqual(e.events.at(-1),['ArrowRight',false]);assert.deepEqual(e.warnings,['unconfirmed']);assert.deepEqual(e.states,[true,false]);assert.equal(e.timers.size,0);
});
test('unknown, unchanged or rewound native counts never pretend to consume input',()=>{
 const e=setup();e.activate();for(const value of [null,undefined,NaN,-1,10,9,10])e.frame(value);assert.equal(e.events.length,1);e.api.cancelAll();assert.equal(e.events.length,2);
});
test('repeated activation coalesces, resets delivery quota and cannot extend safety deadline',()=>{
 const e=setup();e.activate();const timer=[...e.timers.keys()][0];e.frame(11);e.activate();assert.equal([...e.timers.keys()][0],timer);e.frame(12);assert.equal(e.events.length,1);e.frame(13);assert.equal(e.events.length,2);assert.equal(e.warnings.length,0);
});
test('independent buttons and existing pointer/keyboard holds retain their own ownership',()=>{
 const e=setup(),pointer={},other={};e.press('ArrowRight',pointer);e.activate();e.api.activate('KeyZ',other);e.frame(11);e.frame(12);assert(e.held.get('ArrowRight').has(pointer));assert(!e.held.has('KeyZ'));e.release('ArrowRight',pointer);assert(!e.held.size);
});
for(const changed of ['epoch','runtime','state'])test('changed '+changed+' cancels old owner without success or stale timer effect',()=>{
 const e=setup();e.activate();e.session={...e.session,[changed]:changed==='epoch'?2:changed==='runtime'?{}:'paused'};e.api.frame();e.expire();assert.equal(e.held.size,0);assert.equal(e.warnings.length,0);assert.equal(e.timers.size,0);
});
test('cancelled timer callbacks cannot release a later activation',()=>{
 const e=setup();e.activate();const stale=[...e.timers.values()][0].fn;e.api.cancelAll();e.activate();stale();assert(e.held.size);e.frame(11);e.frame(12);assert.equal(e.held.size,0);
});
test('DOS delivers ordered scancode edges without waiting for change-driven video',()=>{
 const e=setup('dos');assert(e.activate());assert(e.activate());assert.deepEqual(e.events,[['ArrowRight',true],['ArrowRight',false],['ArrowRight',true],['ArrowRight',false]]);assert.equal(e.timers.size,0);assert.equal(e.held.size,0);assert.deepEqual(e.states,[true,false,true,false]);
});
test('disabled session or rejected native key cannot create a hold',()=>{
 const e=setup();e.session.state='paused';assert.equal(e.activate(),false);assert.equal(e.events.length,0);
 const api=createNativeTapController({getSession:()=>({runtime:{},state:'running',frames:0}),press:()=>false,release:()=>assert.fail('nothing to release')});assert.equal(api.activate('bad',{}),false);
});
test('a keyboard event plus semantic click is one activation; a later assistive click remains available',()=>{
 const timers=new Map();let n=0;const guard=createNativeClickGuard({setTimer:(fn,ms)=>{timers.set(++n,{fn,ms});return n},clearTimer:id=>timers.delete(id)});
 guard.down();assert.equal(guard.accepts({detail:0}),false);guard.down();guard.up();assert.equal(guard.accepts({detail:0}),false);assert.equal(guard.accepts({detail:1}),false);assert.equal(guard.accepts({detail:0}),true);
 guard.down();guard.up();for(const timer of [...timers.values()])timer.fn();assert.equal(guard.accepts({detail:0}),true);
 guard.down();guard.clear();assert.equal(guard.accepts({detail:0}),true);
});
