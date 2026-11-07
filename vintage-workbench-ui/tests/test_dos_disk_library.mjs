// SPDX-License-Identifier: MIT
// DOM and IndexedDB protocol tests. No real browser persistence/download claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createDosDiskLibrary} from '../src/dos-disk-library.mjs';
import {createDosDiskStore,DOS_DISK_DATABASE} from '../src/emulators/dos-disk-store.mjs';
import {createFat12} from '../src/emulators/dos-fat12.js';
import {ProtocolIDB} from './fixtures/disk-store-protocol.mjs';
const deferred = () => { let resolve,reject;const promise = new Promise((a,b) => {resolve=a;reject=b;});return {promise,resolve,reject}; };
function disk(seed = 0) { const boot=new Uint8Array(512);boot.set([0x55,0xaa],510);return createFat12(boot,[{name:'DATA.TXT',contents:new Uint8Array([seed,1,2])}]); }
class Node {
  constructor(id='',document) { this.id=id;this.ownerDocument=document;this.listeners={};this.value='';this.textContent='';this.children=[];this.disabled=false; }
  addEventListener(event,callback) { this.listeners[event]=callback; }
  emit(event) { return this.listeners[event]?.({target:this}); }
  append(node) { this.children.push(node); }
  replaceChildren() { this.children=[];this.value=''; }
  setAttribute(name,value) { this[name]=value; }
  set innerHTML(html) { this.nodes=new Map([...html.matchAll(/<(?:input|select|button|p)[^>]*id="([^"]+)"[^>]*>/g)].map(([tag,id]) => { const node=new Node(id,this.ownerDocument);node.value=tag.match(/value="([^"]*)"/)?.[1]??'';return [id,node]; })); }
  querySelector(selector) { const node=this.nodes.get(selector.slice(1));assert.ok(node,selector);return node; }
}
function harness() {
  const indexedDB=new ProtocolIDB(),store=createDosDiskStore({indexedDB,crypto:webcrypto,now:()=>1000});
  const document={createElement:()=>new Node('',document)},root=new Node('library',document);
  const state={state:'running'},messages=[],selected=[],busy=[],prompts=[],downloads=[];
  let bytes=disk(),exports=0,confirmation=true,canSelect=true,canCapture=true,exportHook=null,selectHook=null;
  const adapter={status:state,exportDisk:async()=>{exports++;if(exportHook)return exportHook();return bytes.slice();}};
  const library=createDosDiskLibrary({root,adapter,store,say:text=>messages.push(text),onBusy:value=>busy.push(value),
    downloadDisk:async disk=>downloads.push(disk),confirm:text=>{prompts.push(text);return confirmation;},canSelect:()=>canSelect,canCapture:()=>canCapture,
    onSelectDisk:async record=>{selected.push(record);if(selectHook)await selectHook();}});
  const get=id=>root.querySelector('#dos'+id);
  return {indexedDB,store,root,adapter,state,library,get,messages,selected,busy,prompts,downloads,
    set bytes(value) {bytes=value;},get exports(){return exports;},set confirmation(value){confirmation=value;},
    set canSelect(value){canSelect=value;},set canCapture(value){canCapture=value;},
    set exportHook(value){exportHook=value;},set selectHook(value){selectHook=value;},
    async click(id) {await get(id).emit('click');},select(id){get('SavedDiskList').value=id;get('SavedDiskList').emit('change');}};
}

