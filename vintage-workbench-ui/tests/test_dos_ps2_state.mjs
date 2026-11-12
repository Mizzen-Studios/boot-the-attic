// Actual pinned v86 PS/2 implementation, without CPU/WASM boot or timer sleeps.
// The test-only export exposes its existing constructor; device code is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {preserveDosPs2State} from '../src/emulators/dos-ps2-state.mjs';
const library=await readFile(new URL('../src/vendor/v86/libv86.mjs',import.meta.url),'utf8');
const constructors=[...library.matchAll(/function ([\w$]+)\(a,b\)\{this.cpu=a;this.bus=b;this.reset\(\);this.bus.register\("keyboard-code"/g)];
assert.equal(constructors.length,1,'Identify the actual pinned PS/2 implementation.');
const {PinnedPs2}=await import('data:text/javascript;base64,'+Buffer.from(library+'\nexport { '+constructors[0][1]+' as PinnedPs2 };\n').toString('base64'));
function make(patched=true){
 const irq=[],busEvents=[];
 const cpu={io:{register_read(){},register_write(){}},device_lower_irq:n=>irq.push(['lower',n]),device_raise_irq:n=>irq.push(['raise',n])};
 const device=new PinnedPs2(cpu,{register(){},send:(...args)=>busEvents.push(args)});
 if(patched)preserveDosPs2State(device);
 device.enable_keyboard_stream=true;
 return {device,irq,busEvents};
}
const copy=value=>structuredClone(value);
test('unmodified pinned restore loses pending keyboard bytes and exposes the stale data byte',()=>{
 const {device}=make(false);device.last_port60_byte=0x55;device.kbd_send_code(0x12);device.kbd_send_code(0x92);
 const {device:restored}=make(false);restored.set_state(copy(device.get_state()));
 assert.equal(restored.kbd_buffer.length,0);assert.equal(restored.port60_read(),0x55);
});
test('preserves exact make/break FIFO, status and no extra IRQ on save/restore',()=>{
 const {device,irq}=make();device.last_port60_byte=0x55;device.kbd_send_code(0x12);device.kbd_send_code(0x92);
 const status=device.port64_read(),calls=irq.length,state=device.get_state();
 assert.equal(irq.length,calls);assert.equal(device.kbd_buffer.length,2);assert.equal(device.kbd_buffer.peek(),0x12);
 const {device:restored,irq:restoredIrq}=make();restored.set_state(copy(state));
 assert.equal(restoredIrq.length,0);assert.equal(restored.port64_read(),status);
 assert.equal(restored.port60_read(),0x12);assert.equal(restored.port60_read(),0x92);assert.equal(restored.kbd_buffer.length,0);
 assert.equal(restored.next_byte_is_ready,false);
});
test('preserves selected mouse output and both queues without replaying input',()=>{
 const {device}=make();device.command_register=7;device.mouse_buffer.push(8);device.mouse_buffer.push(4);device.mouse_buffer.push(0);
 device.mouse_irq();device.kbd_send_code(0x12);device.kbd_send_code(0x92);
 const state=device.get_state(),status=device.port64_read();
 const {device:restored,irq}=make();restored.set_state(copy(state));
 assert.equal(irq.length,0);assert.equal(restored.port64_read(),status);assert.equal(restored.port60_read(),8);
 assert.deepEqual([restored.port60_read(),restored.port60_read(),restored.port60_read(),restored.port60_read()],[0x12,0x92,4,0]);
 assert.equal(restored.kbd_buffer.length,0);assert.equal(restored.mouse_buffer.length,0);
});
test('full and wrapped FIFOs are copied without mutation; repeated hook is idempotent',()=>{
 const {device}=make();for(let n=0;n<1024;n++)device.kbd_send_code(n&255);
 for(let n=0;n<100;n++)device.port60_read();for(let n=0;n<100;n++)device.kbd_send_code((n+17)&255);
 const get=device.get_state;preserveDosPs2State(device);assert.equal(device.get_state,get);
 const state=device.get_state();assert.equal(state[28][3].length,1024);assert.deepEqual(device.get_state(),state);
 const {device:restored}=make();restored.set_state(copy(state));assert.deepEqual(restored.get_state(),state);
 for(const byte of state[28][3])assert.equal(restored.port60_read(),byte);
});
test('legacy states retain upstream compatibility',()=>{
 const {device:legacy}=make(false);legacy.last_port60_byte=0x55;legacy.kbd_send_code(0x12);
 const {device}=make();device.kbd_send_code(0x30);device.set_state(copy(legacy.get_state()));
 assert.equal(device.kbd_buffer.length,0);assert.equal(device.next_byte_is_ready,false);assert.equal(device.port60_read(),0x55);
});
test('malformed extensions reject before mutating the device',()=>{
 const {device}=make();device.kbd_send_code(0x12);const good=device.get_state();
 const variants=[null,[],['unknown',true,false,[0x12],[]],['second-life-ps2-v1',1,false,[0x12],[]],['second-life-ps2-v1',true,false,[],[]],['second-life-ps2-v1',true,false,[256],[]],['second-life-ps2-v1',true,false,[-1],[]],['second-life-ps2-v1',true,false,[1.5],[]],['second-life-ps2-v1',true,false,Array(1025).fill(0),[]],['second-life-ps2-v1',true,false,Array(1),[]],['second-life-ps2-v1',false,false,undefined,[]]];
 for(const extension of variants){const state=copy(good);state[28]=extension;assert.throws(()=>device.set_state(state),/PS\/2/);assert.deepEqual(device.get_state(),good);}
 const extra=copy(good);extra.push(null);assert.throws(()=>device.set_state(extra),/PS\/2/);
});
test('unknown pinned device layout fails closed',()=>{
 assert.throws(()=>preserveDosPs2State({}),/interface/);
 const {device}=make(false);device.get_state=()=>Array(29).fill(null);preserveDosPs2State(device);assert.throws(()=>device.get_state(),/layout/);
});
