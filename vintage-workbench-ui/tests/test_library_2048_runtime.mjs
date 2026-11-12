// Exact production worker in Node, not browser / Canvas / WebGL verification.
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {baseline,buildAll,evidenceRoot} from '../docs/game-library/2048-2600/build.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
const {createAtari2600Core}=await import(pathToFileURL(resolve(baseline,'src/emulators/atari2600-core.mjs')));
function player(){
 const worker=new Worker(pathToFileURL(resolve(baseline,'tests/fixtures/atari2600-node-worker.mjs')));
 let waiter=null;
 worker.on('message',data=>{ if(data.type==='error')waiter?.reject(new Error(data.error));else waiter?.resolve(data);waiter=null;});
 worker.on('error',error=>{waiter?.reject(error);waiter=null;});
 const send=m=>new Promise((resolve,reject)=>{assert.equal(waiter,null);waiter={resolve,reject};worker.postMessage(m);});
 return {async load(program){assert.equal((await send({type:'load',program,board:'4k'})).type,'ready');}, async step(){const r=await send({type:'frame',count:1});assert.equal(r.type,'frame');return r;}, key(code,down){worker.postMessage({type:'key',code,down});}, release(){worker.postMessage({type:'release'});},stop(){return worker.terminate();}};
}
function difference(a,b){
 let pixels=0,left=160,top=192,right=-1,bottom=-1;
 for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]){const x=i/4%160,y=Math.floor(i/4/160);pixels++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 return {pixels,bounds:pixels?{left,top,right,bottom}:null};
}
function png(rgba){
 const crc=bytes=>{let c=0xffffffff;for(const byte of bytes){c^=byte;for(let bit=0;bit<8;bit++)c=c>>>1^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
 const chunk=(type,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);Buffer.from(data).copy(b,8);b.writeUInt32BE(crc(b.subarray(4,-4)),b.length-4);return b;};
 const header=Buffer.alloc(13);header.writeUInt32BE(160);header.writeUInt32BE(192,4);header[8]=8;header[9]=6;
 const rows=Buffer.alloc(192*641);for(let y=0;y<192;y++)Buffer.from(rgba.subarray(y*640,(y+1)*640)).copy(rows,y*641+1);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
}
const directionEvents=new Map([[125,'ArrowLeft'],[157,'ArrowUp'],[189,'ArrowRight'],[221,'ArrowDown']]);
async function run(program,{fire=false,arrows=false}={}){
 const p=player(),frames={};
 try{await p.load(program);
  for(let frame=1;frame<=250;frame++){
   if(fire&&frame===121)p.key('Space',true);
   if(fire&&frame===123)p.release();
   if(arrows&&directionEvents.has(frame))p.key(directionEvents.get(frame),true);
   if(arrows&&directionEvents.has(frame-2))p.release();
   const result=await p.step();assert.equal(result.frames,frame);
   if([120,122,250].includes(frame))frames[frame]=result.rgba;
  }
  return frames;
 }finally{await p.stop();}
}
function boardSnapshot(core){return {cells:Array.from({length:29},(_,i)=>core.read(0x80+i)),gameState:core.read(0xa8),score:Array.from({length:3},(_,i)=>core.read(0xc0+i))};}
const {original,edited,evidence:build}=await buildAll();
const [noInput,noArrows,played,edit]=await Promise.all([run(original.program),run(original.program,{fire:true}),run(original.program,{fire:true,arrows:true}),run(edited.program)]);
const fireDifference=difference(noInput[122],played[122]),arrowDifference=difference(noArrows[250],played[250]),editDifference=difference(noInput[120],edit[120]);
assert.ok(fireDifference.pixels>0,'matched-frame no-fire control must differ');
assert.ok(arrowDifference.pixels>0,'matched-frame no-arrow control must differ');
assert.deepEqual(editDifference,{pixels:83,bounds:{left:92,top:126,right:107,bottom:136}});
const occupancy=rgba=>Array.from({length:rgba.length/4},(_,p)=>Number(Boolean(rgba[p*4]||rgba[p*4+1]||rgba[p*4+2])));
assert.deepEqual(occupancy(noInput[120]),occupancy(edit[120]),'color-only edit preserves non-black pixel geometry');
const core=createAtari2600Core(original.program,{board:'4k'}),snapshots={};
try{
 for(let frame=1;frame<=250;frame++){
  if(frame===121)core.key('Space',true);if(frame===123)core.releaseKeys();
  if(directionEvents.has(frame))core.key(directionEvents.get(frame),true);
  if(directionEvents.has(frame-2))core.releaseKeys();
  const result=core.frame();
  if([120,122,250].includes(frame)){snapshots[frame]=boardSnapshot(core);assert.equal(hash(result.rgba),hash(played[frame]),'read-only native inspection and production worker framebuffer must match');}
 }
 assert.equal(snapshots[120].gameState,0);assert.notEqual(snapshots[122].gameState,0);
 assert.notDeepEqual(snapshots[122].cells,snapshots[250].cells);
 assert.ok(snapshots[250].score.some(v=>v!==0),'four-direction sequence produces a scored merge');
}finally{core.dispose();}
const images={title120:noInput[120],noFire122:noInput[122],started122:played[122],noArrow250:noArrows[250],played250:played[250],editedTitle120:edit[120]};
const imageEvidence={};
for(const [name,rgba]of Object.entries(images)){
 assert.equal(rgba.length,160*192*4);for(let i=3;i<rgba.length;i+=4)assert.equal(rgba[i],255);
 const bytes=png(rgba);await writeFile(resolve(evidenceRoot,name+'.png'),bytes);
 imageEvidence[name]={framebufferSha256:hash(rgba),pngSha256:hash(bytes),file:name+'.png'};
}
const evidence={evidence:'Real ca65/ld65 WASM and exact production 6502.ts module Worker under a Node bridge. PNGs contain exact emulator RGBA framebuffer pixels. No browser, Canvas, WebGL, mobile, audible audio, physical hardware or preview-deployment claim.',compilerVersion:build.compilerVersion,romSha256:build.romSha256,emulator:{name:'6502.ts',commit:'9c59f7d01e316a290480dd432a41cbab4e0238a9',region:'NTSC',cartridge:'unbanked 4 KiB',width:160,height:192},fireControl:{atFrame:122,pressBefore:121,releaseBefore:123,difference:fireDifference},arrowControl:{atFrame:250,sequence:[...directionEvents].map(([frame,code])=>({pressBefore:frame,code,releaseBefore:frame+2})),difference:arrowDifference},colorEdit:{before:'ScoreColor = $28',after:'ScoreColor = $C8',atFrame:120,difference:editDifference,nonBlackPixelGeometryEqual:true},nativeReadOnlySnapshots:snapshots,images:imageEvidence};
await writeFile(resolve(evidenceRoot,'runtime.json'),JSON.stringify(evidence,null,2)+'\n');
console.log(JSON.stringify(evidence,null,2));
