// SPDX-License-Identifier: MIT
// Real vendored Atari800 WASM integration. These are Node, not browser tests.
// All loaded programs below are original test fixtures; no Atari ROM or game is supplied.
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {deflateSync,inflateSync,crc32} from 'node:zlib';
import {createAtari800Machine} from '../src/emulators/atari800-machine.mjs';
import {parseAtari800Media,ATARI800_MAX_MEDIA_BYTES} from '../src/emulators/atari800-media.mjs';
import {compileAtari800InWorker} from '../src/compilers/atari800-compiler-core.mjs';
const wasmBinary=await readFile(new URL('../src/vendor/atari800/atari800.wasm',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={scope:'Node-hosted real vendored WASM, not browser/device acceptance',
  runtime:process.version,core:'Atari800 7.2.1',machine:'400/800 NTSC 48K',
  firmware:'Bundled Altirra replacement OS/BASIC; no original Atari ROMs',
  wasmSha256:hash(wasmBinary),captures:[],tests:[]};
const checked=(name,body)=>test(name,async()=>{
  const entry={name,status:'running'};report.tests.push(entry);
  try {entry.evidence=await body();entry.status='passed';}
  catch(error){entry.status='failed';entry.error=error.message;throw error;}
});
after(async()=>{
  report.passed=report.tests.filter(t=>t.status==='passed').length;
  report.failed=report.tests.filter(t=>t.status!=='passed').length;
  const directory=new URL('../artifacts/atari800-disks/machine/',import.meta.url);
  await mkdir(directory,{recursive:true});await writeFile(new URL('machine-tests.json',directory),JSON.stringify(report,null,2)+'\n');
});
// Encode only the actual native framebuffer. Independent CRC verification and
// an inflated pixel round-trip guard against corrupt or fabricated PNG evidence.
async function captureFrame(filename,description,rgba) {
  const width=384,height=240,stride=width*4;
  assert.equal(rgba.length,width*height*4);
  const crc=bytes=>{
    let value=0xffffffff;
    for(const byte of bytes){value^=byte;for(let bit=0;bit<8;bit++)value=(value>>>1)^((value&1)?0xedb88320:0);}
    return (value^0xffffffff)>>>0;
  };
  const chunk=(type,data)=>{
    const result=Buffer.alloc(data.length+12);result.writeUInt32BE(data.length);result.write(type,4);
    Buffer.from(data).copy(result,8);result.writeUInt32BE(crc(result.subarray(4,-4)),result.length-4);return result;
  };
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
  const rows=Buffer.alloc(height*(stride+1));
  for(let y=0;y<height;y++)Buffer.from(rgba.subarray(y*stride,(y+1)*stride)).copy(rows,y*(stride+1)+1);
  const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),
    chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
  const directory=new URL('../artifacts/atari800-disks/machine/',import.meta.url);
  await mkdir(directory,{recursive:true});const file=new URL(filename,directory);await writeFile(file,png);
  const saved=await readFile(file),data=[],types=[];
  assert.deepEqual(saved.subarray(0,8),Buffer.from([137,80,78,71,13,10,26,10]));
  for(let offset=8;offset<saved.length;) {
    const length=saved.readUInt32BE(offset),end=offset+length+12;
    assert.ok(end<=saved.length,'PNG chunk bounds');
    const type=saved.toString('ascii',offset+4,offset+8);types.push(type);
    assert.equal(saved.readUInt32BE(end-4),crc32(saved.subarray(offset+4,end-4)),`${type} PNG chunk CRC`);
    if(type==='IDAT')data.push(saved.subarray(offset+8,end-4));offset=end;
  }
  assert.deepEqual(types,['IHDR','IDAT','IEND']);
  const inflated=inflateSync(Buffer.concat(data));assert.deepEqual(inflated,rows);
  const decoded=Buffer.alloc(rgba.length);
  for(let y=0;y<height;y++){
    assert.equal(inflated[y*(stride+1)],0);
    inflated.copy(decoded,y*stride,y*(stride+1)+1,(y+1)*(stride+1));
  }
  assert.equal(hash(decoded),hash(rgba),'PNG decoded pixels equal the real machine framebuffer');
  report.captures.push({file:filename,description,kind:'Node framebuffer capture, not a browser screenshot',
    width,height,rgbaSha256:hash(rgba),pngSha256:hash(saved),crcVerified:true,pixelRoundTripVerified:true});
}
const record=(start,data)=>[start&255,start>>8,(start+data.length-1)&255,(start+data.length-1)>>8,...data];
const xex=(...records)=>Uint8Array.from([255,255,...records.flat()]);
const vector=(address,target)=>record(address,[target&255,target>>8]);
const fresh=(program,options={})=>createAtari800Machine(program,{wasmBinary,...options});
const tick=(machine,count)=>{let frame;while(count>0){const batch=Math.min(count,3);frame=machine.frame(batch);count-=batch;}return frame;};
const memory=machine=>machine.inspect().memory;
function screen(machine) {
  const ram=memory(machine),address=ram[88]|ram[89]<<8;
  return Array.from(ram.subarray(address,address+960),v=>{v&=127;return String.fromCharCode(v<64?v+32:v<96?v-64:v);}).join('');
}
const punctuation={' ':[false,'Space'],'\n':[false,'Enter'],':':[true,'Semicolon'],';':[false,'Semicolon'],
  '"':[true,'Quote'],'(':[true,'Digit9'],')':[true,'Digit0'],',':[false,'Comma'],'+':[true,'Equal'],
  '-':[false,'Minus'],'*':[true,'Digit8'],'/':[false,'Slash'],'?':[true,'Slash'],'=':[false,'Equal']};
function type(machine,text) {
  for(const char of text) {
    const entry=punctuation[char]||(/^[a-z]$/i.test(char)?[false,'Key'+char.toUpperCase()]:/^[0-9]$/.test(char)?[false,'Digit'+char]:null);
    assert.ok(entry,`Test keyboard mapping missing ${JSON.stringify(char)}`);
    const [shift,code]=entry;
    if(shift)machine.key('ShiftLeft',true);
    machine.key(code,true);tick(machine,3);machine.key(code,false);
    if(shift)machine.key('ShiftLeft',false);
    tick(machine,3);
  }
}

// CPU polling a real PIA/GTIA/POKEY bus, plus a real channel-1 POKEY tone.
function inputProbe() {
  const code=[0x78,0xd8];
  const store=(address,value)=>code.push(0xa9,value,0x8d,address&255,address>>8);
  store(0xd40e,0);store(0xd302,0x38);store(0xd300,0);store(0xd302,0x3c);
  store(0xd20f,3);store(0xd200,24);store(0xd201,0xaf);
  const loop=0x2000+code.length;
  for(const [index,address] of [0xd300,0xd010,0xd01f,0xd20a,0xd209,0xd20f].entries())
    code.push(0xad,address&255,address>>8,0x8d,index,0x31);
  code.push(0x4c,loop&255,loop>>8);
  return xex(record(0x2000,code),vector(0x2e0,0x2000));
}
const inputProgram=inputProbe();
const inputs=machine=>Array.from(memory(machine).subarray(0x3100,0x3106));

checked('replacement BASIC boots offline and executes typed commands and a line-numbered program',async()=>{
  const originalFetch=globalThis.fetch;let machine;
  globalThis.fetch=()=>{throw new Error('Network fetch forbidden in offline WASM test');};
  try {
    machine=await fresh(undefined,{inputMode:'keyboard'});
    assert.equal(machine.inspect().startupFrames,120);
    assert.match(screen(machine),/Altirra 8K BASIC/);assert.match(screen(machine),/Ready/);
    type(machine,'POKE 15360,42\n');tick(machine,6);assert.equal(memory(machine)[15360],42);
    type(machine,'PRINT "DOT:";6*7\n');tick(machine,6);assert.match(screen(machine),/DOT:42/);
    type(machine,'10 POKE 15361,99\nRUN\n');tick(machine,6);assert.equal(memory(machine)[15361],99);
    assert.doesNotMatch(screen(machine),/Error-/);
    const frame=machine.frame();assert.ok(new Set(frame.rgba).size>3);
    await captureFrame('basic-dot42.png','Actual Altirra BASIC after typed PRINT \"DOT:\";6*7 and a line-numbered POKE program.',frame.rgba);
    return {startupFrames:120,fetchDisabled:true,poke:memory(machine)[15360],programResult:memory(machine)[15361],
      printed:'DOT:42',rgbaSha256:hash(frame.rgba)};
  }finally {machine?.dispose();globalThis.fetch=originalFetch;}
});

checked('BREAK interrupts an actual running BASIC loop and restores command input',async()=>{
  const machine=await fresh(undefined,{inputMode:'keyboard'});
  try {
    type(machine,'10 POKE 15362,71\n20 GOTO 20\nRUN\n');tick(machine,12);
    assert.equal(memory(machine)[15362],71);
    const before=screen(machine);
    machine.key('F7',true);tick(machine,3);machine.key('F7',false);tick(machine,6);
    const after=screen(machine);assert.notEqual(after,before);assert.match(after,/Stopped at line 20/);
    type(machine,'POKE 15362,72\n');tick(machine,6);assert.equal(memory(machine)[15362],72);
    return {loopRan:true,breakReturnedToBasic:true,commandAfterBreak:72};
  }finally {machine.dispose();}
});

checked('upstream BINLOAD executes two ordered INITAD routines, overlapping segments, and RUNAD',async()=>{
  const program=xex(record(0x3000,[0,0,0,0,0]),
    record(0x2100,[0xee,0,0x30,0xad,0,0x38,0x8d,1,0x30,0x60]),
    record(0x3800,[0x35]),vector(0x2e2,0x2100),record(0x3800,[0x62]),
    record(0x2200,[0xee,0,0x30,0xad,1,0x30,0x8d,2,0x30,0xad,0,0x38,0x8d,3,0x30,0x60]),
    vector(0x2e2,0x2200),record(0x2000,[0x78,0xd8,0xad,0,0x30,0x8d,4,0x30,0x4c,8,0x20]),vector(0x2e0,0x2000));
  const machine=await fresh(program);
  try {
    tick(machine,3);const values=[...memory(machine).slice(0x3000,0x3005)];
    assert.deepEqual(values,[2,0x35,0x35,0x62,2]);
    assert.ok(machine.inspect().startupFrames>0&&machine.inspect().startupFrames<600);
    return {xexSha256:hash(program),segments:parseAtari800Media(program).segments.length,
      startupFrames:machine.inspect().startupFrames,initCount:values[0],firstInitValue:values[1],secondInitValue:values[3],runSawInitCount:values[4]};
  }finally {machine.dispose();}
});

checked('upstream loader runs a valid XEX without RUNAD at its first segment address',async()=>{
  const machine=await fresh(xex(record(0x2400,[0xa9,0xa7,0x8d,0,0x30,0x4c,5,0x24])));
  try {tick(machine,3);assert.equal(memory(machine)[0x3000],0xa7);return {defaultEntry:0x2400,result:0xa7};}
  finally {machine.dispose();}
});

checked('a nonreturning real INITAD is bounded to 600 startup frames',async()=>{
  const program=xex(record(0x2100,[0x4c,0,0x21]),vector(0x2e2,0x2100),record(0x2000,[0x4c,0,0x20]));
  await assert.rejects(fresh(program),/initialization did not finish within 600 emulated frames/);
  return {nonreturningInit:0x2100,rejectedAfterEmulatedFrames:600};
});

checked('joystick, trigger and console chords release through actual hardware reads',async()=>{
  const machine=await fresh(inputProgram);
  try {
    tick(machine,3);assert.deepEqual(inputs(machine).slice(0,3),[255,1,7]);
    machine.key('ArrowUp',true);machine.key('ArrowLeft',true);machine.key('Space',true);
    machine.key('F2',true);machine.key('F3',true);machine.key('F4',true);tick(machine,2);
    assert.deepEqual(inputs(machine).slice(0,3),[250,0,0]);
    machine.key('ArrowUp',false);machine.key('F3',false);tick(machine,2);
    assert.deepEqual(inputs(machine).slice(0,3),[251,0,2]);
    machine.releaseKeys();tick(machine,2);assert.deepEqual(inputs(machine).slice(0,3),[255,1,7]);
    machine.key('Enter',true);tick(machine,2);assert.equal(inputs(machine)[2],6);
    machine.setInputMode('keyboard');tick(machine,2);assert.deepEqual(inputs(machine).slice(0,3),[255,1,7]);
    machine.key('ArrowRight',true);tick(machine,2);assert.equal(inputs(machine)[0],255);assert.equal(inputs(machine)[4],0x87);
    machine.releaseKeys();tick(machine,2);assert.equal(inputs(machine)[5]&4,4);
    return {chordReadback:[250,0,0],releasedReadback:[255,1,7],keyboardArrowKBCODE:0x87};
  }finally {machine.dispose();}
});

checked('repeated XEX separators reach real BINLOAD and execute',async()=>{
  const program=Uint8Array.from([255,255,255,255,255,255,0,32,7,32,169,66,141,0,48,76,5,32,224,2,225,2,0,32]);
  const machine=await fresh(program);
  try{tick(machine,3);assert.equal(memory(machine)[0x3000],0x42);return {consecutiveMarkers:3,result:0x42};}
  finally{machine.dispose();}
});

checked('BASIC Caps lock can return from lowercase and graphics to uppercase',async()=>{
  const machine=await fresh(undefined,{inputMode:'keyboard'});
  const tap=(modifier)=>{
    if(modifier)machine.key(modifier,true);
    machine.key('CapsLock',true);tick(machine,3);
    machine.releaseKeys();tick(machine,3);
    return memory(machine)[0x2be];
  };
  try {
    assert.equal(memory(machine)[0x2be],64);
    assert.equal(tap(),0);
    assert.equal(tap('ShiftLeft'),64);
    assert.equal(tap('ControlLeft'),128);
    assert.equal(tap('ShiftRight'),64);
    type(machine,'POKE 1536,77\n');tick(machine,15);assert.equal(memory(machine)[1536],77);
    return {SHFLOK:[64,0,64,128,64],commandAfterCapsRestore:77};
  }finally{machine.dispose();}
});

checked('keyboard modifiers and host punctuation reach exact Atari POKEY matrix codes',async()=>{
  const machine=await fresh(inputProgram,{inputMode:'keyboard'});
  const cases=[['KeyA',[],0x3f],['KeyA',['ShiftLeft'],0x7f],['KeyA',['ControlLeft'],0xbf],
    ['KeyA',['ShiftRight','ControlRight'],0xff],['Digit1',['ShiftLeft'],0x5f],['Digit2',['ShiftLeft'],0x75],
    ['Digit8',['ShiftLeft'],0x07],['Digit9',['ShiftLeft'],0x70],['Digit0',['ShiftLeft'],0x72],
    ['Quote',[],0x73],['Quote',['ShiftLeft'],0x5e],['Semicolon',[],0x02],['Semicolon',['ShiftLeft'],0x42],
    ['Equal',['ShiftLeft'],0x06],['Slash',['ShiftLeft'],0x66],['Backslash',[],0x46],
    ['Comma',['ShiftLeft'],0x36],['Period',['ShiftLeft'],0x37],['BracketLeft',[],0x60],
    ['ArrowUp',[],0x8e],['ArrowDown',[],0x8f],['ArrowLeft',[],0x86],['ArrowRight',[],0x87],
    ['CapsLock',[],0x3c],['CapsLock',['ShiftLeft'],0x7c],['CapsLock',['ControlLeft'],0xbc],['Insert',[],0xb7],['Insert',['ShiftLeft'],0x77],['Delete',[],0xb4],['Delete',['ShiftLeft'],0x74],['Backspace',[],0x34],['Enter',[],0x0c]];
  try {
    for(const [code,modifiers,expected] of cases) {
      machine.releaseKeys();tick(machine,2);for(const modifier of modifiers)machine.key(modifier,true);
      machine.key(code,true);tick(machine,2);const actual=inputs(machine);
      assert.equal(actual[4],expected,`${modifiers.join('+')} ${code} KBCODE`);
      assert.equal(actual[5]&4,0,`${code} must be held in SKSTAT`);
      machine.releaseKeys();tick(machine,2);assert.equal(inputs(machine)[5]&4,4,`${code} must release in SKSTAT`);
    }
    machine.key('KeyA',true);machine.key('KeyB',true);tick(machine,2);assert.equal(inputs(machine)[4],0x15);
    machine.key('KeyB',false);tick(machine,2);assert.equal(inputs(machine)[4],0x3f);
    machine.setInputMode('joystick');tick(machine,2);assert.equal(inputs(machine)[5]&4,4);
    return {matrixCases:cases.length,heldKeyFallback:true,modeChangeReleased:true};
  }finally {machine.dispose();}
});

checked('real POKEY tone supplies normalized mono PCM at fractional NTSC cadence',async()=>{
  const machine=await fresh(inputProgram);
  try {
    let count=0,min=1,max=-1;const lengths=new Set(),random=new Set();
    for(let i=0;i<120;i++) {
      const frame=machine.frame();assert.equal(frame.sampleRate,44100);assert.ok(frame.audio instanceof Float32Array);
      assert.ok(frame.audio.length===735||frame.audio.length===736);lengths.add(frame.audio.length);count+=frame.audio.length;
      for(const value of frame.audio){assert.ok(Number.isFinite(value)&&value>=-1&&value<=1);min=Math.min(min,value);max=Math.max(max,value);}
      random.add(inputs(machine)[3]);
    }
    assert.ok(max-min>0.03);assert.ok(Math.abs(count-120*44100/59.922743)<=1);assert.equal(lengths.size,2);assert.ok(random.size>20);
    return {frames:120,samples:count,sampleRate:44100,channels:1,min,max,frameSampleCounts:[...lengths].sort(),randomDistinct:random.size};
  }finally {machine.dispose();}
});

checked('original player DMA, collision latches, and DLI NMI execute in the genuine chip core',async()=>{
  const source=await readFile(new URL('fixtures/atari800-mature-hardware.asm',import.meta.url),'utf8');
  const compilerWasm=Object.fromEntries(await Promise.all(['ca65','ld65'].map(async name=>[name,await readFile(new URL(`../src/vendor/cc65/${name}.wasm`,import.meta.url))])));
  const {program}=await compileAtari800InWorker(source,{wasmBinary:compilerWasm});
  const machine=await fresh(program);
  try {
    const first=tick(machine,3),initial=memory(machine);assert.equal(initial[0x3002]&2,2);assert.equal(initial[0x3003]&1,1);assert.equal(initial[0x3004]&1,1);
    assert.equal(initial[0x3001]&0x80,0x80);
    tick(machine,3);const next=memory(machine);assert.equal((next[0x3000]-initial[0x3000])&255,3);
    machine.key('ArrowRight',true);const separated=tick(machine,3);
    assert.notEqual(hash(first.rgba),hash(separated.rgba));assert.equal(memory(machine)[0x3002]&2,2,'collision remains latched after separation');
    machine.key('Space',true);tick(machine,3);assert.equal(memory(machine)[0x3002]&2,0);assert.equal(memory(machine)[0x3003]&1,0);
    machine.key('Space',false);tick(machine,3);assert.equal(memory(machine)[0x3002]&2,0);assert.equal(memory(machine)[0x3004]&1,1);
    machine.releaseKeys();const restored=tick(machine,3);assert.equal(memory(machine)[0x3002]&2,2);assert.equal(hash(restored.rgba),hash(first.rgba));
    await captureFrame('pm-dli-overlap.png','Original PM/DLI test program: overlapping players, playfield collisions, and executing DLI NMI.',first.rgba);
    await captureFrame('pm-dli-separated.png','Same original PM/DLI program after joystick right separates the players.',separated.rgba);
    return {sourceSha256:hash(source),xexSha256:hash(program),overlap:{P0PL:initial[0x3002],P1PL:initial[0x3003],P0PF:initial[0x3004]},
      dliPerThreeFrames:3,nmist:initial[0x3001],collisionLatchClearAndRearm:true,initialRGBA:hash(first.rgba),separatedRGBA:hash(separated.rgba)};
  }finally {machine.dispose();}
});

checked('full advertised 2 MiB overlapping XEX loads through upstream BINLOAD',async()=>{
  const tail=Uint8Array.from([...record(0x2000,[0xa9,0xd3,0x8d,0,0x30,0x4c,5,0x20]),...vector(0x2e0,0x2000)]);
  const program=new Uint8Array(ATARI800_MAX_MEDIA_BYTES);program.set([255,255]);
  const stop=program.length-tail.length;
  for(let offset=2;offset<stop;) {
    let length=Math.min(0x8000,stop-offset-4);
    if(stop-offset-length-4>0&&stop-offset-length-4<5)length-=5;
    const end=0x4000+length-1;program.set([0,0x40,end&255,end>>8],offset);offset+=length+4;
  }
  program.set(tail,stop);const parsed=parseAtari800Media(program);
  const machine=await fresh(program);
  try {tick(machine,3);assert.equal(memory(machine)[0x3000],0xd3);return {bytes:program.length,segments:parsed.segments.length,result:0xd3};}
  finally {machine.dispose();}
});

checked('frame batching, snapshot isolation, input validation and disposed lifecycle',async()=>{
  const a=await fresh(inputProgram),b=await fresh(inputProgram);
  try {
    const batch=a.frame(3),chunks=[b.frame(),b.frame(),b.frame()];
    assert.equal(batch.frames,3);assert.ok(batch.rgba instanceof Uint8ClampedArray);assert.equal(batch.rgba.length,384*240*4);
    assert.equal(hash(batch.rgba),hash(chunks[2].rgba));assert.equal(batch.audio.length,chunks.reduce((sum,f)=>sum+f.audio.length,0));
    assert.deepEqual(batch.audio,Float32Array.from(chunks.flatMap(f=>[...f.audio])));
    assert.deepEqual(memory(a),memory(b));
    const rgbaHash=hash(batch.rgba),audioHash=hash(batch.audio);a.frame();assert.equal(hash(batch.rgba),rgbaHash);assert.equal(hash(batch.audio),audioHash);
    const snapshot=a.inspect();assert.equal(snapshot.memory.length,65536);snapshot.memory[0x2000]^=255;assert.notEqual(snapshot.memory[0x2000],memory(a)[0x2000]);
    for(const n of [0,4,-1,1.5,NaN,Infinity,'1'])assert.throws(()=>a.frame(n),/frame count/);
    for(const value of [1,0,null,undefined,'yes'])assert.throws(()=>a.key('Space',value),TypeError);
    assert.equal(a.key('MetaLeft',true),false);assert.throws(()=>a.setInputMode('other'),/input mode/);
    a.dispose();a.dispose();a.releaseKeys();
    for(const fn of [()=>a.frame(),()=>a.inspect(),()=>a.key('Space',true),()=>a.setInputMode('keyboard')])assert.throws(fn,/disposed/);
    await assert.rejects(fresh(inputProgram,{inputMode:'other'}),/input mode/);
    await assert.rejects(fresh(Uint8Array.from([0,1,2,3,4,5,6])),/FFFF/);
    return {batchFrames:3,rgbaBytes:batch.rgba.length,pcmSamples:batch.audio.length,snapshotsIsolated:true,disposeIdempotent:true};
  }finally {a.dispose();b.dispose();}
});
