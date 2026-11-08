// DOM doubles exercise the real UI module; not browser or user-research evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFoundryPixelView} from '../src/foundry-pixel-view.mjs';

class Node {
  constructor(tag,doc){this.tag=tag;this.doc=doc;this.children=[];this.handlers={};this.attributes={};this.textContent='';this.value='';this.hidden=false;this.disabled=false;this.clientHeight=160;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[...nodes];}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(type,fn){this.handlers[type]=fn;}
  click(){return this.handlers.click?.();}
  focus(){this.doc.activeElement=this;}
  setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}
  getContext(){return this.doc.canvas?{createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:image=>{this.image=image.data.slice();},drawImage:(...args)=>{this.crop=args;}}:null;}
}
function environment({prepareKiro}={}){
  const ids=['foundryProofStart','foundryProofCancel','foundryProofStatus','foundryProofOutput','foundryProofReceipt','foundryProofPicker','foundryProofPixel'];
  const doc={canvas:true,defaultView:{getComputedStyle:()=>({lineHeight:'20'})}};
  const nodes=Object.fromEntries(ids.map(id=>[id,new Node(id,doc)]));doc.getElementById=id=>nodes[id];doc.createElement=tag=>new Node(tag,doc);
  const drawing={pixels:Array.from({length:64},(_,i)=>i%4),cursor:0,revision:1,opened:true,busy:false};
  const requests=[],downloads=[];
  const view=createFoundryPixelView({document:doc,getDrawing:()=>drawing,selectPixel:index=>{drawing.cursor=index;},download:(blob,name)=>downloads.push({blob,name}),prepareKiro,runProof:(pixels,options)=>new Promise((resolve,reject)=>requests.push({pixels,options,resolve,reject}))});
  return {doc,nodes,drawing,requests,downloads,view};
}
const all=node=>[node,...node.children.flatMap(all)];
const byText=(env,text)=>all(env.nodes.foundryProofOutput).find(node=>node.textContent===text);
const fakeResult=()=>({version:'foundry-pixels-v1',drawingHash:'drawing-hash',pixels:Array.from({length:64},(_,i)=>i%4),targets:['gameboy','nes'].map((target,index)=>({
  target,name:index?'NES':'Game Boy',source:Array.from({length:60},(_,i)=>`; line ${i+1}`).join('\n'),sourceHash:'a'.repeat(64),nativeHash:'b'.repeat(64),frameHash:'c'.repeat(64),blankFrameHash:'d'.repeat(64),calibrationFrameHash:'e'.repeat(64),compilerVersion:'test compiler fixture',runtimeVersion:'test runtime fixture',program:Uint8Array.of(index,1,2),frame:new Uint8Array((index?256*240:160*144)*4).fill(index+20),width:index?256:160,height:index?240:144,x:index?112:72,y:index?113:56,tileOffset:index?32816:0x300,tileBytes:Uint8Array.from({length:16},(_,i)=>i),sourceStartLine:30,sourceEndLine:31,verifiedCellCount:64,changedPixels:48,
}))});
async function complete(e){const pending=e.nodes.foundryProofStart.click();e.requests.at(-1).resolve(fakeResult());await pending;return pending;}

