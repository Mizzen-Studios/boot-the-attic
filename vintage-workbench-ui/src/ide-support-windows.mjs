/** Coordinate existing pane controllers without recreating their state. */
export function createSupportWindowCoordinator({doc,root,controllers}){
 const WindowEvent=doc.defaultView?.CustomEvent||globalThis.CustomEvent;
 let activeId=null,compact=root.classList.contains('ide-compact');
 const entries=()=>Object.entries(controllers()).map(([id,controller])=>({id,controller,pane:doc.getElementById(id)})).filter(e=>e.pane&&e.controller);
 const floating=e=>e.pane.getAttribute('data-window-floating')==='true';
 const close=e=>e.controller.setOpen(false,{restoreFocus:false});
 function opening(id){
  activeId=id;
  if(typeof WindowEvent==='function')root.dispatchEvent(new WindowEvent('second-life:support-opening',{detail:{id}}));
  const all=entries(),incoming=all.find(e=>e.id===id),small=root.classList.contains('ide-compact');
  const incomingFloats=Boolean(incoming&&floating(incoming));
  for(const e of all)if(e.id!==id&&!e.pane.hidden&&(small||(!incomingFloats&&!floating(e))))close(e);
 }
 function compactChanged(){
  const next=root.classList.contains('ide-compact');if(next===compact)return;compact=next;
  if(!compact)return;
  const visible=entries().filter(e=>!e.pane.hidden);
  const keep=visible.find(e=>e.pane.contains(doc.activeElement))||visible.find(e=>e.id===activeId)||visible[0];
  activeId=keep?.id||null;
  for(const e of visible)if(e!==keep)close(e);
 }
 const focused=event=>{const e=entries().find(e=>!e.pane.hidden&&e.pane.contains(event.target));if(e)activeId=e.id;};
 const dock=event=>{if(entries().some(e=>e.id===event.detail?.id))opening(event.detail.id);};
 const escape=event=>{
  if(event.key!=='Escape'||event.isComposing||event.defaultPrevented||root.classList.contains('ide-window-moving')||root.classList.contains('ide-window-expanded')||event.target?.closest?.('dialog'))return;
  const e=entries().find(e=>!e.pane.hidden&&e.pane.contains(event.target));if(!e)return;
  event.preventDefault();event.stopPropagation();close(e);
  (doc.querySelector?.('.ide-activity [aria-controls="'+e.id+'"]')||doc.getElementById('source'))?.focus();
 };
 root.addEventListener('focusin',focused);root.addEventListener('second-life:window-docked',dock);root.addEventListener('keydown',escape);
 const observer=typeof MutationObserver==='function'?new MutationObserver(compactChanged):null;
 observer?.observe(root,{attributes:true,attributeFilter:['class']});
 return {opening,compactChanged,dispose(){observer?.disconnect();root.removeEventListener('focusin',focused);root.removeEventListener('second-life:window-docked',dock);root.removeEventListener('keydown',escape);}};
}
