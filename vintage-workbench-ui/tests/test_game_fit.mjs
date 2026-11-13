// Integration-authored tests for the genuine Kiro proposal. Originals are retained.
// Executes real room-surfaces.js with a deterministic DOM double; not browser QA.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fitGameFrame} from '../src/game-fit-layout.mjs';
import {createRoomSurfaces} from '../src/room-surfaces.js';

const ratio=256/240;
for(const [name,box,native,aspect,want] of [
 ['NES2x',[512,480],[256,240],ratio,[512,480]],
 ['NES1x',[300,280],[256,240],ratio,[256,240]],
 ['GameBoy2x',[400,360],[160,144],160/144,[320,288]],
 ['NES downscale',[200,200],[256,240],ratio,[200,187.5]],
 ['Atari2600 display aspect',[512,480],[160,192],4/3,[512,384]],
 ['Atari800 display aspect',[700,500],[384,240],4/3,[500*4/3,500]],
]) test(name,()=>{
 const out=fitGameFrame(...box,...native,aspect);assert.ok(Math.abs(out.width-want[0])<1e-9);assert.ok(Math.abs(out.height-want[1])<1e-9);
 assert.ok(out.width<=box[0]+1e-9&&out.height<=box[1]+1e-9);assert.ok(Math.abs(out.width/out.height-aspect)<1e-12);
});
test('Every invalid or nonfinite dimension returns zero',()=>{
 for(let i=0;i<5;i++)for(const bad of [0,-1,NaN,Infinity,-Infinity]){const args=[512,480,256,240,ratio];args[i]=bad;assert.deepEqual(fitGameFrame(...args),{width:0,height:0});}
});
test('A small declared aspect difference is preserved, not rounded to native',()=>{
 const aspect=ratio*1.0005,out=fitGameFrame(512,480,256,240,aspect);assert.ok(Math.abs(out.width/out.height-aspect)<1e-12);assert.ok(out.width<=512&&out.height<=480);
});
test('Fractional compact boxes preserve full frame and never overflow',()=>{
 for(const w of [0.1,127.3,389.5,1169])for(const h of [0.1,180.7,378,745])for(const aspect of [ratio,4/3,160/144]){const out=fitGameFrame(w,h,256,240,aspect);assert.ok(out.width<=w+1e-10&&out.height<=h+1e-10);assert.ok(Math.abs(out.width/out.height-aspect)<1e-10);}
});

