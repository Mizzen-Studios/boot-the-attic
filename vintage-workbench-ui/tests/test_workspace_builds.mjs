import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Worker as NodeWorker } from 'node:worker_threads';
import { createProject, ProjectStore } from '../src/project-state.js';
import {
  prepareWorkspaceBuild, mapWorkspaceDiagnostics, workspaceBuildCurrent,
} from '../src/workspace-source.mjs';
import { compileInWorker as compileGameBoy } from '../src/compilers/rgbds-core.mjs';
import { compileInWorker as compileNes } from '../src/compilers/cc65-core.mjs';
import { compileC64InWorker as compileC64 } from '../src/compilers/c64-compiler-core.mjs';
import { compileAtari2600InWorker as compileAtari2600 } from '../src/compilers/atari2600-compiler-core.mjs';
import { compileAtari800InWorker as compileAtari800 } from '../src/compilers/atari800-compiler-core.mjs';
import { compileSpectrumInWorker as compileSpectrum } from '../src/compilers/spectrum-compiler-core.mjs';

// These tests use production assembler cores and the pinned vendored WASM.
// They establish source/native-artifact behavior, not browser or visual QA.
const hash = value => createHash('sha256').update(value).digest('hex');
const read = path => readFile(new URL(path, import.meta.url));
const cc65Wasm = Object.fromEntries(await Promise.all(['ca65', 'ld65'].map(async tool => [
  tool, await read(`../src/vendor/cc65/${tool}.wasm`),
])));
const rgbdsWasm = Object.fromEntries(await Promise.all(Object.entries({
  rgbasm: 'rgbasm-DJFpVymF.wasm',
  rgblink: 'rgblink-w5-xozLA.wasm',
  rgbfix: 'rgbfix-CIGuq3nM.wasm',
}).map(async ([tool, filename]) => [tool, await read(`../src/vendor/rgbds/${filename}`)])));
const targets = [
  { machineId: 'gameboy', directive: 'INCLUDE', example: 'ghost-garden.asm', compile: source => compileGameBoy(source, { wasmBinary: rgbdsWasm }), bytes: 32768 },
  { machineId: 'nes', directive: '.include', example: 'lantern-patrol.asm', compile: source => compileNes(source, { wasmBinary: cc65Wasm }), bytes: 40976 },
  { machineId: 'c64', directive: '.include', example: 'firefly-field.asm', compile: source => compileC64(source, { wasmBinary: cc65Wasm }) },
  { machineId: 'atari2600', directive: '.include', example: 'signal-garden.asm', compile: source => compileAtari2600(source, { wasmBinary: cc65Wasm }), bytes: 4096 },
  { machineId: 'atari', directive: '.include', example: 'beacon-pond.asm', compile: source => compileAtari800(source, { wasmBinary: cc65Wasm }) },
  { machineId: 'spectrum', directive: 'INCLUDE', example: 'spectrum-lights.asm', compile: compileSpectrum, bytes: 49179 },
];

function workspace(machineId, files, { entryFileId = files[0].id, activeFileId = entryFileId } = {}) {
  const store = new ProjectStore(createProject(machineId));
  store.edit({ files, entryFileId, activeFileId });
  assert.equal(store.snapshot.version, 2);
  assert.equal(store.snapshot.source, files.find(file => file.id === activeFileId).source);
  return store;
}

function splitExample(machineId, directive, source) {
  const lines = source.split('\n');
  const first = Math.floor(lines.length / 3), second = Math.floor(lines.length * 2 / 3);
  return workspace(machineId, [
    { id: 'entry', path: 'src/main.asm', source: [...lines.slice(0, first), `${directive} "parts/body.inc"`].join('\n') },
    { id: 'body', path: 'src/parts/body.inc', source: [...lines.slice(first, second), `${directive} "tail.inc"`].join('\n') },
    { id: 'tail', path: 'src/parts/tail.inc', source: lines.slice(second).join('\n') },
    { id: 'scratch', path: 'scratch.asm', source: 'this_is_not_valid_assembly' },
  ], { entryFileId: 'entry', activeFileId: 'scratch' });
}

