// Pure validation tests for the ZX Spectrum spectrum-attributes measured startup colour feedback.
// Readings here are deterministic fixtures standing in for adapter samples. They are not Spectrum worker output:
// the real worker run (address 0x598F, bright yellow 0x46 to bright red 0x42) is a separate manual acceptance, and
// live-browser display is not covered here. These tests never start an emulator, worker or DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {LEARNING_LESSONS} from '../src/learning-catalog.mjs';
import {
  SPECTRUM_ATTRIBUTE_LESSON,SPECTRUM_ATTRIBUTE_ADDRESS,spectrumStartupOwner,validSpectrumReading,spectrumColourName,
  spectrumChangeText,spectrumAttributeText,measuredSpectrumAttributes,acceptSpectrumSample,spectrumReadingsEnded,
  NES_POSITION_LESSON,measuredNesPositions,nesPositionText,measuredPositions,rawPositionText,
} from '../src/learning-workbench.mjs';

const read=path=>readFileSync(fileURLToPath(new URL(path,import.meta.url)),'utf8');
const lessonOf=id=>LEARNING_LESSONS.find(item=>item.id===id);
const spectrum=lessonOf(SPECTRUM_ATTRIBUTE_LESSON);
const FILE='lesson-spectrum-attributes--0123456789abcdef0123456789abcdef';
const ORIGINAL_HASH='a'.repeat(64),EDITED_HASH='b'.repeat(64),ORIGINAL_SOURCE='c'.repeat(64),EDITED_SOURCE='d'.repeat(64);
// Fields follow the adapter callback: {owner,frames,address,attribute,bright,flash,paper,ink}. Defaults are bright yellow 0x46.
const fields=(attribute=0x46)=>({frames:3,address:0x598f,attribute,bright:(attribute&0x40)!==0,flash:(attribute&0x80)!==0,paper:(attribute>>3)&7,ink:attribute&7});
const reading=(over={})=>({lessonId:SPECTRUM_ATTRIBUTE_LESSON,fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,...fields(),...over});
const editedReading=(over={})=>reading({epoch:4,binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE,...fields(0x42),...over});
const scope={lesson:spectrum,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,originalSourceHash:ORIGINAL_SOURCE,editedSourceHash:EDITED_SOURCE,currentEdited:true};
const none={original:null,edited:null};

test('the lesson is the single linked Spectrum attribute lesson and the example starts at the measured cell',()=>{
  assert.equal(SPECTRUM_ATTRIBUTE_LESSON,'spectrum-attributes');
  assert.equal(spectrum.machineId,'spectrum');
  assert.equal(spectrum.sample,'spectrum-lights.asm');
  assert.equal(spectrum.from,'INK EQU 6');assert.equal(spectrum.to,'INK EQU 2');
  assert.equal(SPECTRUM_ATTRIBUTE_ADDRESS,0x598f);
  assert.equal(spectrumStartupOwner(SPECTRUM_ATTRIBUTE_LESSON,FILE,3),`learning:spectrum-attributes:${FILE}:3`);
  assert.ok(spectrumStartupOwner(SPECTRUM_ATTRIBUTE_LESSON,FILE,123456).length<=120);
  // The example's first square sits at the sampled cell. This ties the address to the file; no value is read from it.
  const asm=read('../src/examples/spectrum-lights.asm');
  assert.match(asm,/^LD HL,\$598F\r?$/m);
  assert.match(asm,/^INK EQU 6\r?$/m);
});

test('readings need the exact cell, a bright byte whose fields agree, and a startup frame count',()=>{
  assert.equal(validSpectrumReading(reading()),true);
  assert.equal(validSpectrumReading(editedReading()),true);
  assert.equal(validSpectrumReading(reading({...fields(0xc6),epoch:0})),true,'flash is allowed when the byte says so');
  assert.equal(validSpectrumReading(reading({frames:60})),true);
  for(const bad of [null,undefined,{},reading({address:0x598e}),reading({address:0x5990}),reading({address:'0x598f'}),
    reading({attribute:0x06,bright:false,ink:6}),reading({attribute:0x146}),reading({attribute:70.5}),reading({attribute:'70'}),
    reading({bright:false}),reading({bright:1}),reading({ink:2}),reading({paper:1}),reading({flash:true}),
    reading({frames:0}),reading({frames:61}),reading({frames:2.5}),reading({epoch:-1}),reading({epoch:1.5})])
    assert.equal(validSpectrumReading(bad),false,JSON.stringify(bad));
});

