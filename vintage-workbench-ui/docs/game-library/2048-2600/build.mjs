import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=dirname(fileURLToPath(import.meta.url));
export const repository=resolve(root,'../../..');
export const baseline=process.env.WORKBENCH_UI || repository;
export const evidenceRoot=resolve(repository,'artifacts/game-library/2048-2600');
export const sourcePath=resolve(repository,'src/examples/library/2048-2600.asm');
const {compileAtari2600InWorker}=await import(pathToFileURL(resolve(baseline,'src/compilers/atari2600-compiler-core.mjs')));
const wasmBinary={};
for(const name of ['ca65','ld65']) wasmBinary[name]=await readFile(resolve(baseline,`src/vendor/cc65/${name}.wasm`));
export async function build(source){return compileAtari2600InWorker(source,{wasmBinary});}
export async function buildAll(){
 const source=await readFile(sourcePath,'utf8');
 const fullSource=await readFile(resolve(root,'main-full-comments.asm'),'utf8');
 const original=await build(source), full=await build(fullSource);
 assert.deepEqual(original.program,full.program,'compact editor and fully commented sources must assemble identically');
 assert.equal(original.program.length,4096);
 assert.deepEqual(original.diagnostics,[]);
 const editedSource=source.replace('ScoreColor         = $28','ScoreColor         = $C8');
 assert.notEqual(editedSource,source);
 const edited=await build(editedSource);
 assert.notEqual(original.binarySha256,edited.binarySha256);
 const evidence={compilerVersion:original.compilerVersion,sourceSha256:original.sourceSha256,fullSourceSha256:full.sourceSha256,romSha256:original.binarySha256,romBytes:original.program.length,sourceBytes:Buffer.byteLength(source),fullSourceBytes:Buffer.byteLength(fullSource),fullCompactRomEqual:true,diagnostics:original.diagnostics,editedSourceSha256:edited.sourceSha256,editedRomSha256:edited.binarySha256,priorRomSha256:'8519d7852dc9663f1ad83e8863a0095236550b97f9b2be4ba19ad12c836848ed',priorRomMatches:original.binarySha256==='8519d7852dc9663f1ad83e8863a0095236550b97f9b2be4ba19ad12c836848ed',priorEditorSha256:'9aacacd86dd126cf6e19b46673e961c9d08f57ae6fbb7dc156a84df220014ef8',priorEditorMatches:original.sourceSha256==='9aacacd86dd126cf6e19b46673e961c9d08f57ae6fbb7dc156a84df220014ef8'};
 await mkdir(evidenceRoot,{recursive:true});
 await writeFile(resolve(evidenceRoot,'2048.a26'),original.program);
 await writeFile(resolve(evidenceRoot,'2048-edited.a26'),edited.program);
 await writeFile(resolve(evidenceRoot,'build.json'),JSON.stringify(evidence,null,2)+'\n');
 return {source,original,edited,evidence};
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(JSON.stringify((await buildAll()).evidence,null,2));
