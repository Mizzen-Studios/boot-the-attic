// Pure validation tests for the NES nes-position measured startup feedback.
// Readings here are deterministic fixtures standing in for adapter samples. They are not NES core output:
// real WASM/worker behavior and live-browser display are covered elsewhere or not at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {LEARNING_LESSONS} from '../src/learning-catalog.mjs';
import {
  NES_POSITION_LESSON,nesStartupOwner,validNesReading,measuredNesPositions,nesShiftText,nesPositionText,
  measuredPositions,rawPositionText,
} from '../src/learning-workbench.mjs';

const lessonOf=id=>LEARNING_LESSONS.find(item=>item.id===id);
const nes=lessonOf(NES_POSITION_LESSON),ghost=lessonOf('ghost-position');
const FILE='lesson-nes-position--0123456789abcdef0123456789abcdef';
const ORIGINAL_HASH='a'.repeat(64),EDITED_HASH='b'.repeat(64);
const reading=(over={})=>({lessonId:'nes-position',fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,index:0,tile:2,x:112,y:113,frames:2,...over});
const scope={lesson:nes,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true};

test('the lesson is the single NES position lesson and keeps the Game Boy lessons separate',()=>{
  assert.equal(NES_POSITION_LESSON,'nes-position');
  assert.equal(nes.machineId,'nes');
  assert.equal(nes.sample,'lantern-patrol.asm');
  assert.equal(nesStartupOwner('nes-position',FILE,3),`learning:nes-position:${FILE}:3`);
  assert.ok(nesStartupOwner('nes-position',FILE,123456).length<=120);
});

test('readings need sprite 0, tile 2, screen-range coordinates and a startup frame count',()=>{
  assert.equal(validNesReading(reading()),true);
  assert.equal(validNesReading(reading({x:0,y:1})),true);
  assert.equal(validNesReading(reading({x:255,y:239,frames:30})),true);
  for(const bad of [null,undefined,reading({index:1}),reading({tile:3}),reading({x:-1}),reading({x:256}),reading({y:0}),reading({y:240}),
    reading({x:112.5}),reading({x:'112'}),reading({frames:0}),reading({frames:31}),reading({epoch:-1}),reading({epoch:1.5})])
    assert.equal(validNesReading(bad),false,JSON.stringify(bad));
});

test('measured values come from the reading, not a fixed expectation',()=>{
  const original=reading({x:77,y:90}),edited=reading({binarySha256:EDITED_HASH,x:109,y:90});
  const seen=measuredNesPositions({...scope,positions:{original,edited}});
  assert.equal(seen.original.x,77);assert.equal(seen.edited.x,109);
  assert.equal(nesPositionText(seen),['Original run: screen X 77, Y 90','Changed run: screen X 109, Y 90','X shift: right 32 px (Δx +32)','Measured from sprite 0 in the running NES, in screen pixels.'].join('\n'));
  // A different measurement gives a different shift.
  assert.match(nesShiftText(reading({x:200}),reading({x:150})),/^X shift: left 50 px \(Δx -50\)$/);
  assert.equal(nesShiftText(reading({x:112}),reading({x:112})),'X shift: none (Δx 0)');
  assert.equal(nesShiftText(reading({x:112,y:113}),reading({x:144,y:109})),'X shift: right 32 px (Δx +32) · Y shift: up 4 px (Δy -4)');
});

test('display text shows one run alone, both runs with the shift, or nothing',()=>{
  assert.equal(nesPositionText(),'');
  assert.equal(nesPositionText({original:null,edited:null}),'');
  assert.equal(nesPositionText({original:reading({x:5,y:6})}).split('\n')[0],'Original run: screen X 5, Y 6');
  assert.doesNotMatch(nesPositionText({original:reading()}),/shift|OAM/i);
  assert.equal(nesPositionText({edited:reading({x:9,y:8})}).split('\n')[0],'Changed run: screen X 9, Y 8');
  // Invalid readings are never displayed.
  assert.equal(nesPositionText({original:reading({tile:3}),edited:reading({index:2})}),'');
});

