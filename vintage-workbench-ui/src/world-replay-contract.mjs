import {validateWorld, WORLD_TARGETS} from './world-foundry-core.mjs';
import {validateFoundryPixels} from './sprite-foundry-core.mjs';
import {splitReplayRoutes} from './world-route-comparison.mjs';
import {createWorldPlaytest} from './world-playtest.mjs';

export const REPLAY_MACHINES=Object.freeze({
 gameboy:'Game Boy',nes:'NES',spectrum:'ZX Spectrum',c64:'Commodore 64',dos:'DOS',atari:'Atari 800',atari2600:'Atari 2600',
});
export const observedBy=target=>target==='dos'?'vga-status':target==='atari2600'?'packed-ram':'ram';
export function captureWorldReplay({target,world,pixels,route,attempt,alternate,cell}){
 if(!WORLD_TARGETS.includes(target)||!Number.isInteger(cell)||cell<0||cell>=192)throw Error('Choose a machine and a map cell.');
 const {baseline}=splitReplayRoutes(route,attempt,alternate);
 return {target,world:validateWorld(world),pixels:validateFoundryPixels(pixels),route:baseline,attempt,alternate,cell};
}

/** Independently verify only the measurements supported by that machine. */
export function validateWorldReplay(result,request,{signal}={}){
 signal?.throwIfAborted();
 const {target,world,route,attempt,alternate,cell}=request;
 const hash=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
 if(!result||result.target!==target||result.attempt!==attempt||result.cell!==cell||result.observation!==observedBy(target)||
   !hash(result.sourceSha256)||!hash(result.binarySha256))throw Error('Unexpected replay result.');
 const lanes=splitReplayRoutes(route,attempt,alternate);
 function read(name){
  const moves=lanes[name], model=createWorldPlaytest(world);
  let expected=model.snapshot();
  for(const move of moves)expected=model.move(move);
  const lane=result[name],direction=moves.at(-1),reading=lane?.reading;
  const tile=target==='dos'||(target==='atari2600'&&world.tiles[cell]===3)?null:expected.tiles[cell];
  const position=target==='dos'?null:expected.position;
  if(lane?.direction!==direction||reading?.remaining!==expected.remaining||reading.position!==position||reading.tile!==tile)
   throw Error('The emulator reading did not match the recorded route. No comparison was saved.');
  return {direction,reading:{tile:reading.tile,position:reading.position,remaining:reading.remaining}};
 }
 return {target,cell,attempt,observation:result.observation,binarySha256:result.binarySha256,sourceSha256:result.sourceSha256,
  baseline:read('baseline'),alternate:read('alternate')};
}
