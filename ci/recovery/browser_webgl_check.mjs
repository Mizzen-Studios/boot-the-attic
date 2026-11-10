// Test-only, no downloads, source changes, authentication or browser security flags.
// Use only on the complete immutable candidate in an already-approved hosted runner.
import {spawn, execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const repo=resolve(process.argv[2]);
const results=[];
let server,chrome,ws;
const profiles=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const deadline=setTimeout(()=>{chrome?.kill();server?.kill();console.error('WEBGL_CHECK_HARD_TIMEOUT');process.exit(1)},180000);
function ready(child,stream,pattern){return new Promise((resolve,reject)=>{let text='';const timer=setTimeout(()=>reject(Error('Startup timeout: '+text.slice(-1500))),20000);child[stream].on('data',c=>{text=(text+c).slice(-8000);const m=text.match(pattern);if(m){clearTimeout(timer);resolve(m[1])}});child.on('error',e=>{clearTimeout(timer);reject(e)});child.on('exit',()=>{clearTimeout(timer);reject(Error('Startup exited: '+text.slice(-1500)))});});}
try{
 assert(Number(process.versions.node.split('.')[0])>=22&&typeof WebSocket==='function');
 const executable=execFileSync('bash',['-lc','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
 console.log('WEBGL_BROWSER_VERSION='+execFileSync(executable,['--version'],{encoding:'utf8'}).trim());
 server=spawn('python',['-u',join(repo,'vintage-workbench-ui/serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});
 const endpoint=await ready(server,'stdout',/(http:\/\/127\.0\.0\.1:\d+\/)/);
 // Default Chrome already creates a real WebGL2 context. Exercise the app's
 // existing compact/reduced-motion path to avoid software-rendering overload.
 for(const mode of [{name:'mesh-and-native-play-640',width:640,height:480,args:[]}]){
  const profile=mkdtempSync(join(tmpdir(),'second-life-webgl-'));profiles.push(profile);
  const result={mode:mode.name,args:mode.args,viewport:{width:mode.width,height:mode.height},errors:[],screenshotErrors:[],checks:[]};results.push(result);
  const pending=new Map();let sequence=0;
  const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(Error(method+' timeout'))},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))});
  try{
   chrome=spawn(executable,['--headless','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,...mode.args,'about:blank'],{stdio:['ignore','ignore','pipe']});
   const debugging=await ready(chrome,'stderr',/DevTools listening on (ws:\/\/\S+)/);
   ws=new WebSocket(debugging);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
   ws.addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.id){const p=pending.get(d.id);if(!p)return;pending.delete(d.id);clearTimeout(p.timer);d.error?p.reject(Error(d.error.message)):p.resolve(d.result)}else if(d.method==='Runtime.exceptionThrown'&&result.errors.length<20)result.errors.push((d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text).slice(0,1500))});
   const info=await send('SystemInfo.getInfo');result.gpu={devices:info.gpu.devices,featureStatus:info.gpu.featureStatus,auxAttributes:info.gpu.auxAttributes};
   const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
   const cmd=(m,p)=>send(m,p,sessionId);
   const evaluate=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value};
   const until=async(expression,label,ms=20000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await evaluate(expression))return;await pause(200)}throw Error(label+' timeout')};
   const click=async id=>{const point=await evaluate(`(()=>{const e=document.getElementById(${JSON.stringify(id)});if(!e||e.disabled)throw Error('Unavailable control');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();if(r.width<1||r.height<1)throw Error('Invisible control');return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await cmd('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1})};
   const key=async(k,code,keyCode)=>{await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:k,code,windowsVirtualKeyCode:keyCode});await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:keyCode})};
   const clickCanvas=async(x,y)=>{assert.equal(await evaluate(`(()=>{const e=document.elementFromPoint(${x},${y});return e?.tagName==='CANVAS'&&e.parentElement?.id==='viewport'})()`),true,'Observed mesh coordinate must hit the actual WebGL canvas');await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1})};
   const shot=async label=>{try{const image=await cmd('Page.captureScreenshot',{format:'jpeg',quality:65,captureBeyondViewport:false});assert(image.data.length<700000);const hash=createHash('sha256').update(Buffer.from(image.data,'base64')).digest('hex');console.log('WEBGL_SCREENSHOT_'+mode.name+'_'+label+'_BEGIN');for(let i=0;i<image.data.length;i+=4096)console.log(image.data.slice(i,i+4096));console.log('WEBGL_SCREENSHOT_END');return hash}catch(e){result.screenshotErrors.push({label,error:String(e)});return null}};
   await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:mode.width,height:mode.height,deviceScaleFactor:1,mobile:false});
   await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   await cmd('Page.navigate',{url:endpoint+'room.html'});
   await until("!!document.getElementById('source')?.value && (document.body.classList.contains('scene-ready') || document.body.classList.contains('flat-room'))",'room initialisation');
   result.scene=await evaluate(`(()=>{const c=document.querySelector('#viewport>canvas'),g=c&&(c.getContext('webgl2')||c.getContext('webgl'));const ext=g?.getExtension('WEBGL_debug_renderer_info');return{ready:document.body.classList.contains('scene-ready'),flat:document.body.classList.contains('flat-room'),error:document.getElementById('webglError')?.textContent,canvas:c?{width:c.width,height:c.height}:null,context:g?{version:g.getParameter(g.VERSION),renderer:g.getParameter(g.RENDERER),vendor:g.getParameter(g.VENDOR),unmaskedRenderer:ext?g.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,lost:g.isContextLost()}:null}})()`);
   if(!result.scene.ready||result.scene.flat||!result.scene.context){result.status='unavailable';continue}
   assert(!result.scene.context.lost);assert(result.scene.canvas.width>0&&result.scene.canvas.height>0);
   result.checks.push('Real application WebGL context created, scene-ready, no flat fallback');
   await click('roomControlsOpen');await until("document.getElementById('roomControlsDialog').open",'room controls');
   await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
   await until("!document.getElementById('roomControlsDialog').open && document.activeElement.id==='roomControlsOpen'",'Escape closes menu and restores focus');result.checks.push('Native Escape closes room menu and restores focus');
   result.initialScreenshot=await shot('initial');
   // These coordinates are from the reviewed 640x480 real WebGL screenshot.
   // Click the handheld shell, not its DOM framebuffer or an accessible proxy.
   await clickCanvas(485,335);await until("document.body.dataset.screen==='machine'",'handheld mesh focus');
   result.checks.push('Actual WebGL handheld-shell raycast focuses vintage screen');
   await click('roomControlsOpen');await click('deskReturn');await until("!document.body.dataset.screen",'return from mesh focus');await pause(500);
   // Reduced Motion deliberately disables room dragging. Exercise the normal
   // user preference briefly, leaving the compact low-detail renderer unchanged.
   await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
   assert.equal(await evaluate("document.elementFromPoint(600,440)?.parentElement?.id"),'viewport');
   await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:600,y:440});await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:600,y:440,button:'left',clickCount:1});
   await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:560,y:415,buttons:1});
   await until("document.querySelector('#viewport>canvas').style.cursor==='grabbing'",'camera drag');await pause(500);result.dragScreenshot=await shot('camera-drag');
   await key('Escape','Escape',27);await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:560,y:415,button:'left',clickCount:1});
   await until("document.querySelector('#viewport>canvas').style.cursor!=='grabbing' && !document.body.dataset.screen",'Escape cancels camera drag');
   result.checks.push('Actual canvas drag enters grabbing state; native Escape cancels gesture without opening a screen');
   await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await pause(700);
   await clickCanvas(387,111);await until("document.body.dataset.activeMachine==='nes'",'NES shelf mesh selection');await until("document.getElementById('source').value.includes('nes')||document.getElementById('source').value.includes('NES')",'NES source');
   result.nesScreenshot=await shot('nes-selected');result.checks.push('Actual NES shelf mesh selects NES machine and loads its source');
   await clickCanvas(320,100);await until("document.body.dataset.activeMachine==='gameboy'",'Game Boy shelf mesh selection');await until("document.getElementById('source').value.includes('ghost-garden')",'Game Boy source');
   result.checks.push('Actual Game Boy shelf mesh returns to Game Boy source');
   await click('roomControlsOpen');await until("document.getElementById('roomControlsDialog').open",'room controls reopened');
   await click('viewBtn');await until("document.getElementById('viewBtn').getAttribute('aria-pressed')==='true' && !document.getElementById('roomControlsDialog').open",'shelf camera');await pause(1500);
   result.shelfScreenshot=await shot('shelf');
   result.checks.push('Native pointer menu click opens shelf camera and closes modal');
   await click('roomControlsOpen');await click('viewBtn');await until("document.getElementById('viewBtn').getAttribute('aria-pressed')==='false'",'return to desk');await pause(1000);
   await click('roomControlsOpen');await click('editorOpen');await until("document.body.dataset.screen==='laptop'",'code screen');await pause(500);
   result.editorScreenshot=await shot('code-screen');
   result.checks.push('Native pointer controls return to desk and focus the code surface');
   await click('idePrimaryAction');
   await until("document.getElementById('diagnostics').textContent.includes('\"kind\": \"compiled\"')&&!document.getElementById('focusBtn').disabled",'native Game Boy build and runtime',40000);
   result.nativeBuild=await evaluate("JSON.parse(document.getElementById('diagnostics').textContent)");assert.equal(result.nativeBuild.kind,'compiled');assert.equal(result.nativeBuild.machineId,'gameboy');
   await click('idePrimaryAction');await until("document.body.dataset.screen==='machine'",'view running machine');
   await click('flatScreen');await until("document.getElementById('focusBtn').textContent==='Release keyboard'",'keyboard capture');
   const frameHash=()=>evaluate("(async()=>{const c=document.getElementById('flatScreen'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',d)),x=>x.toString(16).padStart(2,'0')).join('')})()");
   result.frameBeforeInput=await frameHash();
   await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});await pause(400);await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});await pause(100);
   result.frameAfterInput=await frameHash();assert.notEqual(result.frameBeforeInput,result.frameAfterInput,'Native framebuffer changes after held ArrowRight');
   await key('Escape','Escape',27);await until("document.getElementById('focusBtn').textContent==='Focus keyboard'",'release emulator keyboard');
   result.playScreenshot=await shot('native-gameboy-play');result.checks.push('Native build runs in 3D scene; framebuffer keyboard capture, held ArrowRight frame change and Escape release verified');
   assert.equal(await evaluate("document.body.classList.contains('scene-ready')&&!document.body.classList.contains('flat-room')"),true);
   assert.equal(result.errors.length,0,JSON.stringify(result.errors));assert.equal(result.screenshotErrors.length,0,JSON.stringify(result.screenshotErrors));assert.notEqual(result.initialScreenshot,result.shelfScreenshot);result.checks.push('Scene and shelf rendered screenshots differ');result.status='passed';
  }catch(error){result.status='failed';result.error=String(error.stack||error)}
  finally{ws?.close();chrome?.kill();await pause(250);for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('closed'))}pending.clear()}
 }
 console.log('WEBGL_BROWSER_REPORT='+JSON.stringify({status:results.every(r=>r.status==='passed')?'passed':'blocked',scope:'Immutable local candidate on standard hosted runner, actual software/hardware renderer recorded. Not hosted Vercel auth/CDN or physical-device acceptance.',results}));
 if(!results.every(r=>r.status==='passed'))process.exitCode=1;
}catch(error){console.log('WEBGL_BROWSER_REPORT='+JSON.stringify({status:'failed',error:String(error.stack||error),results}));process.exitCode=1}
finally{clearTimeout(deadline);ws?.close();chrome?.kill();server?.kill();await pause(250);for(const p of profiles)rmSync(p,{recursive:true,force:true})}
