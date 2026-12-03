// Debug pane section for the opt-in C64 VICE probe (start({viceProbe:true})).
// Contract: set breakpoints while paused between frames; play to a real pre-opcode stop; step one instruction; resume.
// One breakpoint (r3) by default. When the runtime advertises the r4 list capability (status.viceProbeCapabilities has
// breakpointList, maxBreakpoints 32 and nativePauseReason, and viceProbeSetBreakpoints exists), the same input takes up to
// 32 distinct hex addresses that are armed together or not at all.
// Not offered: source lines, step over/out, snapshots, or stopping a frame while it runs.

/** @typedef {{a:number,x:number,y:number,sp:number,p:number}} ProbeRegisters */
/** @typedef {{observation:'pre-opcode-stop',frame:'partial',reachedBy:string,reason:'unspecified-stop'|'breakpoint'|'call-bound'|'step',
 *  nextOpcodePc:number,registers:ProbeRegisters,clock:bigint,frameEndSignalled:boolean,source:null}} ProbeStop */
/** @typedef {{observation:'after-frame',frame:'complete',completedBy:string,pcAfterFrame:number,registers:ProbeRegisters,clock:bigint,
 *  atOpcodeBoundary:false,source:null}} ProbeFrameEnd */
/** @typedef {{frame:'complete'|'partial',breakpoint:number|null,breakpoints?:readonly number[],observation:ProbeStop|ProbeFrameEnd|null}} ProbeView */
/** @typedef {{state:string,error?:string,viceProbeSupported?:boolean,viceProbeBusy?:boolean,viceProbe?:ProbeView}} ProbeStatus */
/** @typedef {{status:ProbeStatus,
 *  viceProbeSetBreakpoint:(pc:number)=>Promise<number>,viceProbeClearBreakpoint:()=>Promise<null>,
 *  viceProbeSetBreakpoints?:(addresses:readonly number[])=>Promise<unknown>,
 *  viceProbeStep:()=>Promise<unknown>,viceProbeResume:()=>Promise<unknown>}} ProbeRuntime */
/** @typedef {{runtime:ProbeRuntime,status:ProbeStatus,probe:ProbeView,list:boolean}} ProbeSession */
/** @typedef {{element:(id:string)=>HTMLElement,isSelected:()=>boolean,available:()=>boolean,launching:()=>boolean,
 *  getRuntime:()=>unknown,pause:(paused:boolean)=>void,start:()=>void}} ViceDebugOptions */

/** Largest list the r4 capability may advertise and this pane will send. */
export const MAX_PROBE_BREAKPOINTS=32;

/** @param {number} value @param {number} width @returns {string} */
const hex=(value,width)=>value.toString(16).toUpperCase().padStart(width,'0');
/** @param {unknown} value @returns {value is Record<string,unknown>} */
const isRecord=value=>typeof value==='object'&&value!==null;
/** @param {unknown} value @returns {value is number} */
const isByte=value=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=0xff;
/** @param {unknown} value @returns {value is number} */
const isAddress=value=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=0xffff;
/** @type {Readonly<Record<ProbeStop['reason'],string>>} */
const REASONS=Object.freeze({
  breakpoint:'Stopped before the breakpoint instruction',
  'unspecified-stop':'Stopped before an instruction; no reason was reported',
  step:'Stepped one instruction',
  'call-bound':'Stopped at the per-call run limit, not at a breakpoint',
});
const STOP_FALLBACK='Stopped before an instruction';
const COMMANDS=Object.freeze(['viceProbeSetBreakpoint','viceProbeClearBreakpoint','viceProbeStep','viceProbeResume']);

/**
 * One hex address for the single breakpoint: 1 to 4 hex digits, optional leading $.
 * @param {string} text
 * @returns {number}
 */
export function parseProbeBreakpoint(text) {
  const digits=text.trim().replace(/^\$/,'');
  if(!/^[0-9a-f]{1,4}$/i.test(digits))throw new RangeError('Use a hex address from 0000 to FFFF.');
  return Number.parseInt(digits,16);
}

