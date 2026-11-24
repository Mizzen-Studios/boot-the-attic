// Shared editor chrome for native debugger adapters. A source marker doesn't
// become a CPU breakpoint until the current binary supplies an exact mapping.
/** @typedef {{fileId:string,path:string,line:number,source?:string}} SourcePosition */
/** @typedef {{fileId:string,path:string,line:number,text:string}} SourceAnchor */
/** @typedef {{key:string,enabled:boolean,ready:boolean,engine:object|null,positions:Map<number,SourcePosition>,location:SourcePosition|null,
 *  points:(addresses:number[])=>boolean,stop?:string}} DebugContext */

export function resolveDebugMarkers(anchors, addresses, locations) {
  /** @type {Map<string,number[]>} */
  const byLine=new Map();
  for(const [address,at] of locations) {
    const key=at.fileId+':'+at.line;
    const list=byLine.get(key)||[];
    list.push(address);byLine.set(key,list);
  }
  const bound=anchors.map(anchor=>byLine.get(anchor.fileId+':'+anchor.line)||[]);
  const combined=[...new Set([...addresses,...bound.flat()])];
  return {bound,combined};
}

export function bindIdeDebug({document:doc,context,getFileId,getFile,follow,build,stop}) {
  const $=id=>doc.getElementById(id);
  const tabs=[$('ideOutputLogTab'),$('ideOutputDebugTab')];
  const panels=[$('ideOutputLogBody'),$('ideOutputDebugBody')];
  const list=$('ideDebugBreakpointList'), root=$('workbenchScreen');
  const note=$('ideDebugMarkerStatus');
  /** @type {Map<string,SourceAnchor[]>} */
  const markers=new Map();
  /** @type {Map<string,number[]>} */
  const raw=new Map();
  let selected=0,followed=null,lastList='',rendering=false,appliedEngine=null,appliedPoints=null;
  const panes=[['source','idePrimaryDebugGutter','idePrimaryDebugLine'],['ideSecondarySource','ideSecondaryDebugGutter','ideSecondaryDebugLine']].map(([id,gutter,line])=>({
    editor:$(id),gutter:$(gutter),highlight:$(line),last:'',metrics:null,location:null,markers:new Map()
  }));
  function select(index, focus=false) {
    selected=index;
    tabs.forEach((tab,i)=>{
      tab.tabIndex=i===index?0:-1;tab.setAttribute('aria-selected',String(i===index));
      panels[i].hidden=i!==index;
    });
    if(focus)tabs[index].focus();
  }
  function validAnchors(anchors) {
    /** @type {Map<string,string[]>} */
    const lines=new Map();
    return anchors.filter(anchor=>{
      if(!lines.has(anchor.fileId))lines.set(anchor.fileId,getFile(anchor.fileId)?.source.split('\n')||[]);
      return lines.get(anchor.fileId)[anchor.line-1]===anchor.text;
    });
  }
  function state() {
    const c=context(), all=markers.get(c.key)||[];
    const active=validAnchors(all);
    const mapped=resolveDebugMarkers(active, raw.get(c.key)||[],c.positions);
    const byAnchor=new Map(active.map((anchor,i)=>[anchor,mapped.bound[i]]));
    return {c,all,mapped,byAnchor};
  }
  function apply({c,mapped}) {
    if(mapped.combined.length>32) { note.textContent='Use up to 32 native breakpoint addresses.';return false; }
    if(!c.ready){appliedEngine=null;appliedPoints=null;return true;}
    const signature=mapped.combined.join(',');
    if(c.engine===appliedEngine&&signature===appliedPoints)return true;
    if(!c.points(mapped.combined)) { note.textContent='Breakpoints could not be armed.';return false; }
    appliedEngine=c.engine;appliedPoints=signature;return true;
  }
  function setManual(addresses) {
    const {c}=state(), previous=raw.get(c.key);
    raw.set(c.key,[...addresses]);
    if(!apply(state())){raw.set(c.key,previous||[]);return false;}
    render();return true;
  }
  function resetSession() {
    raw.delete(context().key); followed=null;appliedEngine=null;appliedPoints=null;note.textContent='';
  }
  function toggle(pane,line) {
    const {c,all}=state();
    if(!c.enabled)return;
    const id=getFileId(pane.editor.id), file=getFile(id);
    const value=file?.source.split('\n')[line-1];if(value===undefined)return;
    const i=all.findIndex(at=>at.fileId===id&&at.line===line);
    const next=i<0?[...all,{fileId:id,path:file.path,line,text:value}]:all.filter((_,index)=>index!==i);
    if(next.length>32){note.textContent='Use up to 32 source markers.';return;}
    markers.set(c.key,next);
    if(!apply(state()))markers.set(c.key,all);else note.textContent='';
    render();
  }
  function measure(pane) {
    if(!doc.defaultView?.getComputedStyle)return null;
    const style=doc.defaultView.getComputedStyle(pane.editor);
    const height=parseFloat(style.lineHeight),padding=parseFloat(style.paddingTop);
    return height>0&&Number.isFinite(padding)?{height,padding}:null;
  }
  function place(pane,location) {
    if(!pane.metrics)return;
    const {height,padding}=pane.metrics;
    const top=line=>padding+height*(line-1)-(pane.editor.scrollTop||0);
    for(const [line,node] of pane.markers)node.style.transform=`translateY(${top(line)}px)`;
    if(location) {
      pane.highlight.style.transform=`translateY(${top(location.line)}px)`;
      pane.highlight.style.height=`${height}px`;
    }
  }
  function renderPane(pane,s) {
    const file=getFileId(pane.editor.id);
    const location=s.c.location?.fileId===file?s.c.location:null;
    const marks=s.all.filter(x=>x.fileId===file).map(x=>[x.line,!!s.byAnchor.get(x)?.length&&s.c.ready]);
    pane.location=location;pane.gutter.hidden=!s.c.enabled;
    pane.highlight.hidden=!location;
    if(!s.c.enabled&&!location&&!pane.last)return;
    pane.metrics=measure(pane);
    const signature=JSON.stringify([marks,location?.line,pane.metrics?.height]);
    if(signature!==pane.last){
      pane.last=signature;pane.markers.clear();
      const nodes=marks.map(([line,bound])=>{
        const node=doc.createElement('span');node.className=bound?'debug-dot is-bound':'debug-dot';
        if(pane.metrics)node.style.height=`${pane.metrics.height}px`;
        pane.markers.set(line,node);return node;
      });
      pane.gutter.replaceChildren(...nodes);
    }
    place(pane,location);
  }
  function render() {
    if(rendering)return;
    rendering=true;
    try {
      const s=state(), {c}=s;apply(s);
      $('ideDebugEngineNote').hidden=c.enabled||c.key.startsWith('gameboy:');
      $('ideDebugStop').disabled=!c.stop;
      $('ideDebugBuild').disabled=$('startBtn').disabled;
      const label=c.location?`${c.location.path}:${c.location.line}`:'';
      $('ideDebugLocation').textContent=label;
      const token=c.location&&[c.key,c.location.fileId,c.location.line,c.stop].join(':');
      if(token&&token!==followed && selected===1 && !$('ideOutput').hidden && $('ideDebugFollow').checked) {
        followed=token;follow(c.location);
      } else if(!token)followed=null;
      for(const pane of panes)renderPane(pane,s);
      if(selected===1&&!$('ideOutput').hidden&&c.ready&&c.stop==='paused'&&!c.location&&c.pendingInspection) {
        const read=$((c.key.startsWith('nes:')?'nes':'spectrum')+'DebugInspect');
        queueMicrotask(()=>{if(c.engine===context().engine&&context().pendingInspection&&!read.disabled)read.click();});
      }
      const signature=JSON.stringify(s.all.map(x=>[x.path,x.line,!!s.byAnchor.get(x)?.length&&c.ready]));
      if(lastList===signature)return;
      lastList=signature;
      const nodes=s.all.map(anchor=>{
        const entry=doc.createElement('li');entry.className='ide-debug-breakpoint-row';
        const label=doc.createElement('button');label.type='button';
        const bound=!!s.byAnchor.get(anchor)?.length&&c.ready;
        label.textContent=(bound?'● ':'○ ')+anchor.path+':'+anchor.line;
        label.title=bound?'Go to armed breakpoint':'Go to unbound breakpoint';
        label.addEventListener('click',()=>follow(anchor));
        const remove=doc.createElement('button');remove.type='button';remove.textContent='×';
        remove.setAttribute('aria-label','Remove breakpoint at '+anchor.path+':'+anchor.line);
        remove.addEventListener('click',()=>{
          const s=state();markers.set(s.c.key,s.all.filter(x=>x!==anchor));apply(state());render();
        });
        entry.append(label,remove);return entry;
      });
      list.replaceChildren(...nodes);
      $('ideDebugNoBreakpoints').hidden=nodes.length>0;
    } finally {rendering=false;}
  }
  tabs.forEach((tab,i)=>{
    tab.addEventListener('click',()=>{select(i);render();});
    tab.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();select(event.key==='Home'?0:event.key==='End'?1:1-i,true);render();
    });
  });
  $('ideDebugBuild').addEventListener('click',build);$('ideDebugStop').addEventListener('click',stop);
  $('ideDebugFollow').addEventListener('change',()=>{followed=null;render();});
  for(const pane of panes){
    pane.gutter.addEventListener('click',event=>{
      const metrics=measure(pane);if(!metrics)return;
      const offset=event.clientY-pane.gutter.getBoundingClientRect().top;
      const rect=pane.gutter.getBoundingClientRect();
      // The 3D room can uniformly scale the editor. Convert viewport to CSS units.
      const local=rect.height>0?offset*pane.gutter.clientHeight/rect.height:offset;
      const line=Math.floor((local+(pane.editor.scrollTop||0)-metrics.padding)/metrics.height)+1;
      if(line>0)toggle(pane,line);
    });
    pane.editor.addEventListener('scroll',()=>place(pane,pane.location));
    pane.editor.addEventListener('keydown',event=>{
      if(event.key!=='F9'||event.ctrlKey||event.metaKey||event.altKey||!context().enabled)return;
      event.preventDefault();
      toggle(pane,pane.editor.value.slice(0,pane.editor.selectionStart||0).split('\n').length);
    });
  }
  // No browser-wide interception; debug keys work only within the Debug tab.
  panels[1].addEventListener('keydown',event=>{
    if(event.isComposing||event.ctrlKey||event.metaKey||event.altKey)return;
    const prefix=context().key.split(':')[0];
    const ids=prefix==='nes'?{F5:'nesDebugPause',F10:'nesDebugOver',F11:event.shiftKey?'nesDebugOut':'nesDebugStep'}
      :prefix==='spectrum'?{F5:'spectrumDebugPause',F11:'spectrumDebugStep'}:{};
    const button=ids[event.key]&&$(ids[event.key]);
    if(button&&!button.disabled){event.preventDefault();button.click();}
  });
  if(doc.defaultView?.ResizeObserver){
    const monitor=new doc.defaultView.ResizeObserver(()=>render());
    for(const pane of panes)monitor.observe(pane.editor);
  }
  return {render,setManual,resetSession};
}
