import {createBrowserDosAdapter} from './emulators/browser-dos.js';
import {prepareDosFiles,copyDosDisk,DOS_MAX_FILE_BYTES,DOS_DISK_BYTES} from './emulators/dos-media.mjs';
import {createRoomScene} from './room-scene.js';
const $=id=>document.getElementById(id);
const screen=$('flatScreen'),ctx=screen.getContext('2d',{alpha:false});
let scene=null,focused=false,typing=false,typingEpoch=0,loadEpoch=0,workspaceFiles=[],diskImage=null,mediaBusy=false,exporting=false,audioBusy=false;
const say=text=>{$('status').textContent=text;};
const adapter=createBrowserDosAdapter({
  onFrame(canvas){scene?.setFrame(canvas);ctx.imageSmoothingEnabled=false;ctx.drawImage(canvas,0,0,screen.width,screen.height);},
  onStatus(status){render();if(status.state==='error'){release();say(status.error);}else if(status.state==='running'){say('The virtual PC is running. Save inside DOS and download its disk before powering off.');}},
  onOutput(text){$('output').textContent=($('output').textContent+text.replace(/\x1b\[[0-9;]*m/g,'')).slice(-18000);}
});
function blank(){ctx.fillStyle='#071008';ctx.fillRect(0,0,640,400);ctx.fillStyle='#aabd91';ctx.font='22px monospace';ctx.fillText('SCREEN OFF / BROWSER DOS',30,65);scene?.setScreenMessage('BROWSER DOS','Power on to start the WASM CPU');}
function render(){const s=adapter.status,live=s.state==='running',active=live||s.state==='paused',loading=s.state==='loading';
  $('startBtn').disabled=active||loading||mediaBusy||exporting;$('startBtn').textContent=loading?'Starting DOS…':'Power on DOS';
  $('stopBtn').disabled=(!active&&!loading)||exporting;$('pauseBtn').disabled=!active;$('pauseBtn').textContent=s.state==='paused'?'Resume':'Pause';
  $('focusBtn').disabled=!live||typing;$('focusBtn').textContent=focused?'Release keyboard':'Focus keyboard';
  $('mobileText').disabled=!live||typing;$('sendBtn').disabled=!live||typing;
  document.querySelectorAll('[data-key]').forEach(b=>b.disabled=!live||typing);
  for(const id of ['programFile','workspaceFiles','diskFile','workspaceMode','entryProgram'])$(id).disabled=active||loading||mediaBusy||exporting;
  $('exportDiskBtn').disabled=!active||exporting;$('exportDiskBtn').textContent=exporting?'Copying disk…':'Download current disk';$('speakerBtn').disabled=audioBusy;$('speakerBtn').textContent=s.speakerEnabled?'Mute PC speaker':'Enable PC speaker';$('speakerBtn').setAttribute('aria-pressed',String(s.speakerEnabled));
  $('metrics').textContent=`v86 + FreeDOS / emulators ${s.version} · ${s.state.toUpperCase()} · ${s.frames} real frames · ${s.width||640}×${s.height||400} · browser worker`;
}
function release(){focused=false;typingEpoch++;typing=false;adapter.releaseKeys();render();}
async function start(){if(mediaBusy||exporting)return;const intent=++loadEpoch;release();$('output').textContent='';say('Loading the local v86 + FreeDOS WASM files…');
  try{let options;const mode=$('workspaceMode').value;if(mode==='shell')options={shell:true};else if(mode==='files'){if(!workspaceFiles.length)throw Error('Choose a DOS file set first.');options={files:workspaceFiles,entry:$('entryProgram').value||null};}else if(mode==='disk'){if(!diskImage)throw Error('Choose a workbench disk first.');options={diskImage};}else{const r=await fetch(new URL('./programs/dos/KEYPROOF.COM',import.meta.url));if(!r.ok)throw Error(`Program download failed (${r.status}).`);options={program:new Uint8Array(await r.arrayBuffer())};}if(intent!==loadEpoch)return;await adapter.start(options);}catch(e){if(e.name!=='AbortError'&&intent===loadEpoch)say(e.message);}finally{render();}}
$('startBtn').addEventListener('click',start);
$('stopBtn').addEventListener('click',async()=>{if(['running','paused'].includes(adapter.status.state)&&!window.confirm('Power off discards this session’s in-memory disk changes. Download and verify a disk copy first to keep them. Power off anyway?'))return;loadEpoch++;release();await adapter.stop();blank();say('Powered off. The DOS worker and its memory have been released.');});
$('pauseBtn').addEventListener('click',()=>{release();adapter.pause(adapter.status.state!=='paused');say(adapter.status.state==='paused'?'DOS paused. Resume when you are ready.':'DOS resumed in your browser.');});
$('focusBtn').addEventListener('click',()=>{if(focused){release();return;}if(adapter.status.state!=='running')return;focused=true;$('viewport').focus();render();say('Physical keyboard goes to DOS. Press Escape to release it.');});
document.addEventListener('keydown',event=>{if(!focused||event.isComposing)return;if(event.code==='Escape'){event.preventDefault();release();return;}if(adapter.key(event.code,true))event.preventDefault();});
document.addEventListener('keyup',event=>{if(focused&&adapter.key(event.code,false))event.preventDefault();});
document.addEventListener('focusin',event=>{if(focused&&![$('viewport'),screen,$('focusBtn')].includes(event.target))release();});
window.addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{if(document.hidden){release();if(adapter.status.state==='running'){adapter.pause(true);say('DOS paused while this tab is hidden. Resume to continue.');}}});
window.addEventListener('beforeunload',event=>{if(['running','paused','loading'].includes(adapter.status.state)){event.preventDefault();event.returnValue='';}});
window.addEventListener('pagehide',()=>{loadEpoch++;release();adapter.stop();});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function tap(code,shift=false,epoch=typingEpoch){if(epoch!==typingEpoch)return;if(shift)adapter.key('ShiftLeft',true);adapter.key(code,true);await sleep(35);if(epoch!==typingEpoch)return;adapter.key(code,false);if(shift)adapter.key('ShiftLeft',false);await sleep(15);}
document.querySelectorAll('[data-key]').forEach(button=>button.addEventListener('click',async()=>{if(typing)return;release();const epoch=typingEpoch;typing=true;render();try{await tap(button.dataset.key,false,epoch);}finally{if(epoch===typingEpoch){typing=false;render();}}}));
function textKey(c){
  if(/[a-z]/i.test(c))return ['Key'+c.toUpperCase(),c===c.toUpperCase()];
  if(/[0-9]/.test(c))return ['Digit'+c,false];
  const plain={' ':'Space','\n':'Enter','\r':'Enter','\t':'Tab','`':'Backquote','-':'Minus','=':'Equal','[':'BracketLeft',']':'BracketRight','\\':'Backslash',';':'Semicolon',"'":'Quote',',':'Comma','.':'Period','/':'Slash'};
  if(plain[c])return [plain[c],false];
  const shifted={'!':'Digit1','@':'Digit2','#':'Digit3','$':'Digit4','%':'Digit5','^':'Digit6','&':'Digit7','*':'Digit8','(':'Digit9',')':'Digit0','~':'Backquote','_':'Minus','+':'Equal','{':'BracketLeft','}':'BracketRight','|':'Backslash',':':'Semicolon','"':'Quote','<':'Comma','>':'Period','?':'Slash'};
  return shifted[c]?[shifted[c],true]:null;
}
$('textForm').addEventListener('submit',async event=>{event.preventDefault();if(typing||adapter.status.state!=='running')return;const text=$('mobileText').value,keys=[...text].map(textKey);if(keys.some(k=>!k)){say('This DOS keyboard accepts US ASCII letters, digits and punctuation.');return;}release();const epoch=typingEpoch;typing=true;render();try{for(const key of keys){if(epoch!==typingEpoch||adapter.status.state!=='running')return;await tap(...key);}$('mobileText').value='';say(`Sent ${keys.length} real keystrokes to the DOS CPU.`);}finally{if(epoch===typingEpoch){typing=false;adapter.releaseKeys();render();}}});
function mediaAvailable(){return !mediaBusy&&!['loading','running','paused','stopping'].includes(adapter.status.state);}
function selectFiles(files,entry=''){workspaceFiles=files;$('entryProgram').replaceChildren();const shell=document.createElement('option');shell.value='';shell.textContent='FreeDOS shell';$('entryProgram').append(shell);for(const file of files){if(!/\.(COM|EXE)$/.test(file.name))continue;const option=document.createElement('option');option.value=file.name;option.textContent=file.name;$('entryProgram').append(option);}$('entryProgram').value=entry;$('workspaceMode').value='files';$('workspaceSummary').textContent=files.map(f=>f.name+' ('+f.contents.length+' bytes)').join(', ');}
async function importFiles(input,single=false){if(!mediaAvailable())return;const chosen=Array.from(input.files||[]);if(!chosen.length)return;const intent=++loadEpoch;mediaBusy=true;render();try{if(chosen.length>200||chosen.some(f=>f.size>DOS_MAX_FILE_BYTES)||chosen.reduce((n,f)=>n+Math.ceil(f.size/1024)*1024,0)>DOS_DISK_BYTES-208896)throw Error('Choose up to 200 files, each at most 2 MiB, fitting the 2.88 MB disk with FreeDOS.');const files=await Promise.all(chosen.map(async file=>({name:file.name,contents:new Uint8Array(await file.arrayBuffer())})));const prepared=prepareDosFiles(files,single?files[0].name:null);if(intent!==loadEpoch)return;selectFiles(prepared.files,prepared.entry||'');say('Files loaded as private copies. Choose a start program or the shell, then power on.');}catch(e){say(e.message);}finally{mediaBusy=false;input.value='';render();}}
$('programFile').addEventListener('change',()=>importFiles($('programFile'),true));
$('workspaceFiles').addEventListener('change',()=>importFiles($('workspaceFiles')));
$('diskFile').addEventListener('change',async()=>{if(!mediaAvailable())return;const input=$('diskFile'),file=input.files?.[0];if(!file)return;const intent=++loadEpoch;mediaBusy=true;render();try{if(!/\.img$/i.test(file.name)||file.size!==DOS_DISK_BYTES)throw Error('Choose a 2.88 MB .img disk exported by this workbench.');const bytes=copyDosDisk(new Uint8Array(await file.arrayBuffer()));if(intent!==loadEpoch)return;diskImage=bytes;$('workspaceMode').value='disk';say(file.name+' loaded as a private disk copy. Power on to boot it; its saved AUTOEXEC may run a program again.');}catch(e){say(e.message);}finally{mediaBusy=false;input.value='';render();}});
$('speakerBtn').addEventListener('click',async()=>{if(audioBusy)return;audioBusy=true;render();try{await adapter.enableSpeaker(!adapter.status.speakerEnabled);say(adapter.status.speakerEnabled?'PC speaker enabled. PIT square-wave audio only; not Sound Blaster or OPL.':'PC speaker muted.');}catch(e){say(e.message);}finally{audioBusy=false;render();}});
$('exportDiskBtn').addEventListener('click',async()=>{if(exporting)return;exporting=true;release();render();try{const bytes=await adapter.exportDisk(),url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'})),link=document.createElement('a');link.href=url;link.download='DOS-WORKSPACE.img';link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);say('Disk download requested. Verify the file finished downloading before powering off. Save within the DOS program before exporting; unsaved application memory is not included.');}catch(e){say(e.message);}finally{exporting=false;render();}});
try{scene=createRoomScene($('viewport'),{onScreen:()=>screen.focus(),onMachine:()=>say('This standalone slice runs DOS. C64 and Atari shelf models are previews.'),onDisks:()=>say('Choose program files or reopen a workbench disk below the flat screen.')});}catch(e){$('webglFallback').hidden=false;}
blank();render();setInterval(render,500);