/**
 * A list of distinct hex addresses, separated by commas and/or spaces, each as in parseProbeBreakpoint. Order is kept.
 * Anything wrong (empty list, empty item, bad digits, a repeated address, too many) throws and yields no partial result.
 * @param {string} text
 * @param {number} [max]
 * @returns {number[]}
 */
export function parseProbeBreakpoints(text,max=MAX_PROBE_BREAKPOINTS) {
  const trimmed=String(text).trim();
  if(!trimmed)throw new RangeError('Enter at least one hex address from 0000 to FFFF.');
  const tokens=trimmed.split(/\s*,\s*|\s+/);
  /** @type {number[]} */
  const addresses=[];
  for(const token of tokens) {
    if(!token)throw new RangeError('Use one hex address between separators, from 0000 to FFFF.');
    const address=parseProbeBreakpoint(token);
    if(addresses.includes(address))throw new RangeError(`Address $${hex(address,4)} is listed more than once.`);
    addresses.push(address);
    if(addresses.length>max)throw new RangeError(`Use at most ${max} addresses.`);
  }
  return addresses;
}

/** @param {readonly number[]} addresses @returns {string} Full list, e.g. "$1000, $C000". */
const formatList=addresses=>addresses.map(address=>'$'+hex(address,4)).join(', ');
/** @param {readonly number[]} addresses @returns {string} Short list for the status line. */
const summarizeList=addresses=>addresses.length<=4?formatList(addresses)
  :`${formatList(addresses.slice(0,4))} and ${addresses.length-4} more`;
/** @param {readonly number[]} addresses @returns {string} */
const breakpointsText=addresses=>addresses.length===0?'No breakpoint set.'
  :addresses.length===1?`Breakpoint ${formatList(addresses)}.`:`Breakpoints ${summarizeList(addresses)}.`;

/**
 * Registers as the worker reported them for this stop. Nothing is inferred.
 * @param {ProbeStop|ProbeFrameEnd|null} observation
 * @returns {string}
 */
export function formatProbeRegisters(observation) {
  if(!observation)return '';
  const {a,x,y,sp,p}=observation.registers;
  const line=`A ${hex(a,2)}  X ${hex(x,2)}  Y ${hex(y,2)}  SP ${hex(sp,2)}  P ${hex(p,2)}`;
  return observation.observation==='pre-opcode-stop'
    ?`PC $${hex(observation.nextOpcodePc,4)} (next instruction, not yet run)\n${line}`
    :`PC $${hex(observation.pcAfterFrame,4)} after the frame (not an instruction boundary)\n${line}`;
}

/**
 * JSON-safe view of the probe part of a runtime status, for change detection. Clocks are BigInt, which JSON.stringify
 * rejects, so they become decimal strings (exact at any size). While running, the per-frame observation is left out so
 * video frames do not rebuild the controls. Nothing else in a probe view may be a BigInt.
 * @param {{state?:string,viceProbe?:ProbeView}|null|undefined} status
 * @returns {Record<string,unknown>|undefined}
 */
export function viceProbeIdentity(status) {
  const probe=status?.viceProbe;
  if(!probe)return undefined;
  const {observation,...rest}=probe;
  if(!observation||status.state==='running')return rest;
  return {...rest,observation:{...observation,clock:String(observation.clock)}};
}

/** @param {unknown} value @returns {value is ProbeRegisters} */
function isRegisters(value) {
  return isRecord(value)&&isByte(value.a)&&isByte(value.x)&&isByte(value.y)&&isByte(value.sp)&&isByte(value.p);
}

/** Only what the pane reads is checked: the kind, the program counter and the registers. @param {unknown} value @returns {value is ProbeStop|ProbeFrameEnd} */
function isObservation(value) {
  if(!isRecord(value)||!isRegisters(value.registers))return false;
  if(value.observation==='pre-opcode-stop')return isAddress(value.nextOpcodePc)&&typeof value.reason==='string';
  return value.observation==='after-frame'&&isAddress(value.pcAfterFrame);
}

/**
 * The r4 list as the runtime reports it: at most 32 distinct addresses, and `breakpoint` is the one address when there is
 * exactly one, else null. Anything else is not a usable list.
 * @param {unknown} value @param {number|null} point @returns {readonly number[]|undefined}
 */
