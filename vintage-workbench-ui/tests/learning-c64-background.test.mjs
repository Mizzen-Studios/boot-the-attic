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
import {LEARNING_LESSONS,lessonById} from '../src/learning-catalog.mjs';
import {
  C64_BACKGROUND_LESSON,c64BackgroundStartupOwner,validC64BackgroundReading,c64BackgroundChangeText,c64BackgroundText,c64BackgroundPanels,
  measuredC64Backgrounds,acceptC64BackgroundSample,c64BackgroundReadingsEnded,
  measuredAtari2600Positions,measuredNesPositions,measuredSpectrumAttributes,measuredPositions,
  validAtari2600Reading,validNesReading,validSpectrumReading,atari2600PositionText,nesPositionText,rawPositionText,
} from '../src/learning-workbench.mjs';

const read=path=>readFileSync(fileURLToPath(new URL(path,import.meta.url)),'utf8');
import {
  C64_POSITION_LESSON,c64PositionStartupOwner,validC64PositionReading,c64PositionComparable,c64PositionChangeText,c64PositionText,c64PositionPanels,
  measuredC64Positions,acceptC64PositionSample,c64PositionReadingsEnded,
} from '../src/learning-workbench.mjs';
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

// ===========================================================================================================
// c64-position: measured sprite position (pure validation, acceptance and wiring). Readings here are deterministic fixtures
// standing in for adapter observations. They are not emulator output: the real measurement is covered by
// c64-learning-background.test.mjs (the real tests there). The fixture numbers are arbitrary and unrelated to the lesson's
// START_X values, so a passing test cannot come from the source or from a value hardcoded in the implementation.
// ===========================================================================================================
const POSITION_LESSON='c64-position';
const positionLesson=lessonById(POSITION_LESSON);
const POS_FILE='lesson-c64-position--0123456789abcdef0123456789abcdef';
const posFields=(over={})=>({x:200,y:120,spriteWidth:18,spriteHeight:17,pixels:150,window:{x:36,y:36,width:320,height:200},cells:985,frame:6,firstFrame:5,generation:5,width:392,height:272,...over});
const posReading=(over={})=>({lessonId:POSITION_LESSON,fileId:POS_FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,...posFields(),...over});
// The changed run moved right by 17 pixels (not the lesson's number).
const posEdited=(over={})=>posReading({epoch:4,binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE,x:217,generation:6,...over});
const posScope={lesson:positionLesson,fileId:POS_FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,originalSourceHash:ORIGINAL_SOURCE,editedSourceHash:EDITED_SOURCE,currentEdited:true};
const POS_NOT_MEASURED='sprite not measured. No valid unique painted-sprite reading arrived for this exact build.';
const POS_NOTE='Measured from the painted sprite pixels in the running chips emulator (native 392 × 272 frame, border included), not from a VIC-II register or the source text. These are frame pixels, not VIC-II coordinates.';
const POS_ORIGINAL_LINE='Original run: sprite left edge at painted-frame x 200, top edge at y 120 (18 × 17 px, 150 sprite pixels)';
const POS_EDITED_LINE='Changed run: sprite left edge at painted-frame x 217, top edge at y 120 (18 × 17 px, 150 sprite pixels)';
const POS_CHANGE_LINE='Right 17 px · (200, 120) → (217, 120) · Δx +17, Δy 0';

test('c64-position: the lesson is a separate C64 lesson tied to the example by text only',()=>{
  assert.equal(C64_POSITION_LESSON,POSITION_LESSON);
  assert.ok(positionLesson);
  assert.equal(positionLesson.machineId,'c64');
  assert.equal(positionLesson.sample,'firefly-field.asm');
  assert.notEqual(positionLesson.id,c64.id);
  assert.equal(c64PositionStartupOwner(POSITION_LESSON,POS_FILE,3),`learning:${POSITION_LESSON}:${POS_FILE}:3`);
  assert.ok(c64PositionStartupOwner(POSITION_LESSON,POS_FILE,123456).length<=120);
  assert.ok(read('../src/examples/firefly-field.asm').includes(positionLesson.from));
});