test('library opens storage only on explicit action and saved disk text is not HTML',async()=>{
  const h=harness();assert.deepEqual(h.indexedDB.opens,[]);assert.equal(h.get('SaveNewDisk').disabled,false);assert.equal(h.get('LoadSavedDisk').disabled,true);
  h.get('SavedDiskName').value='<b>disk</b>.img';await h.click('SaveNewDisk');assert.equal(h.exports,0);assert.equal(h.indexedDB.opens.length,0);
  h.get('SavedDiskName').value='<b>disk.img';await h.click('SaveNewDisk');
  assert.equal(h.exports,1);const [saved]=await h.store.list();assert.equal(saved.filename,'<b>disk.img');
  assert.equal(h.get('SavedDiskList').children[1].textContent.startsWith('<b>disk.img'),true);
  assert.deepEqual((await h.store.read(saved.id)).bytes,disk());assert.match(h.messages.at(-1),/later DOS writes/);assert.deepEqual(h.busy,[true,false]);h.library.close();
});
test('refresh selects no disk automatically; loading makes an independent copy and never boots',async()=>{
  const h=harness(),saved=await h.store.save({filename:'ONE.img',bytes:disk(1)});h.state.state='idle';
  await h.click('RefreshDisks');assert.equal(h.get('SavedDiskList').value,'');h.select(saved.id);assert.equal(h.get('SavedDiskName').value,'ONE.img');
  await h.click('LoadSavedDisk');assert.equal(h.selected.length,1);assert.equal(h.selected[0].revision,1);assert.equal(h.state.state,'idle');
  const returned=h.selected[0].bytes;returned.fill(0);assert.deepEqual((await h.store.read(saved.id)).bytes,disk(1));assert.match(h.messages.at(-1),/AUTOEXEC/);h.library.close();
});
test('replace and delete cancellation do not export, write or remove',async()=>{
  const h=harness();await h.click('SaveNewDisk');const [saved]=await h.store.list();h.confirmation=false;
  await h.click('ReplaceSavedDisk');await h.click('DeleteSavedDisk');assert.equal(h.exports,1);
  assert.equal((await h.store.read(saved.id)).revision,1);assert.match(h.prompts[0],/revision 1/);assert.match(h.prompts[1],/cannot be undone/);h.library.close();
});
test('replacement advances only selected revision; deletion leaves captured bytes and live guest alone',async()=>{
  const h=harness();await h.click('SaveNewDisk');const [saved]=await h.store.list();h.bytes=disk(3);h.get('SavedDiskName').value='RENAMED.img';
  await h.click('ReplaceSavedDisk');assert.equal((await h.store.read(saved.id)).revision,2);assert.deepEqual((await h.store.read(saved.id)).bytes,disk(3));
  await h.click('DeleteSavedDisk');assert.equal(await h.store.read(saved.id),null);assert.match(h.prompts.at(-1),/RENAMED.img, revision 2/);assert.equal(h.state.state,'running');assert.equal(h.selected.length,0);h.library.close();
});
test('a stale tab cannot load, replace or delete a newer revision',async()=>{
  const h=harness();await h.click('SaveNewDisk');const [saved]=await h.store.list();
  await h.store.save({id:saved.id,expectedRevision:1,filename:'NEW.img',bytes:disk(9)});
  await h.click('ReplaceSavedDisk');assert.match(h.messages.at(-1),/newer saved disk revision/);
  await h.click('DeleteSavedDisk');assert.match(h.messages.at(-1),/newer saved disk revision/);
  h.state.state='idle';await h.click('LoadSavedDisk');assert.match(h.messages.at(-1),/changed in another tab/);assert.equal(h.selected.length,0);
  await h.click('RefreshDisks');await h.click('LoadSavedDisk');assert.equal(h.selected.at(-1).revision,2);h.library.close();
});
test('capture failure, corrupt geometry and interrupted commit preserve all existing bytes',async()=>{
  const h=harness();await h.click('SaveNewDisk');const [saved]=await h.store.list();
  h.exportHook=()=>{throw Error('Capture failed; disk still mounted.');};await h.click('ReplaceSavedDisk');assert.match(h.messages.at(-1),/Capture failed/);
  h.exportHook=()=>new Uint8Array(10);await h.click('ReplaceSavedDisk');assert.match(h.messages.at(-1),/supported FAT12/);
  h.exportHook=null;h.bytes=disk(4);h.indexedDB.failure={stage:'commit',name:'QuotaExceededError'};
  await h.click('ReplaceSavedDisk');assert.match(h.messages.at(-1),/storage is full/);assert.deepEqual((await h.store.read(saved.id)).bytes,disk());assert.equal(h.state.state,'running');assert.equal(h.library.busy,false);h.library.close();
});
test('repeated actions during capture do not create duplicate copies or change selection',async()=>{
  const h=harness(),waiting=deferred();h.exportHook=()=>waiting.promise;const first=h.click('SaveNewDisk');
  assert.equal(h.library.busy,true);assert.equal(h.get('SaveNewDisk').disabled,true);assert.equal(h.get('SavedDiskList').disabled,true);
  await h.click('SaveNewDisk');await h.click('RefreshDisks');await h.click('LoadSavedDisk');assert.equal(h.exports,1);assert.equal(h.indexedDB.opens.length,0);
  waiting.resolve(disk());await first;assert.equal((await h.store.list()).length,1);assert.deepEqual(h.busy,[true,false]);h.library.close();
});
test('external media operations lock both captures and selection',async()=>{
  const h=harness();await h.click('SaveNewDisk');h.canCapture=false;h.library.update();assert.equal(h.get('SaveNewDisk').disabled,true);await h.click('SaveNewDisk');assert.equal(h.exports,1);
  h.state.state='idle';h.canSelect=false;h.library.update();assert.equal(h.get('LoadSavedDisk').disabled,true);await h.click('LoadSavedDisk');assert.equal(h.selected.length,0);h.library.close();
});
test('machine becoming active while a saved disk is read cannot replace live media',async()=>{
  const h=harness();await h.click('SaveNewDisk');h.state.state='idle';
  // A hash hook changes the host while read() is awaiting its integrity check.
  const waiting=deferred();h.selectHook=()=>waiting.promise;
  const connection=h.indexedDB.entries.get(DOS_DISK_DATABASE),original=h.indexedDB.pump.bind(h.indexedDB);
  h.indexedDB.pump=entry=>{if(entry===connection)h.state.state='running';original(entry);};
  await h.click('LoadSavedDisk');assert.equal(h.selected.length,0);assert.match(h.messages.at(-1),/session changed while reading/);h.library.close();
});
test('closing during capture cannot write a late disk or report it as saved',async()=>{
  const h=harness(),waiting=deferred();h.exportHook=()=>waiting.promise;const save=h.click('SaveNewDisk');h.library.close();waiting.resolve(disk());await save;
  assert.equal(h.indexedDB.opens.length,0);assert.equal(h.messages.length,0);assert.equal(h.get('SaveNewDisk').disabled,true);
});
test('successful commit remains reported as saved when only the following list refresh fails',async()=>{
  const h=harness(),original=h.indexedDB.finish.bind(h.indexedDB);let committed=false;
  h.indexedDB.finish=tx=>{if(tx.mode==='readwrite')committed=true;original(tx);};
  const transaction=h.indexedDB.pump.bind(h.indexedDB);
  h.indexedDB.pump=entry=>{if(committed)h.indexedDB.throwOnTransaction='SecurityError';transaction(entry);};
  await h.click('SaveNewDisk');assert.equal(h.indexedDB.records.size,1);assert.match(h.messages.at(-1),/saved in this browser/);assert.match(h.messages.at(-1),/list could not refresh/);h.library.close();
});

test('download selected revision captures exact saved bytes without booting or touching live DOS',async()=>{
  const h=harness();await h.click('SaveNewDisk');const [saved]=await h.store.list();h.bytes=disk(90);
  await h.click('DownloadSavedDisk');assert.equal(h.downloads.length,1);assert.deepEqual(h.downloads[0].bytes,disk());
  assert.equal(h.exports,1);assert.equal(h.selected.length,0);assert.equal(h.state.state,'running');
  h.downloads[0].bytes.fill(0);assert.deepEqual((await h.store.read(saved.id)).bytes,disk());assert.match(h.messages.at(-1),/Verify the download finished/);
  await h.store.save({id:saved.id,expectedRevision:1,filename:'NEW.img',bytes:disk(1)});
  await h.click('DownloadSavedDisk');assert.equal(h.downloads.length,1);assert.match(h.messages.at(-1),/changed in another tab/);h.library.close();
});