test('colour names and text come from the reported byte, not from fixed expectations',()=>{
  assert.equal(spectrumColourName(reading()),'bright yellow');
  assert.equal(spectrumColourName(editedReading()),'bright red');
  assert.equal(spectrumColourName(reading(fields(0x44))),'bright green');
  assert.equal(spectrumColourName(reading(fields(0x40))),'black');
  const seen=measuredSpectrumAttributes({...scope,readings:{original:reading(),edited:editedReading()}});
  assert.equal(spectrumAttributeText(seen),[
    'Original run: bright yellow ink, byte 0x46',
    'Changed run: bright red ink, byte 0x42',
    'Colour changed: bright yellow → bright red · byte 0x46 → 0x42',
    'Read from attribute memory at 0x598F in the running Spectrum, not from the source text.',
  ].join('\n'));
  // Other measurements give other text, including paper and flash bits when present.
  const other=spectrumAttributeText({original:reading(fields(0x45)),edited:editedReading(fields(0xcc))});
  assert.match(other,/^Original run: bright cyan ink, byte 0x45\n/);
  assert.match(other,/Changed run: bright green ink, byte 0xCC, paper 1, flashing\n/);
  assert.match(other,/Colour changed: bright cyan → bright green · byte 0x45 → 0xCC/);
  assert.equal(spectrumChangeText(reading(),reading({epoch:9})),'Colour unchanged: byte 0x46 in both runs.');
  assert.equal(spectrumChangeText(reading(),reading(fields(0x4e))),'Same ink, other attribute bits changed: byte 0x46 → 0x4E');
});

test('display text shows one run alone, both runs with the change, or nothing',()=>{
  assert.equal(spectrumAttributeText(),'');
  assert.equal(spectrumAttributeText({original:null,edited:null}),'');
  const one=spectrumAttributeText({original:reading()}).split('\n');
  assert.equal(one[0],'Original run: bright yellow ink, byte 0x46');
  assert.equal(one.length,2);
  assert.doesNotMatch(one.join('\n'),/changed|→/i);
  assert.match(spectrumAttributeText({edited:editedReading()}).split('\n')[0],/^Changed run: bright red ink, byte 0x42$/);
  // Invalid readings are never displayed.
  assert.equal(spectrumAttributeText({original:reading({attribute:0x06,bright:false,ink:6}),edited:editedReading({address:0})}),'');
});

test('a completed run with no valid reply is shown as not measured, never as a colour',()=>{
  const text=spectrumAttributeText({originalRan:true});
  assert.equal(text,'Original run: colour not measured. No valid startup reading arrived for this exact build.');
  assert.doesNotMatch(text,/\bbright\b|byte 0x|\byellow\b|\bred\b|0x598F/);
  // An original that was measured keeps its colour while the changed run, which got no reply, is flagged on its own.
  const mixed=spectrumAttributeText({original:reading(),originalRan:true,editedRan:true}).split('\n');
  assert.equal(mixed[0],'Original run: bright yellow ink, byte 0x46');
  assert.match(mixed[1],/^Changed run: colour not measured\./);
  assert.ok(!mixed.some(line=>/Colour (changed|unchanged)/.test(line)));
  // An invalid reply counts as no reply.
  assert.match(spectrumAttributeText({original:reading({frames:0}),originalRan:true}),/^Original run: colour not measured\./);
  // Nothing ran: nothing is claimed.
  assert.equal(spectrumAttributeText({originalRan:false,editedRan:false}),'');
});