function capturedBuild(build, result = {}) {
  // Match the identity captured before asynchronous assembly, not the latest
  // workspace when its result happens to arrive.
  return { ...result, source: build.source, workspaceIdentity: build.identity };
}

for (const target of targets) {
  test(`${target.machineId}: nested workspace includes produce the original native artifact using the real compiler`, async () => {
    const original = (await read(`../src/examples/${target.example}`)).toString('utf8');
    const store = splitExample(target.machineId, target.directive, original);
    const prepared = prepareWorkspaceBuild(store.snapshot, 'main.asm');
    assert.equal(prepared.source, original, 'expansion preserves every original source byte');
    assert.equal(prepared.directive, target.directive.toLowerCase());
    assert.deepEqual(prepared.entry, { id: 'entry', path: 'src/main.asm' });
    assert.deepEqual(prepared.dependencies, [
      { id: 'entry', path: 'src/main.asm' },
      { id: 'body', path: 'src/parts/body.inc' },
      { id: 'tail', path: 'src/parts/tail.inc' },
    ]);
    assert.equal(prepared.lineMap.length, original.split('\n').length);
    assert.ok(!prepared.lineMap.some(position => position.fileId === 'scratch'));
    const native = await target.compile(original);
    const expanded = await target.compile(prepared.source);
    assert.deepEqual(expanded.program, native.program);
    assert.equal(hash(expanded.program), hash(native.program));
    if (target.bytes) assert.equal(expanded.program.length, target.bytes);
    assert.deepEqual(expanded.diagnostics, native.diagnostics);
    if (expanded.sourceSha256) assert.equal(expanded.sourceSha256, hash(prepared.source));
    if (expanded.binarySha256) assert.equal(expanded.binarySha256, hash(native.program));
    assert.equal(workspaceBuildCurrent(capturedBuild(prepared, expanded), store.snapshot, 'main.asm'), true);
  });

  test(`${target.machineId}: actual assembler errors map back to the included file and original line`, async () => {
    const preamble = target.machineId === 'gameboy' ? 'SECTION "test", ROM0[$150]'
      : target.machineId === 'spectrum' ? 'ORG $8000' : '.segment "CODE"';
    const store = workspace(target.machineId, [
      { id: 'entry', path: 'src/main.asm', source: `${preamble}\n${target.directive} "lib/broken.inc"\n` },
      { id: 'broken', path: 'src/lib/broken.inc', source: '; original included line one\n    not_a_real_opcode\n' },
    ]);
    const prepared = prepareWorkspaceBuild(store.snapshot);
    assert.deepEqual(prepared.lineMap[2], { fileId: 'broken', path: 'src/lib/broken.inc', line: 2 });
    await assert.rejects(async () => target.compile(prepared.source), error => {
      const raw = [error.message, ...(error.diagnostics || [])].join('\n');
      assert.match(raw, /main\.asm(?::3|\(3\))/i, 'must originate from the actual assembler');
      const mapped = mapWorkspaceDiagnostics(raw, prepared.lineMap);
      assert.match(mapped, /src\/lib\/broken\.inc:2/);
      assert.doesNotMatch(mapped, /main\.asm(?::3|\(3\))/i);
      assert.match(mapped, /error|unsupported|syntax/i);
      return true;
    });
  });
}

test('all seven target include spellings expand; comments and literal data remain source', () => {
  for (const [machineId, directive] of [
    ['dos', '%include'], ['gameboy', 'INCLUDE'], ['spectrum', 'INCLUDE'],
    ['nes', '.include'], ['c64', '.include'], ['atari2600', '.include'], ['atari', '.include'],
  ]) {
    const lines = [`; ${directive} "missing.inc"`, `db '${directive} "missing.inc"'`, '; no external files'];
    const store = workspace(machineId, [
      { id: 'entry', path: 'main.asm', source: [...lines, `\t${directive.toUpperCase()} "DATA.INC" ; trailing comment`, 'last'].join('\n') },
      { id: 'data', path: 'data.inc', source: 'first\nsecond' },
    ]);
    const prepared = prepareWorkspaceBuild(store.snapshot);
    assert.equal(prepared.source, [...lines, 'first', 'second', 'last'].join('\n'));
    assert.deepEqual(prepared.lineMap.slice(3), [
      { fileId: 'data', path: 'data.inc', line: 1 },
      { fileId: 'data', path: 'data.inc', line: 2 },
      { fileId: 'entry', path: 'main.asm', line: 5 },
    ]);
  }
});

