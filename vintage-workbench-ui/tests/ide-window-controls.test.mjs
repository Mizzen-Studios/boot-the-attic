import test from 'node:test';
import assert from 'node:assert/strict';
import {installDockedWindows,WINDOW_PANES} from '../src/ide-window-controls.mjs';
class Element {
 constructor(doc){this.doc=doc;this.children=[];this.hidden=false;this.inert=false;this.attrs={};this.events=new Map();this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x)};}
 setAttribute(k,v){this.attrs[k]=v;}
 append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
 insertBefore(child,before){child.parent=this;const i=this.children.indexOf(before);this.children.splice(i<0?this.children.length:i,0,child);}
 get firstChild(){return this.children[0];}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
 addEventListener(k,fn,capture){this.events.set(k,{fn,capture});}
 removeEventListener(k){this.events.delete(k);}
 fire(k,extra={}){const event={target:this,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...extra};this.events.get(k)?.fn(event);return event;}
 focus(){this.doc.activeElement=this;}
 closest(){return null;}
 contains(el){return this===el||this.children.some(c=>c.contains(el));}
 querySelectorAll(){return this.children.flatMap(c=>[c,...c.querySelectorAll()]);}
}
let observer;
globalThis.MutationObserver=class{constructor(fn){this.fn=fn;observer=this;}observe(){}disconnect(){this.disconnected=true;}};
function fixture(){
 const doc={getElementById:id=>nodes[id],createElement:()=>new Element(doc)};
 const nodes=Object.fromEntries(['workbenchScreen','ideWorkspace','ideExplorer','editor',...WINDOW_PANES.map(x=>x[0])].map(id=>{const e=new Element(doc);e.id=id;return [id,e];}));
 const root=nodes.workbenchScreen,workspace=nodes.ideWorkspace;workspace.append(nodes.editor,nodes.ideOutput);
 root.append(nodes.ideExplorer,workspace,...WINDOW_PANES.filter(x=>x[0]!=='ideOutput').map(x=>nodes[x[0]]));
 for(const [id] of WINDOW_PANES){nodes[id].hidden=true;const content=new Element(doc);content.value='unsaved '+id;nodes[id].append(content);}
 const resets=[];const dispose=installDockedWindows({doc,root,onReset:id=>resets.push(id)});
 const controls=id=>nodes[id].children[0].children;
 const open=id=>{nodes[id].hidden=false;observer.fn([{attributeName:'hidden',target:nodes[id]}]);};
 return {doc,nodes,root,workspace,resets,dispose,controls,open};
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