test('c64-position: readings need strict sprite bounds inside the native frame, a 320 x 200 window and two early painted frames',()=>{
  for(const good of [posReading(),posEdited(),posReading({x:1,y:1}),posReading({x:367,spriteWidth:24}),posReading({y:250,spriteHeight:21}),
    posReading({spriteWidth:1,spriteHeight:1,pixels:1}),posReading({spriteWidth:24,spriteHeight:21,pixels:504}),
    posReading({window:{x:72,y:72,width:320,height:200}}),posReading({window:{x:0,y:0,width:320,height:200}}),
    posReading({cells:960}),posReading({cells:1000}),posReading({frame:2,firstFrame:1}),posReading({frame:300,firstFrame:299}),posReading({epoch:0})])
    assert.equal(validC64PositionReading(good),true,JSON.stringify(good));
  for(const bad of [null,undefined,{},posReading({width:320}),posReading({width:undefined}),posReading({height:271}),
    posReading({spriteWidth:0}),posReading({spriteWidth:25}),posReading({spriteWidth:1.5}),posReading({spriteWidth:undefined}),posReading({spriteHeight:0}),posReading({spriteHeight:22}),
    posReading({pixels:0}),posReading({pixels:307}),posReading({pixels:1.5}),posReading({pixels:undefined}),posReading({spriteWidth:24,spriteHeight:21,pixels:505}),
    posReading({x:0}),posReading({x:368,spriteWidth:24}),posReading({x:374}),posReading({x:1.5}),posReading({x:'200'}),posReading({y:0}),posReading({y:251,spriteHeight:21}),posReading({y:255}),posReading({y:undefined}),
    posReading({window:undefined}),posReading({window:{x:36,y:36,width:319,height:200}}),posReading({window:{x:36,y:36,width:320,height:199}}),
    posReading({window:{x:73,y:36,width:320,height:200}}),posReading({window:{x:36,y:73,width:320,height:200}}),posReading({window:{x:-1,y:36,width:320,height:200}}),posReading({window:{x:36.5,y:36,width:320,height:200}}),
    posReading({cells:959}),posReading({cells:1001}),posReading({cells:undefined}),
    posReading({frame:1,firstFrame:1}),posReading({frame:301,firstFrame:300}),posReading({frame:6,firstFrame:6}),posReading({frame:6,firstFrame:7}),posReading({firstFrame:0}),posReading({frame:2.5}),
    posReading({generation:0}),posReading({generation:undefined}),posReading({epoch:-1}),posReading({epoch:1.5})])
    assert.equal(validC64PositionReading(bad),false,JSON.stringify(bad));
});

test('c64-position: measured text comes from the reading: not from the lesson, a constant or a fixed result',()=>{
  const seen=measuredC64Positions({...posScope,readings:{original:posReading(),edited:posEdited()}});
  assert.equal(seen.original.x,200);assert.equal(seen.edited.x,217);
  assert.equal(c64PositionText(seen),[POS_ORIGINAL_LINE,POS_EDITED_LINE,POS_CHANGE_LINE,POS_NOTE].join('\n'));
  // Other measurements give other text, including vertical, mixed and no movement, and a leftward move.
  assert.equal(c64PositionChangeText(posReading(),posReading({y:128})),'Down 8 px · (200, 120) → (200, 128) · Δx 0, Δy +8');
  assert.equal(c64PositionChangeText(posReading(),posReading({x:195})),'Left 5 px · (200, 120) → (195, 120) · Δx -5, Δy 0');
  assert.equal(c64PositionChangeText(posReading(),posReading({x:203,y:122})),'Right 3, down 2 px · (200, 120) → (203, 122) · Δx +3, Δy +2');
  assert.equal(c64PositionChangeText(posReading(),posReading({epoch:9})),'No movement · (200, 120) → (200, 120) · Δx 0, Δy 0');
  assert.match(c64PositionText({original:posReading({x:11,y:12}),edited:posEdited({x:70,y:12})}),/\nRight 59 px · \(11, 12\) → \(70, 12\) · Δx \+59, Δy 0\n/);
  // A move is claimed only against the same text window: a window shift is not sprite movement.
  const shifted=posEdited({window:{x:40,y:36,width:320,height:200}});
  assert.equal(c64PositionComparable(posReading(),shifted),false);
  assert.equal(c64PositionChangeText(posReading(),shifted),'Not compared: the two runs painted the text window at different places.');
  assert.doesNotMatch(c64PositionText({original:posReading(),edited:shifted}),/Right|Δx/);
});

test('c64-position: the implementation holds no measured position and never reads the lesson or example constants',()=>{
  const source=read('../src/learning-workbench.mjs');
  const start=source.indexOf('// ---- Guided Commodore 64 sprite position'),end=source.indexOf('// ---- Guided Commodore 64 text-window background');
  assert.ok(start>0&&end>start);
  const code=source.slice(start,end).split('\n').filter(line=>!line.trim().startsWith('//')).join('\n');
  assert.doesNotMatch(code,/START_X|START_Y|firefly-field|\$D0|0xD0|lesson\.(from|to|sample)\b|\b(160|192|32)\b|\bpalette\b|colour index/i);
});

