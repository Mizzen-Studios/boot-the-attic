'use strict';
// Native DOM/state contract only. Not browser or touchscreen acceptance.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ready}=require('./test_room_ui.cjs');
let count=0;function check(value,message){count++;assert.ok(value,message);}
(async()=>{
 const e=await ready(false),calls=[];e.scene.triggerDecoration=id=>calls.push(id);e.scene.setAmbientMotion=value=>calls.push(value);
 const source=e.value('controller.project.source'),requests=e.requests.length;
 e.e.mugEffect.click();e.e.ghostEffect.click();e.e.lampEffect.click();check(calls.join(',')==='mug,ghost,lamp','Native buttons reach the same physical scene actions');
 e.emitDecoration({id:'mug',active:true,message:'The ghost mug is steaming.'});check(e.e.mugEffect.attrs['aria-pressed']==='true'&&e.e.decorationStatus.textContent.includes('steaming'),'Physical mug action updates native pressed state and status');
 e.emitDecoration({id:'ghost',active:true,message:'The little jar ghost wakes up.'});check(e.e.ghostEffect.attrs['aria-pressed']==='true','Physical jar action updates its native alternative');
 e.emitDecoration({id:'ghost',active:false,message:'The little jar ghost goes back to sleep.'});check(e.e.ghostEffect.attrs['aria-pressed']==='false','Repeated jar action restores native resting state');
 e.emitDecoration({id:'lamp',active:false,message:'Room lights off. The screens and moonlight stay visible.'});check(e.e.lampEffect.attrs['aria-pressed']==='false'&&e.e.decorationStatus.textContent.includes('lights off'),'Physical lamp switch synchronizes its native toggle and announces darkness');
 e.emitDecoration({id:'lamp',active:true,message:'Room lights on.'});check(e.e.lampEffect.attrs['aria-pressed']==='true','Repeated native lamp action restores pressed state');
 e.e.roomMotion.click();check(calls.at(-1)===false&&e.e.roomMotion.attrs['aria-pressed']==='false','Ambient pause reaches scene and records paused state');
 e.e.roomMotion.click();check(calls.at(-1)===true&&e.e.decorationStatus.textContent.includes('Reduce Motion'),'Resume retains the system reduced-motion override');
 check(e.value('controller.project.source')===source&&e.requests.length===requests&&e.builds.length===0,'Optional decorations never mutate source, build or send network requests');
 e.failScene(new Error('test renderer failure'));check(['mugEffect','ghostEffect','lampEffect','roomMotion'].every(id=>e.e[id].disabled),'WebGL failure disables unusable physical controls');
 const root=path.resolve(__dirname,'..','src'),html=fs.readFileSync(path.join(root,'room.html'),'utf8'),css=fs.readFileSync(path.join(root,'room-immersive.css'),'utf8')+fs.readFileSync(path.join(root,'clean-workbench.css'),'utf8');
 check(/<details id="roomDetails"[^>]*><summary>Room details<\/summary>/.test(html),'Native disclosure remains keyboard operable');
 check(/id="lampEffect" type="button" aria-pressed="true">Room lights<\/button>/.test(html),'Lamp has a named keyboard-operable toggle with correct initial state');
 check(/id="decorationStatus" role="status" aria-live="polite"/.test(html),'One polite status describes user-triggered effects');
 check(/room-details button\{[^}]*min-height:44px/.test(css),'Native alternative targets have 44px minimum height');
 check(/<dialog id="roomControlsDialog"[\s\S]*?<details id="roomDetails"[\s\S]*?<\/dialog>/.test(html),'Decoration alternatives live in the explicit room menu, not over the desk props');
 check(/#roomControlsDialog \.room-details\{display:block;position:static/.test(css),'The named menu keeps decoration alternatives reachable even while a screen is focused');
 console.log(`Room decorations: ${count} native DOM/state assertions passed. No browser/GPU claim.`);
})().catch(error=>{console.error(error);process.exitCode=1;});
