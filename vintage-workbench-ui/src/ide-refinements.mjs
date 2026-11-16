/** Resize the support column without moving controls out of the monitor. */
export function panelBounds(width, explorerVisible=true) {
  const available=Math.max(0,width-56-(explorerVisible?175:0)-220);
  return {min:Math.min(260,available),max:Math.min(720,available)};
}
export function clampPanelWidth(value,bounds){return Math.round(Math.max(bounds.min,Math.min(bounds.max,value)));}
export function installPanelResize(doc=globalThis.document) {
  const root=doc?.getElementById('workbenchScreen');if(!root)return;
  const panels=['foundryPanel','learningPanel','creationGuide','remixGuide','kiroPanel'];
  const grip=doc.createElement('div');grip.className='ide-panel-resize';grip.id='idePanelResize';grip.tabIndex=0;
  grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');grip.setAttribute('aria-label','Resize side panel');
  root.append(grip);let width=390,drag=null;
  const bounds=()=>panelBounds(root.clientWidth,!root.classList.contains('explorer-hidden'));
  function update(){
    const panel=panels.map(id=>doc.getElementById(id)).find(p=>p&&!p.hidden);
    grip.hidden=!panel||root.classList.contains('ide-compact');
    if(grip.hidden&&drag)finish();
    if(grip.hidden&&doc.activeElement===grip)(panel?.querySelector?.('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])')||doc.getElementById('source'))?.focus();
    if(panel)grip.setAttribute('aria-controls',panel.id);
    const b=bounds(),value=clampPanelWidth(width,b);
    root.style.setProperty('--ide-support-width',`${value}px`);
    grip.setAttribute('aria-valuemin',String(b.min));grip.setAttribute('aria-valuemax',String(b.max));grip.setAttribute('aria-valuenow',String(value));
  }
  function finish(){const id=drag?.id;drag=null;root.classList.remove('ide-panel-dragging');if(id!==undefined&&grip.hasPointerCapture?.(id))grip.releasePointerCapture(id);}
  grip.addEventListener('pointerdown',e=>{if(e.button!==0||grip.hidden||drag)return;e.preventDefault();e.stopPropagation();const rect=root.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,width:clampPanelWidth(width,bounds()),scale:rect.width/root.clientWidth||1};grip.setPointerCapture(e.pointerId);root.classList.add('ide-panel-dragging');grip.focus();});
  grip.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;e.preventDefault();e.stopPropagation();width=clampPanelWidth(drag.width+(drag.x-e.clientX)/drag.scale,bounds());update();});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(event,e=>{if(drag?.id===e.pointerId){e.stopPropagation();finish();}});
  grip.addEventListener('click',e=>e.stopPropagation());
  grip.addEventListener('keydown',e=>{const b=bounds();if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(e.key))return;e.preventDefault();e.stopPropagation();if(e.key==='Escape'){finish();return;}width=e.key==='Home'?b.min:e.key==='End'?b.max:clampPanelWidth(clampPanelWidth(width,b)+(e.key==='ArrowLeft'?1:-1)*(e.shiftKey?50:10),b);update();});
  const observer=new MutationObserver(update);observer.observe(root,{attributes:true,attributeFilter:['class']});for(const id of panels){const p=doc.getElementById(id);if(p)observer.observe(p,{attributes:true,attributeFilter:['hidden']});}
  const resize=new ResizeObserver(update);resize.observe(root);update();
  return ()=>{finish();observer.disconnect();resize.disconnect();grip.remove();};
}
if(globalThis.document)installPanelResize();
