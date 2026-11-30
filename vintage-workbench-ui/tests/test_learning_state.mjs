import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {ProtocolIDB}=createRequire(import.meta.url)('./fixtures/document-idb.cjs');
import {LEARNING_LESSONS,LEARNING_PATHS,lessonById,lessonVariant} from '../src/learning-catalog.mjs';
import {createLearningState,parseLearningProgress,saveLearningCompletion as saveCompletion,LEARNING_STORAGE_KEY} from '../src/learning-state.mjs';
const authorities=new WeakMap();
const authority=storage=>{if(!authorities.has(storage))authorities.set(storage,new ProtocolIDB());return authorities.get(storage);};
const saveLearningCompletion=(storage,progress,now)=>saveCompletion(storage,progress,now,{indexedDB:authority(storage)});
const sha=value=>createHash('sha256').update(value).digest('hex');
const sample=await readFile(new URL('../src/examples/ghost-garden.asm',import.meta.url),'utf8');
const lesson=lessonById('ghost-position'),variant=lessonVariant(lesson,sample);
const build=(source,value=1,extra={})=>({source,kind:'compiled',sourceSha256:sha(source),binarySha256:sha(String(value)),program:new Uint8Array([value]),workspaceIdentity:source,dependencies:[{id:'main',path:'GARDEN.ASM'}],...extra});
const workspaceEvidence=source=>({entryFileId:'main',dependencies:[{id:'main',path:'GARDEN.ASM'},{id:'config',path:'config.inc'}],lineMap:source.split('\n').map((line,index)=>({fileId:line.startsWith('DEF START_X')?'config':'main',path:line.startsWith('DEF START_X')?'config.inc':'GARDEN.ASM',line:index+1}))});
const state=(source,build,extra={})=>({source,build,machineId:'gameboy',buildCurrent:true,...extra});
function journey(id='ghost-position'){
 const model=createLearningState();model.observe('sample',{machineId:'gameboy',source:sample});model.select(id);
 const original=build(sample),edited=build(variant,2,id==='gameboy-files'?workspaceEvidence(variant):{});
 const run=(b,epoch=1,machineId='gameboy')=>{model.observe('started',{machineId,build:b,epoch});model.observe('frame',{machineId,build:b,epoch});};
 return {model,original,edited,run,current:state(variant,edited)};
}
function completed(){const e=journey();e.model.predict(0);e.run(e.original);e.run(e.edited,2);e.model.inspect(e.current);e.model.reflect({observed:true,answer:1},e.current);return e;}

