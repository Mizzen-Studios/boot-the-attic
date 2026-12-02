// Real NASM in FreeDOS/v86 and actual guest keyboard/video output. No mock compiler.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {LEARNING_LESSONS,lessonVariant} from '../src/learning-catalog.mjs';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
const read=p=>readFile(new URL(p,import.meta.url)),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),results=[];
const source=(await read('../src/programs/dos/KEYPROOF.asm')).toString();
// dos-position edits the bundled cursor-movement example, not the keyboard proof program.
const moveSource=(await read('../src/examples/dos-move.asm')).toString();
// Decode production guest pixels (80x25 text cells, RGBA) delivered to the canvas sink.
function analyzeFrame(frame){
 if(!frame?.data||!frame.width||!frame.height||frame.data.length!==frame.width*frame.height*4)return null;
 const {width,height,data}=frame,cellWidth=width/80,cellHeight=height/25;
 if(!Number.isInteger(cellWidth)||!Number.isInteger(cellHeight))return null;
 const red=new Map();let redTotal=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4;if(data[i]===168&&data[i+1]===0&&data[i+2]===0){redTotal++;const key=Math.floor(y/cellHeight)*80+Math.floor(x/cellWidth);red.set(key,(red.get(key)||0)+1);}}
 // Pixels in a cell that differ from that cell's top-left background pixel.
 const ink=(col,row)=>{let count=0;const x0=col*cellWidth,y0=row*cellHeight,first=(y0*width+x0)*4;
  for(let y=y0;y<y0+cellHeight;y++)for(let x=x0;x<x0+cellWidth;x++){const i=(y*width+x)*4;if(data[i]!==data[first]||data[i+1]!==data[first+1]||data[i+2]!==data[first+2])count++;}
  return count;};
 return {width,height,cellWidth,cellHeight,redTotal,redCells:[...red].map(([key,pixels])=>({col:key%80,row:Math.floor(key/80),pixels})),ink};
}
// Browser Worker.terminate() returns void, while Node's bridge returns an exit
// promise. The production compiler may resolve before that promise settles.
// Never overlap teardown of one v86 isolate with boot of the next test guest.
const workers=[],liveWorkers=new Set();let exitedWorkers=0,maxLiveWorkers=0;
const trace=message=>{if(process.env.LEARNING_DOS_TRACE==='1')console.log('[learning-dos] '+message);};
const createWorker=script=>{
 assert.equal(liveWorkers.size,0,'previous Node guest must fully exit before the next one boots');
 const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:String(script)}});
 const record={thread,exit:null};workers.push(record);liveWorkers.add(record);maxLiveWorkers=Math.max(maxLiveWorkers,liveWorkers.size);
 const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){
  if(!record.exit){trace(`terminating worker ${workers.indexOf(record)+1}`);record.exit=thread.terminate().then(()=>{liveWorkers.delete(record);exitedWorkers++;trace(`exited worker ${workers.indexOf(record)+1}`);});}
  return record.exit;
 }};
 thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));
 return wrapper;
};
async function settleWorkers(){await Promise.all(workers.map(record=>record.exit).filter(Boolean));assert.equal(liveWorkers.size,0,'all Node guest exits are awaited');}

