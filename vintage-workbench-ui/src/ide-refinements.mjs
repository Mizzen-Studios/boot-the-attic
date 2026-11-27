import {installDockedWindows,WINDOW_PANES} from './ide-window-controls.mjs';
/** @typedef {{min:number,max:number}} SizeBounds */
/** @typedef {'x'|'y'} ResizeAxis */
/** @param {number} width @param {boolean} explorerVisible @param {number} [explorerWidth] @returns {SizeBounds} */
export function panelBounds(width, explorerVisible=true, explorerWidth=175) {
  const available=Math.max(0,width-56-(explorerVisible?explorerWidth:0)-220);
  return {min:Math.min(260,available),max:Math.min(720,available)};
}
/** @param {number} width @param {boolean} supportDocked @returns {SizeBounds} */
export function explorerBounds(width,supportDocked=false){
  const available=Math.max(0,width-56-220-(supportDocked?260:0));
  return {min:Math.min(145,available),max:Math.min(480,available)};
}
/** Reserve space for the source editor, tabs and toolbar. @param {number} height @returns {SizeBounds} */
export function outputBounds(height) {
  const available=Math.max(0,Math.min(600,height-200));
  return {min:Math.min(120,available),max:available};
}
/** @param {number} value @param {SizeBounds} bounds */
export function clampPanelWidth(value,bounds){return Math.round(Math.max(bounds.min,Math.min(bounds.max,value)));}

/**
 * Shared pointer/keyboard resize behavior for docked IDE panes.
 * @param {{grip:HTMLElement, root:HTMLElement, axis:ResizeAxis, direction?:1|-1, bounds:()=>SizeBounds,
 * getSize:()=>number, setSize:(size:number)=>void, update:()=>void}} options
 */
export function installResizeHandle({grip,root,axis,direction=-1,bounds,getSize,setSize,update}) {
  /** @type {{id:number,position:number,size:number,scale:number}|null} */
  let drag=null;
  /** @param {PointerEvent} event */
  const coordinate=event=>axis==='x'?event.clientX:event.clientY;
  function finish(){
    if(!drag)return;
    const id=drag.id;drag=null;grip.classList.remove('is-dragging');
    root.classList.remove('ide-panel-dragging');
    if(id!==undefined&&grip.hasPointerCapture?.(id)){try{grip.releasePointerCapture(id);}catch{/* Capture can end when a pane closes. */}}
  }
  /** @type {[string,EventListener][]} */
  const listeners=[];
  /** @param {string} name @param {EventListener} handler */
  function on(name,handler){grip.addEventListener(name,handler);listeners.push([name,handler]);}
  on('pointerdown',event=>{
    const e=/** @type {PointerEvent} */(event);
    if(e.button!==0||grip.hidden||drag)return;
    e.preventDefault();e.stopPropagation();
    const rect=root.getBoundingClientRect(),size=axis==='x'?root.clientWidth:root.clientHeight;
    const scale=(axis==='x'?rect.width:rect.height)/size;
    try{grip.setPointerCapture(e.pointerId);}catch{return;}
    drag={id:e.pointerId,position:coordinate(e),size:clampPanelWidth(getSize(),bounds()),scale:Number.isFinite(scale)&&scale>0?scale:1};
    root.classList.add('ide-panel-dragging');grip.classList.add('is-dragging');grip.focus();
  });
  on('pointermove',event=>{
    const e=/** @type {PointerEvent} */(event);
    if(drag?.id!==e.pointerId)return;
    e.preventDefault();e.stopPropagation();
    setSize(clampPanelWidth(drag.size+direction*(coordinate(e)-drag.position)/drag.scale,bounds()));update();
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])on(name,event=>{
    const e=/** @type {PointerEvent} */(event);if(drag?.id===e.pointerId){e.stopPropagation();finish();}
  });
  on('click',e=>e.stopPropagation());
  on('keydown',event=>{
    const e=/** @type {KeyboardEvent} */(event),increase=axis==='x'?(direction===1?'ArrowRight':'ArrowLeft'):'ArrowUp',decrease=axis==='x'?(direction===1?'ArrowLeft':'ArrowRight'):'ArrowDown';
    if(![increase,decrease,'Home','End','Escape'].includes(e.key)||grip.hidden)return;
    e.preventDefault();e.stopPropagation();
    if(e.key==='Escape'){
      const originalSize=drag?.size;
      finish();
      if(originalSize!==undefined){setSize(clampPanelWidth(originalSize,bounds()));update();}
      return;
    }
    const b=bounds();
    setSize(e.key==='Home'?b.min:e.key==='End'?b.max:clampPanelWidth(clampPanelWidth(getSize(),b)+(e.key===increase?1:-1)*(e.shiftKey?50:10),b));update();
  });
  return {finish,dispose(){finish();for(const[name,handler]of listeners)grip.removeEventListener(name,handler);}};
}