test('stale readings are rejected: lesson, file, hash and edit currency must all match',()=>{
  const original=reading(),edited=reading({binarySha256:EDITED_HASH,x:144});
  const call=over=>measuredNesPositions({...scope,positions:{original,edited},...over});
  assert.deepEqual([!!call().original,!!call().edited],[true,true]);
  // The edit was changed again: the changed-run reading goes, the earlier original stays.
  assert.deepEqual([!!call({currentEdited:false}).original,!!call({currentEdited:false}).edited],[true,false]);
  // Rebuilt original or edited bytes change the hash: the old readings no longer apply.
  assert.deepEqual([!!call({originalHash:'c'.repeat(64)}).original,!!call({originalHash:'c'.repeat(64)}).edited],[false,true]);
  assert.equal(call({editedHash:'d'.repeat(64)}).edited,null);
  // Identical bytes in both roles: no changed run exists.
  assert.equal(call({editedHash:ORIGINAL_HASH,positions:{original,edited:reading()}}).edited,null);
  // Another file or lesson never borrows the reading.
  assert.deepEqual(call({fileId:'lesson-nes-position--ffffffffffffffffffffffffffffffff'}),{original:null,edited:null});
  assert.deepEqual(call({positions:{original:reading({lessonId:'nes-palette'}),edited:null}}),{original:null,edited:null});
  assert.deepEqual(call({positions:{original:reading({fileId:'other'}),edited:null}}),{original:null,edited:null});
  // Missing or empty identity fails closed.
  assert.deepEqual(call({fileId:''}),{original:null,edited:null});
  assert.deepEqual(call({originalHash:'',editedHash:''}),{original:null,edited:null});
  assert.deepEqual(call({positions:null}),{original:null,edited:null});
  // Wrong machine selected: nothing is shown.
  assert.deepEqual(call({wrongMachine:true}),{original:null,edited:null});
});

test('machine scoping: NES readings never appear for a Game Boy lesson, and Game Boy readings never for NES',()=>{
  const positions={original:reading(),edited:reading({binarySha256:EDITED_HASH,x:144})};
  assert.deepEqual(measuredNesPositions({...scope,lesson:ghost,positions}),{original:null,edited:null});
  assert.deepEqual(measuredNesPositions({...scope,lesson:lessonOf('nes-palette'),positions}),{original:null,edited:null});
  assert.deepEqual(measuredNesPositions({...scope,lesson:lessonOf('nes-tile-choice'),positions}),{original:null,edited:null});
  // The Game Boy validator ignores NES lessons and NES-shaped readings (no OAM fields).
  assert.deepEqual(measuredPositions({lesson:nes,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true,positions}),{original:null,edited:null});
  // Game Boy raw OAM text is unchanged and has no NES wording.
  const gb={lessonId:'ghost-position',fileId:'f',binarySha256:ORIGINAL_HASH,oamX:80,oamY:72,screenX:72,screenY:56};
  assert.match(rawPositionText({original:gb}),/Original run: OAM X 80, Y 72/);
  assert.doesNotMatch(rawPositionText({original:gb}),/Measured from sprite 0/);
});

test('room.js requests the NES startup sample only for the linked lesson run, with identity checks',()=>{
  const room=readFileSync(fileURLToPath(new URL('../src/room.js',import.meta.url)),'utf8');
  assert.match(room,/const ROOM_NES_POSITION_LESSON='nes-position'/);
  // Gated by machine, the learning projection of the Foundry/lesson lane, and the lesson id.
  assert.match(room,/id==='nes'&&learningTag&&learningTag\.lessonId===ROOM_NES_POSITION_LESSON/);
  assert.match(room,/startupSprite:nesStartupSprite/);
  assert.match(room,/Object\.freeze\(\{index:0,tile:2,owner:nesIdentity\.owner,onSample/);
  assert.match(room,/sample\.index!==0\|\|sample\.tile!==2\|\|sample\.coordinateSpace!=='screen'/);
  assert.match(room,/epoch!==runtimeEpoch\|\|adapter!==current/);
  assert.match(room,/nesPositionEnded\?\.\(nesIdentity\)/);
  // The Game Boy probe path is still its own conditional.
  assert.match(room,/positionProbe\?\{positionProbe\}:\{\}/);
});