function readList(value,point) {
  if(!Array.isArray(value)||value.length>MAX_PROBE_BREAKPOINTS||!value.every(isAddress))return undefined;
  if(new Set(value).size!==value.length)return undefined;
  if(point!==(value.length===1?value[0]:null))return undefined;
  return Object.freeze([...value]);
}

/** @param {unknown} value @returns {ProbeView|null} */
function readProbe(value) {
  if(!isRecord(value))return null;
  const {frame,breakpoint,observation}=value;
  if(frame!=='complete'&&frame!=='partial')return null;
  const point=breakpoint===null?null:isAddress(breakpoint)?breakpoint:undefined;
  const seen=observation===null||observation===undefined?null:isObservation(observation)?observation:undefined;
  if(point===undefined||seen===undefined)return null;
  const list='breakpoints' in value?readList(value.breakpoints,point):undefined;
  return list?{frame,breakpoint:point,breakpoints:list,observation:seen}:{frame,breakpoint:point,observation:seen};
}

/**
 * The list is offered only when the runtime says so and the status agrees: the exact r4 flags, the list method, and a valid
 * list in the probe view. Otherwise the pane behaves as r3.
 * @param {Record<string,unknown>} runtime @param {Record<string,unknown>} raw @param {ProbeView} probe @returns {boolean}
 */
function hasList(runtime,raw,probe) {
  const caps=raw.viceProbeCapabilities;
  return isRecord(caps)&&caps.breakpointList===true&&caps.maxBreakpoints===MAX_PROBE_BREAKPOINTS&&caps.nativePauseReason===true
    &&typeof runtime.viceProbeSetBreakpoints==='function'&&probe.breakpoints!==undefined;
}

/**
 * @param {unknown} runtime
 * @returns {ProbeSession|null} The runtime only while it is a live VICE probe session with the full command set.
 */
function readSession(runtime) {
  if(!isRecord(runtime))return null;
  const raw=runtime.status;
  if(!isRecord(raw)||raw.viceProbeSupported!==true)return null;
  const state=raw.state;
  if(state!=='running'&&state!=='paused')return null;
  const probe=readProbe(raw.viceProbe);
  if(!probe)return null;
  for(const name of COMMANDS)if(typeof runtime[name]!=='function')return null;
  /** @type {ProbeStatus} */
  const status={state,viceProbeSupported:true,viceProbeBusy:raw.viceProbeBusy===true,viceProbe:probe};
  const error=raw.error;
  if(typeof error==='string')status.error=error;
  // Function signatures cannot be checked at run time; the four commands above are known to exist.
  return {runtime:/** @type {ProbeRuntime} */(/** @type {unknown} */(runtime)),status,probe,list:hasList(runtime,raw,probe)};
}

/** @param {unknown} runtime @returns {Record<string,unknown>|null} */
function statusOf(runtime) {
  if(!isRecord(runtime))return null;
  const status=runtime.status;
  return isRecord(status)?status:null;
}

/** Paused between frames: a breakpoint may be set or cleared. @param {ProbeSession} session */
const atBoundary=session=>session.status.state==='paused'&&session.probe.frame==='complete'&&session.status.viceProbeBusy!==true;
/** Paused before an instruction: Step and Resume are allowed. @param {ProbeSession} session */
const atStop=session=>session.status.state==='paused'&&session.probe.frame==='partial'&&session.status.viceProbeBusy!==true;

/** Attributes the list mode puts on the existing controls; null removes the attribute (a maxlength would cut a long list). */
const LIST_ATTRIBUTES=Object.freeze({
  input:Object.freeze({
    'aria-label':'Breakpoint addresses in hex, up to 32, separated by commas or spaces',
    placeholder:'1000, $C000',
    title:'Up to 32 distinct hex addresses from 0000 to FFFF, separated by commas or spaces',
    maxlength:null,
  }),
  Arm:Object.freeze({title:'Arm exactly these addresses together. Replaces the current list; nothing changes if any is invalid.'}),
  Clear:Object.freeze({title:'Clear all breakpoints'}),
});