test('relative includes prefer the including directory, fall back to workspace root, and deduplicate dependencies only', () => {
  const store = workspace('spectrum', [
    { id: 'entry', path: 'src/main.asm', source: 'INCLUDE "piece.inc"\nINCLUDE "shared.inc"\nINCLUDE "piece.inc"' },
    { id: 'local', path: 'src/piece.inc', source: 'DB 1' },
    { id: 'root', path: 'piece.inc', source: 'DB 2' },
    { id: 'shared', path: 'shared.inc', source: 'DB 3' },
  ]);
  const prepared = prepareWorkspaceBuild(store.snapshot);
  assert.equal(prepared.source, 'DB 1\nDB 3\nDB 1');
  assert.deepEqual(prepared.dependencies.map(file => file.id), ['entry', 'local', 'shared']);
  assert.deepEqual(prepared.lineMap.map(position => position.fileId), ['local', 'shared', 'local']);
  assert.deepEqual([...compileSpectrum(prepared.source).program.subarray(27 + 0x4000, 27 + 0x4003)], [1, 3, 1]);
});

test('a diamond include graph emits shared text at each occurrence without reporting a false cycle', () => {
  const store = workspace('spectrum', [
    { id: 'entry', path: 'main.asm', source: 'INCLUDE "left.inc"\nINCLUDE "right.inc"' },
    { id: 'left', path: 'left.inc', source: 'DB 1\nINCLUDE "leaf.inc"' },
    { id: 'right', path: 'right.inc', source: 'DB 2\nINCLUDE "leaf.inc"' },
    { id: 'leaf', path: 'leaf.inc', source: 'DB 3' },
  ]);
  const prepared = prepareWorkspaceBuild(store.snapshot);
  assert.equal(prepared.source, 'DB 1\nDB 3\nDB 2\nDB 3');
  assert.deepEqual(prepared.dependencies.map(file => file.id), ['entry', 'left', 'leaf', 'right']);
});

test('missing includes and direct or indirect cycles fail with the source path', () => {
  const missing = workspace('nes', [
    { id: 'entry', path: 'main.asm', source: '.include "lib/child.inc"' },
    { id: 'child', path: 'lib/child.inc', source: '; line one\n.include "missing.inc"' },
  ]);
  assert.throws(() => prepareWorkspaceBuild(missing.snapshot), /lib\/child\.inc:2: Missing workspace include "missing\.inc"/);
  const direct = workspace('gameboy', [{ id: 'entry', path: 'main.asm', source: 'INCLUDE "MAIN.ASM"' }]);
  assert.throws(() => prepareWorkspaceBuild(direct.snapshot), /include cycle: main\.asm → main\.asm/);
  const indirect = workspace('dos', [
    { id: 'entry', path: 'main.asm', source: '%include "lib/one.inc"' },
    { id: 'one', path: 'lib/one.inc', source: '%include "two.inc"' },
    { id: 'two', path: 'lib/two.inc', source: '%include "main.asm"' },
  ]);
  assert.throws(() => prepareWorkspaceBuild(indirect.snapshot), /include cycle: main\.asm → lib\/one\.inc → lib\/two\.inc → main\.asm/);
});

test('include paths cannot traverse, become absolute, access URLs, or use encoded host paths', () => {
  for (const unsafe of ['../secret.inc', './local.inc', '/tmp/secret.inc', 'C:/secret.inc', 'lib\\secret.inc', 'https://example.com/a.inc', '%2e%2e/secret.inc', 'lib//part.inc', 'space name.inc']) {
    const store = workspace('nes', [{ id: 'entry', path: 'main.asm', source: `; heading\n.include "${unsafe}"` }]);
    assert.throws(() => prepareWorkspaceBuild(store.snapshot), /main\.asm:2: Include paths must be safe relative workspace paths/, unsafe);
  }
});

