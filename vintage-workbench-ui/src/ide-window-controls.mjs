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
  reset.textContent='Reset size';reset.setAttribute('aria-label','Reset '+label+' size');
  maximize.textContent='Maximize';maximize.setAttribute('aria-label','Maximize '+label);
  maximize.setAttribute('aria-pressed','false');
  bar.append(maximize,reset);pane.insertBefore(bar,pane.firstChild);
  return [{id,label,pane,bar,maximize,reset}];
 });
 /** @type {typeof entries[number]|null} */
 let active=null;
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
  previous.maximize.textContent='Maximize';previous.maximize.setAttribute('aria-label','Maximize '+previous.label);
  previous.maximize.setAttribute('aria-pressed','false');
  if(focus&&!previous.pane.hidden)previous.maximize.focus();
 }
 function expand(entry){
  if(entry.pane.hidden||root.classList.contains('ide-compact'))return;
  if(active===entry){restore(true);return;}restore();
  active=entry;root.classList.add('ide-window-expanded');entry.pane.classList.add('ide-window-maximized');
  const explorer=doc.getElementById('ideExplorer');suppress(explorer);
  for(const other of entries)if(other!==entry&&other.id!=='ideOutput')suppress(other.pane);
  if(entry.id==='ideOutput'){
   workspace?.classList.add('ide-window-workspace');
   for(const child of Array.from(workspace?.children||[]))if(child!==entry.pane)suppress(/** @type {HTMLElement} */(child));
  }else suppress(workspace);
  entry.maximize.textContent='Restore';entry.maximize.setAttribute('aria-label','Restore '+entry.label);
  entry.maximize.setAttribute('aria-pressed','true');entry.maximize.focus();
 }
 const listeners=entries.map(entry=>{
  const toggle=()=>expand(entry),reset=()=>{restore();onReset(entry.id);entry.reset.focus();};
  entry.maximize.addEventListener('click',toggle);entry.reset.addEventListener('click',reset);
  return ()=>{entry.maximize.removeEventListener('click',toggle);entry.reset.removeEventListener('click',reset);entry.bar.remove();};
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
  if(active&&(active.pane.hidden||root.classList.contains('ide-compact')||
   records.some(record=>record.attributeName==='hidden'&&record.target!==active.pane&&!record.target.hidden))){
   const previous=active,compact=root.classList.contains('ide-compact'),focused=active.bar.contains(doc.activeElement);
   restore();
   if(compact&&focused&&!previous.pane.hidden){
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
