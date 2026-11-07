import test from 'node:test';
import assert from 'node:assert/strict';
import Z80 from '../src/vendor/minzx/z80.mjs';
import {createSpectrumCore} from '../src/emulators/spectrum-core.mjs';
import {parseSpectrumSnapshot,validateSpectrumROM,makeSpectrumSNA,SPECTRUM_FRAMERATE} from '../src/emulators/spectrum-format.mjs';
function machine(code, state={}) {
 const memory=new Uint8Array(65536);memory.set(code,0x8000);
 const cpu=new Z80({mem_read:a=>memory[a],mem_write:(a,v)=>memory[a]=v,io_read:()=>255,io_write(){}});
 cpu.setState({...cpu.getState(),pc:0x8000,sp:0xff00,...state});return {cpu,memory};
}
const word=(b,i,n)=>{b[i]=n&255;b[i+1]=n>>8;};
const rle=(n,value=0)=>{const out=[];while(n){const count=Math.min(255,n);out.push(0xed,0xed,count,value);n-=count;}return out;};
function z80({version=1,compressed=false,code=[0xc3,0,0x80],pc=0x8000,sp=0xff00}={}) {
 const ram=new Uint8Array(49152);ram.set(code,0x4000);
 const h=new Uint8Array(version===1?30:version===2?55:86);word(h,6,version===1?pc:0);word(h,8,sp);h[29]=1;
 if(version===1){if(!compressed)return Uint8Array.from([...h,...ram]);h[12]|=32;return Uint8Array.from([...h,...rle(0x4000),...code,...rle(32768-code.length),0,0xed,0xed,0]);}
 word(h,30,version===2?23:54);word(h,32,pc);if(version===3){word(h,55,17471);h[57]=3;h[61]=h[62]=255;}
 const pages=[];for(const [page,offset]of[[4,0x4000],[8,0],[5,0x8000]])pages.push(255,255,page,...ram.subarray(offset,offset+16384));
 return Uint8Array.from([...h,...pages]);
}
test('DI is immediate, EI sets IFF2 for LD A,I, and EI/DI never re-enables INT',()=>{
 let {cpu}=machine([0xf3,0x00],{iff1:1,iff2:1,imode:1});assert.equal(cpu.run_instruction(),4);cpu.interrupt(false,255);assert.equal(cpu.getState().pc,0x8001);assert.equal(cpu.getState().iff2,0);
 ({cpu}=machine([0xfb,0xed,0x57,0xf3],{i:0x42,imode:1}));cpu.run_instruction();assert.equal(cpu.getState().iff2,1);cpu.interrupt(false,255);assert.equal(cpu.getState().pc,0x8001);assert.equal(cpu.run_instruction(),9);assert.equal(cpu.getState().a,0x42);assert.equal(cpu.getState().flags.P,1);cpu.interrupt(false,255);assert.equal(cpu.getState().pc,0x38);
 ({cpu}=machine([0xfb,0xf3,0x00],{imode:1}));cpu.run_instruction();cpu.run_instruction();cpu.interrupt(false,255);assert.equal(cpu.getState().pc,0x8002);assert.equal(cpu.getState().iff1,0);
});
test('HALT repeats four T-state refresh cycles; IM1 pushes the next PC and wakes it',()=>{
 const {cpu,memory}=machine([0x76],{iff1:1,iff2:1,imode:1,r:0xfe});assert.equal(cpu.run_instruction(),4);assert.equal(cpu.getState().r,0xff);
 assert.equal(cpu.run_instruction(),4);assert.equal(cpu.getState().r,0x80);assert.equal(cpu.getState().pc,0x8001);
 cpu.interrupt(false,255);assert.equal(cpu.getState().halted,false);assert.equal(cpu.getState().pc,0x38);assert.equal(memory[0xfefe],1);assert.equal(memory[0xfeff],0x80);assert.equal(cpu.run_instruction(),17);
});
test('ignored DD/FD prefixes stay in one interrupt boundary and undefined ED is eight cycles',()=>{
 for(const prefix of[0xdd,0xfd]){
  const {cpu}=machine([0xfb,prefix,0x00,0xed,0x00],{imode:1});cpu.run_instruction();cpu.interrupt(false,255);assert.equal(cpu.getState().pc,0x8001);assert.equal(cpu.run_instruction(),8);assert.equal(cpu.getState().pc,0x8003);assert.equal(cpu.run_instruction(),8);
 }
 const {cpu}=machine([0xdd,0xfd,0x21,0x34,0x12]);assert.equal(cpu.run_instruction(),18);assert.equal(cpu.getState().iy,0x1234);assert.equal(cpu.getState().r,3);
});
test('indexed CB instructions have real memory timing for documented and register-result variants',()=>{
 for(const [opcode,cycles]of[[0x00,23],[0x06,23],[0x40,20],[0x46,20],[0x80,23],[0x86,23],[0xc0,23],[0xc6,23]]){
  const {cpu,memory}=machine([0xdd,0xcb,0xff,opcode],{ix:0x9001});memory[0x9000]=0x80;assert.equal(cpu.run_instruction(),cycles,opcode.toString(16));assert.equal(cpu.getState().r,2);
 }
});
test('IM2 accepts odd vectors, wraps the vector bus and RETI restores IFF1',()=>{
 const {cpu,memory}=machine([0x00],{i:255,imode:2,iff1:1,iff2:1});memory[65535]=0;memory[0]=0x90;memory[0x9000]=0xed;memory[0x9001]=0x4d;cpu.interrupt(false,255);assert.equal(cpu.getState().pc,0x9000);cpu.setState({...cpu.getState(),iff2:1});assert.equal(cpu.run_instruction(),33);assert.equal(cpu.getState().pc,0x8000);assert.equal(cpu.getState().iff1,1);
});
test('full-frame clock and held INT line accept EI within the first 32 T-states',()=>{
 // IM2 table $90ff -> $9100, handler increments $9200 and returns with EI.
 const sna=makeSpectrumSNA(Uint8Array.from([0x31,0,0xff,0xfb,0,0x76,0x18,0xfd]));sna[0]=0x90;sna[25]=2;
 sna[27+0x50ff]=0;sna[27+0x5100]=0x91; // vector overlaps handler only in high byte, so use $9300 instead
 sna[27+0x5100]=0x93;sna.set([0xf5,0x3a,0,0x92,0x3c,0x32,0,0x92,0xf1,0xfb,0xed,0x4d],27+0x5300);
 const core=createSpectrumCore(sna);core.frame();assert.equal(core.inspect().memory[0x9200],1);
 core.frame(3);assert.equal(core.inspect().memory[0x9200],4);assert.ok(core.inspect().totalTstates>=4*69888);assert.ok(core.inspect().totalTstates<4*69888+24);assert.equal(SPECTRUM_FRAMERATE,3500000/69888);
});
test('optional firmware boots real Z80 code, is immutable, and ROM-entry snapshots need it',()=>{
 for(const n of[0,16383,16385,32768])assert.throws(()=>validateSpectrumROM(new Uint8Array(n)));
 // Original test firmware, not Sinclair ROM: set a RAM marker, try modifying ROM, halt.
 const rom=new Uint8Array(16384);rom.set([0x3e,0x55,0x32,0,0x80,0x32,0,0,0x76]);const core=createSpectrumCore(undefined,{rom});rom.fill(0);
 core.frame();assert.equal(core.inspect().memory[0x8000],0x55);assert.equal(core.inspect().memory[0],0x3e);assert.equal(core.inspect().hasROM,true);
 const sna=makeSpectrumSNA(Uint8Array.of(0x76));sna[sna.length-2]=sna[sna.length-1]=0;assert.throws(()=>createSpectrumCore(sna),/ROM/);
 const supplied=new Uint8Array(16384);supplied[0]=0x76;assert.doesNotThrow(()=>createSpectrumCore(sna,{rom:supplied}).frame());
 assert.throws(()=>createSpectrumCore(),/Select/);
});
test('48K .Z80 versions 1/2/3 restore RAM, register banks, R high bit and timing without stack mutation',()=>{
 for(const version of[1,2,3])for(const compressed of(version===1?[false,true]:[false])){
  const bytes=z80({version,compressed});bytes[0]=0xa2;bytes[1]=0xc5;bytes[10]=0x90;bytes[11]=0x3f;bytes[12]|=1|12;bytes[21]=0x33;bytes[22]=0x80;word(bytes,23,0x5678);word(bytes,25,0x1234);
  const parsed=parseSpectrumSnapshot(bytes,{format:'z80'});assert.equal(parsed.version,version);assert.equal(parsed.state.a,0xa2);assert.equal(parsed.state.flags.C,1);assert.equal(parsed.state.a_prime,0x33);assert.equal(parsed.state.ix,0x1234);assert.equal(parsed.state.iy,0x5678);assert.equal(parsed.state.r,0xbf);assert.equal(parsed.state.sp,0xff00);assert.equal(parsed.border,6);assert.equal(parsed.memory[0x4000],0xc3);assert.equal(parsed.tstates,0);
  const c=createSpectrumCore(bytes,{format:'z80'});c.frame();assert.equal(c.inspect().state.pc,0x8000);
 }
 const timed=z80({version:3});word(timed,55,17470);const c=createSpectrumCore(timed,{format:'z80'});assert.equal(c.inspect().tstates,1);
});
test('compressed v2 RAM pages use Spectrum bank numbering in any order',()=>{
 const header=z80({version:2}).slice(0,55),parts=[...header];for(const [page,value]of[[5,5],[8,8],[4,4]]){const data=rle(16384,value);parts.push(data.length&255,data.length>>8,page,...data);}
 const parsed=parseSpectrumSnapshot(Uint8Array.from(parts),{format:'z80'});assert.equal(parsed.memory[0],8);assert.equal(parsed.memory[16384],4);assert.equal(parsed.memory[32768],5);
});
test('snapshot parser rejects bad lengths, expansion bombs, missing/duplicate pages and other hardware',()=>{
 const bytes=z80({version:2});for(const n of[0,29,31,54,bytes.length-1])assert.throws(()=>parseSpectrumSnapshot(bytes.slice(0,n),{format:'z80'}));
 for(const [offset,value]of[[30,24],[34,4],[36,255],[37,128],[37,4],[29,3],[57,9],[61,0],[62,0]]){
  const bad=z80({version:3});bad[offset]=value;assert.throws(()=>parseSpectrumSnapshot(bad,{format:'z80'}),`${offset}:${value}`);
 }
 const duplicate=bytes.slice();duplicate[55+16387+2]=4;assert.throws(()=>parseSpectrumSnapshot(duplicate,{format:'z80'}),/duplicate/);
 assert.throws(()=>parseSpectrumSnapshot(bytes.slice(0,55+16387),{format:'z80'}),/all three/);
 const compressed=z80({compressed:true});assert.throws(()=>parseSpectrumSnapshot(compressed.slice(0,-1),{format:'z80'}),/end marker/);
 const zero=compressed.slice();zero[32]=0;assert.throws(()=>parseSpectrumSnapshot(zero,{format:'z80'}),/run/);
 const bomb=Uint8Array.from([...z80().slice(0,30),...rle(49153),0,0xed,0xed,0]);bomb[12]=32;assert.throws(()=>parseSpectrumSnapshot(bomb,{format:'z80'}),/exceeds/);
 assert.throws(()=>parseSpectrumSnapshot(new Uint8Array(200001)),/oversized/);
});

