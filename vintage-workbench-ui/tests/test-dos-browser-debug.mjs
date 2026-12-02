import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Worker} from 'node:worker_threads';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
import {createIsoFixture} from './fixtures/iso9660.mjs';

function createWorker(url){
 const worker=new Worker(new URL('./fixtures/library-v86-node-worker.mjs',import.meta.url),{workerData:{script:url.href}});
 const port={postMessage:(...args)=>worker.postMessage(...args),terminate:()=>{void worker.terminate();}};
 worker.on('message',data=>port.onmessage?.({data}));
 worker.on('error',error=>port.onerror?.(error));
 worker.on('messageerror',error=>port.onmessageerror?.(error));
 return port;
}
const fetchAsset=async path=>new Uint8Array(await readFile(new URL('../src/vendor/'+path,import.meta.url)));
const compiler=createBrowserNasmCompiler({createWorker,fetchAsset,fetchFile:async name=>new Uint8Array(await readFile(new URL('./fixtures/private-legacy-nasm/'+name,import.meta.url)))});
// Includes a real BIOS call and HLT, not only ordinary opcodes.
const source='bits 16\ncpu 8086\norg 100h\n mov ax,3\n int 0x10\n mov ax,0x1234\n inc ax\n loopback: jmp loopback\n cli\n hlt\n';
const haltSource='bits 16\ncpu 8086\norg 100h\n cli\n hlt\n nop\n';
// BIOS mode 13h setup (lines 4-5) gives a renderable VGA mode. Two ordinary breakpoint lines (7 and 9)
// in one COM segment, one RAM marker increment between them.
// Each lap runs TEST AL,AL with AL=80h (SF=1) just before A, and A is JNS wrong_path. JNS is not taken only if
// the restored arithmetic FLAGS still say SF=1, so guest control flow depends on restored flags. A wrong
// path writes 0EEh to wrong_marker and spins, so it never reaches B. Jumps are explicitly short (2 bytes);
// addresses are taken from the linker listing and checked relative to each other, not guessed.
// Lines: 8 loop_top test, 9 A jns, 10 inc byte[marker](4), 11 B nop, 12 jmp short loop_top, 13 marker, 14 wrong_marker.
const checkpointSource='bits 16\ncpu 8086\norg 100h\n mov ax,0x13\n int 0x10\n mov bx,0x1234\n mov al,0x80\n loop_top: test al,al\n a_point: jns wrong_path\n inc byte [marker]\n b_point: nop\n jmp short loop_top\n marker: db 0\n wrong_marker: db 0\n wrong_path: mov byte [wrong_marker],0xee\n wrong_spin: jmp short wrong_spin\n';
// VGA text fixture. Mode 3 (80x25 text) at A. A decoy word is written at B800:0, which is not displayed.
// The CRTC start address is programmed to 0800h words, so the intended first displayed word is at B800:1000.
// Between A and B the guest rewrites that word at B800:1000. After B it switches to mode 13h (graphics),
// where the inspector must report vgaText===null at G.
// Lines: 15 A nop, 16 rewrite cell at B800:1000, 17 B nop, 18 mov ax,13h, 19 int 10h, 20 G nop, 21 Forever spin.
const vgaTextSource=['bits 16','cpu 8086','org 100h','mov ax,3','int 10h','mov ax,0b800h','mov es,ax','mov word [es:0],1741h','mov word [es:1000h],4f42h','mov dx,3d4h','mov ax,080ch','out dx,ax','mov ax,000dh','out dx,ax','A_Point: nop','mov word [es:1000h],1e43h','B_Point: nop','mov ax,13h','int 10h','G_Point: nop','Forever: jmp short Forever'].join('\n');
const halting=process.argv.includes('--halt');
// Read-only ISO fixture: mode 13h gives a frame, then the guest opens D:\README.TXT through DOS, reads 4 bytes into buf, and stops at
// read_done (line 16). path and buf follow the 2-byte spin jump: path is 14 bytes (13 characters and a NUL), buf is at spin+16.
const isoReadSource=['bits 16','cpu 8086','org 100h','mov ax,13h','int 10h','mov ax,3d00h','mov dx,path','int 21h','mov bx,ax','mov ah,3fh','mov cx,4','mov dx,buf','int 21h','mov ah,3eh','int 21h','read_done: nop','spin: jmp short spin','path: db "D:\\README.TXT",0','buf: db 0,0,0,0'].join('\n');
const build=await compiler.compile(halting?haltSource:source,{debug:true,timeoutMs:30000});
const checkpointBuild=halting?null:await compiler.compile(checkpointSource,{debug:true,timeoutMs:30000});
const vgaTextBuild=halting?null:await compiler.compile(vgaTextSource,{debug:true,timeoutMs:30000});
const isoReadBuild=halting?null:await compiler.compile(isoReadSource,{debug:true,timeoutMs:30000});
compiler.dispose();
assert.ok(build.debugInfo?.locations.length);
let frames=0;
const adapter=createBrowserDosAdapter({fetchAsset,createWorker,onFrame(){frames++;},
 createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})});
