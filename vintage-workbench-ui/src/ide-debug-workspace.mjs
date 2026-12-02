// Shared editor chrome for native debugger adapters. A source marker doesn't
// become a CPU breakpoint until the current binary supplies an exact mapping.
/** @typedef {{fileId:string,path:string,line:number,source?:string}} SourcePosition */
/** @typedef {{fileId:string,path:string,line:number,text:string}} SourceAnchor */
/** @typedef {{pc:number,reason?:string,canStepOut?:boolean,a?:number,x?:number,y?:number,sp?:number,atInstruction?:boolean,address?:number,
 *  p?:number,flags?:number,f?:number,b?:number,c?:number,d?:number,e?:number,h?:number,l?:number,bc?:number,de?:number,hl?:number,ix?:number,iy?:number,
 *  cs?:number,ds?:number,ss?:number,ax?:number,bx?:number,cx?:number,dx?:number,si?:number,di?:number,bp?:number}} DebugSample */
/** One register shown in the editor bar. `keys` are the sample properties accepted for it, in order.
 *  `pair` names the high and low byte properties that form a 16-bit register when `keys` has no value.
 *  @typedef {{label:string,keys:string[],width:2|4,pair?:[string,string]}} RegisterField */
/** @typedef {{key:string,name:string,enabled:boolean,ready:boolean,engine:object|null,positions:Map<number,SourcePosition>,location:SourcePosition|null,
 *  points:(addresses:number[])=>boolean,debugAdvancedSupported?:boolean,debugWatchesSupported?:boolean,refused?:string,stop?:string,sample?:DebugSample|null,waiting?:boolean,canBuild:boolean,step:()=>boolean}} DebugContext */
const MAX_SOURCE_STEPS=48;
const sameLine=(a,b)=>!!a&&!!b&&a.fileId===b.fileId&&a.line===b.line;
const hex=(value,width)=>Number.isInteger(value)?'$'+value.toString(16).toUpperCase().padStart(width,'0'):'';
function caretLine(editor){return editor.value.slice(0,editor.selectionStart||0).split('\n').length;}

/** @param {string} label @param {...string} keys @returns {RegisterField} */
const byteRegister=(label,...keys)=>({label,keys:keys.length?keys:[label.toLowerCase()],width:2});
/** @param {string} label @param {...string} keys @returns {RegisterField} */
const wordRegister=(label,...keys)=>({label,keys:keys.length?keys:[label.toLowerCase()],width:4});
/** @param {string} label @param {string} high @param {string} low @returns {RegisterField} */
const pairRegister=(label,high,low)=>({label,keys:[label.toLowerCase()],width:4,pair:[high,low]});
const MOS6502_REGISTERS=Object.freeze([byteRegister('A'),byteRegister('X'),byteRegister('Y'),byteRegister('SP'),byteRegister('FLAGS')]);
// PC is always shown first, with four digits. Every other register comes from the
// machine's own CPU: 6502 (NES, Atari 2600, Atari 800, C64), SM83, Z80 and 8086.
/** @type {Readonly<Record<string,readonly RegisterField[]>>} */
export const DEBUG_REGISTER_FIELDS=Object.freeze({
  nes:Object.freeze([byteRegister('A'),byteRegister('X'),byteRegister('Y'),byteRegister('SP'),byteRegister('P')]),
  atari2600:MOS6502_REGISTERS,atari:MOS6502_REGISTERS,c64:MOS6502_REGISTERS,
  gameboy:Object.freeze([byteRegister('A'),pairRegister('BC','b','c'),pairRegister('DE','d','e'),pairRegister('HL','h','l'),wordRegister('SP'),byteRegister('FLAGS','flags','f')]),
  spectrum:Object.freeze([byteRegister('A'),...['B','C','D','E','H','L'].map(name=>byteRegister(name)),wordRegister('IX'),wordRegister('IY'),wordRegister('SP'),byteRegister('FLAGS','flags','f')]),
  dos:Object.freeze([wordRegister('CS'),...['AX','BX','CX','DX','SP','BP','SI','DI','DS','SS','FLAGS'].map(name=>wordRegister(name))]),
});
/** @param {unknown} value @param {2|4} width @returns {value is number} */
const registerFits=(value,width)=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=(width===4?0xffff:0xff);
/** @param {Record<string,unknown>} sample @param {RegisterField} field @returns {number|null} */
function registerValue(sample,field) {
  for(const key of field.keys)if(registerFits(sample[key],field.width))return /** @type {number} */(sample[key]);
  if(field.pair) {
    const high=sample[field.pair[0]],low=sample[field.pair[1]];
    if(registerFits(high,2)&&registerFits(low,2))return high<<8|low;
  }
  return null;
}
/**
 * Registers for the editor bar. Only fields that the adapter's sample provides as
 * in-range integers are listed; nothing is defaulted or inferred from another field.
 * @param {string} machine Machine id, such as 'dos' or 'gameboy'.
 * @param {DebugSample|null|undefined} sample
 * @returns {string}
 */
