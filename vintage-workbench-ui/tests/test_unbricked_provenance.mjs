import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {UNBRICKED_ENTRY as item} from '../src/game-library/unbricked-entry.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const source=await readFile(new URL('../src/examples/library/unbricked.asm',import.meta.url),'utf8');
const docs=new URL('../docs/game-library/unbricked/',import.meta.url);
const provenance=JSON.parse(await readFile(new URL('provenance.json',docs),'utf8'));
test('entry pins exact ASCII source and one visible edit without foreign includes',()=>{
 assert.equal(sha(source),item.sourceSha256);assert.equal(sha(source),provenance.adaptation.sha256);assert.match(source,/^[\x09\x0A\x20-\x7E]*$/);assert.ok(Buffer.byteLength(source)<=32768);
 assert.equal(source.split(item.change.fromText).length,2);assert.notEqual(source.replace(item.change.fromText,item.change.toText),source);
 assert.doesNotMatch(source.replace(/;[^\n]*/g,''),/\b(?:INCLUDE|INCBIN)\b/i);assert.equal(item.kind,'game');assert.equal(item.rightsStatus,'third-party-licensed');
 for(const key of ['sourceLicense','assetLicense','origin','author','upstreamURL','upstreamRevision','licenseText','exportScope','verification'])assert.ok(item[key]);
});
test('all upstream snapshots match their exact GitHub blob identities',async()=>{
 const expected={'LICENSE':'dceded263328160ba75ec3766a76da30f3060425','main.asm':'87e17d963665d1d313d3069b12a995ca49229e18','hardware.inc':'7b180b4f4423a277db8fa448a148101f0275b1ef'};
 for(const record of provenance.upstreamFiles){const filename=record.path.split('/').at(-1),bytes=await readFile(new URL('upstream/'+filename,docs));const gitBlob=createHash('sha1').update(Buffer.from(`blob ${bytes.length}\0`)).update(bytes).digest('hex');assert.equal(gitBlob,expected[filename]);assert.equal(gitBlob,record.gitBlobSha1);assert.equal(sha(bytes),record.sha256);assert.equal(bytes.length,record.bytes);}
});
test('source export retains full MIT notice and CC0 notice with ASCII-only transcription',async()=>{
 const original=await readFile(new URL('upstream/LICENSE',docs),'utf8');const normalized=original.replaceAll('©','(c)').replaceAll('–','-');
 assert.ok(item.licenseText.startsWith(normalized));assert.match(item.licenseText,/CC0-1.0/);assert.match(item.licenseText,/waived all copyright/);
 for(const [key,value] of Object.entries(item))if(typeof value==='string')assert.match(value,/^[\x09\x0A\x20-\x7E]*$/,key);
 assert.match(item.exportScope,/MIT/);assert.match(item.exportScope,/not a commercial cartridge dump/);assert.match(item.exportScope,/No external includes or binary assets/);assert.match(item.verification,/instrumented last-brick/);assert.match(item.verification,/Chromium launch blocked/);
});