test('c64-position: display text shows one run alone, both runs with the move, or nothing; an unmeasured run says so',()=>{
  assert.equal(c64PositionText(),'');
  assert.equal(c64PositionText({original:null,edited:null}),'');
  assert.deepEqual(c64PositionText({original:posReading()}).split('\n'),[POS_ORIGINAL_LINE,POS_NOTE]);
  const edited=c64PositionText({edited:posEdited()}).split('\n');
  assert.equal(edited[0],POS_EDITED_LINE);
  assert.ok(!edited.some(line=>/Δx|Not compared/.test(line)),'no comparison without an original reading');
  assert.equal(c64PositionText({original:posReading({x:0}),edited:posEdited({width:0})}),'','invalid readings are never displayed');
  const text=c64PositionText({originalRan:true});
  assert.equal(text,`Original run: ${POS_NOT_MEASURED}`);
  assert.doesNotMatch(text,/painted-frame x|Δx|painted sprite pixels/);
  const mixed=c64PositionText({original:posReading(),originalRan:true,editedRan:true}).split('\n');
  assert.equal(mixed[0],POS_ORIGINAL_LINE);assert.equal(mixed[1],`Changed run: ${POS_NOT_MEASURED}`);
  assert.ok(!mixed.some(line=>/Δx/.test(line)),'an unmeasured changed run gets no comparison');
  assert.equal(c64PositionText({original:posReading({frame:1}),originalRan:true}),`Original run: ${POS_NOT_MEASURED}`);
  assert.equal(c64PositionText({originalRan:false,editedRan:false}),'');
});

test('c64-position: the Rebuild ancestor is shown exactly when its result has text, in Run and Rebuild',()=>{
  const hiddenAll=c64PositionPanels();
  assert.deepEqual([hiddenAll.run.hidden,hiddenAll.rebuild.hidden,hiddenAll.startup.hidden],[true,true,true]);
  const original=c64PositionPanels({original:posReading()});
  assert.deepEqual([original.run.hidden,original.rebuild.hidden,original.startup.hidden],[false,false,false]);
  assert.doesNotMatch(original.rebuild.text,/Δx/);
  const both=c64PositionPanels({original:posReading(),edited:posEdited(),originalRan:true,editedRan:true});
  assert.equal(both.startup.hidden,false);
  assert.ok(both.rebuild.text.split('\n').includes(POS_CHANGE_LINE));
  assert.doesNotMatch(both.run.text,/Changed run|Δx/,'the Run box describes the original run only');
  const unmeasured=c64PositionPanels({originalRan:true});
  assert.equal(unmeasured.run.text,`Original run: ${POS_NOT_MEASURED}`);assert.equal(unmeasured.startup.hidden,false);
  const onlyEdited=c64PositionPanels({edited:posEdited()});
  assert.equal(onlyEdited.run.hidden,true);assert.equal(onlyEdited.startup.hidden,false);assert.doesNotMatch(onlyEdited.rebuild.text,/Δx/);
  for(const o of [null,posReading(),posReading({x:0})])for(const e of [null,posEdited(),posEdited({frame:1})])for(const oRan of [false,true])for(const eRan of [false,true]){
    const panels=c64PositionPanels({original:o,edited:e,originalRan:oRan,editedRan:eRan});
    assert.equal(panels.startup.hidden,!panels.rebuild.text);assert.equal(panels.rebuild.hidden,!panels.rebuild.text);assert.equal(panels.run.hidden,!panels.run.text);
    assert.equal(/Δx/.test(panels.rebuild.text),validC64PositionReading(o)&&validC64PositionReading(e),'a comparison needs two valid readings');
  }
});

test('c64-position: only c64-position on the Commodore 64 accepts readings; other lessons and machines never do',()=>{
  const readings={original:posReading(),edited:posEdited()};
  const accepted=[...new Set([...LEARNING_LESSONS,positionLesson])].filter(item=>{const seen=measuredC64Positions({...posScope,lesson:item,readings});return seen.original||seen.edited;}).map(item=>item.id);
  assert.deepEqual(accepted,[POSITION_LESSON]);
  for(const lesson of [{...positionLesson,machineId:'atari'},{...positionLesson,machineId:'nes'},{...positionLesson,id:'c64-other'},null])assert.deepEqual(measuredC64Positions({...posScope,lesson,readings}),none);
  assert.deepEqual(measuredC64Positions({...posScope,wrongMachine:true,readings}),none);
  // The background lesson and this one never borrow each other's readings.
  assert.deepEqual(measuredC64Positions({...posScope,lesson:c64,readings:{original:reading(),edited:editedReading()}}),none);
  assert.deepEqual(measuredC64Backgrounds({...scope,readings:{original:posReading(),edited:posEdited()}}),none);
  assert.equal(validC64BackgroundReading(posReading()),false);assert.equal(validC64PositionReading(reading()),false);
});

