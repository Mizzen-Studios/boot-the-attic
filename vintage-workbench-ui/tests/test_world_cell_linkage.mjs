// Real ca65/ld65 fixtures plus clearly labelled malformed/synthetic records.
// Pure linkage tests do not attest that arbitrary caller-provided ROM/debug data
// was genuinely compiled; the trace producer and identity validator own that.
import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {deriveWorldCellLinkage} from '../src/world-cell-linkage.mjs';
import {NROM_CONFIG} from '../src/compilers/cc65-core.mjs';
import {makeCellFixture,compileDebugFixture,recordLine,recordById,field,setField,mutateRecord,hash} from './test_world_cell_helpers.mjs';
let f;before(async()=>{f=await makeCellFixture();});
const args=(extra={})=>({input:f.input,source:f.source,program:f.program,debugText:f.debugText,cellIndex:f.repair.index,...extra});
const derive=(extra={})=>deriveWorldCellLinkage(args(extra));
const change=(kind,name,fn)=>mutateRecord(f.debugText,recordLine(f.debugText,kind,name),fn);
function definition(name){return recordById(f.debugText,'line',Number(field(recordLine(f.debugText,'sym',name),'def')));}
function rowRecord(row=0){const labelLine=f.source.split('\n').indexOf('WorldData:')+1;return f.debugText.split('\n').find(line=>line.startsWith('line\t')&&new RegExp(',line='+String(labelLine+1+row)+'(?:,|$)').test(line));}

test('[REAL COMPILER] linkage covers all192 cells, literal source tokens, CPU/file/RAM addresses',()=>{
 assert.deepEqual(f.program,f.baseline.program,'-g and --dbgfile cannot change cartridge bytes');
 const romSymbol=recordLine(f.debugText,'sym','WorldData'),segment=recordLine(f.debugText,'seg','RODATA');
 const tableCpu=Number(field(romSymbol,'val')),tableFile=Number(field(segment,'ooffs'))+tableCpu-Number(field(segment,'start'));
 const ramBase=Number(field(recordLine(f.debugText,'sym','world'),'val'));
 const sourceLines=f.source.split('\n'),labelLine=sourceLines.indexOf('WorldData:')+1;
 for(let index=0;index<192;index++){
  const result=derive({cellIndex:index});
  assert.equal(result.cellIndex,index);assert.equal(result.row,Math.floor(index/16));assert.equal(result.column,index%16);
  assert.equal(result.tileValue,f.input.world.tiles[index]);assert.equal(result.tableCpuAddress,tableCpu);assert.equal(result.tableRomOffset,tableFile);
  assert.equal(result.cpuAddress,tableCpu+index);assert.equal(result.romOffset,tableFile+index);assert.equal(result.romValue,f.program[tableFile+index]);
  assert.equal(result.ramBase,ramBase);assert.equal(result.ramAddress,ramBase+index);
  assert.equal(result.sourceLineNumber,labelLine+1+Math.floor(index/16));assert.equal(result.sourceLine,sourceLines[result.sourceLineNumber-1]);
  assert.equal(result.sourceToken,'$'+f.input.world.tiles[index].toString(16).padStart(2,'0').toUpperCase());
  assert.equal(result.tokenColumn,7+4*(index%16));assert.equal(result.sourceLine.slice(result.tokenColumn-1,result.tokenColumn+2),result.sourceToken);
  assert.equal(Object.getPrototypeOf(result),Object.prototype);assert.ok(Object.isFrozen(result));
 }
});

test('[REAL COMPILER] derives relocated linker metadata instead of hardcoding table address',async()=>{
 // Canonical generated source is unchanged; an explicitly different diagnostic
 // linker alignment relocates real RODATA. This is NOT the production compiler
 // configuration and must never pass an old cartridge identity check.
 const config=NROM_CONFIG.replace('RODATA: load = PRG, type = ro, optional = yes;','RODATA: load = PRG, type = ro, optional = yes, align = $0100;');
 assert.notEqual(config,NROM_CONFIG);
 const moved=await compileDebugFixture(f.source,{config}),result=derive({program:moved.program,debugText:moved.debugText});
 const segment=recordLine(moved.debugText,'seg','RODATA'),symbol=recordLine(moved.debugText,'sym','WorldData');
 assert.equal(result.tableCpuAddress,Number(field(symbol,'val')));assert.equal(result.tableRomOffset,Number(field(segment,'ooffs'))+Number(field(symbol,'val'))-Number(field(segment,'start')));
 assert.notEqual(result.tableRomOffset,derive().tableRomOffset);assert.notEqual(hash(moved.program),hash(f.program));
 assert.equal(result.romValue,f.input.world.tiles[f.repair.index]);
});

