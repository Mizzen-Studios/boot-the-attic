// Pure validation tests for the Atari 800 atari-position measured startup feedback in Guided Learning.
// Readings here are deterministic fixtures standing in for adapter observations. They are not output of the real
// Atari800 WASM core: the real-browser pass (x 80 to 96, column 20 to 24) is separate acceptance. These tests never
// start an emulator, worker or DOM. Fixture columns (13 and 31) are arbitrary, so a passing test cannot come from a
// source constant or a number hardcoded in the implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {LEARNING_LESSONS} from '../src/learning-catalog.mjs';
import {
  ATARI800_POSITION_LESSON,atari800StartupOwner,validAtari800Reading,atari800ShiftText,atari800PositionText,atari800Panels,
  measuredAtari800Positions,acceptAtari800Sample,atari800ReadingsEnded,
  ATARI2600_POSITION_LESSON,validAtari2600Reading,atari2600PositionText,measuredAtari2600Positions,acceptAtari2600Sample,
} from '../src/learning-workbench.mjs';

const lesson=LEARNING_LESSONS.find(item=>item.id===ATARI800_POSITION_LESSON);
const lesson2600=LEARNING_LESSONS.find(item=>item.id===ATARI2600_POSITION_LESSON);
const LESSON='atari-position';
const FILE='lesson-atari-position--0123456789abcdef0123456789abcdef';
const ORIGINAL_HASH='a'.repeat(64),EDITED_HASH='b'.repeat(64),ORIGINAL_SOURCE='c'.repeat(64),EDITED_SOURCE='d'.repeat(64);
const reading=(over={})=>({lessonId:LESSON,fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,x:52,column:13,frame:3,generation:5,width:384,height:240,...over});
const editedReading=(over={})=>reading({epoch:4,binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE,x:124,column:31,generation:6,...over});
const scope={lesson,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,originalSourceHash:ORIGINAL_SOURCE,editedSourceHash:EDITED_SOURCE,currentEdited:true};
const none={original:null,edited:null};

test('the lesson exists on the Atari 800 only',()=>{
  assert.ok(lesson);
  assert.equal(lesson.machineId,'atari');
  assert.equal(ATARI800_POSITION_LESSON,'atari-position');
  assert.equal(atari800StartupOwner(LESSON,FILE,3),`learning:${LESSON}:${FILE}:3`);
});

test('geometry: x is 4 times an integer column 0-39, in a 384 x 240 frame counted 3-300',()=>{
  for(const column of [0,1,19,39])assert.equal(validAtari800Reading(reading({column,x:4*column})),true,`column ${column}`);
  assert.equal(validAtari800Reading(reading({frame:3})),true);
  assert.equal(validAtari800Reading(reading({frame:300})),true);
  const bad={
    'old limit x 383 column 383':{x:383,column:383},
    'old limit x 383 column 95':{x:383,column:95},
    'column 40':{column:40,x:160},
    'x beyond the 160 pixel playfield':{column:39,x:160},
    'column beyond with matching x 4 times':{column:96,x:384},
    'negative column':{column:-1,x:-4},
    'x equals column':{x:13,column:13},
    'x off by one':{x:53},
    'column off by one':{column:14},
    'fractional column':{column:13.5,x:54},
    'fractional x':{x:52.5},
    'string column':{column:'13'},
    'string x':{x:'52'},
    'NaN x':{x:NaN},
    'frame below 3':{frame:2},
    'frame above 300':{frame:301},
    'fractional frame':{frame:3.5},
    'generation 0':{generation:0},
    'negative epoch':{epoch:-1},
    'fractional epoch':{epoch:1.5},
    'framebuffer width 160':{width:160},
    'framebuffer width 383':{width:383},
    'framebuffer height 192':{height:192},
    'framebuffer height 239':{height:239},
    'missing width':{width:undefined},
  };
  for(const [name,over] of Object.entries(bad))assert.equal(validAtari800Reading(reading(over)),false,name);
  for(const value of [null,undefined,0,'',{}])assert.equal(validAtari800Reading(value),false);
});

