// Real NASM in FreeDOS/v86 and actual guest Left/Right keys and video output. No mock compiler.
// Independent of test_learning_expansion_dos.mjs: it reuses the same legacy NASM and v86 fixtures
// without modifying them.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
const read=p=>readFile(new URL(p,import.meta.url)),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const boundarySource=(await read('../src/examples/dos-boundary.asm')).toString();

const ORIGINAL_LINE='WALL_X equ 48',EDITED_LINE='WALL_X equ 36';
const ORIGINAL_LIMIT=48,EDITED_LIMIT=36,START_COLUMN=20,PLAYER_ROW=10,WALL_ROWS=[9,10,11];
const BLACK=0x000000,RED=(168<<16)|0|0; // the production v86 palette's red (168,0,0), used by the @ background

// Production worker lifecycle, copied from the learning DOS test: one guest isolate at a time, every exit awaited.
const workers=[],liveWorkers=new Set();let exitedWorkers=0,maxLiveWorkers=0;
const createWorker=script=>{
 assert.equal(liveWorkers.size,0,'previous Node guest must fully exit before the next one boots');
 const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:String(script)}});
 const record={thread,exit:null};workers.push(record);liveWorkers.add(record);maxLiveWorkers=Math.max(maxLiveWorkers,liveWorkers.size);
 const wrapper={postMessage:(...args)=>thread.postMessage(...args),terminate(){
  if(!record.exit)record.exit=thread.terminate().then(()=>{liveWorkers.delete(record);exitedWorkers++;});
  return record.exit;
 }};
 thread.on('message',data=>wrapper.onmessage?.({data}));thread.on('error',error=>wrapper.onerror?.(error));
 return wrapper;
};
async function settleWorkers(){await Promise.all(workers.map(record=>record.exit).filter(Boolean));assert.equal(liveWorkers.size,0,'all Node guest exits are awaited');}
const dependencies={createWorker,fetchAsset:async name=>new Uint8Array(await read('../src/vendor/'+name))};
const compiler=createBrowserNasmCompiler({...dependencies,fetchFile:async name=>new Uint8Array(await read('./fixtures/private-legacy-nasm/'+name))});
async function compileAndSettle(text){try{return await compiler.compile(text);}finally{await settleWorkers();}}
async function until(predicate,label){for(let n=0;n<750&&!predicate();n++)await wait(20);assert.ok(predicate(),label);}

// Decode the production 80x25 text frame (RGBA). Each cell's background is the most common colour in the cell.
const isValidFrame=frame=>!!frame?.data&&frame.width>0&&frame.height>0&&frame.width%80===0&&frame.height%25===0&&frame.data.length===frame.width*frame.height*4;
function scene(frame){
 if(!isValidFrame(frame))return null;
 const {width,height,data}=frame,cw=width/80,ch=height/25,player=[],wall=[];
 for(let row=0;row<25;row++)for(let col=0;col<80;col++){
  const counts=new Map(),colours=[];
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const i=((row*ch+y)*width+col*cw+x)*4,key=(data[i]<<16)|(data[i+1]<<8)|data[i+2];colours.push(key);counts.set(key,(counts.get(key)||0)+1);}
  let background=colours[0],best=0;for(const [key,count] of counts)if(count>best){best=count;background=key;}
  if(background===BLACK)continue;
  const glyph=[];colours.forEach((key,index)=>{if(key!==background)glyph.push(index);});
  if(background===RED)player.push({col,row,glyph});else wall.push({col,row});
 }
 return {width,height,player,wall};
}
const wallCells=limit=>WALL_ROWS.map(row=>({col:limit+1,row}));
const sameCells=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
// The scene is stable when it holds exactly one @ and a wall cell set, whatever their positions.
const sceneAt=(frame,column,limit)=>{
 const seen=scene(frame);
 return !!seen&&seen.player.length===1&&seen.player[0].row===PLAYER_ROW&&seen.player[0].col===column&&sameCells(seen.wall,wallCells(limit));
};

