// Independent test support. The assets, generated source, object and debug file
// are produced from the actual bundled compiler, not canned fixture outputs.
import {readFile} from 'node:fs/promises';
import {createHash,webcrypto} from 'node:crypto';
import {createCc65Runner,COMPILER_VERSION} from '../src/compilers/cc65-wasi.mjs';
import {NROM_CONFIG,validateNrom,compileInWorker} from '../src/compilers/cc65-core.mjs';
import {generateWorldSource} from '../src/world-foundry-core.mjs';
import {createWorldRepairChallenge} from '../src/world-repair-challenge.mjs';
import {enumerateRepairs} from './test_world_repair_helpers.mjs';
globalThis.crypto??=webcrypto;
export const hash=value=>createHash('sha256').update(value).digest('hex');
let assets;
export function wasmAssets(){
 return assets??=Promise.all(['ca65','ld65'].map(async name=>[name,new Uint8Array(await readFile(new URL('../src/vendor/cc65/'+name+'.wasm',import.meta.url)))])).then(Object.fromEntries);
}
export async function compileDebugFixture(source,{config=NROM_CONFIG,debug=true}={}){
 const wasmBinary=await wasmAssets(),diagnostics=[],run=createCc65Runner({wasmBinary,diagnostics});
 const asm=await run('ca65',['--cpu','6502',...(debug?['-g']:[]),'-o','main.o','main.asm'],{'main.asm':source});
 const linked=await run('ld65',['-C','nrom.cfg','-o','program.nes','-m','program.map','--dbgfile','program.dbg','main.o'],{'main.o':asm.getFile('main.o').getBytes(),'nrom.cfg':config});
 const program=new Uint8Array(linked.getFile('program.nes').getBytes()),mapText=linked.getFile('program.map').getBytesAsString(),debugText=linked.getFile('program.dbg').getBytesAsString();
 validateNrom(program,mapText);
 return {program,debugText,mapText,diagnostics,sourceSha256:hash(source),binarySha256:hash(program),compilerVersion:COMPILER_VERSION};
}
export async function makeCellFixture(seed=0,variant=0){
 const repairs=enumerateRepairs(createWorldRepairChallenge(seed)).filter(candidate=>candidate.route!==null);
 if(!repairs.length)throw Error('Independent repair enumerator found no legal route');
 const repair=repairs[variant%repairs.length],pixels=Array.from({length:64},(_,index)=>(index+variant)%4),input={world:repair.world,pixels,route:repair.route};
 const source=generateWorldSource('nes',input.pixels,input.world).source;
 const [compiled,baseline]=await Promise.all([compileDebugFixture(source),compileInWorker(source,{wasmBinary:await wasmAssets()})]);
 return {input,source,repair,...compiled,baseline};
}
export function recordLine(text,kind,name){
 const matches=text.split('\n').filter(line=>line.startsWith(kind+'\t')&&line.includes('name="'+name+'"'));
 if(matches.length!==1)throw Error('Test fixture expected one '+kind+' '+name);return matches[0];
}
export function recordById(text,kind,id){
 const line=text.split('\n').find(value=>value.startsWith(kind+'\tid='+id+','));
 if(!line)throw Error('Test fixture is missing '+kind+' '+id);return line;
}
export function field(line,name){const match=new RegExp('(?:\\t|,)'+name+'=([^,]+)').exec(line);if(!match)throw Error('Test fixture missing field '+name);return match[1];}
export function setField(line,name,value){const regex=new RegExp('((?:\\t|,)'+name+'=)[^,]+');if(!regex.test(line))throw Error('Test fixture missing replacement field '+name);return line.replace(regex,(_,prefix)=>prefix+value);}
export function mutateRecord(text,line,change){const replacement=change(line);if(replacement===line)throw Error('Test mutation had no effect');return text.replace(line,replacement);}
