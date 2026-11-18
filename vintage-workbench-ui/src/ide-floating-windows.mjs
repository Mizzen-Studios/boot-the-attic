export const LAYOUT_KEY='second-life.ide-windows.v1';
/** Clamp a preferred rectangle without mutating it when the viewport shrinks. */
export function fitWindow(rect,area){
 const width=Math.min(area.width,Math.max(Math.min(280,area.width),rect.width));
 const height=Math.min(area.height,Math.max(Math.min(200,area.height),rect.height));
 return {x:Math.max(area.x,Math.min(area.x+area.width-width,rect.x)),y:Math.max(area.y,Math.min(area.y+area.height-height,rect.y)),width,height};
}
export function readLayout(raw,ids){
 const result={};try{
  if(typeof raw!=='string'||raw.length>16384)return result;
  const data=JSON.parse(raw);if(data.version!==1||!data.panes||typeof data.panes!=='object')return result;
  for(const id of ids){
   const p=data.panes[id];
   if(p&&typeof p.floating==='boolean'&&['x','y','width','height'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=10000)&&p.width>0&&p.height>0)
    result[id]={floating:p.floating,x:p.x,y:p.y,width:p.width,height:p.height};
  }
 }catch{/* Invalid preferences never block the workspace. */}
 return result;
}
/** Pane contents stay under their original owners; only layout styles change. */
export function installFloatingWindows({doc,root,entries,beforeChange}){
 let storage;try{storage=doc.defaultView?.localStorage;}catch{}
 let preferences={};try{preferences=readLayout(storage?.getItem(LAYOUT_KEY),entries.map(e=>e.id));}catch{}
 let drag=null,front=null,order=[],visibleIds=new Set();
 const WindowEvent=doc.defaultView?.CustomEvent||globalThis.CustomEvent;
 function activate(id){order=order.filter(value=>value!==id);order.push(id);front=id;}
 const cleanups=[];
 const setClass=(el,name,on)=>{if(el.classList.contains(name)!==on)el.classList[on?'add':'remove'](name);};
 const area=()=>{const y=Math.max(44,root.querySelector?.('.ide-titlebar')?.offsetHeight||0);return {x:56,y,
  width:Math.max(0,root.clientWidth-68),height:Math.max(0,root.clientHeight-y-80)};};
 const preferred=entry=>preferences[entry.id]??{floating:false,x:Math.max(56,root.clientWidth-520),y:70,width:460,height:450};
 const visible=entry=>!entry.pane.hidden&&!root.classList.contains('ide-compact')&&!entry.pane.classList.contains('ide-window-maximized')&&preferred(entry).floating;
 function save(){try{storage?.setItem(LAYOUT_KEY,JSON.stringify({version:1,panes:preferences}));}catch{/* In-memory placement remains usable if browser storage is unavailable. */}}
 function finish(cancel=false){
  if(!drag)return;const previous=drag;drag=null;
  if(cancel)preferences[previous.entry.id]=previous.preference;
  try{if(previous.handle.hasPointerCapture?.(previous.id))previous.handle.releasePointerCapture(previous.id);}catch{}
  setClass(root,'ide-window-moving',false);if(!cancel)save();
 }
 function sync(){
  if(drag&&!visible(drag.entry))finish(true);
  const current=entries.filter(visible).map(entry=>entry.id);
  for(const id of current)if(!visibleIds.has(id))activate(id);
  order=order.filter(id=>current.includes(id));front=order.at(-1)||null;visibleIds=new Set(current);
  let support=false,output=false,docked=false;
  for(const entry of entries){
   const floating=visible(entry),p=fitWindow(preferred(entry),area());
   entry.pane.setAttribute('data-window-floating',String(preferred(entry).floating));
   if(entry.id!=='ideOutput'&&!entry.pane.hidden&&!floating)docked=true;
   setClass(entry.pane,'ide-window-floating',floating);
   setClass(entry.pane,'ide-window-front',floating&&front===entry.id);
   if(floating){if(entry.id==='ideOutput')output=true;else support=true;}
   for(const [key,value] of Object.entries(p))entry.pane.style?.setProperty('--float-'+key,value+'px');
   entry.reset.textContent=preferred(entry).floating?'Reset window':'Reset size';
   entry.reset.setAttribute('aria-label','Reset '+entry.label+(preferred(entry).floating?' window':' size'));
   entry.float.textContent=preferred(entry).floating?'Dock':'Float';
   entry.float.setAttribute('aria-label',(preferred(entry).floating?'Dock ':'Float ')+entry.label);
   entry.float.setAttribute('aria-pressed',String(preferred(entry).floating));
   if(!floating&&([entry.move,entry.resize,entry.float,entry.adjust].includes(doc.activeElement)||entry.adjustPanel.contains(doc.activeElement))&&root.classList.contains('ide-compact')&&!entry.pane.hidden){
    const next=Array.from(entry.pane.querySelectorAll('button,input,select,textarea,[tabindex]')).find(el=>!entry.bar.contains(el)&&!el.disabled&&!el.hidden);
    next?.focus();
   }
   entry.move.hidden=entry.resize.hidden=entry.adjust.hidden=!floating;
   if(!floating){entry.adjustPanel.hidden=true;entry.adjust.setAttribute('aria-expanded','false');}
   entry.move.setAttribute('aria-label','Move '+entry.label+' window, x '+Math.round(p.x)+', y '+Math.round(p.y));
   entry.resize.setAttribute('aria-label','Resize '+entry.label+' window, '+Math.round(p.width)+' by '+Math.round(p.height)+' pixels');
  }
  setClass(root,'ide-support-floating',support&&!docked);setClass(root,'ide-output-floating',output);
 }
 function on(el,name,fn,capture){el.addEventListener(name,fn,capture);cleanups.push(()=>el.removeEventListener(name,fn,capture));}
 for(const entry of entries){
  for(const name of ['float','move','resize']){
   const button=doc.createElement('button');button.type='button';entry[name]=button;entry.bar.append(button);
   button.setAttribute('aria-controls',entry.id);
   if(name!=='float'){button.textContent=name==='move'?'Move':'Resize';button.className='ide-float-handle';
    button.setAttribute('aria-label',(name==='move'?'Move ':'Resize ')+entry.label+' window');
    button.title='Drag or use arrow keys; Shift for larger steps. Escape cancels a drag.';}
  }
  entry.adjust=doc.createElement('button');entry.adjust.type='button';entry.adjust.textContent='Adjust window';
  entry.adjust.setAttribute('aria-label','Adjust '+entry.label+' position and size without dragging');
  entry.adjustPanel=doc.createElement('div');entry.adjustPanel.className='ide-window-adjust';entry.adjustPanel.id=entry.id+'-window-adjust';entry.adjustPanel.hidden=true;
  entry.adjustPanel.setAttribute('role','group');entry.adjustPanel.setAttribute('aria-label',entry.label+' position and size');
  entry.adjust.setAttribute('aria-controls',entry.adjustPanel.id);entry.adjust.setAttribute('aria-expanded','false');
  const fields={};
  for(const [key,label] of [['x','Left'],['y','Top'],['width','Width'],['height','Height']]){
   const row=doc.createElement('label'),input=doc.createElement('input');row.textContent=label+' (px)';
   input.type='number';input.min=key==='width'||key==='height'?'1':'0';input.max='10000';input.step='1';input.inputMode='decimal';
   input.setAttribute('aria-label',entry.label+' '+label.toLowerCase()+' in pixels');fields[key]=input;row.append(input);entry.adjustPanel.append(row);
  }
  const apply=doc.createElement('button'),cancel=doc.createElement('button'),notice=doc.createElement('span');
  apply.type=cancel.type='button';apply.textContent='Apply';cancel.textContent='Cancel';notice.setAttribute('role','status');
  entry.adjustPanel.append(apply,cancel,notice);entry.bar.append(entry.adjust,entry.adjustPanel);
  const closeAdjust=()=>{entry.adjustPanel.hidden=true;entry.adjust.setAttribute('aria-expanded','false');entry.adjust.focus();};
  on(entry.adjust,'click',()=>{
   if(!visible(entry))return;finish(true);
   if(!entry.adjustPanel.hidden){closeAdjust();sync();return;}
   const rect=fitWindow(preferred(entry),area());for(const key of Object.keys(fields))fields[key].value=String(Math.round(rect[key]));
   notice.textContent='Enter position and size, then Apply. Values fit within the workspace.';
   entry.adjustPanel.hidden=false;entry.adjust.setAttribute('aria-expanded','true');activate(entry.id);sync();fields.x.focus();
  });
  on(apply,'click',()=>{
   if(!visible(entry)||entry.adjustPanel.hidden)return;
   const rect={};for(const [key,input] of Object.entries(fields)){
    const value=Number(input.value);
    if(!input.value.trim()||!Number.isFinite(value)||value<Number(input.min)||value>10000){notice.textContent='Enter valid numbers from '+input.min+' to 10000.';input.focus();return;}
    rect[key]=value;
   }
   finish(true);preferences[entry.id]={...fitWindow(rect,area()),floating:true};activate(entry.id);save();closeAdjust();sync();
  });
  on(cancel,'click',closeAdjust);
  on(entry.adjustPanel,'keydown',event=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopPropagation();closeAdjust();}});
  on(entry.float,'click' ,()=>{finish(true);beforeChange();preferences[entry.id]={...preferred(entry),floating:!preferred(entry).floating};activate(entry.id);save();sync();
   if(!preferred(entry).floating&&typeof WindowEvent==='function')root.dispatchEvent(new WindowEvent('second-life:window-docked',{detail:{id:entry.id}}));
   entry.float.focus();});
  on(entry.reset,'click',()=>{if(preferred(entry).floating){preferences[entry.id]={floating:true,x:56,y:70,width:460,height:450};save();sync();}});
  for(const mode of ['move','resize']){
   const handle=entry[mode];
   on(handle,'pointerdown',event=>{
    if(event.button!==0||drag||!visible(entry))return;
    event.preventDefault();event.stopPropagation();
    try{handle.setPointerCapture(event.pointerId);}catch{return;}
    const bounds=root.getBoundingClientRect();
    drag={entry,handle,mode,id:event.pointerId,x:event.clientX,y:event.clientY,rect:fitWindow(preferred(entry),area()),preference:{...preferred(entry)},
     sx:bounds.width/root.clientWidth||1,sy:bounds.height/root.clientHeight||1};
    activate(entry.id);setClass(root,'ide-window-moving',true);handle.focus();sync();
   });
   on(handle,'pointermove',event=>{
    if(!drag||drag.id!==event.pointerId||drag.handle!==handle)return;
    event.preventDefault();event.stopPropagation();
    const dx=(event.clientX-drag.x)/drag.sx,dy=(event.clientY-drag.y)/drag.sy;
    const rect={...drag.rect};
    if(mode==='move'){rect.x+=dx;rect.y+=dy;}else{rect.width+=dx;rect.height+=dy;}
    preferences[entry.id]={...fitWindow(rect,area()),floating:true};sync();
   });
   on(handle,'pointerup',event=>{if(drag?.id===event.pointerId){event.stopPropagation();finish();sync();}});
   for(const type of ['pointercancel','lostpointercapture'])on(handle,type,event=>{if(drag?.id===event.pointerId){finish(true);sync();}});
   on(handle,'keydown',event=>{
    if(event.isComposing||!visible(entry))return;
    if(event.key==='Escape'&&drag){event.preventDefault();event.stopPropagation();finish(true);sync();return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();finish();
    const rect=fitWindow(preferred(entry),area()),step=event.shiftKey?50:10;
    const horizontal=event.key==='ArrowLeft'||event.key==='ArrowRight',delta=['ArrowLeft','ArrowUp'].includes(event.key)?-step:step;
    rect[mode==='move'?(horizontal?'x':'y'):(horizontal?'width':'height')]+=delta;
    preferences[entry.id]={...fitWindow(rect,area()),floating:true};activate(entry.id);save();sync();
   });
  }
  on(entry.pane,'pointerdown',()=>{if(visible(entry)){activate(entry.id);sync();}});
  on(entry.pane,'focusin',()=>{if(visible(entry)){activate(entry.id);sync();}});
 }
 on(root,'second-life:support-opening',event=>{if(entries.some(entry=>entry.id===event.detail?.id)){activate(event.detail.id);if(currentlyVisible(event.detail.id))sync();}});
 function currentlyVisible(id){return entries.some(entry=>entry.id===id&&visible(entry));}
 const mutation=new MutationObserver(sync);mutation.observe(root,{attributes:true,attributeFilter:['class']});
 for(const {pane} of entries)mutation.observe(pane,{attributes:true,attributeFilter:['hidden','class']});
 const resizeObserver=new ResizeObserver(sync);resizeObserver.observe(root);sync();
 return ()=>{finish(true);mutation.disconnect();resizeObserver.disconnect();for(const cleanup of cleanups)cleanup();
  for(const e of entries){for(const name of ['float','move','resize','adjust','adjustPanel'])e[name].remove();setClass(e.pane,'ide-window-floating',false);setClass(e.pane,'ide-window-front',false);}
  setClass(root,'ide-support-floating',false);setClass(root,'ide-output-floating',false);
 };
}