test('the full 24-file chain is supported and repeated expansion is bounded at 32768 bytes', () => {
  const chain = workspace('spectrum', Array.from({ length: 24 }, (_, index) => ({
    id: `file${index}`, path: `part${index}.asm`,
    source: index === 23 ? 'NOP' : `INCLUDE "part${index + 1}.asm"`,
  })));
  const prepared = prepareWorkspaceBuild(chain.snapshot);
  assert.equal(prepared.source, 'NOP');
  assert.equal(prepared.dependencies.length, 24);
  assert.deepEqual(prepared.lineMap, [{ fileId: 'file23', path: 'part23.asm', line: 1 }]);
  const boundary = workspace('spectrum', [
    { id: 'entry', path: 'main.asm', source: 'INCLUDE "large.inc"' },
    { id: 'large', path: 'large.inc', source: ';' + 'x'.repeat(32767) },
  ]);
  assert.equal(prepareWorkspaceBuild(boundary.snapshot).source.length, 32768);
  boundary.edit({ files: [
    { id: 'entry', path: 'main.asm', source: 'INCLUDE "large.inc"\nINCLUDE "large.inc"' },
    { id: 'large', path: 'large.inc', source: ';' + 'x'.repeat(16383) },
  ] });
  assert.throws(() => prepareWorkspaceBuild(boundary.snapshot), /Expanded build exceeds 32768 bytes/);
});

test('diagnostic mapping handles multiple locations and preserves unknown files and out-of-range positions', () => {
  const map = [
    { fileId: 'entry', path: 'src/entry.asm', line: 4 },
    { fileId: 'dependency', path: 'lib/data.inc', line: 9 },
  ];
  assert.equal(
    mapWorkspaceDiagnostics('main.asm:1: Error\nPROGRAM.ASM(2): bad opcode\nMAIN.ASM:2: note\nstartup.asm:1: untouched\nmain.asm:99: unknown', map),
    'src/entry.asm:4: Error\nlib/data.inc:9: bad opcode\nlib/data.inc:9: note\nstartup.asm:1: untouched\nmain.asm:99: unknown',
  );
  assert.equal(mapWorkspaceDiagnostics('main.asm:1: unchanged'), 'main.asm:1: unchanged');
});

test('captured build identity ignores active tabs and unrelated files but invalidates changed dependencies and entry points', () => {
  const files = [
    { id: 'entry', path: 'main.asm', source: 'INCLUDE "lib/data.inc"' },
    { id: 'data', path: 'lib/data.inc', source: 'LD A,1' },
    { id: 'scratch', path: 'scratch.asm', source: 'NOP' },
  ];
  const store = workspace('spectrum', files);
  const prepared = prepareWorkspaceBuild(store.snapshot);
  const built = capturedBuild(prepared, compileSpectrum(prepared.source));
  assert.equal(workspaceBuildCurrent(null, store.snapshot), false);
  assert.equal(workspaceBuildCurrent({ source: null }, store.snapshot), false);
  assert.equal(workspaceBuildCurrent(built, store.snapshot), true);
  store.edit({ activeFileId: 'scratch', source: 'HALT', name: 'Renamed project', input: 'B' });
  assert.equal(workspaceBuildCurrent(built, store.snapshot), true);
  store.edit({ files: [...store.snapshot.files].reverse() });
  assert.equal(workspaceBuildCurrent(built, store.snapshot), true, 'file-list presentation order is not a dependency change');
  store.edit({ activeFileId: 'data', source: 'LD A,2' });
  assert.equal(workspaceBuildCurrent(built, store.snapshot), false);
  assert.equal(prepared.source, 'LD A,1', 'prepared input is an immutable capture of dependency text');
  store.edit({ source: 'LD A,1' });
  assert.equal(workspaceBuildCurrent(built, store.snapshot), true);
  store.edit({ entryFileId: 'scratch' });
  assert.equal(workspaceBuildCurrent(built, store.snapshot), false);
  store.edit({ entryFileId: 'entry' });
  store.edit({ files: store.snapshot.files.filter(file => file.id !== 'data'), activeFileId: 'entry' });
  assert.equal(workspaceBuildCurrent(built, store.snapshot), false, 'a now-missing dependency cannot remain runnable');
});

