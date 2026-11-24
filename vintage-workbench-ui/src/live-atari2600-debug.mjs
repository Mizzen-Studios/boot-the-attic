import {ATARI2600_DEBUG_FORMAT} from './compilers/cc65-debug.mjs';
import {createDebugSourceMap,resolveDebugBreakpoints} from './live-debug-source.mjs';

const sourceRange={format:ATARI2600_DEBUG_FORMAT,min:0xf000,max:0xfff9};
const rawRange={min:0xf000,max:0xffff};
const hex=(value,width=2)=>value.toString(16).toUpperCase().padStart(width,'0');
const reasons={breakpoint:'Breakpoint',pause:'Paused',inspect:'Paused',step:'Stepped one instruction',unavailable:'No instruction retired'};

export function bindAtari2600Debug({element,isSelected,getRuntime,isCurrent,pause,reveal,setManual}) {
 const panel=element('liveAtari2600Debug'), field=name=>element('atari2600Debug'+name);
 const empty=new Map();
 let build=null, map=empty;
 const locations=()=>build&&isCurrent(build)?map:empty;
 function position(){
  const sample=getRuntime()?.status.debug;
  return sample?.atInstruction?locations().get(sample.pc)||null:null;
 }
 function reset(candidate=null){
  build=candidate?.kind==='compiled'?candidate:null;
  map=createDebugSourceMap(build,sourceRange);
  field('Points').value='';field('Note').textContent='';
 }
 function render(busy=false){
  panel.hidden=!isSelected();
  if(panel.hidden)return;
  const status=getRuntime()?.status;
  const enabled=status?.debugSupported&&['running','paused'].includes(status.state);
  const paused=enabled&&status.state==='paused', waiting=!!status?.debugBusy;
  const sample=paused?status.debug:null, at=position();
  field('State').textContent=!enabled?'Run an unbanked 4 KiB cartridge to debug.':waiting?'Waiting for CPU…'
   :sample?`${reasons[sample.reason]} · $${hex(sample.pc,4)}${sample.halted?' · WSYNC stall':''}`:'Running';
  const button=field('Pause'), label=paused?'Continue (F5)':'Pause (F5)';
  button.dataset.debugIcon=paused?'continue':'pause';button.textContent=label;button.title=label;
  button.setAttribute('aria-label',label);button.disabled=busy||!enabled||waiting;
  field('Step').disabled=busy||waiting||!sample?.atInstruction;
  field('Inspect').disabled=busy||waiting||!sample;
  field('Apply').disabled=busy||waiting||!enabled;
  field('Reveal').disabled=!at||busy||waiting;
  field('Source').textContent=at?`${at.path}:${at.line} · ${at.source}`
   :sample?(build&&!isCurrent(build)?'Source changed. Rebuild for line mapping.':'No source mapped at this address.'):'';
  field('Memory').textContent=sample?[
   `PC ${hex(sample.pc,4)}  SP ${hex(sample.sp)}  P ${hex(sample.flags)}`,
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
 onClick('Reveal',()=>{const at=position();if(at)reveal(at);});
 onClick('Apply',()=>{
  try {
   const points=resolveDebugBreakpoints(field('Points').value,locations(),rawRange);
   if(setManual(points))field('Note').textContent=points.length?`${points.length} breakpoint(s) armed.`:'Breakpoints cleared.';
  }catch(error){field('Note').textContent=error.message;}
 });
 return {reset,render,position,locations};
}
