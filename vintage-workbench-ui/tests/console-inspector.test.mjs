import assert from 'node:assert/strict';
import test from 'node:test';
import {consoleDisassemble,consoleByteDeltas,consoleTileDeltas,consoleTilePixel,c64TextCell,c64TextChangedCells,drawC64Text,dosTextCell,dosTextChangedCells} from '../src/console-inspector-core.mjs';
import {bindConsoleInspector} from '../src/console-inspector.mjs';
const dosPacket=(over={})=>{
 const cells=new Uint8Array(4000);
 cells.set([0x42,0x4f],0);
 cells.set([0x43,0x1e],160);
 cells.set([0x41,0x17],320);
 return {cols:80,rows:25,start:0x1000,stride:164,split:2,cells,...over};
};
test('DOS text cell maps logical indices to offsets, including rows past the split',()=>{
 const packet=dosPacket();
 const first=dosTextCell(packet,0);
 assert.equal(first.offset,0x1000);
 assert.equal(first.code,0x42);
 assert.equal(first.attribute,0x4f);
 assert.equal(first.character,'B');
 const second=dosTextCell(packet,80);
 assert.equal(second.offset,0x10a4);
 assert.equal(second.code,0x43);
 assert.equal(second.attribute,0x1e);
 assert.equal(second.character,'C');
 const split=dosTextCell(packet,160);
 assert.equal(split.offset,0x0000);
 assert.equal(split.code,0x41);
 assert.equal(split.attribute,0x17);
 assert.equal(split.character,'A');
 assert.equal(dosTextCell(packet,-1),null);
 assert.equal(dosTextCell(packet,2000),null);
});
test('DOS text cell rejects invalid packets',()=>{
 assert.equal(dosTextCell(dosPacket({cells:new Uint8Array(3999)}),0),null);
 assert.equal(dosTextCell(dosPacket({start:0x1001}),0),null);
});
test('DOS text cell shows a placeholder for non-ASCII codes and keeps the exact byte',()=>{
 const packet=dosPacket();
 packet.cells.set([0xe9,0x07],0);
 const cell=dosTextCell(packet,0);
 assert.equal(cell.code,0xe9);
 assert.equal(cell.attribute,0x07);
 assert.notEqual(cell.character,'B');
 assert.equal(typeof cell.character,'string');
});
test('DOS text change tracking follows attributes, start shifts and geometry',()=>{
 const previous=dosPacket();
 assert.ok(dosTextChangedCells(previous,dosPacket()) instanceof Set);
 assert.equal(dosTextChangedCells(previous,dosPacket()).size,0);
 const attr=dosPacket();attr.cells[1]=0x1f;
 assert.deepEqual([...dosTextChangedCells(previous,attr)],[0]);
 const shifted=dosTextChangedCells(previous,dosPacket({start:0x1200}));
 assert.equal(shifted.size,160);
 assert.deepEqual([...shifted].sort((a,b)=>a-b),Array.from({length:160},(_,i)=>i));
 assert.equal(dosTextChangedCells(previous,dosPacket({cols:40})).size,0);
 assert.equal(dosTextChangedCells(previous,dosPacket({rows:24})).size,0);
 assert.equal(dosTextChangedCells(previous,dosPacket({cells:new Uint8Array(3999)})).size,0);
 assert.equal(dosTextChangedCells(previous,dosPacket({start:0x1201})).size,0);
});
const c64Fixture=()=>{
 const data=new Uint8Array(4056);
 data.set([0x00,0x60,0x00,0x78,6,0,0,0]);
 data[8]=0x2A;data[1008]=13;
 data[2008+0x2A*8]=0xA5;
 return data;
};
test('C64 text cell resolves screen, glyph address, colors and glyph bits',()=>{
 const data=c64Fixture();
 const cell=c64TextCell(data,0);
 assert.equal(cell.screenAddress,0x6000);
 assert.equal(cell.glyphAddress,0x7950);
 assert.equal(cell.code,0x2A);
 assert.equal(cell.color,13);
 assert.equal(cell.background,6);
 assert.equal(c64TextCell(data,-1),null);
 assert.equal(c64TextCell(data,1000),null);
 const pixels=drawC64Text(data);
 assert.equal(pixels.length,320*200*4);
 assert.deepEqual([...pixels.slice(0,4)],[169,255,159,255]);
 assert.deepEqual([...pixels.slice(4,8)],[46,44,155,255]);
});
test('C64 text change tracking follows code, color and the glyphs in use',()=>{
 const previous=c64Fixture();
 assert.equal(c64TextChangedCells(null,previous).size,0);
 assert.equal(c64TextChangedCells(previous,previous.slice()).size,0);
 const code=previous.slice();code[8+5]=0x41;
 assert.deepEqual([...c64TextChangedCells(previous,code)],[5]);
 const color=previous.slice();color[1008+7]=2;
 assert.deepEqual([...c64TextChangedCells(previous,color)],[7]);
 const shared=previous.slice();shared[8+3]=0x2A;
 const used=shared.slice();used[2008+0x2A*8+3]^=0xFF;
 assert.deepEqual([...c64TextChangedCells(shared,used)].sort((a,b)=>a-b),[0,3]);
 const unrelated=previous.slice();unrelated[2008+0x30*8]=0xFF;
 assert.equal(c64TextChangedCells(previous,unrelated).size,0);
});
test('live 6502 window shows exact bytes, branch target and the unknown instruction boundary',()=>{
 const rows=consoleDisassemble('nes',0x8000,[0xa9,0x45,0x8d,0x00,0x20,0xd0,0xf9,0x12,0xea]);
 assert.deepEqual(rows.map(x=>x.text),['LDA #$45','STA $2000','BNE $8000','.DB $12 · undecoded']);
 assert.deepEqual(rows.map(x=>x.address),[0x8000,0x8002,0x8005,0x8007]);
 assert.equal(consoleDisassemble('atari',65535,[0x4c,0,0]).length,1);
});
test('SM83, Z80 and 8086 previews use CPU-specific mnemonics and lengths',()=>{
 const render=(machine,bytes)=>consoleDisassemble(machine,0x100,bytes).map(row=>row.text);
 assert.deepEqual(render('gameboy',[0x3e,5,0xea,0,0xc0,0xcb,0x37,0x18,0xfe]),['LD A,$05','LD ($C000),A','SWAP A','JR $0107']);
 assert.deepEqual(render('spectrum',[0x3e,5,0x32,0,0x40,0xc9]),['LD A,$05','LD ($4000),A','RET']);
 assert.deepEqual(render('dos',[0xb8,3,0,0xcd,0x10,0x40,0xeb,0xfe]),['MOV AX,$0003','INT $10','INC AX','JMP $0106']);
 assert.deepEqual(render('spectrum',[0xdd,0x7e,0x10,0xea]),['LD A,(IX+16)','.DB $EA · undecoded']);
 assert.equal(consoleDisassemble('dos',0x100,[-1,2]).length,0);
});
test('snapshot deltas never mark absent bytes, and respect the console bitplane layout',()=>{
 assert.deepEqual([...consoleByteDeltas([1,0,5,-1],[1,2,0,8])],[1,2]);
 assert.equal(consoleByteDeltas(null,[5]).size,0);
 const blank=Array(32).fill(0), nes=blank.slice(), gb=blank.slice();
 nes[16]=0x80;nes[24]=0x40;gb[16]=0x80;gb[17]=0x40;
 assert.deepEqual([...consoleTileDeltas(blank,nes)],[1]);
 assert.deepEqual([...consoleTileDeltas(blank,gb)],[1]);
 for(const [tiles,isGB] of [[nes,false],[gb,true]]){
  assert.equal(consoleTilePixel(tiles,1,0,0,isGB),1);
  assert.equal(consoleTilePixel(tiles,1,0,1,isGB),2);
 }
});

