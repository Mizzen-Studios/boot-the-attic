import {C64_DEBUG_FORMAT} from './compilers/cc65-debug.mjs';
import {createDebugSourceMap,resolveDebugBreakpoints} from './live-debug-source.mjs';
const code={format:C64_DEBUG_FORMAT,min:0x080d,max:0x9fff};
const hex=(value,width=2)=>value.toString(16).toUpperCase().padStart(width,'0');
const reasons={breakpoint:'Breakpoint',pause:'Paused',inspect:'Paused',step:'Stepped one instruction',unavailable:'No instruction retired'};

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
 onClick('Apply',()=>{try{
  const points=resolveDebugBreakpoints(field('Points').value,locations(),{min:0,max:0xffff});
  if(setManual(points))field('Note').textContent=points.length?`${points.length} breakpoint(s) armed.`:'Breakpoints cleared.';
 }catch(error){field('Note').textContent=error.message;}});
 return {reset,render,position,locations};
}