test('identical emitted text does not hide dependency rename or replacement with a different file ID', () => {
  const original = [
    { id: 'entry', path: 'main.asm', source: 'INCLUDE "data.inc"' },
    { id: 'data', path: 'data.inc', source: 'NOP' },
  ];
  const store = workspace('spectrum', original);
  const prepared = prepareWorkspaceBuild(store.snapshot), built = capturedBuild(prepared);
  store.edit({ files: [original[0], { ...original[1], id: 'replacement' }] });
  assert.equal(prepareWorkspaceBuild(store.snapshot).source, prepared.source);
  assert.equal(workspaceBuildCurrent(built, store.snapshot), false);
  store.edit({ files: [
    { ...original[0], source: 'INCLUDE "renamed.inc"' },
    { ...original[1], path: 'renamed.inc' },
  ] });
  assert.equal(prepareWorkspaceBuild(store.snapshot).source, prepared.source);
  assert.equal(workspaceBuildCurrent(built, store.snapshot), false);
});

test('the target machine is part of the captured build identity even for identical ca65 source', () => {
  const files = [
    { id: 'entry', path: 'main.asm', source: '.segment "CODE"\n.include "code.inc"' },
    { id: 'code', path: 'code.inc', source: 'rts' },
  ];
  const c64 = workspace('c64', files).snapshot;
  const atari = workspace('atari', files).snapshot;
  const prepared = prepareWorkspaceBuild(c64), other = prepareWorkspaceBuild(atari);
  assert.equal(prepared.source, other.source);
  assert.notEqual(prepared.identity, other.identity);
  assert.equal(workspaceBuildCurrent(capturedBuild(prepared), atari), false);
});

test('prepared source, entry, dependency list and diagnostic positions are deeply immutable', () => {
  const store = workspace('spectrum', [
    { id: 'entry', path: 'main.asm', source: 'INCLUDE "code.inc"' },
    { id: 'code', path: 'code.inc', source: 'NOP' },
  ]);
  const prepared = prepareWorkspaceBuild(store.snapshot);
  for (const value of [prepared, prepared.entry, prepared.dependencies, ...prepared.dependencies, prepared.lineMap, ...prepared.lineMap]) {
    assert.equal(Object.isFrozen(value), true);
  }
  assert.throws(() => { prepared.source = 'HALT'; }, TypeError);
  assert.throws(() => { prepared.entry.path = 'other.asm'; }, TypeError);
  assert.throws(() => { prepared.dependencies[0].id = 'other'; }, TypeError);
  assert.throws(() => { prepared.lineMap[0].line = 999; }, TypeError);
  assert.throws(() => prepared.lineMap.push({ path: 'other.asm', line: 1 }), TypeError);
  assert.equal(mapWorkspaceDiagnostics('main.asm:1: error', prepared.lineMap), 'code.inc:1: error');
});

test('an included-file edit during a real asynchronous build leaves the arriving result stale', async () => {
  const store = workspace('c64', [
    { id: 'entry', path: 'main.asm', source: '.segment "CODE"\n.include "code.inc"' },
    { id: 'code', path: 'code.inc', source: 'lda #1\nrts' },
  ]);
  const prepared = prepareWorkspaceBuild(store.snapshot);
  const pending = compileC64(prepared.source, { wasmBinary: cc65Wasm });
  store.edit({ activeFileId: 'code', source: 'lda #2\nrts' });
  const result = await pending;
  assert.equal(result.sourceSha256, hash(prepared.source));
  assert.equal(workspaceBuildCurrent(capturedBuild(prepared, result), store.snapshot), false);
  const current = prepareWorkspaceBuild(store.snapshot);
  const rebuilt = await compileC64(current.source, { wasmBinary: cc65Wasm });
  assert.notEqual(result.binarySha256, rebuilt.binarySha256);
  assert.equal(workspaceBuildCurrent(capturedBuild(current, rebuilt), store.snapshot), true);
});