async function playGuest(program,limit,label){
 let frame=null,frameCount=0;
 const adapter=createBrowserDosAdapter({...dependencies,onOutput:()=>{},onFrame:()=>frameCount++,createCanvas:()=>({getContext:()=>({createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),putImageData(image){frame=image;}})})});
 const press=async code=>{adapter.key(code,true);await wait(60);adapter.key(code,false);};
 const burst=async(code,count)=>{for(let n=0;n<count;n++){adapter.key(code,true);await wait(15);adapter.key(code,false);await wait(15);}};
 const column=()=>{const seen=scene(frame);return seen&&seen.player.length===1?seen.player[0].col:null;};
 const expectAt=async(expected,why)=>{await until(()=>sceneAt(frame,expected,limit),`${label}: ${why}: @ at column ${expected}, wall at ${limit+1}`);};
 // After extra input, give the guest time to (wrongly) move and then confirm nothing changed.
 const stillAt=async(expected,why)=>{await wait(400);assert.equal(column(),expected,`${label}: ${why}`);assert.ok(sceneAt(frame,expected,limit),`${label}: ${why}: scene unchanged`);};
 const steps=[];
 try{
  await adapter.start({program});
  await expectAt(START_COLUMN,'start position');
  const first=scene(frame);
  assert.equal(first.width,720);assert.equal(first.height,400);assert.ok(frameCount>0);
  assert.ok(first.player[0].glyph.length>0,`${label}: the @ shows glyph pixels on its own background`);
  const glyph=first.player[0].glyph;
  const checkGlyph=()=>assert.deepEqual(scene(frame).player[0].glyph,glyph,`${label}: same @ glyph pixels after moving`);
  steps.push(START_COLUMN);
  // Progress: Right moves the @ one column at a time, in row 10, up to the limit.
  for(let at=START_COLUMN+1;at<=limit;at++){await press('ArrowRight');await expectAt(at,'Right key moves the @ one column');steps.push(at);}
  checkGlyph();
  // Holds at the limit under extra Right inputs, one at a time and in a quick burst.
  for(let n=0;n<3;n++){await press('ArrowRight');await stillAt(limit,'extra Right key does not cross the limit');}
  await burst('ArrowRight',8);await stillAt(limit,'burst of Right keys does not cross the limit');
  // Not stuck: Left works from the limit, a wall-side Right works again, and the limit still holds.
  await press('ArrowLeft');await expectAt(limit-1,'Left key moves back from the limit');steps.push(limit-1);
  await press('ArrowLeft');await expectAt(limit-2,'Left key keeps moving left');steps.push(limit-2);
  await press('ArrowRight');await expectAt(limit-1,'Right key moves right again');steps.push(limit-1);
  await press('ArrowRight');await expectAt(limit,'Right key reaches the limit again');steps.push(limit);
  await burst('ArrowRight',4);await stillAt(limit,'the limit holds after moving left and right again');
  checkGlyph();
  const end=scene(frame);
  assert.ok(sameCells(end.wall,wallCells(limit)),`${label}: wall still in column ${limit+1}`);
  return {limit,steps,frames:frameCount,glyphPixels:glyph.length,wall:end.wall};
 }finally{await adapter.dispose();await settleWorkers();}
}

test('dos-boundary: the @ moves with Left/Right, holds at WALL_X 48 and at the edited WALL_X 36, and moves left again',{timeout:300000},async()=>{
 assert.equal(boundarySource.split(ORIGINAL_LINE).length-1,1,'the source contains the original limit line exactly once');
 assert.ok(!boundarySource.includes(EDITED_LINE));
 const editedSource=boundarySource.replace(ORIGINAL_LINE,EDITED_LINE);
 assert.equal(editedSource.split(EDITED_LINE).length-1,1);
 assert.ok(!editedSource.includes(ORIGINAL_LINE));
 const original=await compileAndSettle(boundarySource),edited=await compileAndSettle(editedSource);
 assert.notEqual(edited.binarySha256,original.binarySha256,'the edit changes the native program');
 const before=await playGuest(original.program,ORIGINAL_LIMIT,'original WALL_X 48');
 const after=await playGuest(edited.program,EDITED_LIMIT,'edited WALL_X 36');
 assert.equal(before.glyphPixels,after.glyphPixels,'same @ glyph and background after the edit');
 assert.equal(Math.max(...before.steps),ORIGINAL_LIMIT);assert.equal(Math.max(...after.steps),EDITED_LIMIT);
 assert.deepEqual(before.wall,wallCells(ORIGINAL_LIMIT));assert.deepEqual(after.wall,wallCells(EDITED_LIMIT));
});
test.after(async()=>{compiler.dispose();await settleWorkers();assert.equal(workers.length,exitedWorkers);assert.equal(maxLiveWorkers,1);});
