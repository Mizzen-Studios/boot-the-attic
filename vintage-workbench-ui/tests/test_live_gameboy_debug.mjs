import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveGameBoyLineMap} from '../src/live-gameboy-debug.mjs';
import {SYMBOL_FORMAT} from '../src/compilers/rgbds-symbols.mjs';

test('live debugger maps only exact, unique, unbanked, build-provided positions',()=>{
 const program=new Uint8Array(32768);
 const lineMap=Array.from({length:5},(_,i)=>({fileId:'main',path:'MAIN.ASM',line:i+20}));
 const symbols=['00:0150 __SEC_0_1_main.asm','00:0151 __SEC_0_2_main.asm',
  '00:0151 __SEC_0_3_main.asm','01:4001 __SEC_1_4_main.asm','00:c000 __SEC_0_5_main.asm'].join('\n');
 const build={program,lineMap,source:'nop\nsecond\nthird\nret\nfifth',debugInfo:{format:SYMBOL_FORMAT,symbols}};
 const map=createLiveGameBoyLineMap(build);
 assert.deepEqual([...map.keys()],[0x150,0x4001]);
 assert.deepEqual(map.get(0x150),{...lineMap[0],source:'nop'});
 assert.equal(createLiveGameBoyLineMap({...build,debugInfo:{format:SYMBOL_FORMAT,symbols:'invalid'}}).size,0);
 program[0x147]=1;
 assert.equal(createLiveGameBoyLineMap(build).size,0);
});