test('real ULA speaker writes generate bounded deterministic 44.1 kHz PCM with drift-free totals',()=>{
 const code=Uint8Array.from([0x3e,16,0xd3,0xfe,0x06,120,0x10,0xfe,0xaf,0xd3,0xfe,0x06,120,0x10,0xfe,0xc3,0,0x80]);
 const a=createSpectrumCore(makeSpectrumSNA(code)),b=createSpectrumCore(makeSpectrumSNA(code));
 let samples=0;for(let frame=0;frame<40;frame++){
  const first=a.frame(),second=b.frame();assert.equal(first.sampleRate,44100);assert.deepEqual(first.audio,second.audio);assert.ok(first.audio.length>=880&&first.audio.length<=882);assert.ok(first.audio.includes(0));assert.ok(first.audio.some(x=>x>0.19));assert.ok(first.audio.every(x=>x>=0&&x<=0.25));samples+=first.audio.length;
 }
 assert.equal(samples,Math.floor(a.inspect().totalTstates*44100/3500000));
 const silent=createSpectrumCore(makeSpectrumSNA(Uint8Array.of(0x76))).frame(3);assert.ok(silent.audio.every(x=>x===0));assert.ok(silent.audio.length<=2644);
});

test('16-bit ADC/SBC include carry in half-carry and use original operands for signed overflow',()=>{
 for(const [opcode,hl,bc,carry,result,H,P,C]of[
  [0x4a,0,0x0fff,1,0x1000,1,0,0],[0x4a,0,0x7fff,1,0x8000,1,1,0],[0x4a,0xffff,0,1,0,1,0,1],
  [0x42,0x8000,0x7fff,1,0,1,1,0],[0x42,0x1000,0x0fff,1,0,1,0,0],[0x42,0,0xffff,1,0,1,0,1],
 ]){
  const {cpu}=machine([0xed,opcode],{h:hl>>8,l:hl&255,b:bc>>8,c:bc&255,flags:{S:0,Z:0,Y:0,H:0,X:0,P:0,N:0,C:carry}});assert.equal(cpu.run_instruction(),15);const state=cpu.getState();assert.equal(state.h<<8|state.l,result);assert.equal(state.flags.H,H);assert.equal(state.flags.P,P);assert.equal(state.flags.C,C);
 }
});
test('IX/IY addition wraps before subsequent transfer into SP',()=>{
 for(const [prefix,index]of[[0xdd,'ix'],[0xfd,'iy']]){
  const {cpu}=machine([prefix,0x09,prefix,0xf9],{[index]:65535,b:0,c:1});assert.equal(cpu.run_instruction(),15);assert.equal(cpu.getState()[index],0);assert.equal(cpu.getState().flags.C,1);cpu.run_instruction();assert.equal(cpu.getState().sp,0);
 }
});

