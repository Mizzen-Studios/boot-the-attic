import {setWindowIcon} from './ide-window-icons.mjs';
import {installFloatingWindows} from './ide-floating-windows.mjs';
/** Shared maximize/restore for existing docked panes. Never reparents content. */
export const WINDOW_PANES=[
 ['foundryPanel','Create'],['gameLibraryPanel','Library'],['learningPanel','Learning'],
 ['creationGuide','Guide'],['remixGuide','Remix'],['kiroPanel','Kiro'],['ideOutput','Output'],
];
/** @param {{doc:Document,root:HTMLElement,onReset:(id:string)=>void}} options */
export function installDockedWindows({doc,root,onReset}) {
 const workspace=doc.getElementById('ideWorkspace');
 const entries=WINDOW_PANES.flatMap(([id,label])=>{
  const pane=doc.getElementById(id);if(!pane)return [];
  const bar=doc.createElement('div');bar.className='ide-pane-actions';
  bar.setAttribute('role','group');bar.setAttribute('aria-label',label+' window controls');
  const maximize=doc.createElement('button'),reset=doc.createElement('button');
  for(const button of [maximize,reset]){button.type='button';button.setAttribute('aria-controls',id);}
  setWindowIcon(doc,reset,'reset','Reset '+label+' size');
  setWindowIcon(doc,maximize,'maximize','Maximize '+label);
  maximize.setAttribute('aria-pressed','false');
  bar.append(maximize,reset);
  const heading=pane.querySelector?.('[data-ide-window-header]');
  const close=heading?.querySelector('button[data-ide-window-close]');
  let originalClose=null;
  if(heading&&close){
   originalClose={text:close.textContent,label:close.getAttribute('aria-label'),title:close.getAttribute('title')};
   setWindowIcon(doc,close,'close',close.getAttribute('aria-label')||'Close '+label);
   heading.insertBefore(bar,close);
  }else pane.insertBefore(bar,pane.firstChild);

  return [{id,label,pane,bar,maximize,reset,close,originalClose}];
 });
 /** @type {typeof entries[number]|null} */
 let active=null;
 /** Layout mode the active window was expanded in; a mode change restores it. */
 let activeCompact=false;
 /** @type {Map<HTMLElement,boolean>} */
 const suppressed=new Map();
 /** @param {HTMLElement|null} element */
 function suppress(element){
  if(!element||suppressed.has(element))return;
  suppressed.set(element,element.inert);element.inert=true;element.classList.add('ide-window-suppressed');
 }
 function restore(focus=false){
  if(!active)return;
  const previous=active;active=null;
  for(const [element,inert] of suppressed){element.inert=inert;element.classList.remove('ide-window-suppressed');}
  suppressed.clear();previous.pane.classList.remove('ide-window-maximized');
  workspace?.classList.remove('ide-window-workspace');
  root.classList.remove('ide-window-expanded');
  setWindowIcon(doc,previous.maximize,'maximize','Maximize '+previous.label);
  previous.maximize.setAttribute('aria-pressed','false');
  if(focus&&!previous.pane.hidden)previous.maximize.focus();
 }
 function expand(entry){
  const compact=root.classList.contains('ide-compact');
  // Compact layouts only expose the Output view; other panes already fill the row.
  if(entry.pane.hidden||(compact&&entry.id!=='ideOutput'))return;
  if(active===entry){restore(true);return;}restore();
  active=entry;activeCompact=compact;root.classList.add('ide-window-expanded');entry.pane.classList.add('ide-window-maximized');
  const explorer=doc.getElementById('ideExplorer');suppress(explorer);
  for(const other of entries)if(other!==entry&&other.id!=='ideOutput')suppress(other.pane);
  if(entry.id==='ideOutput'){
   workspace?.classList.add('ide-window-workspace');
   for(const child of Array.from(workspace?.children||[]))if(child!==entry.pane)suppress(/** @type {HTMLElement} */(child));
  }else suppress(workspace);
  setWindowIcon(doc,entry.maximize,'restore','Restore '+entry.label);
  entry.maximize.setAttribute('aria-pressed','true');entry.maximize.focus();
 }
 const listeners=entries.map(entry=>{
  const toggle=()=>expand(entry),reset=()=>{restore();onReset(entry.id);entry.reset.focus();};
  entry.maximize.addEventListener('click',toggle);entry.reset.addEventListener('click',reset);
  return ()=>{entry.maximize.removeEventListener('click',toggle);entry.reset.removeEventListener('click',reset);entry.bar.remove();if(entry.close&&entry.originalClose){
    const {close,originalClose}=entry;close.textContent=originalClose.text;close.classList.remove('ide-window-icon');delete close.dataset.windowIcon;
    for(const [attr,value] of [['title',originalClose.title],['aria-label',originalClose.label]])if(value===null)close.removeAttribute(attr);else close.setAttribute(attr,value);
   }};
 });
 const escape=event=>{
  if(active&&!event.isComposing&&(event.ctrlKey||event.metaKey)&&['f','p','g','b'].includes(event.key.toLowerCase())){restore();return;}
  if(event.key!=='Escape'||event.isComposing||event.defaultPrevented||!active||event.target?.closest?.('dialog')||!active.pane.contains(event.target))return;
  event.preventDefault();event.stopPropagation();restore(true);
 };
 root.addEventListener('keydown',escape,true);
 const navigate=event=>{if(active&&event.target?.closest?.('.ide-activity button'))restore();};
 root.addEventListener('click',navigate,true);
 const supportOpening=()=>restore();root.addEventListener('second-life:support-opening',supportOpening);
 const observer=new MutationObserver(records=>{
  // Existing navigation owns pane visibility. Restore before a newly opened
  // pane can be obscured; responsive transitions never discard preferred sizes.
  if(active&&(active.pane.hidden||root.classList.contains('ide-compact')!==activeCompact||
   records.some(record=>record.attributeName==='hidden'&&record.target!==active.pane&&!record.target.hidden))){
   const previous=active,compact=root.classList.contains('ide-compact'),wasCompact=activeCompact;
   const focused=previous.pane.contains(doc.activeElement)||doc.activeElement===doc.body||!doc.activeElement,inBar=previous.bar.contains(doc.activeElement);
   restore();
   if(previous.pane.hidden){
    // Closing a maximized window returns focus to the control that reopens it.
    if(focused&&previous.id==='ideOutput')doc.getElementById('ideOutputToggle')?.focus();
   }else if(compact&&!wasCompact&&inBar){
    const next=Array.from(previous.pane.querySelectorAll('button,input,select,textarea,[tabindex]')).find(el=>!previous.bar.contains(el)&&!el.disabled&&!el.hidden);
    next?.focus();
   }
  }
 });
 observer.observe(root,{attributes:true,attributeFilter:['class']});
 for(const {pane} of entries)observer.observe(pane,{attributes:true,attributeFilter:['hidden']});
 const disposeFloating=installFloatingWindows({doc,root,entries,beforeChange:()=>restore()});
 return ()=>{disposeFloating();restore();observer.disconnect();root.removeEventListener('keydown',escape,true);root.removeEventListener('click',navigate,true);root.removeEventListener('second-life:support-opening',supportOpening);for(const cleanup of listeners)cleanup();};
}