test('[SYNTHETIC ROM] a duplicate table elsewhere is irrelevant; missing mapped table never triggers byte search',()=>{
 const original=derive(),program=f.program.slice();program.set(f.input.world.tiles,32000);
 assert.equal(derive({program}).tableRomOffset,original.tableRomOffset,'An unrelated duplicate sequence must not make linkage ambiguous');
 program[original.tableRomOffset+191]^=1;
 assert.throws(()=>derive({program}),'The parser must reject a wrong mapped byte despite a complete valid table elsewhere');
});

test('canonical source and input identities are strict; even a comment-only edit fails',()=>{
 assert.throws(()=>derive({source:f.source+'\n; innocent comment\n'}));
 const changed=structuredClone(f.input);changed.pixels[0]=(changed.pixels[0]+1)%4;
 assert.throws(()=>derive({input:changed}));
 const moved=f.source.replace('WorldData:\n','.scope Decoy\nWorldData: .byte $AA\n.endscope\nWorldData:\n');
 assert.throws(()=>derive({source:moved}),'Actual altered source still fails canonical-source guard');
});

test('mapping does not mutate any source, program, metadata or input',()=>{
 const before={input:JSON.stringify(f.input),source:f.source,debugText:f.debugText,program:hash(f.program)};derive();
 assert.equal(JSON.stringify(f.input),before.input);assert.equal(f.source,before.source);assert.equal(f.debugText,before.debugText);assert.equal(hash(f.program),before.program);
});

for(const index of [-1,192,0.5,NaN,Infinity,'34',null,undefined,-0])test('reject invalid cellIndex '+String(index)+(Object.is(index,-0)?' negative-zero':''),()=>assert.throws(()=>derive({cellIndex:index})));
for(const [name,mutate]of [
 ['missing WorldData',s=>s.replace('name="WorldData"','name="WorldDatum"')],
 ['missing RAM world',s=>s.replace('name="world"','name="not_world"')],
 ['unknown version',s=>s.replace('version\tmajor=2,minor=0','version\tmajor=3,minor=0')],
 ['NUL byte',s=>s+'\0'],
 ['128KiB bound',s=>s+' '.repeat(131073)],
 ['record count bound',s=>s+'\n'.repeat(4100)],
 ['unterminated quote',s=>s.replace('name="WorldData"','name="WorldData')],
 ['duplicate target symbol',s=>s.trimEnd()+'\n'+setField(recordLine(s,'sym','WorldData'),'id','999')],
 ['duplicate symbol ID',s=>s.trimEnd()+'\n'+recordLine(s,'sym','WorldData')],
 ['duplicate segment ID',s=>s.trimEnd()+'\n'+recordLine(s,'seg','RODATA')],
 ['duplicate target line ID',s=>s.trimEnd()+'\n'+definition('WorldData')],
 ['duplicate target fields',s=>s.replace('name="WorldData"','name="WorldData",name="WorldData"')],
 ['dangerous property key',s=>s.replace('name="WorldData"','name="WorldData",__proto__=pollution')],
 ])test('reject malformed debug: '+name,()=>{const debugText=mutate(f.debugText);assert.notEqual(debugText,f.debugText);assert.throws(()=>derive({debugText}));});

for(const [name,kind,target,key,value]of [
 ['equate rather than label','sym','WorldData','type','equ'],
 ['non-global WorldData','sym','WorldData','scope','1'],
 ['wrong symbol segment','sym','WorldData','seg','2'],
 ['negative symbol address','sym','WorldData','val','-1'],
 ['negative-zero symbol address','sym','WorldData','val','-0'],
 ['signed symbol address','sym','WorldData','val','+33312'],
 ['fractional symbol address','sym','WorldData','val','33312.5'],
 ['nonfinite symbol address','sym','WorldData','val','NaN'],
 ['overflow symbol address','sym','WorldData','val','9007199254740992'],
 ['multiple symbol definitions','sym','WorldData','def','225+257'],
 ['wrong output name','seg','RODATA','oname','"wrong.nes"'],
 ['writable ROM segment','seg','RODATA','type','rw'],
 ['wrong output offset','seg','RODATA','ooffs','505'],
 ['negative offset','seg','RODATA','ooffs','-1'],
 ['short declared table segment','seg','RODATA','size','0x00F7'],
 ['wrong RAM size','sym','world','size','191'],
 ['RAM outside BSS','sym','world','val','0x800'],
 ['read-only BSS','seg','BSS','type','ro'],
 ])test('reject linkage metadata: '+name,()=>assert.throws(()=>derive({debugText:change(kind,target,line=>setField(line,key,value))})));

