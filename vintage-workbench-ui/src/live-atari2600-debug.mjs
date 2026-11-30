import {ATARI2600_DEBUG_FORMAT} from './compilers/cc65-debug.mjs';
import {createDebugSourceMap,resolveDebugBreakpoints} from './live-debug-source.mjs';

const sourceRange={format:ATARI2600_DEBUG_FORMAT,min:0xf000,max:0xfff9};
const rawRange={min:0xf000,max:0xffff};
const hex=(value,width=2)=>value.toString(16).toUpperCase().padStart(width,'0');
const reasons={breakpoint:'Breakpoint',pause:'Paused',inspect:'Paused',step:'Stepped one instruction',
 over:'Stepped over',out:'Stepped out',return:'Returned to the caller',limit:'Step limit reached',untracked:'Left tracked code',
 watch:'Watch: value changed','watch-refused':'Watches turned off: no safe instruction boundary'};
// Step-out/over unavailable details. No instruction counts are claimed: frames may
// have been lost after several instructions ran.
function unavailableText(detail){
 switch(detail){
  case 'hotspot-return':return 'Call/return not verified: JSR touched a bank hotspot (opcode, operand or return address)';
  case 'bank-mismatch':return 'Call/return not verified: RTS returned to a different bank';
  case 'no-tracked-frame':return 'Call/return not verified: no tracked call frame';
  default:return 'Call/return could not be verified';
 }
}
function reasonText(sample){
 if(sample.reason!=='unavailable')return reasons[sample.reason]||'Paused';
 return unavailableText(sample.detail);
}
const MAX_WATCHES=8;
/** Parse space/comma-separated hex RIOT RAM addresses ($80-$FF, at most eight distinct). */
function parseWatches(text){
 const addresses=[];
 for(const token of text.split(/[\s,]+/).filter(Boolean)){
  const address=Number.parseInt(token,16);
  if(!/^[0-9a-f]{2}$/i.test(token)||address<0x80||address>0xff)throw new Error('Watch addresses must be hex RIOT RAM addresses from 80 to FF.');
  if(!addresses.includes(address))addresses.push(address);
 }
 if(addresses.length>MAX_WATCHES)throw new Error('Watch up to eight addresses.');
 return addresses;
}
const byteText=value=>Number.isInteger(value)?hex(value&0xff):'??';
function watchLines(sample,current){
 const lines=[];
 if(Array.isArray(sample?.watches))for(const hit of sample.watches)
  if(Number.isInteger(hit?.address))lines.push(`Watch $${hex(hit.address)} changed ${byteText(hit.before)} -> ${byteText(hit.after)}`);
 if(Array.isArray(current))for(const entry of current)
  if(Number.isInteger(entry?.address))lines.push(`$${hex(entry.address)} = ${byteText(entry.value)}`);
 return lines;
}

