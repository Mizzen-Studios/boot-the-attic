// Debug pane section for the opt-in C64 VICE probe (start({viceProbe:true})).
// Contract: one breakpoint, set while paused between frames; play to a real pre-opcode stop; step one instruction; resume.
// Not offered: source lines, several breakpoints, step over/out, snapshots, or stopping a frame while it runs.

/** @typedef {{a:number,x:number,y:number,sp:number,p:number}} ProbeRegisters */
/** @typedef {{observation:'pre-opcode-stop',frame:'partial',reachedBy:string,reason:'unspecified-stop'|'breakpoint'|'call-bound'|'step',
 *  nextOpcodePc:number,registers:ProbeRegisters,clock:bigint,frameEndSignalled:boolean,source:null}} ProbeStop */
/** @typedef {{observation:'after-frame',frame:'complete',completedBy:string,pcAfterFrame:number,registers:ProbeRegisters,clock:bigint,
 *  atOpcodeBoundary:false,source:null}} ProbeFrameEnd */
/** @typedef {{frame:'complete'|'partial',breakpoint:number|null,observation:ProbeStop|ProbeFrameEnd|null}} ProbeView */
/** @typedef {{state:string,error?:string,viceProbeSupported?:boolean,viceProbeBusy?:boolean,viceProbe?:ProbeView}} ProbeStatus */
/** @typedef {{status:ProbeStatus,
 *  viceProbeSetBreakpoint:(pc:number)=>Promise<number>,viceProbeClearBreakpoint:()=>Promise<null>,
 *  viceProbeStep:()=>Promise<unknown>,viceProbeResume:()=>Promise<unknown>}} ProbeRuntime */
/** @typedef {{runtime:ProbeRuntime,status:ProbeStatus,probe:ProbeView}} ProbeSession */
/** @typedef {{element:(id:string)=>HTMLElement,isSelected:()=>boolean,available:()=>boolean,launching:()=>boolean,
 *  getRuntime:()=>unknown,pause:(paused:boolean)=>void,start:()=>void}} ViceDebugOptions */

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

/** @param {unknown} value @returns {ProbeView|null} */
function readProbe(value) {
  if(!isRecord(value))return null;
  const {frame,breakpoint,observation}=value;
  if(frame!=='complete'&&frame!=='partial')return null;
  const point=breakpoint===null?null:isAddress(breakpoint)?breakpoint:undefined;
  const seen=observation===null||observation===undefined?null:isObservation(observation)?observation:undefined;
  if(point===undefined||seen===undefined)return null;
  return {frame,breakpoint:point,observation:seen};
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
  return {runtime:/** @type {ProbeRuntime} */(/** @type {unknown} */(runtime)),status,probe};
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

/** @param {ViceDebugOptions} options */
export function bindViceDebug({element,isSelected,available,launching,getRuntime,pause,start}) {
  const panel=element('liveC64ViceDebug');
  /** @param {string} name */
  const field=name=>element('c64Vice'+name);
  /** @param {string} name */
  const control=name=>/** @type {HTMLButtonElement} */(element('c64Vice'+name));
  const input=/** @type {HTMLInputElement} */(element('c64ViceBreakpoint'));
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
    const {status,probe}=session,bp=probe.breakpoint===null?'No breakpoint set.':`Breakpoint $${hex(probe.breakpoint,4)}.`;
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
    const waiting=pending||busy||session?.status.viceProbeBusy===true;
    const boundary=!!session&&atBoundary(session)&&!waiting;
    const stopped=!!session&&atStop(session)&&!waiting;
    const running=session?.status.state==='running';
    field('State').textContent=stateText(session,runtime);
    control('Start').disabled=!available()||busy||pending||launching();
    const play=control('Play');
    play.textContent=running?'Pause':'Play';
    play.title=running?'Pause at the end of the current frame':'Run frames until the breakpoint is reached';
    play.disabled=!(boundary||(running&&!pending&&!busy));
    control('Step').disabled=!stopped;
    control('Resume').disabled=!stopped;
    input.disabled=!boundary;
    control('Arm').disabled=!boundary;
    control('Clear').disabled=!boundary||session?.probe.breakpoint===null;
    field('Registers').textContent=session&&session.status.state==='paused'?formatProbeRegisters(session.probe.observation):'';
    field('Note').textContent=note;
  }
  /**
   * Runs one probe command against the session that was current when it was issued. The state it needs is checked again
   * here, because the buttons were drawn from an earlier status.
   * @param {(runtime:ProbeRuntime)=>Promise<unknown>} action
   * @param {string} done Note shown after success.
   * @param {(session:ProbeSession)=>boolean} allowed
   */
  async function command(action,done,allowed) {
    const session=readSession(getRuntime());
    if(!session||pending||lastBusy||!allowed(session))return;
    const {runtime}=session,issued=generation;
    const same=()=>generation===issued&&getRuntime()===runtime;
    pending=true;note='';render();
    try {
      await action(runtime);
      if(same())note=done;
    } catch(error) {
      if(same())note=message(error);
    } finally {
      if(generation===issued)pending=false;
      render();
    }
  }
  function arm() {
    /** @type {number} */
    let address;
    try{address=parseProbeBreakpoint(input.value);}catch(error){note=message(error);render();return;}
    void command(runtime=>runtime.viceProbeSetBreakpoint(address),`Breakpoint $${hex(address,4)} set.`,atBoundary);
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
  onClick('Clear',()=>void command(runtime=>runtime.viceProbeClearBreakpoint(),'Breakpoint cleared.',atBoundary));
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