test('reject missing or wrong source definition and row span provenance',()=>{
 const label=definition('WorldData');assert.throws(()=>derive({debugText:mutateRecord(f.debugText,label,line=>setField(line,'line',String(Number(field(line,'line'))-1)))}));
 const row=rowRecord();assert.ok(row);const span=recordById(f.debugText,'span',Number(field(row,'span')));
 for(const [key,value]of [['seg','0'],['start',String(Number(field(span,'start'))+1)],['size','15']])assert.throws(()=>derive({debugText:mutateRecord(f.debugText,span,line=>setField(line,key,value))}));
 assert.throws(()=>derive({debugText:mutateRecord(f.debugText,row,line=>setField(line,'span',field(line,'span')+'+999'))}));
 assert.throws(()=>derive({debugText:f.debugText.replace(row+'\n','')}));
 assert.throws(()=>derive({debugText:f.debugText.trimEnd()+'\n'+span}));
 const ramDef=definition('world'),ramSpan=recordById(f.debugText,'span',Number(field(ramDef,'span')));
 assert.throws(()=>derive({debugText:mutateRecord(f.debugText,ramSpan,line=>setField(line,'size','191'))}));
});

test('strict field tokenizer handles quoted comma, escaped quote and backslash in irrelevant symbol name',()=>{
 const old=recordLine(f.debugText,'sym','CPU_NONE'),newName='"CPU_NONE,quoted\\"and\\\\slash"';
 const debugText=mutateRecord(f.debugText,old,line=>setField(line,'name',newName));
 assert.equal(derive({debugText}).romOffset,derive().romOffset);
});

test('reject invalid iNES header, vectors, size, byte-array type and any full-table mismatch',()=>{
 for(const [offset,value]of [[0,0],[4,1],[5,2],[6,4],[7,8],[8,1],[32778,0],[32779,0]]){
  const program=f.program.slice();program[offset]=value;if(program[offset]===f.program[offset])continue;assert.throws(()=>derive({program}),'Invalid cartridge byte '+offset);
 }
 assert.throws(()=>derive({program:f.program.slice(0,-1)}));assert.throws(()=>derive({program:Array.from(f.program)}));
 const program=f.program.slice();program[derive().tableRomOffset+191]^=1;assert.throws(()=>derive({program}),'Validate unselected final table byte too');
});

test('a scope with a parent is not the global root even when named empty and numbered0',()=>{
 const scope=recordById(f.debugText,'scope',0);
 assert.throws(()=>derive({debugText:mutateRecord(f.debugText,scope,line=>line+',parent=1')}));
});

test('RAM BSS cannot carry a file offset without a file-backed output',()=>{
 assert.throws(()=>derive({debugText:change('seg','BSS',line=>line+',ooffs=0')}));
});

for(const name of ['WorldData','world'])test('duplicate source definition records are ambiguous for '+name,()=>{
 const def=definition(name),debugText=f.debugText.trimEnd()+'\n'+setField(def,'id','999');
 assert.throws(()=>derive({debugText}));
});

for(const name of ['input','source','program','debugText','cellIndex'])test('root argument '+name+' accessor is rejected without execution',()=>{
 const request=args();let reads=0;Object.defineProperty(request,name,{get(){reads++;return args()[name];},enumerable:true,configurable:true});
 assert.throws(()=>deriveWorldCellLinkage(request));assert.equal(reads,0);
});
for(const name of ['input','source','program','debugText','cellIndex'])test('root argument '+name+' must be enumerable own data',()=>{
 const request=args();Object.defineProperty(request,name,{value:request[name],enumerable:false,configurable:true});assert.throws(()=>deriveWorldCellLinkage(request));
});

test('reject root argument arrays, null prototypes, custom prototypes, extra keys and inherited fields',()=>{
 const roots=[Object.assign([],args()),Object.assign(Object.create(null),args()),Object.assign(Object.create({marker:1}),args()),{...args(),extra:1},{...args(),[Symbol('extra')]:1}];
 const inherited=Object.create({source:f.source});for(const [key,value]of Object.entries(args()))if(key!=='source')inherited[key]=value;roots.push(inherited);
 for(const root of roots)assert.throws(()=>deriveWorldCellLinkage(root));
});

test('program must be an unadorned ordinary Uint8Array, not Buffer or subclass',()=>{
 class Derived extends Uint8Array{}
 for(const program of [Buffer.from(f.program),new Derived(f.program)])assert.throws(()=>derive({program}));
 for(const key of ['extra',Symbol('extra')]){const program=f.program.slice();program[key]=1;assert.throws(()=>derive({program}));}
 const hidden=f.program.slice();Object.defineProperty(hidden,'extra',{value:1,enumerable:false});assert.throws(()=>derive({program:hidden}));
 if(typeof SharedArrayBuffer!=='undefined'){const program=new Uint8Array(new SharedArrayBuffer(f.program.length));program.set(f.program);assert.throws(()=>derive({program}));}
});

for(const key of ['buffer','length','subarray'])test('reject overridden typed-array '+key+' getter before executing it',()=>{
 const program=f.program.slice();let calls=0;
 Object.defineProperty(program,key,{get(){calls++;return key==='buffer'?f.program.buffer:key==='length'?f.program.length:Uint8Array.prototype.subarray;},configurable:true});
 assert.throws(()=>derive({program}));assert.equal(calls,0);
});