test('all 42 real sample challenges have one unambiguous edit and meaningful choices',async()=>{
 assert.equal(LEARNING_LESSONS.length,42);assert.equal(new Set(LEARNING_LESSONS.map(x=>x.id)).size,42);
 for(const item of LEARNING_LESSONS){
  const src=await readFile(new URL(item.machineId==='dos'?'../src/programs/dos/KEYPROOF.asm':'../src/examples/'+item.sample,import.meta.url),'utf8');
  const changed=lessonVariant(item,src);assert.ok(changed&&changed!==src,item.id);assert.ok(item.prediction.choices[item.prediction.answer]);assert.ok(item.choices[item.answer]);assert.ok(lessonById(item.next));
  assert.equal(lessonVariant(item,'unrelated source'),null);assert.equal(lessonVariant(item,src+src),null);
 }
});
test('opening requires a prediction and same-run start plus frame, never clicks or compile alone',()=>{
 const e=journey();assert.equal(e.model.snapshot(state(sample,e.original)).step,1);
 e.run(e.original);assert.equal(e.model.snapshot(state(sample,e.original)).step,1);
 e.model.predict(0);assert.equal(e.model.snapshot(state(sample,e.original)).step,2);
 e.model.observe('frame',{machineId:'gameboy',build:e.original,epoch:2});e.model.observe('started',{machineId:'gameboy',build:e.original,epoch:3});assert.equal(e.model.snapshot(state(sample,e.original)).step,2);
 e.model.observe('started',{machineId:'gameboy',build:e.original,epoch:2});assert.equal(e.model.snapshot(state(sample,e.original)).step,3);
});
test('wrong machine, imported output, missing digests and mixed build objects cannot pass',()=>{
 const e=journey();e.model.predict(0);
 e.run(e.original,1,'nes');e.run({...e.original,kind:'imported'},2);e.run({...e.original,binarySha256:''},3);
 e.model.observe('started',{machineId:'gameboy',build:e.original,epoch:4});e.model.observe('frame',{machineId:'gameboy',build:{...e.original},epoch:4});
 assert.equal(e.model.snapshot(state(sample,e.original)).step,2);
});
test('exact changed input, changed native bytes and current dependencies are all required',()=>{
 const e=journey();e.model.predict(0);e.run(e.original);
 e.run({...e.edited,binarySha256:e.original.binarySha256},2);assert.equal(e.model.snapshot(e.current).step,4);
 e.run({...e.edited,source:variant+'; extra'},3);assert.equal(e.model.snapshot(e.current).step,4);
 e.run(e.edited,4);assert.equal(e.model.snapshot(e.current).step,5);assert.equal(e.model.snapshot({...e.current,buildCurrent:false}).step,4);
 assert.equal(e.model.snapshot({...e.current,source:variant+'; experiment'}).step,3);
 e.model.inspect({...e.current,buildCurrent:false});assert.equal(e.model.snapshot(e.current).inspected,false);
});
test('visual observation is explicit learner report; correct explanation and evidence inspection are separate',()=>{
 const e=journey();e.model.predict(2);e.run(e.original);e.run(e.edited,2);
 e.model.reflect({observed:true,answer:1},e.current);assert.equal(e.model.snapshot(e.current).step,5);
 e.model.inspect(e.current);assert.equal(e.model.snapshot(e.current).complete,true,'wrong prediction is allowed when learner later explains correctly');
 e.model.reflect({observed:false,answer:1},e.current);assert.equal(e.model.snapshot(e.current).complete,false);
 e.model.reflect({observed:true,answer:0},e.current);assert.equal(e.model.snapshot(e.current).complete,false);
 assert.equal(e.model.snapshot({...e.current,machineId:'nes'}).complete,false);
});
test('multi-file challenge requires real captured dependencies, not an extra unused tab',()=>{
 const e=journey('gameboy-files');e.model.predict(1);e.run(e.original);
 e.run({...e.edited,dependencies:[{id:'main'}]},2);assert.equal(e.model.snapshot(e.current).step,4);
 e.run(e.edited,3);assert.equal(e.model.snapshot(e.current).step,5);
});
test('restart and selecting a different lesson clear live evidence; returning never resurrects a prior run',()=>{
 const e=completed();e.model.select('ghost-position');assert.equal(e.model.snapshot(e.current).complete,true);
 e.model.restart();assert.equal(e.model.snapshot(e.current).complete,false);
 e.model.select('gameboy-files');e.model.select('ghost-position');assert.equal(e.model.snapshot(e.current).original,null);
});
test('saved completion has minimal schema and never restores session verification',async()=>{
 const e=completed(),map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 const saved=await saveLearningCompletion(storage,e.model.snapshot(e.current),new Date('2026-11-06T12:00:00.000Z'));
 assert.equal(saved.records.length,1);assert.equal(Object.keys(saved.records[0]).length,5);assert.ok(!JSON.stringify(saved).includes(sample));assert.ok(!JSON.stringify(saved).includes('observed'));
 assert.equal(authority(storage).document(LEARNING_STORAGE_KEY).value.records[0].id,'ghost-position');assert.equal(map.size,0);
 const fresh=journey();assert.equal(fresh.model.snapshot(fresh.current).complete,false);
 await assert.rejects(()=>saveLearningCompletion(storage,fresh.model.snapshot(fresh.current)),/Finish/);
});
test('invalid, oversized, foreign-version and duplicate progress fail closed without overwrite',async()=>{
 const e=completed();const good=await saveLearningCompletion({getItem:()=>null,setItem(k,v){this.raw=v;},getItem(k){return this.raw??null;}},e.model.snapshot(e.current));
 for(const raw of ['', 'x'.repeat(20001),'{}',JSON.stringify({...good,version:2}),JSON.stringify({version:1,records:[good.records[0],good.records[0]]}),JSON.stringify({version:1,records:[{...good.records[0],source:'private'}]}),JSON.stringify({version:1,records:[{...good.records[0],completedAt:'2026-02-30T12:00:00.000Z'}]})]){
  assert.throws(()=>parseLearningProgress(raw));let writes=0;await assert.rejects(()=>saveLearningCompletion({getItem:()=>raw,setItem(){writes++;}},e.model.snapshot(e.current)));assert.equal(writes,0);
 }
});
test('transaction save failures never claim persistence; migration merges other lessons',async()=>{
 const e=completed(),storage={getItem:()=>null};authority(storage).failure={stage:'commit',name:'QuotaExceededError'};await assert.rejects(()=>saveLearningCompletion(storage,e.model.snapshot(e.current)),/full/);assert.equal(authority(storage).document(LEARNING_STORAGE_KEY),undefined);
 const raw=JSON.stringify({version:1,records:[{id:'spectrum-attributes',revision:1,completedAt:'2026-11-06T12:00:00.000Z',sourceSha256:sha('s'),binarySha256:sha('b')}]});
 const value=await saveLearningCompletion({getItem:()=>raw},e.model.snapshot(e.current));assert.equal(value.records.length,2);
});