test('c64-position: each reading needs its own file, bytes, source digest and edit currency',()=>{
  const original=posReading(),edited=posEdited();
  const call=over=>measuredC64Positions({...posScope,readings:{original,edited},...over});
  assert.deepEqual([!!call().original,!!call().edited],[true,true]);
  assert.deepEqual([!!call({currentEdited:false}).original,!!call({currentEdited:false}).edited],[true,false]);
  assert.deepEqual([!!call({originalHash:'e'.repeat(64)}).original,!!call({originalHash:'e'.repeat(64)}).edited],[false,true]);
  assert.equal(call({originalSourceHash:'e'.repeat(64)}).original,null);
  assert.equal(call({editedHash:'e'.repeat(64)}).edited,null);
  assert.equal(call({editedSourceHash:'e'.repeat(64)}).edited,null);
  assert.equal(call({editedSourceHash:undefined}).edited,null,'the changed run must always prove its source digest');
  assert.ok(call({originalSourceHash:undefined}).original);
  assert.equal(call({readings:{original:posReading({sourceSha256:''}),edited:null}}).original,null);
  assert.equal(call({editedHash:ORIGINAL_HASH,readings:{original,edited:posReading()}}).edited,null,'identical bytes: no changed run');
  assert.deepEqual(call({fileId:'lesson-c64-position--ffffffffffffffffffffffffffffffff'}),none);
  assert.deepEqual(call({readings:{original:posReading({fileId:'other'}),edited:null}}),none);
  assert.deepEqual(call({readings:{original:posReading({lessonId:'c64-other'}),edited:null}}),none);
  assert.deepEqual(call({fileId:''}),none);assert.deepEqual(call({originalHash:'',editedHash:''}),none);assert.deepEqual(call({readings:null}),none);
  assert.equal(call({readings:{original:edited,edited:null}}).original,null);assert.equal(call({readings:{original:null,edited:original}}).edited,null);
});

// ---- Acceptance of one resolved sprite observation ----
const posBuildOf=(over={})=>({lessonId:POSITION_LESSON,fileId:POS_FILE,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,...over});
const posProgressOf=(over={})=>({lesson:positionLesson,wrongMachine:false,original:{binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE},edited:{binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE},currentEdited:true,...over});
const posEventOf=(build,over={})=>{
  const epoch=over.epoch??3;
  return {machineId:'c64',lessonId:POSITION_LESSON,fileId:POS_FILE,epoch,build,owner:c64PositionStartupOwner(POSITION_LESSON,POS_FILE,epoch),...posFields(),...over};
};
const posAccept=(over={},eventOver={},buildOver={})=>{
  const build=posBuildOf(buildOver);
  return acceptC64PositionSample({progress:posProgressOf(),link:{id:POS_FILE},event:posEventOf(build,eventOver),pinnedBuild:build,latestEpoch:eventOver.epoch??3,held:none,...over});
};

test('c64-position: an original-run observation becomes the original reading with the exact scope recorded',()=>{
  const result=posAccept();
  assert.equal(result.slot,'original');
  assert.deepEqual({...result.reading},{lessonId:POSITION_LESSON,fileId:POS_FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,x:200,y:120,spriteWidth:18,spriteHeight:17,pixels:150,
    window:{x:36,y:36,width:320,height:200},cells:985,frame:6,firstFrame:5,generation:5,width:392,height:272});
  assert.ok(Object.isFrozen(result.reading)&&Object.isFrozen(result.reading.window));
  assert.equal(posAccept({},{x:77,y:99}).reading.x,77,'the recorded position is whatever was observed');
  const event=posEventOf(posBuildOf());
  const stored=acceptC64PositionSample({progress:posProgressOf(),link:{id:POS_FILE},event,pinnedBuild:event.build,latestEpoch:3,held:none});
  event.window.x=0;event.x=1;
  assert.equal(stored.reading.window.x,36);assert.equal(stored.reading.x,200,'the stored reading shares nothing mutable with the event');
});