test('SM83 stack offsets are signed without changing the original bytes',()=>{
 const input=[0xe8,0xff,0xf8,0x80,0xe8,0x7f,0xf8,0x00];
 const rows=consoleDisassemble('gameboy',0x100,input);
 assert.deepEqual(rows.map(row=>row.text),['ADD SP,-1','LD HL,SP-128','ADD SP,127','LD HL,SP+0']);
 assert.deepEqual(rows.flatMap(row=>row.bytes),input);
});

// ---- Paused VICE raw physical RAM in the Inspector Memory view ----
// Deterministic fakes only: a strict fake DOM (unknown ids throw, like a strict room harness) and a fake page reader.
// These are not real VICE/WASM runs. The real adapter, worker and guest-marker checks live in their own tests.
class FakeElement{
 constructor(id,tagName='div'){
  Object.assign(this,{id,tagName,hidden:false,disabled:false,value:'',checked:true,textContent:'',children:[],attrs:{},dataset:{},style:{},title:'',validity:'',listeners:{}});
 }
 addEventListener(type,listener){(this.listeners[type]??=[]).push(listener);}
 fire(type,event={}){for(const listener of this.listeners[type]??[])listener(event);}
 setAttribute(name,value){this.attrs[name]=String(value);}
 getAttribute(name){return this.attrs[name]??null;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 closest(){return null;}
 setCustomValidity(message){this.validity=message;}
 reportValidity(){return this.validity==='';}
 focus(){}
 getBoundingClientRect(){return {left:0,top:0,width:0,height:0};}
 getContext(){return null;}
}
const views=['Memory','Code','Tiles','Screen'];
const inspectorIds=['ideOutputInspectorBody','ideOutput','ideEditorDebugInspector','inspectorAddress','inspectorStatus','inspectorTilesCanvas','inspectorTileIndex',
 'inspectorFollowTile','inspectorScreenCanvas','inspectorScreenCol','inspectorScreenRow','inspectorFollowScreen','inspectorScreenAddress','inspectorScreenBtn',
 'inspectorRead','inspectorRamBack','inspectorRamNext','inspectorMemoryHint','inspectorCodeHint','inspectorMemoryTable','inspectorCodeTable',
 'inspectorTilesHint','inspectorScreenHint','inspectorScreenRead','inspectorTilesBack','inspectorTilesNext',
 ...views.flatMap(view=>['inspector'+view,'inspector'+view+'Btn'])];
const outputTabIds=['ideOutputLogTab','ideOutputDebugTab','ideOutputInspectorTab','ideOutputClose','ideOutputToggle'];
function createInspectorDom({tabs=false}={}){
 const el={};
 for(const id of [...inspectorIds,...(tabs?outputTabIds:[])])el[id]=new FakeElement(id);
 el.inspectorRead.textContent='Read RAM';el.inspectorScreenBtn.textContent='Screen';
 const document={activeElement:null,
  getElementById(id){if(!Object.hasOwn(el,id))throw new Error('Unknown element id '+id);return el[id];},
  createElement:tag=>new FakeElement(null,tag)};
 return {document,el};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const hex2=value=>value.toString(16).toUpperCase().padStart(2,'0');
const hex4=value=>value.toString(16).toUpperCase().padStart(4,'0');
const pageBytes=page=>Uint8Array.from({length:256},(_,i)=>(i*7+3+page)&255);
const tableRows=node=>node.children[0]?node.children[0].children[1].children.map(row=>row.children.map(cell=>cell.textContent)):[];
function fakeRamReader(){
 // `generation` mirrors the room's invalidation signal. restore() stands for the room changing it (a restore attempt or a reset).
 const calls=[],waiting=[],box={generation:0};
 return {calls,waiting,restore(){box.generation++;},
  access:{supported:true,get generation(){return box.generation;},read(page){calls.push(page);return new Promise((resolve,reject)=>waiting.push({page,resolve,reject}));}}};
}
const answer=(request,frames=1234,over={})=>request.resolve({page:request.page,address:request.page*256,frames,generation:1,bytes:pageBytes(request.page),...over});
function viceHarness(options){
 const dom=createInspectorDom(options),reader=fakeRamReader(),engine={name:'vice A'};
 const ctx={id:'c64',name:'Commodore 64',engine,state:'paused',current:null,source:null,busy:false,rawRam:reader.access};
 const inspector=bindConsoleInspector({document:dom.document,context:()=>ctx});
 inspector.render();
 return {...dom,ctx,inspector,reader,engine};
}
const readPage=(h,text)=>{h.el.inspectorAddress.value=text;h.el.inspectorRead.fire('click');};
const showsSample=h=>tableRows(h.el.inspectorMemoryTable).length>0;

test('VICE raw RAM: paused read shows the exact aligned page, real frame and a compact raw label',async()=>{
 const h=viceHarness();
 assert.equal(h.el.inspectorRead.textContent,'Read page');
 assert.equal(h.el.inspectorRead.disabled,false);
 assert.equal(h.el.inspectorCodeBtn.hidden,true,'no disassembly view for VICE');
 assert.match(h.el.inspectorMemoryHint.textContent,/Raw RAM.*not the CPU ROM\/I\/O view.*Pause.*Read page.*256 bytes/);
 readPage(h,'$08A5');
 assert.deepEqual(h.reader.calls,[8],'the address rounds down to its 256-byte page');
 assert.equal(h.el.inspectorAddress.value,'0800');
 assert.equal(h.el.inspectorRead.disabled,true,'one read at a time');
 assert.equal(h.el.inspectorStatus.textContent,'Reading raw RAM…');
 assert.equal(showsSample(h),false,'no row is shown before the measurement arrives');
 answer(h.reader.waiting[0]);
 await flush();
 const rows=tableRows(h.el.inspectorMemoryTable);
 assert.equal(rows.length,32);
 assert.deepEqual(rows[0],['0800','0B','12','19','20','27','2E','35','3C']);
 rows.forEach((row,r)=>{
  assert.equal(row[0],hex4(0x800+r*8));
  row.slice(1).forEach((cell,c)=>assert.equal(cell,hex2(pageBytes(8)[r*8+c])));
 });
 assert.equal(h.el.inspectorMemoryHint.textContent,'Raw RAM page $0800 · frame 1234 · not the CPU ROM/I/O view.');
 assert.doesNotMatch(h.el.inspectorStatus.textContent,/PC \$|\bSP\b|breakpoint/i);
 assert.equal(h.el.inspectorRead.disabled,false);
});

test('VICE raw RAM: Enter reads, the page buttons step by 256 bytes and the ends clamp',async()=>{
 const h=viceHarness();
 h.el.inspectorAddress.value='0000';h.el.inspectorAddress.fire('keydown',{key:'Enter',preventDefault(){}});
 answer(h.reader.waiting[0]);await flush();
 assert.equal(h.el.inspectorRamBack.disabled,true);
 assert.equal(h.el.inspectorRamNext.disabled,false);
 h.el.inspectorRamNext.fire('click');
 assert.deepEqual(h.reader.calls,[0,1]);
 assert.equal(h.el.inspectorAddress.value,'0100');
 answer(h.reader.waiting[1]);await flush();
 assert.match(h.el.inspectorMemoryHint.textContent,/page \$0100/);
 h.el.inspectorRamBack.fire('click');
 assert.deepEqual(h.reader.calls,[0,1,0]);
 answer(h.reader.waiting[2]);await flush();
 readPage(h,'FFFF');
 assert.equal(h.reader.calls.at(-1),255);
 assert.equal(h.el.inspectorAddress.value,'FF00');
 answer(h.reader.waiting[3]);await flush();
 assert.equal(tableRows(h.el.inspectorMemoryTable)[31][0],'FFF8');
 assert.equal(h.el.inspectorRamNext.disabled,true);
 assert.equal(h.el.inspectorRamBack.disabled,false);
});

test('VICE raw RAM: reads happen only on request, never in the background, and bad input sends nothing',async()=>{
 const h=viceHarness();
 for(let i=0;i<5;i++){h.inspector.render();await flush();}
 assert.deepEqual(h.reader.calls,[]);
 readPage(h,'not hex');
 assert.deepEqual(h.reader.calls,[]);
 assert.match(h.el.inspectorAddress.validity,/hex address/i);
 readPage(h,'12345');
 assert.deepEqual(h.reader.calls,[]);
 readPage(h,'0200');
 h.inspector.render();h.inspector.render();h.el.inspectorRead.fire('click');
 assert.deepEqual(h.reader.calls,[2],'a pending read blocks another request');
 answer(h.reader.waiting[0]);await flush();
 for(let i=0;i<3;i++){h.inspector.render();await flush();}
 assert.deepEqual(h.reader.calls,[2]);
});

test('VICE raw RAM: a failed or malformed reply shows a short note and no rows',async()=>{
 const h=viceHarness();
 readPage(h,'0400');
 h.reader.waiting[0].reject(new Error('C64 RAM inspection timed out; the paused session was kept.'));
 await flush();
 assert.match(h.el.inspectorStatus.textContent,/^RAM read failed: C64 RAM inspection timed out/);
 assert.equal(showsSample(h),false);
 assert.equal(h.el.inspectorRead.disabled,false);
 readPage(h,'0400');
 answer(h.reader.waiting[1],10,{page:5});
 await flush();
 assert.equal(h.el.inspectorStatus.textContent,'RAM read returned an invalid page.');
 assert.equal(showsSample(h),false);
 readPage(h,'0400');
 answer(h.reader.waiting[2],10,{bytes:new Uint8Array(255)});
 await flush();
 assert.equal(showsSample(h),false);
 readPage(h,'0400');
 answer(h.reader.waiting[3],10,{frames:-1});
 await flush();
 assert.equal(showsSample(h),false);
 readPage(h,'0400');
 answer(h.reader.waiting[4],10);
 await flush();
 assert.equal(showsSample(h),true,'a valid retry recovers');
});

test('VICE raw RAM: a reply is dropped after resume, a pause cycle or a state restore, even at the same frame',async()=>{
 const h=viceHarness();
 // Resume while the read is in flight.
 readPage(h,'0800');
 h.ctx.state='running';h.inspector.render();
 assert.equal(h.el.inspectorStatus.textContent,'Running. Pause the VICE session to read raw RAM.');
 assert.equal(h.el.inspectorRead.disabled,true);
 answer(h.reader.waiting[0],500);await flush();
 h.ctx.state='paused';h.inspector.render();
 assert.equal(showsSample(h),false,'the old reply never appears in the next pause');
 assert.doesNotMatch(h.el.inspectorMemoryHint.textContent,/frame/);
 // A displayed sample is discarded by a full pause cycle.
 readPage(h,'0800');answer(h.reader.waiting[1],500);await flush();
 assert.equal(showsSample(h),true);
 h.ctx.state='running';h.inspector.render();
 assert.equal(showsSample(h),false);
 h.ctx.state='paused';h.inspector.render();
 assert.equal(showsSample(h),false);
 // State restore: the runtime leaves and re-enters paused with the same frame count.
 readPage(h,'0800');
 h.ctx.state=null;h.inspector.render();
 h.ctx.state='paused';h.inspector.render();
 answer(h.reader.waiting[2],500);await flush();
 assert.equal(showsSample(h),false);
 assert.equal(h.el.inspectorStatus.textContent,'Commodore 64 · VICE paused. Raw RAM only, no registers or code.');
 // Fresh read after the restore works and reports its own frame.
 readPage(h,'0800');answer(h.reader.waiting[3],500);await flush();
 assert.match(h.el.inspectorMemoryHint.textContent,/frame 500/);
});

test('VICE raw RAM: a different runtime or machine never shows or keeps an older sample',async()=>{
 const h=viceHarness();
 readPage(h,'0800');
 const second={name:'vice B'};
 h.ctx.engine=second;h.inspector.render();
 answer(h.reader.waiting[0]);await flush();
 assert.equal(showsSample(h),false);
 // Even with no render between, the reply is checked against the live context.
 readPage(h,'0800');
 h.ctx.engine={name:'vice C'};
 answer(h.reader.waiting[1]);await flush();
 assert.equal(showsSample(h),false);
 assert.equal(h.el.inspectorRead.textContent,'Read page');
 readPage(h,'0800');answer(h.reader.waiting[2]);await flush();
 assert.equal(showsSample(h),true);
 // Another machine: the raw label, Disassembly button and sample are gone and do not return.
 Object.assign(h.ctx,{id:'nes',name:'NES',engine:{},rawRam:undefined});h.inspector.render();
 assert.equal(h.el.inspectorRead.textContent,'Read RAM');
 assert.equal(h.el.inspectorCodeBtn.hidden,false);
 assert.equal(showsSample(h),false);
 Object.assign(h.ctx,{id:'c64',name:'Commodore 64',engine:second,rawRam:h.reader.access});h.inspector.render();
 assert.equal(showsSample(h),false);
 assert.equal(h.el.inspectorRead.textContent,'Read page');
});

test('VICE raw RAM: a view change, a hidden Inspector or a closed Output panel drops the reply and the sample',async()=>{
 const h=viceHarness({tabs:true});
 // Another Inspector view while the read is in flight.
 readPage(h,'0800');
 h.el.inspectorTilesBtn.fire('click');
 assert.equal(h.el.inspectorMemory.hidden,false,'raw RAM has only the Memory view');
 assert.equal(h.el.inspectorTiles.hidden,true);
 answer(h.reader.waiting[0]);await flush();
 assert.equal(showsSample(h),false);
 // Hidden before the reply arrives, with no render in between.
 readPage(h,'0800');
 h.el.ideOutputInspectorBody.hidden=true;
 answer(h.reader.waiting[1]);await flush();
 h.el.ideOutputInspectorBody.hidden=false;h.inspector.render();
 assert.equal(showsSample(h),false);
 // Another Output tab after a sample was shown; returning shows nothing.
 readPage(h,'0800');answer(h.reader.waiting[2]);await flush();
 assert.equal(showsSample(h),true);
 h.el.ideOutputDebugTab.fire('click');
 assert.equal(showsSample(h),false,'the old row is cleared at once, even before the Inspector is shown again');
 h.el.ideOutputInspectorBody.hidden=true;
 await flush();
 h.el.ideOutputInspectorBody.hidden=false;
 h.el.ideOutputInspectorTab.fire('click');
 await flush();
 assert.equal(showsSample(h),false);
 // Closing the Output panel after a sample.
 readPage(h,'0800');answer(h.reader.waiting[3]);await flush();
 h.el.ideOutput.hidden=true;h.inspector.render();
 assert.equal(showsSample(h),false,'the old row is gone while the panel is closed');
 h.el.ideOutput.hidden=false;h.inspector.render();
 assert.equal(showsSample(h),false);
});

test('VICE raw RAM: a restore at the same engine and frame drops the shown sample and every late reply',async()=>{
 // The runtime object, the paused state and the frame count never change here. Only the room's invalidation signal does.
 const h=viceHarness();
 const hint=()=>h.el.inspectorMemoryHint.textContent,status=()=>h.el.inspectorStatus.textContent;
 const idle='Commodore 64 · VICE paused. Raw RAM only, no registers or code.';
 // A restore begins while a sample is shown, then ends. The old sample never returns.
 readPage(h,'0800');answer(h.reader.waiting[0],500);await flush();
 assert.equal(showsSample(h),true);
 assert.match(hint(),/frame 500/);
 h.reader.restore();h.ctx.busy=true;h.inspector.render();
 assert.equal(showsSample(h),false,'the old sample is gone as soon as the restore begins');
 assert.equal(status(),'Waiting for the console…');
 assert.equal(h.el.inspectorRead.disabled,true);
 readPage(h,'0800');
 assert.deepEqual(h.reader.calls,[8],'no read starts during the restore');
 h.reader.restore();h.ctx.busy=false;h.inspector.render();
 assert.equal(showsSample(h),false,'the old sample is not shown after the restore');
 assert.doesNotMatch(hint(),/frame 500/);
 assert.equal(status(),idle);
 assert.equal(h.el.inspectorRead.disabled,false);
 // A read is in flight when the restore begins. Its reply, at the same frame, is dropped.
 readPage(h,'0800');
 assert.deepEqual(h.reader.calls,[8,8]);
 h.reader.restore();h.ctx.busy=true;h.inspector.render();
 answer(h.reader.waiting[1],500);await flush();
 assert.equal(showsSample(h),false);
 h.reader.restore();h.ctx.busy=false;h.inspector.render();
 assert.equal(showsSample(h),false);
 assert.equal(status(),idle);
 assert.equal(h.el.inspectorRead.disabled,false,'the dropped read no longer blocks a new one');
 // The signal changes and no render happens before the reply. The live context decides.
 readPage(h,'0800');
 h.reader.restore();
 answer(h.reader.waiting[2],500);await flush();
 assert.equal(showsSample(h),false);
 assert.equal(status(),idle);
 assert.equal(h.el.inspectorRead.disabled,false);
 // The signal changes with no render, then the user reads. That new read is kept.
 h.reader.restore();
 readPage(h,'0800');
 answer(h.reader.waiting[3],500);await flush();
 assert.equal(showsSample(h),true);
 assert.match(hint(),/Raw RAM page \$0800 · frame 500/);
 // A change with no busy phase (a reset) also drops the shown sample and its paging.
 h.reader.restore();h.inspector.render();
 assert.equal(showsSample(h),false);
 assert.equal(h.el.inspectorRamBack.disabled,true);
 assert.equal(h.el.inspectorRamNext.disabled,true);
 // A fresh read after all of this reports its own measurement.
 readPage(h,'0800');answer(h.reader.waiting[4],501);await flush();
 assert.match(hint(),/frame 501/);
});

test('VICE raw RAM is absent or disabled where it is unsupported or not paused',async()=>{
 const unsupported=[
  ['chips C64 without the capability',undefined],
  ['capability flag is not true',{supported:false,read(){throw new Error('must not run');}}],
  ['capability without a callback',{supported:true}],
 ];
 for(const [label,rawRam] of unsupported){
  const h=viceHarness();
  Object.assign(h.ctx,{rawRam,engine:{name:label}});h.inspector.render();
  assert.equal(h.el.inspectorRead.textContent,'Read RAM',label);
  assert.equal(h.el.inspectorRead.disabled,true,label);
  assert.equal(h.el.inspectorCodeBtn.hidden,false,label);
  assert.doesNotMatch(h.el.inspectorMemoryHint.textContent,/Raw RAM|VICE/i,label);
  readPage(h,'0800');await flush();
  assert.deepEqual(h.reader.calls,[],label);
 }
 // The capability only applies to the C64 inspector, never to another machine.
 const other=viceHarness();
 Object.assign(other.ctx,{id:'spectrum',name:'ZX Spectrum',engine:{}});other.inspector.render();
 assert.equal(other.el.inspectorRead.textContent,'Read RAM');
 assert.equal(other.el.inspectorRead.disabled,true);
 readPage(other,'4000');
 assert.deepEqual(other.reader.calls,[]);
 // Running: the raw read is disabled and sends nothing.
 const running=viceHarness();
 running.ctx.state='running';running.inspector.render();
 assert.equal(running.el.inspectorRead.disabled,true);
 readPage(running,'0800');
 assert.deepEqual(running.reader.calls,[]);
 // Busy console.
 const busy=viceHarness();
 busy.ctx.busy=true;busy.inspector.render();
 assert.equal(busy.el.inspectorRead.disabled,true);
 readPage(busy,'0800');
 assert.deepEqual(busy.reader.calls,[]);
});

test('chips C64 inspector is unchanged: a debugger sample drives Read RAM and shows its PC',()=>{
 const dom=createInspectorDom(),inspected=[];
 const sample={reason:'paused',address:0x80,bytes:Array.from({length:16},(_,i)=>i),pc:0x0801,atInstruction:true};
 const ctx={id:'c64',name:'Commodore 64',engine:{debugCommand:(mode,address)=>{inspected.push([mode,address]);return true;}},
  state:'paused',current:sample,source:null,busy:false};
 const inspector=bindConsoleInspector({document:dom.document,context:()=>ctx});
 inspector.render();
 const {el}=dom;
 assert.equal(el.inspectorRead.textContent,'Read RAM');
 assert.equal(el.inspectorRead.disabled,false);
 assert.equal(el.inspectorCodeBtn.hidden,false);
 assert.equal(el.inspectorStatus.textContent,'Commodore 64 · PC $0801');
 assert.match(el.inspectorMemoryHint.textContent,/^CPU backing RAM · \$0000–\$FFF0/);
 assert.deepEqual(tableRows(el.inspectorMemoryTable)[0],['0080','00','01','02','03','04','05','06','07']);
 el.inspectorRead.fire('click');
 assert.deepEqual(inspected,[['inspect',0x80]]);
});
