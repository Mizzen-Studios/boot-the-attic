import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {ProtocolIDB}=createRequire(import.meta.url)('./fixtures/document-idb.cjs');
import {LEARNING_LESSONS,LEARNING_PATHS,lessonById,lessonVariant} from '../src/learning-catalog.mjs';
import {createLearningState,parseLearningProgress,saveLearningCompletion as saveCompletion,LEARNING_STORAGE_KEY,DOS_POSITION_SAMPLE_ASSET,lessonSampleKey,sampleEventKey} from '../src/learning-state.mjs';
const authorities=new WeakMap();
const authority=storage=>{if(!authorities.has(storage))authorities.set(storage,new ProtocolIDB());return authorities.get(storage);};
const saveLearningCompletion=(storage,progress,now)=>saveCompletion(storage,progress,now,{indexedDB:authority(storage)});
const sha=value=>createHash('sha256').update(value).digest('hex');
const sample=await readFile(new URL('../src/examples/ghost-garden.asm',import.meta.url),'utf8');
// Dedicated lessons start from their own bundled example; every other DOS lesson starts from KEYPROOF.asm.
const sampleUrl=item=>new URL(item.dedicatedSample===true||item.machineId!=='dos'?'../src/examples/'+item.sample:'../src/programs/dos/KEYPROOF.asm',import.meta.url);
const sampleEvent=(item,source)=>item.dedicatedSample===true?{machineId:item.machineId,lessonId:item.id,asset:DOS_POSITION_SAMPLE_ASSET,source}:{machineId:item.machineId,source};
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

