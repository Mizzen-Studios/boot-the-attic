import {C64_DEBUG_FORMAT} from './compilers/cc65-debug.mjs';
import {createDebugSourceMap,resolveDebugBreakpoints} from './live-debug-source.mjs';
const code={format:C64_DEBUG_FORMAT,min:0x080d,max:0x9fff};
const hex=(value,width=2)=>value.toString(16).toUpperCase().padStart(width,'0');
const reasons={breakpoint:'Breakpoint',pause:'Paused',inspect:'Paused',step:'Stepped one instruction',unavailable:'No instruction retired',watchpoint:'Watchpoint: value changed'};
const MAX_WATCHES=8;
/** Parse space/comma-separated hex RAM addresses ($0002-$9FFF, at most eight distinct). */
function parseWatches(text){
 const addresses=[];
 for(const token of text.split(/[\s,]+/).filter(Boolean)){
  const address=Number.parseInt(token,16);
  if(!/^[0-9a-f]{1,4}$/i.test(token)||address<0x0002||address>0x9fff)throw new Error('Watch addresses must be hex RAM addresses from 0002 to 9FFF.');
  if(!addresses.includes(address))addresses.push(address);
 }
 if(addresses.length>MAX_WATCHES)throw new Error('Watch up to eight addresses.');
 return addresses;
}
const byteText=value=>Number.isInteger(value)?hex(value&0xff):'??';
function watchLines(sample){
 const lines=[],hit=sample?.watchHit;
 if(hit&&Number.isInteger(hit.address)&&Number.isInteger(hit.before)&&Number.isInteger(hit.value)&&Number.isInteger(hit.pc))
  lines.push(`Watch $${hex(hit.address,4)} changed ${byteText(hit.before)} -> ${byteText(hit.value)} (write at $${hex(hit.pc,4)})`);
 if(Array.isArray(sample?.watches))for(const entry of sample.watches)
  if(Number.isInteger(entry?.address))lines.push(`$${hex(entry.address,4)} = ${byteText(entry.value)}`);
 return lines;
}

export function bindC64Debug({element,isSelected,getRuntime,isCurrent,pause,reveal,setManual,available}){
 const panel=element('liveC64Debug'),field=name=>element('c64Debug'+name),empty=new Map();
 let build=null,map=empty;
 const locations=()=>build&&isCurrent(build)?map:empty;
 function position(){
  const sample=getRuntime()?.status.debug;
  if(!sample?.atInstruction||!build)return null;
  const position=locations().get(sample.pc);
  if(!position)return null;
  const offset=sample.pc-0x0801+2, expected=build.program.slice(offset,offset+3);
  return expected.length&&sample.opcode?.length>=expected.length&&expected.every((n,i)=>n===sample.opcode[i])?position:null;
 }
 function reset(candidate=null){
  build=candidate?.kind==='compiled'?candidate:null;map=createDebugSourceMap(build,code);
  field('Points').value='';field('Note').textContent='';
  field('Watches').value='';field('WatchChanges').checked=false;field('WatchValues').textContent='';
 }
 function render(busy=false){
  panel.hidden=!isSelected();
  if(panel.hidden)return;
  const status=getRuntime()?.status, enabled=status?.debugSupported&&['running','paused'].includes(status.state);
  const paused=enabled&&status.state==='paused',waiting=!!status?.debugBusy;
  const sample=paused?status.debug:null, at=position();
  field('State').textContent=!enabled?(available()?'Choose Start debugging to build and stop at entry.':'Select the chips engine in C64 options. VICE debugging is not available.')
   :waiting?'Waiting for 6510…':sample?`${reasons[sample.reason]} · $${hex(sample.pc,4)}`:'Running';
  const toggle=field('Pause'), label=paused?'Continue (F5)':'Pause (F5)';
  toggle.title=label;toggle.dataset.debugIcon=paused?'continue':'pause';toggle.setAttribute('aria-label',label);
  toggle.disabled=busy||waiting||!enabled;
  field('Step').disabled=busy||waiting||!sample?.atInstruction;
  field('Inspect').disabled=busy||waiting||!sample;
  field('Apply').disabled=busy||waiting||!enabled;
  field('Reveal').disabled=busy||waiting||!at;
  const watchable=!!enabled&&!!status.debugWatchesSupported;
  element('c64DebugWatchControls').hidden=!watchable;
  field('ApplyWatches').disabled=busy||!watchable||waiting;
  field('WatchValues').textContent=watchable&&sample?watchLines(sample).join('\n'):'';
  field('Source').textContent=at?`${at.path}:${at.line} · ${at.source}`:sample?'No exact source maps to these bytes. Rebuild after editing.':'';
  field('Memory').textContent=sample?[
   `PC ${hex(sample.pc,4)}  SP ${hex(sample.sp)}  P ${hex(sample.flags)}`,
   `A ${hex(sample.a)}  X ${hex(sample.x)}  Y ${hex(sample.y)}`,
   '$'+hex(sample.address,4)+'  '+sample.bytes.map(value=>hex(value)).join(' '),
  ].join('\n'):'';
 }
 function command(mode){
  const text=field('Address').value.trim(),address=Number.parseInt(text,16);
  if(!/^[0-9a-f]{1,4}$/i.test(text)||address>0xfff0){field('Note').textContent='Use a RAM address from 0000 to FFF0.';return;}
  if(getRuntime()?.debugCommand?.(mode,address))field('Note').textContent='';
 }
 function onClick(name,action){
  const button=field(name);
  button.addEventListener('click',()=>{if(isSelected()&&!button.disabled)action();});
 }
 onClick('Pause',()=>pause(getRuntime()?.status.state!=='paused'));
 onClick('Step',()=>command('step'));onClick('Inspect',()=>command('inspect'));
 onClick('Reveal',()=>{const at=position();if(at)reveal(at);});
 onClick('ApplyWatches',()=>{
  const runtime=getRuntime();
  if(!runtime?.status.debugWatchesSupported||typeof runtime.setDebugWatches!=='function')return;
  try{
   const addresses=parseWatches(field('Watches').value);
   const enabled=field('WatchChanges').checked&&addresses.length>0;
   if(runtime.setDebugWatches(addresses,enabled)){
    field('Note').textContent=!addresses.length?'Watches cleared.':enabled?`${addresses.length} watch(es) armed.`:`${addresses.length} watch(es) set; pause on change is off.`;
    const status=runtime.status;
    if(status.state==='paused'&&!status.debugBusy)command('inspect');
   }
  }catch(error){field('Note').textContent=error.message;}
 });
 onClick('Apply',()=>{try{
  const points=resolveDebugBreakpoints(field('Points').value,locations(),{min:0,max:0xffff});
  if(setManual(points))field('Note').textContent=points.length?`${points.length} breakpoint(s) armed.`:'Breakpoints cleared.';
 }catch(error){field('Note').textContent=error.message;}});
 return {reset,render,position,locations};
}