test('display copy shows only real values and says x is a native playfield pixel',()=>{
  // No reading and no run: nothing is shown.
  assert.equal(atari800PositionText(),'');
  assert.equal(atari800PositionText({original:null,edited:null}),'');
  // A run without a valid reading says "not measured" and carries no number.
  const unmeasured=atari800PositionText({originalRan:true,editedRan:true});
  assert.match(unmeasured,/^Original run: beacon not measured\./);
  assert.match(unmeasured,/\nChanged run: beacon not measured\./);
  assert.doesNotMatch(unmeasured,/\d/);
  // Invalid readings are treated as absent: their numbers never reach the screen.
  const invalid=atari800PositionText({original:reading({x:383,column:383}),edited:editedReading({x:125}),originalRan:true,editedRan:true});
  assert.doesNotMatch(invalid,/383|125|\bshift\b/i);
  assert.match(invalid,/not measured/);
  // A valid reading shows its own numbers and the playfield wording, never a framebuffer claim for x.
  const one=atari800PositionText({original:reading(),originalRan:true});
  assert.match(one,/Original run: beacon left edge at native playfield x 52 of 160, byte column 13 of 40/);
  assert.doesNotMatch(one,/shift/);
  assert.match(one,/native playfield/);
  assert.match(one,/x is a playfield pixel, not a pixel of the 384 x 240 display frame/);
  assert.doesNotMatch(one,/native x 52|framebuffer x/i);
  // A shift exists only when both runs are valid, and uses the readings' own differences.
  const both=atari800PositionText({original:reading(),edited:editedReading(),originalRan:true,editedRan:true});
  assert.match(both,/Changed run: beacon left edge at native playfield x 124 of 160, byte column 31 of 40/);
  assert.match(both,/X shift: right 72 playfield px \(Δx \+72\); byte column shift: right 18 columns \(Δcolumn \+18\)/);
  assert.equal(atari800ShiftText(editedReading(),reading()),'X shift: left 72 playfield px (Δx -72); byte column shift: left 18 columns (Δcolumn -18)');
  assert.match(atari800ShiftText(reading(),reading()),/X shift: none \(Δx 0\); byte column shift: none \(Δcolumn 0\)/);
  const edgeOnly=atari800PositionText({original:null,edited:editedReading(),originalRan:true,editedRan:true});
  assert.doesNotMatch(edgeOnly,/shift/);
  // Panels: the Rebuild ancestor is visible exactly when the Rebuild box has text.
  const empty=atari800Panels();
  assert.deepEqual([empty.run.hidden,empty.rebuild.hidden,empty.startup.hidden],[true,true,true]);
  const shown=atari800Panels({original:reading(),edited:editedReading(),originalRan:true,editedRan:true});
  assert.deepEqual([shown.run.hidden,shown.rebuild.hidden,shown.startup.hidden],[false,false,false]);
  assert.doesNotMatch(shown.run.text,/Changed run/);
});