test('blank lines and include trailing newlines do not punish a correct source edit',()=>{
 const e=journey('gameboy-files');e.model.predict(1);e.run(e.original);
 const expanded=variant.replace('DEF START_X           EQU 96','\nDEF START_X           EQU 96')+'\n';
 const edited=build(expanded,2,workspaceEvidence(expanded));e.run(edited,2);
 const current=state(expanded,edited);assert.equal(e.model.snapshot(current).step,5);
 e.model.inspect(current);e.model.reflect({observed:true,answer:2},current);assert.equal(e.model.snapshot(current).complete,true);
});

test('identical bytes from a collapsed single-file build cannot reuse a two-file completion',()=>{
 const e=journey('gameboy-files');e.model.predict(1);e.run(e.original);e.run(e.edited,2);e.model.inspect(e.current);e.model.reflect({observed:true,answer:2},e.current);assert.equal(e.model.snapshot(e.current).complete,true);
 const collapsed={...e.edited,dependencies:[{id:'main'}],workspaceIdentity:'single-file'};e.run(collapsed,3);
 const current=state(variant,collapsed);assert.equal(e.model.snapshot(current).step,4);assert.equal(e.model.snapshot(current).complete,false);
 e.model.inspect(current);e.model.reflect({observed:true,answer:2},current);assert.equal(e.model.snapshot(current).complete,false);
 const restored={...e.edited,workspaceIdentity:'restored-two-files'};e.run(restored,4);const restoredState=state(variant,restored);assert.equal(e.model.snapshot(restoredState).step,5);assert.equal(e.model.snapshot(restoredState).observed,false);assert.equal(e.model.snapshot(restoredState).inspected,false);
});
test('a new same-byte build needs its own accepted start and frame; reflection is reset',()=>{
 const e=completed(),next={...e.edited};const current=state(variant,next);assert.equal(e.model.snapshot(current).step,4);
 e.model.observe('started',{machineId:'gameboy',build:next,epoch:3});assert.equal(e.model.snapshot(current).step,4);e.model.observe('frame',{machineId:'gameboy',build:next,epoch:3});assert.equal(e.model.snapshot(current).step,5);assert.equal(e.model.snapshot(current).observed,false);
});

test('an empty included file cannot satisfy moving the constant out of the entry',()=>{
 const e=journey('gameboy-files');e.model.predict(1);e.run(e.original);
 const untouched={...e.edited,lineMap:e.edited.lineMap.map(item=>({...item,fileId:'main',path:'GARDEN.ASM'}))};e.run(untouched,2);assert.equal(e.model.snapshot(state(variant,untouched)).step,4);
 const missingMap={...e.edited,lineMap:undefined};e.run(missingMap,3);assert.equal(e.model.snapshot(state(variant,missingMap)).step,4);
 e.run(e.edited,4);assert.equal(e.model.snapshot(e.current).step,5);
});

