// Pure validation tests for the Atari 2600 atari2600-position measured startup feedback.
// Readings here are deterministic fixtures standing in for adapter observations. They are not output of the real
// ca65 + 6502.ts run: that genuine measurement (and any live-browser display) is separate acceptance, and these tests
// never start an emulator, worker or DOM. The fixture columns are deliberately unrelated to the source constants, so
// a passing test cannot come from reading START_X, and no measured number is hardcoded in the implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {LEARNING_LESSONS} from '../src/learning-catalog.mjs';
import {
  ATARI2600_POSITION_LESSON,atari2600StartupOwner,validAtari2600Reading,atari2600ShiftText,atari2600PositionText,atari2600Panels,
  measuredAtari2600Positions,acceptAtari2600Sample,atari2600ReadingsEnded,
  measuredNesPositions,measuredSpectrumAttributes,measuredPositions,nesPositionText,rawPositionText,
} from '../src/learning-workbench.mjs';

const read=path=>readFileSync(fileURLToPath(new URL(path,import.meta.url)),'utf8');
const has=(text,fragment)=>assert.ok(text.includes(fragment),`missing: ${fragment}`);
const lessonOf=id=>LEARNING_LESSONS.find(item=>item.id===id);
const atari=lessonOf(ATARI2600_POSITION_LESSON);
const LESSON='atari2600-position';
const FILE='lesson-atari2600-position--0123456789abcdef0123456789abcdef';
const ORIGINAL_HASH='a'.repeat(64),EDITED_HASH='b'.repeat(64),ORIGINAL_SOURCE='c'.repeat(64),EDITED_SOURCE='d'.repeat(64);
// Fields follow the adapter result plus the run identity. Original column 58, changed column 90: neither is a source constant.
const reading=(over={})=>({lessonId:LESSON,fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,x:58,frame:2,generation:5,width:160,height:192,...over});
const editedReading=(over={})=>reading({epoch:4,binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE,x:90,generation:6,...over});
const scope={lesson:atari,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,originalSourceHash:ORIGINAL_SOURCE,editedSourceHash:EDITED_SOURCE,currentEdited:true};
const none={original:null,edited:null};
const NOT_MEASURED='lantern not measured. No valid painted-frame reading arrived for this exact build.';
const MEASURED_NOTE='Measured from the lantern painted in the running Atari 2600 (native 160-pixel line), not from the source text.';

test('the lesson is the single Atari 2600 position lesson, tied to the example by text only',()=>{
  assert.equal(ATARI2600_POSITION_LESSON,'atari2600-position');
  assert.ok(atari);
  assert.equal(atari.machineId,'atari2600');
  assert.equal(atari.sample,'signal-garden.asm');
  assert.equal(atari2600StartupOwner(LESSON,FILE,3),`learning:${LESSON}:${FILE}:3`);
  assert.ok(atari2600StartupOwner(LESSON,FILE,123456).length<=120);
  const asm=read('../src/examples/signal-garden.asm');
  assert.ok(asm.includes(atari.from));
  const startX=Number(/^START_X = (\d+)/m.exec(asm)[1]);
  const toX=Number(/START_X = (\d+)/.exec(atari.to)[1]);
  // The source constant and the measured column are different things: the fixtures never equal either source value.
  for(const value of [reading().x,editedReading().x])assert.ok(value!==startX&&value!==toX);
});

test('readings need the native 160 x 192 frame, a column that fits an 8-pixel lantern, and an early frame count',()=>{
  assert.equal(validAtari2600Reading(reading()),true);
  assert.equal(validAtari2600Reading(editedReading()),true);
  assert.equal(validAtari2600Reading(reading({x:0})),true);
  assert.equal(validAtari2600Reading(reading({x:152})),true,'the last column where eight pixels still fit');
  assert.equal(validAtari2600Reading(reading({frame:1,epoch:0})),true);
  assert.equal(validAtari2600Reading(reading({frame:300})),true);
  for(const bad of [null,undefined,{},reading({x:153}),reading({x:-1}),reading({x:1.5}),reading({x:'58'}),reading({x:undefined}),
    reading({width:320}),reading({width:undefined}),reading({height:191}),reading({height:0}),
    reading({frame:0}),reading({frame:301}),reading({frame:2.5}),reading({generation:0}),reading({generation:undefined}),reading({generation:'5'}),
    reading({epoch:-1}),reading({epoch:1.5})])
    assert.equal(validAtari2600Reading(bad),false,JSON.stringify(bad));
});

