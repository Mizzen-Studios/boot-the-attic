// SPDX-License-Identifier: MIT
// Preserve pending PS/2 bytes alongside the PIC state in pinned v86 snapshots.
// Upstream slots 0..27 omit both queues and the selected output-byte flags.
const installed=new WeakSet();
const SLOT=28,TAG='second-life-ps2-v1',LIMIT=1024;
function queueBytes(queue){
 if(!queue||!Number.isInteger(queue.length)||queue.length<0||queue.length>LIMIT||['shift','push','clear'].some(name=>typeof queue[name]!=='function'))throw Error('The pinned v86 PS/2 queue interface has changed.');
 const bytes=[];
 // The guest is stopped for save_state. Rotate the bounded FIFO exactly once,
 // preserving its bytes and order without delivering input or raising an IRQ.
 const length=queue.length;
 for(let n=0;n<length;n++){const byte=queue.shift();queue.push(byte);bytes.push(byte);}
 return bytes;
}
function validate(extension){
 if(!Array.isArray(extension)||extension.length!==5||extension[0]!==TAG||typeof extension[1]!=='boolean'||typeof extension[2]!=='boolean'||[extension[3],extension[4]].some(bytes=>!Array.isArray(bytes)||bytes.length>LIMIT||Array.from(bytes).some(byte=>!Number.isInteger(byte)||byte<0||byte>255)))throw Error('Invalid saved DOS PS/2 input state.');
 const [,ready,aux,keyboard,mouse]=extension;
 if(ready&&!(aux?mouse:keyboard).length)throw Error('Saved DOS PS/2 output has no pending byte.');
 return extension;
}
export function preserveDosPs2State(device){
 if(installed.has(device))return;
 if(!device||typeof device.get_state!=='function'||typeof device.set_state!=='function')throw Error('The pinned v86 PS/2 state interface has changed.');
 queueBytes(device.kbd_buffer);queueBytes(device.mouse_buffer);
 const get=device.get_state,set=device.set_state;
 device.get_state=function(){
  const state=get.call(this);
  if(!Array.isArray(state)||state.length!==SLOT)throw Error('The pinned v86 PS/2 state layout has changed.');
  state[SLOT]=validate([TAG,this.next_byte_is_ready,this.next_byte_is_aux,queueBytes(this.kbd_buffer),queueBytes(this.mouse_buffer)]);
  return state;
 };
 device.set_state=function(state){
  if(!Array.isArray(state)||state.length>SLOT+1)throw Error('Invalid saved DOS PS/2 input state.');
  // Legacy snapshots retain upstream compatibility. Lost bytes in those older
  // snapshots cannot be reconstructed from their saved interrupt-controller state.
  const extension=state.length===SLOT+1?validate(state[SLOT]):null;
  set.call(this,state);
  if(!extension)return;
  const [,ready,aux,keyboard,mouse]=extension;
  for(const byte of keyboard)this.kbd_buffer.push(byte);
  for(const byte of mouse)this.mouse_buffer.push(byte);
  this.next_byte_is_ready=ready;this.next_byte_is_aux=aux;
  // Do not call raise_irq: the matching interrupt state is already restored.
 };
 installed.add(device);
}