const dependencies={createWorker,fetchAsset:async name=>new Uint8Array(await read('../src/vendor/'+name))};
const compiler=createBrowserNasmCompiler({...dependencies,fetchFile:async name=>new Uint8Array(await read('./fixtures/private-legacy-nasm/'+name))});
const originals=new Map();
async function originalFor(key,text){if(!originals.has(key))originals.set(key,await compileAndSettle(text));return originals.get(key);}
async function compileAndSettle(text){try{return await compiler.compile(text);}finally{await settleWorkers();}}
async function until(predicate,label){for(let n=0;n<750&&!predicate();n++)await wait(20);assert.ok(predicate(),label);}
for(const lesson of LEARNING_LESSONS.filter(item=>item.machineId==='dos'))test(lesson.id+': compiles and produces the documented guest behaviour',{timeout:180000},async()=>{
 trace(`${lesson.id}: compiling`);
 const position=lesson.id==='dos-position',baseSource=position?moveSource:source;
 const original=await originalFor(position?'move':'keyproof',baseSource);
 const build=await compileAndSettle(lessonVariant(lesson,baseSource));assert.notEqual(build.binarySha256,original.binarySha256);
 let screen='',frameCount=0,frame=null;
 const createAdapter=()=>createBrowserDosAdapter({...dependencies,onOutput:text=>{screen=text;},onFrame:()=>frameCount++,createCanvas:()=>({getContext:()=>({createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),putImageData(image){frame=image;}})})});
 if(position){
  // Real original and edited native guests; frames are the production v86 pixels.
  const observe=async(program,column,label)=>{
   screen='';frameCount=0;frame=null;const guest=createAdapter();
   try{
    trace(`${lesson.id}: starting ${label} guest`);await guest.start({program});
    let seen=null;await until(()=>{seen=analyzeFrame(frame);return seen&&seen.redCells.length===1&&seen.ink(20,11)>0;},`${label}: native @ and fixed ^ are visible`);
    await wait(200);seen=analyzeFrame(frame);
    assert.ok(frameCount>0);assert.equal(seen.width,720);assert.equal(seen.height,400);
    assert.equal(seen.redCells.length,1,`${label}: exactly one red-background @ cell`);
    const cell=seen.redCells[0];assert.equal(cell.row,10,`${label}: @ row`);assert.equal(cell.col,column,`${label}: @ column`);
    assert.ok(cell.pixels>0&&cell.pixels<seen.cellWidth*seen.cellHeight,`${label}: red background with visible glyph pixels`);
    assert.equal(cell.pixels,seen.redTotal);
    assert.ok(seen.ink(20,11)>0,`${label}: fixed ^ at column 20 row 11`);
    assert.ok(!seen.redCells.some(item=>item.col===20&&item.row===11),'fixed ^ is not on the red background');
    return {...cell,frames:frameCount,screen};
   }finally{await guest.dispose();await settleWorkers();trace(`${lesson.id}: ${label} guest exit settled`);}
  };
  const before=await observe(original.program,20,'original'),after=await observe(build.program,36,'edited');
  assert.equal(after.pixels,before.pixels,'same @ glyph and background after the edit');
  results.push({lessonId:lesson.id,compilerVersion:build.compilerVersion,originalNativeSha256:original.binarySha256,editedNativeSha256:build.binarySha256,sourceSha256:build.sourceSha256,nativeBytes:build.program.length,frames:after.frames,observedGuestScreen:after.screen,observedGuestPixels:{original:{col:before.col,row:before.row,redPixels:before.pixels},edited:{col:after.col,row:after.row,redPixels:after.pixels},fixedCaret:{col:20,row:11}},scope:'actual NASM/v86 compile and production guest video pixels'});
  return;
 }
 const adapter=createAdapter();
 const type=async(code,shift=false)=>{if(shift)adapter.key('ShiftLeft',true);adapter.key(code,true);await wait(60);adapter.key(code,false);if(shift)adapter.key('ShiftLeft',false);};
 try{
  trace(`${lesson.id}: starting guest`);await adapter.start({program:build.program});await until(()=>screen.includes('Type a key'),'guest banner appears');
  if(lesson.id==='dos-lowercase-hex'){await type('Slash',true);await until(()=>screen.includes('0x3f'),'lowercase hexadecimal nibble');}
  else {await type('KeyA',true);const expected=lesson.id==='dos-letter-mask'?'0x61':'0x41';await until(()=>screen.includes(expected),`${lesson.id}: ${expected}`);}
  if(lesson.id==='dos-banner')assert.match(screen,/MY FIRST \/ BROWSER-BUILT DOS/);
  if(lesson.id==='dos-noecho'){assert.match(screen,/>\s+ASCII = 0x41/);assert.ok(!screen.includes('> A'),'no separate A echo');}
  if(lesson.id==='dos-linebreaks'){assert.match(screen,/ASCII = 0x41[^\n]*\n[ \t]*\n>/);await type('KeyB',true);await until(()=>screen.includes('0x42'),'second unchanged ASCII report');}
  if(lesson.id==='dos-letter-mask'){assert.match(screen,/> A\s+ASCII = 0x61/);await type('KeyZ',true);await until(()=>screen.includes('0x7A'),'Z maps to z');}
  if(lesson.id==='dos-exit'){await type('KeyQ');await until(()=>/A:\\>/.test(screen),'guest returns to A drive DOS prompt');assert.ok(!screen.includes('0x71'),'quit key does not get a hex report');assert.equal(adapter.status.state,'running','guest termination is not host emulator termination');}
  assert.ok(frameCount>0);
  results.push({lessonId:lesson.id,compilerVersion:build.compilerVersion,originalNativeSha256:original.binarySha256,editedNativeSha256:build.binarySha256,sourceSha256:build.sourceSha256,nativeBytes:build.program.length,frames:frameCount,observedGuestScreen:screen,scope:'actual NASM/v86 compile and keyboard-driven FreeDOS output'});
 }finally{await adapter.dispose();await settleWorkers();trace(`${lesson.id}: guest exit settled`);}
});
test.after(async()=>{compiler.dispose();await settleWorkers();assert.equal(workers.length,exitedWorkers);assert.equal(maxLiveWorkers,1);if(process.env.LEARNING_EXPANSION_WRITE_EVIDENCE==='1'){const dir=new URL('../artifacts/learning-expansion/',import.meta.url);await mkdir(dir,{recursive:true});await writeFile(new URL('dos-evidence.json',dir),JSON.stringify({scope:'Node-hosted production v86/NASM/FreeDOS; no browser/device claim.',workerLifecycle:{created:workers.length,exited:exitedWorkers,maxLive:maxLiveWorkers},results},null,2)+'\n');}});
