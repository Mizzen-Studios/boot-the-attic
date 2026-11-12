import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {baseline,build,evidenceRoot,sourcePath} from './build.mjs';
const root=dirname(fileURLToPath(import.meta.url)),sha256=b=>createHash('sha256').update(b).digest('hex');
const {parseProject,serializeProject,replaceActiveSource,workspaceEntry,projectContentIdentity}=await import(pathToFileURL(resolve(baseline,'src/project-state.js')));
const files=await Promise.all(['main.asm','LICENSE.txt','LICENSING.md','README.txt'].map(async(path,i)=>({id:['main','license','licensing','readme'][i],path,source:await readFile(path==='main.asm'?sourcePath:resolve(root,'project',path),'utf8')})));
const source=files[0].source;
for(const file of files){assert.ok(!/[^\x20-\x7E\t\n]/.test(file.source),file.path+' must be printable ASCII');assert.ok(Buffer.byteLength(file.source)<=32768);}
const project=parseProject(JSON.stringify({format:'second-life-project',version:2,machineId:'atari2600',source,input:'A',name:'2048 2600',savedAt:null,files,entryFileId:'main',activeFileId:'main'}));
const serialized=serializeProject(project),roundTrip=parseProject(serialized);
assert.equal(projectContentIdentity(project),projectContentIdentity(roundTrip));
assert.equal(workspaceEntry(roundTrip).source,source);
assert.equal(roundTrip.files.length,4);
assert.equal(roundTrip.files[1].source,await readFile(resolve(root,'upstream/LICENSE'),'utf8'));
const edited=replaceActiveSource(roundTrip,source.replace('ScoreColor         = $28','ScoreColor         = $C8'));
assert.equal(edited.files[1].source,project.files[1].source);
assert.deepEqual(edited.files.slice(1),project.files.slice(1));
assert.equal((await build(workspaceEntry(roundTrip).source)).binarySha256,'8519d7852dc9663f1ad83e8863a0095236550b97f9b2be4ba19ad12c836848ed');
await writeFile(resolve(root,'2048-2600.secondlife.json'),serialized+'\n');
const candidate={
 id:'2048-2600',revision:2,machineId:'atari2600',machine:'Atari 2600',title:'2048 2600',kind:'game',
 description:'Chester\'s existing Atari 2600 port of 2048: slide, merge and chase 2048 with real 6502 code.',
 language:'ca65 / 6507 (adapted from DASM)',recipe:'ca65 + ld65 WASM to NTSC unbanked 4 KiB .A26; original game at $F800',
 controls:'Space/fire starts one-player mode and restarts after game over. Press and release arrows to shift tiles. Enter: console RESET.',
 limits:'NTSC one-player path only. Right Shift selects unsupported two-player controls; reload to recover. No persistent saves or audible audio. PAL, two-player, browser/mobile and physical hardware unverified.',
 sourcePath:'./examples/library/2048-2600.asm',sourceSha256:sha256(source),
 origin:'Existing third-party game: https://github.com/chesterbr/2048-2600 at 35de3c1b3b7bc4c3aadc8cf7fe630050a6984761. Mechanically adapted for SECOND LIFE.',
 upstreamURL:'https://github.com/chesterbr/2048-2600',upstreamRevision:'35de3c1b3b7bc4c3aadc8cf7fe630050a6984761',
 sourceLicense:'MIT; exact upstream LICENSE and source-level notices retained',
 assetLicense:'MIT for included upstream graphics.asm tile/digit bitmaps. Jenn Harrison cartridge art and upstream screenshots excluded.',
 rightsStatus:'third-party-licensed',author:'Carlos Duarte do Nascimento (Chester), 2014; original 2048 by Gabriele Cirulli',
 licenseText:files[1].source,
 exportScope:files[2].source,
 verification:'Fresh real ca65/ld65 WASM, production compiler/runtime Workers under Node, four-direction input and scored merge, matched-frame no-input controls, export/reimport and V2 project round-trip passed. The 4 KiB ROM exactly matches the prior recorded SHA256. ScoreColor edit changes 83 pixels without geometry change. This is native evidence; browser, Canvas/WebGL, mobile, audible audio, PAL, two-player, deployment and physical hardware are unverified.',
 change:{fromText:'ScoreColor         = $28',toText:'ScoreColor         = $C8',explanation:'Change the score/credit color. Native title frame 120 changes 83 pixels while preserving geometry.'}
};
await writeFile(resolve(root,'catalog-candidate.json'),JSON.stringify(candidate,null,2)+'\n');
const expectedBlobs={'2048.asm':'7a1f797f672f1b5ee5f64a2d0300da4fcf0fd110','graphics.asm':'1a0123c6569437133ba3d8f84e7957da4ee2c7a9','LICENSE':'b2abb55904a1a7dcb35ce431327a7af7a25413bd','README.md':'4c1cc10983fcf4d31158ed1618b65fd1982d527b'};
const upstreamFiles=[];
for(const [name,expected]of Object.entries(expectedBlobs)){
 const bytes=await readFile(resolve(root,'upstream',name));
 const blob=createHash('sha1').update(Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes])).digest('hex');
 assert.equal(blob,expected);upstreamFiles.push({path:'upstream/'+name,url:candidate.upstreamURL+'/blob/'+candidate.upstreamRevision+'/'+name,bytes:bytes.length,gitBlob:blob,sha256:sha256(bytes)});
}
const buildEvidence=JSON.parse(await readFile(resolve(evidenceRoot,'build.json'),'utf8'));
const dependencies=[];
for(const path of ['src/vendor/cc65/ca65.wasm','src/vendor/cc65/ld65.wasm','src/vendor/cc65/manifest.json','src/vendor/6502ts/hardware.mjs','src/vendor/6502ts/provenance.json','src/compilers/atari2600-compiler-core.mjs','src/compilers/atari2600-compiler-worker.js','src/compilers/browser-atari2600-compiler.js','src/emulators/atari2600-core.mjs','src/emulators/browser-atari2600-worker.js','src/emulators/browser-atari2600.js','src/project-state.js']){
 const bytes=await readFile(resolve(baseline,path));dependencies.push({path,bytes:bytes.length,sha256:sha256(bytes)});
}
const report={date:'2026-11-11',upstream:{repository:candidate.upstreamURL,commit:candidate.upstreamRevision,retrieval:'Connected GitHub plugin read-only fetch_file using pinned commit and base64; decoded bytes validated with Git blob SHA-1.',files:upstreamFiles},adaptationScript:'adapt.py',buildRecipe:['python docs/game-library/2048-2600/adapt.py','node docs/game-library/2048-2600/build.mjs','node tests/test_library_2048_runtime.mjs','node tests/test_library_2048_workflow.mjs','node docs/game-library/2048-2600/package.mjs'],build:buildEvidence,dependencies,project:{path:'2048-2600.secondlife.json',version:2,files:files.map(f=>({path:f.path,bytes:Buffer.byteLength(f.source),sha256:sha256(f.source)})),roundTripPassed:true,entryBuildPassed:true,editRetainsNotices:true,allFilesPrintableAscii:true},boundaries:'Isolated recovery only. No shared UI/catalog edits, paid services, service wakes, Google Drive, contest actions, pushes or deployments. Native Node evidence does not establish browser/Canvas/WebGL/mobile/audio/physical hardware acceptance.'};
await writeFile(resolve(root,'provenance.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({candidate:'catalog-candidate.json',project:report.project,romSha256:buildEvidence.romSha256},null,2));
