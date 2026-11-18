// Invoke explicitly with a pinned TypeScript compiler path; no repository dependency change.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const compiler=process.argv[2];
if(!compiler)throw new Error('Pass the path to TypeScript bin/tsc.');
const cwd=fileURLToPath(new URL('..',import.meta.url));
const flags=['--allowJs','--checkJs','--strict','--noEmit','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext'];
const run=fixture=>spawnSync(process.execPath,[compiler,...flags,fixture],{cwd,encoding:'utf8'});
const positive=run('tests/fixtures/snapshot-history-types.mts');
assert.equal(positive.status,0,positive.stdout+positive.stderr);
const negative=run('tests/fixtures/snapshot-history-invalid.mts');
assert.equal(negative.status,2,negative.stdout+negative.stderr);
assert.equal((negative.stdout.match(/error TS/g)||[]).length,3,negative.stdout);
assert.match(negative.stdout,/\(3,16\): error TS2322/);
assert.match(negative.stdout,/\(4,13\): error TS2345/);
assert.match(negative.stdout,/\(5,42\): error TS2322/);
console.log('Strict checked JavaScript and typed consumer passed; all three invalid contracts rejected.');
