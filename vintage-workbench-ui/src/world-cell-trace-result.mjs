import {captureWorldRoute} from './world-native-proof.mjs';
import {validateWorldNativeResult} from './world-native-proof-result.mjs';
import {deriveWorldCellLinkage} from './world-cell-linkage.mjs';
import {createWorldPlaytest} from './world-playtest.mjs';
import {sha256} from './ghost-byte-proof.mjs';

const fail=message=>{throw Error('Cell trace unavailable: '+message);};
const record=(value,keys)=>{
  if(!value||Object.getPrototypeOf(value)!==Object.prototype||Reflect.ownKeys(value).length!==keys.length)fail('invalid record');
  const out={};for(const key of keys){const d=Object.getOwnPropertyDescriptor(value,key);if(!d?.enumerable||!Object.hasOwn(d,'value'))fail('invalid record field');out[key]=d.value;}return out;
};
const dense=(value,max)=>{
  if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||value.length>max||Reflect.ownKeys(value).length!==value.length+1)fail('invalid array');
  return Array.from({length:value.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value'))fail('invalid array entry');return d.value;});
};
export function captureCellTraceRequest(raw){
  const r=record(raw,['input','cellIndex','reference']);
  if(!Number.isInteger(r.cellIndex)||Object.is(r.cellIndex,-0)||r.cellIndex<0||r.cellIndex>=192)fail('choose a map cell from 0 to 191');
  const reference=record(r.reference,['inputSha256','sourceSha256','binarySha256','frameSha256']);
  if(Object.values(reference).some(v=>typeof v!=='string'||!/^[0-9a-f]{64}$/.test(v)))fail('invalid reference identity');
  return Object.freeze({input:captureWorldRoute(r.input),cellIndex:r.cellIndex,reference:Object.freeze(reference)});
}

// This validates the fresh Worker's bounded data and identities, not the
// authenticity of arbitrary imported records. No file import invokes it.
export async function validateWorldCellTrace(raw,request,{signal}={}){
  const abort=()=>{if(signal?.aborted)throw new DOMException('Cell trace cancelled.','AbortError');};
  abort();const captured=captureCellTraceRequest(request);
  const r=record(raw,['format','version','cellIndex','debugText','proof','mapSnapshots','frameCounts']);
  if(r.format!=='second-life-world-cell-trace'||r.version!==1||r.cellIndex!==captured.cellIndex)fail('unexpected trace format or cell');
  if(typeof r.debugText!=='string'||new TextEncoder().encode(r.debugText).length>131072)fail('linker metadata exceeds bounds');
  const maps=dense(r.mapSnapshots,257).map(value=>{
    if(!(value instanceof Uint8Array)||Object.getPrototypeOf(value)!==Uint8Array.prototype||value.length!==192||Reflect.ownKeys(value).length!==192)fail('invalid native map snapshot');
    return value.slice();
  });
  const frames=dense(r.frameCounts,257);
  const proof=await validateWorldNativeResult(r.proof,captured.input,{signal});abort();
  if(proof.status!=='matched')fail('the fresh native replay did not match');
  for(const [key,value] of Object.entries(captured.reference))if(proof[key]!==value)fail('the fresh '+key+' differs from the verified route');
  if(maps.length!==proof.observations.length||frames.length!==maps.length)fail('missing native checkpoints');
  const linkage=deriveWorldCellLinkage({input:captured.input,source:proof.source,program:proof.program,debugText:r.debugText,cellIndex:captured.cellIndex});
  if(linkage.ramBase!==0x300)fail('the linked RAM base differs from the measured replay address');
  const game=createWorldPlaytest(captured.input.world),checkpoints=[];
  for(let i=0;i<maps.length;i++){
    abort();if(frames[i]!==60+8*i)fail('native snapshot frame count differs');
    if(await sha256(maps[i])!==proof.observations[i].observed.mapSha256)fail('native map snapshot differs from its checkpoint');abort();
    const state=i?game.move(captured.input.route[i-1]):game.snapshot();
    const expectedValue=state.tiles[captured.cellIndex],observedValue=maps[i][captured.cellIndex];
    if(expectedValue!==observedValue)fail('native cell differs from the expected state');
    const native=proof.observations[i].observed;
    checkpoints.push(Object.freeze({step:i,direction:i?captured.input.route[i-1]:null,frame:frames[i],expectedValue,observedValue,position:native.position,remaining:native.remaining,won:native.won}));
  }
  const linkerDebugSha256=await sha256(r.debugText);abort();
  return Object.freeze({format:'second-life-world-cell-trace-summary',version:1,...linkage,identities:Object.freeze({...captured.reference,linkerDebugSha256}),checkpoints:Object.freeze(checkpoints),scope:'One captured generated NES program and route. Source/linker data and actual browser-emulated RAM reads are separate evidence. Not arbitrary assembly, physical hardware, a learning grade or a signed attestation.'});
}
