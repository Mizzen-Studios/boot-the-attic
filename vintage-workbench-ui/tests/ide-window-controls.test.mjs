import test from 'node:test';
import assert from 'node:assert/strict';
import {installDockedWindows,WINDOW_PANES} from '../src/ide-window-controls.mjs';
class Element {
 constructor(doc){this.doc=doc;this.clientWidth=1200;this.clientHeight=800;this.children=[];this.hidden=false;this.inert=false;this.attrs={};this.style={setProperty:(k,v)=>this.style[k]=v};this.events=new Map();this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x)};}
 setAttribute(k,v){this.attrs[k]=v;}
 append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
 insertBefore(child,before){child.parent=this;const i=this.children.indexOf(before);this.children.splice(i<0?this.children.length:i,0,child);}
 get firstChild(){return this.children[0];}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
 addEventListener(k,fn,capture){const old=this.events.get(k);this.events.set(k,{fn:old?e=>{old.fn(e);fn(e);}:fn,capture});}
 removeEventListener(k){this.events.delete(k);}
 fire(k,extra={}){const event={target:this,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...extra};this.events.get(k)?.fn(event);return event;}
 dispatchEvent(event){this.events.get(event.type)?.fn(event);return !event.defaultPrevented;}
 focus(){this.doc.activeElement=this;}
 getBoundingClientRect(){return {width:600,height:400};}
 setPointerCapture(id){this.capture=id;}hasPointerCapture(id){return this.capture===id;}releasePointerCapture(){this.capture=null;}
 closest(){return null;}
 contains(el){return this===el||this.children.some(c=>c.contains(el));}
 querySelectorAll(){return this.children.flatMap(c=>[c,...c.querySelectorAll()]);}
}
let observer,observed=[];
globalThis.MutationObserver=class{constructor(fn){this.fn=fn;observer=this;observed.push(this);}observe(){}disconnect(){this.disconnected=true;}};
globalThis.ResizeObserver=class{constructor(fn){this.fn=fn;}observe(){}disconnect(){}};
function fixture(raw=null,denied=false){
 observed=[];
 let saved=raw;const doc={defaultView:{localStorage:{getItem(){if(denied)throw Error('denied');return saved;},setItem(k,v){if(denied)throw Error('denied');saved=v;}}},getElementById:id=>nodes[id],createElement:()=>new Element(doc)};
 const nodes=Object.fromEntries(['workbenchScreen','ideWorkspace','ideExplorer','editor',...WINDOW_PANES.map(x=>x[0])].map(id=>{const e=new Element(doc);e.id=id;return [id,e];}));
 const root=nodes.workbenchScreen,workspace=nodes.ideWorkspace;workspace.append(nodes.editor,nodes.ideOutput);
 root.append(nodes.ideExplorer,workspace,...WINDOW_PANES.filter(x=>x[0]!=='ideOutput').map(x=>nodes[x[0]]));
 for(const [id] of WINDOW_PANES){nodes[id].hidden=true;const content=new Element(doc);content.value='unsaved '+id;nodes[id].append(content);}
 const resets=[];const dispose=installDockedWindows({doc,root,onReset:id=>resets.push(id)});
 observer=observed[0];
 const controls=id=>nodes[id].children[0].children;
 const open=id=>{nodes[id].hidden=false;observer.fn([{attributeName:'hidden',target:nodes[id]}]);};
 return {doc,nodes,root,workspace,resets,dispose,controls,open,saved:()=>saved,refresh:()=>observed.forEach(o=>o.fn([]))};
}
for(const [id,label] of WINDOW_PANES)test(label+' maximizes and restores without replacing content',()=>{
 const h=fixture();h.open(id);const pane=h.nodes[id],content=pane.children[1],parent=pane.parent,[button]=h.controls(id);
 button.fire('click');assert.equal(button.textContent,'Restore');assert.equal(button.attrs['aria-pressed'],'true');
 assert(h.root.classes.has('ide-window-expanded'));assert(pane.classes.has('ide-window-maximized'));
 assert.equal(pane.parent,parent);assert.equal(pane.children[1],content);assert.equal(content.value,'unsaved '+id);
 assert.equal(h.nodes.ideExplorer.inert,true);
 if(id==='ideOutput'){assert.equal(h.nodes.editor.inert,true);assert(h.workspace.classes.has('ide-window-workspace'));}
 else assert.equal(h.workspace.inert,true);
 button.fire('click');assert.equal(button.textContent,'Maximize');assert.equal(h.nodes.ideExplorer.inert,false);
 assert.equal(h.workspace.inert,false);assert.equal(h.nodes.editor.inert,false);assert.equal(h.doc.activeElement,button);
 h.dispose();
});
test('Escape restores before pane close, but does not steal dialog or composing Escape',()=>{
 const h=fixture();h.open('learningPanel');const [button]=h.controls('learningPanel');button.fire('click');
 assert.equal(h.root.events.get('keydown').capture,true);
 for(const extra of [{isComposing:true},{defaultPrevented:true},{target:{closest:()=>({})}}]){
  h.root.fire('keydown',{key:'Escape',target:button,...extra});assert.equal(button.textContent,'Restore');
 }
 const e=h.root.fire('keydown',{key:'Escape',target:button});assert(e.defaultPrevented&&e.stopped);assert.equal(button.textContent,'Maximize');
 assert.equal(h.nodes.learningPanel.hidden,false);assert.equal(h.doc.activeElement,button);
});
test('opening another pane or closing active pane restores the dock without stealing focus',()=>{
 for(const next of ['kiroPanel','ideOutput',null]){
  const h=fixture();h.open('foundryPanel');h.controls('foundryPanel')[0].fire('click');
  h.doc.activeElement=h.nodes.editor;
  if(next)h.open(next);else{h.nodes.foundryPanel.hidden=true;observer.fn([{attributeName:'hidden',target:h.nodes.foundryPanel}]);}
  assert(!h.root.classes.has('ide-window-expanded'));assert.equal(h.doc.activeElement,h.nodes.editor);assert(!h.workspace.inert);
 }
});
test('compact transition restores and prevents maximizing until desktop returns',()=>{
 const h=fixture();h.open('kiroPanel');const [button]=h.controls('kiroPanel');button.fire('click');
 h.root.classList.add('ide-compact');observer.fn([{attributeName:'class',target:h.root}]);assert.equal(button.textContent,'Maximize');
 button.fire('click');assert(!h.root.classes.has('ide-window-expanded'));
 h.root.classList.remove('ide-compact');button.fire('click');assert(h.root.classes.has('ide-window-expanded'));
});
test('reset delegates the correct size, restores first and keeps focus on its control',()=>{
 const h=fixture();for(const [id] of WINDOW_PANES){
  h.open(id);const [button,reset]=h.controls(id);button.fire('click');reset.fire('click');
  assert.equal(h.resets.at(-1),id);assert(!h.root.classes.has('ide-window-expanded'));assert.equal(h.doc.activeElement,reset);
 }
});
test('dispose restores preexisting inert state, removes controls and disconnects',()=>{
 const h=fixture();h.nodes.ideExplorer.inert=true;h.open('ideOutput');h.controls('ideOutput')[0].fire('click');
 h.dispose();h.dispose();assert.equal(h.nodes.ideExplorer.inert,true);assert.equal(h.nodes.editor.inert,false);
 assert(!h.root.classes.has('ide-window-expanded'));assert.equal(h.root.events.size,0);assert(observer.disconnected);
 for(const [id] of WINDOW_PANES)assert.equal(h.nodes[id].children.length,1);
});