test('c64-position: a changed-run observation becomes the changed reading only for the current edited source',()=>{
  const edited={binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE};
  const result=posAccept({},{epoch:4,x:217},edited);
  assert.equal(result.slot,'edited');assert.equal(result.reading.x,217);assert.equal(result.reading.epoch,4);
  assert.equal(posAccept({progress:posProgressOf({currentEdited:false})},{epoch:4},edited),null);
  assert.equal(posAccept({progress:posProgressOf({edited:{binarySha256:EDITED_HASH,sourceSha256:'e'.repeat(64)}})},{epoch:4},edited),null);
  assert.equal(posAccept({progress:posProgressOf({edited:{binarySha256:'e'.repeat(64),sourceSha256:EDITED_SOURCE}})},{epoch:4},edited),null);
  assert.equal(posAccept({progress:posProgressOf({original:{binarySha256:ORIGINAL_HASH,sourceSha256:'e'.repeat(64)}})}),null);
  assert.equal(posAccept({progress:posProgressOf({edited:{binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE}})}),null,'identical bytes in both roles are ambiguous');
  assert.equal(posAccept({progress:posProgressOf({original:null,edited:null})}),null);
  assert.equal(posAccept({},{},{binarySha256:'9'.repeat(64),sourceSha256:'8'.repeat(64)}),null,'a build the model never recorded is never measured');
});

test('c64-position: machine, lesson, file, owner, epoch and build switches reject the observation',()=>{
  assert.equal(posAccept({progress:posProgressOf({wrongMachine:true})}),null);
  assert.equal(posAccept({link:null}),null);assert.equal(posAccept({link:{id:''}}),null);
  assert.equal(posAccept({link:{id:'lesson-c64-position--ffffffffffffffffffffffffffffffff'}}),null);
  assert.equal(posAccept({missing:true}),null);
  for(const machineId of ['nes','spectrum','atari2600','atari','gameboy','dos',undefined])assert.equal(posAccept({},{machineId}),null,String(machineId));
  assert.equal(posAccept({},{lessonId:'c64-other'}),null);assert.equal(posAccept({},{fileId:'other'}),null);
  assert.equal(posAccept({},{owner:c64PositionStartupOwner(POSITION_LESSON,POS_FILE,2)}),null);
  assert.equal(posAccept({},{owner:c64PositionStartupOwner('c64-other',POS_FILE,3)}),null);
  assert.equal(posAccept({},{owner:c64PositionStartupOwner('c64-background',POS_FILE,3)}),null,'a background-lesson owner is not a position owner');
  assert.equal(posAccept({},{owner:undefined}),null);
  assert.equal(posAccept({pinnedBuild:posBuildOf()}),null,'the pinned build must be the very build in the event');
  assert.equal(posAccept({pinnedBuild:undefined}),null);
  assert.equal(posAccept({},{},{lessonId:'c64-other'}),null);assert.equal(posAccept({},{},{fileId:'other'}),null);
  assert.equal(posAccept({},{},{binarySha256:''}),null);assert.equal(posAccept({},{},{sourceSha256:undefined}),null);
  // The background lesson's readings and every other catalog lesson are refused, even with matching identity.
  for(const item of LEARNING_LESSONS.filter(value=>value.id!==POSITION_LESSON)){
    const build=posBuildOf({lessonId:item.id});
    assert.equal(acceptC64PositionSample({progress:posProgressOf({lesson:item}),link:{id:POS_FILE},event:{...posEventOf(build),lessonId:item.id,owner:c64PositionStartupOwner(item.id,POS_FILE,3)},pinnedBuild:build,held:none}),null,item.id);
  }
  const positionBuild=posBuildOf();
  assert.equal(acceptC64BackgroundSample({progress:posProgressOf(),link:{id:POS_FILE},event:{...posEventOf(positionBuild),machineId:'c64'},pinnedBuild:positionBuild,held:none}),null,'the background acceptor refuses the position lesson');
});