test('lesson identifiers: only spectrum-attributes on the Spectrum accepts readings',()=>{
  const readings={original:reading(),edited:editedReading()};
  const accepted=LEARNING_LESSONS.filter(item=>{const seen=measuredSpectrumAttributes({...scope,lesson:item,readings});return seen.original||seen.edited;}).map(item=>item.id);
  assert.deepEqual(accepted,['spectrum-attributes']);
  assert.deepEqual(measuredSpectrumAttributes({...scope,lesson:{...spectrum,machineId:'nes'},readings}),none);
  assert.deepEqual(measuredSpectrumAttributes({...scope,lesson:{...spectrum,id:'spectrum-other'},readings}),none);
  assert.deepEqual(measuredSpectrumAttributes({...scope,lesson:null,readings}),none);
  assert.deepEqual(measuredSpectrumAttributes({...scope,wrongMachine:true,readings}),none);
});

test('original and edited truth: each reading needs its own file, bytes, source digest and edit currency',()=>{
  const original=reading(),edited=editedReading();
  const call=over=>measuredSpectrumAttributes({...scope,readings:{original,edited},...over});
  assert.deepEqual([!!call().original,!!call().edited],[true,true]);
  // The edit changed again after the run (late source edit): the changed reading goes, the original stays.
  assert.deepEqual([!!call({currentEdited:false}).original,!!call({currentEdited:false}).edited],[true,false]);
  // Rebuilt bytes or a different source digest: the old readings no longer apply.
  assert.deepEqual([!!call({originalHash:'e'.repeat(64)}).original,!!call({originalHash:'e'.repeat(64)}).edited],[false,true]);
  assert.equal(call({originalSourceHash:'e'.repeat(64)}).original,null);
  assert.equal(call({editedHash:'e'.repeat(64)}).edited,null);
  assert.equal(call({editedSourceHash:'e'.repeat(64)}).edited,null);
  // The changed run must always prove its source digest. The original may lack a recorded one.
  assert.equal(call({editedSourceHash:undefined}).edited,null);
  assert.ok(call({originalSourceHash:undefined}).original);
  // A reading without its own digest is never shown.
  assert.equal(call({readings:{original:reading({sourceSha256:''}),edited:null}}).original,null);
  // Identical bytes in both roles: no changed run exists.
  assert.equal(call({editedHash:ORIGINAL_HASH,readings:{original,edited:reading()}}).edited,null);
  // Another file never borrows a reading. Missing identity fails closed.
  assert.deepEqual(call({fileId:'lesson-spectrum-attributes--ffffffffffffffffffffffffffffffff'}),none);
  assert.deepEqual(call({readings:{original:reading({fileId:'other'}),edited:null}}),none);
  assert.deepEqual(call({readings:{original:reading({lessonId:'nes-palette'}),edited:null}}),none);
  assert.deepEqual(call({fileId:''}),none);
  assert.deepEqual(call({originalHash:'',editedHash:''}),none);
  assert.deepEqual(call({readings:null}),none);
  // Roles are not interchangeable: an edited-build reading in the original slot is rejected by hash.
  assert.equal(call({readings:{original:edited,edited:null}}).original,null);
});

// ---- Acceptance of one completed reply ----
const buildOf=(over={})=>({lessonId:SPECTRUM_ATTRIBUTE_LESSON,fileId:FILE,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,...over});
const progressOf=(over={})=>({lesson:spectrum,wrongMachine:false,original:{binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE},edited:{binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE},currentEdited:true,...over});
const eventOf=(build,over={})=>{
  const epoch=over.epoch??3;
  return {machineId:'spectrum',lessonId:SPECTRUM_ATTRIBUTE_LESSON,fileId:FILE,epoch,build,owner:spectrumStartupOwner(SPECTRUM_ATTRIBUTE_LESSON,FILE,epoch),...fields(),...over};
};
const accept=(over={},eventOver={},buildOver={})=>{
  const build=buildOf(buildOver);
  return acceptSpectrumSample({progress:progressOf(),link:{id:FILE},event:eventOf(build,eventOver),pinnedBuild:build,latestEpoch:eventOver.epoch??3,held:none,...over});
};

