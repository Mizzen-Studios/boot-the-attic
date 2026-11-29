// Rebuild the hardware artifact offline from verified sources. esbuild is a
// build-only MIT tool, pinned to 0.28.2; never loaded by the browser runtime.
//
// Usage (run from anywhere; paths are resolved relative to this file):
//   node native/atari2600/build-core.mjs
//       Baseline build. Output is identical to the build without overlay support.
//       A checkpoint-overlay.patch file beside this script is ignored.
//   node native/atari2600/build-core.mjs --checkpoint-overlay
//       Controlled overlay build. Applies the tracked, optional
//       native/atari2600/checkpoint-overlay.patch (it must exist) to a
//       temporary copy of an allowlist of 16 vendored Atari 2600 TypeScript files.
//   node native/atari2600/build-core.mjs --help
// Environment:
//   ESBUILD_MODULE  Path or specifier of an already installed esbuild 0.28.2.
//                   Nothing is downloaded.
// Outputs (both modes): src/vendor/6502ts/hardware.mjs and build-inputs.json.
//
// Overlay design:
//  - The manifest integrity check over every pinned file runs first. The bytes
//    read there are the bytes staged, so the files cannot change in between.
//  - The patch is a fixed file, not user input or a command. It is parsed
//    strictly before use: only plain text modifications ("diff --git a/P b/P"
//    with matching ---/+++ headers, P relative to src/vendor/6502ts, P in the
//    allowlist, each file once). Renames, copies, creations, deletions, mode
//    changes, binary patches and any unrecognised line are rejected.
//  - Only the allowlisted files are copied into a fresh temp directory, where
//    `git apply` (no shell, no hooks, global config disabled, repository
//    discovery blocked) modifies the copies. Original files are never written.
//  - An esbuild onLoad plugin serves the patched text under the original
//    absolute path, so logical paths and metafile keys match the baseline.
//    Patch content is TypeScript source compiled by esbuild like any other
//    source; nothing in the patch is executed outside that compile.
//  - The temp directory is removed in `finally` after its location is verified.
import {createRequire} from 'node:module';
import {readFile, writeFile, mkdtemp, mkdir, rm, lstat, realpath} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const vendor = path.join(root, 'src/vendor/6502ts');
const OVERLAY_PATCH = path.join(here, 'checkpoint-overlay.patch');
const MAX_PATCH_BYTES = 1024 * 1024;
const OVERLAY_STEMS = [
  'StateMachineCpu',
  'Board', 'Bus', 'Pia', 'KeypadsReader',
  'Ball', 'DelayQueue', 'FrameManager', 'LatchedInput', 'Missile', 'PCMAudio',
  'PCMChannel', 'PaddleReader', 'Player', 'Playfield', 'Tia',
];

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('Usage: node native/atari2600/build-core.mjs [--checkpoint-overlay]\nEnvironment: ESBUILD_MODULE=<existing esbuild 0.28.2>');
  process.exit(0);
}
if (args.some(a => a !== '--checkpoint-overlay')) throw new Error('Unknown argument. Use --help.');
const useOverlay = args.includes('--checkpoint-overlay');