test('BIT register X/Y use the complete operand; indexed BIT uses effective address high byte',()=>{
 for(const [opcode,state]of[[0x40,{b:0x28}],[0x79,{c:0x28}],[0x5f,{a:0x28}]]){const {cpu}=machine([0xcb,opcode],state);cpu.run_instruction();assert.equal(cpu.getState().flags.X,1);assert.equal(cpu.getState().flags.Y,1);}
 const {cpu,memory}=machine([0xdd,0xcb,0xff,0x46],{ix:0x2900});memory[0x28ff]=0;cpu.run_instruction();assert.equal(cpu.getState().flags.X,1);assert.equal(cpu.getState().flags.Y,1);
});
test('block input uses B before decrement, block output after decrement, including reverse and repeat forms',()=>{
 for(const opcode of[0xa2,0xaa,0xb2,0xba,0xa3,0xab,0xb3,0xbb]){
  const memory=new Uint8Array(65536),reads=[],writes=[];memory.set([0xed,opcode],0x8000);memory[0x9000]=0x55;
  const cpu=new Z80({mem_read:a=>memory[a],mem_write:(a,v)=>memory[a]=v,io_read:port=>{reads.push(port);return 0x66;},io_write:(port,value)=>writes.push([port,value])});
  cpu.setState({...cpu.getState(),pc:0x8000,b:0xfd,c:0xfe,h:0x90,l:0});cpu.run_instruction();
  if(!(opcode&1)){assert.deepEqual(reads,[0xfdfe]);assert.equal(memory[0x9000],0x66);}else assert.deepEqual(writes,[[0xfcfe,0x55]]);
  assert.equal(cpu.getState().b,0xfc);assert.equal(cpu.getState().h<<8|cpu.getState().l,(opcode&8)?0x8fff:0x9001);
 }
});