export function formatDebugRegisters(machine,sample) {
  if(!sample)return '';
  const values=/** @type {Record<string,unknown>} */(/** @type {unknown} */(sample));
  const shown=[];
  if(registerFits(values.pc,4))shown.push('PC '+hex(values.pc,4));
  const fields=Object.prototype.hasOwnProperty.call(DEBUG_REGISTER_FIELDS,machine)?DEBUG_REGISTER_FIELDS[machine]:[];
  for(const field of fields) {
    const value=registerValue(values,field);
    if(value!==null)shown.push(field.label+' '+hex(value,field.width));
  }
  return shown.join('  ');
}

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

export function bindIdeDebug({document:doc,context,getFileId,getFile,follow,build,stop,pick,openOutput=()=>{},onInspector=()=>{}}) {
  const $=id=>doc.getElementById(id);
  const tabs=[$('ideOutputLogTab'),$('ideOutputDebugTab'),$('ideOutputInspectorTab')];
  const panels=[$('ideOutputLogBody'),$('ideOutputDebugBody'),$('ideOutputInspectorBody')];
  const list=$('ideDebugBreakpointList'), root=$('workbenchScreen');
  const note=$('ideDebugMarkerStatus'), editorBar=$('ideEditorDebug'), notice=$('ideEditorDebugMessage');
  const buttons=Object.fromEntries(['Marker','Toggle','Line','Over','Out','Cursor','Stop','Pick'].map(name=>[name,$('ideEditorDebug'+name)]));
  /** @type {{key:string,engine:object,positions:Map<number,SourcePosition>,origin:SourcePosition|null,last:DebugSample,remaining:number,posted:boolean,inFlight:boolean}|null} */
  let walking=null;
  /** @type {{key:string,engine:object,positions:Map<number,SourcePosition>,addresses:number[],running:boolean}|null} */
  let temporary=null;
  const say=text=>{if(notice.textContent!==text)notice.textContent=text;};
  /** @type {Map<string,SourceAnchor[]>} */
  const markers=new Map();
  /** @type {Map<string,number[]>} */
  const raw=new Map();
  let selected=0,followed=null,lastList='',rendering=false,appliedEngine=null,appliedPoints=null;
  const panes=[['source','idePrimaryDebugGutter','idePrimaryDebugLine'],['ideSecondarySource','ideSecondaryDebugGutter','ideSecondaryDebugLine']].map(([id,gutter,line])=>({
    editor:$(id),gutter:$(gutter),highlight:$(line),last:'',metrics:null,location:null,marks:new Map(),fileId:null,lineCount:0
  }));
  let activePane=panes[0];
  // Status text changes are announced without moving focus.
  for(const el of [note,notice]){el.setAttribute('role','status');el.setAttribute('aria-live','polite');}
  // Icon-only toolbar buttons need an accessible name even if markup omits one.
  for(const button of Object.values(buttons)){
    // getAttribute only: minimal DOM fixtures may not implement hasAttribute.
    if(button&&!button.getAttribute?.('aria-label')&&button.title)button.setAttribute('aria-label',button.title.replace(/\s*\((?:Shift\+)?F\d+\)$/,''));
  }
  const shortcuts={Marker:'F9',Toggle:'F5',Line:'F11',Over:'F10',Out:'Shift+F11',Stop:'Shift+F5'};
  for(const [name,keys] of Object.entries(shortcuts))buttons[name]?.setAttribute('aria-keyshortcuts',keys);
  function select(index, focus=false) {
    selected=index;
    tabs.forEach((tab,i)=>{
      tab.tabIndex=i===index?0:-1;tab.setAttribute('aria-selected',String(i===index));
      panels[i].hidden=i!==index;
    });
    onInspector();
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
    const permanent=mapped.combined;
    const sameSession=temporary&&c.engine===temporary.engine&&c.key===temporary.key&&c.positions===temporary.positions;
    if(sameSession) mapped.combined=[...new Set([...permanent,...temporary.addresses])];
    const byAnchor=new Map(active.map((anchor,i)=>[anchor,mapped.bound[i]]));
    return {c,all,mapped,byAnchor,permanent};
  }
  function apply({c,mapped}) {
    if(mapped.combined.length>32) { note.textContent='Use up to 32 native breakpoint addresses.';return false; }
    if(!c.ready){appliedEngine=null;appliedPoints=null;return true;}
    const signature=mapped.combined.join(',');
    if(c.engine===appliedEngine&&signature===appliedPoints)return true;
    if(!c.points(mapped.combined)) { note.textContent='Breakpoints could not be turned on. Your markers are kept.';return false; }
    appliedEngine=c.engine;appliedPoints=signature;return true;
  }
  function setManual(addresses) {
    const {c}=state(), previous=raw.get(c.key);
    raw.set(c.key,[...addresses]);
    if(!apply(state())){raw.set(c.key,previous||[]);return false;}
    render();return true;
  }
  function resetSession() {
    raw.delete(context().key); followed=null;appliedEngine=null;appliedPoints=null;note.textContent='';walking=null;temporary=null;advancing=null;say('');
  }
  function toggle(pane,line) {
    const {c,all}=state();
    const id=getFileId(pane.editor.id), file=getFile(id);
    if(!Number.isInteger(line)||line<1||!file)return;
    const value=file.source.split('\n')[line-1];if(value===undefined)return;
    const i=all.findIndex(at=>at.fileId===id&&at.line===line);
    const next=i<0?[...all,{fileId:id,path:file.path,line,text:value}]:all.filter((_,index)=>index!==i);
    if(next.length>32){note.textContent='Use up to 32 source markers.';return;}
    markers.set(c.key,next);
    if(!apply(state()))markers.set(c.key,all);else note.textContent='';
    render();
  }
  function measure(pane) {
    if(!doc.defaultView?.getComputedStyle)return null;
    // Match the rendered number column, not a textarea whose metrics can
    // differ at narrow widths or browser zoom.
    const numberColumn=pane.gutter.previousElementSibling;
    const style=doc.defaultView.getComputedStyle(numberColumn||pane.editor);
    const height=parseFloat(style.lineHeight),padding=parseFloat(style.paddingTop);
    if(numberColumn?.offsetWidth>0)pane.gutter.style.setProperty?.('--debug-gutter-width',numberColumn.offsetWidth+'px');
    return height>0&&Number.isFinite(padding)?{height,padding}:null;
  }
  function place(pane,location) {
    if(!pane.metrics)return;
    const {height,padding}=pane.metrics;
    const scroll=pane.editor.scrollTop||0;
    const top=line=>padding+height*(line-1)-scroll;
    const first=Math.max(1,1+Math.floor((scroll-padding)/height));
    const count=2+Math.ceil((pane.gutter.clientHeight||pane.editor.clientHeight||0)/height);
    const last=Math.min(pane.lineCount,first+count);
    // Let browser hit-testing pick the actual line-number button through
    // perspective transforms. Only materialize rows around the viewport.
    const signature=JSON.stringify([pane.fileId,first,last,height]);
    if(signature!==pane.last){
      pane.last=signature;
      const nodes=[];
      for(let line=first;line<=last;line++){
        const node=doc.createElement('button');
        node.type='button';node.tabIndex=-1;node.dataset.debugLine=String(line);
        node.className='ide-debug-row';node.style.height=height+'px';nodes.push(node);
      }
      pane.gutter.replaceChildren(...nodes);
    }
    const rows=pane.gutter.children;
    for(let i=0;i<rows.length;i++){
      const row=rows[i],line=first+i,mark=pane.marks.get(line);
      const kind=mark===undefined?'none':mark?'bound':'unbound';
      if(row.dataset.mark!==kind){
        row.dataset.mark=kind;
        row.setAttribute('aria-label',(mark===undefined?'Add breakpoint at line ':mark?'Remove breakpoint at line ':'Remove unbound breakpoint at line ')+line);
        row.setAttribute('aria-pressed',String(mark!==undefined));
        row.title=mark===false?'Unbound breakpoint. Click to remove.':mark?'Remove breakpoint':'Add breakpoint';
      }
      const transform=`translateY(${top(line)}px)`;
      if(row.style.transform!==transform)row.style.transform=transform;
    }
    pane.gutter.style.setProperty?.('--debug-arrow-top',`${location?top(location.line):0}px`);
    pane.gutter.style.setProperty?.('--debug-arrow-height',`${height}px`);
    if(location) {
      pane.highlight.style.transform=`translateY(${top(location.line)}px)`;
      pane.highlight.style.height=`${height}px`;
    }
  }
  function renderPane(pane,s) {
    const id=getFileId(pane.editor.id),file=getFile(id);
    const location=s.c.location?.fileId===id?s.c.location:null;
    if(pane.content!==file?.source){pane.content=file?.source;pane.lineCount=file?.source.split('\n').length||0;}
    pane.fileId=id;pane.location=location;pane.gutter.hidden=!file;
    pane.highlight.hidden=!location;
    pane.gutter.dataset.executing=String(!!location);
    pane.marks=new Map(s.all.filter(x=>x.fileId===id).map(x=>[x.line,!!s.byAnchor.get(x)?.length&&s.c.ready]));
    pane.metrics=measure(pane);
    place(pane,location);
  }
  const prefix=c=>c.key.split(':')[0];
  function invoke(c,suffix){
    const button=$(prefix(c)+'Debug'+suffix);
    if(!button||button.disabled)return false;
    button.click();return true;
  }
  // DOS and Atari 800 have no dedicated debug Pause button. Their shared
  // #pauseBtn toggles pause/continue on the native runtime, so it is the only
  // fallback, and only for these two machines while a debug session is live.
  const SHARED_PAUSE=new Set(['dos','atari','atari800']);
  const sharedPause=c=>!$(prefix(c)+'DebugPause')&&SHARED_PAUSE.has(prefix(c))?$('pauseBtn'):null;
  function canPause(c){
    if(!SHARED_PAUSE.has(prefix(c))||$(prefix(c)+'DebugPause'))return true;
    const shared=$('pauseBtn');
    return !!c.ready&&!!shared&&!shared.disabled;
  }
  function pauseOrContinue(c){
    const shared=sharedPause(c);
    if(!shared)return invoke(c,'Pause');
    if(!c.ready||shared.disabled)return false;
    shared.click();return true;
  }
  // NES keeps its existing panel dispatch. ZX Spectrum, C64 and Game Boy are enabled
  // only when the runtime reports the capability (typed context field, or runtime.status).
  const CAPABILITY_GATED=new Set(['spectrum','c64','gameboy','atari2600','atari','dos']);
  const gated=c=>CAPABILITY_GATED.has(prefix(c));
  const capable=(c,key)=>gated(c)&&!!(c[key]??c.runtime?.status?.[key]);
  const advanced=c=>prefix(c)==='nes'||capable(c,'debugAdvancedSupported');
  const STOP_TEXT={breakpoint:'Stopped at a breakpoint.',return:'Returned to the caller.',over:'Step over complete.',out:'Returned to the caller.',limit:'Stopped: step limit reached.',
    untracked:'Stopped: execution left tracked code.',halted:'Stopped: the CPU halted.',watchpoint:'Stopped at a memory watchpoint.',
    watch:'Stopped: a watched value changed.','watch-refused':'Watches turned off: no safe instruction boundary.'};
  /** @type {{key:string,engine:object,last:DebugSample|null,action:string}|null} */
  let advancing=null;
  function stepAction(c,action){
    if(prefix(c)==='nes')return invoke(c,action);
    const before=c.sample||null;
    // Prefer the panel control; otherwise use the typed context method.
    const ok=$(prefix(c)+'Debug'+action)?invoke(c,action):!!c['step'+action]?.();
    if(ok&&gated(c)){advancing={key:c.key,engine:c.engine,last:before,action};say('Step '+action.toLowerCase()+' running…');reportAdvance(context());}
    else if(!ok&&gated(c))say('Could not step '+action.toLowerCase()+'.');
    return ok;
  }
  function reportAdvance(c){
    if(!advancing)return;
    if(c.key!==advancing.key||c.engine!==advancing.engine||!c.ready){advancing=null;return;}
    if(c.stop!=='paused'||c.waiting)return;
    const action=advancing.action;
    // The adapter refused or stopped early; the sample may be unchanged.
    if(c.refused){advancing=null;say('Step '+action.toLowerCase()+' stopped: '+String(c.refused).replace(/-/g,' ')+'.');return;}
    if(!c.sample||c.sample===advancing.last)return;
    const {reason}=c.sample;advancing=null;
    say(STOP_TEXT[reason]||(reason==='step'?'Step '+action.toLowerCase()+' complete.':'Step '+action.toLowerCase()+' stopped.'));
  }
  function cursorTargets(c){
    const fileId=getFileId(activePane.editor.id), line=caretLine(activePane.editor);
    return [...c.positions].filter(([pc,at])=>at.fileId===fileId&&at.line===line&&pc!==c.sample?.pc).map(([pc])=>pc);
  }
  function renderEditor(s){
    const {c}=s, sample=c.sample;
    if(!getFileId(activePane.editor.id))activePane=panes[0];
    const ready=c.ready && c.stop==='paused' && !c.waiting && !walking;
    const paused=c.stop==='paused';
    // Idle toolbars show only start, breakpoint and inspector; CSS keys off this.
    const live=!!c.ready;
    if(editorBar.dataset.debugState!==(live?'live':'idle'))editorBar.dataset.debugState=live?'live':'idle';
    const label=!c.ready?'Start debugging':paused?'Continue':'Pause';
    buttons.Toggle.dataset.debugIcon=!c.ready?'start':paused?'continue':'pause';
    buttons.Toggle.setAttribute('aria-label',label);buttons.Toggle.title=label+' (F5)';
    if(!c.enabled)buttons.Toggle.title=c.name+' has no source debugger';
    else if(!c.ready&&!c.canBuild)buttons.Toggle.title='Nothing to build for debugging';
    buttons.Toggle.disabled=c.ready?(!!c.waiting||!!walking||!canPause(c)):(!c.enabled||!c.canBuild);
    buttons.Marker.disabled=!getFileId(activePane.editor.id);
    buttons.Pick.hidden=c.enabled;
    const capability=$('ideEditorDebugCapability');
    const armed=c.ready?[...s.byAnchor.values()].filter(x=>x.length).length:0;
    const waiting=s.byAnchor.size-armed;
    const counts=s.byAnchor.size?` · ${armed} breakpoint${armed===1?'':'s'} active`+(waiting?`, ${waiting} waiting for a build`:''):'';
    const where=c.location?` at ${c.location.path}:${c.location.line}`:'';
    const text=!c.enabled?c.name+' · no source debugger':c.ready?(paused?'Paused'+where:'Running')+counts:c.stop?'Build and run to debug this machine'+counts:'Ready to debug'+counts;
    if(capability.textContent!==text)capability.textContent=text;
    buttons.Line.disabled=!ready||!sample||!c.positions.size||sample.atInstruction===false;
    buttons.Line.title=c.positions.size?'Step to next source line (F11)':'Build & Run the current source to step by line';
    buttons.Marker.title='Add or remove breakpoint on the cursor line (F9)';
    buttons.Stop.title='Stop debugging (Shift+F5)';
    buttons.Over.title='Step over (F10)';buttons.Out.title='Step out (Shift+F11)';
    const native=gated(c);
    for(const action of ['Over','Out']){
      const button=buttons[action];
      button.hidden=!advanced(c);
      button.setAttribute('aria-label',action==='Over'?'Step over':'Step out');
      button.disabled=!ready||(action==='Out'&&!sample?.canStepOut)||
        (native&&(!sample||sample.atInstruction===false||(action==='Over'&&!!advancing)));
    }
    buttons.Cursor.disabled=!ready||!sample||!canPause(c)||!cursorTargets(c).length;
    buttons.Cursor.title=buttons.Cursor.disabled?'Run to cursor: choose a different executable line while paused':'Run to cursor';
    buttons.Stop.disabled=!c.stop;
    const registers=$('ideEditorDebugRegisters');
    registers.title=sample?'CPU registers: PC is the next instruction address':'';
    const values=formatDebugRegisters(prefix(c),sample);
    if(registers.textContent!==values)registers.textContent=values;
  }
  function updateRun(s){
    const {c}=s;
    if(!temporary)return false;
    if(c.key!==temporary.key||c.engine!==temporary.engine||c.positions!==temporary.positions||!c.ready){
      temporary=null;say('Run to cursor cancelled.');return true;
    }
    if(c.stop==='running'){temporary.running=true;return false;}
    if(temporary.running&&c.stop==='paused'){
      const reached=temporary.addresses.includes(c.sample?.pc)&&c.sample?.reason==='breakpoint';
      temporary=null;say(reached?'Reached cursor.':'Paused before reaching cursor.');return true;
    }
    return false;
  }
  function runToCursor(){
    const {c}=state(),addresses=cursorTargets(c);
    if(buttons.Cursor.disabled||!addresses.length)return;
    temporary={key:c.key,engine:c.engine,positions:c.positions,addresses,running:false};
    if(!apply(state())||!pauseOrContinue(c)){
      temporary=null;apply(state());say('Could not run to cursor.');return;
    }
    say('Running to cursor…');render();
  }
  function driveStep(s){
    const {c,permanent}=s, walk=walking;
    if(!walk)return;
    if(c.key!==walk.key||c.engine!==walk.engine||c.positions!==walk.positions||c.stop!=='paused'||!c.ready){
      walking=null;say('Source step cancelled.');return;
    }
    if(c.waiting||walk.posted||!c.sample||(walk.inFlight&&c.sample===walk.last))return;
    if(c.sample!==walk.last){
      walk.inFlight=false;
      const sample=c.sample;
      const selfLoop=sample.pc===walk.last.pc;
      walk.last=sample;
      if(sample.reason!=='step'||sample.reason==='watchpoint'||!!sample.watch||permanent.includes(sample.pc)||selfLoop||
        (c.location&&!sameLine(walk.origin,c.location))||!walk.remaining){
        walking=null;
        say(sample.reason==='watchpoint'||sample.watch?'Stopped at a memory watchpoint.':sample.reason!=='step'?'Source step stopped.':
          permanent.includes(sample.pc)?'Reached breakpoint.':
          selfLoop?'Paused on an instruction that jumps to itself.':
          c.location&&!sameLine(walk.origin,c.location)?'': 'No new source line within 48 instructions.');
        return;
      }
    }
    walk.posted=true;
    queueMicrotask(()=>{
      if(walking!==walk)return;
      const latest=context();
      if(latest.engine!==walk.engine||latest.key!==walk.key||latest.positions!==walk.positions||
         latest.stop!=='paused'||latest.waiting||latest.sample!==walk.last){
        walking=null;say('Source step cancelled.');render();return;
      }
      walk.remaining--;walk.inFlight=true;
      if(!latest.step()){
        walking=null;say('Could not step the CPU.');render();return;
      }
      walk.posted=false;
      // Real adapters publish a busy state and then a new sample from the Worker.
      // Synchronous adapters can also provide a new snapshot immediately.
      if(context().sample!==walk.last)render();
    });
  }
  function startStep(){
    const c=context();
    if(buttons.Line.disabled||walking||!c.sample||!c.positions.size)return false;
    walking={key:c.key,engine:c.engine,positions:c.positions,origin:c.location,last:c.sample,remaining:MAX_SOURCE_STEPS,posted:false,inFlight:false};
    say('');render();return true;
  }
  function render() {
    if(rendering)return;
    rendering=true;
    try {
      let s=state();if(updateRun(s))s=state();
      const {c}=s;apply(s);driveStep(s);reportAdvance(c);renderEditor(s);
      $('ideDebugEngineNote').hidden=c.enabled||c.key.startsWith('gameboy:');
      $('ideDebugStop').disabled=!c.stop;
      $('ideDebugBuild').disabled=!c.canBuild;
      const label=c.location?`${c.location.path}:${c.location.line}`:'';
      $('ideDebugLocation').textContent=label;
      const token=c.location&&[c.key,c.location.fileId,c.location.line,c.stop].join(':');
      if(token&&token!==followed && !walking && $('ideDebugFollow').checked) {
        followed=token;follow(c.location);
      } else if(!token)followed=null;
      for(const pane of panes)renderPane(pane,s);
      if(c.ready&&c.stop==='paused'&&!c.location&&c.pendingInspection) {
        const read=$(c.key.split(':')[0]+'DebugInspect');
        queueMicrotask(()=>{if(c.engine===context().engine&&context().pendingInspection&&read&&!read.disabled)read.click();});
      }
      const signature=JSON.stringify(s.all.map(x=>[x.path,x.line,!!s.byAnchor.get(x)?.length&&c.ready]));
      if(lastList===signature)return;
      lastList=signature;
      const nodes=s.all.map(anchor=>{
        const entry=doc.createElement('li');entry.className='ide-debug-breakpoint-row';
        const label=doc.createElement('button');label.type='button';
        const bound=!!s.byAnchor.get(anchor)?.length&&c.ready;
        label.textContent=anchor.path+':'+anchor.line;
        label.dataset.bound=String(bound);
        label.setAttribute('aria-label',(bound?'Go to armed breakpoint ':'Go to unbound breakpoint ')+anchor.path+':'+anchor.line);
        label.title=bound?'Go to armed breakpoint':'Go to unbound breakpoint (not mapped to the current binary)';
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
      event.preventDefault();select(event.key==='Home'?0:event.key==='End'?tabs.length-1:(i+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length,true);render();
    });
  });
  $('ideDebugBuild').addEventListener('click',build);$('ideDebugStop').addEventListener('click',stop);
  $('ideDebugFollow').addEventListener('change',()=>{followed=null;render();});
  function toggleSession(){
    if(buttons.Toggle.disabled)return;
    const c=context();
    if(c.ready)pauseOrContinue(c);
    else build();
  }
  $('ideEditorDebugInspector').addEventListener('click',()=>{openOutput();select(2,true);render();});
  buttons.Marker.addEventListener('click',()=>toggle(activePane,caretLine(activePane.editor)));
  buttons.Toggle.addEventListener('click',toggleSession);
  buttons.Pick.addEventListener('click',pick);
  buttons.Line.addEventListener('click',startStep);
  for(const action of ['Over','Out'])buttons[action].addEventListener('click',()=>{if(!buttons[action].disabled&&!buttons[action].hidden)stepAction(context(),action);});
  buttons.Cursor.addEventListener('click',runToCursor);
  buttons.Stop.addEventListener('click',()=>{if(!buttons.Stop.disabled)stop();});
  function keys(event) {
    if(event.defaultPrevented||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||event.repeat)return;
    const c=context();
    if(event.key==='F9'&&!event.shiftKey){
      if(!getFileId(activePane.editor.id))return;
      event.preventDefault();event.stopPropagation();toggle(activePane,caretLine(activePane.editor));
      return;
    }
    if(!c.ready && !(event.key==='F5'&&c.enabled&&!buttons.Toggle.disabled))return;
    if(!['F5','F10','F11'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    if(event.key==='F5'){
      if(event.shiftKey){if(c.ready)stop();}
      else toggleSession();
    }else if(event.key==='F10'){
      if(!event.shiftKey&&!buttons.Over.hidden&&!buttons.Over.disabled)stepAction(c,'Over');
    }else if(event.shiftKey){
      if(!buttons.Out.hidden&&!buttons.Out.disabled)stepAction(c,'Out');
    }else startStep();
  }
  for(const pane of panes){
    pane.gutter.addEventListener('mousedown',event=>{if(event.button===0&&event.target?.closest?.('[data-debug-line]'))event.preventDefault();});
    pane.gutter.addEventListener('click',event=>{
      const row=event.target?.closest?.('[data-debug-line]');
      if(!row||event.detail>1)return;
      toggle(pane,Number(row.dataset.debugLine));
    });
    pane.editor.addEventListener('scroll',()=>place(pane,pane.location));
    const remember=()=>{activePane=pane;renderEditor(state());};
    for(const name of ['focus','keyup','pointerup','select'])pane.editor.addEventListener(name,remember);
    pane.editor.addEventListener('keydown',event=>{activePane=pane;keys(event);});
  }
  editorBar.addEventListener('keydown',keys);
  panels[1].addEventListener('keydown',keys);
  panels[2].addEventListener('keydown',keys);
  // Header tabs and sibling workspace controls also own these shortcuts;
  // never claim keys from an unrelated panel, modal or the vintage console.
  const workspace=$('ideWorkspace');
  workspace.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.target?.closest?.('input, select, textarea, .ide-pane-body'))return;
    keys(event);
  });
  if(doc.defaultView?.ResizeObserver){
    const monitor=new doc.defaultView.ResizeObserver(()=>render());
    for(const pane of panes)monitor.observe(pane.editor);
  }
  return {render,setManual,resetSession};
}