test('visibility: stale, foreign or unmeasured readings are never shown',()=>{
  const good={original:reading(),edited:editedReading()};
  assert.deepEqual(measuredAtari800Positions({...scope,readings:good}),good);
  assert.deepEqual(measuredAtari800Positions({...scope,readings:null}),none);
  assert.deepEqual(measuredAtari800Positions({...scope,readings:none}),none);
  // Foreign file, lesson, machine or build.
  assert.deepEqual(measuredAtari800Positions({...scope,fileId:'lesson-atari-position--other',readings:good}),none);
  assert.deepEqual(measuredAtari800Positions({...scope,readings:{original:reading({fileId:'other'}),edited:editedReading({fileId:'other'})}}),none);
  assert.deepEqual(measuredAtari800Positions({...scope,readings:{original:reading({lessonId:'c64-background'}),edited:editedReading({lessonId:'c64-background'})}}),none);
  assert.deepEqual(measuredAtari800Positions({...scope,lesson:lesson2600,readings:good}),none);
  assert.deepEqual(measuredAtari800Positions({...scope,wrongMachine:true,readings:good}),none);
  assert.deepEqual(measuredAtari800Positions({...scope,fileId:'',readings:good}),none);
  assert.deepEqual(measuredAtari800Positions({...scope,readings:{original:reading({binarySha256:'e'.repeat(64)}),edited:editedReading({binarySha256:'f'.repeat(64)})}}),none);
  // Source digest must match for the changed run, and for the original when one is recorded.
  assert.equal(measuredAtari800Positions({...scope,readings:{...good,edited:editedReading({sourceSha256:'9'.repeat(64)})}}).edited,null);
  assert.equal(measuredAtari800Positions({...scope,readings:{...good,original:reading({sourceSha256:'9'.repeat(64)})}}).original,null);
  assert.equal(measuredAtari800Positions({...scope,readings:{...good,edited:editedReading({sourceSha256:''})}}).edited,null);
  // The changed run counts only for the current edit, and never when the bytes did not change.
  assert.equal(measuredAtari800Positions({...scope,currentEdited:false,readings:good}).edited,null);
  assert.equal(measuredAtari800Positions({...scope,editedHash:ORIGINAL_HASH,editedSourceHash:ORIGINAL_SOURCE,readings:{original:reading(),edited:reading()}}).edited,null);
  // A reading with invalid geometry is dropped even when every identity field matches.
  const geometry=measuredAtari800Positions({...scope,readings:{original:reading({x:383,column:383}),edited:editedReading({x:125})}});
  assert.deepEqual(geometry,none);
});

test('acceptance: a sample must come from this lesson, file, run owner, pinned build and newest epoch',()=>{
  const build=(hash,source)=>({lessonId:LESSON,fileId:FILE,binarySha256:hash,sourceSha256:source});
  const originalBuild=build(ORIGINAL_HASH,ORIGINAL_SOURCE),editedBuild=build(EDITED_HASH,EDITED_SOURCE);
  const progress={lesson,wrongMachine:false,currentEdited:true,original:{binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE},edited:{binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE}};
  const link={id:FILE};
  const event=(over={},runBuild=originalBuild,epoch=3)=>({machineId:'atari',lessonId:LESSON,fileId:FILE,epoch,build:runBuild,owner:atari800StartupOwner(LESSON,FILE,epoch),x:52,column:13,frame:3,generation:5,width:384,height:240,...over});
  const ask=(over={},ev=event(),pinnedBuild=ev?.build)=>acceptAtari800Sample({progress,link,missing:false,event:ev,pinnedBuild,latestEpoch:ev?.epoch,held:{},...over});
  const ok=ask();
  assert.equal(ok.slot,'original');
  assert.equal(ok.reading.x,52);assert.equal(ok.reading.column,13);
  assert.ok(Object.isFrozen(ok.reading));
  const changed=ask({},event({x:124,column:31},editedBuild,4));
  assert.equal(changed.slot,'edited');
  assert.equal(changed.reading.column,31);
  // Invalid geometry from the adapter never becomes a reading.
  for(const over of [{x:383,column:383},{x:160,column:40},{x:53},{width:160,height:192},{frame:2},{frame:301}])
    assert.equal(ask({},event(over)),null,JSON.stringify(over));
  // Foreign file, lesson, machine, owner, epoch or build.
  assert.equal(ask({},event({fileId:'other'})),null);
  assert.equal(ask({},event({lessonId:'c64-background'})),null);
  assert.equal(ask({},event({machineId:'atari2600'})),null);
  assert.equal(ask({},event({owner:atari800StartupOwner(LESSON,FILE,2)})),null);
  assert.equal(ask({},event({owner:'learning:other'})),null);
  assert.equal(ask({},event({epoch:-1,owner:atari800StartupOwner(LESSON,FILE,-1)})),null);
  assert.equal(ask({},event(),build(ORIGINAL_HASH,ORIGINAL_SOURCE)),null,'a build that was not the pinned one');
  assert.equal(ask({},event({build:build(ORIGINAL_HASH,ORIGINAL_SOURCE)}),originalBuild),null);
  assert.equal(ask({},event({build:null})),null);
  assert.equal(ask({},event({build:build('e'.repeat(64),ORIGINAL_SOURCE)})),null,'a build that matches neither run');
  assert.equal(ask({},null),null);
  // A run superseded by a newer one for this file is stale.
  assert.equal(ask({latestEpoch:4}),null);
  assert.equal(ask({latestEpoch:3}).slot,'original');
  // Missing or wrong-machine lesson files and an unlinked panel record nothing.
  assert.equal(ask({missing:true}),null);
  assert.equal(ask({link:null}),null);
  assert.equal(ask({link:{id:''}}),null);
  assert.equal(ask({progress:{...progress,wrongMachine:true}}),null);
  assert.equal(ask({progress:{...progress,lesson:lesson2600}}),null);
  // The changed slot needs the current edit, and identical bytes in both roles are ambiguous.
  assert.equal(ask({progress:{...progress,currentEdited:false}},event({},editedBuild,4)),null);
  assert.equal(ask({progress:{...progress,edited:progress.original}}),null);
  // An earlier or duplicate run never replaces a held reading.
  assert.equal(ask({held:{original:ok.reading}}),null);
  assert.equal(ask({held:{original:{...ok.reading,epoch:5}}}),null);
  assert.equal(ask({held:{original:{...ok.reading,epoch:2}}}).slot,'original');
});