test('an original-run reply becomes the original reading with the exact scope recorded',()=>{
  const result=accept();
  assert.equal(result.slot,'original');
  assert.deepEqual({...result.reading},{lessonId:SPECTRUM_ATTRIBUTE_LESSON,fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE,frames:3,address:0x598f,attribute:0x46,bright:true,flash:false,paper:0,ink:6});
  assert.ok(Object.isFrozen(result.reading));
});

test('an edited-run reply becomes the changed reading only for the current edited source',()=>{
  const edited={binarySha256:EDITED_HASH,sourceSha256:EDITED_SOURCE};
  const result=accept({},{epoch:4,...fields(0x42)},edited);
  assert.equal(result.slot,'edited');assert.equal(result.reading.attribute,0x42);assert.equal(result.reading.ink,2);
  // Late source edit: the model says the edited build is no longer current, so nothing is recorded.
  assert.equal(accept({progress:progressOf({currentEdited:false})},{epoch:4,...fields(0x42)},edited),null);
  // Late source edit that rebuilt other bytes or other source: neither digest matches the model.
  assert.equal(accept({progress:progressOf({edited:{binarySha256:EDITED_HASH,sourceSha256:'e'.repeat(64)}})},{epoch:4,...fields(0x42)},edited),null);
  assert.equal(accept({progress:progressOf({edited:{binarySha256:'e'.repeat(64),sourceSha256:EDITED_SOURCE}})},{epoch:4,...fields(0x42)},edited),null);
  // An original with a recorded different digest does not take an unrelated build.
  assert.equal(accept({progress:progressOf({original:{binarySha256:ORIGINAL_HASH,sourceSha256:'e'.repeat(64)}})}),null);
  // Identical bytes in both roles are ambiguous.
  assert.equal(accept({progress:progressOf({edited:{binarySha256:ORIGINAL_HASH,sourceSha256:ORIGINAL_SOURCE}})}),null);
  // No evidence for the build at all.
  assert.equal(accept({progress:progressOf({original:null,edited:null})}),null);
});

test('machine, lesson, file and owner switches reject the reply',()=>{
  assert.equal(accept({progress:progressOf({wrongMachine:true})}),null);
  assert.equal(accept({link:null}),null);
  assert.equal(accept({link:{id:''}}),null);
  assert.equal(accept({link:{id:'lesson-spectrum-attributes--ffffffffffffffffffffffffffffffff'}}),null);
  assert.equal(accept({missing:true}),null);
  assert.equal(accept({},{machineId:'nes'}),null);
  assert.equal(accept({},{lessonId:'nes-position'}),null);
  assert.equal(accept({},{fileId:'other'}),null);
  assert.equal(accept({},{owner:spectrumStartupOwner(SPECTRUM_ATTRIBUTE_LESSON,FILE,2)}),null);
  assert.equal(accept({},{owner:spectrumStartupOwner('nes-position',FILE,3)}),null);
  assert.equal(accept({},{owner:undefined}),null);
  // The pinned build for that run must be the very build in the event, not an equal copy or another lesson's.
  assert.equal(accept({pinnedBuild:buildOf()}),null);
  assert.equal(accept({pinnedBuild:undefined}),null);
  assert.equal(accept({},{},{lessonId:'nes-position'}),null);
  assert.equal(accept({},{},{fileId:'other'}),null);
  assert.equal(accept({},{},{binarySha256:''}),null);
  assert.equal(accept({},{},{sourceSha256:undefined}),null);
  // Every other catalog lesson is refused, even with otherwise matching identity.
  for(const item of LEARNING_LESSONS.filter(value=>value.id!==SPECTRUM_ATTRIBUTE_LESSON)){
    const build=buildOf({lessonId:item.id});
    assert.equal(acceptSpectrumSample({progress:progressOf({lesson:item}),link:{id:FILE},event:{...eventOf(build),lessonId:item.id,owner:spectrumStartupOwner(item.id,FILE,3)},pinnedBuild:build,held:none}),null,item.id);
  }
});

