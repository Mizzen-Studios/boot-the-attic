// Pure validation tests for the Commodore 64 c64-background measured startup feedback in Guided Learning.
// Readings here are deterministic fixtures standing in for adapter observations. They are not output of the real
// ca65 + chips WASM run: that genuine measurement is covered by c64-learning-background.test.mjs, and any live-browser
// display is separate acceptance. These tests never start an emulator, worker or DOM. The fixture colours are
// deliberately unrelated to the lesson's colour numbers or to any measured result, so a passing test cannot come from
// reading the source or from a value hardcoded in the implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {LEARNING_LESSONS} from '../src/learning-catalog.mjs';
import {
  C64_BACKGROUND_LESSON,c64BackgroundStartupOwner,validC64BackgroundReading,c64BackgroundChangeText,c64BackgroundText,c64BackgroundPanels,
  measuredC64Backgrounds,acceptC64BackgroundSample,c64BackgroundReadingsEnded,
  measuredAtari2600Positions,measuredNesPositions,measuredSpectrumAttributes,measuredPositions,
  validAtari2600Reading,validNesReading,validSpectrumReading,atari2600PositionText,nesPositionText,rawPositionText,
} from '../src/learning-workbench.mjs';

const read=path=>readFileSync(fileURLToPath(new URL(path,import.meta.url)),'utf8');
const has=(text,fragment)=>assert.ok(text.includes(fragment),`missing: ${fragment}`);
// Body of one named function declaration, found by balanced braces (all braces in these bodies are balanced).
const functionBody=(text,name)=>{
  const start=text.indexOf(`function ${name}(`);
  assert.ok(start>=0,`missing function ${name}`);
  const open=text.indexOf('{',text.indexOf(')',start));
  let depth=0;
  for(let i=open;i<text.length;i++){
    if(text[i]==='{')depth++;
    else if(text[i]==='}'&&--depth===0)return text.slice(open,i+1);
  }
  assert.fail(`unbalanced function ${name}`);
};
const lessonOf=id=>LEARNING_LESSONS.find(item=>item.id===id);
const c64=lessonOf(C64_BACKGROUND_LESSON);
const LESSON='c64-background';
const FILE='lesson-c64-background--0123456789abcdef0123456789abcdef';
const ORIGINAL_HASH='a'.repeat(64),EDITED_HASH='b'.repeat(64),ORIGINAL_SOURCE='c'.repeat(64),EDITED_SOURCE='d'.repeat(64);
// Original RGB 17,34,51 (#112233) and changed RGB 200,100,50 (#C86432) are arbitrary fixtures, not emulator output.
const fields=(over={})=>({rgb:{r:17,g:34,b:51},frame:1,generation:5,width:392,height:272,window:{x:30,y:34,width:320,height:200},cells:985,...over});
const reading=(over={})=>({lessonId:LESSON,fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,...fields(),...over});
const editedReading=(over={})=>reading({epoch:4,binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE,rgb:{r:200,g:100,b:50},generation:6,...over});
const scope={lesson:c64,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,originalSourceHash:ORIGINAL_SOURCE,editedSourceHash:EDITED_SOURCE,currentEdited:true};
const none={original:null,edited:null};
const NOT_MEASURED='background not measured. No valid painted-frame reading arrived for this exact build.';
const MEASURED_NOTE='Measured from the painted C64 text-window pixels in the running chips emulator, not from a VIC-II register or the source text.';
const ORIGINAL_LINE='Original run: background RGB 17, 34, 51 (#112233)';
const EDITED_LINE='Changed run: background RGB 200, 100, 50 (#C86432)';
const CHANGE_LINE='Background changed: RGB 17, 34, 51 (#112233) → RGB 200, 100, 50 (#C86432)';

test('the lesson is the single C64 background lesson, tied to the example by text only',()=>{
  assert.equal(C64_BACKGROUND_LESSON,'c64-background');
  assert.ok(c64);
  assert.equal(c64.machineId,'c64');
  assert.equal(c64.sample,'firefly-field.asm');
  assert.equal(c64BackgroundStartupOwner(LESSON,FILE,3),`learning:${LESSON}:${FILE}:3`);
  assert.ok(c64BackgroundStartupOwner(LESSON,FILE,123456).length<=120);
  assert.ok(read('../src/examples/firefly-field.asm').includes(c64.from));
});