function setup(t,{scene=null,reentrant=true}={}) {
 const saved={document:globalThis.document,window:globalThis.window,ResizeObserver:globalThis.ResizeObserver};
 t.after(()=>Object.assign(globalThis,saved));
 let doc,api,captured=false,releases=0,modal=null;const actionCalls=[],keys=[],observers=[],scrollCalls=[],winEvents=new Map();
 function event(type,more={}){return {type,button:0,isPrimary:true,detail:0,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...more};}
 class El {
  constructor(tag='div',id=''){this.tagName=tag.toUpperCase();this.id=id;this.children=[];this.parentElement=null;this.dataset={};this.style={};this.attrs={};this.listeners=new Map();this.hidden=false;this.inert=false;this.disabled=false;this.open=false;this.textContent='';this.clientWidth=700;this.clientHeight=600;this.classes=new Set();this.captured=new Set();this.classList={add:(...a)=>a.forEach(x=>this.classes.add(x)),remove:(...a)=>a.forEach(x=>this.classes.delete(x)),contains:x=>this.classes.has(x),toggle:(x,v)=>{v=v??!this.classes.has(x);v?this.classes.add(x):this.classes.delete(x);return v;}};}
  set className(v){this.classes=new Set(v.split(/\s+/).filter(Boolean));}get className(){return [...this.classes].join(' ');}
  get isConnected(){return this===doc?.body||!!this.parentElement?.isConnected;}
  append(...nodes){for(const n of nodes){if(!n)continue;n.remove();this.children.push(n);n.parentElement=this;}}appendChild(n){this.append(n);return n;}
  remove(){if(this.parentElement){this.parentElement.children=this.parentElement.children.filter(n=>n!==this);this.parentElement=null;}}
  replaceChildren(...nodes){for(const n of [...this.children])n.remove();this.append(...nodes);}
  contains(n){return n===this||this.children.some(c=>c.contains(n));}
  setAttribute(k,v){this.attrs[k]=String(v);if(k==='class')this.className=String(v);}
  getAttribute(k){return this.attrs[k]??null;}removeAttribute(k){delete this.attrs[k];}
  matches(s){if(s==='dialog[open]')return this.tagName==='DIALOG'&&this.open;if(s.startsWith('#'))return this.id===s.slice(1);if(s.startsWith('.'))return this.classes.has(s.slice(1));if(s==='[data-action]')return this.dataset.action!==undefined;return this.tagName===s.toUpperCase();}
  querySelectorAll(s){const sels=s.split(',');const found=[];for(const c of this.children){if(sels.some(x=>c.matches(x)))found.push(c);found.push(...c.querySelectorAll(s));}return found;}
  querySelector(s){return this.querySelectorAll(s)[0]??null;}
  addEventListener(type,fn){const list=this.listeners.get(type)||[];list.push(fn);this.listeners.set(type,list);}
  fire(type,more={}){const e=event(type,{target:this,...more});for(const fn of this.listeners.get(type)||[])fn(e);return e;}
  click(){if(!this.disabled)this.fire('click');}
  focus(){if(!this.getClientRects().length)return;doc.activeElement=this;const e=event('focusin',{target:this});for(let n=this;n;n=n.parentElement)for(const fn of n.listeners.get('focusin')||[])fn(e);}
  scrollIntoView(options){scrollCalls.push({target:this,options});}
  getClientRects(){for(let n=this;n;n=n.parentElement)if(n.hidden||n.inert)return [];return this.isConnected?[{}]:[];}
  setPointerCapture(id){this.captured.add(id);}hasPointerCapture(id){return this.captured.has(id);}releasePointerCapture(id){this.captured.delete(id);}
 }
 const body=new El('body');doc={body,activeElement:null,hidden:false,listeners:new Map(),createElement:tag=>new El(tag),getElementById:id=>body.id===id?body:body.querySelector('#'+id),querySelector:s=>s==='dialog[open]'?modal:body.querySelector(s),querySelectorAll:s=>body.querySelectorAll(s),addEventListener(type,fn){const list=this.listeners.get(type)||[];list.push(fn);this.listeners.set(type,list);},fire(type,more={}){const e=event(type,{target:doc.activeElement,...more});for(const fn of this.listeners.get(type)||[])fn(e);return e;}};
 const room=new El('section');room.className='room';body.append(room);body.className=scene?'immersive-room':'immersive-room flat-room';body.dataset.activeMachine='nes';
 const ids=['workbenchScreen','screenPanel','flatScreen','editorOpen','playOpen','ideFullscreen','ideFullscreenLabel','ideOutputToggle','deskReturn','closeEditor','closeScreen','skipEditor','focusBtn','readableView','liveNote','status','physicalHint','machineSelector','webglFallback','viewport','gameboyTools','physicalOpen','availableMachineBtn','startBtn','pauseBtn','stopBtn','saveBtn','source','ideNoEditors','roomControlsOpen','viewBtn'];
 const els={};for(const id of ids){els[id]=new El(id==='flatScreen'?'canvas':id==='source'?'textarea':'button',id);body.append(els[id]);}
 els.ideNoEditors.hidden=true;els.flatScreen.width=256;els.flatScreen.height=240;els.flatScreen.style.aspectRatio='256/240';
 const laptopChrome=new El(),machineChrome=new El();laptopChrome.className=machineChrome.className='surface-chrome';els.workbenchScreen.append(laptopChrome,els.source);laptopChrome.append(els.ideFullscreen);els.screenPanel.append(machineChrome,els.flatScreen);machineChrome.append(els.closeScreen);room.append(els.screenPanel);
 const masthead=new El('header'),viewTools=new El();masthead.className='masthead';viewTools.className='view-tools';body.append(masthead,viewTools);els.skipEditor.className='skip';
 const keyboardActions=new El(),touch=new El();keyboardActions.className='keyboard-actions';touch.className='touch-keys';els.screenPanel.append(keyboardActions,touch);keyboardActions.append(els.focusBtn);
 for(const id of ['availableMachineBtn','startBtn','pauseBtn','stopBtn','saveBtn'])els[id].addEventListener('click',()=>actionCalls.push(id));
 globalThis.document=doc;globalThis.window={getComputedStyle:n=>({...n.style,display:n.hidden?'none':'block',visibility:'visible'}),addEventListener(type,fn){const a=winEvents.get(type)||[];a.push(fn);winEvents.set(type,a);}};
 globalThis.ResizeObserver=class{constructor(fn){this.fn=fn;observers.push(this);}observe(target){this.target=target;}};
 api=createRoomSurfaces({scene,releaseKeyboard(){captured=false;releases++;api?.releaseControls();if(reentrant)api?.refresh();},isKeyboardCaptured:()=>captured,onControlKey:(code,down)=>{keys.push([code,down]);return true;},onControlTapCancel(){}});
 const btn=doc.getElementById('fitGameBtn');assert.ok(btn,'Actual Fit button is in the fixture tree');
 return {api,btn,els,body,doc,masthead,viewTools,actionCalls,keys,observers,scrollCalls,active:()=>body.classList.contains('fit-game-active'),enter(){api.focus('machine');btn.click();},setCaptured(v){captured=v;},setModal(v){modal=v;},get releases(){return releases;},windowFire(type){for(const fn of winEvents.get(type)||[])fn(event(type));}};
}

