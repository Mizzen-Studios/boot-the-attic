'use strict';
// Deterministic real-module DOM contracts and homography mathematics, not browser/GPU QA.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/room-surfaces.js'),'utf8').replace(/^export /gm,'');
let assertions=0;const check=(condition,message)=>{assertions++;assert.ok(condition,message);};
let document;
class Element {
 constructor(tag='div',id='',cls=''){this.tag=tag;this.id=id;this.dataset={};this.style={};this.attrs={};this.children=[];this.listeners={};this.parentElement=null;this.isConnected=true;this.disabled=false;this.inert=false;this.hidden=false;this.textContent='';const classes=new Set(cls.split(' ').filter(Boolean));Object.defineProperty(this,'className',{get:()=>[...classes].join(' '),set:value=>{classes.clear();String(value).split(' ').filter(Boolean).forEach(x=>classes.add(x));}});this.classList={add:(...x)=>x.forEach(v=>classes.add(v)),remove:x=>classes.delete(x),contains:x=>classes.has(x),toggle:(x,on)=>{const v=on??!classes.has(x);v?classes.add(x):classes.delete(x);return v;}};}
 append(...elements){for(const e of elements){if(e.parentElement)e.parentElement.children=e.parentElement.children.filter(x=>x!==e);e.parentElement=this;this.children.push(e);}}
 replaceChildren(...elements){this.children=[];this.append(...elements);}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(name,fn,capture=false){(this.listeners[name]||=[]).push({fn,capture});}
 contains(x){return this===x||this.children.some(c=>c.contains(x));}
 querySelectorAll(selector){const match=x=>selector[0]==='#'?x.id===selector.slice(1):selector[0]==='.'?x.classList.contains(selector.slice(1)):selector==='[data-action]'?x.dataset.action:selector==='dialog[open]'?x.tag==='dialog'&&x.open:x.tag===selector;const all=[];const visit=x=>{for(const child of x.children){if(match(child))all.push(child);visit(child);}};visit(this);return all;}
 querySelector(s){return this.querySelectorAll(s)[0]||null;}
 fire(name,props={}){const e={target:this,code:'',button:0,isPrimary:true,pointerId:1,detail:0,defaultPrevented:false,stopped:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...props};const chain=[];for(let n=this;n;n=n.parentElement)chain.push(n);if(!chain.includes(document))chain.push(document);for(const n of [...chain].reverse())for(const l of n.listeners[name]||[])if(l.capture&&!e.stopped)l.fn(e);for(const n of chain)for(const l of n.listeners[name]||[])if(!l.capture&&!e.stopped)l.fn(e);return e;}
 click(){if(!this.disabled)return this.fire('click');}
 focus(){document.activeElement=this;this.fire('focusin');}
}
function setup(hasScene=true){
 document=new Element('document');document.body=new Element('body');document.append(document.body);document.createElement=tag=>new Element(tag);document.getElementById=id=>document.querySelector('#'+id);document.hidden=false;document.activeElement=document.body;
 const window=new Element('window');window.getComputedStyle=element=>element.computedStyle||{};const add=(id,parent=document.body,cls='',tag='div')=>{const e=new Element(tag,id,cls);parent.append(e);return e;};
 const room=add('',document.body,'room'),laptop=add('workbenchScreen',document.body,'workbench'),machine=add('screenPanel',room,'screen-panel');
 add('',laptop,'surface-chrome');add('',laptop,'details','details');const editor=add('source',laptop,'','textarea');editor.value='kept source';add('flatScreen',machine,'','canvas');
 const keyboard=add('',laptop,'keyboard-actions'),touch=add('',laptop,'touch-keys');add('focusBtn',keyboard,'','button');add('screenBtn',keyboard,'','button');add('',touch,'','button');
 for(const id of ['editorOpen','playOpen','deskReturn','closeEditor','closeScreen','skipEditor','viewBtn','readableView','disksOpen','gameboyTools','physicalOpen','physicalHint'])add(id,document.body,'','button');
 const clicks={};for(const id of ['startBtn','pauseBtn','stopBtn','saveBtn']){const b=add(id,laptop,'','button');b.textContent=id;b.addEventListener('click',()=>clicks[id]=(clicks[id]||0)+1);}
 add('status',laptop);const live=add('liveNote',room);live.textContent='SCREEN OFF';
 const keyCalls=[];const calls=[];const scene=hasScene?{focusScreen:x=>calls.push(['focus',x]),setKey:(...x)=>calls.push(['key',...x]),releaseKeys:()=>calls.push(['release']),setOverview:x=>calls.push(['overview',x]),setPhysicalControlsEnabled:x=>calls.push(['physical',x])}:null;
 let captured=false,releases=0;const ctx={document,window,console};vm.createContext(ctx);vm.runInContext(source,ctx);
 const api=ctx.createRoomSurfaces({scene,releaseKeyboard:()=>{releases++;captured=false;},isKeyboardCaptured:()=>captured,onControlKey:(...args)=>{keyCalls.push(args);return true;}});
 return {api,keyCalls,document,window,room,laptop,machine,editor,clicks,calls,get releases(){return releases;},capture(){captured=true;},$:id=>document.getElementById(id),transform:ctx.screenTransform,fitAspectBox:ctx.fitAspectBox,surfaceDimensions:ctx.surfaceDimensions,editorSurfaceWidth:ctx.editorSurfaceWidth,contentBoxSize:ctx.contentBoxSize};
}
let e=setup();
check(e.laptop.parentElement===e.room,'Existing editor is reparented onto scene, not copied');
check(e.$('machineControls').querySelector('.keyboard-actions')&&e.$('machineControls').querySelector('.touch-keys'),'Original native keyboard/touch controls live in adjacent transport deck');
check(e.$('machineControls').hidden&&e.$('machineControls').inert,'Transport deck is absent from room view interaction and keyboard navigation');
check(e.$('source')===e.editor&&e.editor.value==='kept source','Moving screens retains exact source element and value');
e.$('editorOpen').click();check(e.api.focused==='laptop'&&e.document.activeElement===e.editor,'Keyboard-accessible laptop shortcut focuses original editor');check(e.machine.inert&&!e.laptop.inert,'Unfocused physical screen cannot capture keyboard focus');check(e.calls.some(x=>x[0]==='focus'&&x[1]==='laptop'),'Focus invokes genuine scene camera');
e.$('deskReturn').click();check(e.api.focused===null&&e.document.activeElement===e.$('editorOpen'),'Back restores reachable opener without reopening editor');check(!e.machine.inert&&!e.laptop.inert,'Back restores both screens');
const before=e.clicks.startBtn||0;e.$('startBtn').click();check(e.api.focused==='laptop'&&(e.clicks.startBtn||0)===before,'First click on distant screen focuses it without accidental build');e.$('startBtn').click();check(e.clicks.startBtn===before+1,'Second deliberate click builds through original handler');
e.$('playOpen').click();check(e.api.focused==='machine'&&e.document.activeElement===e.$('flatScreen'),'Vintage shortcut focuses genuine emulator canvas');
e.$('pauseBtn').textContent='Resume';e.$('pauseBtn').disabled=true;e.api.refresh();let proxy=e.$('machineControls').querySelectorAll('[data-action]').find(x=>x.dataset.action==='pauseBtn');check(proxy.disabled&&proxy.textContent==='Resume','Physical-screen controls mirror actual runtime availability and labels');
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
 check(result.down.defaultPrevented&&result.click.defaultPrevented&&!e.clicks[id],id+' consumes whole initial pointer gesture despite intervening focusin');
 pointerClick(e.$(id));check(e.clicks[id]===1,id+' permits next intentional click once screen is focused');
}
e=setup();const retarget=pointerClick(e.$('startBtn'),{clickTarget:e.document.body});check(retarget.click.defaultPrevented&&!e.clicks.startBtn,'Camera-retargeted zoom click is consumed at document capture');
e=setup();pointerClick(e.$('saveBtn'),{pointerType:'touch',pointerId:7});check(!e.clicks.saveBtn,'First touch does not save');pointerClick(e.$('saveBtn'),{pointerType:'touch',pointerId:7});check(e.clicks.saveBtn===1,'Second deliberate touch saves');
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

