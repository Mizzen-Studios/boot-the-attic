// Instruction-boundary runner for the pinned JSNES NROM core.
// The frame accounting follows vendor/jsnes/src/nes.js, MIT licensed.

/** @typedef {'frame'|'step'|'breakpoint'|'watchpoint'|'return'|'limit'|'untracked'} StopReason */
/** @typedef {{pc:number,sp:number,returned:boolean}} Call */
/** @typedef {{reason:StopReason,pc:number,frames:number,instructions:number}} Stop */

/** Validated opcode address. JSNES stores the address minus one. */
export function nesOpcodeAddress(cpu) {
  return (cpu.REG_PC+1)&0xffff;
}

/** @param {InstanceType<typeof import('../vendor/jsnes/src/nes.js').default>} nes */
export function createNesInstructionRunner(nes,initialFrames=0) {
  const {cpu,ppu,papu}=nes;
  let inFrame=false,frames=initialFrames,stoppedAt=null;
  /** @type {Call[]} */ const calls=[];
  const changed=()=>calls.length=0;
  const stack=()=>cpu.REG_SP&255;
  const offset=(sp,d)=>0x100|((sp+d)&255);
  function trackedCall(){
    const frame=calls.at(-1);if(!frame)return null;
    const saved=(frame.pc-1)&0xffff;
    if(cpu.mem[offset(frame.sp,-1)]!==(saved&255)||cpu.mem[offset(frame.sp,0)]!==(saved>>>8))return null;
    return frame;
  }
  const empty=new Set();
  // NROM's vectors are backed by plain PRG bytes. A pending immediate NMI
  // takes an interrupt-only tick; IRQ/reset redirects the next opcode fetch.
  function nextOpcode(){
    if(cpu.nmiImmediate||cpu.cyclesToHalt!==0)return null;
    const vector=cpu.irqRequested?(cpu.irqType===2?0xfffc:cpu.irqType===0&&!cpu.F_INTERRUPT?0xfffe:null):null;
    return vector===null?nesOpcodeAddress(cpu):cpu.mem[vector]|(cpu.mem[vector+1]<<8);
  }
  /** @returns {boolean} Whether VBlank finished the current frame. */
  function finishFrame(){
    if(!ppu.frameEnded)return false;
    ppu.frameEnded=false;inFrame=false;frames++;nes.fpsFrameCount++;
    return true;
  }
  /** @returns {{frame:boolean,instruction:boolean}} */
  function tick() {
    if(cpu.cyclesToHalt!==0){
      const chunk=Math.min(cpu.cyclesToHalt,8);
      for(let i=0;i<chunk;i++)ppu.advanceDots(3);
      papu.clockFrameCounter(chunk);
      cpu.cyclesToHalt-=chunk;cpu._cpuCycleBase+=chunk;
      return {frame:finishFrame(),instruction:false};
    }
    const instruction=!cpu.nmiImmediate;
    const cycles=cpu.emulate();
    papu.clockFrameCounter(cycles,cpu.apuCatchupCycles);
    cpu.apuCatchupCycles=0;
    return {frame:finishFrame(),instruction};
  }
  /** @param {'frame'|'step'} mode @param {ReadonlySet<number>} [breakpoints] @param {number[]} [watches] @param {Call|null} [goal] */
  function run(mode,breakpoints=empty,watches=[],goal=null){
    if(nes.crashed)throw Error('NES CPU cannot resume after a crash.');
    let instructions=0,skip=stoppedAt;
    const old=watches.map(address=>cpu.mem[address]);
    const stop=(reason,pc,w=null)=>({reason,pc,frames,instructions,watchHit:w});
    stoppedAt=null;
    try{
      for(let budget=0;budget<40000;budget++){
        if(!inFrame){
          nes.controllers[1].clock();nes.controllers[2].clock();ppu.startFrame();inFrame=true;
        }
        const address=nextOpcode();
        const irq=cpu.irqRequested&&cpu.irqType===0&&!cpu.F_INTERRUPT;
        const sp=(stack()-(irq?3:0))&255;
        if(mode==='frame'&&address!==null){
          if(breakpoints.has(address)&&address!==skip){
            stoppedAt=address;return stop('breakpoint',address);
          }
          if(goal&&goal.pc===address&&goal.sp===sp&&goal.returned)return stop('return',address);
        }
        const opcode=address!==null&&address>=0x8000?cpu.mem[address]:null;
        const result=tick();
        if(result.instruction){
          skip=null;instructions++;
          if(opcode===0x20){
            if(calls.length===48)calls.shift();
            calls.push({pc:(address+3)&65535,sp,returned:false});
          }else if(opcode===0x60){
            const frame=trackedReturn(sp,calls);
            if(frame){frame.returned=true;calls.pop();}else changed();
          }else if(opcode===0x9a||opcode===null) changed(); // TXS or untracked execution.
          const pc=nextOpcode()??nesOpcodeAddress(cpu);
          for(let i=0;i<watches.length;i++){
            const value=cpu.mem[watches[i]];
            if(value!==old[i])return stop('watchpoint',pc,{address:watches[i],before:old[i],value});
          }
          if(mode==='step')return stop('step',pc);
        }
        if(result.frame&&mode==='frame')return stop('frame',nextOpcode()??nesOpcodeAddress(cpu));
      }
      throw Error('NES debugger exceeded its execution budget.');
    }catch(error){nes.crashed=true;throw error;}
  }
  // At RTS entry the saved low/high bytes must be exactly the tracked pair.
  // Check the old stack position: an immediate follow-up NMI may have moved SP.
  function trackedReturn(sp,frames){
    const top=frames.at(-1);if(!top||sp!==((top.sp-2)&255))return null;
    const saved=(top.pc-1)&65535;
    // The RTS may have already been followed by an NMI that reuses the stack
    // slots. In that case invalidate rather than reporting a misleading return.
    return cpu.mem[offset(sp,1)]===(saved&255)&&cpu.mem[offset(sp,2)]===(saved>>>8)?top:null;
  }
  function runCommand(mode,breakpoints,watches){
    if(mode==='step')return run('step',breakpoints,watches);
    let first;
    let goal=trackedCall();
    if(mode==='over'){
      const prev=calls.at(-1);
      first=run('step',breakpoints,watches);
      goal=trackedCall();
      if(first.reason!=='step'||!goal||goal===prev)return first;
    }
    if(!goal||mode==='out'&&nextOpcode()===null)
      return {reason:'untracked',pc:nextOpcode()??nesOpcodeAddress(cpu),frames,instructions:0,watchHit:null};
    const budget=first?2:3;
    for(let i=0;i<budget;i++){
      const stop=run('frame',breakpoints,watches,goal);
      if(stop.reason!=='frame')return stop;
    }
    return {reason:'limit',pc:nextOpcode()??nesOpcodeAddress(cpu),frames,instructions:0,watchHit:null};
  }
  return {run,runCommand,trackedCall};
}
