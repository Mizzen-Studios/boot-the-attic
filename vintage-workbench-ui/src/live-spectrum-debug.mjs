import {SPECTRUM_DEBUG_FORMAT} from './compilers/spectrum-compiler-core.mjs';
import {createDebugSourceMap,resolveDebugBreakpoints} from './live-debug-source.mjs';

import {parseSpectrumSnapshot} from './emulators/spectrum-format.mjs';

const hex = (value, width=2) => value.toString(16).toUpperCase().padStart(width,'0');
const stopLabel = {breakpoint:'Breakpoint',paused:'Paused',step:'Stepped one instruction',return:'Returned to the caller',limit:'Step limit reached',untracked:'Execution left tracked code',halted:'CPU halted; resume to wait for an interrupt'};
const ramRange = /^([4-9a-f][0-9a-f]{3})$/i;
const sourceRange = {min:0x6000,max:0xfeff,format:SPECTRUM_DEBUG_FORMAT};

/** Bind to the room's single runtime and keep all panel-specific state here. */
export function bindSpectrumDebug({element,isSelected,getRuntime,isCurrent,pause,reveal,setManual}) {
  const panel=element('liveSpectrumDebug');
  let build=null, locations=new Map(), instructionBytes=new Map();
  const field = name => element('spectrumDebug'+name);
  function currentLocations() {
    return build && isCurrent(build) ? locations : new Map();
  }
  function position() {
    const sample=getRuntime()?.status.debug;
    if(!sample||sample.atInstruction===false)return null;
    const bytes=instructionBytes.get(sample.pc);
    return bytes?.every((value,index)=>sample.opcode[index]===value)?currentLocations().get(sample.pc):null;
  }
  function reset(candidate=null) {
    build=candidate?.kind==='compiled'?candidate:null;
    locations=createDebugSourceMap(build,sourceRange);
    instructionBytes=new Map();
    if(locations.size) {
      const {memory}=parseSpectrumSnapshot(build.program,{format:'sna'});
      for(const [pc,,length] of build.debugInfo.locations){
        if(locations.has(pc)&&Number.isInteger(length)&&length>=1&&length<=3)
          instructionBytes.set(pc,memory.slice(pc-0x4000,pc-0x4000+length));
      }
    }
    field('Points').value='';field('Note').textContent='';
  }
  function render(busy=false) {
    panel.hidden=!isSelected();
    if(panel.hidden)return;
    const status=getRuntime()?.status;
    const enabled=status?.debugSupported&&['running','paused'].includes(status.state);
    const paused=enabled&&status.state==='paused', waiting=!!status?.debugBusy;
    const sample=paused?status.debug:null;
    field('State').textContent=!enabled?'Run a 48K snapshot to debug.':waiting?'Waiting for Z80…'
      :sample?(stopLabel[sample.reason]||'Paused')+' · $'+hex(sample.pc,4):paused?'Paused':'Running';
    field('Pause').textContent=paused?'Resume':'Pause';
    field('Pause').dataset.debugIcon=paused?'continue':'pause';
    const pauseLabel=paused?'Continue (F5)':'Pause (F5)';
    field('Pause').setAttribute('aria-label',pauseLabel);field('Pause').title=pauseLabel;
    field('Pause').disabled=busy||!enabled||waiting;
    field('Step').disabled=field('Inspect').disabled=busy||!paused||waiting;
    field('Apply').disabled=busy||!enabled||waiting;
    field('Points').placeholder=status?.debugRom?'0038, MAIN.ASM:42':'8000, MAIN.ASM:42';
    const at=sample?position():null;
    field('Reveal').disabled=!at||busy||waiting;
    field('Source').textContent=at?`${at.path}:${at.line} · ${at.source}`
      :sample?(sample.atInstruction===false?'CPU halted. Resume to wait for an interrupt.':build&&!isCurrent(build)?'Source changed. Rebuild for line mapping.':'No source mapped at this address.'):'';
    field('Memory').textContent=sample?[
      `PC ${hex(sample.pc,4)}  SP ${hex(sample.sp,4)}  IX ${hex(sample.ix,4)}  IY ${hex(sample.iy,4)}`,
      `A ${hex(sample.a)}  BC ${hex((sample.b<<8)|sample.c,4)}  DE ${hex((sample.d<<8)|sample.e,4)}  HL ${hex((sample.h<<8)|sample.l,4)}`,
      '$'+hex(sample.address,4)+'  '+Array.from(sample.ram,value=>hex(value)).join(' '),
    ].join('\n'):'';
  }
  function command(mode) {
    const addressText=field('Address').value.trim(), address=Number.parseInt(addressText,16);
    if(!ramRange.test(addressText)||address>0xfff0){field('Note').textContent='Enter a RAM address from 4000 to FFF0.';return;}
    if(getRuntime()?.debugCommand?.(mode,address))field('Note').textContent='';
  }
  function onClick(name,action) {
    const button=field(name);
    button.addEventListener('click',()=>{if(isSelected()&&!button.disabled)action();});
  }
  onClick('Pause',()=>pause(getRuntime()?.status.state!=='paused'));
  onClick('Step',()=>command('step'));onClick('Inspect',()=>command('inspect'));
  onClick('Reveal',()=>{const at=position();if(at)reveal(at);});
  onClick('Apply',()=>{
    const runtime=getRuntime();
    try {
      const points=resolveDebugBreakpoints(field('Points').value,currentLocations(),{min:runtime?.status.debugRom?0:0x4000,max:0xffff});
      if(setManual(points))field('Note').textContent=points.length?`${points.length} breakpoint(s) armed.`:'Breakpoints cleared.';
    }catch(error){field('Note').textContent=error.message;}
  });
  return {reset,render,position,locations:currentLocations};
}
