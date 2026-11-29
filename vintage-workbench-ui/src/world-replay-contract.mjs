import {validateWorld, WORLD_TARGETS} from './world-foundry-core.mjs';
import {validateFoundryPixels} from './sprite-foundry-core.mjs';
import {splitReplayRoutes, MAX_CHECKPOINT_INPUTS} from './world-route-comparison.mjs';
import {createWorldPlaytest} from './world-playtest.mjs';

export const REPLAY_MACHINES=Object.freeze({
 gameboy:'Game Boy',nes:'NES',spectrum:'ZX Spectrum',c64:'Commodore 64',dos:'DOS',atari:'Atari 800',atari2600:'Atari 2600',
});
/** Machines whose native readers may report per-input checkpoints (bounded by MAX_CHECKPOINT_INPUTS). DOS reports signals only. */
export const CHECKPOINT_TARGETS=Object.freeze(['nes','gameboy','spectrum','c64','dos','atari','atari2600']);
export const observedBy=target=>target==='dos'?'vga-status':target==='atari2600'?'packed-ram':'ram';
export function captureWorldReplay({target,world,pixels,route,attempt,alternate,cell,checkpoints}){
 if(!WORLD_TARGETS.includes(target)||!Number.isInteger(cell)||cell<0||cell>=192)throw Error('Choose a machine and a map cell.');
 const {baseline}=splitReplayRoutes(route,attempt,alternate);
 const captured={target,world:validateWorld(world),pixels:validateFoundryPixels(pixels),route:baseline,attempt,alternate,cell};
 if(checkpoints!==undefined&&checkpoints!==false){
  if(checkpoints!==true||!CHECKPOINT_TARGETS.includes(target)||baseline.length>MAX_CHECKPOINT_INPUTS)throw Error('Checkpoints are not available for this machine or route.');
  captured.checkpoints=true;
 }
 return captured;
}

const hasOnly=(value,keys)=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));

/** Independently verify only the measurements supported by that machine. */
export function validateWorldReplay(result,request,{signal}={}){
 signal?.throwIfAborted();
 const {target,world,route,attempt,alternate,cell}=request;
 const trace=request.checkpoints===true;
 const hash=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
 if(!result||result.target!==target||result.attempt!==attempt||result.cell!==cell||result.observation!==observedBy(target)||
   !hash(result.sourceSha256)||!hash(result.binarySha256))throw Error('Unexpected replay result.');
 if(trace&&(!CHECKPOINT_TARGETS.includes(target)||route.length>MAX_CHECKPOINT_INPUTS))throw Error('Checkpoints are not available for this machine or route.');
 const lanes=splitReplayRoutes(route,attempt,alternate);
 /** Reading the model predicts for this machine after exactly these moves. */
 function expectedAfter(moves){
  const model=createWorldPlaytest(world);
  let expected=model.snapshot();
  for(const move of moves)expected=model.move(move);
  return {
   tile:target==='dos'||(target==='atari2600'&&world.tiles[cell]===3)?null:expected.tiles[cell],
   position:target==='dos'?null:expected.position,
   remaining:expected.remaining,
  };
 }
 const sameReading=(reading,expected)=>hasOnly(reading,['tile','position','remaining'])&&
  reading.remaining===expected.remaining&&reading.position===expected.position&&reading.tile===expected.tile;
 function checkpointsOf(name,moves){
  const list=result[name]?.checkpoints;
  if(!trace){
   if(list!==undefined)throw Error('Unexpected checkpoints. No comparison was saved.');
   return undefined;
  }
  if(!Array.isArray(list)||list.length!==moves.length+1)throw Error('The checkpoints did not match the recorded route. No comparison was saved.');
  // Each prefix is checked on its own against the model for exactly that prefix.
  return list.map((entry,step)=>{
   const direction=step===0?null:moves[step-1];
   if(!hasOnly(entry,['step','direction','reading'])||entry.step!==step||entry.direction!==direction||
      !sameReading(entry.reading,expectedAfter(moves.slice(0,step))))
    throw Error('The checkpoints did not match the recorded route. No comparison was saved.');
   const {tile,position,remaining}=entry.reading;
   return {step,direction,reading:{tile,position,remaining}};
  });
 }
 function read(name){
  const moves=lanes[name],expected=expectedAfter(moves);
  const lane=result[name],direction=moves.at(-1),reading=lane?.reading;
  if(lane?.direction!==direction||!reading||reading.remaining!==expected.remaining||reading.position!==expected.position||reading.tile!==expected.tile)
   throw Error('The emulator reading did not match the recorded route. No comparison was saved.');
  const checkpoints=checkpointsOf(name,moves);
  const out={direction,reading:{tile:reading.tile,position:reading.position,remaining:reading.remaining}};
  if(checkpoints)out.checkpoints=checkpoints;
  return out;
 }
 return {target,cell,attempt,observation:result.observation,binarySha256:result.binarySha256,sourceSha256:result.sourceSha256,
  baseline:read('baseline'),alternate:read('alternate')};
}