test('c64-position: stale, late, malformed and out-of-bounds observations leave the run unmeasured',()=>{
  assert.equal(posAccept({latestEpoch:4}),null);assert.ok(posAccept({latestEpoch:3}));assert.ok(posAccept({latestEpoch:undefined}));
  assert.equal(posAccept({held:{original:posReading({epoch:5}),edited:null},latestEpoch:undefined}),null);
  assert.equal(posAccept({held:{original:posReading({epoch:3}),edited:null}}),null);
  assert.equal(posAccept({held:{original:posReading({epoch:2}),edited:null}}).reading.epoch,3);
  assert.equal(posAccept({},{epoch:-1,owner:c64PositionStartupOwner(POSITION_LESSON,POS_FILE,-1)}),null);
  assert.equal(posAccept({event:null}),null);
  for(const bad of [{x:0},{x:1.5},{y:0},{y:271},{spriteWidth:25},{spriteHeight:22},{spriteWidth:undefined},{pixels:0},{pixels:undefined},{frame:1,firstFrame:1},{frame:301},{firstFrame:6},
    {window:undefined},{window:{x:36,y:36,width:300,height:200}},{window:{x:99,y:36,width:320,height:200}},{cells:10},{cells:1001},{generation:0},{generation:undefined},{width:320},{height:0}])
    assert.equal(posAccept({},bad),null,JSON.stringify(bad));
  const none2=posAccept({},{x:0});
  const seen=measuredC64Positions({...posScope,readings:{original:none2?.reading??null,edited:null}});
  assert.deepEqual(seen,none);
  assert.equal(c64PositionText({...seen,originalRan:true}),`Original run: ${POS_NOT_MEASURED}`);
  assert.doesNotMatch(c64PositionPanels({...seen,originalRan:true,editedRan:true}).rebuild.text,/painted-frame x|Δx/);
});

test('c64-position: a stopped run clears only its own changed reading and keeps the original',()=>{
  const readings={original:posReading(),edited:posEdited()};
  const identity={machineId:'c64',lessonId:POSITION_LESSON,fileId:POS_FILE,epoch:4};
  const ended=c64PositionReadingsEnded(readings,identity);
  assert.equal(ended.edited,null);assert.equal(ended.original,readings.original);
  for(const other of [{...identity,epoch:5},{...identity,fileId:'other'},{...identity,lessonId:'c64-other'},{...identity,machineId:'nes'},{...identity,machineId:'atari2600'},null,undefined])
    assert.equal(c64PositionReadingsEnded(readings,other),readings,JSON.stringify(other));
  assert.equal(c64PositionReadingsEnded(readings,{...identity,epoch:3}),readings);
  assert.equal(c64PositionReadingsEnded({original:posReading(),edited:null},identity).original.epoch,3);
});

test('c64-position: session replay of original, changed run, stop, a later edit and a new rebuild never mixes runs',()=>{
  let held={original:null,edited:null};
  const record=(progress,build,eventOver)=>{
    const result=acceptC64PositionSample({progress,link:{id:POS_FILE},event:posEventOf(build,eventOver),pinnedBuild:build,latestEpoch:eventOver.epoch,held});
    if(result)held={...held,[result.slot]:result.reading};
    return result;
  };
  const show=progress=>{
    const seen=measuredC64Positions({lesson:positionLesson,fileId:POS_FILE,originalHash:progress.original?.binarySha256,editedHash:progress.edited?.binarySha256,
      originalSourceHash:progress.original?.sourceSha256,editedSourceHash:progress.edited?.sourceSha256,currentEdited:!!progress.edited&&progress.currentEdited===true,readings:held});
    return c64PositionPanels({...seen,originalRan:!!progress.original,
      editedRan:!!progress.edited&&progress.currentEdited===true&&progress.original.binarySha256!==progress.edited.binarySha256});
  };
  const originalOnly=posProgressOf({edited:null,currentEdited:false});
  assert.ok(record(originalOnly,posBuildOf(),{epoch:3}));
  let panels=show(originalOnly);
  assert.match(panels.run.text,/painted-frame x 200, top edge at y 120/);assert.doesNotMatch(panels.rebuild.text,/Δx/);
  const both=posProgressOf(),editedBuild=posBuildOf({binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE});
  assert.ok(record(both,editedBuild,{epoch:4,x:217,generation:6}));
  panels=show(both);
  assert.ok(panels.rebuild.text.split('\n').includes(POS_CHANGE_LINE));assert.equal(panels.startup.hidden,false);
  // Stopping the changed run drops its reading. The original stays and no move is claimed.
  const keptEdited=held.edited;
  held=c64PositionReadingsEnded(held,{machineId:'c64',lessonId:POSITION_LESSON,fileId:POS_FILE,epoch:4});
  panels=show(both);
  assert.match(panels.rebuild.text,/painted-frame x 200/);assert.ok(panels.rebuild.text.includes(`Changed run: ${POS_NOT_MEASURED}`));assert.doesNotMatch(panels.rebuild.text,/Δx/);
  // The learner edits again: the changed build is no longer current, so only the original is shown.
  held={...held,edited:keptEdited};
  panels=show(posProgressOf({currentEdited:false}));
  assert.doesNotMatch(panels.rebuild.text,/Changed run|Δx/);assert.match(panels.rebuild.text,/painted-frame x 200/);
  // A new rebuild (other bytes and digest) must not reuse the earlier changed reading.
  const rebuilt=posProgressOf({edited:{binarySha256:'f'.repeat(64),sourceSha256:'9'.repeat(64)}});
  panels=show(rebuilt);
  assert.ok(panels.rebuild.text.includes(`Changed run: ${POS_NOT_MEASURED}`));assert.doesNotMatch(panels.rebuild.text,/Δx/);
  const rebuiltBuild=posBuildOf({binarySha256:'f'.repeat(64),sourceSha256:'9'.repeat(64)});
  assert.ok(record(rebuilt,rebuiltBuild,{epoch:6,x:231,generation:9}));
  panels=show(rebuilt);
  assert.ok(panels.rebuild.text.split('\n').includes('Right 31 px · (200, 120) → (231, 120) · Δx +31, Δy 0'));
  assert.equal(record(rebuilt,rebuiltBuild,{epoch:4,x:1}),null,'an older run arriving now is refused');
});

