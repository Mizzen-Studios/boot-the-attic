import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseProject,serializeProject} from '../src/project-state.js';
import {DOS_PADDLE_BLOCKS_ENTRY as entry} from '../src/game-library/dos-paddle-blocks-entry.mjs';
const read=p=>readFile(new URL(p,import.meta.url));
const sha=(x,algorithm='sha256')=>createHash(algorithm).update(x).digest('hex');
test('pinned upstream original files, attribution and licence are exact',async()=>{
 const provenance=JSON.parse(await read('../src/games/dos-paddle-blocks/provenance.json'));
 assert.equal(provenance.upstreamRevision,entry.upstreamRevision);
 for(const [name,want] of Object.entries(provenance.upstreamFiles)){
  const bytes=await read('../src/games/dos-paddle-blocks/upstream/'+name);
  assert.equal(bytes.length,want.bytes);assert.equal(sha(bytes),want.sha256);
  assert.equal(sha(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`),bytes]),'sha1'),want.gitBlobSha1);
 }
 assert.equal((await read('../src/games/dos-paddle-blocks/upstream/LICENSE')).toString(),entry.licenseText);
 assert.equal((await read('../src/games/dos-paddle-blocks/LICENSE.txt')).toString(),entry.licenseText);
});
test('single-file 8086 source, entry and visible edit are internally consistent',async()=>{
 const source=(await read('../src/games/dos-paddle-blocks/main.asm')).toString();
 assert.equal(sha(source),entry.sourceSha256);assert(source.length<32768);assert.match(source,/cpu 8086/);assert.match(source,/Copyright \(c\) 2025 Mohamad Hosein Bemani/);
 assert(!/[^\x09\x0a\x20-\x7e]/.test(source));assert.equal(source.split(entry.change.fromText).length,2);assert(!/\b(?:pusha|popa|imul)\b/i.test(source));
 assert.equal(entry.machineId,'dos');assert.equal(entry.rightsStatus,'third-party-licensed');assert.equal(entry.upstreamRevision.length,40);
 for(const key of ['sourceLicense','assetLicense','licenseText','exportScope','controls','limits','verification'])assert(entry[key]);
});
test('four-file V2 project roundtrip retains source, full licence and scope',async()=>{
 const raw=(await read('../artifacts/dos-paddle-blocks/paddle-blocks.second-life-project.json')).toString();
 const project=parseProject(raw);const restored=parseProject(serializeProject(project));assert.deepEqual(restored,project);
 assert.equal(restored.source,(await read('../src/games/dos-paddle-blocks/main.asm')).toString());
 assert.equal(restored.files.length,4);assert.equal(restored.files.find(f=>f.path==='LICENSE.txt').source,entry.licenseText);assert.equal(restored.files.find(f=>f.path==='LICENSING.md').source,entry.exportScope);
});
