import {test} from 'node:test';import assert from 'node:assert/strict';import {panelBounds,clampPanelWidth,installPanelResize,outputBounds} from '../src/ide-refinements.mjs';import fs from 'node:fs';
/* Minimal DOM double. installPanelResize also installs docked-window controls, which create icon
   buttons (attributes, dataset, SVG children) and insert them into each pane, so the fake supports those APIs. */
class El{
 constructor(){this.hidden=false;this.inert=false;this.attrs={};this.dataset={};this.listeners={};this.classes=new Set;this.classList={contains:x=>this.classes.has(x),add:x=>this.classes.add(x),remove:x=>this.classes.delete(x)};this.style={setProperty:(k,v)=>this.style[k]=v,removeProperty:k=>{delete this.style[k];}};this.clientWidth=1200;this.clientHeight=800;this.children=[];this.parent=null;}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return k in this.attrs?this.attrs[k]:null;}
 hasAttribute(k){return k in this.attrs;}
 removeAttribute(k){delete this.attrs[k];}
 addEventListener(k,f){const old=this.listeners[k];this.listeners[k]=old?e=>{old(e);f(e);}:f;}
 removeEventListener(k){delete this.listeners[k];}
 get child(){return this.children[0];}
 get firstChild(){return this.children[0];}
 append(...items){for(const x of items){x.parent=this;this.children.push(x);}}
 insertBefore(x,before){x.parent=this;const at=this.children.indexOf(before);this.children.splice(at<0?this.children.length:at,0,x);}
 replaceChildren(...items){this.children=[];this.append(...items);}
 contains(el){return this===el||this.children.some(c=>c.contains(el));}
 querySelectorAll(){return this.children.flatMap(c=>[c,...c.querySelectorAll()]);}
 closest(){return null;}
 getBoundingClientRect(){return{width:600,height:400};}
 setPointerCapture(id){this.capture=id;}hasPointerCapture(id){return this.capture===id;}releasePointerCapture(){this.capture=null;}
 focus(){}
 remove(){this.removed=true;if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 fire(k,extra={}){this.listeners[k]({button:0,pointerId:1,clientX:500,clientY:400,preventDefault(){},stopPropagation(){},...extra});}
}
/** Document double: window controls need createElementNS for icons and a storage-backed defaultView. */
function makeDoc(byId){
 const doc={getElementById:id=>byId(id),createElement:()=>new El,createElementNS:()=>new El,defaultView:{localStorage:{getItem:()=>null,setItem(){}}}};
 return doc;
}
let observers=[];globalThis.MutationObserver=class{constructor(f){this.f=f;observers.push(this);}observe(){}disconnect(){}};globalThis.ResizeObserver=class{constructor(f){this.f=f;observers.push(this);}observe(){}disconnect(){}};
function fixture(){observers=[];const root=new El;const panel=new El;panel.id='kiroPanel';const doc=makeDoc(id=>id==='workbenchScreen'?root:id==='kiroPanel'?panel:null);const dispose=installPanelResize(doc);return{doc,root,panel,grip:root.child,dispose};}
test('width reserves editor, sidebar and activity space',()=>{assert.deepEqual(panelBounds(1200),{min:260,max:720});assert.deepEqual(panelBounds(900),{min:260,max:449});assert.equal(clampPanelWidth(900,panelBounds(900)),449);assert.equal(panelBounds(100).max,0);});
test('left drag expands, transformed scene scale respected and release cleans',()=>{const{root,grip}=fixture();grip.fire('pointerdown');grip.fire('pointermove',{clientX:450});assert.equal(grip.attrs['aria-valuenow'],'490');grip.fire('pointerup');assert.equal(grip.capture,null);assert(!root.classes.has('ide-panel-dragging'));});
test('keyboard direction, bounds and shift step',()=>{const{grip}=fixture();grip.fire('keydown',{key:'ArrowLeft',shiftKey:true});assert.equal(grip.attrs['aria-valuenow'],'440');grip.fire('keydown',{key:'Home'});assert.equal(grip.attrs['aria-valuenow'],'260');grip.fire('keydown',{key:'End'});assert.equal(grip.attrs['aria-valuenow'],'720');});
test('compact and closed panel hide separator, cancel active drag',()=>{const{root,panel,grip}=fixture();grip.fire('pointerdown');root.classes.add('ide-compact');observers[0].f();assert(grip.hidden);assert.equal(grip.capture,null);root.classes.delete('ide-compact');panel.hidden=true;observers[0].f();assert(grip.hidden);});
test('cancel and disposal release pointer; unrelated pointer ignored',()=>{const{grip,dispose}=fixture();grip.fire('pointerdown');grip.fire('pointermove',{pointerId:2,clientX:10});assert.equal(grip.attrs['aria-valuenow'],'390');grip.fire('pointercancel');assert.equal(grip.capture,null);dispose();assert(grip.removed);});
test('stable Kiro button, output last, SVG learning and favicon',()=>{const html=fs.readFileSync(new URL('../src/room.html',import.meta.url),'utf8');const nav=html.match(/<nav class="ide-activity"[\s\S]*?<\/nav>/)[0];assert(nav.includes('<img src="/assistant-spark.svg" alt="" width="24" height="24">'));assert(html.includes('<img class="ide-pane-mark" src="/assistant-spark.svg" alt="" width="16" height="16">'));assert.equal(html.split('/assistant-spark.svg').length-1,2);assert(!html.includes('kiro-mark.svg'));assert(/<button id="kiroToggle"[^>]*>[\s\S]*?<span class="ide-activity-label">Kiro<\/span>/.test(nav));assert(!nav.includes('Your Kiro'));assert(nav.lastIndexOf('id="ideOutputToggle"')>nav.lastIndexOf('id="kiroToggle"'));assert.match(html,/id="learningToggle"[^>]*><svg/);assert.match(html,/rel="icon"[^>]*href="\/favicon.svg(?:\?[^"]*)?"/);assert(!fs.readFileSync(new URL('../src/kiro-workbench.js',import.meta.url),'utf8').includes("opening ? 'Close Kiro'"));});

test('keyboard resize starts at displayed width after viewport shrinks',()=>{const{root,grip}=fixture();grip.fire('keydown',{key:'End'});root.clientWidth=725;observers[1].f();assert.equal(grip.attrs['aria-valuenow'],'449');grip.fire('keydown',{key:'ArrowRight'});assert.equal(grip.attrs['aria-valuenow'],'439');});
test('second pointer cannot steal an active resize',()=>{const{grip}=fixture();grip.fire('pointerdown');grip.fire('pointerdown',{pointerId:2});assert.equal(grip.capture,1);grip.fire('pointermove',{clientX:450});assert.equal(grip.attrs['aria-valuenow'],'490');});

test('compact transition moves focused separator into the visible panel',()=>{const{doc,root,panel,grip}=fixture();let focused=false;panel.querySelector=()=>({focus(){focused=true;}});doc.activeElement=grip;root.classes.add('ide-compact');observers[0].f();assert(focused);});
test('every support view grid mode lists the same open-state classes, including remix',()=>{
 const css=fs.readFileSync(new URL('../src/ide-refinements.css',import.meta.url),'utf8');
 // The Game Boy project lesson is inline inside Learning, so learning-open covers it. A legacy creation-guide-open
 // class may remain, but then every grid mode must list it identically.
 const required=['foundry-open','learning-open','remix-open','kiro-open','library-open'];
 const supportGrids=[...css.matchAll(/([^{}]*):is\(([^)]*-open[^)]*)\)\{([^}]*)\}/g)].filter(m=>/grid-template-columns:[^;}]*--ide-support-width/.test(m[3]));
 assert(supportGrids.length>=2,'docked support grids with and without the explorer');
 const lists=supportGrids.map(([,,states])=>({states,listed:states.split(',').map(s=>s.trim().replace(/^\./,''))}));
 const legacyListed=lists.some(({listed})=>listed.includes('creation-guide-open'));
 for(const {states,listed} of lists){
  for(const name of required)assert(listed.includes(name),name+' missing from '+states);
  assert.equal(listed.includes('creation-guide-open'),legacyListed,'creation-guide-open must be listed in every grid mode or none: '+states);
 }
});
test('project lessons live in the existing Learning chooser, with no Start here tab, toggle or close',()=>{
 const html=fs.readFileSync(new URL('../src/room.html',import.meta.url),'utf8');
 for(const id of ['creationToggle','creationClose','learningTabStart','startHereLesson'])assert(!html.includes('id="'+id+'"'),id+' no longer exists');
 assert(!html.includes('Start here</button>'));
 const learning=html.indexOf('<section id="learningPanel"'),projectView=html.indexOf('<section id="learningProjectView"'),guide=html.indexOf('id="creationGuide"');
 assert(learning>=0&&projectView>learning&&guide>projectView,'creationGuide is declared inside the project view inside the Learning panel');
 for(const id of ['foundryPanel','gameLibraryPanel','remixGuide','kiroPanel','ideOutput']){
  const at=html.indexOf('<section id="'+id+'"');assert(!(at>learning&&at<guide),id+' interrupts Learning before the Game Boy project lesson');
 }
 const tag=html.slice(html.lastIndexOf('<',guide),html.indexOf('>',guide)+1);
 assert(/^<section\s/.test(tag)&&/\sid="creationGuide"/.test(tag),'creationGuide is a native named section');
 assert.match(tag,/\saria-label="[^"\s][^"]*"/);assert.match(tag,/\shidden(?=[\s>])/);
 assert(!/role="tabpanel"|data-ide-pane|data-ide-window-header|data-ide-window-close/.test(tag));
 // The chooser (opened by the lesson pill) lists the project lessons, and each shows the same project view.
 assert.match(html,/<button id="learningPicker"[^>]*aria-controls="learningBrowse"/);
 assert.match(html,/<div id="learningBrowse"[^>]*role="dialog"/);
 assert(html.indexOf('id="learningProjectCards"')>html.indexOf('id="learningBrowse"')&&html.indexOf('id="learningProjectCards"')<projectView,'project cards are in the chooser');
 assert.match(html,/<section id="learningProjectView"[^>]*role="region"[^>]*hidden>/);
 assert(html.indexOf('id="learningProjectAction"')>projectView&&html.indexOf('id="learningProjectAction"')<guide,'explicit project action sits in the project view');
 assert(html.indexOf('id="creationAction"')>guide,'Game Boy guide keeps its own explicit action');
 assert.match(html,/<button id="learningTabGuided"[^>]*role="tab"[^>]*aria-controls="learningGuidedPane"/);
 assert.match(html,/<button id="learningStartBack" type="button">/);
 assert(html.indexOf('id="learningStartBack"')>projectView&&html.indexOf('id="learningStartBack"')<guide,'Back is in the project view');
 assert.match(html,/<button id="learningClose"[^>]*data-ide-window-close[^>]*aria-label="Close Learning"/);
 const windows=fs.readFileSync(new URL('../src/ide-window-controls.mjs',import.meta.url),'utf8');
 assert(!/\['creationGuide'/.test(windows),'the project lesson has no window controls of its own');
});
test('activity icons: Create is a paintbrush and Library is a remote, both with visible labels',()=>{
 const html=fs.readFileSync(new URL('../src/room.html',import.meta.url),'utf8');
 const create=html.match(/<button id="foundryToggle"[^>]*>([\s\S]*?)<\/button>/)[1],library=html.match(/<button id="libraryOpen"[^>]*>([\s\S]*?)<\/button>/)[1];
 for(const [markup,label] of [[create,'Create'],[library,'Library']]){
  assert.match(markup,/^<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">/);
  assert(markup.includes('<span class="ide-activity-label">'+label+'</span>'));assert(!markup.includes('<img'));
 }
 assert(create.includes('<path d="M21 3l-9 9'),'paintbrush stroke');
 assert(library.includes('<rect x="6.5" y="2" width="11" height="20" rx="1.5"/>'),'remote body');
 assert(!create.includes('<rect')&&!library.includes('M21 3l-9 9'),'the two icons are distinct');
});


test('library shares resize and preserves preferred width between support panels',()=>{
 observers=[];const root=new El,library=new El;library.id='gameLibraryPanel';
 const doc=makeDoc(id=>id==='workbenchScreen'?root:id==='gameLibraryPanel'?library:null);
 installPanelResize(doc);const grip=root.child;assert(!grip.hidden);assert.equal(grip.attrs['aria-controls'],'gameLibraryPanel');
 grip.fire('keydown',{key:'ArrowLeft'});assert.equal(root.style['--ide-support-width'],'400px');
 library.hidden=true;observers[0].f();assert(grip.hidden);
 library.hidden=false;observers[0].f();assert.equal(grip.attrs['aria-valuenow'],'400');
});
function outputFixture(){
 observers=[];const root=new El,workspace=new El,output=new El;
 const map={workbenchScreen:root,ideWorkspace:workspace,ideOutput:output};
 const doc=makeDoc(id=>map[id]||null);
 const dispose=installPanelResize(doc);return{root,workspace,output,grip:workspace.children[0],dispose};
}
test('Output shares scaled pointer resizing on its top edge',()=>{
 const{root,grip}=outputFixture();assert.equal(grip.attrs['aria-orientation'],'horizontal');assert.equal(grip.attrs['aria-controls'],'ideOutput');
 grip.fire('pointerdown');grip.fire('pointermove',{clientY:350,pointerType:'touch'});
 assert.equal(root.style['--ide-output-height'],'290px');grip.fire('pointerup');assert.equal(grip.capture,null);
});
test('Output keyboard resizing constrains height and preserves editor space',()=>{
 assert.deepEqual(outputBounds(800),{min:120,max:600});assert.deepEqual(outputBounds(180),{min:0,max:0});
 const{workspace,grip}=outputFixture();grip.fire('keydown',{key:'ArrowUp',shiftKey:true});assert.equal(grip.attrs['aria-valuenow'],'240');
 grip.fire('keydown',{key:'End'});assert.equal(grip.attrs['aria-valuenow'],'600');
 workspace.clientHeight=500;observers[1].f();assert.equal(grip.attrs['aria-valuenow'],'300');
 grip.fire('keydown',{key:'ArrowDown'});assert.equal(grip.attrs['aria-valuenow'],'290');
});
test('closing Output ends capture and disposal removes shared handlers',()=>{
 const{output,grip,dispose}=outputFixture();grip.fire('pointerdown');output.hidden=true;observers[0].f();assert(grip.hidden);assert.equal(grip.capture,null);
 dispose();assert(grip.removed);assert.deepEqual(grip.listeners,{});
});
test('capture failure cannot leave a stale drag active',()=>{
 const{root,grip}=fixture();grip.setPointerCapture=()=>{throw Error('unsupported capture');};
 grip.fire('pointerdown');grip.fire('pointermove',{clientX:300});assert(!root.classes.has('ide-panel-dragging'));assert.equal(grip.attrs['aria-valuenow'],'390');
});
test('Escape and lost capture end drag without subsequent movement',()=>{
 for(const event of ['keydown','lostpointercapture']){
  const{root,grip}=fixture();grip.fire('pointerdown');grip.fire(event,{key:'Escape'});grip.fire('pointermove',{clientX:100});
  assert.equal(grip.attrs['aria-valuenow'],'390');assert(!root.classes.has('ide-panel-dragging'));
 }
});
test('compact Output hides when another full-width pane is selected',()=>{
 observers=[];const root=new El,workspace=new El,output=new El,panel=new El;panel.hidden=true;panel.id='learningPanel';
 const map={workbenchScreen:root,ideWorkspace:workspace,ideOutput:output,learningPanel:panel};
 installPanelResize(makeDoc(id=>map[id]||null));
 const grip=workspace.children[0];root.classes.add('ide-compact');observers[0].f();assert(!grip.hidden);
 grip.fire('pointerdown');panel.hidden=false;observers[0].f();assert(grip.hidden);assert.equal(grip.capture,null);
});
test('CSS gives Library the shared support column and bounds Output in docked and compact layouts',()=>{
 const css=fs.readFileSync(new URL('../src/ide-refinements.css',import.meta.url),'utf8');
 const columns=[...css.matchAll(/grid-template-columns:[^;}]*var\(--ide-support-width,390px\)/g)];
 assert(columns.length>=2);
 assert.match(css,/:is\([^)]*\.library-open[^)]*\)\{grid-template-columns:var\(--ide-rail-width,56px\) minmax\(220px,1fr\) var\(--ide-support-width/);
 assert.match(css,/flex:0 0 var\(--ide-output-height,190px\);min-height:0;max-height:none;overflow:auto/);
 // Compact: one bounded Output row that stays reachable, panes scroll inside the single remaining grid row.
 assert.match(css,/ide-compact \.ide-workspace>\.ide-output\{flex:0 0 var\(--ide-compact-output,160px\);position:sticky;bottom:0;[^}]*min-height:0\}/);
 assert.match(css,/ide-compact>\[data-ide-pane\]:not\([^)]*\)\{grid-column:1;grid-row:3;min-height:0;max-height:none\}/);
 assert.match(css,/\.modern-workbench\.ide-compact\{min-height:0;max-width:100vw;overflow:hidden\}/);
});