test('measured text comes from the reading: not from START_X, the lesson text or a fixed shift',()=>{
  const seen=measuredAtari2600Positions({...scope,readings:{original:reading(),edited:editedReading()}});
  assert.equal(seen.original.x,58);assert.equal(seen.edited.x,90);
  const text=atari2600PositionText(seen);
  assert.equal(text,[
    'Original run: lantern left edge at native x 58',
    'Changed run: lantern left edge at native x 90',
    'X shift: right 32 px (Δx +32)',
    MEASURED_NOTE,
  ].join('\n'));
  // The catalog edit asks for a 16-pixel source change. The displayed delta is the measured one.
  assert.doesNotMatch(text,/right 16 px/);
  assert.doesNotMatch(text,/START_X|\b64\b|\b80\b/);
  // Other measurements give other deltas.
  assert.equal(atari2600ShiftText(reading({x:120}),reading({x:100})),'X shift: left 20 px (Δx -20)');
  assert.equal(atari2600ShiftText(reading({x:77}),reading({x:77})),'X shift: none (Δx 0)');
  assert.equal(atari2600ShiftText(reading({x:0}),reading({x:152})),'X shift: right 152 px (Δx +152)');
  assert.match(atari2600PositionText({original:reading({x:12}),edited:editedReading({x:9})}),/\nX shift: left 3 px \(Δx -3\)\n/);
});

test('the implementation holds no measured column and never reads the lesson or example constants',()=>{
  const source=read('../src/learning-workbench.mjs');
  const start=source.indexOf('// ---- Guided Atari 2600 startup lantern position'),end=source.indexOf('/** Native lesson controls');
  assert.ok(start>0&&end>start);
  const code=source.slice(start,end).split('\n').filter(line=>!line.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code,/START_X|signal-garden|lesson\.(from|to|sample)\b|\b(61|77|64|80)\b/);
});

test('display text shows one run alone, both runs with the shift, or nothing',()=>{
  assert.equal(atari2600PositionText(),'');
  assert.equal(atari2600PositionText({original:null,edited:null}),'');
  const one=atari2600PositionText({original:reading()}).split('\n');
  assert.deepEqual(one,['Original run: lantern left edge at native x 58',MEASURED_NOTE]);
  assert.doesNotMatch(one.join('\n'),/shift|changed/i);
  const edited=atari2600PositionText({edited:editedReading()}).split('\n');
  assert.equal(edited[0],'Changed run: lantern left edge at native x 90');
  assert.ok(!edited.some(line=>/shift/i.test(line)),'no delta without an original reading');
  // Invalid readings are never displayed.
  assert.equal(atari2600PositionText({original:reading({x:300}),edited:editedReading({width:0})}),'');
});