test('c64-position: room.js arms one sprite observation only for the fresh linked c64-position run, without timers or pauses',()=>{
  const room=read('../src/room.js');
  has(room,"const ROOM_C64_POSITION_LESSON='c64-position';");
  const ownerStart=room.indexOf('const c64PositionOwner='),identityEnd=room.indexOf('const dosOwner',ownerStart);
  assert.ok(ownerStart>0&&identityEnd>ownerStart);
  const identity=room.slice(ownerStart,identityEnd);
  has(identity,"const c64PositionOwner=id==='c64'&&!autoDemo&&!bootFirmware&&!c64State&&!debugC64&&learningTag&&learningTag.lessonId===ROOM_C64_POSITION_LESSON&&typeof learningTag.fileId==='string'&&learningTag.fileId");
  has(identity,'`learning:${learningTag.lessonId}:${learningTag.fileId}:${epoch}`:null;');
  has(identity,"c64PositionOwner&&c64PositionOwner.length<=120?Object.freeze({machineId:'c64',lessonId:learningTag.lessonId,fileId:learningTag.fileId,epoch,owner:c64PositionOwner}):null");
  // The background lesson keeps its own identity and its single request.
  has(room,"const ROOM_C64_BACKGROUND_LESSON='c64-background';");
  assert.equal(room.split('observeBackgroundColor(').length-1,1);
  assert.equal(room.split('observeSpritePosition(').length-1,1);
  const gate="if(c64PositionIdentity&&current.status.state==='running'&&current.status.engine==='chips'&&current.status.firmware!=='user'&&typeof current.observeSpritePosition==='function'){";
  has(room,gate);
  const call=room.indexOf(gate);
  assert.ok(call>room.indexOf("else if(foundry?.learningProjection)learningWorkbench?.observe('started'"),'armed after the started evidence');
  const pause=room.indexOf('if(document.hidden || diskBusy || diskGuard){releaseKeyboard();current.pause(true);}',call);
  assert.ok(pause>call,'armed before the hidden-tab pause');
  const end=room.indexOf('}).catch(()=>{});',call);
  assert.ok(end>call&&end<pause);
  const block=room.slice(call,end+'}).catch(()=>{});'.length);
  has(block,"if(epoch!==runtimeEpoch||adapter!==watched||watched.status.state!=='running'||(launchPending&&!launchCurrent()))return;");
  has(block,'if(!sample||sample.width!==C64_WIDTH||sample.height!==C64_HEIGHT||!sample.sprite||!sample.window||!Number.isInteger(sample.frame)||!Number.isInteger(sample.firstFrame)||!Number.isInteger(sample.generation))return;');
  has(block,"learningWorkbench?.c64PositionSample?.({machineId:'c64',lessonId:c64PositionIdentity.lessonId,fileId:c64PositionIdentity.fileId,epoch,build:learningTag,owner:c64PositionIdentity.owner,");
  assert.ok(block.endsWith('}).catch(()=>{});'));
  for(const part of [block,identity])
    assert.doesNotMatch(part,/setTimeout|setInterval|requestAnimationFrame|\.pause\(|debugCommand|capturePlayState|restorePlayState|\bawait\b|updateWorkspace|workspaceWorkbench|controller\.|c64Workbench|settings\(|\.start\(|engine:|firmware:|\b(160|192|32)\b/);
  assert.doesNotMatch(room,/current\.start\(\{[^\n]*c64Position(Identity|Owner)/);
  has(room,"if(c64PositionIdentity&&['stopping','idle','error'].includes(status.state))learningWorkbench?.c64PositionEnded?.(c64PositionIdentity);");
  has(room,'c64PositionSample:value=>lazyLearning.real?.c64PositionSample(value),');
  has(room,'c64PositionEnded:value=>lazyLearning.real?.c64PositionEnded(value),');
  // The background and other machines' probes are untouched.
  has(room,'c64BackgroundSample:value=>lazyLearning.real?.c64BackgroundSample(value),');
  has(room,'watched.observeLanternPosition().then(sample=>{');
});

test('c64-position: the workbench routes observations through the pure acceptance, resets them before Atari 2600 and keeps the other displays intact',()=>{
  const source=read('../src/learning-workbench.mjs');
  has(source,'acceptC64PositionSample({progress,link,missing:isMissing(state),event,');
  has(source,'c64PositionReadingsEnded(c64PositionReadings,event)');
  has(source,'readings:c64PositionReadings});');
  const reset=functionBody(source,'clearPositions');
  for(const part of ['c64PositionReadings={original:null,edited:null};','c64PositionDisclosed={run:null,rebuild:null};','c64Readings={original:null,edited:null};','atari2600Readings={original:null,edited:null};','latestEpochs.clear();'])
    assert.ok(reset.includes(part),`clearPositions missing: ${part}`);
  // The new resets sit before the Atari 2600 resets, and the Atari lifecycle assertion shape is kept.
  assert.ok(reset.indexOf('c64PositionReadings={original:null,edited:null};')<reset.indexOf('atari2600Readings={original:null,edited:null};'));
  assert.ok(reset.indexOf('c64PositionDisclosed={run:null,rebuild:null};')<reset.indexOf('atari2600Disclosed={run:null,rebuild:null};'));
  // The existing panels: the same two boxes, the ancestor follows the Rebuild text, set after the other machines' rules.
  const c64Override=source.indexOf("$('learningStartup4').hidden=c64Panels.startup.hidden;"),positionOverride=source.indexOf("$('learningStartup4').hidden=c64PosPanels.startup.hidden;");
  assert.ok(c64Override>0&&positionOverride>c64Override);
  has(source,"const c64PosLesson=lesson.machineId==='c64'&&lesson.id===C64_POSITION_LESSON;");
  has(source,"if(!c64PosPanels.rebuild.hidden){text('learningStartup4Label','MEASURED STARTUP POSITION');$('learningStartup4').setAttribute('aria-label','Measured startup position');}");
  has(source,"$('learningMeasuredRun').hidden=c64PosPanels.run.hidden;text('learningMeasuredRunText',c64PosPanels.run.text);");
  has(source,"$('learningMeasuredRebuild').hidden=c64PosPanels.rebuild.hidden;text('learningMeasuredRebuildText',c64PosPanels.rebuild.text);");
  has(source,'const c64PosLinked=!progress.wrongMachine&&!!linkOf(state)&&!isMissing(state);');
  has(source,'originalRan:c64PosLinked&&!!progress.original,');
  has(source,'c64PositionSample,c64PositionEnded};');
  // The background lesson's wiring and exports are unchanged.
  has(source,'c64BackgroundSample,c64BackgroundEnded,snapshot:()=>current().progress,atari2600PositionSample,atari2600PositionEnded');
  has(source,"const c64Lesson=lesson.machineId==='c64'&&lesson.id===C64_BACKGROUND_LESSON;");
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
  // Checked structurally inside the C64 start options, so later opt-in options appended after them do not break these checks.
  const startCall=room.indexOf("...(id==='c64'?{inputMode:c64InputMode");
  assert.ok(startCall>0,'the C64 start options exist');
  const c64Start=room.slice(startCall,room.indexOf("...(id==='atari2600'?{",startCall));
  assert.ok(c64Start.length>0&&c64Start.length<600,'the C64 start options are one bounded expression');
  has(c64Start,'c64Workbench.settings(preferNative)');
  has(c64Start,'...(c64State?{state:c64State}');
  has(c64Start,"...(debugC64?{debug:true,launch:'run'}");
  // The optional VICE probe is opt-in only: the flag is added solely when viceProbeC64 is explicitly enabled, and defaults to off.
  has(c64Start,'...(viceProbeC64?{viceProbe:true}');
  assert.equal(c64Start.split('viceProbe:true').length-1,1,'exactly one viceProbe flag');
  assert.ok(c64Start.indexOf('...(debugC64?')<c64Start.indexOf('...(viceProbeC64?'),'the probe flag is appended after the existing options');
  assert.doesNotMatch(c64Start,/viceProbe:(?!true)/);
  has(room,'debugC64=false,viceProbeC64=false');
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