test('readings need the native 392 x 272 frame, a 320 x 200 window inside it, a real cell count and an early frame',()=>{
  assert.equal(validC64BackgroundReading(reading()),true);
  assert.equal(validC64BackgroundReading(editedReading()),true);
  assert.equal(validC64BackgroundReading(reading({rgb:{r:0,g:0,b:0}})),true);
  assert.equal(validC64BackgroundReading(reading({rgb:{r:255,g:255,b:255}})),true);
  assert.equal(validC64BackgroundReading(reading({window:{x:72,y:72,width:320,height:200}})),true,'the last origin where the window still fits');
  assert.equal(validC64BackgroundReading(reading({window:{x:0,y:0,width:320,height:200}})),true);
  assert.equal(validC64BackgroundReading(reading({cells:960})),true);
  assert.equal(validC64BackgroundReading(reading({cells:1000})),true);
  assert.equal(validC64BackgroundReading(reading({frame:300})),true);
  assert.equal(validC64BackgroundReading(reading({frame:1,epoch:0})),true);
  for(const bad of [null,undefined,{},reading({rgb:undefined}),reading({rgb:{r:256,g:0,b:0}}),reading({rgb:{r:-1,g:0,b:0}}),reading({rgb:{r:1.5,g:0,b:0}}),
    reading({rgb:{r:'17',g:34,b:51}}),reading({rgb:{r:17,g:34}}),
    reading({width:320}),reading({width:undefined}),reading({height:271}),reading({height:0}),
    reading({window:undefined}),reading({window:{x:30,y:34,width:319,height:200}}),reading({window:{x:30,y:34,width:320,height:199}}),
    reading({window:{x:73,y:34,width:320,height:200}}),reading({window:{x:30,y:73,width:320,height:200}}),reading({window:{x:-1,y:34,width:320,height:200}}),
    reading({window:{x:30.5,y:34,width:320,height:200}}),
    reading({cells:959}),reading({cells:1001}),reading({cells:undefined}),
    reading({frame:0}),reading({frame:301}),reading({frame:2.5}),reading({generation:0}),reading({generation:undefined}),reading({generation:'5'}),
    reading({epoch:-1}),reading({epoch:1.5})])
    assert.equal(validC64BackgroundReading(bad),false,JSON.stringify(bad));
});