test('ghost-position accepts a reformatted START_X directive; wrong, duplicate and unrelated edits fail; gameboy-files stays strict',()=>{
 const line=/^[^\n]*DEF START_X[^\n]*$/m,format=(source,text='\tDEF START_X\tEQU   96 ; my note')=>source.replace(line,text);
 const formatted=format(variant);assert.notEqual(formatted,variant);assert.ok(formatted.includes('\tDEF START_X\tEQU   96 ; my note\n')||formatted.endsWith('; my note'));
 const e=journey();e.model.predict(0);e.run(e.original);
 const good=build(formatted,2);e.run(good,2);const goodState=state(formatted,good);
 assert.equal(e.model.snapshot(goodState).step,5);assert.equal(e.model.snapshot({...goodState,buildCurrent:false}).step,4);
 const commentLine=variant.split('\n').find(text=>text.includes(';')&&!text.includes('START_X'));assert.ok(commentLine);
 const bad={
  wrongValue:format(variant,'\tDEF START_X\tEQU   95 ; my note'),
  duplicate:formatted+'\n\tDEF START_X\tEQU   96 ; my note\n',
  unrelated:formatted+'\nDEF UNRELATED_CHANGE EQU 1\n',
  otherComment:formatted.replace(commentLine,commentLine.slice(0,commentLine.indexOf(';'))+'; changed comment')
 };
 let epoch=3;
 for(const [name,source] of Object.entries(bad)){
  const b=build(source,2);e.run(b,epoch++);const snapshot=e.model.snapshot(state(source,b));
  assert.equal(snapshot.step,3,name);assert.notEqual(snapshot.complete,true,name);assert.match(String(snapshot.editIssue),/START_X/,name);
 }
 const files=journey('gameboy-files');files.model.predict(1);files.run(files.original);
 const filesBuild=build(formatted,2,workspaceEvidence(formatted));files.run(filesBuild,2);
 assert.equal(files.model.snapshot(state(formatted,filesBuild)).step,3);
});

test('seven progressive courses contain exactly six unique challenges and link through every course',()=>{
 assert.equal(LEARNING_PATHS.length,7);
 const visited=[];
 for(const path of LEARNING_PATHS){
  assert.equal(path.lessons.length,6);
  path.lessons.forEach((id,index)=>{const item=lessonById(id);assert.equal(item.machineId,path.machineId);assert.equal(item.courseStep,index+1);assert.equal(item.courseLength,6);if(index<5)assert.equal(item.next,path.lessons[index+1]);visited.push(id);});
  assert.ok(new Set(path.lessons.map(id=>lessonById(id).level)).size>=2);
 }
 assert.equal(new Set(visited).size,42);
 let id=LEARNING_LESSONS[0].id;const linked=new Set();
 while(!linked.has(id)){linked.add(id);id=lessonById(id).next;}
 assert.equal(linked.size,42);assert.equal(id,LEARNING_LESSONS[0].id);
});

test('every challenge preserves separate original, edited, inspected and learner-reported gates',async()=>{
 for(const item of LEARNING_LESSONS){
  const src=await readFile(new URL(item.machineId==='dos'?'../src/programs/dos/KEYPROOF.asm':'../src/examples/'+item.sample,import.meta.url),'utf8');
  const changed=lessonVariant(item,src),model=createLearningState();
  model.observe('sample',{machineId:item.machineId,source:src});model.select(item.id);model.predict(item.prediction.answer);
  const original=build(src,1),edited=build(changed,2,item.requiresWorkspace?workspaceEvidence(changed):{});
  const current={machineId:item.machineId,source:changed,build:edited,buildCurrent:true};
  for(const [epoch,b] of [[1,original],[2,edited]]){model.observe('started',{machineId:item.machineId,build:b,epoch});model.observe('frame',{machineId:item.machineId,build:b,epoch});}
  assert.equal(model.snapshot(current).step,5,item.id);assert.equal(model.snapshot(current).complete,false,item.id);
  model.inspect(current);assert.equal(model.snapshot(current).complete,false,item.id);
  model.reflect({observed:true,answer:item.answer},current);assert.equal(model.snapshot(current).complete,true,item.id);
  assert.equal(model.snapshot({...current,buildCurrent:false}).complete,false,item.id);
 }
});

test('all 42 explicit completions round-trip and the prior eight records remain readable',async()=>{
 let raw=null;const storage={getItem:()=>raw,setItem:(key,value)=>{raw=value;}};
 for(const item of LEARNING_LESSONS){
  await saveLearningCompletion(storage,{complete:true,lesson:item,edited:{sourceSha256:sha(item.id+'source'),binarySha256:sha(item.id+'native')}},new Date('2026-11-07T12:00:00.000Z'));
 }
 const encoded=JSON.stringify(authority(storage).document(LEARNING_STORAGE_KEY).value),saved=parseLearningProgress(encoded);assert.equal(saved.records.length,42);assert.ok(encoded.length<20000);assert.equal(raw,null);
 assert.equal(parseLearningProgress(JSON.stringify({...saved,records:saved.records.slice(0,8)})).records.length,8);
 assert.throws(()=>parseLearningProgress(JSON.stringify({...saved,records:[...saved.records,saved.records[0]]})),/format/);
});