/** @param {ViceDebugOptions} options */
export function bindViceDebug({element,isSelected,available,launching,getRuntime,pause,start}) {
  const panel=element('liveC64ViceDebug');
  /** @param {string} name */
  const field=name=>element('c64Vice'+name);
  /** @param {string} name */
  const control=name=>/** @type {HTMLButtonElement} */(element('c64Vice'+name));
  const input=/** @type {HTMLInputElement} */(element('c64ViceBreakpoint'));
  /** Elements whose attributes list mode changes, with the values they had before. @type {[HTMLElement,Record<string,string|null>,Record<string,string|null>][]} */
  const adjusted=[[input,LIST_ATTRIBUTES.input,{}],[control('Arm'),LIST_ATTRIBUTES.Arm,{}],[control('Clear'),LIST_ATTRIBUTES.Clear,{}]];
  for(const [target,changes,original] of adjusted)for(const name of Object.keys(changes))original[name]=target.getAttribute(name);
  let listMode=false;
  /** @param {boolean} list */
  function setListMode(list) {
    if(list===listMode)return;
    listMode=list;
    for(const [target,changes,original] of adjusted) {
      const values=list?changes:original;
      for(const name of Object.keys(changes)) {
        const value=values[name];
        if(value===null||value===undefined)target.removeAttribute(name);else target.setAttribute(name,value);
      }
    }
  }
  /** @type {ProbeRuntime|null} */
  let seen=null;
  /** The last probe session seen, kept only to explain why it ended in an error. @type {ProbeRuntime|null} */
  let wasProbe=null;
  let note='',pending=false,lastBusy=false;
  // Changes when the session ends, so a command that finishes late cannot clear a newer command's pending flag.
  let generation=0;
  /** @param {unknown} error @returns {string} */
  const message=error=>error instanceof Error?error.message.slice(0,300):'The VICE probe request failed.';
  /** @param {ProbeSession|null} session @param {unknown} runtime @returns {string} */
  function stateText(session,runtime) {
    if(launching())return 'Building and starting the VICE probe…';
    if(!session) {
      const status=statusOf(runtime);
      if(status&&runtime===wasProbe&&status.state==='error') {
        const reason=String(status.error||'runtime error').replace(/[.\s]+$/,'');
        return `The VICE probe stopped: ${reason}. The last picture is kept.`;
      }
      return available()?'Build & debug compiles this source and starts it paused under the VICE probe.':'Wait for the current start, stop or disk action to finish.';
    }
    const {status,probe}=session;
    const bp=session.list&&probe.breakpoints?breakpointsText(probe.breakpoints)
      :probe.breakpoint===null?'No breakpoint set.':`Breakpoint $${hex(probe.breakpoint,4)}.`;
    if(status.state==='running')return `Running. Pause waits for the end of the frame. ${bp}`;
    const stop=probe.observation;
    if(probe.frame==='partial'&&stop?.observation==='pre-opcode-stop')return `${REASONS[stop.reason]??STOP_FALLBACK} · $${hex(stop.nextOpcodePc,4)}. ${bp}`;
    if(status.viceProbeBusy&&!pending)return 'Waiting for the end of the frame…';
    return `Paused at a frame boundary. ${bp}`;
  }
  /** @param {boolean} [busy] */
  function render(busy=lastBusy) {
    lastBusy=busy;
    panel.hidden=!isSelected();
    if(panel.hidden)return;
    const runtime=getRuntime(),session=readSession(runtime);
    const current=session?session.runtime:null;
    if(session)wasProbe=current;
    if(current!==seen){seen=current;if(session)note='';}
    const list=session?.list===true;
    setListMode(list);
    const waiting=pending||busy||session?.status.viceProbeBusy===true;
    const boundary=!!session&&atBoundary(session)&&!waiting;
    const stopped=!!session&&atStop(session)&&!waiting;
    const running=session?.status.state==='running';
    field('State').textContent=stateText(session,runtime);
    control('Start').disabled=!available()||busy||pending||launching();
    const play=control('Play');
    play.textContent=running?'Pause':'Play';
    play.title=running?'Pause at the end of the current frame':list?'Run frames until a breakpoint is reached':'Run frames until the breakpoint is reached';
    play.disabled=!(boundary||(running&&!pending&&!busy));
    control('Step').disabled=!stopped;
    control('Resume').disabled=!stopped;
    input.disabled=!boundary;
    control('Arm').disabled=!boundary;
    const armed=list&&session?.probe.breakpoints?session.probe.breakpoints.length:session?.probe.breakpoint===null?0:1;
    control('Clear').disabled=!boundary||armed===0;
    field('Registers').textContent=session&&session.status.state==='paused'?formatProbeRegisters(session.probe.observation):'';
    field('Note').textContent=note;
  }
  /**
   * Runs one probe command against the session that was current when it was issued. The state it needs is checked again
   * here, because the buttons were drawn from an earlier status.
   * @param {(runtime:ProbeRuntime)=>Promise<unknown>} action
   * @param {string} done Note shown after success.
   * @param {(session:ProbeSession)=>boolean} allowed
   * @param {()=>void} [applied] Runs only after success, while the same session is still current.
   */
  async function command(action,done,allowed,applied) {
    const session=readSession(getRuntime());
    if(!session||pending||lastBusy||!allowed(session))return;
    const {runtime}=session,issued=generation;
    const same=()=>generation===issued&&getRuntime()===runtime;
    pending=true;note='';render();
    try {
      await action(runtime);
      if(same()){note=done;applied?.();}
    } catch(error) {
      if(same())note=message(error);
    } finally {
      if(generation===issued)pending=false;
      render();
    }
  }
  /** @param {ProbeRuntime} runtime @param {readonly number[]} addresses */
  function setList(runtime,addresses) {
    const set=runtime.viceProbeSetBreakpoints;
    if(typeof set!=='function')throw new Error('This VICE probe cannot arm a list of breakpoints.');
    return set.call(runtime,addresses);
  }
  function arm() {
    const list=readSession(getRuntime())?.list===true;
    /** @type {number[]} */
    let addresses;
    try{addresses=list?parseProbeBreakpoints(input.value):[parseProbeBreakpoint(input.value)];}catch(error){note=message(error);render();return;}
    if(!list) {
      const [address]=addresses;
      void command(runtime=>runtime.viceProbeSetBreakpoint(address),`Breakpoint $${hex(address,4)} set.`,session=>atBoundary(session)&&!session.list);
      return;
    }
    const noun=addresses.length===1?'Breakpoint':'Breakpoints';
    void command(runtime=>setList(runtime,addresses),`${noun} ${summarizeList(addresses)} set.`,
      session=>atBoundary(session)&&session.list,()=>{input.value=formatList(addresses);});
  }
  function clear() {
    const list=readSession(getRuntime())?.list===true;
    if(!list){
      void command(runtime=>runtime.viceProbeClearBreakpoint(),'Breakpoint cleared.',session=>atBoundary(session)&&!session.list);
      return;
    }
    // One atomic call that arms the empty list, so the native side ends with no breakpoint at all.
    void command(runtime=>setList(runtime,[]),'Breakpoints cleared.',session=>atBoundary(session)&&session.list,()=>{input.value='';});
  }
  /** @param {string} name @param {()=>void} action */
  function onClick(name,action) {
    const button=control(name);
    button.addEventListener('click',()=>{if(isSelected()&&!button.disabled)action();});
  }
  onClick('Start',start);
  onClick('Play',()=>{
    const session=readSession(getRuntime());
    if(session)pause(session.status.state==='running');
  });
  onClick('Step',()=>void command(runtime=>runtime.viceProbeStep(),'',atStop));
  onClick('Resume',()=>void command(runtime=>runtime.viceProbeResume(),'',atStop));
  onClick('Arm',arm);
  onClick('Clear',clear);
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||input.disabled)return;
    event.preventDefault();arm();
  });
  /** Forget everything tied to the ended session. */
  function reset() {
    generation++;
    seen=null;wasProbe=null;note='';pending=false;input.value='';
  }
  return {render,reset};
}
