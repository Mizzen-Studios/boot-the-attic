// Standalone real-native evidence for a two-pixel creative edit. No browser automation.
// Usage: node --wasm-num-compilation-tasks=0 --no-wasm-tier-up test_creative_sprite_native.mjs WORKBENCH OUTPUT [EXPECTED_RUNTIME_HASHES_JSON]
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,webcrypto} from 'node:crypto';
import {deflateSync} from 'node:zlib';
globalThis.crypto??=webcrypto;
assert.ok(process.argv[2]&&process.argv[3], 'Supply WORKBENCH and OUTPUT directories.');
const workbench=resolve(process.argv[2]),output=resolve(process.argv[3]),base=pathToFileURL(workbench+'/').href;
assert.notEqual(output,workbench, 'Evidence must not overwrite the source fixture.');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const gitSha=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
let expected=null,checked=0;
if(process.argv[4]){
 expected=JSON.parse(await readFile(process.argv[4],'utf8'));
 for(const [path,hash] of Object.entries(expected)){assert.equal(sha(await readFile(join(workbench,path))),hash,path);checked++;}
}
const {createWorld}=await import(base+'src/world-foundry-core.mjs');
const {createFoundryPixels,encodeFoundryTile}=await import(base+'src/sprite-foundry-core.mjs');
const {proveWorldRoute}=await import(base+'src/world-native-proof.mjs');
const {validateWorldNativeResult}=await import(base+'src/world-native-proof-result.mjs');
const {compileInWorker}=await import(base+'src/compilers/cc65-core.mjs');
const {createNesCore}=await import(base+'src/emulators/nes-core.mjs');
const assets=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,new Uint8Array(await readFile(join(workbench,'src/vendor/cc65/'+name+'.wasm')))])));
const originals=createFoundryPixels('spark'),edited=originals.slice();
assert.deepEqual(originals.slice(0,8),[0,0,0,1,0,0,0,0]);
edited[2]=edited[4]=3;
assert.deepEqual(edited.slice(0,8),[0,0,3,1,3,0,0,0]);
const world=createWorld(),route=Array(4).fill('right');let compiles=0,cores=0,disposed=0;
async function replay(pixels){
 let initialFrame=null,finalOam=null,frames=0;
 const input={world:{tiles:world.tiles.slice(),start:world.start},pixels:pixels.slice(),route:route.slice()};
 const untouched=structuredClone(input);
 const raw=await proveWorldRoute(input,{compile:async source=>{compiles++;return compileInWorker(source,{wasmBinary:assets});},createCore:program=>{
  cores++;const core=createNesCore(program);
  return {...core,frame(n=1){const frame=core.frame(n);frames+=n;if(frames===60)initialFrame=frame.rgba.slice();return frame;},dispose(){finalOam=Array.from(core.inspect(0x200,4).ram);disposed++;core.dispose();}};
 }});
 const proof=await validateWorldNativeResult(raw,input);
 assert.deepEqual(input,untouched,'native work must not change captured input');
 assert.equal(frames,92);assert.equal(proof.status,'matched');assert.equal(proof.comparedMoves,4);assert.equal(proof.observations.length,5);assert.ok(proof.observations.every(p=>p.matched));
 assert.deepEqual(proof.observations.map(p=>p.observed.position),[33,34,35,36,37]);
 assert.equal(proof.observations.at(-1).observed.remaining,2);assert.equal(proof.observations.at(-1).observed.won,0);
 assert.deepEqual(finalOam,[87,5,0,104],'native OAM places the actual player at x104,y88 with tile5');
 return {proof,initialFrame,finalOam};
}
const before=await replay(originals),after=await replay(edited);
assert.equal(compiles,2);assert.equal(cores,2);assert.equal(disposed,2);
assert.deepEqual(before.proof.observations,after.proof.observations,'only artwork changes, not the route or game state');
const rgba=(frame,x,y)=>Array.from(frame.slice((y*256+x)*4,(y*256+x)*4+4));
function changedPixels(a,b){assert.equal(a.length,256*240*4);assert.equal(b.length,a.length);const changed=[];for(let p=0;p<256*240;p++){const at=p*4;if(a[at]!==b[at]||a[at+1]!==b[at+1]||a[at+2]!==b[at+2]||a[at+3]!==b[at+3])changed.push({x:p%256,y:Math.floor(p/256),before:rgba(a,p%256,Math.floor(p/256)),after:rgba(b,p%256,Math.floor(p/256))});}return changed;}
const initialChanges=changedPixels(before.initialFrame,after.initialFrame),finalChanges=changedPixels(before.proof.frame,after.proof.frame);
assert.deepEqual(initialChanges.map(({x,y})=>[x,y]),[[74,88],[76,88]]);
assert.deepEqual(finalChanges.map(({x,y})=>[x,y]),[[106,88],[108,88]]);
// Compare every player pixel against native color samples from unchanged pixels.
// This does not infer a rendered pixel from a source or cartridge identity.
function inspectPlayer(oldFrame,newFrame,x,y){
 const palette=[rgba(oldFrame,x,y),rgba(oldFrame,x+3,y),rgba(oldFrame,x+1,y+1),rgba(oldFrame,x+4,y+1)];
 assert.equal(new Set(palette.map(p=>p.join(','))).size,4,'native indexed colors must be distinguishable');
 for(let i=0;i<64;i++){
  assert.deepEqual(rgba(oldFrame,x+i%8,y+Math.floor(i/8)),palette[originals[i]],'original framebuffer cell '+i);
  assert.deepEqual(rgba(newFrame,x+i%8,y+Math.floor(i/8)),palette[edited[i]],'edited framebuffer cell '+i);
 }
 assert.deepEqual(rgba(oldFrame,x+3,y),rgba(newFrame,x+3,y),'existing center pixel stays unchanged');
 return palette;
}
const initialPalette=inspectPlayer(before.initialFrame,after.initialFrame,72,88),finalPalette=inspectPlayer(before.proof.frame,after.proof.frame,104,88);
assert.deepEqual(finalPalette,initialPalette);
const byteChanges=[];for(let i=0;i<before.proof.program.length;i++)if(before.proof.program[i]!==after.proof.program[i])byteChanges.push({offset:i,before:before.proof.program[i],after:after.proof.program[i]});
assert.deepEqual(byteChanges,[{offset:32864,before:16,after:56},{offset:32872,before:0,after:40}]);
assert.deepEqual(after.proof.program.slice(32864,32880),encodeFoundryTile(edited,'nes'));
assert.notEqual(before.proof.sourceSha256,after.proof.sourceSha256);assert.notEqual(before.proof.binarySha256,after.proof.binarySha256);assert.notEqual(before.proof.frameSha256,after.proof.frameSha256);
// Lossless full framebuffer encoding. These PNGs are native output, not app screenshots.
function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let n=0;n<8;n++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;}return (c^0xffffffff)>>>0;}
function chunk(name,data){const type=Buffer.from(name),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length,0);type.copy(out,4);data.copy(out,8);out.writeUInt32BE(crc32(Buffer.concat([type,data])),data.length+8);return out;}
function png(frame){const head=Buffer.alloc(13);head.writeUInt32BE(256,0);head.writeUInt32BE(240,4);head[8]=8;head[9]=6;const scan=Buffer.alloc(240*(1+256*4));for(let y=0;y<240;y++)Buffer.from(frame.slice(y*1024,(y+1)*1024)).copy(scan,y*1025+1);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);}
await mkdir(output,{recursive:true});
const frames={'seed-initial.png':before.initialFrame,'edited-initial.png':after.initialFrame,'seed-after-four-right.png':before.proof.frame,'edited-after-four-right.png':after.proof.frame};
const frameArtifacts=[];for(const [name,frame] of Object.entries(frames)){const data=png(frame);await writeFile(join(output,name),data);frameArtifacts.push({path:name,width:256,height:240,pngSha256:sha(data),rawRgbaSha256:sha(frame)});}
const sourcePaths=['src/room.html','src/sprite-foundry.mjs','src/sprite-foundry-core.mjs','src/world-foundry-core.mjs','src/world-foundry-platforms.mjs','src/world-playtest-view.mjs','src/world-native-proof.mjs','src/world-native-proof-result.mjs','src/compilers/cc65-core.mjs','src/compilers/cc65-wasi.mjs','src/emulators/nes-core.mjs','src/vendor/jsnes/src/ppu/index.js','src/vendor/jsnes/src/ppu/palette-table.js','src/vendor/cc65/ca65.wasm','src/vendor/cc65/ld65.wasm'];
const sourceIdentities=[];for(const path of sourcePaths){const data=await readFile(join(workbench,path));sourceIdentities.push({path,bytes:data.length,sha256:sha(data),gitBlobSha1:gitSha(data)});}
if(expected)for(const [path,hash] of Object.entries(expected))assert.equal(sha(await readFile(join(workbench,path))),hash,'unchanged after test: '+path);
const ids=p=>Object.fromEntries(['inputSha256','sourceSha256','binarySha256','frameSha256','compilerVersion','runtimeVersion'].map(key=>[key,p[key]]));
const evidence={scope:'Node production ca65/ld65 and JSNES CPU/PPU. Actual native framebuffer comparison; not browser, app screenshot, download, hosted, physical-hardware or learning-effectiveness acceptance.',runtimeFilesHashChecked:checked,compiles,cores,disposed,edit:{zeroBasedIndices:[2,4],oneBasedCells:[{row:1,column:3},{row:1,column:5}],from:0,to:3,centerPreserved:{row:1,column:4,value:1},beforeTopRow:originals.slice(0,8),afterTopRow:edited.slice(0,8)},route,attempts:4,checkpoints:5,signalsRemaining:2,won:false,initialFrame:60,finalFrame:92,initialChanges,finalChanges,paletteRGBA:finalPalette,programByteChanges:byteChanges,playerPixelsCheckedPerFramePair:128,finalNativeOam:after.finalOam,baseline:ids(before.proof),edited:ids(after.proof),frameArtifacts,sourceIdentities};
await writeFile(join(output,'creative-edit-native-evidence.json'),JSON.stringify(evidence,null,2)+'\n');
console.log('CREATIVE_EDIT_REAL_NATIVE '+JSON.stringify(evidence));
