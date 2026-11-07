// Rebuild the hardware artifact offline from verified sources. esbuild is a
// build-only MIT tool, pinned to 0.28.2; never loaded by the browser runtime.
import {createRequire} from 'node:module';
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const vendor = path.join(root, 'src/vendor/6502ts');
const require = createRequire(import.meta.url);
const esbuild = require(process.env.ESBUILD_MODULE || 'esbuild');
if (esbuild.version !== '0.28.2') throw new Error('Reproducible build requires esbuild 0.28.2.');
const manifest = JSON.parse(await readFile(path.join(vendor, 'provenance.json'), 'utf8'));
for (const entry of manifest.files) {
  const bytes = await readFile(path.join(vendor, entry.path));
  const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (blob !== entry.gitBlob || sha !== entry.sha256) throw new Error(`Source integrity mismatch: ${entry.path}`);
}
const licenses = await Promise.all(['upstream/LICENSE.md', 'dependencies/microevent/LICENSE', 'dependencies/seedrandom/lib/alea.js'].map(p => readFile(path.join(vendor,p), 'utf8')));
const toneSource = await readFile(path.join(vendor, 'upstream/src/machine/stella/tia/ToneGenerator.ts'), 'utf8');
const toneNotice = toneSource.match(/\/\*[^]*?\*\//g)?.find(comment => comment.includes('Copyright (c) 2003 Adam Wozniak'));
if (!toneNotice) throw new Error('Required tone-generator permission notice missing.');
const banner = `/* Generated from pinned permissive sources by native/atari2600/build-core.mjs.\n${licenses[0]}\n${licenses[1]}\n${licenses[2].split('(function')[0]}\n*/\n${toneNotice}`;
const result = await esbuild.build({
  absWorkingDir: root, entryPoints:['src/vendor/6502ts/entry.ts'], outfile:'src/vendor/6502ts/hardware.mjs',
  bundle:true, format:'esm', platform:'browser', target:'es2020', minify:false,
  sourcemap:false, legalComments:'inline', metafile:true, write:false,
  tsconfigRaw:{compilerOptions:{experimentalDecorators:true, useDefineForClassFields:false}},
  alias:{'microevent.ts':path.join(vendor,'event-csp.mjs'),seedrandom:path.join(vendor,'seedrandom-entry.mjs')},
  banner:{js:banner},
});
const code = result.outputFiles[0].text;
if (/\bnew Function\b|\beval\s*\(/.test(code.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,''))) throw new Error('Runtime code generation is forbidden.');
await writeFile(path.join(vendor,'hardware.mjs'),code);
await writeFile(path.join(vendor,'build-inputs.json'),JSON.stringify(result.metafile,null,2)+'\n');
console.log('hardware.mjs',createHash('sha256').update(code).digest('hex'));
