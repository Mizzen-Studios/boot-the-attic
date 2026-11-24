// Instruction-boundary runner for the pinned JSNES NROM core.
// The frame accounting follows vendor/jsnes/src/nes.js, MIT licensed.

/** @typedef {'frame'|'step'|'breakpoint'} StopReason */
/** @typedef {{reason:StopReason,pc:number,frames:number,instructions:number}} Stop */

/** Validated opcode address. JSNES stores the address minus one. */
export function nesOpcodeAddress(cpu) {
  return (cpu.REG_PC+1)&0xffff;
}

/** @param {InstanceType<typeof import('../vendor/jsnes/src/nes.js').default>} nes */
export function createNesInstructionRunner(nes,initialFrames=0) {
  const {cpu,ppu,papu}=nes;
  let inFrame=false,frames=initialFrames,stoppedAt=null;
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
  /** @param {'frame'|'step'} mode @param {ReadonlySet<number>} [breakpoints] @returns {Stop} */
  function run(mode,breakpoints=new Set()){
    if(nes.crashed)throw Error('NES CPU cannot resume after a crash.');
    let instructions=0,skip=stoppedAt;
    stoppedAt=null;
    try{
      for(let budget=0;budget<40000;budget++){
        if(!inFrame){
          nes.controllers[1].clock();nes.controllers[2].clock();ppu.startFrame();inFrame=true;
        }
        const address=nextOpcode();
        if(mode==='frame'&&address!==null&&breakpoints.has(address)&&address!==skip){
          stoppedAt=address;
          return {reason:'breakpoint',pc:address,frames,instructions};
        }
        const result=tick();
        if(result.instruction){
          skip=null;instructions++;
          if(mode==='step')return {reason:'step',pc:nextOpcode()??nesOpcodeAddress(cpu),frames,instructions};
        }
        if(result.frame&&mode==='frame')return {reason:'frame',pc:nextOpcode()??nesOpcodeAddress(cpu),frames,instructions};
      }
      throw Error('NES debugger exceeded its execution budget.');
    }catch(error){nes.crashed=true;throw error;}
  }
  return {run};
}
