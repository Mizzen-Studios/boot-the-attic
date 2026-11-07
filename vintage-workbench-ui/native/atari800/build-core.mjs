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
const license = await readFile(path.join(vendor, 'upstream/LICENSE.md'), 'utf8');
const banner = `/* CPU-only build from pinned 6502.ts sources.\n${license}\n*/`;
const result = await esbuild.build({
  absWorkingDir: root, entryPoints:['src/vendor/6502ts/cpu-entry.ts'], outfile:'src/vendor/6502ts/cpu.mjs',
  bundle:true, format:'esm', platform:'browser', target:'es2020', minify:false,
  sourcemap:false, legalComments:'inline', metafile:true, write:false,
  tsconfigRaw:{compilerOptions:{experimentalDecorators:true, useDefineForClassFields:false}},
  banner:{js:banner},
});
const code = result.outputFiles[0].text;
if (/\bnew Function\b|\beval\s*\(/.test(code.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,''))) throw new Error('Runtime code generation is forbidden.');
await writeFile(path.join(vendor,'cpu.mjs'),code);
await writeFile(path.join(vendor,'cpu-build-inputs.json'),JSON.stringify(result.metafile,null,2)+'\n');
console.log('cpu.mjs',createHash('sha256').update(code).digest('hex'));