export function bindAtari2600Debug({element,isSelected,getRuntime,isCurrent,pause,reveal,setManual}) {
 const panel=element('liveAtari2600Debug'), field=name=>element('atari2600Debug'+name);
 const empty=new Map();
 let build=null, map=empty;
 const locations=()=>build&&isCurrent(build)?map:empty;
 function position(){
  const sample=getRuntime()?.status.debug;
  // Banked PCs are ambiguous without a source map, so never map them.
  return sample?.atInstruction&&!Number.isInteger(sample.bank)?locations().get(sample.pc)||null:null;
 }
 function reset(candidate=null){
  build=candidate?.kind==='compiled'?candidate:null;
  map=createDebugSourceMap(build,sourceRange);
  field('Points').value='';field('Note').textContent='';
  field('Watches').value='';field('WatchStatus').textContent='';field('WatchValues').textContent='';
 }
 function render(busy=false){
  panel.hidden=!isSelected();
  if(panel.hidden)return;
  const status=getRuntime()?.status;
  const enabled=status?.debugSupported&&['running','paused'].includes(status.state);
  const paused=enabled&&status.state==='paused', waiting=!!status?.debugBusy;
  const sample=paused?status.debug:null, at=position();
  const banked=Number.isInteger(sample?.bank);
  const advanced=!!enabled&&status.debugAdvancedSupported===true, watchable=!!enabled&&status.debugWatchesSupported===true;
  field('State').textContent=!enabled?'Run a supported 2K, 4K or native banked cartridge to debug.':waiting?'Waiting for CPU…'
   :sample?`${reasonText(sample)} · $${hex(sample.pc,4)}${banked?` · Bank ${sample.bank}`:''}${sample.halted?' · WSYNC stall':''}${advanced&&Number.isInteger(sample.depth)?` · call depth ${sample.depth}`:''}`:'Running';
  const button=field('Pause'), label=paused?'Continue (F5)':'Pause (F5)';
  button.dataset.debugIcon=paused?'continue':'pause';button.textContent=label;button.title=label;
  button.setAttribute('aria-label',label);button.disabled=busy||!enabled||waiting;
  field('Step').disabled=busy||waiting||!sample?.atInstruction;
  // Instruction boundary only: a WSYNC stall (halted) at a real fetch still steps.
  field('Over').hidden=field('Out').hidden=!advanced;
  field('Over').disabled=!advanced||busy||waiting||!sample?.atInstruction;
  field('Out').disabled=!advanced||busy||waiting||!sample?.atInstruction||sample.canStepOut!==true;
  field('WatchControls').hidden=!watchable;
  field('ApplyWatches').disabled=!watchable||busy||waiting;
  field('WatchValues').textContent=watchable&&sample?watchLines(sample,sample.watchValues??status.watchValues).join('\n'):'';
  field('Inspect').disabled=busy||waiting||!sample;
  field('Apply').disabled=busy||waiting||!enabled;
  field('Reveal').disabled=!at||busy||waiting;
  field('Source').textContent=at?`${at.path}:${at.line} · ${at.source}`
   :sample?(banked?'No source mapping for banked cartridges.':build&&!isCurrent(build)?'Source changed. Rebuild for line mapping.':'No source mapped at this address.'):'';
  field('Memory').textContent=sample?[
   `PC ${hex(sample.pc,4)}${banked?`  Bank ${sample.bank}`:''}  SP ${hex(sample.sp)}  P ${hex(sample.flags)}`,
   `A ${hex(sample.a)}  X ${hex(sample.x)}  Y ${hex(sample.y)}`,
   '$'+hex(sample.address,4)+'  '+Array.from(sample.bytes,value=>hex(value)).join(' '),
  ].join('\n'):'';
 }
 function command(mode){
  const text=field('Address').value.trim(),address=Number.parseInt(text,16);
  if(!/^[0-9a-f]{2}$/i.test(text)||address<0x80||address>0xf0){field('Note').textContent='Enter a RAM address from 80 to F0.';return;}
  if(getRuntime()?.debugCommand?.(mode,address))field('Note').textContent='';
 }
 function onClick(name,action){
  const button=field(name);
  button.addEventListener('click',()=>{if(isSelected()&&!button.disabled)action();});
 }
 onClick('Pause',()=>pause(getRuntime()?.status.state!=='paused'));
 onClick('Step',()=>command('step'));onClick('Inspect',()=>command('inspect'));
 onClick('Over',()=>{if(!field('Over').hidden)command('over');});
 onClick('Out',()=>{if(!field('Out').hidden)command('out');});
 onClick('ApplyWatches',()=>{
  const runtime=getRuntime(),note=field('WatchStatus');
  if(runtime?.status.debugWatchesSupported!==true||typeof runtime.setDebugWatches!=='function')return;
  try{
   const addresses=parseWatches(field('Watches').value);
   if(runtime.setDebugWatches(addresses)){
    note.textContent=addresses.length?`${addresses.length} watch(es) armed. Execution stops when a value changes.`:'Watches cleared.';
    const status=runtime.status;
    if(addresses.length&&status.state==='paused'&&!status.debugBusy&&status.debug)runtime.debugCommand?.('inspect',status.debug.address);
   }else note.textContent='Watches could not be set.';
  }catch(error){note.textContent=error.message;}
 });
 onClick('Reveal',()=>{const at=position();if(at)reveal(at);});
 onClick('Apply',()=>{
  try {
   const points=resolveDebugBreakpoints(field('Points').value,locations(),rawRange);
   if(setManual(points))field('Note').textContent=points.length?`${points.length} breakpoint(s) armed.`:'Breakpoints cleared.';
  }catch(error){field('Note').textContent=error.message;}
 });
 return {reset,render,position,locations};
}
