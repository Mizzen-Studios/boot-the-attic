'use strict';
// Deterministic real-module DOM contracts and homography mathematics, not browser/GPU QA.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/native-tap.mjs'),'utf8').replace(/^export /gm,'')+'\n'+fs.readFileSync(path.join(__dirname,'../src/room-surfaces.js'),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
const librarySource='const GAME_LIBRARY=[];const searchLibrary=()=>[];\n'+['library-filter-disclosure.mjs','game-library.mjs'].map(name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'')).join('\n');
const libraryOnOpen=fs.readFileSync(path.join(__dirname,'../src/room.js'),'utf8').match(/onOpen:\(\)=>\{supportWindows\.opening\('gameLibraryPanel'\);[^\n]+/)[0].replace(/,$/,'');
let assertions=0;const check=(condition,message)=>{assertions++;assert.ok(condition,message);};
let document;
class Element {
 constructor(tag='div',id='',cls=''){this.tag=tag;this.tagName=tag.toUpperCase();this.id=id;this.dataset={};this.style={};this.attrs={};this.children=[];this.listeners={};this.parentElement=null;this.isConnected=true;this.disabled=false;this.inert=false;this.hidden=false;this.textContent='';const classes=new Set(cls.split(' ').filter(Boolean));Object.defineProperty(this,'className',{get:()=>[...classes].join(' '),set:value=>{classes.clear();String(value).split(' ').filter(Boolean).forEach(x=>classes.add(x));}});this.classList={add:(...x)=>x.forEach(v=>classes.add(v)),remove:(...x)=>x.forEach(v=>classes.delete(v)),contains:x=>classes.has(x),toggle:(x,on)=>{const v=on??!classes.has(x);v?classes.add(x):classes.delete(x);return v;}};}
 append(...elements){for(const e of elements){if(e.parentElement)e.parentElement.children=e.parentElement.children.filter(x=>x!==e);e.parentElement=this;this.children.push(e);}}
 get parentNode(){return this.parentElement;}
 get firstChild(){return this.children[0]||null;}
 get nextSibling(){const siblings=this.parentElement?.children||[];return siblings[siblings.indexOf(this)+1]||null;}
 insertBefore(child,before){this.append(child);if(before){this.children.splice(this.children.indexOf(child),1);this.children.splice(this.children.indexOf(before),0,child);}}
 removeChild(child){this.children=this.children.filter(x=>x!==child);child.parentElement=null;}
 removeAttribute(name){delete this.attrs[name];}
 closest(selector){for(let n=this;n;n=n.parentElement)if(selector==='button'&&n.tag==='button'||selector[0]==='#'&&n.id===selector.slice(1))return n;return null;}
 replaceChildren(...elements){this.children=[];this.append(...elements);}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(name,fn,capture=false){(this.listeners[name]||=[]).push({fn,capture});}
 contains(x){return this===x||this.children.some(c=>c.contains(x));}
 querySelectorAll(selector){const match=x=>selector[0]==='#'?x.id===selector.slice(1):selector[0]==='.'?x.classList.contains(selector.slice(1)):selector==='[data-action]'?x.dataset.action:selector==='dialog[open]'?x.tag==='dialog'&&x.open:x.tag===selector;const all=[];const visit=x=>{for(const child of x.children){if(match(child))all.push(child);visit(child);}};visit(this);return all;}
 querySelector(s){return this.querySelectorAll(s)[0]||null;}
 fire(name,props={}){const e={target:this,code:'',button:0,isPrimary:true,pointerId:1,detail:0,defaultPrevented:false,stopped:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...props};const chain=[];for(let n=this;n;n=n.parentElement)chain.push(n);if(!chain.includes(document))chain.push(document);for(const n of [...chain].reverse())for(const l of n.listeners[name]||[])if(l.capture&&!e.stopped)l.fn(e);for(const n of chain)for(const l of n.listeners[name]||[])if(!l.capture&&!e.stopped)l.fn(e);return e;}
 click(){if(!this.disabled)return this.fire('click');}
 dispatchEvent(event){this.fire(event.type);return true;}
 focus(){document.activeElement=this;this.fire('focusin');}
}
function setup(hasScene=true,{fullWindowButton=true,roomControls=false,learningEntry=false,lab=false,search=''}={}){
 document=new Element('document');document.body=new Element('body');document.append(document.body);document.createElement=tag=>new Element(tag);document.getElementById=id=>document.querySelector('#'+id);document.hidden=false;document.activeElement=document.body;
 const window=new Element('window');window.getComputedStyle=element=>element.computedStyle||{};const add=(id,parent=document.body,cls='',tag='div')=>{const e=new Element(tag,id,cls);parent.append(e);return e;};
 const room=add('',document.body,'room'),laptop=add('workbenchScreen',document.body,'workbench'),machine=add('screenPanel',room,'screen-panel');
 add('',laptop,'surface-chrome');add('',laptop,'details','details');const editor=add('source',laptop,'','textarea');editor.value='kept source';add('flatScreen',machine,'','canvas');
 const keyboard=add('',laptop,'keyboard-actions'),touch=add('',laptop,'touch-keys');add('focusBtn',keyboard,'','button');add('screenBtn',keyboard,'','button');add('',touch,'','button');
 for(const id of ['editorOpen','playOpen','deskReturn','closeEditor','closeScreen','skipEditor','viewBtn','readableView','disksOpen','gameboyTools','physicalOpen','physicalHint'])add(id,document.body,'','button');
 if(fullWindowButton){const button=add('ideFullscreen',laptop,'','button');add('fullscreenIcon',button,'','svg');add('ideFullscreenLabel',button,'','span');}
 if(roomControls){add('roomControlsOpen',document.body,'','button');const dialog=add('roomControlsDialog',document.body,'','dialog');for(const id of ['editorOpen','playOpen','deskReturn','readableView','disksOpen','gameboyTools','physicalOpen','viewBtn'])dialog.append(document.getElementById(id));}
 if(learningEntry){add('roomStartLearning',document.body,'','button');const toggle=add('learningToggle',laptop,'','button'),panel=add('learningPanel',laptop,'','section'),title=add('learningTitle',panel,'','h2');panel.hidden=true;toggle.addEventListener('click',()=>{panel.hidden=!panel.hidden;title.focus();});}
 let labParts=null;
 if(lab){
  if(!learningEntry)add('roomStartLearning',document.body,'','button');const status=add('twoMachineLabStatus',document.body,'','p');status.hidden=true;
  const toggle=add('foundryToggle',laptop,'','button'),panel=add('foundryPanel',laptop,'','section');panel.hidden=true;
  const mode=add('worldMode',laptop,'','select');mode.value='sprite';
  const details=add('',laptop,'world-route-comparison','details');details.hidden=true;details.open=false;
  const summary=add('',details,'','summary'),sample=add('',details,'world-replay-sample','fieldset');
  const first=add('',sample,'','select'),second=add('',sample,'','select'),guess=add('',sample,'','select');first.value='c64';second.value='nes';guess.value='none';
  const run=add('',sample,'world-replay-sample-run','button'),result=add('',sample,'world-replay-sample-result');result.hidden=true;
  labParts={toggle,panel,mode,details,summary,sample,first,second,guess,run,result,status,counts:{toggle:0,run:0,input:0}};
  toggle.addEventListener('click',()=>{labParts.counts.toggle++;panel.hidden=!panel.hidden;});
  mode.addEventListener('change',()=>{details.hidden=mode.value!=='world';});
  run.addEventListener('click',()=>labParts.counts.run++);
  for(const select of [first,second])select.addEventListener('input',()=>labParts.counts.input++);
 }
 window.location={search};
 const clicks={};for(const id of ['availableMachineBtn','startBtn','pauseBtn','stopBtn','saveBtn']){const b=add(id,laptop,'','button');b.textContent=id;b.addEventListener('click',()=>clicks[id]=(clicks[id]||0)+1);}
 add('status',laptop);const live=add('liveNote',room);live.textContent='SCREEN OFF';
 const keyCalls=[];const calls=[];const presentations=[];const scene=hasScene?{setPresentationEnabled:value=>presentations.push(value),focusScreen:x=>calls.push(['focus',x]),setKey:(...x)=>calls.push(['key',...x]),releaseKeys:()=>calls.push(['release']),setOverview:x=>calls.push(['overview',x]),setPhysicalControlsEnabled:x=>calls.push(['physical',x])}:null;
 let captured=false,releases=0;const machineFocusStates=[];const timers=new Map();let timerId=0;const ctx={document,window,console,URLSearchParams,Event:class{constructor(type,init){this.type=type;Object.assign(this,init);}},setTimeout:(fn,ms)=>{timers.set(++timerId,{fn,ms});return timerId;},clearTimeout:id=>timers.delete(id)};vm.createContext(ctx);vm.runInContext(source,ctx);
 const actionCalls=[],actionStates=new Set();const tapCalls=[],tapCancels=[];const api=ctx.createRoomSurfaces({scene,releaseKeyboard:()=>{releases++;captured=false;},isKeyboardCaptured:()=>captured,onMachineFocus:()=>machineFocusStates.push({focused:document.body.dataset.screen,element:document.activeElement?.id,captured}),onControlKey:(...args)=>{keyCalls.push(args);return true;},onControlTap:(code,owner,onState)=>{tapCalls.push({code,owner,onState});onState(true);return true;},onControlTapCancel:owner=>tapCancels.push(owner),onControlAction:code=>{actionCalls.push(code);if(actionStates.has(code))actionStates.delete(code);else actionStates.add(code);},controlActionPressed:code=>actionStates.has(code)});
 const library=()=>{ctx.$=id=>document.getElementById(id);ctx.roomSurfaces=api;ctx.supportWindows={opening(){}};ctx.modernWorkbench={supportOpened(){}};vm.runInContext(librarySource,ctx);return vm.runInContext('createGameLibrary({document,'+libraryOnOpen+'})',ctx);};
 return {labParts,actionCalls,actionStates,library,api,presentations,machineFocusStates,keyCalls,tapCalls,tapCancels,timers,document,window,room,laptop,machine,editor,clicks,calls,get releases(){return releases;},capture(){captured=true;},$:id=>document.getElementById(id),transform:ctx.screenTransform,fitAspectBox:ctx.fitAspectBox,surfaceDimensions:ctx.surfaceDimensions,editorSurfaceWidth:ctx.editorSurfaceWidth,contentBoxSize:ctx.contentBoxSize,laptopSurfaceWidth:ctx.laptopSurfaceWidth};
}
let e=setup();
check(e.laptop.parentElement===e.room,'Existing editor is reparented onto scene, not copied');
check(e.$('machineControls').querySelector('.keyboard-actions')&&e.$('machineControls').querySelector('.touch-keys'),'Original native keyboard/touch controls live in adjacent transport deck');
check(e.$('machineControls').hidden&&e.$('machineControls').inert,'Transport deck is absent from room view interaction and keyboard navigation');
check(e.$('source')===e.editor&&e.editor.value==='kept source','Moving screens retains exact source element and value');
e.$('editorOpen').click();check(e.api.focused==='laptop'&&e.document.activeElement===e.editor,'Keyboard-accessible laptop shortcut focuses original editor');check(e.machine.inert&&!e.laptop.inert,'Unfocused physical screen cannot capture keyboard focus');check(e.calls.some(x=>x[0]==='focus'&&x[1]==='laptop'),'Focus invokes genuine scene camera');
e.$('deskReturn').click();check(e.api.focused===null&&e.document.activeElement===e.$('editorOpen'),'Back restores reachable opener without reopening editor');check(!e.machine.inert&&!e.laptop.inert,'Back restores both screens');
const before=e.clicks.startBtn||0;e.$('startBtn').click();check(e.api.atDesk&&e.clicks.startBtn===before+1,'Desk button acts without changing the camera');
check(e.machineFocusStates.length===0,'Laptop focus and return do not request emulator keyboard capture');
e.$('playOpen').click();check(e.api.focused==='machine'&&e.document.activeElement===e.$('flatScreen'),'Vintage shortcut focuses genuine emulator canvas');
const machineFocus=e.machineFocusStates[0];check(e.machineFocusStates.length===1&&machineFocus.focused==='machine'&&machineFocus.element==='flatScreen'&&!machineFocus.captured,'Console requests capture once, after keyboard release and after native screen focus');
const framebuffer=e.$('flatScreen');
const glass=(type,x,y)=>framebuffer.fire(type,{clientX:x,clientY:y,pointerId:8,detail:type==='click'?1:0});
glass('pointerdown',100,100);glass('pointermove',126,102);glass('pointerup',100,100);glass('click',100,100);
check(e.calls.at(-1)?.[1]==='machine','A drag that returns to its start does not zoom the display');
glass('pointerdown',100,100);glass('pointercancel',100,100);glass('click',100,100);
check(e.calls.at(-1)?.[1]==='machine','A cancelled screen press does not zoom');
glass('pointerdown',100,100);glass('pointerup',103,101);glass('click',103,101);
check(e.calls.at(-1)?.[1]==='screen','A deliberate second screen tap selects the display close-up');
const screenToggle=e.$('machineTransportActions').querySelectorAll('button').find(b=>b.textContent==='Show screen and controls');
check(screenToggle,'Close-up offers an accessible way to restore the play view');screenToggle.click();
check(e.calls.at(-1)?.[1]==='machine','Restoring the play view does not leave machine focus');
e.$('pauseBtn').textContent='Resume';e.$('pauseBtn').disabled=true;e.api.refresh();let proxy=e.$('machineControls').querySelectorAll('[data-action]').find(x=>x.dataset.action==='pauseBtn');check(proxy.disabled&&proxy.textContent==='Resume','Physical-screen controls mirror actual runtime availability and labels');
e.$('availableMachineBtn').hidden=true;e.api.refresh();const fallbackProxy=e.$('machineControls').querySelectorAll('[data-action]').find(x=>x.dataset.action==='availableMachineBtn');check(fallbackProxy.hidden,'Available-machine action mirrors hidden state on supported targets');e.$('availableMachineBtn').hidden=false;e.$('availableMachineBtn').textContent='Use Nintendo Game Boy';e.api.refresh();check(!fallbackProxy.hidden&&fallbackProxy.textContent==='Use Nintendo Game Boy','Unavailable target exposes the same return action in vintage controls');fallbackProxy.click();check(e.clicks.availableMachineBtn===1,'Return action routes through the original machine-switch handler');
proxy=e.$('machineControls').querySelectorAll('[data-action]').find(x=>x.dataset.action==='saveBtn');proxy.click();check(e.clicks.saveBtn===1,'On-screen Save routes to original verified persistence action');
e.document.fire('keydown',{code:'Escape',defaultPrevented:true});check(e.api.focused==='machine','Already-consumed Escape does not also leave scene');e.capture();e.document.fire('keydown',{code:'Escape'});check(e.api.focused==='machine','Captured emulator keyboard Escape is reserved for release');
e.api.focus('machine');e.document.fire('keydown',{code:'Escape'});check(e.api.focused===null,'Uncaptured Escape returns to room');
e.api.focus('laptop');e.editor.fire('keydown',{code:'KeyA'});check(e.calls.some(x=>x[0]==='key'&&x[1]==='KeyA'&&x[2]===true&&x[3]==='laptop'),'Editor keydown drives physical laptop key');e.editor.fire('keyup',{code:'KeyA'});check(e.calls.some(x=>x[0]==='key'&&x[1]==='KeyA'&&x[2]===false),'Keyup releases physical key');e.window.fire('blur');check(e.calls.at(-1)[0]==='release','Window blur releases physical keys');
let detailButton=e.laptop.querySelector('.surface-chrome').children.at(-1);detailButton.click();check(e.laptop.classList.contains('show-details')&&detailButton.attrs['aria-expanded']==='true','Build scope and diagnostics remain accessible on screen');
const quad=[{x:100,y:80,z:0},{x:700,y:120,z:0},{x:650,y:580,z:0},{x:120,y:540,z:0}];
const matrix=e.transform(quad,1100,700).slice(9,-1).split(',').map(Number);
for(const [i,[x,y]] of [[0,[0,0]],[1,[1100,0]],[2,[1100,700]],[3,[0,700]]]){const denominator=matrix[3]*x+matrix[7]*y+matrix[15];check(Math.abs((matrix[0]*x+matrix[4]*y+matrix[12])/denominator-quad[i].x)<1e-6&&Math.abs((matrix[1]*x+matrix[5]*y+matrix[13])/denominator-quad[i].y)<1e-6,'CSS homography exactly matches physical screen corner '+i);}
e.api.layout({laptop:quad,machine:quad});check(e.laptop.style.transform.startsWith('matrix3d(')&&e.laptop.classList.contains('is-projected'),'Live screen projection transforms native DOM rather than raster screenshots');check(e.transform(quad.map(x=>({...x,z:2})),800,600)===null,'Behind-camera screen projection is rejected');
e=setup();check(e.document.body.classList.contains('scene-ready')&&!e.document.body.classList.contains('flat-room'),'Only a successful 3D scene enables physical-shelf-only presentation');
e=setup(false);check(!e.document.body.classList.contains('scene-ready'),'Missing WebGL never hides fallback machine selection');check(e.document.body.classList.contains('flat-room')&&e.api.focused==='laptop','WebGL failure preserves accessible editor fallback');e.$('playOpen').click();check(e.api.focused==='machine','WebGL failure still allows real emulator screen');
// Browser ordering: pointerdown -> mousedown -> native focus/focusin -> pointerup -> click.
// click still occurs when pointerdown is cancelled; camera movement can retarget it.
function pointerClick(target,{pointerId=1,pointerType='mouse',forceNativeFocus=false,clickTarget=target}={}){
 const down=target.fire('pointerdown',{pointerId,pointerType});
 if(!down.defaultPrevented){target.fire('mousedown',{pointerId});target.focus();}
 else if(forceNativeFocus)target.focus();
 target.fire('pointerup',{pointerId,pointerType});target.fire('mouseup',{pointerId});
 return {down,click:clickTarget.fire('click',{detail:1,pointerId,pointerType})};
}
for(const id of ['startBtn','saveBtn']){
 e=setup();const result=pointerClick(e.$(id),{forceNativeFocus:true});
 check(!result.down.defaultPrevented&&!result.click.defaultPrevented&&e.clicks[id]===1&&e.api.atDesk,id+' performs one action on the first click without camera movement');
}
e=setup();const retarget=pointerClick(e.editor,{clickTarget:e.document.body});check(retarget.click.defaultPrevented&&e.api.focused==='laptop','Camera-retargeted zoom click is consumed at document capture');
e=setup();pointerClick(e.$('saveBtn'),{pointerType:'touch',pointerId:7});check(e.clicks.saveBtn===1&&e.api.atDesk,'A desk button responds once to touch without zooming');
e=setup();pointerClick(e.$('ideFullscreen'));check(e.api.fullWindow,'Full workspace opens directly from the desk');
e.$('ideFullscreen').click();check(e.api.atDesk&&!e.api.fullWindow,'Full workspace restores the previous desk view');
e=setup();e.$('startBtn').fire('pointerdown',{pointerId:8});e.$('startBtn').fire('pointercancel',{pointerId:8});pointerClick(e.$('startBtn'),{pointerId:9});check(e.clicks.startBtn===1,'Cancelled gesture cannot swallow a later deliberate action');
e=setup();e.$('startBtn').fire('pointerdown');e.$('startBtn').focus();e.$('startBtn').click();check(e.clicks.startBtn===1,'Keyboard/assistive click is not swallowed by an unfinished pointer gesture');
e=setup();const touchKey=e.$('machineControls').querySelector('.touch-keys').children[0];let touchDown=0;touchKey.addEventListener('pointerdown',()=>touchDown++);pointerClick(e.$('flatScreen'),{pointerType:'touch'});check(touchDown===0&&e.api.focused==='machine','Initial screen zoom cannot press an emulator touch key');pointerClick(touchKey,{pointerType:'touch'});check(touchDown===1,'Focused screen touch key receives deliberate pointerdown');
check(e.$('machineControls').parentElement===e.room&&!e.$('machineControls').hidden&&!e.$('machineControls').inert,'Transport controls appear beside the physical computer without resizing its glass');
let captures=0;e.$('focusBtn').addEventListener('click',()=>captures++);pointerClick(e.$('flatScreen'));check(captures===1,'Second deliberate click on real glass routes to native keyboard capture');e.capture();pointerClick(e.$('flatScreen'));check(captures===1,'Repeated glass click never toggles captured keyboard off');
e.$('readableView').click();check(e.$('machineControls').parentElement===e.machine,'Explicit flat view keeps all controls inside accessible screen');
e.$('readableView').click();check(e.$('machineControls').parentElement===e.room,'Returning to 3D returns controls beside physical glass');
const toolsButton=e.$('machineControls').querySelector('.controls-toggle');toolsButton.click();check(e.$('machineControls').classList.contains('show-transport')&&toolsButton.attrs['aria-expanded']==='true','Short-height Tools toggle exposes transport actions without replacing the screen');toolsButton.click();check(!e.$('machineControls').classList.contains('show-transport')&&toolsButton.attrs['aria-expanded']==='false','Transport expansion can close repeatedly without affecting screen focus');
e.api.back();check(e.$('machineControls').hidden&&e.$('machineControls').inert,'Back removes transport deck without leaving hidden focus targets');
e=setup();e.api.focus('machine');e.$('status').textContent='Build failed: invalid instruction';e.api.refresh();check(e.$('machineControls').querySelector('.screen-status').textContent==='Build failed: invalid instruction','Actual build error is mirrored visibly on focused vintage screen');e.$('status').textContent='Save failed: storage is full';e.api.refresh();check(e.$('machineControls').querySelector('.screen-status').textContent==='Save failed: storage is full','Save failure is mirrored without depending on an emulator state transition');
e.$('readableView').click();check(e.document.body.classList.contains('readable-screens')&&e.$('readableView').attrs['aria-pressed']==='true','Explicit readable view removes camera-scaled text while preserving screen focus');e.$('readableView').click();check(!e.document.body.classList.contains('readable-screens')&&e.api.focused==='machine','Readable view can return to physical screen without changing session');
for(const [name,displayAspect] of [['DOS',640/400],['Game Boy',160/144],['NES',256/240],['C64',392/272],['Atari 2600',4/3],['Spectrum',320/240]]){
 const size=e.surfaceDimensions(800,displayAspect);
 const plane={width:1.2,height:1.2/displayAspect};
 check(Math.abs(plane.width/size.width-plane.height/size.height)<1e-12,name+' DOM projection has equal horizontal/vertical physical scale');
 for(const [w,h] of [[800,600],[300,110],[500,400]]){const fit=e.fitAspectBox(w,h,displayAspect);check(Math.abs(fit.width/fit.height-displayAspect)<1e-12&&fit.width<=w&&fit.height<=h,name+' framebuffer preserves display aspect in '+w+'×'+h+' available space');}
 e.machine.querySelector('.frame-window').clientWidth=300;e.machine.querySelector('.frame-window').clientHeight=110;
 e.$('flatScreen').style.aspectRatio=displayAspect+' / 1';e.api.refresh();check(Math.abs(parseFloat(e.$('flatScreen').style.width)/parseFloat(e.$('flatScreen').style.height)-displayAspect)<1e-12,name+' actual framebuffer styles retain display aspect');e.api.layout({laptop:quad,machine:quad,laptopAspect:16/10,machineAspect:displayAspect});
 check(Math.abs(parseFloat(e.machine.style.width)/parseFloat(e.machine.style.height)-displayAspect)<1e-12,name+' live plane metadata sets matching native DOM dimensions');
}
// Regression: the old .screen-panel>div rule added 9px padding-bottom.
// Fitting to padded clientHeight was then clamped by max-height:100% content height.
e=setup();const padded=e.machine.querySelector('.frame-window');padded.clientWidth=300;padded.clientHeight=110;
padded.computedStyle={width:'300px',height:'110px',boxSizing:'border-box',paddingBottom:'9px'};
for(const [name,aspect] of [['DOS',1.6],['Game Boy',160/144],['NES',256/240],['Atari',4/3],['Spectrum',320/240]]){
 e.$('flatScreen').style.aspectRatio=aspect+' / 1';e.api.refresh();
 const width=parseFloat(e.$('flatScreen').style.width),height=parseFloat(e.$('flatScreen').style.height);
 check(Math.abs(height-101)<1e-9&&Math.abs(width/height-aspect)<1e-12,name+' height-limited fitting subtracts inherited 9px padding before CSS clamping');
}
const fractional=e.contentBoxSize(302,112,{width:'304.5px',height:'114.5px',boxSizing:'border-box',paddingLeft:'5px',paddingRight:'5px',paddingTop:'2px',paddingBottom:'9px',borderLeftWidth:'1px',borderRightWidth:'1px',borderTopWidth:'1px',borderBottomWidth:'1px'});
check(fractional.width===292.5&&fractional.height===101.5,'Resolved content box subtracts padding and borders without rounding to integer client sizes');
const content=e.contentBoxSize(320,119,{width:'300px',height:'110px',boxSizing:'content-box',paddingLeft:'10px',paddingRight:'10px',paddingBottom:'9px'});
check(content.width===300&&content.height===110,'Content-box dimensions are not reduced a second time');
// DOS starts on a physical 640:400 CRT but can switch to a 720:400 VGA frame.
// Refitting is explicit: camera animation alone must not read layout each frame.
e=setup();const dynamic=e.machine.querySelector('.frame-window');dynamic.clientWidth=800;dynamic.clientHeight=500;
e.$('flatScreen').style.aspectRatio='640 / 400';e.api.refitFrame();
check(e.$('flatScreen').style.width==='800px'&&e.$('flatScreen').style.height==='500px','Initial DOS native framebuffer fits the physical CRT');
e.$('flatScreen').style.aspectRatio='720 / 400';e.api.refitFrame();
e.api.layout({laptop:quad,machine:quad,laptopAspect:2.50/1.52,machineAspect:640/400});
check(Math.abs(parseFloat(e.$('flatScreen').style.width)/parseFloat(e.$('flatScreen').style.height)-720/400)<1e-12,'VGA mode change immediately refits independent native display aspect');
check(e.machine.style.width==='800px'&&e.machine.style.height==='500px','Different native DOS aspect does not change physical-plane DOM aspect');

e=setup();e.api.focus('machine');e.api.disableScene();
check(e.document.body.classList.contains('flat-room')&&!e.document.body.classList.contains('scene-ready')&&e.api.focused==='machine','Runtime GPU failure restores visible selector and retains focused emulator screen in flat mode');
check(e.editor.value==='kept source','GPU loss never replaces editor source');
const sceneCalls=e.calls.length;e.$('editorOpen').click();
check(e.api.focused==='laptop'&&e.calls.length===sceneCalls,'Fallback native screen navigation no longer addresses disposed scene');
e.api.disableScene();check(e.api.focused==='laptop','Repeated fallback activation is safe');

// Narrow or short viewports retain the physical projection. Only the editor's
// internal layout reflows; matrix corners still map to the same glass.
for(const [w,h] of [[320,565],[390,844],[844,390],[900,500],[1440,900]]){
 e=setup();e.room.clientWidth=w;e.room.clientHeight=h;e.api.layout({laptop:quad,machine:quad,laptopAspect:2.5/1.52,machineAspect:1.6});
 e.api.focus('laptop');const width=parseFloat(e.laptop.style.width),height=parseFloat(e.laptop.style.height);
 check(width===e.editorSurfaceWidth(true,w,h,2.5/1.52)&&width>=320&&width<=1100,'Focused editor reflows inside plane at '+w+'×'+h);
 check(Math.abs(width/height-2.5/1.52)<1e-12&&e.laptop.style.transform.startsWith('matrix3d('),'Narrow editor retains physical aspect and native perspective at '+w+'×'+h);
 check(!e.document.body.classList.contains('readable-screens'),'Viewport alone never opts into detached readable mode');
 e.$('readableView').click();e.api.back();check(e.$('readableView').attrs['aria-pressed']==='false'&&!e.document.body.classList.contains('readable-screens'),'Back resets explicit flat mode before next screen gesture');
 e.api.focus('machine');check(e.machine.style.width==='800px'&&e.machine.style.height==='500px'&&e.$('machineControls').parentElement===e.room,'Focused emulator glass remains full-size independently from controls');
}
// Portrait desk keeps the IDE at the full 1100px projection. Focus restores the compact reflow.
const portraitPlane={laptop:quad,machine:quad,laptopAspect:2.5/1.52,machineAspect:1.6};
for(const [w,h] of [[390,844],[320,565]]){
 e=setup();e.room.clientWidth=w;e.room.clientHeight=h;e.api.layout(portraitPlane);
 check(parseFloat(e.laptop.style.width)===1100&&!e.laptop.classList.contains('compact-screen')&&e.laptop.style.transform.startsWith('matrix3d('),'Unfocused portrait desk projects the full 1100px IDE at '+w+'×'+h);
 e.api.focus('laptop');
 const focusedWidth=parseFloat(e.laptop.style.width);
 check(focusedWidth===e.editorSurfaceWidth(true,w,h,portraitPlane.laptopAspect)&&focusedWidth<1100,'Focused portrait editor reflows inside the glass at '+w+'×'+h);
 e.$('readableView').click();
 check(parseFloat(e.laptop.style.width)===focusedWidth,'Readable focused portrait keeps the compact editor width at '+w+'×'+h);
 e.api.back();
 check(parseFloat(e.laptop.style.width)===1100&&e.laptop.style.transform.startsWith('matrix3d('),'Portrait desk returns to the full 1100px projection after focus at '+w+'×'+h);
 e.api.focus('machine');
 check(parseFloat(e.laptop.style.width)===e.editorSurfaceWidth(true,w,h,portraitPlane.laptopAspect),'Focused emulator in portrait keeps the compact editor width at '+w+'×'+h);
 e.api.back();
}
// Landscape and desktop desk sizing is unchanged.
for(const [w,h] of [[1440,900],[844,390],[900,500]]){
 e=setup();e.room.clientWidth=w;e.room.clientHeight=h;e.api.layout(portraitPlane);
 check(parseFloat(e.laptop.style.width)===1100&&!e.laptop.classList.contains('compact-screen'),'Landscape desk keeps the 1100px IDE at '+w+'×'+h);
 e.api.focus('laptop');
 check(parseFloat(e.laptop.style.width)===e.editorSurfaceWidth(true,w,h,portraitPlane.laptopAspect),'Landscape focused editor sizing is unchanged at '+w+'×'+h);
 e.api.back();
 check(parseFloat(e.laptop.style.width)===1100,'Landscape returns to the 1100px desk projection at '+w+'×'+h);
}
e=setup();
check(e.laptopSurfaceWidth(null,false,390,844,2.5/1.52)===1100&&e.laptopSurfaceWidth(null,false,1440,900,2.5/1.52)===1100,'Sizing helper gives the unfocused desk the full IDE width in portrait and landscape');
check(e.laptopSurfaceWidth('machine',false,390,844,2.5/1.52)===e.editorSurfaceWidth(true,390,844,2.5/1.52),'Sizing helper keeps portrait compact width while the emulator is focused');
check(e.laptopSurfaceWidth('laptop',false,1440,900,2.5/1.52)===e.editorSurfaceWidth(true,1440,900,2.5/1.52),'Sizing helper keeps focused landscape editor sizing unchanged');
e=setup();
for(const invalid of [[],quad.slice(0,3),[...quad,quad[0]],quad.map(p=>({...p,z:-2})),quad.map(p=>({...p,z:NaN})),[quad[0],quad[3],quad[2],quad[1]],[quad[0],quad[2],quad[1],quad[3]],Array(4).fill(quad[0])])check(e.transform(invalid,800,500)===null,'Invalid/clipped/back-facing projection cannot create stray native hit targets');
for(const [w,h] of [[0,500],[800,0],[NaN,500],[800,Infinity]])check(e.transform(quad,w,h)===null,'Invalid surface dimensions are rejected');
// Every sampled interior point has the same rational perspective mapping,
// which the browser uses in reverse for native pointer selection.
const m=e.transform(quad,800,500).slice(9,-1).split(',').map(Number);
for(const [x,y] of [[400,250],[160,100],[720,400]]){
 const d=m[3]*x+m[7]*y+1,sx=(m[0]*x+m[4]*y+m[12])/d,sy=(m[1]*x+m[5]*y+m[13])/d;
 const a=m[0]-sx*m[3],b=m[4]-sx*m[7],c=sx-m[12],j=m[1]-sy*m[3],k=m[5]-sy*m[7],l=sy-m[13],det=a*k-b*j;
 check(Math.abs((c*k-b*l)/det-x)<1e-8&&Math.abs((a*l-c*j)/det-y)<1e-8,'Perspective map round-trips an interior native hit point');
}

// Two-machine lab: opens the existing immutable World sample, never runs it, never touches source.
const runLabTimers=env=>{for(let guard=0;env.timers.size&&guard<200;guard++){const [id,timer]=env.timers.entries().next().value;env.timers.delete(id);timer.fn();}};
const baseTimers=setup(true,{lab:true}).timers.size;
const openLab=env=>{const last=[...env.timers.entries()].at(-1);env.timers.delete(last[0]);last[1].fn();};
const compare={lab:true,search:'?lesson=compare'};
e=setup(true,{lab:true});
check(!e.$('twoMachineLab')&&e.timers.size===baseTimers,'The room has no lab button and nothing is scheduled without ?lesson=compare');
e=setup(true,compare);
check(e.timers.size===baseTimers+1&&e.$('twoMachineLabStatus')&&e.$('roomStartLearning'),'?lesson=compare schedules exactly one deferred open, with a status node and a return target present');
openLab(e);
{
 const p=e.labParts;
 check(e.api.fullWindow&&p.counts.toggle===1&&!p.panel.hidden,'Deep link opens the Create panel in the full workspace');
 check(p.mode.value==='world'&&!p.details.hidden&&p.details.open,'Deep link selects World and reveals the sample');
 check(p.first.value==='dos'&&p.second.value==='gameboy'&&p.guess.value==='none','Sample shows explicit DOS and Game Boy defaults and no prediction');
 check(p.counts.run===0&&e.editor.value==='kept source','Deep link never runs the sample or changes source');
 check(e.document.activeElement===p.first,'Keyboard focus lands on the first sample control, not on Run');
 const ready='Choose a prediction, then run the sample. Your workspace stays unchanged.';
 check(p.status.textContent===ready&&e.$('status').textContent===ready&&!p.status.hidden,'Status is the brief invariant readiness line');
 check(!/Nothing has run|DOS|Game Boy|has run/.test(p.status.textContent+e.$('status').textContent),'Readiness status makes no nothing-ran claim and no provisional pair claim');
 p.first.value='nes';p.second.value='c64';
 check(!/DOS|Game Boy|Nothing has run/.test(p.status.textContent),'Readiness status stays true after the user changes the pair');
 e.api.back();
 check(e.document.activeElement===e.$('roomStartLearning')&&e.document.activeElement.isConnected,'Leaving the workspace returns focus to the still-present Learn button, not a removed lab button');
}
// A visible result and the user's own sample choices are kept.
e=setup(true,compare);{
 const p=e.labParts;p.first.value='nes';p.second.value='c64';p.result.hidden=false;openLab(e);
 check(p.first.value==='nes'&&p.second.value==='c64'&&p.counts.input===0,'Deep link does not reset a visible sample result or selection');
 check(!/DOS|Game Boy|Nothing has run/.test(p.status.textContent)&&/kept/.test(p.status.textContent),'Status does not claim DOS/Game Boy or that nothing ran when a result is kept');
}
// Already-opened sample with the user's own targets but no result yet, and an ongoing run.
for(const [name,prepare] of [
 ['opened sample',p=>{p.mode.value='world';p.details.hidden=false;p.details.open=true;}],
 ['World mode already chosen',p=>{p.mode.value='world';}],
 ['ongoing run',p=>{const extra=e.document.createElement('button');extra.textContent='Cancel';p.sample.append(extra);}],
]){
 e=setup(true,compare);const p=e.labParts;p.first.value='nes';p.second.value='c64';prepare(p);openLab(e);
 check(p.first.value==='nes'&&p.second.value==='c64'&&p.counts.input===0&&p.counts.run===0,'Deep link keeps the user\'s own targets for an '+name);
 check(!/DOS|Game Boy|Nothing has run/.test(p.status.textContent)&&!p.status.hidden,'Status makes no DOS/Game Boy or nothing-ran claim for an '+name);
}
// Ordinary Foundry use never receives the lab defaults, with or without World mode.
e=setup(true,{lab:true});{
 const p=e.labParts;
 check(p.first.value==='c64'&&p.second.value==='nes'&&e.timers.size===baseTimers,'Ordinary Foundry sample defaults are unchanged without the lab');
 p.toggle.click();p.mode.value='world';p.mode.fire('change');
 check(!p.details.hidden&&p.first.value==='c64'&&p.second.value==='nes'&&p.counts.input===0&&e.timers.size===baseTimers,'Choosing World normally does not apply lab defaults or schedule work');
}
// Leaving the full workspace while the lab polls cancels every pending effect.
for(const [name,leave] of [
 ['restore button',env=>env.$('ideFullscreen').click()],
 ['setFullWindow(false)',env=>env.api.setFullWindow(false)],
 ['close editor',env=>env.$('closeEditor').click()],
 ['Escape',env=>env.editor.fire('keydown',{code:'Escape'})],
 ['machine focus',env=>env.api.focus('machine')],
]){
 e=setup(true,{...compare,lab:true});const p=e.labParts,late=p.sample;p.details.removeChild(late);openLab(e);
 check(e.timers.size===baseTimers+1&&/Opening/.test(p.status.textContent),'Lab polls while the World view is missing ('+name+')');
 leave(e);const after=e.document.activeElement;
 check(!e.api.fullWindow&&e.timers.size===baseTimers,'Leaving by '+name+' clears the pending lab timer');
 check(p.status.hidden&&p.status.textContent==='','Leaving by '+name+' removes the stale opening announcement');
 p.details.append(late);runLabTimers(e);
 check(p.mode.value==='sprite'&&p.first.value==='c64'&&p.second.value==='nes'&&p.counts.toggle===1&&p.counts.run===0&&e.document.activeElement===after&&p.status.textContent==='','Leaving by '+name+' prevents later mode, selector, focus or status changes');
}
// Leaving just before the timeout also suppresses the not-ready message.
e=setup(true,compare);{
 const p=e.labParts;p.details.removeChild(p.sample);openLab(e);
 for(let i=0;i<10;i++){const [id,t]=e.timers.entries().next().value;e.timers.delete(id);t.fn();}
 e.api.setFullWindow(false);runLabTimers(e);
 check(!/not ready/.test(p.status.textContent)&&e.timers.size===baseTimers,'Exit before timeout cannot announce that the lab is not ready');
}
// The deep link fires once per load: after cancelling, nothing restarts the lab.
e=setup(true,compare);{
 const p=e.labParts,late=p.sample;p.details.removeChild(late);openLab(e);e.api.setFullWindow(false);p.details.append(late);runLabTimers(e);
 check(p.mode.value==='sprite'&&p.first.value==='c64'&&p.second.value==='nes'&&e.timers.size===baseTimers,'A cancelled deep-link visit is not restarted by anything else');
}
// The World view may load late. The deep link waits briefly, then reports honestly.
e=setup(true,compare);{
 const p=e.labParts,late=p.sample;p.details.removeChild(late);openLab(e);
 check(e.timers.size===baseTimers+1&&p.mode.value==='sprite'&&/Opening/.test(p.status.textContent),'Deep link waits for the lazily built World view without changing mode early');
 p.details.append(late);runLabTimers(e);
 check(p.mode.value==='world'&&p.first.value==='dos'&&p.second.value==='gameboy'&&p.counts.run===0,'Late World view gets the same defaults and is still not run');
}
// A later actual build or emulator status is never overwritten by the readiness line.
e=setup(true,compare);{
 const p=e.labParts,late=p.sample;p.details.removeChild(late);openLab(e);
 e.$('status').textContent='Build failed: invalid instruction';p.details.append(late);runLabTimers(e);
 check(e.$('status').textContent==='Build failed: invalid instruction'&&/Choose a prediction/.test(p.status.textContent),'Readiness line does not override a newer actual IDE status');
}
e=setup(true,compare);{
 const p=e.labParts;p.details.removeChild(p.sample);openLab(e);runLabTimers(e);
 check(/not ready yet/.test(p.status.textContent)&&p.counts.run===0,'Unavailable lab stops waiting and reports where to find the sample');
}
e=setup(true,{lab:true,search:'?lesson=compare'});
check(e.timers.size===baseTimers+1&&e.labParts.counts.toggle===0,'?lesson=compare schedules the lab without an immediate side effect');
runLabTimers(e);
check(e.labParts.mode.value==='world'&&e.labParts.first.value==='dos'&&e.labParts.second.value==='gameboy'&&e.labParts.counts.run===0&&e.editor.value==='kept source','?lesson=compare opens the same lab without autorun or source changes');
e=setup(true,{lab:true,search:'?lesson=trace'});
check(e.timers.size===baseTimers&&e.labParts.counts.toggle===0,'?lesson=trace does not open the two-machine lab');
runLabTimers(e);
check(e.labParts.mode.value==='sprite'&&e.labParts.counts.toggle===0&&!e.api.fullWindow&&e.editor.value==='kept source','?lesson=trace stays negative after timers run and preserves source');
e=setup(false,compare);runLabTimers(e);
check(e.labParts.mode.value==='world'&&e.api.fullWindow&&e.labParts.counts.run===0,'Flat WebGL fallback opens the same lab through the deep link');
{
 const html=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../src/room.css'),'utf8'),immersive=fs.readFileSync(path.join(__dirname,'../src/room-immersive.css'),'utf8');
 check(!/id="twoMachineLab"/.test(html)&&!/Try the two-machine lab/.test(html)&&!/twoMachineLabNote/.test(html)&&!/two-machine-lab-cta/.test(html),'Plain room markup has no two-machine lab button, label or note');
 check(!/two-machine-lab-cta/.test(css+immersive),'No stale lab CTA styles remain in any layout, including the flat fallback');
 check(/id="twoMachineLabStatus"[^>]*role="status"/.test(html)&&/id="signalLessonCta"/.test(html)&&/id="roomStartLearning"/.test(html),'Status, trace CTA and the Learn return target remain');
 check(/\.two-machine-lab-sr\{position:absolute;width:1px;height:1px;[^}]*clip:rect\(0 0 0 0\)/.test(css),'Lab status stays visually hidden');
 check(/\.scene-surface\.is-projected\{min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important/.test(immersive),'Projected planes cannot be shrunk or stretched by stylesheet min/max limits');
 const view=fs.readFileSync(path.join(__dirname,'../src/world-replay-view.mjs'),'utf8');
 check(/\[sampleA\.value,sampleB\.value\]=DEFAULT_PAIR_TARGETS/.test(view)&&!/\['dos','gameboy'\]/.test(view),'Replay sample keeps the established DEFAULT_PAIR_TARGETS; DOS/Game Boy defaults belong to the explicit lab visit only');
}
// Geometry: the homography always maps the exact inline size, never a differently shaped rendered box.
for(const [w,h] of [[320,640],[390,844]]){
 e=setup();e.room.clientWidth=w;e.room.clientHeight=h;
 Object.defineProperty(e.laptop,'offsetWidth',{get:()=>w,configurable:true});Object.defineProperty(e.laptop,'offsetHeight',{get:()=>Math.round(w/1.64),configurable:true});
 e.api.layout({laptop:quad,machine:quad});
 check(e.laptop.style.width==='1100px'&&e.laptop.style.transform===e.transform(quad,1100,parseFloat(e.laptop.style.height)),'Portrait desk maps the full 1100px plane even if a narrower box were rendered at '+w+'×'+h);
}

console.log(`Interactive screens: ${assertions} DOM and projection assertions passed. No browser/GPU claim.`);

// Real room callback + Library controller + filter disclosure + surface focus.
// Catalog is empty; geometry models the production narrow-container CSS hiding
// the original filter grid until the real disclosure moves its search label.
for(const sceneEnabled of [true,false]){
 e=setup(sceneEnabled);
 const add=(tag,id,parent,cls='')=>{const node=e.document.createElement(tag);node.id=id;node.className=cls;parent.append(node);return node;};
 const kiro=add('textarea','kiroInstruction',e.laptop);e.laptop.classList.add('kiro-open');
 const panel=add('section','gameLibraryPanel',e.laptop);panel.hidden=true;panel.clientWidth=460;
 const body=add('div','',panel,'library-body'),grid=add('div','',body,'library-filters');
 for(const id of ['librarySearch','libraryMachine','libraryKind','libraryOriginFilter']){const label=add('label','',grid);add(id==='librarySearch'?'input':'select',id,label).value=id==='librarySearch'?'':'all';}
 const search=e.$('librarySearch');search.getClientRects=()=>panel.hidden||(panel.clientWidth<=640&&grid.contains(search))?[]:[{}];
 for(const id of ['libraryOpen','libraryClose','libraryCopy','libraryRemixStart'])add('button',id,id==='libraryOpen'?e.laptop:panel);
 const controller=e.library();
 for(const width of [460,800,460]){
  panel.clientWidth=width;e.editor.focus();const focuses=[];const listener=event=>focuses.push(event.target.id);e.laptop.addEventListener('focusin',listener);
  controller.setOpen(true);
  check(e.document.activeElement===search&&search.getClientRects().length===1,'Real Library disclosure prepares visible search at width '+width);
  check(!focuses.includes('kiroInstruction'),'Real Library open lifecycle never transiently focuses Kiro at width '+width+', scene='+sceneEnabled);
  controller.setOpen(false,{restoreFocus:false});
  check(grid.contains(search),'Closing Library restores its original search node for the next open');
 }
}
// Opening Library must not transiently promote an unrelated visible Kiro window.
for(const sceneEnabled of [true,false]){
 e=setup(sceneEnabled);
 const kiro=e.document.createElement('textarea');kiro.id='kiroInstruction';e.laptop.append(kiro);e.laptop.classList.add('kiro-open');
 const panel=e.document.createElement('section');panel.id='gameLibraryPanel';e.laptop.append(panel);
 const search=e.document.createElement('input');search.id='librarySearch';panel.append(search);
 const focused=[];e.laptop.addEventListener('focusin',event=>focused.push(event.target.id));
 e.api.focus('laptop',false,false,search);search.focus();
 check(focused.every(id=>id==='librarySearch')&&focused.length>0,'Library explicit focus never promotes Kiro during surface activation, scene='+sceneEnabled);
 check(e.document.activeElement===search&&e.api.focused==='laptop','Library retains search focus and laptop activation');
 for(const unavailable of ['hidden','inert','geometry']){
  e.editor.focus();const before=focused.length;
  panel.hidden=unavailable==='hidden';panel.inert=unavailable==='inert';search.getClientRects=()=>unavailable==='geometry'?[]:[{}];
  e.api.focus('laptop',false,false,search);
  check(e.document.activeElement===e.editor&&focused.length===before,'Owned '+unavailable+' target activates surface without focusing hidden field or unrelated Kiro');
 }
 panel.hidden=false;panel.inert=false;search.getClientRects=()=>[{}];search.focus();
 check(e.document.activeElement===search,'Caller completes the prepared target focus synchronously');
 search.isConnected=false;e.api.focus('laptop',false,false,search);
 check(e.document.activeElement===kiro,'Disconnected requested target uses the default focus policy');search.isConnected=true;
 e.api.focus('laptop',false,false,e.$('flatScreen'));
 check(e.document.activeElement===kiro,'A requested control outside the laptop cannot capture laptop focus');
}
e=setup();const kiroInput=e.document.createElement('textarea');kiroInput.id='kiroInstruction';e.laptop.append(kiroInput);e.laptop.classList.add('kiro-open');e.api.focus('laptop');check(e.document.activeElement===kiroInput,'Focused modern screen targets the visible Kiro input rather than hidden source');e.laptop.classList.remove('kiro-open');e.api.focus('laptop');check(e.document.activeElement===e.editor,'Code tab restores the visible source focus');
console.log(`Final room surface assertions including Kiro focus: ${assertions}.`);

e=setup();e.document.body.dataset.activeMachine='gameboy';e.api.focus('machine');
check(e.document.body.classList.contains('physical-gameboy')&&!e.$('gameboyTools').hidden,'Focused 3D Game Boy uses physical controls and reveals native tools shortcut');
e.$('gameboyTools').click();check(e.$('machineControls').classList.contains('show-gameboy-tools')&&e.$('gameboyTools').attrs['aria-expanded']==='true','Tools shortcut explicitly reveals native keyboard/build/touch fallback');
e.$('gameboyTools').click();check(!e.$('machineControls').classList.contains('show-gameboy-tools'),'Tools shortcut can close fallback without changing screen focus');
e.$('machineControls').fire('focusin');check(e.$('gameboyTools').attrs['aria-expanded']==='true','Keyboard focus reveal updates tools disclosure state');
e.$('machineControls').fire('focusout',{relatedTarget:e.$('gameboyTools')});check(e.$('gameboyTools').attrs['aria-expanded']==='false','Leaving keyboard fallback restores closed tools disclosure state');
e.$('readableView').click();check(!e.document.body.classList.contains('physical-gameboy')&&e.$('gameboyTools').hidden&&e.calls.some(c=>c[0]==='physical'&&c[1]===false),'Readable view restores native controls and disables underlying physical input');
e.$('readableView').click();e.api.back();check(e.$('gameboyTools').hidden&&!e.document.body.classList.contains('physical-gameboy'),'Returning to room removes physical-control presentation');
e.api.focus('machine');e.api.disableScene();check(!e.document.body.classList.contains('physical-gameboy'),'WebGL failure preserves native Game Boy control fallback');
console.log(`Final surface assertions with Game Boy fallback: ${assertions}.`);

e=setup();
for(const id of ['ideNoEditors','ideReopenFile','kiroInstruction','creationAction','ideFindText','ideEntryFile','projectName','ideSecondarySource']){const control=e.document.createElement('button');control.id=id;e.laptop.append(control);}e.$('ideNoEditors').hidden=true;
e.laptop.classList.add('ide-compact','secondary-active');e.api.focus('laptop');check(e.document.activeElement===e.$('ideSecondarySource'),'Returning to compact split workbench focuses visible secondary source');
e.api.back();e.laptop.classList.add('files-peek','search-open');e.api.focus('laptop');check(e.document.activeElement===e.$('ideFindText'),'Returning to compact Search focuses visible search input, never hidden project name');
e.api.back();e.laptop.classList.remove('search-open');e.laptop.classList.add('run-open');e.api.focus('laptop');check(e.document.activeElement===e.$('ideEntryFile'),'Returning to compact Run focuses visible build entry control');
e.api.back();e.laptop.classList.remove('run-open');e.laptop.classList.remove('files-peek');e.$('ideNoEditors').hidden=false;e.laptop.classList.add('kiro-open');e.api.focus('laptop');check(e.document.activeElement===e.$('kiroInstruction'),'Visible Kiro has focus priority over empty primary editor');
e.api.back();e.laptop.classList.remove('kiro-open');e.laptop.classList.remove('secondary-active');e.api.focus('laptop');check(e.document.activeElement===e.$('ideReopenFile'),'Empty editor returns to the visible reopen control');
console.log(`Final surface assertions with workspace focus: ${assertions}.`);

e=setup();e.document.body.dataset.activeMachine='nes';e.$('physicalOpen').click();
check(e.api.focused==='machine'&&e.calls.some(c=>c[0]==='focus'&&c[1]==='controls')&&e.$('physicalOpen').attrs['aria-pressed']==='true','Native physical-controls shortcut selects close-up without building or changing machines');
check(e.document.body.classList.contains('physical-hardware')&&!e.$('gameboyTools').hidden,'Non-handheld close-up provides same native tools fallback');
e.api.layout({laptop:quad,machine:quad,nativeControls:[{code:'KeyZ',label:'A'},{code:'KeyX',label:'B'}]});
const physicalButtons=e.$('machineControls').querySelector('.physical-key-grid').children;
physicalButtons[0].fire('pointerdown',{pointerId:50});physicalButtons[1].fire('pointerdown',{pointerId:51,isPrimary:false});
check(e.keyCalls.length===2&&e.keyCalls.every(c=>c[1])&&e.keyCalls[0][2]!==e.keyCalls[1][2],'Native A and B hold independently with unique ownership');
physicalButtons[0].fire('pointercancel',{pointerId:50});check(e.keyCalls.at(-1)[0]==='KeyZ'&&!e.keyCalls.at(-1)[1]&&physicalButtons[1].attrs['aria-pressed']==='true','Native cancellation releases only that button');
e.api.releaseControls();check(e.keyCalls.at(-1)[0]==='KeyX'&&!e.keyCalls.at(-1)[1],'Runtime release clears remaining native button');
physicalButtons[0].fire('keydown',{key:' ',repeat:false});physicalButtons[0].fire('keydown',{key:' ',repeat:true});
check(e.keyCalls.at(-1)[0]==='KeyZ'&&e.keyCalls.at(-1)[1],'Native key equivalents accept keyboard hold without repeat presses');
physicalButtons[0].fire('blur');check(!e.keyCalls.at(-1)[1],'Native button blur releases keyboard hold');
const beforeAssistive=e.keyCalls.length;physicalButtons[1].click();check(e.keyCalls.length===beforeAssistive&&e.tapCalls.at(-1).code==='KeyX'&&physicalButtons[1].attrs['aria-pressed']==='true','Assistive activation delegates to shared native delivery instead of a zero-frame down/up');e.tapCalls.at(-1).onState(false);check(physicalButtons[1].attrs['aria-pressed']==='false','Completed shared native tap clears the accessible pressed state');
e.$('focusBtn').disabled=true;e.api.refresh();check(physicalButtons.every(b=>b.disabled),'Paused/stopped session disables native equivalents');
e.$('focusBtn').disabled=false;e.api.refresh();physicalButtons[0].fire('pointerdown',{pointerId:70});e.window.fire('blur');check(!e.keyCalls.at(-1)[1],'Window blur releases native physical-key fallback');
physicalButtons[0].fire('pointerdown',{pointerId:71});e.window.fire('resize');check(!e.keyCalls.at(-1)[1],'Resize releases native held input before repositioning controls');
e.$('readableView').click();check(e.$('physicalOpen').hidden&&!e.document.body.classList.contains('physical-hardware')&&e.$('machineControls').querySelector('.physical-key-grid').children.length===2,'Readable view keeps larger native keys without hidden physical hit targets');
e.$('readableView').click();e.api.disableScene();check(e.$('physicalOpen').hidden&&e.document.body.classList.contains('flat-room'),'WebGL loss removes unavailable physical shortcut while retaining native keys');
console.log(`Complete physical control surface assertions: ${assertions}.`);

// Full-window mode keeps the exact editor and session. It is not browser API
// fullscreen and does not change the physical machine's dimensions or matrix.
e=setup();pointerClick(e.$('ideFullscreen'));
check(e.api.focused==='laptop'&&e.api.fullWindow,'The first Full Workspace click opens the existing editor');
e=setup();e.room.clientWidth=390;e.room.clientHeight=844;
e.api.layout({laptop:quad,machine:quad,laptopAspect:2.5/1.52,machineAspect:1.6});e.api.focus('laptop');
const physicalWidth=e.laptop.style.width,physicalHeight=e.laptop.style.height,physicalTransform=e.laptop.style.transform;
const machineBefore={...e.machine.style},icon=e.$('fullscreenIcon');
e.editor.selectionStart=3;e.editor.selectionEnd=10;e.editor.scrollTop=230;
check(!e.api.fullWindow&&e.$('ideFullscreen').attrs['aria-pressed']==='false'&&e.$('ideFullscreen').attrs['aria-label']==='Full workspace','Full-window toggle begins with an honest accessible label');
e.capture();const releasesBeforeFullWindow=e.releases;e.$('ideFullscreen').click();
check(e.api.fullWindow&&e.document.body.classList.contains('ide-full-window')&&e.api.focused==='laptop','Toolbar Full window enters explicit editor mode');
check(e.releases>releasesBeforeFullWindow&&e.document.activeElement===e.editor,'Entering full window releases emulator input and focuses the existing editor');
check(e.laptop.style.width===''&&e.laptop.style.height===''&&e.laptop.style.transform==='none'&&!e.laptop.classList.contains('is-projected')&&!e.laptop.classList.contains('projection-missing')&&!e.laptop.classList.contains('compact-screen'),'Full window removes projection dimensions and classes instead of resizing physical glass');
check(JSON.stringify(e.machine.style)===JSON.stringify(machineBefore),'Opening full window does not resize or transform the vintage screen');
check(e.$('source')===e.editor&&e.editor.value==='kept source'&&e.editor.selectionStart===3&&e.editor.selectionEnd===10&&e.editor.scrollTop===230,'Full window preserves source element, text, selection and scroll');
check(e.$('ideFullscreen').attrs['aria-pressed']==='true'&&e.$('ideFullscreen').attrs['aria-label']==='Restore monitor'&&e.$('ideFullscreen').attrs.title==='Restore monitor'&&e.$('ideFullscreenLabel').textContent==='Restore monitor'&&e.$('fullscreenIcon')===icon,'Full-window label and pressed state update without replacing the icon');
const releasesDuringFullWindow=e.releases;e.api.setFullWindow(true);check(e.api.fullWindow&&e.releases===releasesDuringFullWindow,'Repeated setFullWindow(true) is idempotent');
const newestQuad=quad.map(point=>({...point,x:point.x+17,y:point.y+25}));
e.api.layout({laptop:newestQuad,machine:quad,laptopAspect:2.5/1.52,machineAspect:1.6});
e.room.clientWidth=844;e.room.clientHeight=390;e.window.fire('resize');
check(e.laptop.style.width===''&&e.laptop.style.height===''&&e.laptop.style.transform==='none'&&!e.laptop.classList.contains('is-projected'),'Camera updates and viewport resize cannot reapply laptop projection in full window');
check(JSON.stringify(e.machine.style)===JSON.stringify(machineBefore),'Full-window camera and resize updates retain machine plane aspect and geometry');
e.$('ideFullscreen').click();
check(!e.api.fullWindow&&!e.document.body.classList.contains('ide-full-window')&&e.api.focused==='laptop'&&e.document.activeElement===e.editor,'Exit full window keeps editor focus rather than returning to room');
const resumedWidth=parseFloat(e.laptop.style.width),resumedHeight=parseFloat(e.laptop.style.height);
check(e.laptop.style.transform===e.transform(newestQuad,resumedWidth,resumedHeight)&&e.laptop.classList.contains('is-projected'),'Exit restores the latest physical projection rather than a stale entry matrix');
check(resumedWidth===e.editorSurfaceWidth(true,844,390,2.5/1.52)&&Math.abs(resumedWidth/resumedHeight-2.5/1.52)<1e-12,'Exit recomputes physical editor size for the current viewport');
e.room.clientWidth=390;e.room.clientHeight=844;e.api.layout({laptop:quad,machine:quad,laptopAspect:2.5/1.52,machineAspect:1.6});
for(let cycle=0;cycle<3;cycle++){e.api.setFullWindow(true);e.api.setFullWindow(false);}
check(e.laptop.style.width===physicalWidth&&e.laptop.style.height===physicalHeight&&e.laptop.style.transform===physicalTransform&&e.editor.scrollTop===230,'Repeated full-window transitions resume exact original projection and preserve editor scroll');

e.api.setFullWindow(true);e.api.layout({laptop:null,machine:quad,machineAspect:1.6});
check(e.laptop.style.transform==='none'&&!e.laptop.classList.contains('projection-missing'),'Clipped laptop projection cannot hide an active full-window editor');
e.api.setFullWindow(false);check(e.laptop.classList.contains('projection-missing')&&e.laptop.style.transform==='scale(0)','Leaving full window restores normal clipped-plane hit-target protection');
e.api.setFullWindow(true);check(!e.laptop.classList.contains('projection-missing')&&e.laptop.style.transform==='none','Reentering full window safely recovers from a missing physical projection');

// Escape is ordered: consumed editor overlays/dialogs, then full window, room.
let overlayOpen=true;e.editor.addEventListener('keydown',event=>{if(event.code==='Escape'&&overlayOpen){overlayOpen=false;event.preventDefault();}});
e.editor.fire('keydown',{code:'Escape'});check(!overlayOpen&&e.api.fullWindow,'Editor overlay consumes Escape before full-window mode');
const modal=e.document.createElement('dialog');modal.open=true;e.document.body.append(modal);
e.editor.fire('keydown',{code:'Escape'});check(e.api.fullWindow,'An open native dialog reserves Escape without exiting full window');
modal.open=false;e.editor.fire('keydown',{code:'Escape'});check(!e.api.fullWindow&&e.api.focused==='laptop','First unconsumed Escape exits full window and keeps laptop open');
e.editor.fire('keydown',{code:'Escape'});check(e.api.focused===null,'Next unconsumed Escape returns from the laptop to the room');

e=setup();e.api.layout({laptop:quad,machine:quad,machineAspect:1.6});e.api.setFullWindow(true);e.api.focus('machine');
check(!e.api.fullWindow&&!e.document.body.classList.contains('ide-full-window')&&e.api.focused==='machine'&&e.document.activeElement===e.$('flatScreen'),'Navigating directly to the vintage computer exits full window and focuses its real canvas');
check(e.machine.style.width==='800px'&&e.machine.style.height==='500px'&&e.laptop.style.transform.startsWith('matrix3d('),'Switching from full window restores normal physical surface geometry');
e.api.focus('laptop');check(!e.api.fullWindow,'Reopening the laptop after a machine visit does not unexpectedly reopen full window');
e.api.setFullWindow(true);e.$('closeEditor').click();check(!e.api.fullWindow&&e.api.focused===null&&e.$('ideFullscreen').attrs['aria-pressed']==='false','Close editor resets full window and its toggle state');
e.api.setFullWindow(true);e.$('viewBtn').click();check(!e.api.fullWindow&&e.api.focused===null&&e.calls.some(c=>c[0]==='overview'&&c[1]===true),'Overview navigation clears full-window mode before returning to room');

e=setup();const secondary=e.document.createElement('textarea');secondary.id='ideSecondarySource';secondary.value='second native file';secondary.selectionStart=2;secondary.selectionEnd=8;secondary.scrollTop=45;e.laptop.append(secondary);e.laptop.classList.add('secondary-active');e.api.focus('laptop');e.api.setFullWindow(true);
check(e.document.activeElement===secondary&&secondary.value==='second native file'&&secondary.selectionStart===2&&secondary.selectionEnd===8&&secondary.scrollTop===45,'Full window focuses the existing active split pane without replacing its text or selection');
e.api.setFullWindow(false);check(e.document.activeElement===secondary&&secondary.scrollTop===45,'Exiting full window keeps the active split pane and scroll');
const support=e.document.createElement('textarea');support.id='kiroInstruction';e.laptop.append(support);e.laptop.classList.add('kiro-open');support.focus();e.api.setFullWindow(true);
check(e.document.activeElement===support,'Full window respects visible Kiro focus instead of a hidden editor');

for(const [pane,id,tag] of [['search-open','ideReplaceText','input'],['run-open','ideEntryFile','select']]){
 e=setup();const field=e.document.createElement(tag);field.id=id;field.value='unchanged context';field.selectionStart=2;field.selectionEnd=6;e.laptop.append(field);
 if(pane==='search-open'){const find=e.document.createElement('input');find.id='ideFindText';e.laptop.append(find);}
 e.api.focus('laptop');e.editor.selectionStart=5;e.editor.selectionEnd=9;e.laptop.classList.add(pane);field.focus();
 e.$('ideFullscreen').focus();e.$('ideFullscreen').click();check(e.document.activeElement===field&&e.api.fullWindow,`Entering full window preserves the active ${pane} field after toolbar focus`);
 e.$('ideFullscreen').focus();e.$('ideFullscreen').click();check(e.document.activeElement===field&&!e.api.fullWindow&&field.value==='unchanged context'&&field.selectionStart===2&&field.selectionEnd===6&&e.editor.selectionStart===5&&e.editor.selectionEnd===9,`Exiting full window preserves ${pane} context and both native selections`);
}
e=setup();e.api.focus('laptop');const stale=e.document.createElement('input');stale.id='staleField';e.laptop.append(stale);stale.focus();stale.hidden=true;e.$('ideFullscreen').click();
check(e.document.activeElement===e.editor,'A hidden remembered field cannot steal full-window focus from the visible editor');
for(const [pane,id] of [['search-open','ideFindText'],['run-open','ideEntryFile']]){
 e=setup();const field=e.document.createElement('input');field.id=id;e.laptop.append(field);e.laptop.classList.add(pane);e.api.focus('laptop');
 check(e.document.activeElement===field,`Wide ${pane} remains a focus destination without compact files-peek`);
 e.laptop.classList.add('ide-compact');e.api.focus('laptop');check(e.document.activeElement===e.editor,`Compact hidden ${pane} does not steal focus from source`);
 e.laptop.classList.add('files-peek');e.api.focus('laptop');check(e.document.activeElement===field,`Compact visible ${pane} receives focus when its sidebar is open`);
}

e=setup();e.api.layout({laptop:quad,machine:quad,nativeControls:[{code:'KeyZ',label:'A'}]});e.api.focus('machine');
const heldNative=e.$('machineControls').querySelector('.physical-key-grid').children[0];heldNative.fire('pointerdown',{pointerId:90});e.api.setFullWindow(true);
check(e.keyCalls.at(-1)[0]==='KeyZ'&&!e.keyCalls.at(-1)[1]&&heldNative.attrs['aria-pressed']==='false','Opening full window releases native emulator-button holds as well as keyboard capture');
check(e.$('machineControls').hidden&&e.$('machineControls').inert,'Full-window editor does not leave invisible machine controls interactive');

e=setup(false);e.api.setFullWindow(true);e.window.fire('resize');
check(e.api.fullWindow&&e.document.body.classList.contains('flat-room')&&e.laptop.style.transform==='none'&&e.document.activeElement===e.editor,'Full window is available in the WebGL fallback without a projection frame');
e.api.setFullWindow(false);check(!e.api.fullWindow&&e.laptop.style.width===''&&e.laptop.style.height===''&&e.laptop.style.transform===''&&e.api.focused==='laptop','Exiting full window without a scene restores clean fallback dimensions');
e=setup();e.api.layout({laptop:quad,machine:quad});e.api.setFullWindow(true);e.api.disableScene();e.api.disableScene();
check(e.api.fullWindow&&e.document.body.classList.contains('flat-room')&&e.document.activeElement===e.editor&&e.editor.value==='kept source','Runtime GPU loss retains full-window editor and source through repeated fallback activation');
e.api.setFullWindow(false);check(e.laptop.style.transform===''&&!e.laptop.classList.contains('is-projected'),'Exit after GPU loss removes disposed-scene projection rather than restoring its transform');
e=setup(true,{fullWindowButton:false});e.api.setFullWindow(true);e.api.back();check(!e.api.fullWindow&&e.api.focused===null,'Optional full-window control absence does not break legacy surface fixtures');

e=setup(true,{roomControls:true});e.$('roomControlsDialog').open=false;e.api.focus('laptop');e.api.setFullWindow(true);e.api.back();
check(e.document.activeElement===e.$('roomControlsOpen'),'Back restores the visible Room controls trigger when the editor opener is inside a closed dialog');
e.api.focus('machine');e.api.back();check(e.document.activeElement===e.$('roomControlsOpen'),'Machine back also avoids its connected but hidden modal opener');
e.$('roomControlsDialog').open=true;e.api.focus('laptop');e.api.back();check(e.document.activeElement===e.$('editorOpen'),'A genuinely open controls dialog retains its original reachable opener');
e=setup(true,{roomControls:true});e.$('roomControlsDialog').open=true;e.$('editorOpen').hidden=true;e.api.focus('laptop');e.api.back();check(e.document.activeElement===e.$('roomControlsOpen'),'Hidden opener falls back to the room trigger even if its ancestor dialog is open');
e=setup(true,{roomControls:true});e.document.body.dataset.activeMachine='gameboy';e.api.focus('machine');e.$('gameboyTools').click();
check(e.document.activeElement===e.$('focusBtn')&&e.$('machineControls').classList.contains('show-gameboy-tools'),'Opening machine tools moves focus out of the closed controls dialog to a revealed native button');
e.$('gameboyTools').click();check(e.document.activeElement===e.$('roomControlsOpen')&&!e.$('machineControls').classList.contains('show-gameboy-tools'),'Closing machine tools returns focus to the visible room trigger');
e.$('focusBtn').disabled=true;e.$('gameboyTools').click();check(e.document.activeElement===e.$('screenBtn'),'Machine tools skips disabled keyboard capture and focuses the next enabled native control');
e.$('gameboyTools').click();e.$('screenBtn').hidden=true;e.$('machineControls').querySelector('.touch-keys').hidden=true;e.$('machineControls').querySelector('.controls-toggle').hidden=true;e.$('gameboyTools').click();
check(e.document.activeElement===e.$('machineTransportActions').children[0],'Machine tools skips hidden or disabled native buttons and can focus a visible transport action');

// An opaque editor must not leave the background canvas or machine buttons in
// the keyboard tree. Keep unrelated preexisting inert state, not just false.
function addBackgroundTargets(environment,viewportInert=false,selectorInert=false){
 const viewport=environment.document.createElement('div');viewport.id='viewport';viewport.inert=viewportInert;viewport.setAttribute('tabindex','0');environment.room.append(viewport);
 const selector=environment.document.createElement('nav');selector.id='machineSelector';selector.inert=selectorInert;selector.setAttribute('tabindex','-1');environment.room.append(selector);
 for(let index=0;index<7;index++)selector.append(environment.document.createElement('button'));
 return {viewport,selector};
}
for(const [viewportInert,selectorInert] of [[false,false],[true,false],[false,true],[true,true]]){
 for(const exitMode of ['toggle','back','machine','escape','gpu']){
  e=setup();const {viewport,selector}=addBackgroundTargets(e,viewportInert,selectorInert);e.api.setFullWindow(true);
  check(viewport.inert&&selector.inert&&selector.children.length===7,`${exitMode}: full window makes the viewport and all seven machine targets inert`);
  e.api.setFullWindow(true);e.api.focus('laptop');e.api.refresh();e.window.fire('resize');
  check(viewport.inert&&selector.inert,`${exitMode}: repeated entry, focus, refresh and resize keep the background inert`);
  if(exitMode==='toggle')e.api.setFullWindow(false);
  else if(exitMode==='back')e.api.back();
  else if(exitMode==='machine')e.api.focus('machine');
  else if(exitMode==='escape')e.editor.fire('keydown',{code:'Escape'});
  else{e.api.disableScene();e.api.disableScene();check(e.api.fullWindow&&viewport.inert&&selector.inert,'GPU fallback keeps background inert while the full-window editor remains active');e.api.setFullWindow(false);}
  check(!e.api.fullWindow&&viewport.inert===viewportInert&&selector.inert===selectorInert,`${exitMode}: exit restores each exact prior background inert value (${viewportInert}, ${selectorInert})`);
  e.api.setFullWindow(false);e.api.back();check(viewport.inert===viewportInert&&selector.inert===selectorInert,`${exitMode}: repeated exit and Back do not overwrite restored inert state`);
 }
}
e=setup(false);const fallbackBackground=addBackgroundTargets(e,false,true);e.api.setFullWindow(true);e.api.disableScene();
check(fallbackBackground.viewport.inert&&fallbackBackground.selector.inert,'No-WebGL full-window mode also removes both background targets from keyboard interaction');
e.api.back();check(!fallbackBackground.viewport.inert&&fallbackBackground.selector.inert,'No-WebGL Back restores independently preexisting background inert state');
fallbackBackground.viewport.inert=true;fallbackBackground.selector.inert=false;e.api.setFullWindow(true);e.api.setFullWindow(false);
check(fallbackBackground.viewport.inert&&!fallbackBackground.selector.inert,'A new full-window session snapshots new background state rather than reusing an old snapshot');
e=setup();const onlyViewport=e.document.createElement('div');onlyViewport.id='viewport';e.room.append(onlyViewport);e.api.setFullWindow(true);e.api.setFullWindow(false);
check(!onlyViewport.inert,'Missing optional machine selector does not prevent viewport restoration');

// The fallback details has a native tabbable summary. It can already be visible
// when full window opens, or become visible after GPU loss while expanded.
for(const failureMode of ['initial','gpu'])for(const priorInert of [false,true])for(const exitMode of ['toggle','back','machine','escape']){
 e=setup(failureMode!=='initial');const fallback=e.document.createElement('details');fallback.id='webglFallback';fallback.inert=priorInert;fallback.hidden=failureMode==='gpu';
 const summary=e.document.createElement('summary');fallback.append(summary);e.room.append(fallback);
 e.api.setFullWindow(true);
 check(e.api.fullWindow&&fallback.inert,`${failureMode}/${exitMode}: full window makes the native fallback summary inert, including while hidden`);
 if(failureMode==='gpu'){fallback.hidden=false;e.api.disableScene();}
 e.api.setFullWindow(true);e.api.refresh();e.window.fire('resize');e.api.disableScene();
 check(!fallback.hidden&&fallback.inert&&e.api.fullWindow,`${failureMode}/${exitMode}: visible fallback stays inert after repeated GPU fallback, refresh and resize`);
 if(exitMode==='toggle')e.api.setFullWindow(false);
 else if(exitMode==='back')e.api.back();
 else if(exitMode==='machine')e.api.focus('machine');
 else e.editor.fire('keydown',{code:'Escape'});
 check(!e.api.fullWindow&&fallback.inert===priorInert,`${failureMode}/${exitMode}: exiting restores fallback's exact previous inert value (${priorInert})`);
 e.api.setFullWindow(false);e.api.back();check(fallback.inert===priorInert,`${failureMode}/${exitMode}: repeated exit does not overwrite fallback restoration`);
 fallback.inert=!priorInert;e.api.setFullWindow(true);e.api.setFullWindow(false);
 check(fallback.inert===!priorInert,`${failureMode}/${exitMode}: the next session snapshots the fallback's current inert value`);
}

// Exercise the actual room-controls skip listener and room.js callback binding,
// asserting restoration before the callback attempts to focus the selector.
e=setup(true,{roomControls:true});const skipBackground=addBackgroundTargets(e);
// createRoomControls also binds the teardown opener and browser buttons.
for(const id of ['roomControlsClose','skipRoomControls','roomMachines','skipMachines','teardownOpen','teardownBrowse']){const control=e.document.createElement('button');control.id=id;e.document.body.append(control);}
const controlsSource=fs.readFileSync(path.join(__dirname,'../src/room-controls.mjs'),'utf8').replace(/^export /gm,'');
const controlsBinding=fs.readFileSync(path.join(__dirname,'../src/room.js'),'utf8').split('\n').find(line=>line.startsWith('const roomControls=createRoomControls('));
check(!!controlsBinding,'Real room-controls callback binding is available for skip navigation regression');
vm.runInNewContext(controlsSource+'\n'+controlsBinding,{document:e.document,roomSurfaces:e.api,releaseKeyboard:()=>{},keyboard:false,$:e.$});
let selectorFocusAfterExit=false;const selectorFocus=skipBackground.selector.focus.bind(skipBackground.selector);
skipBackground.selector.focus=()=>{selectorFocusAfterExit=!e.api.fullWindow&&e.api.focused===null&&!skipBackground.selector.inert&&!skipBackground.viewport.inert;selectorFocus();};
e.api.setFullWindow(true);const skipClick=e.$('skipMachines').click();
check(skipClick.defaultPrevented&&selectorFocusAfterExit&&e.document.activeElement===skipBackground.selector,'Skip to machines exits full window and restores the background before focusing the real selector');

e=setup();check(!e.$('readableView').disabled&&e.api.focused===null,'Readable view is available in a healthy room before any screen is focused');
e.$('readableView').click();check(e.api.focused==='laptop'&&e.document.activeElement===e.editor&&e.document.body.classList.contains('readable-screens')&&e.$('readableView').attrs['aria-pressed']==='true','Selecting Readable view from the room opens a visibly focused native editor');
e.$('readableView').click();check(e.api.focused==='laptop'&&!e.document.body.classList.contains('readable-screens'),'Healthy Readable view can return to the physical laptop without closing it');
e=setup(false);check(e.$('readableView').disabled&&e.$('readableView').textContent==='Readable view'&&e.$('readableView').attrs['aria-pressed']==='false','Missing WebGL disables the redundant readable control without offering unavailable 3D');
e.$('readableView').fire('click');check(!e.document.body.classList.contains('readable-screens')&&e.$('readableView').textContent!=='Use 3D screen','Even a scripted readable event cannot promise a 3D return in fallback mode');
e=setup();e.$('readableView').click();e.api.disableScene();check(e.$('readableView').disabled&&!e.document.body.classList.contains('readable-screens')&&e.$('readableView').textContent==='Readable view'&&e.api.focused==='laptop','Runtime GPU loss clears and disables Readable view while retaining the native editor');
// Native Atari dialogs remain top-layer siblings, not part of the inert room.
for(const id of ['atariDiscardDialog','atariSavedDialog']){
 e=setup(true,{roomControls:true});const dialog=new Element('dialog',id);e.document.body.append(dialog);e.api.setFullWindow(true);dialog.open=true;
 e.document.fire('keydown',{code:'Escape'});check(e.api.fullWindow&&e.api.focused==='laptop',id+' consumes Escape before full-window exit');
 check(!dialog.inert&&dialog.parentElement===e.document.body,id+' stays outside the projected/inert workbench');dialog.open=false;
 e.document.fire('keydown',{code:'Escape'});check(!e.api.fullWindow&&e.api.focused==='laptop',id+' dismissal leaves the next Escape free to restore physical editing');
}
e=setup();e.document.body.dataset.activeMachine='atari';e.api.focus('machine',true);
check(e.$('physicalHint').textContent.includes('Choose Joystick')&&e.$('physicalHint').textContent.includes('Keyboard to type')&&e.$('physicalHint').textContent.includes('SYSTEM RESET warm-starts without ejecting the disk'), 'Atari hint describes mature keyboard and console support and labels warm reset accurately');
for(const id of ['nes','dos','spectrum','c64','atari','atari2600']) {
 e=setup();e.document.body.dataset.activeMachine=id;e.$('playOpen').click();
 check(e.api.focused==='machine'&&!e.$('physicalHint').hidden&&e.document.body.classList.contains('physical-hardware'),id+' screen focus keeps the shared physical play view and instructions');
 check(!e.$('gameboyTools').hidden&&e.$('gameboyTools').textContent==='Machine tools',id+' native accessible controls remain reachable in Machine tools');
 const releaseCount=e.releases;pointerClick(e.$('flatScreen'));
 check(e.releases===releaseCount&&e.api.focused==='machine',id+' deliberate glass input does not refocus the view or release held controls');
 e.$('readableView').click();check(!e.document.body.classList.contains('physical-hardware')&&e.calls.at(-1)[0]==='physical'&&e.calls.at(-1)[1]===false,id+' Readable view disables invisible canvas play');
}
console.log(`Complete full-window surface assertions: ${assertions}. Deterministic DOM only, not browser/GPU acceptance.`);

// Learning stays open when the learner views the vintage screen. Returning to
// the compact PC must focus its visible lesson, never the CSS-hidden editor.
function addLearningSurface(environment,{compact=true}={}) {
 const workspace=environment.document.createElement('section');workspace.id='ideWorkspace';workspace.classList.add('ide-workspace');environment.laptop.append(workspace);workspace.append(environment.editor);
 const panel=environment.document.createElement('section');panel.id='learningPanel';environment.laptop.append(panel);
 const select=environment.document.createElement('select');select.id='learningSelect';panel.append(select);
 const action=environment.document.createElement('button');action.id='learningAction';panel.append(action);
 environment.laptop.classList.add('modern-workbench','learning-open');environment.laptop.classList.toggle('ide-compact',compact);
 // Model the actual Learning stylesheet's hidden workspace when deciding
 // whether a remembered source field is a valid focus target. No layout claim.
 environment.editor.getClientRects=()=>environment.laptop.classList.contains('ide-compact')&&environment.laptop.classList.contains('learning-open')?[]:[{}];
 return {workspace,panel,select,action};
}
for(const returnMode of ['editor-shortcut','machine-tools','direct-focus']) {
 e=setup();const lesson=addLearningSurface(e);e.api.focus('laptop');lesson.select.focus();e.api.focus('machine');
 if(returnMode==='editor-shortcut')e.$('editorOpen').click();
 else if(returnMode==='machine-tools')e.$('machineTransportActions').children.at(-1).click();
 else e.api.focus('laptop');
 check(e.api.focused==='laptop'&&e.document.activeElement===lesson.action,returnMode+': compact Learning return focuses its visible primary action rather than hidden source');
 check(e.laptop.classList.contains('learning-open')&&!lesson.panel.hidden&&e.editor.value==='kept source',returnMode+': returning preserves the open lesson and original source');
}
e=setup();const compactLesson=addLearningSurface(e);e.api.focus('laptop');compactLesson.select.focus();
for(let repeat=0;repeat<2;repeat++) {
 e.api.setFullWindow(true);check(e.api.fullWindow&&e.document.activeElement===compactLesson.select,'Full window keeps a valid remembered Learning select');
 e.window.fire('resize');e.api.setFullWindow(false);
 check(!e.api.fullWindow&&e.document.activeElement===compactLesson.select,'Full-window restore keeps the visible Learning field through repeated resize/toggle');
}
e.api.setFullWindow(true);e.api.focus('machine');e.api.focus('laptop');
check(!e.api.fullWindow&&e.document.activeElement===compactLesson.action,'Machine navigation exits full window and returns to the visible compact lesson action');
compactLesson.action.disabled=true;e.api.focus('machine');e.api.focus('laptop');
check(e.document.activeElement===compactLesson.select,'Busy Learning return uses its visible select instead of attempting to focus the disabled action');
e=setup();const dockedLesson=addLearningSurface(e,{compact:false});e.api.focus('laptop');e.editor.selectionStart=2;e.editor.selectionEnd=7;e.editor.scrollTop=30;e.editor.focus();e.api.setFullWindow(true);
check(e.document.activeElement===e.editor,'Wide docked Learning can retain a visible remembered source editor in full window');
e.laptop.classList.add('ide-compact');e.api.setFullWindow(false);
check(e.document.activeElement===dockedLesson.action,'Restoring compact Learning rejects a remembered source field whose workspace is now CSS-hidden');
check(e.editor.value==='kept source'&&e.editor.selectionStart===2&&e.editor.selectionEnd===7&&e.editor.scrollTop===30,'Learning focus correction preserves source contents, selection and scroll');
e.laptop.classList.remove('ide-compact');e.api.focus('machine');e.api.focus('laptop');
check(e.document.activeElement===e.editor,'Wide docked Learning still permits ordinary return to the visible editor');
dockedLesson.select.focus();e.api.setFullWindow(true);e.api.setFullWindow(false);
check(e.document.activeElement===dockedLesson.select,'Wide full-window transitions preserve a valid remembered Learning select instead of forcing source');
console.log(`Complete Learning/surface integration assertions: ${assertions}. Deterministic DOM only, not browser/GPU acceptance.`);

// A renderer failure has no distant room to return to. Every Back route must
// leave one real surface visible, with Room/selector navigation still reachable.
for(const failureMode of ['initial','gpu'])for(const exitMode of ['back','escape','close-screen','close-editor','room-return']){
 e=setup(failureMode==='gpu',{roomControls:true});
 if(failureMode==='gpu'){e.api.layout({laptop:quad,machine:quad});e.api.disableScene();}
 e.editor.selectionStart=2;e.editor.selectionEnd=7;e.editor.scrollTop=31;
 e.api.focus(exitMode==='close-editor'?'laptop':'machine');
 const releasedBefore=e.releases;
 if(exitMode==='back')e.api.back();
 else if(exitMode==='escape')e.$('flatScreen').fire('keydown',{code:'Escape'});
 else if(exitMode==='close-screen')e.$('closeScreen').click();
 else if(exitMode==='close-editor')e.$('closeEditor').click();
 else e.$('deskReturn').click();
 check(e.api.focused==='laptop'&&e.document.body.dataset.screen==='laptop'&&e.laptop.classList.contains('surface-focused'),`${failureMode}/${exitMode}: Back retains the visible flat editor rather than an empty room`);
 check(!e.laptop.inert&&e.machine.inert&&e.$('machineControls').hidden&&e.$('machineControls').inert,`${failureMode}/${exitMode}: only the visible fallback surface is interactive`);
 check(e.document.activeElement===e.$('roomControlsOpen')&&e.$('deskReturn').hidden,`${failureMode}/${exitMode}: return focus goes to the reachable Room menu, not a closed dialog`);
 check(e.releases>releasedBefore&&e.editor.value==='kept source'&&e.editor.selectionStart===2&&e.editor.selectionEnd===7&&e.editor.scrollTop===31,`${failureMode}/${exitMode}: navigation releases input without changing source, caret or scroll`);
 e.api.back();e.editor.fire('keydown',{code:'Escape'});
 check(e.api.focused==='laptop'&&e.document.activeElement===e.$('roomControlsOpen'),`${failureMode}/${exitMode}: repeated Back/Escape cannot hide the last surface`);
 e.$('playOpen').click();check(e.api.focused==='machine'&&!e.machine.inert&&e.laptop.inert,`${failureMode}/${exitMode}: vintage screen remains reachable after repeated Back`);
 e.api.setFullWindow(true);e.editor.fire('keydown',{code:'Escape'});e.editor.fire('keydown',{code:'Escape'});
 check(!e.api.fullWindow&&e.api.focused==='laptop'&&e.document.activeElement===e.$('roomControlsOpen'),`${failureMode}/${exitMode}: two Escapes exit full window without hiding the fallback editor`);
}
console.log(`Complete fallback-navigation surface assertions: ${assertions}. Deterministic DOM only, not browser/GPU acceptance.`);

// The first-screen invitation opens the existing lesson surface, with no auto-build.
e=setup(true,{roomControls:true,learningEntry:true});e.capture();e.$('roomStartLearning').click();
check(e.api.focused==='laptop'&&e.api.fullWindow&&!e.$('learningPanel').hidden,'The labelled full-workspace invitation explicitly opens existing lessons in the spacious native editor');
check(e.document.activeElement===e.$('learningTitle')&&e.editor.value==='kept source'&&!Object.keys(e.clicks).length,'Start learning focuses the real lesson title and never builds, saves or changes source');
e.$('roomStartLearning').click();check(!e.$('learningPanel').hidden&&e.document.activeElement===e.$('learningTitle'),'Repeated start activation focuses the open lesson without closing it');
e.editor.fire('keydown',{code:'Escape'});check(!e.api.fullWindow&&e.api.focused==='laptop'&&e.document.activeElement!==e.$('roomStartLearning'),'First Escape restores the monitor without focusing its hidden first-screen invitation');
e.api.back();check(e.document.activeElement===e.$('roomStartLearning')&&!e.api.focused,'Back returns to the first-screen invitation that opened the lesson');
e.$('roomStartLearning').click();e.api.setFullWindow(true);check(e.$('ideFullscreenLabel').textContent==='Restore monitor','The visible full-workspace label names its actual return destination');
console.log(`Complete accessible entry surface assertions: ${assertions}. Deterministic DOM only, not browser/GPU acceptance.`);

e=setup(false,{roomControls:true,learningEntry:true});e.$('roomStartLearning').click();
check(e.api.fullWindow&&e.api.focused==='laptop'&&!e.$('learningPanel').hidden,'Even an explicit fallback invitation route safely opens the existing full workspace');
e.api.back();check(!e.api.fullWindow&&e.api.focused==='laptop'&&e.document.activeElement===e.$('roomControlsOpen'),'Fallback Back keeps a visible editor and focuses Room instead of the hidden invitation');
console.log(`Final accessible entry surface assertions: ${assertions}. Deterministic DOM only, not browser/GPU acceptance.`);

e=setup();e.api.layout({laptop:quad,machine:quad,nativeControls:[{code:'ArrowRight',label:'Right'}]});
const semanticButton=e.$('machineControls').querySelector('.physical-key-grid').children[0];
semanticButton.fire('keydown',{key:'Enter'});semanticButton.fire('keyup',{key:'Enter'});semanticButton.click();
check(!e.tapCalls.length,'Generated key keyboard activation and its following synthetic click cannot double-send input');
semanticButton.click();check(e.tapCalls.length===1&&semanticButton.attrs['aria-pressed']==='true','A separate generated-key semantic activation enters the shared pending tap state');
semanticButton.fire('pointerdown',{pointerId:912});e.tapCalls[0].onState(false);check(semanticButton.attrs['aria-pressed']==='true','Ending a generated-key tap preserves its independent pointer hold');
semanticButton.fire('pointerup',{pointerId:912});check(semanticButton.attrs['aria-pressed']==='false','Final generated-key owner releases its accessible pressed state');
semanticButton.click();semanticButton.fire('blur');check(e.tapCancels.includes(semanticButton)&&semanticButton.attrs['aria-pressed']==='false','Generated-key blur cancels its shared tap as well as local holds');
console.log(`Frame-aware surface routing assertions: ${assertions}. DOM doubles, not browser acceptance.`);

{
 const s=setup();
 s.api.setFullWindow(true);
 check(s.presentations.at(-1)===false,'Full-window IDE suspends occluded room presentation');
 s.api.setFullWindow(false);
 check(s.presentations.at(-1)===true,'Restore monitor resumes room presentation');
 s.api.setFullWindow(true);s.api.back();
 check(s.presentations.at(-1)===true,'Back to room restores presentation');
 const flat=setup(false);flat.api.setFullWindow(true);flat.api.setFullWindow(false);
 check(flat.presentations.length===0,'Flat fallback does not require renderer presentation API');
 console.log('Room presentation/full-window integration: 4 assertions passed.');
}

e=setup();e.document.body.dataset.activeMachine='c64';e.api.focus('machine');
const actions=[{code:'C64ShiftLock',label:'SHIFT LOCK',kind:'toggle'},{code:'AtariSystemReset',label:'SYSTEM RESET',kind:'action'}];
e.api.layout({nativeControls:actions});
const actionButtons=e.$('machineControls').querySelector('.physical-key-grid').children;
check(actionButtons.length===2,'Native grid preserves discrete actions alongside hold controls');
const [lock,reset]=actionButtons;
check(lock.attrs['aria-pressed']==='false'&&reset.attrs['aria-pressed']===undefined,'Only Shift Lock has toggle semantics');
lock.fire('pointerdown');lock.fire('pointerup');lock.fire('pointercancel');
check(e.actionCalls.length===0&&e.keyCalls.length===0,'No action uses emulator hold or capture wiring');
lock.click();lock.fire('blur');e.api.refresh();
check(lock.attrs['aria-pressed']==='true'&&e.actionCalls.length===1,'Click toggles once and blur alone keeps its state');
e.actionStates.delete('C64ShiftLock');e.api.refresh();
check(lock.attrs['aria-pressed']==='false','External release reflects in the existing button');
reset.click();check(e.actionCalls.join(',')==='C64ShiftLock,AtariSystemReset','Native reset uses the same discrete activation seam');
