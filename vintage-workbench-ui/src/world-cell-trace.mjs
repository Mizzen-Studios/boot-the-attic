import {createCc65Runner,COMPILER_VERSION} from './compilers/cc65-wasi.mjs';
import {NROM_CONFIG,validateSource,validateNrom} from './compilers/cc65-core.mjs';
import {proveWorldRoute} from './world-native-proof.mjs';
import {createNesCore} from './emulators/nes-core.mjs';
import {sha256} from './ghost-byte-proof.mjs';
import {captureCellTraceRequest} from './world-cell-trace-result.mjs';
import {deriveWorldCellLinkage} from './world-cell-linkage.mjs';

// Opt-in experiment only. Ordinary compilation and the v1 route proof stay unchanged.
export async function compileWorldWithDebug(source,{wasmBinary={}}={}){
  validateSource(source);const diagnostics=[],run=createCc65Runner({wasmBinary,diagnostics});
  const asm=await run('ca65',['--cpu','6502','-g','-o','main.o','main.asm'],{'main.asm':source});
  const object=asm.getFile('main.o')?.getBytes();if(!object?.length)throw Error('Debug assembly produced no object.');
  const linked=await run('ld65',['-C','nrom.cfg','-o','program.nes','-m','program.map','--dbgfile','program.dbg','main.o'],{'main.o':object,'nrom.cfg':NROM_CONFIG});
  const program=new Uint8Array(linked.getFile('program.nes')?.getBytes()||[]),debugText=linked.getFile('program.dbg')?.getBytesAsString();
  validateNrom(program,linked.getFile('program.map')?.getBytesAsString()||'');
  if(typeof debugText!=='string'||new TextEncoder().encode(debugText).length>131072)throw Error('Linker metadata is missing or exceeds bounds.');
  return {program,diagnostics,debugText,sourceSha256:await sha256(source),binarySha256:await sha256(program),compilerVersion:COMPILER_VERSION};
}

export async function traceWorldCell(request,{compile=compileWorldWithDebug,createCore=createNesCore,signal,onProgress=()=>{}}={}){
  const captured=captureCellTraceRequest(request),maps=[],frames=[];
  const abort=()=>{if(signal?.aborted)throw new DOMException('Cell trace cancelled.','AbortError');};
  abort();if(await sha256(JSON.stringify(captured.input))!==captured.reference.inputSha256)throw Error('Cell trace input differs from the verified route.');abort();
  let debugText;
  const proof=await proveWorldRoute(captured.input,{signal,onProgress,compile:async source=>{
    abort();const result=await compile(source);abort();
    const sourceHash=await sha256(source),binaryHash=await sha256(result.program);abort();
    if(sourceHash!==captured.reference.sourceSha256||binaryHash!==captured.reference.binarySha256)throw Error('Debug compilation differs from the verified source or cartridge.');
    const linkage=deriveWorldCellLinkage({input:captured.input,source,program:result.program,debugText:result.debugText,cellIndex:captured.cellIndex});
    if(linkage.ramBase!==0x300)throw Error('Linked RAM base differs from the actual replay probe.');
    debugText=result.debugText;return result;
  },createCore:async program=>{
    const core=await createCore(program);
    return {...core,inspect(address,length){
      const measured=core.inspect(address,length);
      if(address===0x300&&length===192){
        if(!(measured.ram instanceof Uint8Array)||measured.ram.length!==192||maps.length>=257||!Number.isInteger(measured.frames))throw Error('Invalid native map observation.');
        maps.push(measured.ram.slice());frames.push(measured.frames);
      }
      return measured;
    }};
  }});
  abort();if(proof.status!=='matched')throw Error('Fresh native trace did not match the editor.');
  for(const [key,value] of Object.entries(captured.reference))if(proof[key]!==value)throw Error('Fresh native '+key+' differs from the verified route.');
  if(maps.length!==proof.observations.length)throw Error('Native trace is missing map snapshots.');
  return {format:'second-life-world-cell-trace',version:1,cellIndex:captured.cellIndex,debugText,proof,mapSnapshots:maps,frameCounts:frames};
}