test('late or superseded epochs are rejected and never replace a newer reading',()=>{
  // A newer run of this file has started: this reply belongs to an older one.
  assert.equal(accept({latestEpoch:4}),null);
  assert.ok(accept({latestEpoch:3}));
  assert.ok(accept({latestEpoch:undefined}));
  // A newer reading of the same slot stays; an older or duplicate reply cannot replace it.
  assert.equal(accept({held:{original:reading({epoch:5}),edited:null},latestEpoch:undefined}),null);
  assert.equal(accept({held:{original:reading({epoch:3}),edited:null}}),null);
  // A new run of the same bytes (later epoch) refreshes the reading.
  assert.equal(accept({held:{original:reading({epoch:2}),edited:null}}).reading.epoch,3);
  // Invalid epochs never validate.
  assert.equal(accept({},{epoch:-1,owner:spectrumStartupOwner(SPECTRUM_ATTRIBUTE_LESSON,FILE,-1)}),null);
  assert.equal(accept({},{epoch:1.5,owner:spectrumStartupOwner(SPECTRUM_ATTRIBUTE_LESSON,FILE,1.5)}),null);
  // A late reply whose cell, byte fields or frame count are wrong is no reading.
  for(const bad of [{address:0x598e},{attribute:0x06,bright:false,ink:6},{ink:2},{bright:false},{frames:0},{frames:61}])
    assert.equal(accept({},bad),null,JSON.stringify(bad));
  assert.equal(accept({event:null}),null);
});

test('a stopped run clears only its own changed reading and keeps the original',()=>{
  const readings={original:reading(),edited:editedReading()};
  const identity={machineId:'spectrum',lessonId:SPECTRUM_ATTRIBUTE_LESSON,fileId:FILE,epoch:4};
  const ended=spectrumReadingsEnded(readings,identity);
  assert.equal(ended.edited,null);assert.equal(ended.original,readings.original);
  for(const other of [{...identity,epoch:5},{...identity,fileId:'other'},{...identity,lessonId:'nes-position'},{...identity,machineId:'nes'},null,undefined])
    assert.equal(spectrumReadingsEnded(readings,other),readings,JSON.stringify(other));
  // Ending the original run (epoch 3) does not drop the original reading.
  assert.equal(spectrumReadingsEnded(readings,{...identity,epoch:3}),readings);
  assert.equal(spectrumReadingsEnded({original:reading(),edited:null},identity).original.epoch,3);
});

test('machine scoping: Spectrum readings never feed NES or Game Boy output, and theirs never feed Spectrum',()=>{
  const nes=lessonOf(NES_POSITION_LESSON),ghost=lessonOf('ghost-position');
  const spectrumReadings={original:reading(),edited:editedReading()};
  assert.deepEqual(measuredNesPositions({lesson:nes,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true,positions:spectrumReadings}),none);
  assert.deepEqual(measuredPositions({lesson:ghost,fileId:FILE,originalHash:ORIGINAL_HASH,editedHash:EDITED_HASH,currentEdited:true,positions:spectrumReadings}),none);
  const nesReading={lessonId:'nes-position',fileId:FILE,epoch:3,binarySha256:ORIGINAL_HASH,index:0,tile:2,x:112,y:113,frames:2};
  assert.deepEqual(measuredSpectrumAttributes({...scope,readings:{original:nesReading,edited:null}}),none);
  assert.equal(validSpectrumReading(nesReading),false);
  // The other machines' text is unchanged.
  assert.equal(nesPositionText({original:nesReading}),'Original run: screen X 112, Y 113\nMeasured from sprite 0 in the running NES, in screen pixels.');
  assert.match(rawPositionText({original:{lessonId:'ghost-position',fileId:'f',binarySha256:ORIGINAL_HASH,oamX:80,oamY:72,screenX:72,screenY:56}}),/^Original run: OAM X 80, Y 72/);
});

