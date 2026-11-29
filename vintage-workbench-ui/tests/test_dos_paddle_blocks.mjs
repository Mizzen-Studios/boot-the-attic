import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const hash=b=>createHash('sha256').update(b).digest('hex');
const dir=new URL('../artifacts/dos-paddle-blocks/',import.meta.url);
const source=await readFile(new URL('../src/games/dos-paddle-blocks/main.asm',import.meta.url),'utf8');
const records=[];let live=0,maxLive=0;
const createWorker=script=>{
 assert.equal(live,0,'guests must not overlap');live++;maxLive=Math.max(maxLive,live);
 const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:String(script)}});
 const record={exit:null};records.push(record);
 const worker={postMessage:(...args)=>thread.postMessage(...args),terminate(){return record.exit??=(thread.terminate().then(()=>{live--;}));}};
 thread.on('message',data=>worker.onmessage?.({data}));thread.on('error',error=>worker.onerror?.(error));return worker;
};
const settle=async()=>{await Promise.all(records.map(r=>r.exit).filter(Boolean));assert.equal(live,0);};
const read=async path=>new Uint8Array(await readFile(new URL(path,import.meta.url)));
const deps={createWorker,fetchAsset:name=>read('../src/vendor/'+name)};
async function build(text){const compiler=createBrowserNasmCompiler({...deps,fetchFile:name=>read('./fixtures/private-legacy-nasm/'+name)});try{return await compiler.compile(text,{timeoutMs:60000});}finally{compiler.dispose();await settle();}}
const observations=[];
function observe(label,details={}){observations.push({label,...details});console.log(label,details);}
function createRun(){
 let last=null,frames=0;const text=[];
 const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>{last=image.data.slice();}})};
 const adapter=createBrowserDosAdapter({...deps,createCanvas:()=>canvas,onFrame:()=>frames++,onOutput:s=>text.push(s)});
 const pix=(x,y)=>last&&canvas.width===320&&canvas.height===200?[...last.slice((y*320+x)*4,(y*320+x)*4+3)]:null;
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const until=async(fn,label,ms=15000)=>{const start=Date.now();while(Date.now()-start<ms){if(fn())return;await wait(20);}assert.fail(label+JSON.stringify({width:canvas.width,height:canvas.height,frames,paddle:pix(140,170),border:pix(50,30),text:text.slice(-1)}));};
 const press=async code=>{assert(adapter.key(code,true));await wait(30);assert(adapter.key(code,false));await wait(55);};
 const green=[0,168,0],white=[255,255,255],cyan=[0,168,168],black=[0,0,0];
 const rgb=()=>{const out=Buffer.alloc(320*200*3);for(let i=0;i<320*200;i++)out.set(last.slice(i*4,i*4+3),i*3);return out;};
 return {adapter,pix,same,until,press,green,white,cyan,black,get pixels(){return last?.slice()},get frames(){return frames},get output(){return text.join('\n')},async screenshot(name){await writeFile(new URL(name+'.ppm',dir),Buffer.concat([Buffer.from('P6\n320 200\n255\n'),rgb()]));},async start(program){await adapter.start({program});await until(()=>same(pix(160,100),white),'initial ball');},async stop(){await adapter.dispose();await settle();}};
}
test('DOS Paddle Blocks: actual NASM source build and native play/edit evidence',{timeout:300000},async()=>{
 await mkdir(dir,{recursive:true});
 const normal=await build(source);await writeFile(new URL('PADDLE.COM',dir),normal.program);observe('Production NASM compiles 8086-compatible source',{bytes:normal.program.length,sha256:normal.binarySha256});
 let initial,scoreZero;
 const region=(bytes,x,y,w,h)=>{const out=[];for(let row=y;row<y+h;row++)out.push(...bytes.slice((row*320+x)*4,(row*320+x+w)*4));return Uint8Array.from(out);};
 const run=createRun();
 try {
  await run.start(normal.program);await wait(150);initial=run.pixels;scoreZero=region(initial,160,16,40,8);await run.screenshot('initial');
  await wait(1100);assert.deepEqual(run.pixels,initial);observe('Matched no-input control remains byte-identical before launch',{rgbaSha256:hash(initial)});
  await run.press('ArrowRight');await run.until(()=>run.same(run.pix(172,170),run.green),'right movement');
  const moved=run.pixels;let changed=0;for(let i=0;i<initial.length;i+=4)if(!initial.slice(i,i+4).every((v,j)=>v===moved[i+j]))changed++;
  assert.equal(changed,10);await run.screenshot('moved-right');observe('Right input moves paddle five pixels versus matched idle control',{changedPixels:changed});
  await run.press('ArrowLeft');await run.until(()=>run.same(run.pix(131,170),run.green),'left movement');assert.deepEqual(run.pixels,initial);observe('Left reverses movement with all other pixels unchanged');
  for(let i=0;i<24;i++)await run.press('ArrowRight');
  await run.until(()=>run.same(run.pix(230,170),run.green),'right boundary');assert(run.same(run.pix(229,170),run.black));assert(run.same(run.pix(270,170),run.black));observe('Repeated right input clamps paddle at x=230');
  for(let i=0;i<40;i++)await run.press('ArrowLeft');
  await run.until(()=>run.same(run.pix(50,170),run.green),'left boundary');assert(run.same(run.pix(49,170),run.black));observe('Repeated left input clamps paddle at x=50');
  await run.press('KeyR');await run.until(()=>run.same(run.pix(140,170),run.green),'restart ready');assert.deepEqual(run.pixels,initial);observe('Restart resets ready screen exactly after repeated inputs');
  await run.press('Space');await run.until(()=>!run.same(run.pix(160,100),run.white),'launched ball');observe('Space starts native ball animation');
  // No paddle input: the initial diagonal cannot hit x=130..169.
  await wait(4500);let loss=run.pixels;await wait(400);assert.deepEqual(run.pixels,loss);assert.notDeepEqual(region(loss,0,0,320,8),region(initial,0,0,320,8));assert.deepEqual(region(loss,160,16,40,8),scoreZero);await run.screenshot('natural-miss');observe('Natural no-input miss freezes ball, retains score zero and changes status');
  await run.press('Space');assert.deepEqual(run.pixels,loss);observe('Space cannot silently relaunch a lost game');
  await run.press('KeyR');await run.until(()=>run.same(run.pix(160,100),run.white),'restart after miss');assert.deepEqual(run.pixels,initial);observe('R replays after a natural miss');
  for(let i=0;i<15;i++)await run.press('ArrowRight');
  await run.until(()=>run.same(run.pix(205,170),run.green),'paddle positioned');
  await run.press('Space');await run.until(()=>hash(region(run.pixels,160,16,40,8))!==hash(scoreZero),'natural paddle hit scores',7000);
  await run.screenshot('natural-score');observe('Positioned paddle naturally intercepts the moving ball and increments visible score');
  // A rising ball demonstrates a bounce, not just an incremented score display.
  await run.until(()=>{for(let y=145;y<160;y++)for(let x=210;x<245;x++){const c=run.pix(x,y);if(c&&!run.same(c,run.black))return true;}return false;},'rising reflected ball');observe('Ball visibly travels upward after paddle collision');
  await run.press('KeyR');await run.until(()=>run.same(run.pix(160,100),run.white),'restart after score');assert.deepEqual(run.pixels,initial);observe('Replay clears score and restores starting state after scoring');
 }finally{await run.stop();}
 const modifiedSource=source.replace('border_color equ 0x03','border_color equ 0x0D');assert.notEqual(modifiedSource,source);
 const edited=await build(modifiedSource);assert.notEqual(edited.binarySha256,normal.binarySha256);await writeFile(new URL('EDITED.COM',dir),edited.program);
 const editRun=createRun();let editPixels;
 try{await editRun.start(edited.program);await wait(150);editPixels=editRun.pixels;await editRun.screenshot('edited-border');}finally{await editRun.stop();}
 let editChanges=0;for(let i=0;i<initial.length;i+=4){if(!initial.slice(i,i+4).every((v,j)=>v===editPixels[i+j])){editChanges++;const x=(i/4)%320,y=Math.floor(i/4/320);assert(y===30||(x===50||x===270)&&y>=30&&y<170);}}
 assert.equal(editChanges,499);observe('Visible source edit changes only cyan border to magenta',{changedPixels:editChanges,binarySha256:edited.binarySha256});
 // Reimport the exact exported COM bytes into a fresh real guest.
 const reimport=createRun();try{await reimport.start(new Uint8Array(await readFile(new URL('PADDLE.COM',dir))));await wait(150);assert.deepEqual(reimport.pixels,initial);observe('Exported COM reimports to an identical initial framebuffer');await reimport.press('Escape');await reimport.until(()=>reimport.output.includes('A:\\>'),'native DOS exit');observe('Guest Escape returns to the actual FreeDOS command prompt');}finally{await reimport.stop();}
 // Explicit initial-data fixtures accelerate otherwise slow game branches.
 // The distributed source/binary above retains score zero and three-hit first spawn.
 for(const mode of ['block','win']){
  const fixtureSource=mode==='block'?source.replace('mov byte [hits_needed_for_block],3','mov byte [hits_needed_for_block],1'):source.replace('mov word [score],0','mov word [score],29');
  const fixture=await build(fixtureSource),game=createRun();
  try{
   await game.start(fixture.program);await wait(150);const ready=game.pixels;
   for(let i=0;i<15;i++)await game.press('ArrowRight');
   const initialScore=hash(region(game.pixels,160,16,40,8));await game.press('Space');
   await game.until(()=>hash(region(game.pixels,160,16,40,8))!==initialScore,'fixture paddle hit',7000);
   if(mode==='block'){
    const lit=()=>{let n=0;for(let y=35;y<161;y++)for(let x=55;x<266;x++)if(!game.same(game.pix(x,y),game.black))n++;return n;};
    await game.until(()=>lit()>=200,'native block spawns');await game.screenshot('fixture-block');observe('Native random-block spawn and embedded digit draw',{fixture:'Only initial first-block threshold lowered from 3 to 1',litPlayfieldPixels:lit()});
   }else{
    await wait(300);const won=game.pixels;await wait(500);assert.deepEqual(game.pixels,won);await game.press('Space');assert.deepEqual(game.pixels,won);await game.screenshot('fixture-win');observe('Native final paddle hit reaches 30 points and holds victory state',{fixture:'Only initial score set to 29'});
   }
   await game.press('KeyR');await game.until(()=>game.same(game.pix(160,100),game.white),'fixture replay');assert.deepEqual(game.pixels,ready);observe(mode+' fixture can replay to identical initial state');
  }finally{await game.stop();}
 }
 const repeated=await build(source);assert.equal(repeated.binarySha256,normal.binarySha256);observe('Second fresh production build is byte-identical');
 const report={passed:true,nodeVersion:process.version,v8:process.versions.v8,hostFlags:process.execArgv.filter(x=>/^--(?:wasm-num-compilation-tasks|no-wasm-tier-up|test-concurrency)/.test(x)),scope:'Production NASM 2.16.03 runs in actual FreeDOS/v86; emitted COM runs in a fresh v86 guest. Production Workers under Node with captured Canvas pixels, not browser UI QA.',timestamp:new Date().toISOString(),sourceSha256:normal.sourceSha256,binarySha256:normal.binarySha256,binaryBytes:normal.program.length,editedSourceSha256:edited.sourceSha256,editedBinarySha256:edited.binarySha256,initialFramebufferSha256:hash(initial),editedFramebufferSha256:hash(editPixels),observations,workerLifecycle:{created:records.length,maxLive,remaining:live},unverified:['Browser UI and Canvas/WebGL acceptance','Physical 8086 hardware','Audible audio (game contains no sound code)','Unassisted full 30-point playthrough and exhaustive random-block collisions']};
 await writeFile(new URL('native-evidence.json',dir),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
});
