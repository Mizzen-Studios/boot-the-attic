// Independently checks Worker result identities and every expected checkpoint before UI/export.
import {captureWorldRoute} from './world-native-proof.mjs';
import {generateWorldSource} from './world-foundry-core.mjs';
import {createWorldPlaytest} from './world-playtest.mjs';
import {sha256} from './ghost-byte-proof.mjs';
import {COMPILER_VERSION} from './compilers/cc65-core.mjs';
import {validateNesROM} from './emulators/nes-format.mjs';
const requireValue=(ok,message)=>{if(!ok)throw new Error('Invalid native proof result: '+message);};
const keys=(value,expected)=>value&&Object.getPrototypeOf(value)===Object.prototype&&Reflect.ownKeys(value).length===expected.length&&expected.every(k=>Object.hasOwn(value,k));
const hash=value=>typeof value==='string'&&/^[0-9a-f]{64}$/.test(value);
const byte=value=>Number.isInteger(value)&&value>=0&&value<=255;
function copyData(value){
  let nodes=0;
  function copy(v,depth){
    requireValue(++nodes<=12000&&depth<=12,'payload exceeds bounds');
    if(v===null||typeof v==='boolean')return v;
    if(typeof v==='number'){requireValue(Number.isFinite(v),'nonfinite number');return v;}
    if(typeof v==='string'){requireValue(v.length<=65536,'oversized text');return v;}
    if(v instanceof Uint8Array){requireValue(v.length<=245760,'oversized bytes');return v.slice();}
    if(Array.isArray(v)){
      requireValue(Object.getPrototypeOf(v)===Array.prototype&&v.length<=1024&&Reflect.ownKeys(v).length===v.length+1,'invalid array');
      return Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));requireValue(d&&Object.hasOwn(d,'value')&&d.enumerable,'array accessor or hole');return copy(d.value,depth+1);});
    }
    requireValue(v&&Object.getPrototypeOf(v)===Object.prototype,'nonplain record');
    const names=Reflect.ownKeys(v);requireValue(names.length<=40&&names.every(k=>typeof k==='string'),'invalid record keys');
    const result={};for(const name of names){const d=Object.getOwnPropertyDescriptor(v,name);requireValue(d&&Object.hasOwn(d,'value')&&d.enumerable,'record accessor');Object.defineProperty(result,name,{value:copy(d.value,depth+1),writable:true,enumerable:true,configurable:true});}return result;
  }
  return copy(value,0);
}
export async function validateWorldNativeResult(raw,input,{signal}={}){
  const abort=()=>{if(signal?.aborted)throw new DOMException('Native proof validation cancelled.','AbortError');};
  abort();const result=copyData(raw),captured=captureWorldRoute(input);
  const expectedKeys=['format','version','target','status','source','program','sourceSha256','binarySha256','compilerVersion','runtimeVersion','world','pixels','route','inputSha256','frame','width','height','frameSha256','comparedMoves','totalMoves','observations','mismatch','scope'];
  requireValue(keys(result,expectedKeys),'unexpected fields');
  requireValue(result.format==='second-life-world-native-proof'&&result.version===1&&result.target==='nes','unknown recipe');
  requireValue(['matched','mismatch'].includes(result.status),'unknown verdict');
  requireValue(result.compilerVersion===COMPILER_VERSION&&result.runtimeVersion==='JSNES 2.1.0 (bundled production core)','unknown toolchain');
  requireValue(result.width===256&&result.height===240&&result.frame instanceof Uint8Array&&result.frame.length===245760,'frame dimensions');
  requireValue(result.program instanceof Uint8Array&&result.program.length===40976,'cartridge dimensions');validateNesROM(result.program);
  requireValue(typeof result.scope==='string'&&result.scope.length<=2048,'scope');
  const returnedInput=captureWorldRoute({world:result.world,pixels:result.pixels,route:result.route});
  requireValue(JSON.stringify(returnedInput)===JSON.stringify(captured),'captured input changed');
  requireValue(result.source===generateWorldSource('nes',captured.pixels,captured.world).source,'source is not the captured generated map');
  for(const [field,value] of [['inputSha256',JSON.stringify(captured)],['sourceSha256',result.source],['binarySha256',result.program],['frameSha256',result.frame]]){
    abort();requireValue(hash(result[field])&&result[field]===await sha256(value),field+' mismatch');abort();
  }
  requireValue(result.totalMoves===captured.route.length&&Number.isInteger(result.comparedMoves)&&result.comparedMoves>=0&&result.comparedMoves<=result.totalMoves,'invalid replay count');
  requireValue(Array.isArray(result.observations)&&result.observations.length===result.comparedMoves+1,'missing checkpoints');
  const game=createWorldPlaytest(captured.world);let firstDifference=null,lastState=null;
  for(let i=0;i<result.observations.length;i++){
    abort();const item=result.observations[i],state=i===0?game.snapshot():game.move(captured.route[i-1]);lastState=state;
    requireValue(keys(item,['step','direction','expected','observed','matched'])&&item.step===i&&item.direction===(i===0?null:captured.route[i-1]),'checkpoint order');
    for(const record of [item.expected,item.observed])requireValue(keys(record,['position','remaining','won','mapSha256'])&&byte(record.position)&&byte(record.remaining)&&byte(record.won)&&hash(record.mapSha256),'native state shape');
    const expectedHash=await sha256(new Uint8Array(state.tiles));abort();
    requireValue(item.expected.position===state.position&&item.expected.remaining===state.remaining&&item.expected.won===Number(state.won)&&item.expected.mapSha256===expectedHash,'expected state does not reproduce');
    let difference=null;
    for(const field of ['position','remaining','won'])if(item.expected[field]!==item.observed[field]){difference={step:i,field,expected:item.expected[field],observed:item.observed[field]};break;}
    if(!difference&&item.expected.mapSha256!==item.observed.mapSha256)difference={step:i,field:'map'};
    requireValue(item.matched===!difference,'checkpoint verdict contradicts state');
    if(difference){requireValue(!firstDifference&&i===result.observations.length-1,'replay continued after mismatch');firstDifference=difference;}
  }
  if(!firstDifference)requireValue(result.status==='matched'&&result.mismatch===null&&result.comparedMoves===result.totalMoves,'incomplete matched result');
  else{
    const m=result.mismatch;requireValue(result.status==='mismatch'&&keys(m,['step','field','expected','observed'])&&m.step===firstDifference.step,'missing first mismatch');
    if(firstDifference.field!=='map')requireValue(['step','field','expected','observed'].every(key=>m[key]===firstDifference[key]),'wrong first mismatch');
    else{
      const match=typeof m.field==='string'&&/^map\[(\d+)\]$/.exec(m.field),index=match?Number(match[1]):-1;
      requireValue(index>=0&&index<192&&m.expected===lastState.tiles[index]&&byte(m.observed)&&m.observed!==m.expected,'invalid map mismatch');
    }
  }
  abort();return result;
}