test('independent bitmap address vectors cover all thirds, cell rows, last pixel and FLASH boundary',()=>{
 const sna=makeSpectrumSNA(Uint8Array.of(0x76));
 for(const [x,y,address]of[[0,0,0x4000],[0,1,0x4100],[0,8,0x4020],[0,64,0x4800],[0,128,0x5000],[255,191,0x57ff]]){
  sna[27+address-0x4000]|=128>>(x&7);sna[27+0x1800+(y>>3)*32+(x>>3)]=0x42;
 }
 const core=createSpectrumCore(sna),frame=core.frame();const pixel=(rgba,x,y)=>[...rgba.subarray(((y+24)*320+x+32)*4,((y+24)*320+x+32)*4+4)];
 for(const [x,y]of[[0,0],[0,1],[0,8],[0,64],[0,128],[255,191]])assert.deepEqual(pixel(frame.rgba,x,y),[255,0,0,255]);
 assert.deepEqual(pixel(frame.rgba,1,0),[0,0,0,255]);
 const flashing=sna.slice();flashing[27+0x1800]=0x82;const flash=createSpectrumCore(flashing);let before;for(let i=0;i<5;i++)before=flash.frame(3);assert.deepEqual(pixel(before.rgba,0,0),[205,0,0,255]);assert.deepEqual(pixel(flash.frame().rgba,0,0),[0,0,0,255]);
});
test('real IN instructions see selected and combined keyboard rows plus Kempston input',()=>{
 const sna=makeSpectrumSNA(Uint8Array.from([0x01,0xfe,0xfd,0xed,0x78,0x32,0,0x90,0x01,0xfe,0xfc,0xed,0x78,0x32,1,0x90,0xdb,0x1f,0x32,2,0x90,0x76]));
 const core=createSpectrumCore(sna);core.key('KeyA',true);core.key('KeyZ',true);core.key('ArrowLeft',true);core.key('Space',true);core.frame();const memory=core.inspect().memory;assert.equal(memory[0x9000]&31,30);assert.equal(memory[0x9001]&31,28);assert.equal(memory[0x9002],18);core.releaseKeys();assert.equal(core.readPort(0xfcfe)&31,31);assert.equal(core.readPort(31),0);
});