test('navigation restores synchronously before existing controls focus suppressed content',()=>{
 const h=fixture();h.open('kiroPanel');h.controls('kiroPanel')[0].fire('click');
 h.root.fire('click',{target:{closest:()=>({})}});
 assert.equal(h.workspace.inert,false);
 h.controls('kiroPanel')[0].fire('click');h.root.fire('keydown',{key:'f',ctrlKey:true});
 assert.equal(h.workspace.inert,false);
});
test('Escape outside the expanded pane remains available to command overlays',()=>{
 const h=fixture();h.open('kiroPanel');h.controls('kiroPanel')[0].fire('click');
 const event=h.root.fire('keydown',{key:'Escape',target:h.root});
 assert(!event.defaultPrevented);assert(h.root.classes.has('ide-window-expanded'));
});

test('float, move and resize use scaled coordinates, reject unrelated pointers and Escape cancels',()=>{
 const h=fixture();h.open('kiroPanel');const [, ,toggle,move,resize]=h.controls('kiroPanel');
 toggle.fire('click');assert.equal(toggle.textContent,'Dock');assert(h.nodes.kiroPanel.classes.has('ide-window-floating'));
 move.fire('pointerdown',{button:0,pointerId:1,clientX:500,clientY:300});
 move.fire('pointermove',{pointerId:2,clientX:0,clientY:0});assert.equal(move.capture,1);
 move.fire('pointermove',{pointerId:1,clientX:450,clientY:250});
 const event=move.fire('keydown',{key:'Escape'});assert(event.stopped);assert.equal(move.capture,null);
 resize.fire('keydown',{key:'ArrowRight',shiftKey:true});assert.equal(toggle.textContent,'Dock');
 toggle.fire('click');assert(!h.nodes.kiroPanel.classes.has('ide-window-floating'));assert.equal(toggle.textContent,'Float');
});
test('float suspends for maximize, compact and hidden panes and restores on return',()=>{
 const h=fixture();h.open('foundryPanel');const [max,,toggle,move]=h.controls('foundryPanel');toggle.fire('click');
 max.fire('click');h.refresh();assert(!h.nodes.foundryPanel.classes.has('ide-window-floating'));
 max.fire('click');h.refresh();assert(h.nodes.foundryPanel.classes.has('ide-window-floating'));
 move.fire('pointerdown',{button:0,pointerId:4,clientX:500,clientY:300});
 h.root.classList.add('ide-compact');h.refresh();assert.equal(move.capture,null);assert(!h.nodes.foundryPanel.classes.has('ide-window-floating'));
 h.root.classList.remove('ide-compact');h.refresh();assert(h.nodes.foundryPanel.classes.has('ide-window-floating'));
 h.nodes.foundryPanel.hidden=true;h.refresh();assert(!h.root.classes.has('ide-support-floating'));
 h.nodes.foundryPanel.hidden=false;h.refresh();assert(h.root.classes.has('ide-support-floating'));
});