/** One shared column for support views; Output shares the same resize mechanics on its top edge.
 * @param {Document} doc
 */
export function installPanelResize(doc=globalThis.document) {
  const root=doc?.getElementById('workbenchScreen');if(!root)return;
  const panels=WINDOW_PANES.map(([id])=>id).filter(id=>id!=='ideOutput');
  /** @param {string} id @param {string} label @param {'vertical'|'horizontal'} orientation */
  function separator(id,label,orientation){
    const grip=doc.createElement('div');grip.className='ide-panel-resize';grip.id=id;grip.tabIndex=0;
    grip.setAttribute('role','separator');grip.setAttribute('aria-orientation',orientation);grip.setAttribute('aria-label',label);return grip;
  }
  const grip=separator('idePanelResize','Resize side panel','vertical');root.append(grip);
  const explorer=doc.getElementById('ideExplorer');
  const leftGrip=explorer?separator('ideExplorerResize','Resize left sidebar','vertical'):null;
  if(leftGrip){leftGrip.className+=' ide-explorer-resize';leftGrip.setAttribute('aria-controls','ideExplorer');root.append(leftGrip);}
  const workspace=doc.getElementById('ideWorkspace'),output=doc.getElementById('ideOutput');
  const outputGrip=workspace&&output?separator('ideOutputResize','Resize Output','horizontal'):null;
  if(outputGrip&&workspace&&output){outputGrip.className='ide-output-resize';workspace.insertBefore(outputGrip,output);}
  let width=390,height=190,leftWidth=250;
  const leftVisible=()=>!!explorer&&!root.classList.contains('explorer-hidden');
  const leftBounds=()=>explorerBounds(root.clientWidth,!grip.hidden);
  const bounds=()=>panelBounds(root.clientWidth,leftVisible(),clampPanelWidth(leftWidth,leftBounds()));
  /** @param {HTMLElement} handle @param {SizeBounds} b @param {number} value */
  function reflect(handle,b,value){
    handle.setAttribute('aria-valuemin',String(b.min));handle.setAttribute('aria-valuemax',String(b.max));handle.setAttribute('aria-valuenow',String(value));
    handle.setAttribute('aria-valuetext',`${value} pixels`);
  }
  function update(){
    const visiblePanels=panels.map(id=>doc.getElementById(id)).filter(p=>p&&!p.hidden);
    const panel=visiblePanels.find(p=>!p.classList.contains('ide-window-floating'))||visiblePanels[0];
    grip.hidden=Boolean(panel?.classList.contains('ide-window-floating'))||!panel||root.classList.contains('ide-compact')||root.classList.contains('ide-window-expanded');
    if(grip.hidden)supportResize.finish();
    if(grip.hidden&&doc.activeElement===grip)(/** @type {HTMLElement|null|undefined} */(panel?.querySelector?.('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])'))||doc.getElementById('source'))?.focus();
    if(panel)grip.setAttribute('aria-controls',panel.id);
    if(leftGrip){
      leftGrip.hidden=!leftVisible()||root.classList.contains('ide-compact')||root.classList.contains('ide-window-expanded');
      if(leftGrip.hidden){
        explorerResize?.finish();
        if(doc.activeElement===leftGrip)(doc.getElementById('ideFilesToggle')||doc.getElementById('source'))?.focus();
      }
      const limits=leftBounds(),size=clampPanelWidth(leftWidth,limits);
      root.style.setProperty('--ide-explorer-width',`${size}px`);reflect(leftGrip,limits,size);
    }
    const b=bounds(),value=clampPanelWidth(width,b);
    root.style.setProperty('--ide-support-width',`${value}px`);reflect(grip,b,value);
    if(outputGrip&&workspace&&output){
      const hidden=output.classList.contains('ide-window-floating')||root.classList.contains('ide-window-expanded')||output.hidden||(root.classList.contains('ide-compact')&&(Boolean(panel)||root.classList.contains('files-peek')));
      outputGrip.hidden=hidden;
      if(hidden){outputResize?.finish();if(doc.activeElement===outputGrip)(/** @type {HTMLElement|null|undefined} */(panel?.querySelector?.('button'))||doc.getElementById('source'))?.focus();}
      const limits=outputBounds(workspace.clientHeight),outputHeight=clampPanelWidth(height,limits);
      root.style.setProperty('--ide-output-height',`${outputHeight}px`);reflect(outputGrip,limits,outputHeight);
    }
  }
  const supportResize=installResizeHandle({grip,root,axis:'x',bounds,getSize:()=>width,setSize:value=>{width=value;},update});
  const explorerResize=leftGrip?installResizeHandle({grip:leftGrip,root,axis:'x',direction:1,bounds:leftBounds,getSize:()=>leftWidth,setSize:value=>{leftWidth=value;},update}):null;
  const outputResize=outputGrip&&workspace?installResizeHandle({grip:outputGrip,root:workspace,axis:'y',bounds:()=>outputBounds(workspace.clientHeight),getSize:()=>height,setSize:value=>{height=value;},update}):null;
  outputGrip?.setAttribute('aria-controls','ideOutput');
  const observer=new MutationObserver(update);observer.observe(root,{attributes:true,attributeFilter:['class']});
  for(const id of [...panels,'ideOutput']){const p=doc.getElementById(id);if(p)observer.observe(p,{attributes:true,attributeFilter:['hidden','class']});}
  const resize=new ResizeObserver(update);resize.observe(root);if(workspace)resize.observe(workspace);update();
  const disposeWindows=installDockedWindows({doc,root,onReset:id=>{if(id==='ideOutput')height=190;else width=390;update();}});
  return ()=>{disposeWindows();supportResize.dispose();explorerResize?.dispose();leftGrip?.remove();outputResize?.dispose();observer.disconnect();resize.disconnect();grip.remove();outputGrip?.remove();};
}
/** Activity rail keyboard model (VS Code style): arrows/Home/End move focus between visible rail buttons,
 * and icon-only buttons get an accessible name from title or visible text. Tab order is unchanged.
 * @param {Document} doc @returns {(()=>void)|undefined} */