test('room.js requests the Spectrum startup sample only for the linked lesson run, with identity checks',()=>{
  const room=read('../src/room.js');
  assert.match(room,/const ROOM_SPECTRUM_ATTRIBUTE_LESSON='spectrum-attributes',ROOM_SPECTRUM_ATTRIBUTE_ADDRESS=0x598f/);
  // Gated by machine, no local firmware, the learning projection of the lesson-file run, and the lesson id.
  assert.match(room,/id==='spectrum'&&!spectrumFirmware&&learningTag&&learningTag\.lessonId===ROOM_SPECTRUM_ATTRIBUTE_LESSON/);
  assert.match(room,/const learningTag=foundry\?\.learningProjection;/);
  assert.match(room,/`learning:\$\{learningTag\.lessonId\}:\$\{learningTag\.fileId\}:\$\{epoch\}`/);
  assert.match(room,/spectrumOwner\.length<=120/);
  assert.match(room,/Object\.freeze\(\{owner:spectrumIdentity\.owner,onSample/);
  assert.match(room,/sample\.owner!==spectrumIdentity\.owner\|\|sample\.address!==ROOM_SPECTRUM_ATTRIBUTE_ADDRESS/);
  assert.match(room,/epoch!==runtimeEpoch\|\|adapter!==current\|\|current\.status\.state!=='running'/);
  assert.match(room,/spectrumAttributeEnded\?\.\(spectrumIdentity\)/);
  assert.match(room,/spectrumAttributeSample:value=>lazyLearning\.real\?\.spectrumAttributeSample\(value\)/);
  // It reaches the adapter through exactly one start option, and only when the identity exists.
  assert.equal(room.split('startupAttribute:').length-1,1);
  assert.match(room,/\.\.\.\(spectrumStartupAttribute\?\{startupAttribute:spectrumStartupAttribute\}:\{\}\)/);
  // Firmware still rides the unchanged start option, and the other machines' probes keep their own conditionals.
  assert.match(room,/\.\.\.\(id==='spectrum' && spectrumFirmware && !autoDemo \? \{rom:spectrumFirmware\} : \{\}\)/);
  assert.match(room,/startupSprite:nesStartupSprite/);
  assert.match(room,/positionProbe\?\{positionProbe\}:\{\}/);
  assert.match(room,/nesPositionEnded\?\.\(nesIdentity\)/);
});

test('the workbench routes samples through the pure acceptance and leaves NES and Game Boy rendering alone',()=>{
  const source=read('../src/learning-workbench.mjs');
  assert.match(source,/acceptSpectrumSample\(\{progress,link,missing:isMissing\(state\),event,/);
  assert.match(source,/spectrumReadingsEnded\(spectrumReadings,event\)/);
  assert.match(source,/nesPositionSample,nesPositionEnded,spectrumAttributeSample,spectrumAttributeEnded,refreshStorage/);
  assert.match(source,/lesson\.machineId==='spectrum'&&lesson\.id===SPECTRUM_ATTRIBUTE_LESSON/);
  // Readings reset with the same lifecycle as the other machines.
  assert.match(source,/function clearPositions\(\)\{positions=\{original:null,edited:null\};nesPositions=\{original:null,edited:null\};/);
  assert.match(source,/spectrumReadings=\{original:null,edited:null\};/);
  // Existing outputs are still selected for their own lessons.
  assert.match(source,/nesLesson\?nesPositionText\(\{original:nesSeen\.original\}\):rawPositionText\(\{original:seen\.original\}\)/);
  assert.match(source,/nesLesson\?nesPositionText\(nesSeen\):rawPositionText\(seen\)/);
  // The Rebuild result's ancestor stays visible for Spectrum display data (a reading or a "not measured" report), with its own label.
  assert.match(source,/\$\('learningStartup4'\)\.hidden=!positionLesson&&!\(\(nesLesson\|\|spectrumLesson\)&&!!rawLines\)/);
  assert.match(source,/if\(nesLesson&&rawLines\)\{text\('learningStartup4Label','MEASURED STARTUP'\);\$\('learningStartup4'\)\.setAttribute\('aria-label','Measured startup position'\);\}/);
  assert.match(source,/if\(spectrumLesson&&rawLines\)\{text\('learningStartup4Label','MEASURED STARTUP COLOUR'\);\$\('learningStartup4'\)\.setAttribute\('aria-label','Measured startup colour'\);\}/);
  // Only the Game Boy ghost lessons draw the position plot.
  assert.match(source,/const positionLesson=lesson\.machineId==='gameboy'&&GUIDED_GHOST_SCOPE_LESSONS\.has\(lesson\.id\);/);
});