async function paused(predicate){
 for(let i=0;i<1500;i++){
  const s=adapter.status;if(s.state==='error')throw Error(s.error);
  if(s.state==='paused'&&!s.debugBusy&&s.debug&&predicate(s.debug))return s.debug;
  await new Promise(resolve=>setTimeout(resolve,12));
 }
 assert.fail('DOS did not produce an acknowledged pause: '+JSON.stringify(adapter.status));
}
try{
 await adapter.start({program:build.program,debug:true});
 const entry=await paused(s=>s.reason==='entry');
 assert.equal(entry.pc,0x100);
 assert.ok(entry.cs>0&&entry.code);
 assert.equal(adapter.debugCommand('step'),true);
 if(process.argv.includes('--halt')){
  const cli=await paused(s=>s.pc===0x101);
  assert.equal((cli.count-entry.count)>>>0,1);
  assert.equal(adapter.debugCommand('step'),true);
  const halted=await paused(s=>s.reason==='halted');
  assert.equal(halted.pc,0x102);assert.equal(halted.atInstruction,false);
  assert.equal((halted.count-cli.count)>>>0,1);
  // A halted stop is not a program instruction fetch, so no private checkpoint may be taken.
  await assert.rejects(adapter.capturePlayState(),/program instruction|rendered a frame/);
  await assert.rejects(adapter.restorePlayState(Object.freeze(Object.create(null))),/no longer available/);
  assert.equal(adapter.status.state,'paused');assert.equal(adapter.status.debug.reason,'halted');
  console.log('DOS HLT is reported as idle, not a fake executable source stop.');
 }else{
  const mov=await paused(s=>s.pc===0x103);
  assert.equal(mov.ax,3);assert.equal((mov.count-entry.count)>>>0,1);
  const stop=build.debugInfo.locations.find(([,line])=>line===7)[0];
  assert.equal(adapter.setDebugBreakpoints([stop]),true);
  adapter.pause(false);
  const afterInt=await paused(s=>s.reason==='breakpoint'&&s.pc===stop);
  assert.equal(afterInt.ax,0x1234);assert.equal(afterInt.cs,entry.cs);
  assert.equal(adapter.debugCommand('step'),true);
  const jump=await paused(s=>s.pc===stop+1);
  assert.equal(jump.ax,0x1235);
  assert.equal(adapter.debugCommand('step'),true);
  const same=await paused(s=>s.pc===jump.pc&&s.count!==jump.count);
  assert.equal((same.count-jump.count)>>>0,1);
  assert.equal(adapter.debugCommand('inspect',0),true);
  const psp=await paused(s=>s.address===0);
  assert.deepEqual(psp.memory.slice(0,2),[0xcd,0x20]);
  adapter.pause(false);
  await new Promise(resolve=>setTimeout(resolve,200));
  assert.ok(frames>0);
  adapter.pause(true);
  assert.equal((await paused(s=>s.reason==='pause')).cs,entry.cs);
  console.log('Real NASM, DOS adapter, Worker, native v86, BIOS interrupt, VGA, segment breakpoint, stepping, and COM RAM.');

  // In-session private checkpoint regression on a fresh debug session.
  await adapter.stop();
  assert.equal(adapter.status.state,'idle');
  await adapter.start({program:checkpointBuild.program,debug:true});
  await paused(s=>s.reason==='entry');
  const at=line=>checkpointBuild.debugInfo.locations.find(([,l])=>l===line)[0];
  const pointA=at(9),incAt=at(10),pointB=at(11),jumpAt=at(12),markerAddr=jumpAt+2;
  // JNS (2 bytes) then INC byte [marker] (4 bytes), then B nop (1 byte), then JMP SHORT (2 bytes), then marker.
  assert.equal(at(8),pointA-2);assert.equal(incAt,pointA+2);
  assert.equal(pointB,pointA+6);assert.equal(jumpAt,pointB+1);
  const regs=s=>[s.ax,s.cx,s.dx,s.bx,s.sp,s.bp,s.si,s.di,s.pc,s.cs,s.flags,s.ds,s.ss];
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  // Let the guest run so a frame exists (a checkpoint needs rendered pixels), then stop with plain pause.
  adapter.pause(false);
  for(let i=0;i<500&&!(adapter.status.frames>0);i++){
   const s=adapter.status;if(s.state==='error')throw Error(s.error);
   await sleep(12);
  }
  assert.ok(adapter.status.frames>0,'No frame rendered while running: '+JSON.stringify(adapter.status));
  adapter.pause(true);
  await paused(s=>s.reason==='pause');
  const setPoints=async points=>{assert.equal(adapter.setDebugBreakpoints(points),true);await sleep(150);};
  await setPoints([pointA,pointB]);
  // Continue until an ordinary breakpoint stop at the wanted address.
  const reach=async pc=>{
   for(let i=0;i<4;i++){
    assert.equal(adapter.debugCommand('resume'),true);
    const s=await paused(x=>x.reason==='breakpoint');
    if(s.pc===pc)return s;
   }
   assert.fail('Never reached breakpoint at '+pc.toString(16));
  };
  // Read the marker byte; the inspect reply keeps registers and count.
  const readMarker=async()=>{
   const before=adapter.status.debug;
   assert.equal(adapter.debugCommand('inspect',markerAddr),true);
   const s=await paused(x=>x.address===markerAddr);
   assert.equal(s.count,before.count);assert.deepEqual(regs(s),regs(before));
   // The byte after marker is wrong_marker; it stays 0 unless JNS was wrongly taken.
   assert.equal(s.memory[1],0,'JNS took wrong_path: restored flags lost SF');
   return {sample:s,marker:s.memory[0]};
  };

  const stopA=await reach(pointA);
  const a=await readMarker();
  // TEST AL,AL with AL=80h must have set SF at A, so JNS will fall through.
  assert.equal(stopA.al??(stopA.ax&255),0x80);assert.ok((stopA.flags&0x80)!==0,'SF not set at A');
  const handle=await adapter.capturePlayState();
  // Portable export is refused in debug and leaves the paused stop untouched.
  await assert.rejects(adapter.saveState());
  assert.equal(adapter.status.state,'paused');assert.equal(adapter.status.debug.count,stopA.count);

  // A -> B: pause-only/running state cannot save or restore, and the marker moves exactly once.
  assert.equal(adapter.debugCommand('resume'),true);
  await assert.rejects(adapter.capturePlayState(),/Pause DOS/);
  await assert.rejects(adapter.restorePlayState(handle),/Pause DOS/);
  let stopB=await paused(s=>s.reason==='breakpoint'&&s.pc===pointB);
  assert.equal((stopB.count-stopA.count)>>>0,2);
  assert.equal(stopB.reason,'breakpoint');
  let b=await readMarker();
  assert.equal((b.marker-a.marker)&255,1);
  const bRegs=regs(stopB),bCount=stopB.count;

  // Forged handles are refused and keep the live stop.
  await assert.rejects(adapter.restorePlayState({}),/no longer available/);
  await assert.rejects(adapter.restorePlayState(Object.freeze(Object.create(null))),/no longer available/);
  assert.equal(adapter.status.state,'paused');assert.equal(adapter.status.debug.pc,pointB);

  for(let round=0;round<3;round++){
   // The last round changes the active breakpoints; restore must keep the current set, not the saved one.
   if(round===2){await setPoints([pointB]);}
   assert.equal(await adapter.restorePlayState(handle),true);
   // Published immediately, before any resume: the saved A stop, with A's marker.
   const st=adapter.status,now=st.debug;
   assert.equal(st.state,'paused');assert.equal(st.debugBusy,false);assert.equal(st.playStateBusy,false);
   assert.equal(now.pc,pointA);assert.equal(now.cs,stopA.cs);
   assert.deepEqual(regs(now),regs(stopA));
   assert.ok((now.flags&0x80)!==0,'Restored FLAGS lost SF at A');
   assert.equal(now.count,stopA.count);
   assert.equal(now.address,markerAddr);assert.equal(now.memory[0],a.marker);
   // Continue hits B again with the identical count and exactly one marker increment.
   assert.equal(adapter.debugCommand('resume'),true);
   stopB=await paused(s=>s.reason==='breakpoint');
   assert.equal(stopB.pc,pointB);assert.equal(stopB.count,bCount);assert.deepEqual(regs(stopB),bRegs);
   b=await readMarker();
   assert.equal((b.marker-a.marker)&255,1);
   if(round===2){
    // Only B is active now; A must not stop the next lap (5 instructions B to B: nop, jmp, test, jns, inc).
    assert.equal(adapter.debugCommand('resume'),true);
    const lap=await paused(s=>s.reason==='breakpoint');
    assert.equal(lap.pc,pointB);assert.equal((lap.count-bCount)>>>0,5);
    const m=await readMarker();
    assert.equal((m.marker-a.marker)&255,2);
    // Restore the A/B pair is not needed; the slot survives, so go back to the saved A stop once more.
    assert.equal(await adapter.restorePlayState(handle),true);
    assert.equal(adapter.status.debug.pc,pointA);assert.equal(adapter.status.debug.count,stopA.count);
   }
  }

  // A newer capture replaces the slot; the old handle is stale.
  const newer=await adapter.capturePlayState();
  assert.notEqual(newer,handle);
  await assert.rejects(adapter.restorePlayState(handle),/no longer available/);
  assert.equal(await adapter.restorePlayState(newer),true);
  assert.equal(adapter.status.debug.count,stopA.count);

  // Stop discards the checkpoint.
  await adapter.stop();
  assert.equal(adapter.status.state,'idle');assert.equal(adapter.status.playStateSupported,false);
  await assert.rejects(adapter.restorePlayState(newer),/no longer available/);
  console.log('Debug private checkpoint: breakpoint A/B restore, identical count and marker, kept breakpoints, refusals.');

  // VGA text inspector across a private checkpoint restore, on a fresh debug session.
  await adapter.start({program:vgaTextBuild.program,debug:true});
  await paused(s=>s.reason==='entry');
  const vat=line=>vgaTextBuild.debugInfo.locations.find(([,l])=>l===line)[0];
  // Listing lines: A_Point=15, B_Point=17, G_Point=20.
  const vgaA=vat(15),vgaB=vat(17),vgaG=vat(20);
  assert.ok(vgaA<vgaB&&vgaB<vgaG);
  // Set breakpoints while paused at entry and let the worker acknowledge them before any resume.
  assert.equal(adapter.setDebugBreakpoints([vgaA,vgaB,vgaG]),true);
  await sleep(150);
  const reachVga=async pc=>{
   for(let i=0;i<4;i++){
    assert.equal(adapter.debugCommand('resume'),true);
    const s=await paused(x=>x.reason==='breakpoint');
    if(s.pc===pc)return s;
   }
   assert.fail('Never reached breakpoint at '+pc.toString(16));
  };
  // Copy a plain-object text snapshot so later status updates cannot alias it.
  const textOf=s=>{
   const t=s.vgaText;
   assert.ok(t&&typeof t==='object'&&!Array.isArray(t),'vgaText must be a plain object in text mode');
   assert.ok(t.cells instanceof Uint8Array&&t.cells.length>0);
   for(const k of ['cols','rows','start','stride','split'])assert.equal(typeof t[k],'number',k);
   return {cols:t.cols,rows:t.rows,start:t.start,stride:t.stride,split:t.split,cells:Uint8Array.from(t.cells)};
  };
  const stopVgaA=await reachVga(vgaA);
  const textA=textOf(stopVgaA);
  assert.equal(textA.cols,80);
  assert.equal(textA.start,0x1000);
  assert.deepEqual(Array.from(textA.cells.slice(0,2)),[0x42,0x4f]);
  // Still paused at A: wait (bounded) for a paint before the checkpoint needs rendered pixels.
  for(let i=0;i<500&&!(adapter.status.frames>0);i++){
   const s=adapter.status;if(s.state==='error')throw Error(s.error);
   await sleep(12);
  }
  assert.ok(adapter.status.frames>0,'No frame painted while paused at A: '+JSON.stringify(adapter.status));
  assert.equal(adapter.status.state,'paused');assert.equal(adapter.status.debug.pc,vgaA);
  const vgaHandle=await adapter.capturePlayState();
  assert.equal(adapter.status.state,'paused');
  assert.deepEqual(textOf(adapter.status.debug),textA);

  // A -> B: the guest wrote a cell, so the text must differ from A.
  assert.equal(adapter.debugCommand('resume'),true);
  const stopVgaB=await paused(s=>s.reason==='breakpoint'&&s.pc===vgaB);
  const textB=textOf(stopVgaB);
  assert.equal(textB.start,0x1000);
  assert.deepEqual(Array.from(textB.cells.slice(0,2)),[0x43,0x1e]);
  assert.notDeepEqual(textB.cells,textA.cells,'Text did not change between A and B');
  // Comparing A again after reaching B: the earlier snapshot is unchanged and B is not aliased to it.
  assert.notEqual(textB.cells,textA.cells);

  for(let round=0;round<2;round++){
   assert.equal(await adapter.restorePlayState(vgaHandle),true);
   const st=adapter.status;
   assert.equal(st.state,'paused');assert.equal(st.debug.pc,vgaA);
   assert.deepEqual(textOf(st.debug),textA,'Restored A text differs from captured A');
   assert.equal(adapter.debugCommand('resume'),true);
   const againB=await paused(s=>s.reason==='breakpoint');
   assert.equal(againB.pc,vgaB);
   assert.deepEqual(textOf(againB),textB,'Text at B differs after restore');
   assert.equal(adapter.debugCommand('resume'),true);
   const againG=await paused(s=>s.reason==='breakpoint');
   assert.equal(againG.pc,vgaG);
   // Mode 13h is graphics: unsupported for the text inspector, reported explicitly as null.
   assert.equal(againG.vgaText,null);
  }
  await adapter.stop();
  assert.equal(adapter.status.state,'idle');
  console.log('Debug VGA text: A/B cell change, restore to A, B and graphics (null) again.');

  // Optional read-only ISO: only on a fresh debug COM launch, and it survives the exact private restore.
  const bytesEqual=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const isoOf=()=>createIsoFixture();
  // Every other medium, a shell, a file set and a general snapshot stay refused, and a refused start leaves the adapter idle.
  for(const extra of [{diskImage:new Uint8Array(1)},{diskImageB:new Uint8Array(1)},{hardDiskImage:new Uint8Array(1)},{shell:true},{files:[]},{snapshot:new Uint8Array(1)}])
   await assert.rejects(adapter.start({program:isoReadBuild.program,debug:true,isoImage:isoOf(),...extra}),/mounted media other than an optional read-only ISO/);
  assert.equal(adapter.status.state,'idle');
  await assert.rejects(adapter.start({program:isoReadBuild.program,debug:true,isoImage:new Uint8Array(1)}));
  assert.equal(adapter.status.state,'idle');

  await adapter.start({program:isoReadBuild.program,debug:true,isoImage:isoOf()});
  await paused(s=>s.reason==='entry');
  const iat=line=>isoReadBuild.debugInfo.locations.find(([,l])=>l===line)[0];
  const readDone=iat(16),spinAt=iat(17),bufAddr=spinAt+16;
  assert.equal(readDone+1,spinAt);
  assert.equal(adapter.setDebugBreakpoints([readDone]),true);
  await sleep(150);
  assert.equal(adapter.debugCommand('resume'),true);
  const stopRead=await paused(s=>s.reason==='breakpoint'&&s.pc===readDone);
  // The guest itself read the ISO file through DOS drive D: ("iso ").
  const readBuf=async()=>{
   assert.equal(adapter.debugCommand('inspect',bufAddr),true);
   return (await paused(s=>s.address===bufAddr)).memory.slice(0,4);
  };
  assert.deepEqual(await readBuf(),[0x69,0x73,0x6f,0x20],'Guest did not read README.TXT from the ISO');
  for(let i=0;i<500&&!(adapter.status.frames>0);i++){
   const s=adapter.status;if(s.state==='error')throw Error(s.error);
   await sleep(12);
  }
  assert.ok(adapter.status.frames>0,'No frame painted before the ISO checkpoint: '+JSON.stringify(adapter.status));
  assert.ok(bytesEqual(await adapter.exportDisk('d'),isoOf()),'Mounted D: is not the supplied ISO');
  // Portable snapshots stay refused in debug even with an ISO.
  await assert.rejects(adapter.saveState());
  const isoHandle=await adapter.capturePlayState();
  assert.equal(adapter.status.state,'paused');
  for(let round=0;round<2;round++){
   assert.equal(await adapter.restorePlayState(isoHandle),true);
   const st=adapter.status;
   assert.equal(st.state,'paused');assert.equal(st.debug.pc,readDone);assert.equal(st.debug.count,stopRead.count);
   assert.deepEqual(regs(st.debug),regs(stopRead));
   assert.ok(bytesEqual(await adapter.exportDisk('d'),isoOf()),'Restored D: differs from the supplied ISO');
   assert.deepEqual(await readBuf(),[0x69,0x73,0x6f,0x20]);
   // The restored guest runs and the host-side breakpoint set is kept.
   assert.equal(adapter.debugCommand('resume'),true);
   await sleep(100);
   adapter.pause(true);
   await paused(s=>s.reason==='pause');
  }
  await adapter.stop();
  assert.equal(adapter.status.state,'idle');
  console.log('Debug read-only ISO: guest read of D:, exact D: bytes, private checkpoint restore, other media still refused.');
 }
}finally{await adapter.dispose();}
