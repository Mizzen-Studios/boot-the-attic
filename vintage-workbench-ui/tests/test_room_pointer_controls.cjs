'use strict';
// Deterministic DOM/PointerEvent doubles. This is not browser or device testing.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/room-pointer-controls.js'),'utf8').replace('export function ','function ');
const context=vm.createContext({});vm.runInContext(source,context);
let checks=0;function check(ok,message){checks++;assert.ok(ok,message);}
function setup({canTap=false}={}){
 class Target {
  constructor(){this.handlers=new Map();}
  addEventListener(type,fn,options){const capture=typeof options==='object'?!!options.capture:!!options;const key=type+':'+capture;this.handlers.set(key,[...(this.handlers.get(key)||[]),fn]);}
  removeEventListener(type,fn,options){const capture=typeof options==='object'?!!options.capture:!!options;const key=type+':'+capture;this.handlers.set(key,(this.handlers.get(key)||[]).filter(f=>f!==fn));}
  emit(type,event,capture=false){for(const fn of this.handlers.get(type+':'+capture)||[]){fn(event);if(event.stopped)break;}}
  get listenerCount(){return [...this.handlers.values()].reduce((n,a)=>n+a.length,0);}
 }
 const doc=new Target(),win=new Target(),canvas=new Target();let enabled=true,interactive=false,activated=0,taps=0,teardown=false;const keys=[],wheels=[];
 win.setInterval=fn=>{win.tick=fn;return 5;};win.clearInterval=id=>{if(id===5)win.tick=null;};
 canvas.style={};canvas.captured=new Set();canvas.setPointerCapture=id=>canvas.captured.add(id);canvas.hasPointerCapture=id=>canvas.captured.has(id);
 canvas.releasePointerCapture=id=>{canvas.captured.delete(id);canvas.emit('lostpointercapture',event({pointerId:id}));};
 canvas.getBoundingClientRect=()=>({left:0,top:0,width:390,height:844});
 const looks=[],api=context.createRoomPointerControls(canvas,{document:doc,window:win,canDrag:()=>enabled,hit:()=>interactive?()=>activated++:null,onLook:(...v)=>looks.push(v),canBackgroundTap:()=>canTap,onBackgroundTap:()=>taps++,keyAt:event=>event.physicalKey||null,onKey:(...v)=>keys.push(v),canLookOverTarget:()=>teardown,onWheel:(delta,e)=>{wheels.push(delta);return true;}});
 function event(extra={}){return {pointerId:7,pointerType:'touch',button:0,buttons:1,isPrimary:true,clientX:25,clientY:25,detail:1,cancelable:true,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},stopImmediatePropagation(){this.stopped=true;},...extra};}
 function send(type,extra={},target=canvas){const e=event(extra);doc.emit(type,e,true);if(!e.stopped)target.emit(type,e);return e;}
 return {doc,win,canvas,api,looks,send,event,keys,wheels,set teardown(v){teardown=v;},get taps(){return taps;},get activated(){return activated;},set enabled(v){enabled=v;},set interactive(v){interactive=v;}};
}
let e=setup();
check(e.canvas.style.cursor==='grab','Empty background advertises optional drag');
const down=e.send('pointerdown');check(!down.defaultPrevented&&e.canvas.captured.has(7),'Background captures its own pointer without preventing native pointer focus');
e.send('pointermove',{clientX:28,clientY:28});check(e.looks.length===0,'Tap jitter below six pixels does not move camera');
e.send('pointermove',{clientX:5000,clientY:-5000});check(e.looks.at(-1).join(',')==='1,-1,true','Huge drags remain clamped on both axes');
check(e.canvas.style.cursor==='grabbing','Active drag uses grabbing cursor');
e.send('pointerup');check(!e.canvas.captured.size&&e.looks.at(-1).join(',')==='0,0,false','Release frees capture and springs toward the neutral camera');
check(e.send('click').defaultPrevented,'Drag release does not activate a physical scene item');
e.interactive=true;e.send('pointerdown');check(!e.canvas.captured.size,'A pointer starting on hardware stays a click instead of a drag');
check(!e.send('click').defaultPrevented&&e.activated===1,'The next genuine physical click activates normally');
e=setup();e.interactive=true;e.send('pointermove');check(e.canvas.style.cursor==='pointer','Physical shelf retains its pointer cursor');
e.send('pointerdown');e.send('pointermove',{clientX:100});check(!e.canvas.captured.size&&!e.looks.length,'Dragging starting on a physical interactive surface never moves the camera');
e=setup();e.send('pointerdown',{button:2});e.send('pointermove',{clientX:200});check(!e.canvas.captured.size&&!e.looks.length,'Right-click is untouched');
e.send('pointerdown',{isPrimary:false,pointerId:9});check(!e.canvas.captured.size,'A nonprimary touch cannot start room motion');
e.send('pointerdown');e.send('pointermove',{pointerId:9,clientX:200});check(!e.looks.length,'Other pointer IDs cannot steer the active gesture');
e.send('pointermove',{clientX:200});e.send('pointerdown',{isPrimary:false,pointerId:9});check(!e.canvas.captured.size&&e.looks.at(-1)[0]===0,'Second finger releases the scene for browser pinch zoom');
for(const type of ['pointercancel','lostpointercapture']){
 e=setup();e.send('pointerdown');e.send('pointermove',{clientX:200});e.send(type);
 check(!e.canvas.captured.size&&e.looks.at(-1).join(',')==='0,0,false',type+' cannot leave camera stuck');
 check(e.send('click').defaultPrevented,type+' discards any ghost click');
}
for(const [target,type,extra] of [['win','blur',{}],['win','pagehide',{}],['doc','visibilitychange',{}],['doc','keydown',{code:'Escape'}]]){
 e=setup();e.send('pointerdown');e.send('pointermove',{clientX:200});if(type==='visibilitychange')e.doc.hidden=true;
 e[target].emit(type,e.event(extra));
 check(!e.canvas.captured.size&&e.looks.at(-1)[0]===0,type+' resets active gesture');
}
e=setup();e.enabled=false;e.send('pointerdown');e.send('pointermove',{clientX:200});
check(!e.canvas.captured.size&&!e.looks.length,'Reduced motion or focused screen disables optional background motion');
e.enabled=true;e.send('pointerdown');e.send('pointermove',{clientX:200});e.enabled=false;e.send('pointermove',{clientX:210});check(!e.canvas.captured.size&&e.looks.at(-1)[0]===0,'A newly disabled gesture immediately returns to neutral');
e=setup();e.send('pointerdown',{pointerType:'mouse'});e.send('pointermove',{pointerType:'mouse',buttons:0,clientX:300});check(!e.canvas.captured.size,'Missed mouse release cannot leave drag capture stuck');
e=setup();e.canvas.setPointerCapture=()=>{throw new Error('Pointer already cancelled');};e.send('pointerdown');check(e.looks.at(-1)[0]===0,'Capture failure safely cancels gesture');
e=setup();e.send('pointerdown');e.send('pointermove',{clientX:200});e.send('pointerup');
check(!e.send('click',{detail:0}).defaultPrevented,'Keyboard/assistive click is not blocked by a previous drag');
check(!e.send('click',{pointerId:99}).defaultPrevented,'A different pointer is never suppressed');
const retargeted=e.event();e.doc.emit('click',retargeted,true);check(retargeted.defaultPrevented,'Capture-stage suppression also catches release retargeted onto a moving DOM screen');
e=setup();e.send('pointerdown');e.send('pointermove',{clientX:200});e.api.cancel();e.send('pointerdown',{},e.doc);
check(!e.send('click').defaultPrevented,'Any newer native pointerdown clears the old cancelled gesture');
e=setup();e.send('pointerdown');e.send('pointermove',{clientX:200});e.send('pointerdown',{},e.doc);
check(!e.send('click').defaultPrevented,'Fresh primary native input cancels a stale held gesture without swallowing its new click');
e=setup();const native=e.send('pointerdown',{},e.doc);e.send('pointermove',{clientX:200},e.doc);check(!native.defaultPrevented&&!e.canvas.captured.size&&!e.looks.length,'Native buttons, text selection and screen scrolling never start canvas gestures');
const wheel=e.send('wheel');check(!wheel.defaultPrevented,'Wheel/trackpad scrolling is never intercepted');
e.send('pointerdown');e.send('pointermove',{clientX:200});e.api.dispose();e.api.dispose();
check(!e.canvas.listenerCount&&!e.doc.listenerCount&&!e.win.listenerCount&&!e.canvas.captured.size,'Disposal removes every listener and held pointer, idempotently');
e=setup({canTap:true});e.enabled=false;e.send('pointerdown');e.send('pointerup');e.send('click');
check(e.taps===1,'A true tap on zoomed empty background returns to the room');
e=setup({canTap:true});e.enabled=false;e.send('pointerdown');e.send('pointermove',{clientX:100});e.send('pointerup');e.send('click');
check(e.taps===0&&!e.looks.some(p=>p[2]),'Zoomed background drag neither moves camera nor exits focus');
e=setup({canTap:true});e.enabled=false;e.send('pointerdown');e.send('pointerup',{clientX:160,clientY:180});const skippedMove=e.send('click',{clientX:160,clientY:180});
check(e.taps===0&&skippedMove.defaultPrevented,'A displaced pointerup without any delivered move is still a drag, never a background exit');
e=setup({canTap:true});e.enabled=false;e.interactive=true;e.send('pointerdown');e.send('pointerup');e.send('click');
check(e.taps===0&&e.activated===1,'Physical screen or hardware taps do not dismiss focus');
e=setup({canTap:true});e.enabled=false;e.send('click',{detail:0});e.send('click');
check(e.taps===0,'Keyboard or unpaired synthetic background click never dismisses a screen');
for(const type of ['pointercancel','lostpointercapture']){
 e=setup({canTap:true});e.enabled=false;e.send('pointerdown');e.send(type);e.send('click');
 check(!e.taps,type+' cannot become a background exit');
}
e=setup({canTap:true});e.enabled=false;
e.send('pointerdown',{physicalKey:'ArrowRight'});e.send('pointerdown',{pointerId:8,isPrimary:false,physicalKey:'KeyZ'});
check(e.keys.map(k=>k.join(':')).join(',')==='ArrowRight:true,KeyZ:true'&&e.canvas.captured.size===2,'Physical D-pad and action button hold simultaneously with independent pointers');
e.send('pointerup');check(e.keys.at(-1).join(':')==='ArrowRight:false'&&e.canvas.captured.has(8),'Releasing D-pad does not release held action button');
e.send('pointercancel',{pointerId:8});check(e.keys.at(-1).join(':')==='KeyZ:false'&&!e.canvas.captured.size,'Cancelled action pointer releases its actual key');
e.send('click');check(e.taps===0,'Physical key release never becomes a background exit');
e=setup({canTap:true});e.enabled=false;e.send('pointerdown',{physicalKey:'KeyZ'});e.send('pointerdown',{pointerId:9});e.send('pointerup',{pointerId:9});e.send('click',{pointerId:9});
check(e.taps===0&&e.keys.length===1,'Background input cannot dismiss a screen while a physical play button remains held');
e=setup();e.send('pointerdown',{physicalKey:'KeyZ'});e.send('pointerdown',{pointerId:8,isPrimary:false,physicalKey:'KeyZ'});
check(e.keys.length===1,'Two pointers on one physical button produce one keydown');
e.send('pointerup');check(e.keys.length===1,'First of two pointers cannot prematurely release the same key');
e.send('pointerup',{pointerId:8});check(e.keys.length===2&&e.keys[1][1]===false,'Final owner releases the physical key once');
e=setup();e.send('pointerdown',{physicalKey:'Enter'});e.api.releaseKeys();e.send('pointerup');
check(e.keys.length===2&&!e.canvas.captured.size,'Runtime stop/release clears physical input and late pointerup is harmless');
e=setup();e.send('pointerdown',{physicalKey:'ShiftRight'});e.win.emit('blur',e.event());
check(e.keys.at(-1).join(':')==='ShiftRight:false'&&!e.canvas.captured.size,'Window blur releases held physical button');
e=setup();e.send('pointerdown',{physicalKey:'KeyX'});e.api.dispose();
check(e.keys.at(-1).join(':')==='KeyX:false'&&!e.canvas.listenerCount&&!e.doc.listenerCount,'Scene disposal releases held physical input before removing listeners');
e=setup();e.send('pointerdown',{physicalKey:{codes:[],control:{stick:true}}});
check(e.keys.length===0&&e.canvas.captured.has(7),'Neutral joystick captures a genuine handle without inventing a direction');
e.send('pointermove',{physicalKey:{codes:['ArrowUp','ArrowRight']}});
check(e.keys.map(k=>k.join(':')).join(',')==='ArrowUp:true,ArrowRight:true','Joystick diagonal produces two native holds');
e.send('pointerdown',{pointerId:8,isPrimary:false,physicalKey:'Space'});
e.send('pointermove',{physicalKey:{codes:['ArrowDown','ArrowLeft']}});
check(e.keys.slice(-4).map(k=>k.join(':')).join(',')==='ArrowUp:false,ArrowRight:false,ArrowDown:true,ArrowLeft:true','Joystick reversal releases old directions before pressing new ones');
e.send('pointermove',{physicalKey:{codes:[]}});check(e.keys.at(-1)[1]===false&&e.canvas.captured.has(7),'Returning to center releases directions while retaining joystick capture');
e.api.releaseKeys();check(e.keys.at(-1).join(':')==='Space:false'&&!e.canvas.captured.size,'Global cancellation releases independent fire plus neutral stick');
// Two-finger teardown zoom.
e=setup();e.send('pointerdown');e.send('pointerdown',{pointerId:8,isPrimary:false,clientX:125});e.send('pointermove',{pointerId:8,clientX:300});
check(!e.wheels.length&&!e.canvas.style.touchAction,'Outside teardown two fingers never zoom the scene and native browser pinch (touch-action) stays enabled');
e=setup();e.teardown=true;e.interactive=true;
check(!e.canvas.style.touchAction&&!e.win.tick,'Teardown touch-action is owned by CSS: no inline style and no polling timer');
e.send('pointerdown',{pointerId:7,clientX:100,clientY:100});check(e.canvas.captured.has(7),'Single finger on a part still starts the existing teardown look gesture');
e.send('pointerdown',{pointerId:8,isPrimary:false,clientX:200,clientY:100});
check(e.looks.at(-1).join(',')==='0,0,false'&&!e.canvas.captured.has(7),'Second finger cancels the orbit gesture and releases capture');
const third=e.send('pointerdown',{pointerId:11,isPrimary:false,clientX:400,clientY:400});
const thirdMove=e.send('pointermove',{pointerId:11,clientX:10,clientY:10});
check(!e.canvas.captured.has(11)&&e.wheels.length===0&&!thirdMove.defaultPrevented&&!e.looks.some(p=>p[2]),'A third finger during a pinch neither zooms, orbits nor captures');
e.send('pointerup',{pointerId:11,isPrimary:false});
const spread=e.send('pointermove',{pointerId:8,clientX:250,clientY:100});
check(e.wheels.join()==='-200'&&spread.defaultPrevented,'Spreading fingers sends a negative (zoom in) clamped delta and is handled');
e.send('pointermove',{pointerId:7,clientX:100,clientY:100});e.send('pointermove',{pointerId:8,clientX:240,clientY:100});
check(e.wheels.join()==='-200,40','Pinching back sends a positive delta');
check(!e.looks.some(p=>p[2]),'Pinch never orbits the camera');
e.teardown=false;e.send('pointermove',{pointerId:8,clientX:100});check(e.wheels.length===2,'Pinch ends if teardown is no longer active');
e.send('pointermove',{pointerId:7,clientX:300});e.send('pointermove',{pointerId:8,clientX:50});
check(e.wheels.length===2,'Exiting teardown dropped all touch tracking, so neither finger zooms later');
e.teardown=true;
e.send('pointerup',{pointerId:8,isPrimary:false,clientX:240});e.send('pointermove',{pointerId:7,clientX:300});
check(e.wheels.length===2&&!e.looks.some(p=>p[2]),'Remaining finger neither zooms nor orbits after the pinch');
e.send('pointerup',{pointerId:7,clientX:300});
const pinchClick=e.send('click',{pointerId:7});
check(pinchClick.defaultPrevented&&e.activated===0&&e.taps===0&&!e.canvas.captured.size,'Pinch release does not click a component, exit or hold a pointer');
e.interactive=false;e.send('pointerdown',{pointerId:9});e.send('pointermove',{pointerId:9,clientX:200});
check(e.looks.at(-1).join(',')==='1,0,true','A later single finger orbits normally with no stuck pinch state');
e.send('pointerdown',{pointerId:10,isPrimary:false,clientX:200});e.send('pointermove',{pointerId:10,clientX:300});
check(e.wheels.length===3,'A new two-finger pinch starts after the previous one finished');
e.send('pointercancel',{pointerId:10});e.send('pointermove',{pointerId:9,clientX:50});
check(e.wheels.length===3,'Cancelled finger ends the pinch');
e=setup();e.teardown=true;
e.send('pointerdown',{pointerId:7,clientX:100});e.send('pointerdown',{pointerId:8,isPrimary:false,clientX:200});
e.send('pointerup',{pointerId:8,isPrimary:false,clientX:200});
e.send('pointerdown',{pointerId:12,isPrimary:false,clientX:300});e.send('pointermove',{pointerId:12,clientX:500});
check(e.wheels.length===0,'After a pinch ends, a leftover finger plus a new finger does not resume zoom from stale tracking');
e=setup({canTap:true});e.teardown=true;e.enabled=false;
e.send('pointerdown',{pointerId:7});e.send('pointerdown',{pointerId:8,isPrimary:false,clientX:75});e.send('pointermove',{pointerId:8,clientX:125});
e.send('pointerup',{pointerId:8,isPrimary:false});e.send('pointerup',{pointerId:7});e.send('click',{pointerId:7});
check(e.wheels.length===1&&e.taps===0,'Pinch on teardown background never exits');
e.api.dispose();check(!e.canvas.style.touchAction&&!e.win.tick&&!e.canvas.listenerCount,'Disposal leaves no inline touch-action, timer or listener');
e=setup();e.teardown=true;const ctrlWheel=e.send('wheel',{deltaY:-2,deltaMode:0,ctrlKey:true});
check(e.wheels.join()==='-12'&&ctrlWheel.defaultPrevented,'Existing ctrl+wheel zoom path is unchanged');
console.log(`Room pointer controls: ${checks} assertions passed. Event doubles, not browser/device QA.`);