test('legacy single-file projects retain the caller-selected main path and real build output', () => {
  const project = createProject('spectrum', 'LD A,7\nNOP');
  const prepared = prepareWorkspaceBuild(project, 'spectrum-lights.asm');
  assert.equal(prepared.source, project.source);
  assert.deepEqual(prepared.entry, { id: 'main', path: 'spectrum-lights.asm' });
  assert.deepEqual(prepared.dependencies, [{ id: 'main', path: 'spectrum-lights.asm' }]);
  assert.deepEqual(compileSpectrum(prepared.source).program, compileSpectrum(project.source).program);
  assert.equal(workspaceBuildCurrent(capturedBuild(prepared), project, 'spectrum-lights.asm'), true);
});

test('DOS: real NASM in v86 produces identical split-source COM bytes and maps included-file diagnostics', {
  skip: process.env.WORKSPACE_TEST_NASM !== '1' ? 'Set WORKSPACE_TEST_NASM=1 to run the slower genuine DOS NASM/v86 compiler.' : false,
  timeout: 180000,
}, async () => {
  const { createBrowserNasmCompiler } = await import('./fixtures/legacy-dos-nasm.mjs');
  const { DEFAULT_DOS_ASM } = await import('../src/compilers/browser-nasm.js');
  const workers = [];
  const createWorker = script => {
    const thread = new NodeWorker(new URL('./fixtures/v86-node-worker.mjs', import.meta.url), {
      workerData: { script: String(script) },
    });
    const wrapper = {
      postMessage: (...args) => thread.postMessage(...args),
      terminate: () => thread.terminate(),
    };
    thread.on('message', data => wrapper.onmessage?.({ data }));
    thread.on('error', error => wrapper.onerror?.(error));
    workers.push(thread);
    return wrapper;
  };
  const compiler = createBrowserNasmCompiler({
    createWorker,
    fetchAsset: async name => new Uint8Array(await read(`../src/vendor/${name}`)),
    fetchFile: async name => new Uint8Array(await read(`./fixtures/private-legacy-nasm/${name}`)),
  });
  try {
    const store = splitExample('dos', '%include', DEFAULT_DOS_ASM);
    const prepared = prepareWorkspaceBuild(store.snapshot, 'PROGRAM.ASM');
    assert.equal(prepared.source, DEFAULT_DOS_ASM);
    const native = await compiler.compile(DEFAULT_DOS_ASM, { timeoutMs: 60000 });
    const split = await compiler.compile(prepared.source, { timeoutMs: 60000 });
    assert.deepEqual(split.program, native.program);
    assert.equal(split.binarySha256, native.binarySha256);
    assert.equal(workspaceBuildCurrent(capturedBuild(prepared, split), store.snapshot, 'PROGRAM.ASM'), true);
    const ordinaryMacros='bits 16\norg 0x100\n%define COUNT 3\n%macro put 1\n db %1\n%endmacro\n%assign n 1\n%rep COUNT\nput n\n%assign n n+1\n%endrep\n';
    assert.deepEqual([...(await compiler.compile(ordinaryMacros,{timeoutMs:60000})).program],[1,2,3]);
    const broken = workspace('dos', [
      { id: 'entry', path: 'main.asm', source: 'bits 16\norg 0x100\n%include "lib/broken.inc"' },
      { id: 'broken', path: 'lib/broken.inc', source: '; included comment\nnot_a_real_opcode ax,bx' },
    ]);
    const failed = prepareWorkspaceBuild(broken.snapshot, 'PROGRAM.ASM');
    await assert.rejects(compiler.compile(failed.source, { timeoutMs: 60000 }), error => {
      const diagnostics = error.diagnostics.join('\n');
      assert.match(diagnostics, /PROGRAM\.ASM:4/i);
      assert.match(mapWorkspaceDiagnostics(diagnostics, failed.lineMap), /lib\/broken\.inc:2/);
      return true;
    });
  } finally {
    compiler.dispose();
    await Promise.all(workers.map(worker => worker.terminate()));
  }
});

