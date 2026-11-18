import test from 'node:test';
import assert from 'node:assert/strict';
import {createSupportWindowCoordinator} from '../src/ide-support-windows.mjs';
function fixture(){
 const ids=['foundryPanel','gameLibraryPanel','learningPanel','creationGuide','remixGuide','kiroPanel'],closed=[];
 const make=()=>{const classes=new Set(),events={};return {hidden:false,content:'unsaved',attrs:{},classes,classList:{contains:x=>classes.has(x)},getAttribute(k){return this.attrs[k];},contains(x){return x===this||x===this.child;},addEventListener(k,f){events[k]=f;},removeEventListener(k){delete events[k];},dispatchEvent(e){events[e.type]?.(e);},fire(k,e){events[k]?.(e);}};};
 const root=make(),panes=Object.fromEntries(ids.map(id=>[id,make()]));
 const doc={getElementById:id=>panes[id],activeElement:null,querySelector:()=>({focus(){doc.focusRestored=true;}})};
 const controllers=Object.fromEntries(ids.map(id=>[id,{setOpen(value,options){panes[id].hidden=!value;closed.push({id,value,options});}}]));
 const manager=createSupportWindowCoordinator({doc,root,controllers:()=>controllers});
 return {ids,panes,doc,root,manager,closed,float:id=>panes[id].attrs['data-window-floating']='true'};
}
test('opening a docked pane preserves every floating pane and closes other docked controllers',()=>{
 const h=fixture();h.float('foundryPanel');h.float('kiroPanel');h.manager.opening('learningPanel');
 assert.deepEqual(h.closed.map(x=>x.id),['gameLibraryPanel','creationGuide','remixGuide']);
 for(const id of ['foundryPanel','kiroPanel','learningPanel'])assert(!h.panes[id].hidden);
 assert(h.closed.every(x=>x.options.restoreFocus===false));assert.equal(h.panes.kiroPanel.content,'unsaved');
});
test('opening a floating pane leaves existing docked and floating panes open',()=>{
 const h=fixture();h.float('kiroPanel');h.manager.opening('kiroPanel');assert.equal(h.closed.length,0);
});
test('docking a floating pane takes the existing dock slot without closing other floats',()=>{
 const h=fixture();h.float('foundryPanel');h.float('kiroPanel');h.panes.kiroPanel.attrs['data-window-floating']='false';
 h.root.fire('second-life:window-docked',{detail:{id:'kiroPanel'}});
 assert(!h.panes.foundryPanel.hidden);assert(!h.panes.kiroPanel.hidden);assert(h.panes.learningPanel.hidden);
});
test('compact keeps the pane containing focus, preserving hidden pane content',()=>{
 const h=fixture();h.float('foundryPanel');h.float('kiroPanel');h.manager.opening('kiroPanel');
 h.doc.activeElement=h.panes.foundryPanel;h.root.classes.add('ide-compact');h.manager.compactChanged();
 assert.deepEqual(h.ids.filter(id=>!h.panes[id].hidden),['foundryPanel']);
 assert(h.ids.every(id=>h.panes[id].content==='unsaved'));
 h.root.classes.delete('ide-compact');h.manager.compactChanged();assert.deepEqual(h.ids.filter(id=>!h.panes[id].hidden),['foundryPanel']);
});
test('compact opening keeps exclusive navigation even for saved floating preferences',()=>{
 const h=fixture();h.float('kiroPanel');h.root.classes.add('ide-compact');h.manager.opening('kiroPanel');
 assert.deepEqual(h.ids.filter(id=>!h.panes[id].hidden),['kiroPanel']);
});
test('Escape closes the focused pane only, without invoking source navigation',()=>{
 const h=fixture();h.float('kiroPanel');let stopped=false;
 h.root.fire('keydown',{key:'Escape',target:h.panes.kiroPanel,preventDefault(){},stopPropagation(){stopped=true;}});
 assert(stopped);assert.deepEqual(h.closed.map(x=>x.id),['kiroPanel']);assert(h.doc.focusRestored);assert(!h.panes.gameLibraryPanel.hidden);
});
test('Escape remains with maximize, drag, dialogs and composing controls',()=>{
 for(const mode of ['ide-window-moving','ide-window-expanded','dialog','composing']){
  const h=fixture();h.root.classes.add(mode);
  h.root.fire('keydown',{key:'Escape',isComposing:mode==='composing',target:mode==='dialog'?{closest:()=>({})}:h.panes.kiroPanel,preventDefault(){throw Error('stolen');},stopPropagation(){}});
  assert.equal(h.closed.length,0);
 }
});

test('an inner widget can consume Escape before pane dismissal',()=>{
 const h=fixture();h.root.fire('keydown',{key:'Escape',defaultPrevented:true,target:h.panes.kiroPanel,preventDefault(){throw Error('stolen');},stopPropagation(){}});
 assert.equal(h.closed.length,0);
});
