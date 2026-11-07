// Original assistant-authored proof; bundled source authorship is retained.
import {validateFoundryPixels, generateFoundrySource, encodeFoundryTile} from './sprite-foundry-core.mjs';
import {parseRGBDSSymbols} from './compilers/rgbds-symbols.mjs';
import {createNesCore} from './emulators/nes-core.mjs';
import {sha256, RUNTIME_VERSION, RUNTIME_SHA256, TARGET_TICKS} from './ghost-byte-proof.mjs';
export const VERSION = 'foundry-pixels-v1';
const requireProof = (ok, message) => {if (!ok) throw new Error(message);};
const check = signal => {if (signal?.aborted) throw new DOMException('Pixel proof cancelled.', 'AbortError');};
const specs = [
  {id:'gameboy',name:'Game Boy',width:160,height:144,x:72,y:56,bytes:32768},
  {id:'nes',name:'NES',width:256,height:240,x:112,y:113,bytes:40976},
];
export async function replayFoundryGameBoy(program, {runtimeFactory,signal} = {}) {
  check(signal);
  requireProof(typeof runtimeFactory === 'function', 'Local Game Boy replay runtime is unavailable.');
  const m = await runtimeFactory();
  let rom=0, emulator=0, joypad=0;
  try {
    check(signal);
    rom=m._malloc(program.length); requireProof(rom,'Replay ROM allocation failed.');
    m.HEAPU8.set(program,rom);
    emulator=m._emulator_new_simple(rom,program.length,48000,4096,2); requireProof(emulator,'Replay initialization failed.');
    joypad=m._joypad_new(); requireProof(joypad,'Replay input allocation failed.');
    m._emulator_set_default_joypad_callback(emulator,joypad);
    m._emulator_set_builtin_palette(emulator,79);
    let completed=false,frames=0;
    for(let n=0;n<512;n++) {
      check(signal);
      const event=m._emulator_run_until_f64(emulator,TARGET_TICKS);
      requireProof(!(event&0x10),'Invalid instruction during pixel replay.');
      if(event&1) frames++;
      if(event&4) {completed=true;break;}
    }
    requireProof(completed&&frames>0&&m._emulator_get_ticks_f64(emulator)===TARGET_TICKS,'Replay did not reach its exact tick budget.');
    const ptr=m._get_frame_buffer_ptr(emulator),length=m._get_frame_buffer_size(emulator);
    requireProof(Number.isInteger(ptr)&&ptr>=0&&length===160*144*4&&ptr+length<=m.HEAPU8.length,'Invalid replay framebuffer.');
    return m.HEAPU8.slice(ptr,ptr+length);
  } finally {
    try {if(emulator)m._emulator_delete(emulator);} finally {try {if(joypad)m._joypad_delete(joypad);} finally {if(rom)m._free(rom);}}
  }
}
async function replayNes(program,{signal,nesFactory=createNesCore}) {
  const core=await nesFactory(program);
  try {let frame; for(let n=0;n<60;n++){check(signal);frame=core.frame();} return new Uint8Array(frame.rgba);} finally {await core.dispose();}
}
function tileOffset(build,id) {
  if(id==='nes')return 16+32768+32;
  const symbol=parseRGBDSSymbols(build.debugInfo?.symbols).symbols.TileData;
  requireProof(symbol?.bank===0&&Number.isInteger(symbol.address)&&symbol.address>=0&&symbol.address+16<=32768,'Missing unambiguous TileData cartridge symbol.');
  return symbol.address;
}
const literalCalibration = id => id==='gameboy'
  ? '    DB $55,$33,$55,$33,$55,$33,$55,$33\n    DB $55,$33,$55,$33,$55,$33,$55,$33'
  : '.byte $55,$55,$55,$55,$55,$55,$55,$55\n.byte $33,$33,$33,$33,$33,$33,$33,$33';