test('Output resize separator follows editor groups and precedes Output in flex order',()=>{
 const css=fs.readFileSync(new URL('../src/ide-refinements.css',import.meta.url),'utf8');
 const base=fs.readFileSync(new URL('../src/workspace-workbench.css',import.meta.url),'utf8');
 assert.match(base,/\.ide-editor-groups\{order:3\}/);
 assert.match(base,/#ideOutput\{order:4\}/);
 assert.match(css,/\.ide-output-resize\{order:4;/);
 const js=fs.readFileSync(new URL('../src/ide-refinements.mjs',import.meta.url),'utf8');
 assert.match(js,/workspace\.insertBefore\(outputGrip,output\)/);
});

test('every support pane inherits width across switches and compact orientation changes',()=>{
 observers=[];const root=new El,ids=['foundryPanel','gameLibraryPanel','learningPanel','remixGuide','kiroPanel'];
 // The Game Boy project lesson (creationGuide) is nested in Learning: it is never a separate support pane.
 const panels=Object.fromEntries([...ids,'creationGuide'].map(id=>{const el=new El;el.id=id;el.hidden=true;return[id,el];}));
 const doc=makeDoc(id=>id==='workbenchScreen'?root:panels[id]||null);
 const dispose=installPanelResize(doc),grip=root.child;
 for(const id of ids){
  Object.values(panels).forEach(p=>p.hidden=true);panels[id].hidden=false;observers[0].f();
  assert.equal(grip.attrs['aria-controls'],id);assert(!grip.hidden);
  grip.fire('keydown',{key:'Home'});grip.fire('pointerdown');grip.fire('pointermove',{clientX:450});grip.fire('pointerup');
  assert.equal(root.style['--ide-support-width'],'360px');
  root.classes.add('ide-compact');grip.fire('pointerdown');observers[0].f();
  assert.equal(grip.capture,null);assert(grip.hidden);
  root.clientWidth=625;observers[1].f();root.classes.delete('ide-compact');observers[0].f();
  assert.equal(grip.attrs['aria-valuenow'],'349');
  root.clientWidth=1200;observers[1].f();assert.equal(grip.attrs['aria-valuenow'],'360');
 }
 // Choosing the Game Boy project shows creationGuide inside the open Learning pane; Learning stays the resize target.
 Object.values(panels).forEach(p=>p.hidden=true);panels.learningPanel.hidden=false;panels.creationGuide.hidden=false;observers[0].f();
 assert.equal(grip.attrs['aria-controls'],'learningPanel');assert(!grip.hidden);
 dispose();
});

test('maximize ends resize capture, restores preferred sizes, and resets only the selected axis',()=>{
 observers=[];const root=new El,workspace=new El,output=new El,panel=new El;panel.id='foundryPanel';output.id='ideOutput';
 const map={workbenchScreen:root,ideWorkspace:workspace,ideOutput:output,foundryPanel:panel};
 const dispose=installPanelResize(makeDoc(id=>map[id]||null));
 const side=root.child,vertical=workspace.children[0],controls=panel.children[0].children,outputControls=output.children[0].children;
 side.fire('keydown',{key:'ArrowLeft',shiftKey:true});vertical.fire('keydown',{key:'ArrowUp',shiftKey:true});
 side.fire('pointerdown');controls[0].fire('click');observers[0].f();
 assert.equal(side.capture,null);assert(side.hidden);assert(vertical.hidden);
 controls[0].fire('click');observers[0].f();
 assert.equal(side.attrs['aria-valuenow'],'440');assert.equal(vertical.attrs['aria-valuenow'],'240');
 controls[1].fire('click');assert.equal(side.attrs['aria-valuenow'],'390');assert.equal(vertical.attrs['aria-valuenow'],'240');
 outputControls[1].fire('click');assert.equal(vertical.attrs['aria-valuenow'],'190');dispose();
});
