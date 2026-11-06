'use strict';
// DOM protocol only; no real browser, download or audio claim.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const {prepareDosFiles,copyDosDisk,DOS_MAX_FILE_BYTES,DOS_DISK_BYTES}=await import('../src/emulators/dos-media.mjs');
 const script=fs.readFileSync(path.join(__dirname,'../src/browser-dos-page.js'),'utf8').replace(/^import .*;\n/gm,'').replaceAll('import.meta.url',JSON.stringify('https://local.test/browser-dos-page.js'));
 const html=fs.readFileSync(path.join(__dirname,'../src/browser-dos.html'),'utf8'),nodes=new Map(),windowEvents=new Map();
 class Node{constructor(id){this.id=id;this.value='';this.files=[];this.listeners={};this.children=[];this.disabled=false;this.textContent='';}addEventListener(name,fn){this.listeners[name]=fn;}emit(name,event={}){return this.listeners[name]?.({target:this,...event});}getContext(){return{fillRect(){},fillText(){},drawImage(){}};}replaceChildren(){this.children=[];}append(item){this.children.push(item);}setAttribute(name,value){this[name]=value;}focus(){}click(){clicks++;}}
 for(const [,id] of html.matchAll(/id="([^"]+)"/g))nodes.set(id,new Node(id));
 let starts=[],stops=0,exports=0,clicks=0,confirm=false,rejectExport=false;const status={state:'idle',speakerEnabled:false,frames:0};
 const adapter={status,releaseKeys(){},key(){return true;},pause(p){status.state=p?'paused':'running';},async start(options){starts.push(options);status.state='running';},async stop(){stops++;status.state='idle';},async exportDisk(){exports++;if(rejectExport)throw Error('export failed');return new Uint8Array(DOS_DISK_BYTES);},async enableSpeaker(value){status.speakerEnabled=value;}};
 const document={getElementById:id=>{assert(nodes.has(id),id);return nodes.get(id);},querySelectorAll:()=>[],addEventListener(){},createElement:tag=>new Node(tag)};
 const window={addEventListener:(n,f)=>windowEvents.set(n,f),confirm:()=>confirm};
 const URLDouble=class extends URL{};URLDouble.createObjectURL=()=> 'blob:test';URLDouble.revokeObjectURL=()=>{};
 new Function('createBrowserDosAdapter','createRoomScene','prepareDosFiles','copyDosDisk','DOS_MAX_FILE_BYTES','DOS_DISK_BYTES','document','window','fetch','setInterval','setTimeout','URL',script)(()=>adapter,()=>({setScreenMessage(){}}),prepareDosFiles,copyDosDisk,DOS_MAX_FILE_BYTES,DOS_DISK_BYTES,document,window,async()=>({ok:true,arrayBuffer:async()=>new Uint8Array([0xcd,0x20]).buffer}),()=>{},()=>{},URLDouble);
 const get=id=>nodes.get(id);get('workspaceMode').value='shell';await get('startBtn').emit('click');assert.deepEqual(starts.at(-1),{shell:true});await get('stopBtn').emit('click');assert.equal(stops,0);rejectExport=true;await get('exportDiskBtn').emit('click');assert.equal(status.state,'running');assert.match(get('status').textContent,/export failed/);assert.equal(clicks,0);rejectExport=false;await get('exportDiskBtn').emit('click');assert.equal(exports,2);assert.equal(clicks,1);assert.match(get('status').textContent,/Verify/);
 let prevented=false;windowEvents.get('beforeunload')({preventDefault(){prevented=true;}});assert(prevented);confirm=true;await get('stopBtn').emit('click');assert.equal(stops,1);
 get('programFile').files=[{name:'test.com',size:2,arrayBuffer:async()=>new Uint8Array([0xcd,0x20]).buffer}];await get('programFile').emit('change');assert.equal(get('workspaceMode').value,'files');assert.equal(get('entryProgram').value,'TEST.COM');await get('startBtn').emit('click');assert.equal(starts.at(-1).entry,'TEST.COM');assert.equal(get('workspaceFiles').disabled,true);await get('stopBtn').emit('click');
 const oldSummary=get('workspaceSummary').textContent;get('workspaceFiles').files=[{name:'TOOBIG',size:3*1024*1024,arrayBuffer:()=>{throw Error('must not read oversized file');}}];await get('workspaceFiles').emit('change');assert.equal(get('workspaceSummary').textContent,oldSummary);assert.match(get('status').textContent,/2 MiB/);
 await get('speakerBtn').emit('click');assert.equal(status.speakerEnabled,true);await get('speakerBtn').emit('click');assert.equal(status.speakerEnabled,false);
 console.log('DOS workspace UI protocol: shell/file selection, data-loss confirmation, export failure recovery, download request, unload warning, capacity preflight and speaker toggle pass. Not browser QA.');
})().catch(e=>{console.error(e);process.exitCode=1;});