test('pixel experiment is explicit and drawing capture is independent; start respects busy state',async()=>{
  const e=environment();assert.equal(e.requests.length,0);assert.equal(e.downloads.length,0);
  e.drawing.busy=true;e.view.refresh();assert.equal(e.nodes.foundryProofStart.disabled,true);await e.nodes.foundryProofStart.click();assert.equal(e.requests.length,0);
  e.drawing.busy=false;e.view.refresh();const pending=e.nodes.foundryProofStart.click();assert.equal(e.requests.length,1);assert.equal(e.nodes.foundryProofStart.disabled,true);
  assert.notEqual(e.requests[0].pixels,e.drawing.pixels);e.requests[0].pixels[0]=3;assert.equal(e.drawing.pixels[0],0);
  e.requests[0].resolve(fakeResult());await pending;assert.equal(e.nodes.foundryProofStart.disabled,false);assert.equal(e.downloads.length,0);
});
test('actual frames and byte offsets appear for both targets; transparent cell and source reveal stay explicit',async()=>{
  const e=environment();await complete(e);
  const canvases=all(e.nodes.foundryProofOutput).filter(n=>n.tag==='canvas');assert.equal(canvases.length,4);assert.equal(canvases[0].image.length,160*144*4);assert.equal(canvases[2].image.length,256*240*4);
  const selections=all(e.nodes.foundryProofOutput).filter(n=>n.className==='foundry-proof-selection');
  assert.match(selections[0].textContent,/\$0300 = \$00, \$0301 = \$01/);assert.match(selections[0].textContent,/Transparent/);
  e.drawing.cursor=63;e.view.refresh();assert.match(selections[0].textContent,/mask \$01.*\$030E = \$0E, \$030F = \$0F/);
  assert.match(selections[1].textContent,/\$8037 = \$07, \$803F = \$0F/);assert.match(selections[1].textContent,/Opaque/);
  byText(e,'Reveal source row 31').click();assert.equal(e.doc.activeElement.tag,'textarea');assert.match(e.doc.activeElement.value.slice(e.doc.activeElement.selectionStart,e.doc.activeElement.selectionEnd),/line 31/);assert.ok(e.doc.activeElement.scrollTop>0);
  byText(e,'Reveal source rows 30–31').click();assert.equal(e.doc.activeElement.value.slice(e.doc.activeElement.selectionStart,e.doc.activeElement.selectionEnd),'; line 30\n; line 31');
  e.drawing.cursor=24;e.view.refresh();assert.ok(byText(e,'Reveal source row 30'));e.drawing.cursor=32;e.view.refresh();assert.ok(byText(e,'Reveal source row 31'));
  const identities=all(e.nodes.foundryProofOutput).filter(n=>n.tag==='pre').map(n=>n.textContent).join('\n');assert.ok(identities.includes('Blank control frame SHA-256: '+'d'.repeat(64)));assert.ok(identities.includes('Calibration frame SHA-256: '+'e'.repeat(64)));assert.doesNotMatch(identities,/undefined/);
});
test('cartridge, source and receipt exports preserve the captured result and never run automatically',async()=>{
  const e=environment();await complete(e);assert.equal(e.downloads.length,0);
  byText(e,'Download Game Boy cartridge').click();assert.equal(e.downloads[0].name,'foundry-verified.gb');assert.deepEqual([...new Uint8Array(await e.downloads[0].blob.arrayBuffer())],[0,1,2]);
  byText(e,'Download NES source project').click();const project=JSON.parse(await e.downloads[1].blob.text());assert.equal(project.machineId,'nes');assert.match(JSON.stringify(project),/line 60/);
  e.nodes.foundryProofReceipt.click();const receipt=JSON.parse(await e.downloads[2].blob.text());assert.equal(receipt.format,'second-life-pixel-experiment');assert.equal(receipt.drawing.pixels.length,64);assert.equal(receipt.targets.length,2);assert.equal(receipt.targets[0].nativeHash,'b'.repeat(64));assert.equal(receipt.targets[0].tileBytes.length,16);assert.ok(!('program' in receipt.targets[0]));assert.ok(!('frame' in receipt.targets[0]));assert.match(receipt.scope,/Not a signature/);
});
test('drawing change cancels work; late progress and late successful result cannot restore old proof',async()=>{
  const e=environment(),pending=e.nodes.foundryProofStart.click();e.drawing.revision++;e.view.refresh();assert.equal(e.requests[0].options.signal.aborted,true);
  const status=e.nodes.foundryProofStatus.textContent;e.requests[0].options.onProgress({target:'nes',stage:'verified'});assert.equal(e.nodes.foundryProofStatus.textContent,status);
  e.requests[0].resolve(fakeResult());await pending;assert.equal(e.nodes.foundryProofOutput.children.length,0);assert.equal(e.nodes.foundryProofReceipt.disabled,true);
});
test('closing the panel clears evidence and cancellation restores visible keyboard focus',async()=>{
  const e=environment(),pending=e.nodes.foundryProofStart.click();e.nodes.foundryProofCancel.click();assert.equal(e.requests[0].options.signal.aborted,true);assert.equal(e.doc.activeElement,e.nodes.foundryProofStart);e.requests[0].resolve(fakeResult());await pending;
  await complete(e);e.drawing.opened=false;e.view.refresh();assert.equal(e.nodes.foundryProofOutput.children.length,0);assert.equal(e.nodes.foundryProofReceipt.disabled,true);
});
test('failed replay never substitutes calculated output, and unavailable canvas preserves text and exports',async()=>{
  const e=environment(),pending=e.nodes.foundryProofStart.click();e.requests[0].reject(Error('mismatched native pixel'));await pending;
  assert.match(e.nodes.foundryProofStatus.textContent,/mismatched native pixel.*No predicted/);assert.equal(e.nodes.foundryProofOutput.children.length,0);assert.equal(e.nodes.foundryProofReceipt.disabled,true);
  e.doc.canvas=false;await complete(e);assert.ok(byText(e,'Frame canvas unavailable. Text measurements and exports remain available.'));byText(e,'Download Game Boy cartridge').click();assert.equal(e.downloads.length,1);
});
test('detached old export buttons cannot export stale artifacts after a new result',async()=>{
  const e=environment();await complete(e);const old=byText(e,'Download Game Boy cartridge');
  e.drawing.revision++;e.view.refresh();await complete(e);old.click();assert.equal(e.downloads.length,0);
  byText(e,'Download Game Boy cartridge').click();assert.equal(e.downloads.length,1);
});