test('completed movement persists exact bounded geometry and reload restores it',()=>{
 const h=fixture();h.open('kiroPanel');const [,,toggle,move,resize]=h.controls('kiroPanel');toggle.fire('click');
 move.fire('pointerdown',{button:0,pointerId:1,clientX:500,clientY:300});
 move.fire('pointermove',{pointerId:1,clientX:450,clientY:350});move.fire('pointerup',{pointerId:1});
 const p=JSON.parse(h.saved()).panes.kiroPanel;assert.deepEqual(p,{x:580,y:170,width:460,height:450,floating:true});
 resize.fire('keydown',{key:'ArrowRight',shiftKey:true});
 assert.equal(JSON.parse(h.saved()).panes.kiroPanel.width,510);
 const reloaded=fixture(h.saved());reloaded.open('kiroPanel');reloaded.refresh();
 assert(reloaded.nodes.kiroPanel.classes.has('ide-window-floating'));assert.equal(reloaded.nodes.kiroPanel.style['--float-width'],'510px');
 reloaded.root.clientWidth=500;reloaded.refresh();assert.equal(reloaded.nodes.kiroPanel.style['--float-width'],'432px');
 reloaded.root.clientWidth=1200;reloaded.refresh();assert.equal(reloaded.nodes.kiroPanel.style['--float-width'],'510px');
 reloaded.controls('kiroPanel')[2].fire('click');assert.equal(JSON.parse(reloaded.saved()).panes.kiroPanel.floating,false);
});
test('storage failure leaves floating movement usable without modifying source content',()=>{
 const h=fixture(null,true);h.open('ideOutput');const content=h.nodes.ideOutput.children[1];
 const [,,toggle,move]=h.controls('ideOutput');toggle.fire('click');move.fire('keydown',{key:'ArrowLeft'});
 assert(h.nodes.ideOutput.classes.has('ide-window-floating'));assert.equal(h.nodes.ideOutput.children[1],content);
 assert.equal(h.saved(),null);h.dispose();
});

test('compact transition moves focus from hidden floating controls to pane content',()=>{
 const h=fixture();h.open('kiroPanel');const [,,toggle,move]=h.controls('kiroPanel');toggle.fire('click');move.focus();
 h.root.classList.add('ide-compact');h.refresh();
 assert.equal(h.doc.activeElement,h.nodes.kiroPanel.children[1]);
});
test('pointer cancel restores original placement and does not persist an unfinished drag',()=>{
 const h=fixture();h.open('kiroPanel');const [,,toggle,move]=h.controls('kiroPanel');toggle.fire('click');
 const saved=h.saved();move.fire('pointerdown',{button:0,pointerId:3,clientX:500,clientY:300});
 move.fire('pointermove',{pointerId:3,clientX:450,clientY:320});move.fire('pointercancel',{pointerId:3});
 assert.equal(move.capture,null);assert.equal(h.saved(),saved);assert.equal(h.nodes.kiroPanel.style['--float-x'],'680px');
});

