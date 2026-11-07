// SPDX-License-Identifier: GPL-2.0-or-later
// Scans on-screen diagnostic output, following upstream src/acidtest.c's
// screen-code conversion. The suite itself is Avery Lee's MIT Acid800 image.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const file=process.argv[2];
if(!file)throw new Error('Usage: node acid800-test.mjs /path/to/upstream/test/acid800.atr');
const root=path.dirname(new URL(import.meta.url).pathname),out=process.env.A8_OUT||path.join(root,'build');
const {default:create}=await import(pathToFileURL(path.join(out,'atari800.mjs')));
const m=await create({wasmBinary:await readFile(path.join(out,'atari800.wasm')),printErr:()=>{}});
assert.equal(m._a8_init(44100),0);
const media=await readFile(file),p=m._malloc(media.length);m.HEAPU8.set(media,p);assert.equal(m._a8_load_atr(p,media.length),0);m._free(p);
const seen={},snapshots=[];let totals=null,screen='',frame=0;
for(;frame<60000;frame++){
 assert.equal(m._a8_frame(),0,`diagnostic frame ${frame}`);if(frame%8)continue;
 const ram=m.HEAPU8.subarray(m._a8_ram(),m._a8_ram()+65536),sav=ram[88]+256*ram[89];
 screen=Array.from(ram.subarray(sav,sav+960),v=>{v&=127;v=v<64?v+32:v<96?v-64:v;return String.fromCharCode(v<32||v>126?32:v)}).join('');
 snapshots.push({frame,text:screen});
 for(let i=0;i+10<screen.length;i++){
  if(screen.slice(i,i+3)!=='...')continue;
  const verdict=screen.slice(i+3).match(/^(Pass|FAIL|Skipped)/)?.[1];if(!verdict)continue;
  let start=i;while(start>1&&i-start<64&&screen.slice(start-2,start)!=='  ')start--;
  const name=screen.slice(start,i).trim();if(name.includes(':')&&!seen[name])seen[name]=verdict;
 }
 if(screen.includes('All tests complete.')){
  const match=screen.match(/Passed:\s*(\d+)\s+Failed:\s*(\d+)\s+Skipped:\s*(\d+)/);
  if(match){totals={passed:+match[1],failed:+match[2],skipped:+match[3]};break;}
 }
}
assert.deepEqual(totals,{passed:24,failed:32,skipped:2},'400/800 NTSC regression totals');
const report={
 diagnostic:'Altirra Acid800 (MIT, Avery Lee)',
 source:'https://github.com/atari800/atari800/tree/63a381884175e3cbfc745ff00dfb3d70d928eb50/test',
 imageSha256:createHash('sha256').update(media).digest('hex'),
 configuration:'Atari 400/800 NTSC, 48 KiB RAM, built-in Altirra OS, BASIC disabled, read-only ATR',
 frames:frame+1,totals,
 upstreamReference:{file:'test/acid800.expected',totals:{passed:25,failed:31,skipped:2},configuration:'upstream make check default XL/PAL with Altirra OS'},
 caveats:[
  'This records diagnostic results, not an all-pass hardware compatibility claim.',
  'The upstream reference targets a different model/video standard. XL MMU banking is unavailable on the selected 400/800 machine.',
  'Observed individual verdicts are a scrolling-screen scrape, can include transient or line-wrapped text, and are not a complete authoritative per-test comparison. Suite closing totals are authoritative.'
 ],observedVerdicts:seen,closingScreen:screen
};
await writeFile(path.join(out,'acid800-report.json'),JSON.stringify(report,null,2)+'\n');
await writeFile(path.join(out,'acid800-screen-snapshots.json'),JSON.stringify(snapshots,null,2)+'\n');
console.log('Acid800 suite completed:',totals,'in',frame+1,'real frames; expected known failures remain.');m._a8_shutdown();
