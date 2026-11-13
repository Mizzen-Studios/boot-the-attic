// Run from ../repository using:
// node --wasm-num-compilation-tasks=0 --no-wasm-tier-up --input-type=module < ../independent-review/replay-open-maps.mjs
// Imports intentionally resolve relative to the repository working directory.
import {readFile} from 'node:fs/promises';
import {proveWorldRoute} from './vintage-workbench-ui/src/world-native-proof.mjs';
import {validateWorldNativeResult} from './vintage-workbench-ui/src/world-native-proof-result.mjs';
import {compileInWorker} from './vintage-workbench-ui/src/compilers/cc65-core.mjs';
const wasmBinary=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async k=>[k,await readFile('./vintage-workbench-ui/src/vendor/cc65/'+k+'.wasm')])));
let seed=20261113;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
let total=0;
for(let n=0;n<10;n++){
 const tiles=Array(192).fill(0), start=rnd()%192;let exit;do{exit=rnd()%192;}while(exit===start);tiles[exit]=3;
 for(let s=0;s<1+n;s++){let i;do{i=rnd()%192;}while(i===start||tiles[i]!==0);tiles[i]=2;}
 const input={world:{tiles,start},pixels:Array.from({length:64},()=>rnd()%4),route:Array.from({length:64},()=>['up','down','left','right'][(rnd()>>>13)%4])};
 const p=await proveWorldRoute(input,{compile:s=>compileInWorker(s,{wasmBinary})});await validateWorldNativeResult(p,input);if(p.status!=='matched')throw Error(JSON.stringify(p.mismatch));total+=p.comparedMoves;console.log('world '+n+': '+p.comparedMoves+' attempts matched');
}
console.log(JSON.stringify({worlds:10,attempts:total,passed:true,scope:'Independent deterministic open-map native/reference replay check; no source modifications, browser or hardware claims.'}));
