import {createBrowserDosAdapter} from './emulators/browser-dos.js';
import {createRoomScene} from './room-scene.js';
const $=id=>document.getElementById(id);
const screen=$('flatScreen'),ctx=screen.getContext('2d',{alpha:false});
let scene=null,focused=false,typing=false,typingEpoch=0,loadEpoch=0,selectedProgram=null;
const say=text=>{$('status').textContent=text;};
const adapter=createBrowserDosAdapter({
  onFrame(canvas){scene?.setFrame(canvas);ctx.imageSmoothingEnabled=false;ctx.drawImage(canvas,0,0,screen.width,screen.height);},
  onStatus(status){render();if(status.state==='error'){release();say(status.error);}else if(status.state==='running'){say('Live v86 + FreeDOS in your browser. Type a key to see the emulated CPU calculate its ASCII code.');}},
  onOutput(text){$('output').textContent=($('output').textContent+text.replace(/\x1b\[[0-9;]*m/g,'')).slice(-18000);}
});
function blank(){ctx.fillStyle='#071008';ctx.fillRect(0,0,640,400);ctx.fillStyle='#aabd91';ctx.font='22px monospace';ctx.fillText('SCREEN OFF / BROWSER DOS',30,65);scene?.setScreenMessage('BROWSER DOS','Power on to start the WASM CPU');}
function render(){const s=adapter.status,live=s.state==='running',active=live||s.state==='paused',loading=s.state==='loading';
  $('startBtn').disabled=active||loading;$('startBtn').textContent=loading?'Starting DOS…':'Power on DOS';
  $('stopBtn').disabled=!active&&!loading;$('pauseBtn').disabled=!active;$('pauseBtn').textContent=s.state==='paused'?'Resume':'Pause';
  $('focusBtn').disabled=!live||typing;$('focusBtn').textContent=focused?'Release keyboard':'Focus keyboard';
  $('mobileText').disabled=!live||typing;$('sendBtn').disabled=!live||typing;
  document.querySelectorAll('[data-key]').forEach(b=>b.disabled=!live||typing);
  $('metrics').textContent=`v86 + FreeDOS / emulators ${s.version} · ${s.state.toUpperCase()} · ${s.frames} real frames · ${s.width||640}×${s.height||400} · browser worker`;
}
function release(){focused=false;typingEpoch++;typing=false;adapter.releaseKeys();render();}
async function start(){const intent=++loadEpoch;release();$('output').textContent='';say('Loading the local v86 + FreeDOS WASM files…');
  try{let program=selectedProgram;if(!program){const r=await fetch(new URL('./programs/dos/KEYPROOF.COM',import.meta.url));if(!r.ok)throw new Error(`Program download failed (${r.status}).`);program=new Uint8Array(await r.arrayBuffer());}if(intent!==loadEpoch)return;await adapter.start({program,filename:'PROGRAM.COM'});}catch(e){if(e.name!=='AbortError'&&intent===loadEpoch)say(e.message);}finally{render();}}
$('startBtn').addEventListener('click',start);
$('stopBtn').addEventListener('click',async()=>{loadEpoch++;release();await adapter.stop();blank();say('Powered off. The DOS worker and its memory have been released.');});
$('pauseBtn').addEventListener('click',()=>{release();adapter.pause(adapter.status.state!=='paused');say(adapter.status.state==='paused'?'DOS paused. Resume when you are ready.':'DOS resumed in your browser.');});
$('focusBtn').addEventListener('click',()=>{if(focused){release();return;}if(adapter.status.state!=='running')return;focused=true;$('viewport').focus();render();say('Physical keyboard goes to DOS. Press Escape to release it.');});
document.addEventListener('keydown',event=>{if(!focused||event.isComposing)return;if(event.code==='Escape'){event.preventDefault();release();return;}if(adapter.key(event.code,true))event.preventDefault();});
document.addEventListener('keyup',event=>{if(focused&&adapter.key(event.code,false))event.preventDefault();});
document.addEventListener('focusin',event=>{if(focused&&![$('viewport'),screen,$('focusBtn')].includes(event.target))release();});
window.addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{if(document.hidden){release();if(adapter.status.state==='running'){adapter.pause(true);say('DOS paused while this tab is hidden. Resume to continue.');}}});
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
$('programFile').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;const intent=++loadEpoch;try{if(!/\.com$/i.test(file.name)||file.size<1||file.size>65280)throw new Error('Choose a .COM file of 1–65,280 bytes.');const bytes=new Uint8Array(await file.arrayBuffer());if(intent!==loadEpoch)return;release();await adapter.stop();selectedProgram=bytes;blank();say(`${file.name} loaded locally. Power on DOS to execute it. No upload was made.`);}catch(e){say(e.message);}finally{event.target.value='';}});
try{scene=createRoomScene($('viewport'),{onScreen:()=>screen.focus(),onMachine:()=>say('This standalone slice runs DOS. C64 and Atari shelf models are previews.'),onDisks:()=>say('Use “Load your own .COM” below the flat screen to run a local native program.')});}catch(e){$('webglFallback').hidden=false;}
blank();render();setInterval(render,500);