test('measured text comes from the reading: not from the lesson text, a colour name or a fixed result',()=>{
  const seen=measuredC64Backgrounds({...scope,readings:{original:reading(),edited:editedReading()}});
  assert.equal(seen.original.rgb.r,17);assert.equal(seen.edited.rgb.r,200);
  const text=c64BackgroundText(seen);
  assert.equal(text,[ORIGINAL_LINE,EDITED_LINE,CHANGE_LINE,MEASURED_NOTE].join('\n'));
  // The text names a measured RGB, never a C64 colour name or number.
  assert.doesNotMatch(text,/\b(black|blue|colour|color)\b/i);
  // Other measurements give other text.
  assert.equal(c64BackgroundChangeText(reading({rgb:{r:0,g:0,b:0}}),reading({rgb:{r:9,g:8,b:7}})),'Background changed: RGB 0, 0, 0 (#000000) → RGB 9, 8, 7 (#090807)');
  assert.equal(c64BackgroundChangeText(reading(),reading({epoch:9})),'Background unchanged: RGB 17, 34, 51 (#112233) in both runs.');
  assert.equal(c64BackgroundChangeText(reading({rgb:{r:1,g:2,b:3}}),reading({rgb:{r:1,g:2,b:4}})),'Background changed: RGB 1, 2, 3 (#010203) → RGB 1, 2, 4 (#010204)');
  assert.match(c64BackgroundText({original:reading({rgb:{r:12,g:0,b:0}}),edited:editedReading({rgb:{r:9,g:0,b:0}})}),/\nBackground changed: RGB 12, 0, 0 \(#0C0000\) → RGB 9, 0, 0 \(#090000\)\n/);
});

test('the implementation holds no measured colour and never reads the lesson or example constants',()=>{
  const source=read('../src/learning-workbench.mjs');
  const start=source.indexOf('// ---- Guided Commodore 64 text-window background'),end=source.indexOf('/** Native lesson controls');
  assert.ok(start>0&&end>start);
  const code=source.slice(start,end).split('\n').filter(line=>!line.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code,/BACKGROUND_NORMAL|firefly-field|\$D021|lesson\.(from|to|sample)\b|\b(46|44|155)\b|2E2C9B/i);
  // No register or colour-index extraction is claimed in the text it produces.
  assert.doesNotMatch(code,/\$D0|0xD0|\bpalette\b|colour index/i);
});

test('display text shows one run alone, both runs with the change, or nothing',()=>{
  assert.equal(c64BackgroundText(),'');
  assert.equal(c64BackgroundText({original:null,edited:null}),'');
  assert.deepEqual(c64BackgroundText({original:reading()}).split('\n'),[ORIGINAL_LINE,MEASURED_NOTE]);
  const edited=c64BackgroundText({edited:editedReading()}).split('\n');
  assert.equal(edited[0],EDITED_LINE);
  assert.ok(!edited.some(line=>/^Background (changed|unchanged)/.test(line)),'no comparison without an original reading');
  // Invalid readings are never displayed.
  assert.equal(c64BackgroundText({original:reading({rgb:{r:300,g:0,b:0}}),edited:editedReading({width:0})}),'');
});

test('a completed run with no valid reading is shown as not measured, never as a colour',()=>{
  const text=c64BackgroundText({originalRan:true});
  assert.equal(text,`Original run: ${NOT_MEASURED}`);
  assert.doesNotMatch(text,/RGB|#[0-9A-F]{6}|Background (changed|unchanged)|text-window pixels/);
  const mixed=c64BackgroundText({original:reading(),originalRan:true,editedRan:true}).split('\n');
  assert.equal(mixed[0],ORIGINAL_LINE);
  assert.equal(mixed[1],`Changed run: ${NOT_MEASURED}`);
  assert.ok(!mixed.some(line=>/^Background (changed|unchanged)/.test(line)),'an unmeasured changed run gets no comparison');
  // An invalid reading counts as no reading.
  assert.equal(c64BackgroundText({original:reading({frame:0}),originalRan:true}),`Original run: ${NOT_MEASURED}`);
  assert.equal(c64BackgroundText({original:reading(),edited:editedReading({cells:5}),originalRan:true,editedRan:true}).includes('Background changed'),false);
  // Nothing ran: nothing is claimed.
  assert.equal(c64BackgroundText({originalRan:false,editedRan:false}),'');
});

test('layout gates: the Rebuild ancestor is shown exactly when its result has text, in Run and Rebuild',()=>{
  const hiddenAll=c64BackgroundPanels();
  assert.deepEqual([hiddenAll.run.hidden,hiddenAll.rebuild.hidden,hiddenAll.startup.hidden],[true,true,true]);
  const original=c64BackgroundPanels({original:reading()});
  assert.equal(original.run.hidden,false);assert.equal(original.rebuild.hidden,false);
  assert.equal(original.startup.hidden,false,'#learningStartup4 must be visible, not only its details child');
  assert.doesNotMatch(original.rebuild.text,/Background changed/);
  const both=c64BackgroundPanels({original:reading(),edited:editedReading(),originalRan:true,editedRan:true});
  assert.equal(both.startup.hidden,false);
  assert.match(both.rebuild.text,/Background changed: RGB 17, 34, 51/);
  // The Run box describes the original run only: it never shows the changed run or the comparison.
  assert.doesNotMatch(both.run.text,/Changed run|Background changed/);
  assert.match(both.run.text,/^Original run: background RGB 17, 34, 51/);
  // A reported "not measured" run is still a visible result.
  const unmeasured=c64BackgroundPanels({originalRan:true});
  assert.equal(unmeasured.run.text,`Original run: ${NOT_MEASURED}`);
  assert.equal(unmeasured.startup.hidden,false);
  // A changed reading alone: Run stays hidden, Rebuild and its ancestor show it, and no comparison appears.
  const onlyEdited=c64BackgroundPanels({edited:editedReading()});
  assert.equal(onlyEdited.run.hidden,true);
  assert.equal(onlyEdited.startup.hidden,false);
  assert.doesNotMatch(onlyEdited.rebuild.text,/Background changed/);
  // Invariant over every combination: the ancestor and the Rebuild box follow the Rebuild text.
  for(const o of [null,reading(),reading({rgb:{r:300,g:0,b:0}})])for(const e of [null,editedReading(),editedReading({frame:0})])for(const oRan of [false,true])for(const eRan of [false,true]){
    const panels=c64BackgroundPanels({original:o,edited:e,originalRan:oRan,editedRan:eRan});
    assert.equal(panels.startup.hidden,!panels.rebuild.text);
    assert.equal(panels.rebuild.hidden,!panels.rebuild.text);
    assert.equal(panels.run.hidden,!panels.run.text);
    // A comparison needs two valid readings.
    assert.equal(/Background (changed|unchanged)/.test(panels.rebuild.text),validC64BackgroundReading(o)&&validC64BackgroundReading(e));
  }
});

test('true machine and lesson: only c64-background on the Commodore 64 accepts readings',()=>{
  const readings={original:reading(),edited:editedReading()};
  const accepted=LEARNING_LESSONS.filter(item=>{const seen=measuredC64Backgrounds({...scope,lesson:item,readings});return seen.original||seen.edited;}).map(item=>item.id);
  assert.deepEqual(accepted,[LESSON]);
  assert.deepEqual(measuredC64Backgrounds({...scope,lesson:{...c64,machineId:'atari'},readings}),none);
  assert.deepEqual(measuredC64Backgrounds({...scope,lesson:{...c64,machineId:'nes'},readings}),none);
  assert.deepEqual(measuredC64Backgrounds({...scope,lesson:{...c64,id:'c64-other'},readings}),none);
  assert.deepEqual(measuredC64Backgrounds({...scope,lesson:null,readings}),none);
  assert.deepEqual(measuredC64Backgrounds({...scope,wrongMachine:true,readings}),none);
});

test('original and changed truth: each reading needs its own file, bytes, source digest and edit currency',()=>{
  const original=reading(),edited=editedReading();
  const call=over=>measuredC64Backgrounds({...scope,readings:{original,edited},...over});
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
  assert.deepEqual(call({fileId:'lesson-c64-background--ffffffffffffffffffffffffffffffff'}),none);
  assert.deepEqual(call({readings:{original:reading({fileId:'other'}),edited:null}}),none);
  assert.deepEqual(call({readings:{original:reading({lessonId:'c64-other'}),edited:null}}),none);
  assert.deepEqual(call({fileId:''}),none);
  assert.deepEqual(call({originalHash:'',editedHash:''}),none);
  assert.deepEqual(call({readings:null}),none);
  // Roles are not interchangeable: a changed-build reading in the original slot is rejected by hash.
  assert.equal(call({readings:{original:edited,edited:null}}).original,null);
  assert.equal(call({readings:{original:null,edited:original}}).edited,null);
});

// ---- Acceptance of one resolved observation ----
const buildOf=(over={})=>({lessonId:LESSON,fileId:FILE,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,...over});
const progressOf=(over={})=>({lesson:c64,wrongMachine:false,original:{binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE},edited:{binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE},currentEdited:true,...over});
const eventOf=(build,over={})=>{
  const epoch=over.epoch??3;
  return {machineId:'c64',lessonId:LESSON,fileId:FILE,epoch,build,owner:c64BackgroundStartupOwner(LESSON,FILE,epoch),...fields(),...over};
};
const accept=(over={},eventOver={},buildOver={})=>{
  const build=buildOf(buildOver);
  return acceptC64BackgroundSample({progress:progressOf(),link:{id:FILE},event:eventOf(build,eventOver),pinnedBuild:build,latestEpoch:eventOver.epoch??3,held:none,...over});
};

test('an original-run observation becomes the original reading with the exact scope recorded',()=>{
  const result=accept();
  assert.equal(result.slot,'original');
  assert.deepEqual({...result.reading},{lessonId:LESSON,fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,rgb:{r:17,g:34,b:51},frame:1,generation:5,width:392,height:272,window:{x:30,y:34,width:320,height:200},cells:985});
  assert.ok(Object.isFrozen(result.reading)&&Object.isFrozen(result.reading.rgb)&&Object.isFrozen(result.reading.window));
  // The recorded colour is whatever was observed.
  assert.deepEqual({...accept({},{rgb:{r:99,g:98,b:97}}).reading.rgb},{r:99,g:98,b:97});
  assert.equal(accept({},{frame:300}).reading.frame,300);
  assert.deepEqual({...accept({},{window:{x:72,y:72,width:320,height:200}}).reading.window},{x:72,y:72,width:320,height:200});
  // The stored reading shares nothing mutable with the event.
  const event=eventOf(buildOf(),{rgb:{r:17,g:34,b:51}}),build=event.build;
  const stored=acceptC64BackgroundSample({progress:progressOf(),link:{id:FILE},event,pinnedBuild:build,latestEpoch:3,held:none});
  event.rgb.r=0;event.window.x=0;
  assert.equal(stored.reading.rgb.r,17);assert.equal(stored.reading.window.x,30);
});

test('a changed-run observation becomes the changed reading only for the current edited source',()=>{
  const edited={binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE};
  const result=accept({},{epoch:4,rgb:{r:200,g:100,b:50}},edited);
  assert.equal(result.slot,'edited');assert.equal(result.reading.rgb.r,200);assert.equal(result.reading.epoch,4);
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
  // An unrelated build (bytes the model never recorded) is never measured.
  assert.equal(accept({},{},{binarySha256:'9'.repeat(64),sourceSha256:'8'.repeat(64)}),null);
});

test('machine, lesson, file, owner and build switches reject the observation',()=>{
  assert.equal(accept({progress:progressOf({wrongMachine:true})}),null);
  assert.equal(accept({link:null}),null);
  assert.equal(accept({link:{id:''}}),null);
  assert.equal(accept({link:{id:'lesson-c64-background--ffffffffffffffffffffffffffffffff'}}),null);
  assert.equal(accept({missing:true}),null);
  for(const machineId of ['nes','spectrum','atari2600','atari','gameboy','dos',undefined])assert.equal(accept({},{machineId}),null,String(machineId));
  assert.equal(accept({},{lessonId:'c64-other'}),null);
  assert.equal(accept({},{fileId:'other'}),null);
  assert.equal(accept({},{owner:c64BackgroundStartupOwner(LESSON,FILE,2)}),null);
  assert.equal(accept({},{owner:c64BackgroundStartupOwner('c64-other',FILE,3)}),null);
  assert.equal(accept({},{owner:undefined}),null);
  // The pinned build for that run must be the very build in the event, not an equal copy or another lesson's.
  assert.equal(accept({pinnedBuild:buildOf()}),null);
  assert.equal(accept({pinnedBuild:undefined}),null);
  assert.equal(accept({},{},{lessonId:'c64-other'}),null);
  assert.equal(accept({},{},{fileId:'other'}),null);
  assert.equal(accept({},{},{binarySha256:''}),null);
  assert.equal(accept({},{},{sourceSha256:undefined}),null);
  // Every other catalog lesson is refused, even with otherwise matching identity, including other C64 lessons.
  for(const item of LEARNING_LESSONS.filter(value=>value.id!==LESSON)){
    const build=buildOf({lessonId:item.id});
    assert.equal(acceptC64BackgroundSample({progress:progressOf({lesson:item}),link:{id:FILE},event:{...eventOf(build),lessonId:item.id,owner:c64BackgroundStartupOwner(item.id,FILE,3)},pinnedBuild:build,held:none}),null,item.id);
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
  assert.equal(accept({},{epoch:-1,owner:c64BackgroundStartupOwner(LESSON,FILE,-1)}),null);
  assert.equal(accept({},{epoch:1.5,owner:c64BackgroundStartupOwner(LESSON,FILE,1.5)}),null);
  assert.equal(accept({event:null}),null);
});

test('a rejected or malformed observation leaves the run unmeasured, with no false measurement',()=>{
  for(const bad of [{rgb:undefined},{rgb:null},{rgb:{r:256,g:0,b:0}},{rgb:{r:1,g:2}},{rgb:{r:1.5,g:2,b:3}},{frame:0},{frame:301},{width:320},{width:undefined},{height:0},{generation:0},{generation:undefined},
    {window:undefined},{window:{x:30,y:34,width:300,height:200}},{window:{x:99,y:34,width:320,height:200}},{cells:10},{cells:1001},{cells:undefined}])
    assert.equal(accept({},bad),null,JSON.stringify(bad));
  // With no reading recorded, a finished original run says "not measured" and gives no colour or comparison.
  const result=accept({},{rgb:{r:999,g:0,b:0}});
  assert.equal(result,null);
  const seen=measuredC64Backgrounds({...scope,readings:{original:result?.reading??null,edited:null}});
  assert.deepEqual(seen,none);
  assert.equal(c64BackgroundText({...seen,originalRan:true}),`Original run: ${NOT_MEASURED}`);
  const panels=c64BackgroundPanels({...seen,originalRan:true,editedRan:true});
  assert.equal(panels.startup.hidden,false);
  assert.doesNotMatch(panels.rebuild.text,/RGB|Background (changed|unchanged)/);
});

test('a stopped run clears only its own changed reading and keeps the original',()=>{
  const readings={original:reading(),edited:editedReading()};
  const identity={machineId:'c64',lessonId:LESSON,fileId:FILE,epoch:4};
  const ended=c64BackgroundReadingsEnded(readings,identity);
  assert.equal(ended.edited,null);assert.equal(ended.original,readings.original);
  for(const other of [{...identity,epoch:5},{...identity,fileId:'other'},{...identity,lessonId:'c64-other'},{...identity,machineId:'nes'},{...identity,machineId:'atari2600'},null,undefined])
    assert.equal(c64BackgroundReadingsEnded(readings,other),readings,JSON.stringify(other));
  // Ending the original run (epoch 3) does not drop the original reading.
  assert.equal(c64BackgroundReadingsEnded(readings,{...identity,epoch:3}),readings);
  assert.equal(c64BackgroundReadingsEnded({original:reading(),edited:null},identity).original.epoch,3);
});

test('session replay: original, changed run, stop, a later edit and a new rebuild never mix runs',()=>{
  let held={original:null,edited:null};
  const record=(progress,build,eventOver)=>{
    const result=acceptC64BackgroundSample({progress,link:{id:FILE},event:eventOf(build,eventOver),pinnedBuild:build,latestEpoch:eventOver.epoch,held});
    if(result)held={...held,[result.slot]:result.reading};
    return result;
  };
  const show=progress=>{
    const seen=measuredC64Backgrounds({lesson:c64,fileId:FILE,originalHash:progress.original?.binarySha256,editedHash:progress.edited?.binarySha256,
      originalSourceHash:progress.original?.sourceSha256,editedSourceHash:progress.edited?.sourceSha256,currentEdited:!!progress.edited&&progress.currentEdited===true,readings:held});
    return c64BackgroundPanels({...seen,originalRan:!!progress.original,
      editedRan:!!progress.edited&&progress.currentEdited===true&&progress.original.binarySha256!==progress.edited.binarySha256});
  };
  const originalOnly=progressOf({edited:null,currentEdited:false});
  assert.ok(record(originalOnly,buildOf(),{epoch:3}));
  let panels=show(originalOnly);
  assert.match(panels.run.text,/RGB 17, 34, 51/);
  assert.doesNotMatch(panels.rebuild.text,/Background changed/);
  // Changed run: both readings, so the real change appears.
  const both=progressOf();
  const editedBuild=buildOf({binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE});
  assert.ok(record(both,editedBuild,{epoch:4,rgb:{r:200,g:100,b:50},generation:6}));
  panels=show(both);
  assert.match(panels.rebuild.text,/Changed run: background RGB 200, 100, 50/);
  assert.match(panels.rebuild.text,new RegExp(CHANGE_LINE.replace(/[().]/g,'\\$&')));
  assert.equal(panels.startup.hidden,false);
  // Stopping the changed run drops its reading. The original stays and no comparison is claimed.
  const keptEdited=held.edited;
  held=c64BackgroundReadingsEnded(held,{machineId:'c64',lessonId:LESSON,fileId:FILE,epoch:4});
  panels=show(both);
  assert.match(panels.rebuild.text,/RGB 17, 34, 51/);
  assert.match(panels.rebuild.text,new RegExp(`Changed run: ${NOT_MEASURED.replace(/\./g,'\\.')}`));
  assert.doesNotMatch(panels.rebuild.text,/Background changed/);
  // The learner edits again: the changed build is no longer current, so only the original is shown.
  held={...held,edited:keptEdited};
  panels=show(progressOf({currentEdited:false}));
  assert.doesNotMatch(panels.rebuild.text,/Changed run|Background changed/);
  assert.match(panels.rebuild.text,/RGB 17, 34, 51/);
  // A new rebuild (other bytes and digest) must not reuse the earlier changed reading.
  const rebuilt=progressOf({edited:{binarySha256:'f'.repeat(64),sourceSha256:'9'.repeat(64)}});
  panels=show(rebuilt);
  assert.match(panels.rebuild.text,new RegExp(`Changed run: ${NOT_MEASURED.replace(/\./g,'\\.')}`));
  assert.doesNotMatch(panels.rebuild.text,/Background changed/);
  // Its own later observation (newer epoch) is accepted and gives its own measured change.
  const rebuiltBuild=buildOf({binarySha256:'f'.repeat(64),sourceSha256:'9'.repeat(64)});
  assert.ok(record(rebuilt,rebuiltBuild,{epoch:6,rgb:{r:40,g:80,b:120},generation:9}));
  panels=show(rebuilt);
  assert.match(panels.rebuild.text,/Changed run: background RGB 40, 80, 120 \(#285078\)/);
  assert.match(panels.rebuild.text,/Background changed: RGB 17, 34, 51 \(#112233\) → RGB 40, 80, 120 \(#285078\)/);
  // An observation from the older changed run (epoch 4) arriving now is refused.
  assert.equal(record(rebuilt,rebuiltBuild,{epoch:4,rgb:{r:1,g:2,b:3}}),null);
});

test('machine scoping: C64 readings never feed other machines, and theirs never feed the C64',()=>{
  const nes=lessonOf('nes-position'),spectrum=lessonOf('spectrum-attributes'),ghost=lessonOf('ghost-position'),atari=lessonOf('atari2600-position');
  const readings={original:reading(),edited:editedReading()};
  assert.deepEqual(measuredNesPositions({lesson:nes,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true,positions:readings}),none);
  assert.deepEqual(measuredPositions({lesson:ghost,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true,positions:readings}),none);
  assert.deepEqual(measuredSpectrumAttributes({lesson:spectrum,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,originalSourceHash:ORIGINAL_SOURCE,editedSourceHash:EDITED_SOURCE,currentEdited:true,readings}),none);
  if(atari)assert.deepEqual(measuredAtari2600Positions({lesson:atari,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,originalSourceHash:ORIGINAL_SOURCE,editedSourceHash:EDITED_SOURCE,currentEdited:true,readings}),none);
  for(const check of [validAtari2600Reading,validNesReading,validSpectrumReading])assert.equal(check(reading()),false,check.name);
  const nesReading={lessonId:'nes-position',fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,index:0,tile:2,x:112,y:113,frames:2};
  const atariReading={lessonId:'atari2600-position',fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,x:58,frame:2,generation:5,width:160,height:192};
  const spectrumReading={lessonId:'spectrum-attributes',fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,frames:3,address:0x598f,attribute:0x46,bright:true,flash:false,paper:0,ink:6};
  for(const other of [nesReading,atariReading,spectrumReading]){
    assert.equal(validC64BackgroundReading(other),false,other.lessonId);
    assert.deepEqual(measuredC64Backgrounds({...scope,readings:{original:other,edited:null}}),none,other.lessonId);
  }
  // The other machines' text is unchanged.
  assert.equal(nesPositionText({original:nesReading}),'Original run: screen X 112, Y 113\nMeasured from sprite 0 in the running NES, in screen pixels.');
  assert.match(atari2600PositionText({original:atariReading}),/^Original run: lantern left edge at native x 58\n/);
  assert.match(rawPositionText({original:{lessonId:'ghost-position',fileId:'f',binarySha256:ORIGINAL_HASH,oamX:80,oamY:72,screenX:72,screenY:56}}),/^Original run: OAM X 80, Y 72/);
});

test('plain C64 runs and other C64 lessons are unaffected: no link, no lesson match, no measurement',()=>{
  // A plain run has no linked lesson file, so nothing can be accepted or shown.
  assert.equal(accept({link:null}),null);
  assert.equal(accept({progress:undefined}),null);
  assert.equal(accept({progress:{}}),null);
  assert.deepEqual(measuredC64Backgrounds({...scope,fileId:undefined,readings:{original:reading(),edited:null}}),none);
  assert.deepEqual(measuredC64Backgrounds({...scope,readings:undefined}),none);
  assert.equal(c64BackgroundText(measuredC64Backgrounds({...scope,fileId:undefined,readings:{original:reading(),edited:null}})),'');
  // Any other C64 lesson in the catalog stays out of this display.
  for(const item of LEARNING_LESSONS.filter(value=>value.machineId==='c64'&&value.id!==LESSON)){
    assert.deepEqual(measuredC64Backgrounds({...scope,lesson:item,readings:{original:reading(),edited:null}}),none,item.id);
    assert.equal(acceptC64BackgroundSample({progress:progressOf({lesson:item}),link:{id:FILE},event:eventOf(buildOf()),pinnedBuild:undefined,held:none}),null,item.id);
  }
});

test('room.js arms the background observation once, only for the fresh linked lesson run, without timers or pauses',()=>{
  const room=read('../src/room.js');
  has(room,"const ROOM_C64_BACKGROUND_LESSON='c64-background';");
  // Machine, no demo, firmware boot, restored state or debug run, the learning projection of the lesson-file run, and the lesson id.
  const ownerStart=room.indexOf('const c64Owner='),identityEnd=room.indexOf('const atari2600Owner',ownerStart);
  assert.ok(ownerStart>0&&identityEnd>ownerStart);
  const identity=room.slice(ownerStart,identityEnd);
  has(identity,"const c64Owner=id==='c64'&&!autoDemo&&!bootFirmware&&!c64State&&!debugC64&&learningTag&&learningTag.lessonId===ROOM_C64_BACKGROUND_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId");
  has(identity,'`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;');
  has(identity,"c64Owner&&c64Owner.length<=120?Object.freeze({machineId:'c64',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:c64Owner}):null");
  // Exactly one request, armed after a successful start while still running and only for a non-user-firmware chips session, before the hidden-tab pause.
  assert.equal(room.split('observeBackgroundColor(').length-1,1);
  const gate="if(c64Identity&&current.status.state==='running'&&current.status.engine==='chips'&&current.status.firmware!=='user'&&typeof current.observeBackgroundColor==='function'){";
  has(room,gate);
  const call=room.indexOf(gate);
  assert.ok(call>room.indexOf("else if(foundry?.learningProjection)learningWorkbench?.observe('started'"),'armed after the started evidence');
  assert.ok(call>room.indexOf("if(atari2600Identity&&current.status.state==='running'"),'the other machines keep their own arming');
  const pause=room.indexOf('if(document.hidden || diskBusy || diskGuard){releaseKeyboard();current.pause(true);}',call);
  assert.ok(pause>call,'armed before the hidden-tab pause');
  const end=room.indexOf('}).catch(()=>{});',call);
  assert.ok(end>call&&end<pause);
  const block=room.slice(call,end+'}).catch(()=>{});'.length);
  // Ownership of the resolved sample, and fail-closed validation. A rejected promise is swallowed.
  has(block,"if(epoch!==runtimeEpoch||adapter!==watched||watched.status.state!=='running'||(launchPending&&!launchCurrent()))return;");
  has(block,'if(!sample||sample.width!==C64_WIDTH||sample.height!==C64_HEIGHT||!sample.rgb||!sample.window||!Number.isInteger(sample.frame)||!Number.isInteger(sample.generation))return;');
  has(block,"learningWorkbench?.c64BackgroundSample?.({machineId:'c64',lessonId:c64Identity.lessonId,fileId:c64Identity.fileId,epoch,build:learningTag,owner:c64Identity.owner,");
  assert.ok(block.endsWith('}).catch(()=>{});'));
  // No timer, pause, debugger, play state, wait, main-workspace write, settings, engine change or hardcoded colour in the request path.
  for(const part of [block,identity])
    assert.doesNotMatch(part,/setTimeout|setInterval|requestAnimationFrame|\.pause\(|debugCommand|capturePlayState|restorePlayState|\bawait\b|updateWorkspace|workspaceWorkbench|controller\.|c64Workbench|settings\(|\.start\(|engine:|firmware:|\b(46|44|155)\b/);
  // The adapter start call carries no new option, and the chosen engine, ROMs and launch settings still come only from the existing settings.
  assert.doesNotMatch(room,/current\.start\(\{[^\n]*c64(Identity|Owner)/);
  has(room,"c64Workbench.settings(preferNative)),...(c64State?{state:c64State}: {}),...(debugC64?{debug:true,launch:'run'}:{})}:{})");
  // The run ending drops the changed reading, and the lazy panel forwards both entry points.
  has(room,"if(c64Identity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.c64BackgroundEnded?.(c64Identity);");
  has(room,'c64BackgroundSample:value=>lazyLearning.real?.c64BackgroundSample(value),');
  has(room,'c64BackgroundEnded:value=>lazyLearning.real?.c64BackgroundEnded(value),');
  // The other machines' probes are untouched.
  has(room,'startupSprite:nesStartupSprite');
  has(room,'positionProbe?{positionProbe}:{}');
  has(room,'...(spectrumStartupAttribute?{startupAttribute:spectrumStartupAttribute}:{})');
  has(room,'learningWorkbench?.atari2600PositionEnded?.(atari2600Identity);');
  has(room,'watched.observeLanternPosition().then(sample=>{');
});

test('the workbench routes observations through the pure acceptance and keeps the other displays intact',()=>{
  const source=read('../src/learning-workbench.mjs');
  has(source,'acceptC64BackgroundSample({progress,link,missing:isMissing(state),event,');
  has(source,'c64BackgroundReadingsEnded(c64Readings,event)');
  has(source,'readings:c64Readings});');
  // Readings reset with the same lifecycle as the other machines. The shared reset function must clear the C64 and Atari 2600
  // readings and disclosures and the run epochs; other machines' slots (such as Atari 800) may sit anywhere in it.
  const reset=functionBody(source,'clearPositions');
  for(const part of ['c64Readings={original:null,edited:null};','c64Disclosed={run:null,rebuild:null};','atari2600Readings={original:null,edited:null};','atari2600Disclosed={run:null,rebuild:null};','latestEpochs.clear();'])
    assert.ok(reset.includes(part),`clearPositions missing: ${part}`);
  // Layout: the Rebuild ancestor follows the Rebuild text, applied after the existing hidden rules and with its own label.
  const atariOverride=source.indexOf("if(atariLesson)$('learningStartup4').hidden=atariPanels.startup.hidden;");
  const c64Override=source.indexOf("$('learningStartup4').hidden=c64Panels.startup.hidden;");
  assert.ok(atariOverride>0&&c64Override>atariOverride);
  has(source,"const c64Lesson=lesson.machineId==='c64'&&lesson.id===C64_BACKGROUND_LESSON;");
  has(source,"if(!c64Panels.rebuild.hidden){text('learningStartup4Label','MEASURED STARTUP BACKGROUND');$('learningStartup4').setAttribute('aria-label','Measured startup background');}");
  has(source,"$('learningMeasuredRun').hidden=c64Panels.run.hidden;text('learningMeasuredRunText',c64Panels.run.text);");
  has(source,"$('learningMeasuredRebuild').hidden=c64Panels.rebuild.hidden;text('learningMeasuredRebuildText',c64Panels.rebuild.text);");
  // The Run and Rebuild statuses are computed from the model's own runs, only for a linked lesson file.
  has(source,'const c64Linked=!progress.wrongMachine&&!!linkOf(state)&&!isMissing(state);');
  has(source,'originalRan:c64Linked&&!!progress.original,');
  // Existing outputs still select their own lessons, and the exports keep their order.
  has(source,'const measuredPanels=atariPanels||a800Panels;');
  has(source,"$('learningMeasuredRun').hidden=measuredPanels?measuredPanels.run.hidden:spectrumLesson?!spectrumRunText:!runOriginal;");
  has(source,'const rawLines=measuredPanels?measuredPanels.rebuild.text:spectrumLesson?spectrumRebuildText:nesLesson?nesPositionText(nesSeen):rawPositionText(seen);');
  has(source,'nesPositionSample,nesPositionEnded,spectrumAttributeSample,spectrumAttributeEnded,refreshStorage');
  has(source,'c64BackgroundSample,c64BackgroundEnded,snapshot:()=>current().progress,atari2600PositionSample,atari2600PositionEnded');
  // Only the Game Boy ghost lessons draw the position plot.
  has(source,"const positionLesson=lesson.machineId==='gameboy'&&GUIDED_GHOST_SCOPE_LESSONS.has(lesson.id);");
});