test('all 43 real sample challenges have one unambiguous edit and meaningful choices',async()=>{
 assert.equal(LEARNING_LESSONS.length,43);assert.equal(new Set(LEARNING_LESSONS.map(x=>x.id)).size,43);
 for(const item of LEARNING_LESSONS){
  const src=await readFile(sampleUrl(item),'utf8');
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

test('seven progressive courses link through every challenge; DOS has seven and the rest six',()=>{
 assert.equal(LEARNING_PATHS.length,7);
 const visited=[];
 for(const path of LEARNING_PATHS){
  assert.equal(path.lessons.length,path.machineId==='dos'?7:6);
  path.lessons.forEach((id,index)=>{const item=lessonById(id);assert.equal(item.machineId,path.machineId);assert.equal(item.courseStep,index+1);assert.equal(item.courseLength,path.lessons.length);if(index<path.lessons.length-1)assert.equal(item.next,path.lessons[index+1]);visited.push(id);});
  assert.ok(new Set(path.lessons.map(id=>lessonById(id).level)).size>=2);
 }
 assert.equal(new Set(visited).size,43);
 let id=LEARNING_LESSONS[0].id;const linked=new Set();
 while(!linked.has(id)){linked.add(id);id=lessonById(id).next;}
 assert.equal(linked.size,43);assert.equal(id,LEARNING_LESSONS[0].id);
});

test('every challenge preserves separate original, edited, inspected and learner-reported gates',async()=>{
 for(const item of LEARNING_LESSONS){
  const src=await readFile(sampleUrl(item),'utf8');
  const changed=lessonVariant(item,src),model=createLearningState();
  model.observe('sample',sampleEvent(item,src));model.select(item.id);model.predict(item.prediction.answer);
  const original=build(src,1),edited=build(changed,2,item.requiresWorkspace?workspaceEvidence(changed):{});
  const current={machineId:item.machineId,source:changed,build:edited,buildCurrent:true};
  for(const [epoch,b] of [[1,original],[2,edited]]){model.observe('started',{machineId:item.machineId,build:b,epoch});model.observe('frame',{machineId:item.machineId,build:b,epoch});}
  assert.equal(model.snapshot(current).step,5,item.id);assert.equal(model.snapshot(current).complete,false,item.id);
  model.inspect(current);assert.equal(model.snapshot(current).complete,false,item.id);
  model.reflect({observed:true,answer:item.answer},current);assert.equal(model.snapshot(current).complete,true,item.id);
  assert.equal(model.snapshot({...current,buildCurrent:false}).complete,false,item.id);
 }
});

test('all 43 explicit completions round-trip and the prior eight records remain readable',async()=>{
 let raw=null;const storage={getItem:()=>raw,setItem:(key,value)=>{raw=value;}};
 for(const item of LEARNING_LESSONS){
  await saveLearningCompletion(storage,{complete:true,lesson:item,edited:{sourceSha256:sha(item.id+'source'),binarySha256:sha(item.id+'native')}},new Date('2026-11-07T12:00:00.000Z'));
 }
 const encoded=JSON.stringify(authority(storage).document(LEARNING_STORAGE_KEY).value),saved=parseLearningProgress(encoded);assert.equal(saved.records.length,43);assert.ok(encoded.length<20000);assert.equal(raw,null);
 assert.equal(parseLearningProgress(JSON.stringify({...saved,records:saved.records.slice(0,8)})).records.length,8);
 assert.throws(()=>parseLearningProgress(JSON.stringify({...saved,records:[...saved.records,saved.records[0]]})),/format/);
});

// ---- Dedicated sample: dos-position (its own bundled example, never the DOS default KEYPROOF.asm) ----
const dosMove=await readFile(new URL('../src/examples/dos-move.asm',import.meta.url),'utf8');
const keyproof=await readFile(new URL('../src/programs/dos/KEYPROOF.asm',import.meta.url),'utf8');
const dosLesson=lessonById('dos-position'),dosVariant=lessonVariant(dosLesson,dosMove);
const bannerLesson=lessonById('dos-banner'),bannerVariant=lessonVariant(bannerLesson,keyproof);
const dosEvent=(extra={})=>({machineId:'dos',lessonId:'dos-position',asset:DOS_POSITION_SAMPLE_ASSET,source:dosMove,...extra});
const dosState=(source,b,extra={})=>({source,build:b,machineId:'dos',buildCurrent:true,...extra});
const runDos=(model,b,epoch)=>{model.observe('started',{machineId:'dos',build:b,epoch});model.observe('frame',{machineId:'dos',build:b,epoch});};
function dosJourney(){
 const model=createLearningState();model.observe('sample',dosEvent());model.select('dos-position');
 const original=build(dosMove,1),edited=build(dosVariant,2);
 return {model,original,edited,current:dosState(dosVariant,edited)};
}

test('dos-position completes from the actual bundled dos-move.asm and its one-line edit',()=>{
 assert.ok(dosMove.includes('START_X equ 20')&&!dosMove.includes('START_X equ 36'));
 assert.ok(dosVariant&&dosVariant.includes('START_X equ 36')&&!dosVariant.includes('START_X equ 20'));
 assert.equal(dosVariant.split('\n').length,dosMove.split('\n').length);
 const e=dosJourney(),{model}=e;
 assert.equal(model.snapshot(dosState(dosMove,e.original)).step,1);
 model.predict(dosLesson.prediction.answer);assert.equal(model.snapshot(dosState(dosMove,e.original)).step,2);
 runDos(model,e.original,1);assert.equal(model.snapshot(dosState(dosMove,e.original)).step,3);
 assert.equal(model.snapshot(dosState(dosVariant,e.original)).step,4,'edited source needs its own build');
 runDos(model,e.edited,2);assert.equal(model.snapshot(e.current).step,5);
 model.inspect(e.current);model.reflect({observed:true,answer:dosLesson.answer},e.current);
 const done=model.snapshot(e.current);assert.equal(done.complete,true);assert.equal(done.step,6);
 // A different edit of the same sample is not the lesson's edit.
 const other=dosMove.replace('START_X equ 20','START_X equ 37'),otherBuild=build(other,3);
 runDos(model,otherBuild,3);const wrong=model.snapshot(dosState(other,otherBuild));assert.equal(wrong.step,3);assert.notEqual(wrong.complete,true);
});

test('a dedicated sample is isolated from the machine default sample in both directions',()=>{
 // Only the default DOS example is known: dos-position has no starting point, even if the build entry holds dos-move.asm.
 const only=createLearningState();only.observe('sample',{machineId:'dos',source:keyproof});only.select('dos-position');only.predict(0);
 const moveBuild=build(dosMove,1);runDos(only,moveBuild,1);
 const none=only.snapshot(dosState(dosMove,moveBuild));assert.equal(none.step,0);assert.equal(none.expected,null);assert.equal(none.original,null);
 // The default sample is not made the original of dos-position either.
 const keyBuild=build(keyproof,5);runDos(only,keyBuild,2);assert.equal(only.snapshot(dosState(keyproof,keyBuild)).original,null);
 // An untagged event carrying dos-move.asm is a default event and never reaches the dedicated lesson.
 const untagged=createLearningState();untagged.observe('sample',{machineId:'dos',source:dosMove});untagged.select('dos-position');
 assert.equal(untagged.snapshot(dosState(dosMove,null)).step,0);assert.equal(untagged.snapshot(dosState(dosMove,null)).expected,null);
 // Both samples known: each lesson uses only its own, in either arrival order.
 for(const order of [['default','dedicated'],['dedicated','default']]){
  const model=createLearningState();
  for(const kind of order)model.observe('sample',kind==='default'?{machineId:'dos',source:keyproof}:dosEvent());
  model.select('dos-banner');
  const banner=model.snapshot(dosState(keyproof,null));assert.equal(banner.step,1,order.join());assert.equal(banner.sourceMatches,true);assert.equal(banner.expected,bannerVariant);
  assert.equal(model.snapshot(dosState(dosMove,null)).sourceMatches,false,'dos-move.asm is not the banner sample');
  model.select('dos-position');
  const move=model.snapshot(dosState(dosMove,null));assert.equal(move.step,1,order.join());assert.equal(move.sourceMatches,true);assert.equal(move.expected,dosVariant);
  assert.equal(model.snapshot(dosState(keyproof,null)).sourceMatches,false,'KEYPROOF.asm is not the position sample');
  assert.equal(model.snapshot(dosState(keyproof,null)).step,0);
 }
 // The default flow keeps working exactly as before, with no dedicated event at all.
 const plain=createLearningState();plain.observe('sample',{machineId:'dos',source:keyproof});plain.select('dos-banner');plain.predict(0);
 const original=build(keyproof,1),edited=build(bannerVariant,2);runDos(plain,original,1);runDos(plain,edited,2);
 assert.equal(plain.snapshot(dosState(bannerVariant,edited)).step,5);
});

test('source evidence is keyed by machine and lesson, and survives lesson switches as a session sample',()=>{
 assert.equal(lessonSampleKey(dosLesson),'dos:dos-position');
 assert.equal(lessonSampleKey(bannerLesson),'dos');
 assert.equal(lessonSampleKey(lessonById('ghost-position')),'gameboy');
 assert.equal(sampleEventKey(dosEvent()),'dos:dos-position');
 assert.equal(sampleEventKey({machineId:'dos',source:keyproof}),'dos');
 assert.equal(sampleEventKey({machineId:'gameboy',source:sample}),'gameboy');
 assert.deepEqual(LEARNING_LESSONS.filter(item=>item.dedicatedSample===true).map(item=>item.id),['dos-position']);
 const e=dosJourney();e.model.predict(0);runDos(e.model,e.original,1);runDos(e.model,e.edited,2);assert.equal(e.model.snapshot(e.current).step,5);
 // Another lesson's evidence is cleared on a switch. The session sample is kept, so returning starts clean at step 1.
 e.model.select('dos-banner');e.model.select('dos-position');
 const back=e.model.snapshot(dosState(dosMove,null));assert.equal(back.original,null);assert.equal(back.edited,null);assert.equal(back.step,1);
 // A Game Boy sample event for the default key does not disturb the dedicated sample.
 e.model.observe('sample',{machineId:'gameboy',source:sample});assert.equal(e.model.snapshot(dosState(dosMove,null)).step,1);
});

test('strict binding: only the exact dos-position target, asset and unedited source are trusted',()=>{
 const doubled=dosMove+dosMove,bad={
  assetAbsolute:dosEvent({asset:'/examples/dos-move.asm'}),assetOtherExample:dosEvent({asset:'./examples/KEYPROOF.asm'}),
  assetDefaultDos:dosEvent({asset:'./programs/dos/KEYPROOF.asm'}),assetTraversal:dosEvent({asset:'./examples/../examples/dos-move.asm'}),assetMissing:dosEvent({asset:undefined}),
  lessonMissing:dosEvent({lessonId:undefined}),lessonOtherDos:dosEvent({lessonId:'dos-banner'}),lessonUnknown:dosEvent({lessonId:'dos-unknown'}),
  lessonProto:dosEvent({lessonId:'__proto__'}),lessonConstructor:dosEvent({lessonId:'constructor'}),
  machineWrong:dosEvent({machineId:'nes'}),machineMissing:dosEvent({machineId:undefined}),
  untaggedDedicatedKey:{machineId:'dos:dos-position',source:dosMove},
  otherLessonTagged:{machineId:'gameboy',lessonId:'ghost-position',asset:DOS_POSITION_SAMPLE_ASSET,source:sample},
  alreadyEdited:dosEvent({source:dosVariant}),unrelated:dosEvent({source:'unrelated source'}),duplicated:dosEvent({source:doubled}),
  keyproofSource:dosEvent({source:keyproof}),sourceMissing:dosEvent({source:undefined}),sourceNumber:dosEvent({source:42}),
 };
 for(const [name,event] of Object.entries(bad)){
  const model=createLearningState();
  model.observe('sample',{machineId:'dos',source:keyproof});
  model.observe('sample',event);
  model.select('dos-position');model.predict(0);
  const move=build(dosMove,1);runDos(model,move,1);
  const refused=model.snapshot(dosState(dosMove,move));
  assert.equal(refused.step,0,name);assert.equal(refused.expected,null,name);assert.equal(refused.original,null,name);assert.equal(refused.sourceMatches,false,name);
  // The machine's default example is untouched by a refused dedicated event.
  model.select('dos-banner');assert.equal(model.snapshot(dosState(keyproof,null)).step,1,name);
 }
 // A refused event never replaces an already trusted sample.
 const e=dosJourney();e.model.observe('sample',dosEvent({asset:'./examples/other.asm',source:'different'}));
 assert.equal(e.model.snapshot(dosState(dosMove,null)).step,1);
 // A source whose starting line is gone cannot silently become the trusted start.
 const replaced=createLearningState();replaced.observe('sample',dosEvent());replaced.observe('sample',dosEvent({source:dosVariant}));replaced.select('dos-position');
 assert.equal(replaced.snapshot(dosState(dosMove,null)).step,1);
});

test('dos-position needs its own sample and ignores the build entry for starting evidence',()=>{
 // Even with the trusted sample, a build of the default DOS example cannot become the dos-position original.
 const e=dosJourney();e.model.predict(0);
 const keyBuild=build(keyproof,7);runDos(e.model,keyBuild,1);
 assert.equal(e.model.snapshot(dosState(keyproof,keyBuild)).original,null);
 assert.equal(e.model.snapshot(dosState(dosMove,e.original)).step,2);
 // An edited run made before the original has run does not count.
 runDos(e.model,e.edited,2);assert.equal(e.model.snapshot(dosState(dosMove,e.original)).step,2);
 runDos(e.model,e.original,3);assert.equal(e.model.snapshot(e.current).step,4);
 runDos(e.model,e.edited,4);assert.equal(e.model.snapshot(e.current).step,5);
});

test('the fixed dedicated asset path resolves to the bundled file and matches room.js',async()=>{
 const roomUrl=new URL('../src/room.js',import.meta.url),room=await readFile(roomUrl,'utf8');
 assert.ok(room.includes(`ROOM_DOS_POSITION_SAMPLE='${DOS_POSITION_SAMPLE_ASSET}'`),'room.js fetches the same fixed path the model trusts');
 assert.equal(new URL(DOS_POSITION_SAMPLE_ASSET,roomUrl).href,new URL('../src/examples/dos-move.asm',import.meta.url).href);
 assert.equal(dosLesson.sample,'dos-move.asm');assert.equal(dosLesson.dedicatedSample,true);
 // The fetched bytes are the bytes this test asserts on, and still hold the lesson's single starting line.
 assert.equal(dosMove.split(dosLesson.from).length,2);assert.ok(!dosMove.includes(dosLesson.to));
});