test('closing the front floating pane restores the most recently used remaining pane',()=>{
 const h=fixture();for(const id of ['foundryPanel','kiroPanel','learningPanel']){h.open(id);h.controls(id)[2].fire('click');}
 h.nodes.foundryPanel.fire('focusin');h.nodes.kiroPanel.fire('focusin');h.nodes.kiroPanel.hidden=true;h.refresh();
 assert(h.nodes.foundryPanel.classes.has('ide-window-front'));assert(!h.nodes.learningPanel.classes.has('ide-window-front'));
 h.root.dispatchEvent(new CustomEvent('second-life:support-opening',{detail:{id:'learningPanel'}}));
 assert(h.nodes.learningPanel.classes.has('ide-window-front'));
});

for(const [id,label] of WINDOW_PANES)test(label+' moves and resizes using only click controls and numeric entry',()=>{
 const h=fixture();h.open(id);const pane=h.nodes[id],content=pane.children[1];
 const [,,toggle,,,adjust,panel]=h.controls(id);toggle.fire('click');adjust.fire('click');
 assert.equal(panel.hidden,false);assert.equal(adjust.attrs['aria-expanded'],'true');
 const fields=panel.children.slice(0,4).map(row=>row.children[0]);
 for(const [i,value] of [100,100,360,300].entries())fields[i].value=String(value);
 panel.children[4].fire('click');
 assert.deepEqual(JSON.parse(h.saved()).panes[id],{x:100,y:100,width:360,height:300,floating:true});
 assert.equal(panel.hidden,true);assert.equal(h.doc.activeElement,adjust);assert.equal(pane.children[1],content);assert.equal(content.value,'unsaved '+id);
 const reloaded=fixture(h.saved());reloaded.open(id);reloaded.refresh();assert.equal(reloaded.nodes[id].style['--float-width'],'360px');
});
test('adjustment rejects invalid values, cancels drafts, and bounds narrow workspace geometry',()=>{
 const h=fixture();h.open('kiroPanel');const [,,toggle,,,adjust,panel]=h.controls('kiroPanel');toggle.fire('click');const saved=h.saved();adjust.fire('click');
 const inputs=panel.children.slice(0,4).map(row=>row.children[0]);
 for(const value of ['', '-1', 'Infinity', '10001']){inputs[0].value=value;panel.children[4].fire('click');assert.equal(h.saved(),saved);assert.equal(panel.hidden,false);}
 panel.children[5].fire('click');assert.equal(panel.hidden,true);assert.equal(h.saved(),saved);
 h.root.clientWidth=400;h.root.clientHeight=400;h.refresh();adjust.fire('click');
 for(const [i,value] of [900,900,900,900].entries())inputs[i].value=String(value);
 panel.children[4].fire('click');assert.deepEqual(JSON.parse(h.saved()).panes.kiroPanel,{x:56,y:44,width:332,height:276,floating:true});
});
test('compact transition cancels adjustment draft, preserves geometry and restores visible focus',()=>{
 const h=fixture();h.open('kiroPanel');const [,,toggle,,,adjust,panel]=h.controls('kiroPanel');toggle.fire('click');const saved=h.saved();adjust.fire('click');panel.children[0].children[0].value='300';
 h.root.classList.add('ide-compact');h.refresh();assert.equal(panel.hidden,true);assert.equal(adjust.hidden,true);assert.equal(h.doc.activeElement,h.nodes.kiroPanel.children[1]);assert.equal(h.saved(),saved);
 panel.children[4].fire('click');assert.equal(h.saved(),saved);
 h.root.classList.remove('ide-compact');h.refresh();assert.equal(adjust.hidden,false);assert.equal(panel.hidden,true);
});
test('Escape cancels adjustment without closing the pane or changing placement',()=>{
 const h=fixture();h.open('ideOutput');const [,,toggle,,,adjust,panel]=h.controls('ideOutput');toggle.fire('click');const saved=h.saved();adjust.fire('click');
 const event=panel.fire('keydown',{key:'Escape'});assert(event.stopped);assert.equal(panel.hidden,true);assert.equal(h.nodes.ideOutput.hidden,false);assert.equal(h.saved(),saved);assert.equal(h.doc.activeElement,adjust);
});
