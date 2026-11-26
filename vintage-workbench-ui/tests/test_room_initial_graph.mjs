import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const root=new URL('../src/',import.meta.url);
const graph=new Map();
async function visit(url){
  if(graph.has(url.href))return;
  const source=await readFile(url,'utf8');
  graph.set(url.href,Buffer.byteLength(source));
  // This project ships native modules. Walk static imports and re-exports;
  // intentionally exclude import() and Worker entrypoints.
  const specs=[...source.matchAll(/^\s*(?:import\s+(?!\()|export\s+(?=[{*]))(?:[^;'"]*?\bfrom\s+)?['"]([^'"]+)['"]/gm)];
  await Promise.all(specs.map(([,path])=>path.startsWith('.')?visit(new URL(path,url)):null));
}
await visit(new URL('room.js',root));
for(const path of [
  'learning-workbench.mjs','learning-catalog.mjs','game-library.mjs','game-library-art.mjs',
  'world-native-playback.mjs','live-gameboy-debug.mjs','live-nes-debug.mjs',
  'room-teardown.mjs','room-teardown-entry.mjs','room-teardown-load.mjs','room-board-mesh-core.mjs','room-board-photos.mjs','dmg-jack03-exhibit-data.mjs',
  'emulators/nes-core.mjs','emulators/browser-nes.js','emulators/browser-dos.js',
  'emulators/browser-gameboy.js','compilers/browser-rgbds.js',
]){
  assert.ok(!graph.has(new URL(path,root).href),path+' must stay out of the cold room graph');
}
for(const path of ['room-scene.js','room-teardown-tools.mjs','room-teardown-ui.mjs','machine-catalog.js']){
  assert.ok(graph.has(new URL(path,root).href),path+' remains available before first interaction');
}
console.log(`Cold room graph: ${graph.size} static modules; ${[...graph.values()].reduce((a,b)=>a+b,0)} raw source bytes`);