export async function proveFoundryPixels(pixels, options={}) {
  // The caller can edit or replace their array immediately after this call.
  const captured=Object.freeze(validateFoundryPixels(pixels));
  const {templates,compile,signal,onProgress=()=>{}}=options;
  check(signal);
  const targets=[];
  for(const spec of specs) {
    const {id,width,height,x,y}=spec;
    requireProof(typeof templates?.[id]==='string'&&typeof compile?.[id]==='function','Exact local templates and real target compilers are required.');
    const art=await generateFoundrySource(id,captured,templates[id]);
    const blank=await generateFoundrySource(id,Array(64).fill(0),templates[id]);
    const calibrationSource=blank.source.replace(blank.assembly,literalCalibration(id));
    const sources=[art.source,blank.source,calibrationSource], builds=[];
    onProgress({target:id,stage:'compile'});
    for(const source of sources) {
      check(signal);
      const raw=await compile[id](source);
      requireProof(raw?.program instanceof Uint8Array&&raw.program.length===spec.bytes,'Compiler returned an invalid cartridge.');
      const build={...raw,program:raw.program.slice()};
      requireProof(build.sourceSha256===await sha256(source)&&build.binarySha256===await sha256(build.program)&&typeof build.compilerVersion==='string','Compiler provenance does not match the captured build.');
      builds.push(build);
    }
    const offsets=builds.map(build=>tileOffset(build,id)), offset=offsets[0];
    const expectedBytes=encodeFoundryTile(captured,id);
    const calibrationBytes=id==='gameboy'?Array.from({length:16},(_,i)=>i%2?0x33:0x55):[...Array(8).fill(0x55),...Array(8).fill(0x33)];
    for(let k=0;k<3;k++) {
      requireProof(offsets[k]===offset,'Control tile addresses disagree.');
      const expected=k===0?expectedBytes:k===1?Array(16).fill(0):calibrationBytes;
      requireProof(expected.every((v,i)=>builds[k].program[offset+i]===v),'Compiled cartridge tile bytes disagree with source drawing.');
    }
    // Controls may differ only in the sprite tile and Game Boy checksums.
    for(let k=1;k<3;k++)for(let i=0;i<spec.bytes;i++)if(builds[k].program[i]!==builds[0].program[i]) {
      requireProof((i>=offset&&i<offset+16)||(id==='gameboy'&&(i===0x14e||i===0x14f)),'Unexpected program changes outside the controlled sprite tile.');
    }
    const sourceLines=art.source.split('\n'), assemblyLines=art.assembly.split('\n');
    const anchors=sourceLines.flatMap((line,i)=>line===assemblyLines[0]&&sourceLines[i+1]===assemblyLines[1]?[i+1]:[]);
    requireProof(anchors.length===1,'Generated source tile line range is ambiguous.');
    onProgress({target:id,stage:'replay'});
    const frames=[];
    for(const build of builds){check(signal); frames.push(id==='gameboy'?await replayFoundryGameBoy(build.program,options):await replayNes(build.program,options));}
    const [frame,background,calibration]=frames;
    requireProof(frames.every(f=>f.length===width*height*4),'Invalid full-frame replay dimensions.');
    const at=(col,row)=>((y+row)*width+x+col)*4;
    // Literal calibration yields 0,1,2,3,0,1,2,3, independently of the encoder.
    const colors=[null,...[1,2,3].map(i=>calibration.slice(at(i,0),at(i,0)+4))];
    requireProof(new Set(colors.slice(1).map(c=>Array.from(c).join(','))).size===3,'Calibration did not produce distinct hardware colors.');
    const calibrationExpected=background.slice(), expected=background.slice();
    for(let row=0;row<8;row++)for(let col=0;col<8;col++) {
      if(col%4)calibrationExpected.set(colors[col%4],at(col,row));
      const value=captured[row*8+col]; if(value)expected.set(colors[value],at(col,row));
    }
    requireProof(calibration.every((v,i)=>v===calibrationExpected[i]),'Literal calibration failed the full-frame placement/transparency check.');
    requireProof(frame.every((v,i)=>v===expected[i]),'Captured drawing failed full-frame pixel comparison.');
    let changedPixels=0;
    for(let i=0;i<frame.length;i+=4)if([0,1,2,3].some(c=>frame[i+c]!==background[i+c]))changedPixels++;
    check(signal);
    targets.push({...spec,target:id,source:art.source,sourceSha256:builds[0].sourceSha256,program:builds[0].program,binarySha256:builds[0].binarySha256,compilerVersion:builds[0].compilerVersion,
      runtimeVersion:id==='gameboy'?RUNTIME_VERSION:'JSNES 2.1.0 (bundled production core)',runtimeSha256:id==='gameboy'?RUNTIME_SHA256:undefined,
      frame,frameSha256:await sha256(frame),tileOffset:offset,tileBytes:expectedBytes,sourceStartLine:anchors[0],sourceEndLine:anchors[0]+1,verifiedCellCount:64,changedPixels,
      blankFrameSha256:await sha256(background),calibrationFrameSha256:await sha256(calibration),expectedFrameSha256:await sha256(expected),
      blankBinarySha256:builds[1].binarySha256,calibrationBinarySha256:builds[2].binarySha256,
      replay:id==='gameboy'?{ticks:TARGET_TICKS,palette:79,hardware:2,input:'none'}:{frames:60,input:'none'}});
    Object.assign(targets.at(-1),{sourceHash:targets.at(-1).sourceSha256,nativeHash:targets.at(-1).binarySha256,frameHash:targets.at(-1).frameSha256,blankFrameHash:targets.at(-1).blankFrameSha256,calibrationFrameHash:targets.at(-1).calibrationFrameSha256,expectedFrameHash:targets.at(-1).expectedFrameSha256});
    onProgress({target:id,stage:'verified'});
  }
  const drawingHash=await sha256(new Uint8Array(captured));
  return {version:VERSION,pixels:captured,drawingHash,drawingSha256:drawingHash,targets};
}
