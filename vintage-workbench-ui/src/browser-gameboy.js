import {compileGameBoy} from './compilers/browser-rgbds.js';
import {createBrowserGameBoyAdapter} from './emulators/browser-gameboy.js';

const $=id=>document.getElementById(id);
const screen=$('screen'), context=screen.getContext('2d');
context.imageSmoothingEnabled=false;
let generation=0, revision=0, importIntent=0, operation=false, focused=false, sourceDirty=false;
let abortController=null, artifact=null, runtimeState={state:'idle'}, transition=Promise.resolve();
const held=new Set(), controlHeld=new Set();
const status=text=>{$('buildStatus').textContent=text;};
const sha256=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
const adapter=createBrowserGameBoyAdapter({
  onFrame(canvas){context.drawImage(canvas,0,0,160,144);},
  onStatus(state){runtimeState=state;render();},
  onOutput(text){if(text) $('runtimeStatus').textContent=text;}
});
function render(){
  const live=['running','paused'].includes(runtimeState.state);
  $('build').disabled=operation || !$('source').value.trim();
  $('cancel').hidden=!operation;
  $('download').disabled=!artifact || operation || artifact.source!==null && artifact.revision!==revision;
  $('pause').disabled=!live;
  $('pause').textContent=runtimeState.state==='paused'?'Resume':'Pause';
  $('stop').disabled=!live && !operation && runtimeState.state!=='loading';
  $('focus').disabled=runtimeState.state!=='running';
  $('focus').textContent=focused?'Release keyboard':'Focus keyboard';
  $('power').dataset.on=String(live);
  $('power').querySelector('small').textContent=live?'POWER ON':'POWER OFF';
  document.querySelectorAll('[data-key]').forEach(button=>button.disabled=runtimeState.state!=='running');
  if(runtimeState.state==='error')$('runtimeStatus').textContent=runtimeState.error||'Emulator error.';
  else if(runtimeState.state==='running')$('runtimeStatus').textContent=`Real browser-local Game Boy · ${runtimeState.frames} frames · ${focused?'keyboard focused':'keyboard released'}`;
  else $('runtimeStatus').textContent=`Emulator ${runtimeState.state}. Source and ROM never leave this browser.`;
}
function release(){for(const code of new Set([...held,...controlHeld]))adapter.key(code,false);held.clear();controlHeld.clear();focused=false;render();}
function cancel(message='Build cancelled. Your source remains open.'){
  generation++;abortController?.abort();abortController=null;operation=false;release();status(message);render();
}
async function stop(){cancel('Emulator stopped. Your source and last build remain available.');await adapter.stop();}
async function runProgram(bytes,id){
  transition=transition.catch(()=>{}).then(async()=>{
    if(id!==generation)return;
    release();await adapter.stop();
    if(id!==generation)return;
    await adapter.start({program:bytes,filename:'GHOST-GARDEN.GB'});
    if(id!==generation)await adapter.stop();
    else if(document.hidden){release();adapter.pause(true);}
  });
  return transition;
}
async function build(){
  if(operation)return;
  const source=$('source').value,sourceRevision=revision,id=++generation;
  const controller=new AbortController();abortController=controller;operation=true;render();
  status('Compiling in a local Web Worker: rgbasm → rgblink → rgbfix…');
  try{
    const result=await compileGameBoy(source,{signal:controller.signal});
    if(id!==generation || sourceRevision!==revision)return;
    const digest=await sha256(result.program);
    if(digest!==result.binarySha256)throw new Error('Compiler result checksum mismatch. The ROM was not started.');
    if(id!==generation || sourceRevision!==revision)return;
    artifact={bytes:result.program.slice(),sha256:digest,source,revision:sourceRevision};
    $('evidence').textContent=JSON.stringify({target:'Game Boy DMG',compiler:result.compilerVersion,bytes:result.program.length,sourceSha256:result.sourceSha256,binarySha256:digest,diagnostics:result.diagnostics},null,2);
    await runProgram(artifact.bytes,id);
    if(id!==generation)return;
    status('Built a native .GB cartridge and loaded those exact bytes into browser-local binjgb. Use arrows to move; Z changes the palette.');
  }catch(error){if(id===generation){$('evidence').textContent=(error.diagnostics||[]).join('\n')||error.message;status(error.name==='AbortError'?'Build cancelled. Your source remains open.':error.message);}}
  finally{if(id===generation){operation=false;abortController=null;render();}}
}
function download(bytes,name,type){const blob=new Blob([bytes],{type});const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
$('build').addEventListener('click',build);
$('cancel').addEventListener('click',()=>{cancel();adapter.stop();});
$('stop').addEventListener('click',stop);
$('pause').addEventListener('click',()=>{release();adapter.pause(runtimeState.state!=='paused');});
$('focus').addEventListener('click',()=>{if(focused)release();else if(runtimeState.state==='running'){focused=true;screen.focus();render();}});
$('source').addEventListener('input',()=>{revision++;importIntent++;sourceDirty=true;if(operation){cancel('Source changed; the older build was cancelled. Build again when ready.');adapter.stop();}else status('Source changed. Rebuild to change the cartridge. Any running program is the previous build.');render();});
$('download').addEventListener('click',async()=>{
  const current=artifact,id=generation;
  if(!current || current.source!==null && current.revision!==revision)return;
  try{if(await sha256(current.bytes)!==current.sha256)throw new Error('ROM checksum mismatch. Download cancelled.');if(id!==generation || artifact!==current || current.source!==null && current.revision!==revision)return;download(current.bytes,'GHOST-GARDEN.GB','application/octet-stream');status('Native .GB download started. Physical Game Boy or flash-cartridge compatibility has not been tested.');}catch(error){status(error.message);}
});
$('exportSource').addEventListener('click',()=>{download($('source').value,'ghost-garden.asm','text/plain');status('Assembly source download started. Keep that file before closing or replacing this source.');});
$('importSource').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  const intent=++importIntent,sourceRevision=revision;
  try{
    if(file.size>32768)throw new Error('Assembly source must be at most 32 KiB.');
    const text=await file.text();
    if(intent!==importIntent || sourceRevision!==revision)return;
    if(sourceDirty && !window.confirm('Replace the current edited source? Save a source copy first if you want to keep it.'))return;
    cancel('Source imported. Build it locally to create a new cartridge.');const loadGeneration=generation;await adapter.stop();
    if(intent!==importIntent || sourceRevision!==revision || loadGeneration!==generation)return;
    $('source').value=text;revision++;sourceDirty=false;artifact=null;render();
  }catch(error){if(intent===importIntent)status(error.message);}finally{if(intent===importIntent)event.target.value='';}
});
$('importRom').addEventListener('change',async event=>{
  const file=event.target.files?.[0];if(!file)return;
  const intent=++importIntent,id=++generation;abortController?.abort();operation=true;release();render();
  try{
    if(file.size>8*1024*1024)throw new Error('Cartridge exceeds the 8 MiB limit.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const digest=await sha256(bytes);
    if(intent!==importIntent || id!==generation)return;
    await runProgram(bytes,id);
    if(id!==generation)return;
    artifact={bytes,sha256:digest,source:null,revision:null};
    $('evidence').textContent=JSON.stringify({target:'Imported Game Boy cartridge',filename:file.name,bytes:bytes.length,binarySha256:digest,sourceIncluded:false},null,2);
    status('Imported ROM is running in browser-local binjgb. The editor source is separate and was not changed.');
  }catch(error){if(id===generation)status(error.message);}finally{if(id===generation){operation=false;abortController=null;event.target.value='';render();}}
});
document.addEventListener('keydown',event=>{
  if(!focused)return;
  if(event.code==='Escape'){event.preventDefault();release();return;}
  if(event.repeat || held.has(event.code))return;
  if(adapter.key(event.code,true)){event.preventDefault();held.add(event.code);}
});
document.addEventListener('keyup',event=>{if(held.delete(event.code)){event.preventDefault();if(!controlHeld.has(event.code))adapter.key(event.code,false);}});
document.addEventListener('focusin',event=>{if((focused || controlHeld.size>0) && event.target!==screen && event.target!==$('focus'))release();});
window.addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{if(document.hidden){release();adapter.pause(true);}});
for(const button of document.querySelectorAll('[data-key]')){
  const up=event=>{event.preventDefault();controlHeld.delete(button.dataset.key);if(!held.has(button.dataset.key))adapter.key(button.dataset.key,false);};
  button.addEventListener('pointerdown',event=>{event.preventDefault();if(adapter.key(button.dataset.key,true)){controlHeld.add(button.dataset.key);button.setPointerCapture(event.pointerId);}});
  button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);
  button.addEventListener('keydown',event=>{if(event.code==='Space'||event.code==='Enter'){event.preventDefault();if(adapter.key(button.dataset.key,true))controlHeld.add(button.dataset.key);}});
  button.addEventListener('keyup',event=>{if(event.code==='Space'||event.code==='Enter'){up(event);}});
}
window.addEventListener('beforeunload',event=>{if(sourceDirty){event.preventDefault();event.returnValue='';}});
window.addEventListener('pagehide',()=>{cancel();adapter.dispose();});
(async()=>{
  const version=revision;
  try{const response=await fetch(new URL('./examples/ghost-garden.asm',import.meta.url));if(!response.ok)throw new Error('Original sample source could not load.');const text=await response.text();if(version!==revision)return;$('source').value=text;status('Ready. Build and run compiles entirely in your browser. No Kiro account is needed for this homebrew demo.');render();}
  catch(error){status(error.message);render();}
})();
render();