export function installActivityRail(doc=globalThis.document){
  const rail=doc?.querySelector?.('#workbenchScreen .ide-activity');if(!rail)return;
  const buttons=()=>/** @type {HTMLElement[]} */([...rail.querySelectorAll('button')]).filter(b=>!b.hidden&&!b.disabled&&!b.closest('[hidden]'));
  function label(){
    for(const b of rail.querySelectorAll('button')){
      if(!b.hasAttribute('aria-label')&&!b.textContent?.trim()&&b.title)b.setAttribute('aria-label',b.title);
      for(const icon of b.querySelectorAll(':scope>svg'))if(!icon.hasAttribute('aria-hidden'))icon.setAttribute('aria-hidden','true');
    }
  }
  /** @param {Event} event */
  function onKey(event){
    const e=/** @type {KeyboardEvent} */(event);
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    const list=buttons(),at=list.indexOf(/** @type {HTMLElement} */(doc.activeElement));
    if(at<0||list.length<2)return;
    const compact=doc.getElementById('workbenchScreen')?.classList.contains('ide-compact');
    const next=compact?'ArrowRight':'ArrowDown',prev=compact?'ArrowLeft':'ArrowUp';
    const forward=e.key===next||(!compact&&e.key==='ArrowRight'),back=e.key===prev||(!compact&&e.key==='ArrowLeft');
    if(!forward&&!back&&e.key!=='Home'&&e.key!=='End')return;
    const to=forward?at+1:back?at-1:e.key==='Home'?0:list.length-1;
    e.preventDefault();list[(to+list.length)%list.length].focus();
  }
  /** Keep the active destination visible in the scrolling compact rail without scrolling any ancestor. */
  function reveal(){
    if(!doc.getElementById('workbenchScreen')?.classList.contains('ide-compact')||rail.scrollWidth<=rail.clientWidth)return;
    const active=rail.querySelector('button[aria-expanded="true"]');if(!active)return;
    const r=rail.getBoundingClientRect(),b=active.getBoundingClientRect();
    if(b.left<r.left||b.right>r.right)rail.scrollTo({left:rail.scrollLeft+(b.left+b.right)/2-(r.left+r.right)/2});
  }
  /** Publish which sides of the compact rail still hide destinations (data-more="start"|"end"|"both").
   * CSS draws the cue; it is absent when nothing is offscreen or outside compact mode. */
  function cue(){
    const root=doc.getElementById('workbenchScreen');
    let more='';
    if(root?.classList.contains('ide-compact')&&rail.scrollWidth-rail.clientWidth>1){
      const start=rail.scrollLeft>1,end=rail.scrollLeft+rail.clientWidth<rail.scrollWidth-1;
      more=start&&end?'both':start?'start':end?'end':'';
    }
    if(more)(/** @type {HTMLElement} */(rail)).dataset.more=more;else delete (/** @type {HTMLElement} */(rail)).dataset.more;
  }
  label();reveal();cue();rail.addEventListener('keydown',onKey);rail.addEventListener('scroll',cue,{passive:true});
  const observer=new MutationObserver(()=>{label();reveal();cue();});observer.observe(rail,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-expanded']});
  const screen=doc.getElementById('workbenchScreen');
  const classes=screen?new MutationObserver(()=>{reveal();cue();}):null;classes?.observe(screen,{attributes:true,attributeFilter:['class']});
  const sizes=typeof ResizeObserver==='function'?new ResizeObserver(cue):null;sizes?.observe(rail);
  return ()=>{rail.removeEventListener('keydown',onKey);rail.removeEventListener('scroll',cue);observer.disconnect();classes?.disconnect();sizes?.disconnect();delete (/** @type {HTMLElement} */(rail)).dataset.more;};
}
if(globalThis.document){installPanelResize();installActivityRail();}
