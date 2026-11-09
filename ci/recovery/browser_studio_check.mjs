// No dependencies or downloads. Uses the approved runner's preinstalled Chrome.
// Actual headless layout/DOM checks with intentional WebGL fallback, not device QA.
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const repo=resolve(process.argv[2]),profile=mkdtempSync(join(tmpdir(),'second-life-browser-'));
let chrome,server,ws;const pending=new Map();let sequence=0;const results=[],errors=[];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function receiveLine(child,stream,pattern){return new Promise((res,rej)=>{let text='';const timer=setTimeout(()=>rej(Error('Startup deadline exceeded')),20000);child[stream].on('data',chunk=>{text+=chunk;const match=text.match(pattern);if(match){clearTimeout(timer);res(match[1]);}});child.on('exit',()=>{clearTimeout(timer);rej(Error('Process exited during startup: '+text.slice(-2000)));});child.on('error',error=>{clearTimeout(timer);rej(error);});});}
function send(method,params={},sessionId){const id=++sequence;return new Promise((res,rej)=>{const timer=setTimeout(()=>{pending.delete(id);rej(Error(method+' deadline'));},20000);pending.set(id,{res,rej,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
try{
 assert(Number(process.versions.node.split('.')[0])>=22&&typeof WebSocket==='function','Preinstalled Node 22+ with WebSocket is required; nothing is installed');
 const executable=execFileSync('bash',['-lc','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
 server=spawn('python',['-u',join(repo,'vintage-workbench-ui/serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});
 const endpoint=await receiveLine(server,'stdout',/(http:\/\/127\.0\.0\.1:\d+\/)/);
 chrome=spawn(executable,['--headless','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 const debugging=await receiveLine(chrome,'stderr',/DevTools listening on (ws:\/\/\S+)/);
 ws=new WebSocket(debugging);await new Promise((res,rej)=>{ws.addEventListener('open',res,{once:true});ws.addEventListener('error',rej,{once:true});});
 ws.addEventListener('message',event=>{const value=JSON.parse(event.data);if(value.id){const p=pending.get(value.id);if(!p)return;pending.delete(value.id);clearTimeout(p.timer);value.error?p.rej(Error(value.error.message)):p.res(value.result);}else if(value.method==='Runtime.exceptionThrown')errors.push(value.params.exceptionDetails.text+': '+(value.params.exceptionDetails.exception?.description||''));});
 for(const size of [{name:'desktop',width:1440,height:1000},{name:'mobile',width:390,height:844},{name:'narrow',width:320,height:740}]){
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const cmd=(m,p)=>send(m,p,sessionId),evaluate=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:size.width,height:size.height,deviceScaleFactor:1,mobile:false});
  await cmd('Page.addScriptToEvaluateOnNewDocument',{source:"const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args)};"});
  await cmd('Page.navigate',{url:endpoint+'room.html'});
  let loaded=false;for(let i=0;i<100;i++){loaded=await evaluate("!!document.querySelector('#source')?.value && document.body.classList.contains('flat-room')");if(loaded)break;await pause(100);}assert(loaded,'Room must load source in intentional fallback');
  await evaluate("document.getElementById('ideFullscreen').click()");await pause(250);
  const originalSource=await evaluate("document.getElementById('source').value");
  for(const [toggle,panel,label] of [['learningToggle','learningPanel','learning'],['creationToggle','creationGuide','guide'],['kiroToggle','kiroPanel','kiro']]){
   await evaluate(`document.getElementById('${toggle}').scrollIntoView({block:'nearest',inline:'nearest'});document.getElementById('${toggle}').click();document.getElementById('${panel}').scrollTop=0;`);await pause(150);
   const metrics=await evaluate(`(()=>{const e=document.getElementById('${panel}'),r=e.getBoundingClientRect();return{left:r.left,right:r.right,width:r.width,height:r.height,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,hidden:e.hidden,font:getComputedStyle(e).fontSize,bodyWidth:document.documentElement.scrollWidth,viewport:innerWidth,inputs:[...e.querySelectorAll('select,textarea')].filter(x=>x.getClientRects().length).map(x=>({id:x.id,font:getComputedStyle(x).fontSize})),buttons:[...e.querySelectorAll('button')].filter(x=>x.getClientRects().length).map(x=>({id:x.id,height:x.getBoundingClientRect().height})),capability:document.getElementById('kiroCapability').textContent}})()`);
   assert.equal(metrics.hidden,false);assert(metrics.width>200);assert(metrics.scrollWidth<=metrics.clientWidth+1,'Panel must not overflow horizontally');assert.equal(metrics.font,'14px');assert(metrics.bodyWidth<=metrics.viewport+1,'Document must not overflow horizontally');assert(metrics.left>=-1&&metrics.right<=metrics.viewport+1,'Panel must fit the viewport');assert(metrics.buttons.every(x=>x.height>=43.5),'All visible panel buttons need 44px targets');
   if(size.width<900)assert(metrics.inputs.every(x=>parseFloat(x.font)>=16),'Compact inputs need 16px text');
   if(label==='kiro'){assert.equal(metrics.capability,'Private service required');assert(await evaluate("document.getElementById('kiroSend').disabled"));}
   const image=await cmd('Page.captureScreenshot',{format:'jpeg',quality:65,captureBeyondViewport:false});assert(image.data.length<500000,'Bound screenshot log size');
   console.log('STUDIO_SCREENSHOT_'+size.name+'_'+label+'_BEGIN');for(let i=0;i<image.data.length;i+=4096)console.log(image.data.slice(i,i+4096));console.log('STUDIO_SCREENSHOT_END');
   results.push({viewport:size,panel:label,...metrics});
  }
  // Return to a lesson through real browser DOM events; no native build or model call.
  await evaluate("document.getElementById('learningToggle').click();document.getElementById('learningBrowse').open=true;document.getElementById('learningLessonCards').children[1].click()");
  assert.equal(await evaluate("document.getElementById('learningSelect').value"),'ghost-height');assert.equal(await evaluate("document.activeElement.id"),'learningTitle');assert.equal(await evaluate("document.getElementById('source').value"),originalSource);
  await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  assert.equal(await evaluate("document.getElementById('learningPanel').hidden"),true);assert.equal(await evaluate("document.activeElement.id"),'learningToggle');
  await send('Target.closeTarget',{targetId});
 }
 assert.equal(errors.length,0,JSON.stringify(errors));
 console.log('STUDIO_BROWSER_REPORT='+JSON.stringify({status:'passed',scope:'Actual headless Chrome with intentional WebGL fallback; no physical device, live Kiro or native runtime acceptance',results,errors}));
}catch(error){console.log('STUDIO_BROWSER_REPORT='+JSON.stringify({status:'failed',error:String(error.stack||error),results,errors}));process.exitCode=1;}
finally{ws?.close();chrome?.kill();server?.kill();for(const p of pending.values()){clearTimeout(p.timer);p.rej(Error('Browser check ended'));}await pause(500);rmSync(profile,{recursive:true,force:true});}