test('pointer and touch pixel picker inspects all cells without painting, recompiling, or losing focus',async()=>{
  const e=environment();assert.equal(e.nodes.foundryProofPicker.hidden,true);assert.equal(e.nodes.foundryProofPixel.disabled,true);
  await complete(e);const picker=e.nodes.foundryProofPixel,art=e.drawing.pixels.slice();assert.equal(picker.children.length,64);assert.equal(picker.disabled,false);
  picker.focus();picker.value='63';picker.handlers.change();assert.equal(e.drawing.cursor,63);assert.equal(e.doc.activeElement,picker);assert.deepEqual(e.drawing.pixels,art);assert.equal(e.requests.length,1);assert.ok(byText(e,'Reveal source rows 30–31'));
  const selected=all(e.nodes.foundryProofOutput).find(n=>n.className==='foundry-proof-selection');assert.match(selected.textContent,/Row 8, column 8/);
  for(const value of ['64','-1','1.5','NaN']){picker.value=value;picker.handlers.change();assert.equal(e.drawing.cursor,63);}
  e.drawing.revision++;e.view.refresh();assert.equal(e.nodes.foundryProofPicker.hidden,true);assert.equal(picker.disabled,true);
});


// New grounded entrypoint still only produces a local draft; response fixtures are not model evidence.
test('pixel coaching captures selected measured bytes, stays opt-in and rejects stale detached actions',async()=>{
  const drafts=[],e=environment({prepareKiro:instruction=>drafts.push(instruction)});await complete(e);assert.equal(drafts.length,0);
  e.drawing.cursor=63;e.view.refresh();const buttons=all(e.nodes.foundryProofOutput).filter(n=>n.textContent==='Explain this pixel with Kiro');assert.equal(buttons.length,2);
  buttons[0].click();assert.equal(drafts.length,1);assert.match(drafts[0],/"target":"gameboy"/);assert.match(drafts[0],/"offset":782,"value":14/);assert.match(drafts[0],/"rgba":\[20,20,20,20\]/);
  buttons[1].click();assert.match(drafts[1],/"target":"nes"/);assert.match(drafts[1],/"offset":32823,"value":7/);assert.match(drafts[1],/historical evidence/);assert.equal(e.downloads.length,0);assert.equal(e.requests.length,1);
  e.drawing.revision++;e.view.refresh();buttons[0].click();assert.equal(drafts.length,2);await complete(e);buttons[1].click();assert.equal(drafts.length,2);
});