test('the run ending drops only that run\'s changed reading',()=>{
  const readings={original:reading(),edited:editedReading()};
  const ended=atari800ReadingsEnded(readings,{machineId:'atari',lessonId:LESSON,fileId:FILE,epoch:4});
  assert.equal(ended.edited,null);
  assert.equal(ended.original,readings.original);
  for(const event of [{machineId:'atari',lessonId:LESSON,fileId:FILE,epoch:5},{machineId:'atari',lessonId:LESSON,fileId:'other',epoch:4},
    {machineId:'atari',lessonId:'c64-background',fileId:FILE,epoch:4},{machineId:'atari2600',lessonId:LESSON,fileId:FILE,epoch:4},null])
    assert.equal(atari800ReadingsEnded(readings,event),readings);
  assert.equal(atari800ReadingsEnded({original:reading(),edited:null},{machineId:'atari',lessonId:LESSON,fileId:FILE,epoch:3}).original.column,13);
});

test('the Atari 2600 validation, copy and acceptance are untouched, and the two machines do not mix',()=>{
  const lantern=(over={})=>({lessonId:'atari2600-position',fileId:'lesson-atari2600-position--x',epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,x:58,frame:2,generation:5,width:160,height:192,...over});
  assert.equal(validAtari2600Reading(lantern()),true);
  assert.equal(validAtari2600Reading(lantern({x:152})),true);
  assert.equal(validAtari2600Reading(lantern({x:153})),false);
  assert.equal(validAtari2600Reading(lantern({frame:301})),false);
  assert.equal(validAtari2600Reading(lantern({width:384,height:240})),false);
  assert.equal(atari2600PositionText({original:lantern(),originalRan:true}),
    'Original run: lantern left edge at native x 58\nMeasured from the lantern painted in the running Atari 2600 (native 160-pixel line), not from the source text.');
  // An Atari 800 beacon is not a lantern reading and a lantern is not a beacon reading.
  assert.equal(validAtari2600Reading(reading()),false);
  assert.equal(validAtari800Reading(lantern()),false);
  assert.equal(validAtari800Reading(lantern({column:13,x:52,width:384,height:240,frame:2})),false);
  assert.deepEqual(measuredAtari2600Positions({lesson:lesson2600,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true,readings:{original:reading(),edited:null}}),none);
  assert.equal(acceptAtari2600Sample({progress:{lesson},link:{id:FILE},event:{machineId:'atari',lessonId:LESSON,fileId:FILE,epoch:3}}),null);
});