test('Actual toggle labels, same canvas, dimensions, focus and no runtime action',t=>{
 const e=setup(t),canvas=e.els.flatScreen;e.enter();assert.equal(e.active(),true);assert.equal(e.btn.textContent,'Restore screen');assert.equal(e.btn.getAttribute('aria-pressed'),'true');assert.equal(e.doc.activeElement,e.btn);assert.equal(e.doc.getElementById('flatScreen'),canvas);assert.deepEqual([canvas.width,canvas.height],[256,240]);assert.deepEqual(e.actionCalls,[]);
 e.btn.click();assert.equal(e.active(),false);assert.equal(e.btn.textContent,'Fit game');assert.equal(e.doc.activeElement,e.btn);assert.deepEqual(e.actionCalls,[]);
});
test('Actual Fit sizing uses helper; normal sizing remains fractional',t=>{
 const e=setup(t);e.api.focus('machine');e.api.refitFrame({width:700,height:600});assert.equal(e.els.flatScreen.style.width,'640px');e.btn.click();e.api.refitFrame({width:700,height:600});assert.equal(e.els.flatScreen.style.width,'512px');assert.equal(e.els.flatScreen.style.height,'480px');
 e.api.refitFrame({width:200.5,height:200.5});assert.equal(parseFloat(e.els.flatScreen.style.width),200.5);assert.ok(Math.abs(parseFloat(e.els.flatScreen.style.height)-200.5/ratio)<1e-9);
});
test('Actual ResizeObserver contentRect and declared display aspect are honored',t=>{
 const e=setup(t);e.enter();e.els.flatScreen.width=160;e.els.flatScreen.height=192;e.els.flatScreen.style.aspectRatio='4 / 3';const ro=e.observers[0];ro.fn([{target:ro.target,contentRect:{width:500.5,height:480.25}}]);assert.equal(parseFloat(e.els.flatScreen.style.width),500.5);assert.equal(parseFloat(e.els.flatScreen.style.height),375.375);
});
test('Repeated toggles restore exact prior outside hidden/inert values',t=>{
 const e=setup(t);e.els.machineSelector.inert=true;e.els.webglFallback.hidden=true;
 for(let i=0;i<3;i++){e.enter();for(const n of [e.els.machineSelector,e.els.webglFallback,e.els.viewport,e.masthead,e.viewTools,e.els.skipEditor])assert.equal(n.inert,true);e.btn.click();assert.equal(e.els.machineSelector.inert,true);assert.equal(e.els.webglFallback.hidden,true);assert.equal(e.masthead.inert,false);assert.equal(e.viewTools.hidden,false);}
});
test('Body-level Room opener is hidden and inert only during Fit, with exact restoration',t=>{
 const e=setup(t),opener=e.els.roomControlsOpen;
 assert.equal(opener.parentElement,e.body,'Match the real opener outside view-tools');
 for(const hidden of [false,true])for(const inert of [false,true]){
  opener.hidden=hidden;opener.inert=inert;
  for(let i=0;i<2;i++){
   e.enter();assert.equal(opener.hidden,true);assert.equal(opener.inert,true);
   const before=e.doc.activeElement;opener.focus();assert.equal(e.doc.activeElement,before);
   e.btn.click();assert.equal(opener.hidden,hidden);assert.equal(opener.inert,inert);
  }
 }
});
test('Room opener restores across Edit, target change and editor full-window exits',t=>{
 const e=setup(t),opener=e.els.roomControlsOpen;
 for(const exit of [()=>e.api.focus('laptop'),()=>{e.body.dataset.activeMachine='gameboy';e.api.refresh();},()=>{e.api.setFullWindow(true);e.api.setFullWindow(false);}]){
  e.body.dataset.activeMachine='nes';opener.hidden=false;opener.inert=true;
  e.enter();assert.equal(opener.hidden,true);exit();assert.equal(e.active(),false);
  assert.equal(opener.hidden,false);assert.equal(opener.inert,true);
 }
});
test('Fit deck size rule has an ID-specific 44px minimum and cannot affect normal or 3D controls',()=>{
 const css=readFileSync(new URL('../src/room-immersive.css',import.meta.url),'utf8');
 const match=css.match(/body\.flat-room\.fit-game-active\s+#machineControls\s+button\s*\{([^}]+)\}/);
 assert.ok(match,'A fallback/Fit-only ID selector outranks normal class-based deck rules');
 assert.match(match[1],/min-height\s*:\s*44px\s*[;}]/);
 assert.match(match[1]+'}',/min-width\s*:\s*44px\s*[;}]/);
 assert.match(css,/body\.flat-room\.fit-game-active\s+#roomControlsOpen\s*\{[^}]*visibility\s*:\s*hidden\s*!important/);
 // A static contract, not a browser cascade or rendered-size claim.
});
test('Fit focus reveals complete native controls through nested scroll containers without runtime effects',t=>{
 const e=setup(t),key=e.doc.createElement('button');key.textContent='B / X';e.doc.querySelector('.touch-keys').append(key);
 e.enter();const source=e.els.source.textContent,canvas=e.els.flatScreen;
 key.focus();assert.equal(e.doc.activeElement,key);
 assert.deepEqual(e.scrollCalls,[{target:key,options:{block:'nearest',inline:'nearest',behavior:'instant'}}]);
 const pause=e.doc.querySelectorAll('[data-action]').find(n=>n.dataset.action==='pauseBtn');pause.focus();
 assert.equal(e.scrollCalls.at(-1).target,pause);assert.equal(e.doc.activeElement,pause);
 assert.equal(e.doc.getElementById('flatScreen'),canvas);assert.equal(e.els.source.textContent,source);
 assert.deepEqual(e.actionCalls,[]);assert.deepEqual(e.keys,[]);
 const css=readFileSync(new URL('../src/room-immersive.css',import.meta.url),'utf8');
 assert.match(css,/body\.flat-room\.fit-game-active\s+#machineControls\s+button\s*\{[^}]*scroll-margin\s*:\s*4px/);
});
test('Fit focus reveal ignores hidden, inert, disabled and non-button targets and ends on Restore',t=>{
 const e=setup(t);e.enter();const deck=e.doc.getElementById('machineControls'),key=e.doc.createElement('button');e.doc.querySelector('.touch-keys').append(key);
 for(const field of ['hidden','inert','disabled']){key[field]=true;deck.fire('focusin',{target:key});assert.equal(e.scrollCalls.length,0);key[field]=false;}
 deck.fire('focusin',{target:deck});assert.equal(e.scrollCalls.length,0);
 key.focus();assert.equal(e.scrollCalls.length,1);e.btn.click();key.focus();assert.equal(e.scrollCalls.length,1);
 e.els.focusBtn.focus();assert.equal(e.scrollCalls.length,1);
});
test('Working 3D control focus never requests Fit scrolling',t=>{
 const e=setup(t,{scene:{focusScreen(){},setPhysicalControlsEnabled(){}}});e.api.focus('machine');e.els.focusBtn.focus();assert.deepEqual(e.scrollCalls,[]);
});
test('Editor guard blocks even synthetic Fit activation',t=>{const e=setup(t);assert.equal(e.api.focused,'laptop');e.btn.fire('click');assert.equal(e.active(),false);assert.equal(e.btn.hidden,true);});
test('Working 3D and readable scene cannot enter Fit',t=>{const e=setup(t,{scene:{focusScreen(){},setPhysicalControlsEnabled(){}}});e.api.focus('machine');e.btn.fire('click');assert.equal(e.active(),false);e.els.readableView.click();e.btn.fire('click');assert.equal(e.active(),false);});
test('Capture and defaultPrevented Escape retain Fit, next Escape restores only',t=>{
 const e=setup(t);e.enter();e.setCaptured(true);e.doc.fire('keydown',{code:'Escape'});assert.equal(e.active(),true);e.setCaptured(false);e.doc.fire('keydown',{code:'Escape',defaultPrevented:true});assert.equal(e.active(),true);const ev=e.doc.fire('keydown',{code:'Escape'});assert.equal(ev.defaultPrevented,true);assert.equal(e.active(),false);assert.equal(e.api.focused,'machine');e.doc.fire('keydown',{code:'Escape'});assert.equal(e.api.focused,'laptop');
});
test('An actual dispatched Escape respects a modal dialog',t=>{const e=setup(t);e.enter();e.setModal({open:true});const ev=e.doc.fire('keydown',{code:'Escape'});assert.equal(e.active(),true);assert.equal(ev.defaultPrevented,false);});
test('Target-change exit is safe when releaseKeyboard synchronously refreshes',t=>{const e=setup(t);e.enter();e.body.dataset.activeMachine='gameboy';const before=e.releases;e.api.refresh();assert.equal(e.active(),false);assert.ok(e.releases-before<=2);assert.equal(e.api.focused,'machine');assert.deepEqual(e.actionCalls,[]);});
test('Ordinary runtime refresh retains Fit; losing fallback exits',t=>{const e=setup(t);e.enter();e.api.refresh();assert.equal(e.active(),true);e.body.classList.remove('flat-room');e.api.refresh();assert.equal(e.active(),false);assert.equal(e.btn.hidden,true);});
test('Edit and Close restore chrome and do not start or stop runtime',t=>{const e=setup(t);e.enter();e.api.focus('laptop');assert.equal(e.active(),false);assert.equal(e.viewTools.inert,false);e.enter();e.els.closeScreen.click();assert.equal(e.active(),false);assert.equal(e.api.focused,'laptop');assert.deepEqual(e.actionCalls,[]);});
test('Editor full-window snapshot does not inherit temporary Fit inertness',t=>{const e=setup(t);e.els.machineSelector.inert=false;e.enter();e.api.setFullWindow(true);assert.equal(e.active(),false);assert.equal(e.api.fullWindow,true);e.api.setFullWindow(false);assert.equal(e.els.machineSelector.inert,false);assert.equal(e.els.webglFallback.inert,false);});
test('Fit transition releases held native control ownership',t=>{const e=setup(t);e.api.focus('machine');e.api.layout({nativeControls:[{code:'ArrowRight',label:'Right'}]});const key=e.doc.querySelectorAll('button').find(n=>n.getAttribute('aria-label')==='Hold Right');assert.ok(key);key.fire('pointerdown',{pointerId:7});assert.deepEqual(e.keys.at(-1),['ArrowRight',true]);e.btn.click();assert.deepEqual(e.keys.at(-1),['ArrowRight',false]);assert.equal(key.hasPointerCapture(7),false);});
test('Explicit Pause/Stop still forward existing controls in Fit',t=>{const e=setup(t);e.enter();for(const id of ['pauseBtn','stopBtn'])e.doc.querySelectorAll('[data-action]').find(n=>n.dataset.action===id).click();assert.deepEqual(e.actionCalls,['pauseBtn','stopBtn']);});

test('Returning from native/Fit or Full workspace focuses the visible embedded Library',t=>{
 const e=setup(t),panel=e.doc.createElement('section'),search=e.doc.createElement('input');
 panel.id='gameLibraryPanel';search.id='librarySearch';panel.append(search);e.els.workbenchScreen.append(panel);
 e.els.workbenchScreen.classList.add('library-open');panel.hidden=false;
 e.api.focus('machine');e.api.focus('laptop');assert.equal(e.doc.activeElement,search);
 e.api.setFullWindow(true);assert.equal(e.doc.activeElement,search);
 e.api.setFullWindow(false);assert.equal(e.doc.activeElement,search);
 panel.hidden=true;e.els.workbenchScreen.classList.remove('library-open');e.api.focus('machine');e.api.focus('laptop');assert.equal(e.doc.activeElement,e.els.source);
});

function addLibrary(e) {
 const panel=e.doc.createElement('section'),search=e.doc.createElement('input'),close=e.doc.createElement('button'),open=e.doc.createElement('button');
 panel.id='gameLibraryPanel';search.id='librarySearch';close.id='libraryClose';open.id='libraryOpen';panel.append(search,close);e.els.workbenchScreen.append(panel,open);panel.hidden=false;e.els.workbenchScreen.classList.add('library-open');
 close.addEventListener('click',()=>{panel.hidden=true;e.els.workbenchScreen.classList.remove('library-open');});return {panel,search,open};
}
test('Short flat monitor opens Library in real Full workspace and Restore closes to its visible trigger',t=>{
 const e=setup(t),lib=addLibrary(e);e.els.workbenchScreen.clientHeight=128;e.api.focus('laptop');
 assert.equal(e.api.fullWindow,true);assert.equal(e.doc.activeElement,lib.search);assert.equal(e.els.ideFullscreen.getAttribute('aria-pressed'),'true');assert.ok(e.scrollCalls.some(x=>x.target===lib.search));
 e.api.setFullWindow(false);assert.equal(e.api.fullWindow,false);assert.equal(lib.panel.hidden,true);assert.equal(e.doc.activeElement,lib.open);assert.equal(e.els.ideFullscreen.getAttribute('aria-pressed'),'false');
});
test('Short Library native return and later resize preserve the view while entering usable workspace',t=>{
 const e=setup(t),lib=addLibrary(e);e.els.workbenchScreen.clientHeight=393;e.api.focus('laptop');assert.equal(e.api.fullWindow,false);
 e.els.workbenchScreen.clientHeight=128;e.windowFire('resize');assert.equal(e.api.fullWindow,true);e.api.focus('machine');assert.equal(e.api.fullWindow,false);assert.equal(lib.panel.hidden,false);e.api.focus('laptop');assert.equal(e.api.fullWindow,true);assert.equal(e.doc.activeElement,lib.search);
});
test('Library automatic sizing never changes valid normal geometry or the3D room',t=>{
 const e=setup(t,{scene:{}}),lib=addLibrary(e);e.els.workbenchScreen.clientHeight=128;e.api.focus('laptop');assert.equal(e.api.fullWindow,false);assert.equal(lib.panel.hidden,false);
});