test('a completed run with no valid reading is shown as not measured, never as a column',()=>{
  const text=atari2600PositionText({originalRan:true});
  assert.equal(text,`Original run: ${NOT_MEASURED}`);
  assert.doesNotMatch(text,/native x|shift|Atari 2600 \(native/);
  const mixed=atari2600PositionText({original:reading(),originalRan:true,editedRan:true}).split('\n');
  assert.equal(mixed[0],'Original run: lantern left edge at native x 58');
  assert.equal(mixed[1],`Changed run: ${NOT_MEASURED}`);
  assert.ok(!mixed.some(line=>/shift/i.test(line)),'an unmeasured changed run gets no delta');
  // An invalid reading counts as no reading.
  assert.equal(atari2600PositionText({original:reading({frame:0}),originalRan:true}),`Original run: ${NOT_MEASURED}`);
  assert.equal(atari2600PositionText({original:reading(),edited:editedReading({x:999}),originalRan:true,editedRan:true}).includes('shift'),false);
  // Nothing ran: nothing is claimed.
  assert.equal(atari2600PositionText({originalRan:false,editedRan:false}),'');
});

test('layout gates: the Rebuild ancestor is shown exactly when its result has text, in Run and Rebuild',()=>{
  const hiddenAll=atari2600Panels();
  assert.deepEqual([hiddenAll.run.hidden,hiddenAll.rebuild.hidden,hiddenAll.startup.hidden],[true,true,true]);
  const original=atari2600Panels({original:reading()});
  assert.equal(original.run.hidden,false);assert.equal(original.rebuild.hidden,false);
  assert.equal(original.startup.hidden,false,'#learningStartup4 must be visible, not only its details child');
  assert.ok(!/shift/i.test(original.rebuild.text));
  const both=atari2600Panels({original:reading(),edited:editedReading(),originalRan:true,editedRan:true});
  assert.equal(both.startup.hidden,false);
  assert.match(both.rebuild.text,/X shift: right 32 px \(Δx \+32\)/);
  // The Run box describes the original run only: it never shows the changed run or the delta.
  assert.doesNotMatch(both.run.text,/Changed run|shift/);
  assert.match(both.run.text,/^Original run: lantern left edge at native x 58/);
  // A reported "not measured" run is still a visible result.
  const unmeasured=atari2600Panels({originalRan:true});
  assert.equal(unmeasured.run.text,`Original run: ${NOT_MEASURED}`);
  assert.equal(unmeasured.startup.hidden,false);
  // A changed reading alone: Run stays hidden, Rebuild and its ancestor show it, and no delta appears.
  const onlyEdited=atari2600Panels({edited:editedReading()});
  assert.equal(onlyEdited.run.hidden,true);
  assert.equal(onlyEdited.startup.hidden,false);
  assert.doesNotMatch(onlyEdited.rebuild.text,/shift/);
  // Invariant over every combination: the ancestor and the Rebuild box follow the Rebuild text.
  for(const o of [null,reading(),reading({x:900})])for(const e of [null,editedReading(),editedReading({frame:0})])for(const oRan of [false,true])for(const eRan of [false,true]){
    const panels=atari2600Panels({original:o,edited:e,originalRan:oRan,editedRan:eRan});
    assert.equal(panels.startup.hidden,!panels.rebuild.text);
    assert.equal(panels.rebuild.hidden,!panels.rebuild.text);
    assert.equal(panels.run.hidden,!panels.run.text);
    // A delta needs two valid readings.
    assert.equal(/shift/i.test(panels.rebuild.text),validAtari2600Reading(o)&&validAtari2600Reading(e));
  }
});

test('true machine and lesson: only atari2600-position on the Atari 2600 accepts readings',()=>{
  const readings={original:reading(),edited:editedReading()};
  const accepted=LEARNING_LESSONS.filter(item=>{const seen=measuredAtari2600Positions({...scope,lesson:item,readings});return seen.original||seen.edited;}).map(item=>item.id);
  assert.deepEqual(accepted,[LESSON]);
  // Sibling Atari 2600 lessons never borrow the reading.
  for(const id of ['atari2600-colour','atari2600-height','atari2600-playfield','atari2600-bitmap'])
    if(lessonOf(id))assert.deepEqual(measuredAtari2600Positions({...scope,lesson:lessonOf(id),readings}),none,id);
  assert.deepEqual(measuredAtari2600Positions({...scope,lesson:{...atari,machineId:'atari'},readings}),none);
  assert.deepEqual(measuredAtari2600Positions({...scope,lesson:{...atari,machineId:'nes'},readings}),none);
  assert.deepEqual(measuredAtari2600Positions({...scope,lesson:{...atari,id:'atari2600-other'},readings}),none);
  assert.deepEqual(measuredAtari2600Positions({...scope,lesson:null,readings}),none);
  assert.deepEqual(measuredAtari2600Positions({...scope,wrongMachine:true,readings}),none);
});

test('original and changed truth: each reading needs its own file, bytes, source digest and edit currency',()=>{
  const original=reading(),edited=editedReading();
  const call=over=>measuredAtari2600Positions({...scope,readings:{original,edited},...over});
  assert.deepEqual([!!call().original,!!call().edited],[true,true]);
  // The edit changed again after the run: the changed reading goes, the original stays.
  assert.deepEqual([!!call({currentEdited:false}).original,!!call({currentEdited:false}).edited],[true,false]);
  // Rebuilt bytes or a different source digest: the old readings no longer apply.
  assert.deepEqual([!!call({originalHash:'e'.repeat(64)}).original,!!call({originalHash:'e'.repeat(64)}).edited],[false,true]);
  assert.equal(call({originalSourceHash:'e'.repeat(64)}).original,null);
  assert.equal(call({editedHash:'e'.repeat(64)}).edited,null);
  assert.equal(call({editedSourceHash:'e'.repeat(64)}).edited,null);
  // The changed run must always prove its source digest. The original may lack a recorded one.
  assert.equal(call({editedSourceHash:undefined}).edited,null);
  assert.ok(call({originalSourceHash:undefined}).original);
  assert.equal(call({readings:{original:reading({sourceSha256:''}),edited:null}}).original,null);
  // Identical bytes in both roles: no changed run exists.
  assert.equal(call({editedHash:ORIGINAL_HASH,readings:{original,edited:reading()}}).edited,null);
  // Another file or lesson never borrows a reading. Missing identity fails closed.
  assert.deepEqual(call({fileId:'lesson-atari2600-position--ffffffffffffffffffffffffffffffff'}),none);
  assert.deepEqual(call({readings:{original:reading({fileId:'other'}),edited:null}}),none);
  assert.deepEqual(call({readings:{original:reading({lessonId:'atari2600-height'}),edited:null}}),none);
  assert.deepEqual(call({fileId:''}),none);
  assert.deepEqual(call({originalHash:'',editedHash:''}),none);
  assert.deepEqual(call({readings:null}),none);
  // Roles are not interchangeable: a changed-build reading in the original slot is rejected by hash.
  assert.equal(call({readings:{original:edited,edited:null}}).original,null);
  assert.equal(call({readings:{original:null,edited:original}}).edited,null);
});

// ---- Acceptance of one resolved observation ----
const buildOf=(over={})=>({lessonId:LESSON,fileId:FILE,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,...over});
const progressOf=(over={})=>({lesson:atari,wrongMachine:false,original:{binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE},edited:{binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE},currentEdited:true,...over});
const eventOf=(build,over={})=>{
  const epoch=over.epoch??3;
  return {machineId:'atari2600',lessonId:LESSON,fileId:FILE,epoch,build,owner:atari2600StartupOwner(LESSON,FILE,epoch),x:58,frame:2,generation:5,width:160,height:192,...over};
};
const accept=(over={},eventOver={},buildOver={})=>{
  const build=buildOf(buildOver);
  return acceptAtari2600Sample({progress:progressOf(),link:{id:FILE},event:eventOf(build,eventOver),pinnedBuild:build,latestEpoch:eventOver.epoch??3,held:none,...over});
};

test('an original-run observation becomes the original reading with the exact scope recorded',()=>{
  const result=accept();
  assert.equal(result.slot,'original');
  assert.deepEqual({...result.reading},{lessonId:LESSON,fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,x:58,frame:2,generation:5,width:160,height:192});
  assert.ok(Object.isFrozen(result.reading));
  // The recorded column is whatever was observed.
  assert.equal(accept({},{x:101}).reading.x,101);
  assert.equal(accept({},{x:152}).reading.x,152);
});

test('a changed-run observation becomes the changed reading only for the current edited source',()=>{
  const edited={binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE};
  const result=accept({},{epoch:4,x:90},edited);
  assert.equal(result.slot,'edited');assert.equal(result.reading.x,90);assert.equal(result.reading.epoch,4);
  // Late source edit: the model says the edited build is no longer current, so nothing is recorded.
  assert.equal(accept({progress:progressOf({currentEdited:false})},{epoch:4},edited),null);
  // A rebuild produced other bytes or other source: neither digest matches the model.
  assert.equal(accept({progress:progressOf({edited:{binarySha256:EDITED_HASH,sourceSha256:'e'.repeat(64)}})},{epoch:4},edited),null);
  assert.equal(accept({progress:progressOf({edited:{binarySha256:'e'.repeat(64),sourceSha256:EDITED_SOURCE}})},{epoch:4},edited),null);
  // An original with a recorded different digest does not take an unrelated build.
  assert.equal(accept({progress:progressOf({original:{binarySha256:ORIGINAL_HASH,sourceSha256:'e'.repeat(64)}})}),null);
  // Identical bytes in both roles are ambiguous.
  assert.equal(accept({progress:progressOf({edited:{binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE}})}),null);
  // No evidence for the build at all.
  assert.equal(accept({progress:progressOf({original:null,edited:null})}),null);
});

test('machine, lesson, file, owner and build switches reject the observation',()=>{
  assert.equal(accept({progress:progressOf({wrongMachine:true})}),null);
  assert.equal(accept({link:null}),null);
  assert.equal(accept({link:{id:''}}),null);
  assert.equal(accept({link:{id:'lesson-atari2600-position--ffffffffffffffffffffffffffffffff'}}),null);
  assert.equal(accept({missing:true}),null);
  for(const machineId of ['nes','spectrum','atari','gameboy',undefined])assert.equal(accept({},{machineId}),null,String(machineId));
  assert.equal(accept({},{lessonId:'atari2600-height'}),null);
  assert.equal(accept({},{fileId:'other'}),null);
  assert.equal(accept({},{owner:atari2600StartupOwner(LESSON,FILE,2)}),null);
  assert.equal(accept({},{owner:atari2600StartupOwner('atari2600-height',FILE,3)}),null);
  assert.equal(accept({},{owner:undefined}),null);
  // The pinned build for that run must be the very build in the event, not an equal copy or another lesson's.
  assert.equal(accept({pinnedBuild:buildOf()}),null);
  assert.equal(accept({pinnedBuild:undefined}),null);
  assert.equal(accept({},{},{lessonId:'atari2600-height'}),null);
  assert.equal(accept({},{},{fileId:'other'}),null);
  assert.equal(accept({},{},{binarySha256:''}),null);
  assert.equal(accept({},{},{sourceSha256:undefined}),null);
  // Every other catalog lesson is refused, even with otherwise matching identity.
  for(const item of LEARNING_LESSONS.filter(value=>value.id!==LESSON)){
    const build=buildOf({lessonId:item.id});
    assert.equal(acceptAtari2600Sample({progress:progressOf({lesson:item}),link:{id:FILE},event:{...eventOf(build),lessonId:item.id,owner:atari2600StartupOwner(item.id,FILE,3)},pinnedBuild:build,held:none}),null,item.id);
  }
});

test('late or superseded runs are rejected and never replace a newer reading',()=>{
  // A newer run of this file has started: this observation belongs to an older one.
  assert.equal(accept({latestEpoch:4}),null);
  assert.ok(accept({latestEpoch:3}));
  assert.ok(accept({latestEpoch:undefined}));
  // A newer reading of the same slot stays; an older or duplicate observation cannot replace it.
  assert.equal(accept({held:{original:reading({epoch:5}),edited:null},latestEpoch:undefined}),null);
  assert.equal(accept({held:{original:reading({epoch:3}),edited:null}}),null);
  // A new run of the same bytes (later epoch) refreshes the reading.
  assert.equal(accept({held:{original:reading({epoch:2}),edited:null}}).reading.epoch,3);
  // Invalid epochs never validate.
  assert.equal(accept({},{epoch:-1,owner:atari2600StartupOwner(LESSON,FILE,-1)}),null);
  assert.equal(accept({},{epoch:1.5,owner:atari2600StartupOwner(LESSON,FILE,1.5)}),null);
  assert.equal(accept({event:null}),null);
});

test('a rejected or malformed observation leaves the run unmeasured',()=>{
  for(const bad of [{x:153},{x:-1},{x:1.5},{x:'58'},{x:undefined},{frame:0},{frame:301},{width:320},{width:undefined},{height:0},{generation:0},{generation:undefined}])
    assert.equal(accept({},bad),null,JSON.stringify(bad));
  // With no reading recorded, a finished original run says "not measured" and gives no column or delta.
  const result=accept({},{x:200});
  assert.equal(result,null);
  const seen=measuredAtari2600Positions({...scope,readings:{original:result?.reading??null,edited:null}});
  assert.deepEqual(seen,none);
  assert.equal(atari2600PositionText({...seen,originalRan:true}),`Original run: ${NOT_MEASURED}`);
  const panels=atari2600Panels({...seen,originalRan:true,editedRan:true});
  assert.equal(panels.startup.hidden,false);
  assert.doesNotMatch(panels.rebuild.text,/native x|shift/);
});

test('a stopped run clears only its own changed reading and keeps the original',()=>{
  const readings={original:reading(),edited:editedReading()};
  const identity={machineId:'atari2600',lessonId:LESSON,fileId:FILE,epoch:4};
  const ended=atari2600ReadingsEnded(readings,identity);
  assert.equal(ended.edited,null);assert.equal(ended.original,readings.original);
  for(const other of [{...identity,epoch:5},{...identity,fileId:'other'},{...identity,lessonId:'atari2600-height'},{...identity,machineId:'nes'},{...identity,machineId:'spectrum'},null,undefined])
    assert.equal(atari2600ReadingsEnded(readings,other),readings,JSON.stringify(other));
  // Ending the original run (epoch 3) does not drop the original reading.
  assert.equal(atari2600ReadingsEnded(readings,{...identity,epoch:3}),readings);
  assert.equal(atari2600ReadingsEnded({original:reading(),edited:null},identity).original.epoch,3);
});

test('session replay: original, changed run, stop, a later edit and a new rebuild never mix runs',()=>{
  let held={original:null,edited:null};
  const record=(progress,build,eventOver)=>{
    const result=acceptAtari2600Sample({progress,link:{id:FILE},event:eventOf(build,eventOver),pinnedBuild:build,latestEpoch:eventOver.epoch,held});
    if(result)held={...held,[result.slot]:result.reading};
    return result;
  };
  const show=progress=>{
    const seen=measuredAtari2600Positions({lesson:atari,fileId:FILE,originalHash:progress.original?.binarySha256,editedHash:progress.edited?.binarySha256,
      originalSourceHash:progress.original?.sourceSha256,editedSourceHash:progress.edited?.sourceSha256,currentEdited:!!progress.edited&&progress.currentEdited===true,readings:held});
    return atari2600Panels({...seen,originalRan:!!progress.original,
      editedRan:!!progress.edited&&progress.currentEdited===true&&progress.original.binarySha256!==progress.edited.binarySha256});
  };
  const originalOnly=progressOf({edited:null,currentEdited:false});
  assert.ok(record(originalOnly,buildOf(),{epoch:3,x:58}));
  let panels=show(originalOnly);
  assert.match(panels.run.text,/native x 58/);
  assert.doesNotMatch(panels.rebuild.text,/shift/);
  // Changed run: both readings, so the real shift appears.
  const both=progressOf();
  const editedBuild=buildOf({binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE});
  assert.ok(record(both,editedBuild,{epoch:4,x:90,generation:6}));
  panels=show(both);
  assert.match(panels.rebuild.text,/Changed run: lantern left edge at native x 90/);
  assert.match(panels.rebuild.text,/X shift: right 32 px \(Δx \+32\)/);
  assert.equal(panels.startup.hidden,false);
  // Stopping the changed run drops its reading. The original stays and no delta is claimed.
  const keptEdited=held.edited;
  held=atari2600ReadingsEnded(held,{machineId:'atari2600',lessonId:LESSON,fileId:FILE,epoch:4});
  panels=show(both);
  assert.match(panels.rebuild.text,/native x 58/);
  assert.match(panels.rebuild.text,new RegExp(`Changed run: ${NOT_MEASURED.replace(/\./g,'\\.')}`));
  assert.doesNotMatch(panels.rebuild.text,/shift/);
  // The learner edits again: the changed build is no longer current, so only the original is shown.
  held={...held,edited:keptEdited};
  panels=show(progressOf({currentEdited:false}));
  assert.doesNotMatch(panels.rebuild.text,/Changed run|shift/);
  assert.match(panels.rebuild.text,/native x 58/);
  // A new rebuild (other bytes and digest) must not reuse the earlier changed reading.
  const rebuilt=progressOf({edited:{binarySha256:'f'.repeat(64),sourceSha256:'9'.repeat(64)}});
  panels=show(rebuilt);
  assert.match(panels.rebuild.text,new RegExp(`Changed run: ${NOT_MEASURED.replace(/\./g,'\\.')}`));
  assert.doesNotMatch(panels.rebuild.text,/shift/);
  // Its own later observation (newer epoch) is accepted and gives its own measured shift.
  const rebuiltBuild=buildOf({binarySha256:'f'.repeat(64),sourceSha256:'9'.repeat(64)});
  assert.ok(record(rebuilt,rebuiltBuild,{epoch:6,x:40,generation:9}));
  panels=show(rebuilt);
  assert.match(panels.rebuild.text,/Changed run: lantern left edge at native x 40/);
  assert.match(panels.rebuild.text,/X shift: left 18 px \(Δx -18\)/);
  // An observation from the older changed run (epoch 4) arriving now is refused.
  assert.equal(record(rebuilt,rebuiltBuild,{epoch:4,x:77}),null);
});

test('machine scoping: Atari 2600 readings never feed other machines, and theirs never feed Atari 2600',()=>{
  const nes=lessonOf('nes-position'),spectrum=lessonOf('spectrum-attributes'),ghost=lessonOf('ghost-position');
  const readings={original:reading(),edited:editedReading()};
  assert.deepEqual(measuredNesPositions({lesson:nes,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true,positions:readings}),none);
  assert.deepEqual(measuredPositions({lesson:ghost,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true,positions:readings}),none);
  assert.deepEqual(measuredSpectrumAttributes({lesson:spectrum,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,originalSourceHash:ORIGINAL_SOURCE,editedSourceHash:EDITED_SOURCE,currentEdited:true,readings}),none);
  const nesReading={lessonId:'nes-position',fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,index:0,tile:2,x:112,y:113,frames:2};
  const spectrumReading={lessonId:'spectrum-attributes',fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,frames:3,address:0x598f,attribute:0x46,bright:true,flash:false,paper:0,ink:6};
  const ghostReading={lessonId:'ghost-position',fileId:FILE,binarySha256:ORIGINAL_HASH,oamX:80,oamY:72,screenX:72,screenY:56};
  for(const other of [nesReading,spectrumReading,ghostReading])assert.equal(validAtari2600Reading(other),false,other.lessonId);
  assert.deepEqual(measuredAtari2600Positions({...scope,readings:{original:{...nesReading,sourceSha256:ORIGINAL_SOURCE},edited:null}}),none);
  // The other machines' text is unchanged.
  assert.equal(nesPositionText({original:nesReading}),'Original run: screen X 112, Y 113\nMeasured from sprite 0 in the running NES, in screen pixels.');
  assert.match(rawPositionText({original:ghostReading}),/^Original run: OAM X 80, Y 72/);
});

test('room.js arms the lantern observation once, only for the fresh linked lesson run, without timers or pauses',()=>{
  const room=read('../src/room.js');
  has(room,"const ROOM_ATARI2600_POSITION_LESSON='atari2600-position';");
  // Machine, no demo or firmware boot, the learning projection of the lesson-file run, and the lesson id.
  has(room,"const atari2600Owner=id==='atari2600'&&!autoDemo&&!bootFirmware&&!c64State&&learningTag&&learningTag.lessonId===ROOM_ATARI2600_POSITION_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId");
  has(room,'`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;');
  has(room,'atari2600Owner&&atari2600Owner.length<=120?Object.freeze({machineId:\'atari2600\',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:atari2600Owner}):null');
  // Exactly one request, armed after a successful start while still running, before the hidden-tab pause.
  assert.equal(room.split('observeLanternPosition(').length-1,1);
  const gate="if(atari2600Identity&&current.status.state==='running'&&typeof current.observeLanternPosition==='function'){";
  has(room,gate);
  const call=room.indexOf(gate);
  assert.ok(call>room.indexOf("else if(foundry?.learningProjection)learningWorkbench?.observe('started'"),'armed after the started evidence');
  const after=room.slice(call,room.indexOf('captureKeyboard(true);',call));
  assert.match(after,/document\.hidden\s*\|\|\s*diskBusy/,'armed before the hidden-tab pause');
  const end=room.indexOf('}).catch(()=>{});',call);
  assert.ok(end>call);
  const block=room.slice(call,end+'}).catch(()=>{});'.length);
  // Ownership of the resolved sample, and fail-closed validation.
  has(block,"if(epoch!==runtimeEpoch||adapter!==watched||watched.status.state!=='running'||(launchPending&&!launchCurrent()))return;");
  has(block,'if(!sample||sample.width!==160||sample.height!==192||!Number.isInteger(sample.x)||!Number.isInteger(sample.frame)||!Number.isInteger(sample.generation))return;');
  has(block,"learningWorkbench?.atari2600PositionSample?.({machineId:'atari2600',lessonId:atari2600Identity.lessonId,fileId:atari2600Identity.fileId,epoch,build:learningTag,owner:atari2600Identity.owner,x:sample.x,frame:sample.frame,generation:sample.generation,width:sample.width,height:sample.height});");
  // No timer, pause, debugger, play state, wait, main-workspace write or hardcoded column in the request path.
  const identity=room.slice(room.indexOf('const atari2600Owner'),room.indexOf('const callbacks={',room.indexOf('const atari2600Owner')));
  for(const part of [block,identity])
    assert.doesNotMatch(part,/setTimeout|setInterval|requestAnimationFrame|\.pause\(|debugCommand|capturePlayState|restorePlayState|\bawait\b|updateWorkspace|workspaceWorkbench|controller\.|\b(61|77|64|80)\b/);
  // The adapter start call carries no new option: the request is armed on the adapter afterwards.
  assert.doesNotMatch(room,/current\.start\(\{[^\n]*atari2600(Identity|Owner)/);
  assert.equal(room.split('startupAttribute:').length-1,1);
  // The run ending drops the changed reading, and the lazy panel forwards both entry points.
  has(room,"if(atari2600Identity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.atari2600PositionEnded?.(atari2600Identity);");
  has(room,'atari2600PositionSample:value=>lazyLearning.real?.atari2600PositionSample(value),');
  has(room,'atari2600PositionEnded:value=>lazyLearning.real?.atari2600PositionEnded(value),');
  // The other machines' probes are untouched.
  has(room,'startupSprite:nesStartupSprite');
  has(room,'positionProbe?{positionProbe}:{}');
  has(room,'...(spectrumStartupAttribute?{startupAttribute:spectrumStartupAttribute}:{})');
  has(room,"const ROOM_SPECTRUM_ATTRIBUTE_LESSON='spectrum-attributes',ROOM_SPECTRUM_ATTRIBUTE_ADDRESS=0x598f;");
});

test('the workbench routes observations through the pure acceptance and keeps the other displays intact',()=>{
  const source=read('../src/learning-workbench.mjs');
  has(source,'acceptAtari2600Sample({progress,link,missing:isMissing(state),event,');
  has(source,'atari2600ReadingsEnded(atari2600Readings,event)');
  has(source,'readings:atari2600Readings});');
  // Readings reset with the same lifecycle as the other machines.
  has(source,'atari2600Readings={original:null,edited:null};atari2600Disclosed={run:null,rebuild:null};latestEpochs.clear();}');
  // Layout: the Rebuild ancestor follows the Rebuild text, applied after the existing hidden rule and with its own label.
  const existing=source.indexOf("$('learningStartup4').hidden=!positionLesson&&!((nesLesson||spectrumLesson)&&!!rawLines);");
  const override=source.indexOf("if(atariLesson)$('learningStartup4').hidden=atariPanels.startup.hidden;");
  assert.ok(existing>0&&override>existing);
  has(source,"if(atariLesson&&rawLines){text('learningStartup4Label','MEASURED STARTUP POSITION');$('learningStartup4').setAttribute('aria-label','Measured startup position');}");
  // The Run and Rebuild boxes read one shared alias that covers the Atari 2600 panels and the Atari 800 panels. Only the 2600
  // lesson builds atariPanels, so the 2600 text and visibility rules are unchanged; every other lesson still gets null here.
  has(source,'const measuredPanels=atariPanels||a800Panels;');
  has(source,"$('learningMeasuredRun').hidden=measuredPanels?measuredPanels.run.hidden:spectrumLesson?!spectrumRunText:!runOriginal;");
  has(source,"text('learningMeasuredRunText',measuredPanels?measuredPanels.run.text:spectrumLesson?spectrumRunText:");
  has(source,'const rawLines=measuredPanels?measuredPanels.rebuild.text:spectrumLesson?spectrumRebuildText:nesLesson?nesPositionText(nesSeen):rawPositionText(seen);');
  // The Rebuild box still follows the raw lines, and its summary keeps the 2600 label next to the other machines' labels.
  has(source,"$('learningMeasuredRebuild').hidden=!rawLines;");
  has(source,"label=atariLesson||a800Lesson?'Measured startup position':spectrumLesson?'Measured startup colour':nesLesson?'Measured startup position':'Raw OAM values'");
  has(source,"const atariLesson=lesson.machineId==='atari2600'&&lesson.id===ATARI2600_POSITION_LESSON;");
  has(source,'const atariPanels=atariLesson?atari2600Panels(');
  // The Run and Rebuild statuses are computed from the model's own runs, only for a linked lesson file.
  has(source,'const atariLinked=atariLesson&&!progress.wrongMachine&&!!linkOf(state)&&!isMissing(state);');
  has(source,'originalRan:atariLinked&&!!progress.original,');
  // Existing outputs still select their own lessons, and the exports keep their order.
  has(source,'nesLesson?nesPositionText({original:nesSeen.original}):rawPositionText({original:seen.original})');
  has(source,'nesLesson?nesPositionText(nesSeen):rawPositionText(seen)');
  has(source,"if(spectrumLesson&&rawLines){text('learningStartup4Label','MEASURED STARTUP COLOUR');$('learningStartup4').setAttribute('aria-label','Measured startup colour');}");
  has(source,"if(nesLesson&&rawLines){text('learningStartup4Label','MEASURED STARTUP');$('learningStartup4').setAttribute('aria-label','Measured startup position');}");
  has(source,'nesPositionSample,nesPositionEnded,spectrumAttributeSample,spectrumAttributeEnded,refreshStorage');
  has(source,'snapshot:()=>current().progress,atari2600PositionSample,atari2600PositionEnded');
  // Only the Game Boy ghost lessons draw the position plot.
  has(source,"const positionLesson=lesson.machineId==='gameboy'&&GUIDED_GHOST_SCOPE_LESSONS.has(lesson.id);");
});