const require = createRequire(import.meta.url);
const esbuild = require(process.env.ESBUILD_MODULE || 'esbuild');
if (esbuild.version !== '0.28.2') throw new Error('Reproducible build requires esbuild 0.28.2.');
const manifest = JSON.parse(await readFile(path.join(vendor, 'provenance.json'), 'utf8'));
const verifiedBytes = new Map();
for (const entry of manifest.files) {
  const bytes = await readFile(path.join(vendor, entry.path));
  const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  const sha = createHash('sha256').update(bytes).digest('hex');
  if (blob !== entry.gitBlob || sha !== entry.sha256) throw new Error(`Source integrity mismatch: ${entry.path}`);
  verifiedBytes.set(entry.path, bytes);
}
const licenses = await Promise.all(['upstream/LICENSE.md', 'dependencies/microevent/LICENSE', 'dependencies/seedrandom/lib/alea.js'].map(p => readFile(path.join(vendor,p), 'utf8')));
const toneSource = await readFile(path.join(vendor, 'upstream/src/machine/stella/tia/ToneGenerator.ts'), 'utf8');
const toneNotice = toneSource.match(/\/\*[^]*?\*\//g)?.find(comment => comment.includes('Copyright (c) 2003 Adam Wozniak'));
if (!toneNotice) throw new Error('Required tone-generator permission notice missing.');
const banner = `/* Generated from pinned permissive sources by native/atari2600/build-core.mjs.\n${licenses[0]}\n${licenses[1]}\n${licenses[2].split('(function')[0]}\n*/\n${toneNotice}`;

// Resolve the allowlist to exact manifest paths. Each stem must match exactly
// one tracked .ts file under upstream/src/machine/, otherwise fail closed.
function resolveAllowlist() {
  const allowed = new Set();
  for (const stem of OVERLAY_STEMS) {
    const matches = manifest.files.map(f => f.path).filter(p =>
      p.startsWith('upstream/src/machine/') && p.endsWith('.ts') && path.posix.basename(p) === `${stem}.ts`);
    if (matches.length !== 1) throw new Error(`Overlay allowlist entry ${stem}.ts must match exactly one tracked file (found ${matches.length}).`);
    allowed.add(matches[0]);
  }
  if (allowed.size !== 16) throw new Error('Overlay allowlist must contain 16 files.');
  return allowed;
}

// Strict parser for the subset of git's unified diff format that is permitted.
// Returns the list of touched manifest-relative paths.
function validatePatch(text, allowed) {
  if (text.includes('\0')) throw new Error('Overlay patch must be text.');
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  if (!lines.length) throw new Error('Overlay patch is empty.');
  const touched = [];
  const header = /^diff --git a\/(\S+) b\/(\S+)$/;
  const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?: .*)?$/;
  let i = 0;
  while (i < lines.length) {
    const m = header.exec(lines[i]);
    if (!m || m[1] !== m[2]) throw new Error(`Overlay patch line ${i + 1}: expected a same-path "diff --git" header.`);
    const file = m[1];
    if (!allowed.has(file) || touched.includes(file) || file.includes('\\') || file.split('/').some(s => s === '' || s === '.' || s === '..'))
      throw new Error(`Overlay patch touches a non-approved path: ${file}`);
    touched.push(file);
    i++;
    if (/^index [0-9a-f]{7,64}\.\.[0-9a-f]{7,64} 100644$/.test(lines[i] ?? '')) i++;
    if (lines[i] !== `--- a/${file}` || lines[i + 1] !== `+++ b/${file}`) throw new Error(`Overlay patch ${file}: expected plain ---/+++ headers (no create, delete, rename, or mode change).`);
    i += 2;
    let hunks = 0;
    while (i < lines.length && !header.test(lines[i])) {
      const h = hunk.exec(lines[i]);
      if (!h) throw new Error(`Overlay patch ${file} line ${i + 1}: unsupported content.`);
      let oldLeft = h[2] === undefined ? 1 : Number(h[2]);
      let newLeft = h[4] === undefined ? 1 : Number(h[4]);
      i++; hunks++;
      while (oldLeft > 0 || newLeft > 0 || lines[i]?.startsWith('\\')) {
        const l = lines[i++];
        if (l === undefined) throw new Error(`Overlay patch ${file}: truncated hunk.`);
        const c = l[0];
        if (c === ' ') { oldLeft--; newLeft--; }
        else if (c === '-') oldLeft--;
        else if (c === '+') newLeft--;
        else if (c === '\\') {
          if (l !== '\\ No newline at end of file') throw new Error(`Overlay patch ${file}: malformed hunk line.`);
        }
        else throw new Error(`Overlay patch ${file}: malformed hunk line.`);
        if (oldLeft < 0 || newLeft < 0) throw new Error(`Overlay patch ${file}: hunk line counts disagree.`);
      }
    }
    if (!hunks) throw new Error(`Overlay patch ${file}: no hunks.`);
  }
  return touched;
}

// Copy the environment without any inherited GIT_* variable (case-insensitive),
// so GIT_DIR, GIT_WORK_TREE, GIT_CONFIG_PARAMETERS and similar overrides cannot
// leak in from a calling hook. PATH, system and temp variables are preserved.
function gitEnv(cwd) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!key.toUpperCase().startsWith('GIT_')) env[key] = value;
  }
  return {...env, GIT_CEILING_DIRECTORIES: path.dirname(cwd), GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null', GIT_TERMINAL_PROMPT: '0'};
}