test('unresolved, foreign-dialect and binary include directives fail before reaching any assembler',()=>{
 for(const machine of ['dos','gameboy','spectrum','nes','c64','atari2600','atari'])for(const source of ['INCBIN "KERNEL.SYS"','.incbin "asset.bin"','%include \'source.inc\'','INCLUDE fileName','.include "source.inc", 1','%pathsearch file "KERNEL.SYS"','%depend "KERNEL.SYS"','.macpack generic','%use another_package']){
  const project=workspace(machine,[{id:'main',path:'lib/main.asm',source:'; heading\n'+source}]).snapshot;assert.throws(()=>prepareWorkspaceBuild(project),/lib\/main.asm:2: External, binary or dynamic includes are unsupported/);
 }
});
test('unsupported access inside a reachable dependency reports that file and line',()=>{
 const project=workspace('dos',[{id:'main',path:'main.asm',source:'%include "lib/code.inc"'},{id:'code',path:'lib/code.inc',source:'db 1\nincbin "NASM.EXE"'}]).snapshot;
 assert.throws(()=>prepareWorkspaceBuild(project),/lib\/code.inc:2: External, binary or dynamic includes/);
});
test('NASM token synthesis and continued file directives fail with their original physical line',()=>{
 for(const source of ['inc\\\nbin "NASM.EXE"','%inc\\\nlude "AUTOEXEC.BAT"','%define op inc %+ bin','%deftok op "incbin"','%ideftok op `INCBIN`','%defalias op hidden','%define op %[hidden]','%macro f 1\ninc%1 "NASM.EXE"\n%endmacro','%macro f 2\n%1%2 "NASM.EXE"\n%endmacro','%define op %tok("incbin")','%define op %cond(1,inc,db)bin','%define op %{hidden}','%define op %!ENV','%define op %?']){
  const project=workspace('dos',[{id:'main',path:'main.asm',source}]).snapshot;assert.throws(()=>prepareWorkspaceBuild(project),/main.asm:[12]: (?:External, binary or dynamic includes|NASM dynamic token construction)/,source);
 }
});
test('source gate preserves comment and string text while ordinary NASM macros stay supported',()=>{
 const source='; incbin "missing.bin"\n%define COUNT 3\n%macro put 1\n db %1\n%endmacro\n%assign n 1\n%rep COUNT\nput n\n%assign n n+1\n%endrep\ndb "INCBIN; %tok", \'%include\', `macro %[text]`';
 assert.equal(prepareWorkspaceBuild(workspace('dos',[{id:'main',path:'main.asm',source}]).snapshot).source,source);
});
test('direct single-source NASM rejects unsupported file access before fetching assets or creating workers',async()=>{
 const {createBrowserNasmCompiler}=await import('./fixtures/legacy-dos-nasm.mjs');let fetched=0,workers=0;
 const compiler=createBrowserNasmCompiler({fetchFile:async()=>{fetched++;throw Error('Unexpected fetch');},fetchAsset:async()=>{fetched++;throw Error('Unexpected fetch');},createWorker:()=>{workers++;throw Error('Unexpected worker');}});
 try{for(const source of ['%include "PROGRAM.ASM"','incbin "FDCONFIG.SYS"','%deftok reader "incbin"\nreader "NASM.EXE"','%define name inc %+ bin\nname "NASM.EXE"','inc\\\nbin "NASM.EXE"']){await assert.rejects(compiler.compile(source),/PROGRAM.ASM:1: (?:External, binary or dynamic includes|NASM dynamic token construction)/);assert.equal(compiler.busy,false);}assert.equal(fetched,0);assert.equal(workers,0);}finally{compiler.dispose();}
});