console.log(`Interactive screens: ${assertions} DOM and projection assertions passed. No browser/GPU claim.`);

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
const beforeAssistive=e.keyCalls.length;physicalButtons[1].click();check(e.keyCalls.length===beforeAssistive+2&&e.keyCalls.at(-2)[1]&&!e.keyCalls.at(-1)[1],'Assistive activation sends a bounded native press/release');
e.$('focusBtn').disabled=true;e.api.refresh();check(physicalButtons.every(b=>b.disabled),'Paused/stopped session disables native equivalents');
e.$('focusBtn').disabled=false;e.api.refresh();physicalButtons[0].fire('pointerdown',{pointerId:70});e.window.fire('blur');check(!e.keyCalls.at(-1)[1],'Window blur releases native physical-key fallback');
physicalButtons[0].fire('pointerdown',{pointerId:71});e.window.fire('resize');check(!e.keyCalls.at(-1)[1],'Resize releases native held input before repositioning controls');
e.$('readableView').click();check(e.$('physicalOpen').hidden&&!e.document.body.classList.contains('physical-hardware')&&e.$('machineControls').querySelector('.physical-key-grid').children.length===2,'Readable view keeps larger native keys without hidden physical hit targets');
e.$('readableView').click();e.api.disableScene();check(e.$('physicalOpen').hidden&&e.document.body.classList.contains('flat-room'),'WebGL loss removes unavailable physical shortcut while retaining native keys');
console.log(`Complete physical control surface assertions: ${assertions}.`);