function git(cwd, gitArgs) {
  return new Promise((resolve, reject) => execFile('git', gitArgs, {
    cwd, windowsHide: true, maxBuffer: 1024 * 1024,
    env: gitEnv(cwd),
  }, (err, stdout, stderr) => err ? reject(new Error(`git apply failed: ${String(stderr || err.message).trim()}`)) : resolve(stdout)));
}

// Returns Map<absolute original path, patched text> for files the patch changed.
async function buildOverlay(stageParent) {
  const info = await lstat(OVERLAY_PATCH).catch(() => null);
  if (!info?.isFile()) throw new Error('checkpoint-overlay.patch is missing or not a regular file.');
  if (info.size > MAX_PATCH_BYTES) throw new Error('checkpoint-overlay.patch is too large.');
  const patchBytes = await readFile(OVERLAY_PATCH);
  const allowed = resolveAllowlist();
  const touched = validatePatch(patchBytes.toString('utf8'), allowed);
  const stage = path.join(stageParent, 'stage');
  for (const rel of allowed) {
    const dest = path.join(stage, ...rel.split('/'));
    await mkdir(path.dirname(dest), {recursive: true});
    await writeFile(dest, verifiedBytes.get(rel));
  }
  const patchFile = path.join(stageParent, 'overlay.patch');
  await writeFile(patchFile, patchBytes);
  const common = ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', 'apply', '--whitespace=nowarn', '-p1'];
  await git(stage, [...common, '--check', patchFile]);
  await git(stage, [...common, patchFile]);
  const overlay = new Map();
  for (const rel of touched) {
    const bytes = await readFile(path.join(stage, ...rel.split('/')));
    if (!bytes.equals(verifiedBytes.get(rel))) overlay.set(path.join(vendor, ...rel.split('/')), bytes.toString('utf8'));
  }
  console.log('overlay patch', createHash('sha256').update(patchBytes).digest('hex'), `(${overlay.size} files changed)`);
  return overlay;
}

function overlayPlugin(overlay) {
  return {
    name: 'checkpoint-overlay',
    setup(build) {
      build.onLoad({filter: /\.ts$/}, args => {
        const text = overlay.get(path.resolve(args.path));
        return text === undefined ? undefined : {contents: text, loader: 'ts'};
      });
    },
  };
}

let tempRoot;
try {
  const options = {
    absWorkingDir: root, entryPoints:['src/vendor/6502ts/entry.ts'], outfile:'src/vendor/6502ts/hardware.mjs',
    bundle:true, format:'esm', platform:'browser', target:'es2020', minify:false,
    sourcemap:false, legalComments:'inline', metafile:true, write:false,
    tsconfigRaw:{compilerOptions:{experimentalDecorators:true, useDefineForClassFields:false}},
    alias:{'microevent.ts':path.join(vendor,'event-csp.mjs'),seedrandom:path.join(vendor,'seedrandom-entry.mjs')},
    banner:{js:banner},
  };
  if (useOverlay) {
    tempRoot = await mkdtemp(path.join(tmpdir(), 'atari2600-overlay-'));
    options.plugins = [overlayPlugin(await buildOverlay(tempRoot))];
  }
  const result = await esbuild.build(options);
  const code = result.outputFiles[0].text;
  if (/\bnew Function\b|\beval\s*\(/.test(code.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,''))) throw new Error('Runtime code generation is forbidden.');
  await writeFile(path.join(vendor,'hardware.mjs'),code);
  await writeFile(path.join(vendor,'build-inputs.json'),JSON.stringify(result.metafile,null,2)+'\n');
  console.log('hardware.mjs',createHash('sha256').update(code).digest('hex'));
} finally {
  if (tempRoot) {
    // Delete only a directory this run created directly under the OS temp dir.
    const real = await realpath(tempRoot).catch(() => null);
    const base = await realpath(tmpdir());
    if (real && path.dirname(real) === base && path.basename(real).startsWith('atari2600-overlay-')) {
      await rm(real, {recursive: true, force: true});
    }
  }
}
