// No dependencies or downloads. Uses the approved runner's preinstalled Chrome.
// Actual Chrome DOM/layout, local compiler/runtime and measured-cartridge checks.
// Usage: node browser_council_check.mjs /absolute/complete/repository
// No sandbox bypass, downloads, external services or source mutation.
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
assert(process.argv[2], "Supply a complete repository root");
const repo=resolve(process.argv[2]),profile=mkdtempSync(join(tmpdir(),'second-life-browser-'));
let chrome,server,ws;const pending=new Map();let sequence=0;const results=[],errors=[];
const deadline=setTimeout(()=>{console.error('COUNCIL_BROWSER_HARD_TIMEOUT');chrome?.kill();server?.kill();process.exit(1);},900000);
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function receiveLine(child,stream,pattern){return new Promise((res,rej)=>{let text='';const timer=setTimeout(()=>rej(Error('Startup deadline exceeded')),20000);child[stream].on('data',chunk=>{text=(text+chunk).slice(-16384);const match=text.match(pattern);if(match){clearTimeout(timer);res(match[1]);}});child.on('exit',()=>{clearTimeout(timer);rej(Error('Process exited during startup: '+text.slice(-2000)));});child.on('error',error=>{clearTimeout(timer);rej(error);});});}
function send(method,params={},sessionId){const id=++sequence;return new Promise((res,rej)=>{const timer=setTimeout(()=>{pending.delete(id);rej(Error(method+' deadline'));},20000);pending.set(id,{res,rej,timer});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});}
try{
 assert(Number(process.versions.node.split('.')[0])>=22&&typeof WebSocket==='function','Preinstalled Node 22+ with WebSocket is required; nothing is installed');
 const executable=execFileSync('bash',['-lc','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
 server=spawn('python',['-u',join(repo,'vintage-workbench-ui/serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});
 const endpoint=await receiveLine(server,'stdout',/(http:\/\/127\.0\.0\.1:\d+\/)/);
 chrome=spawn(executable,['--headless','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
 const debugging=await receiveLine(chrome,'stderr',/DevTools listening on (ws:\/\/\S+)/);
 ws=new WebSocket(debugging);await new Promise((res,rej)=>{ws.addEventListener('open',res,{once:true});ws.addEventListener('error',rej,{once:true});});
 ws.addEventListener('message',event=>{const value=JSON.parse(event.data);if(value.id){const p=pending.get(value.id);if(!p)return;pending.delete(value.id);clearTimeout(p.timer);value.error?p.rej(Error(value.error.message)):p.res(value.result);}else if(value.method==='Runtime.exceptionThrown'){if(errors.length<50)errors.push((value.params.exceptionDetails.text+': '+(value.params.exceptionDetails.exception?.description||'')).slice(0,2000));}else if(value.method==='Page.javascriptDialogOpening'){const allowed=value.params.type==='confirm'&&value.params.message.startsWith('Play this measured cartridge?');if(!allowed&&errors.length<50)errors.push('Unexpected dialog: '+value.params.message.slice(0,500));void send('Page.handleJavaScriptDialog',{accept:allowed},value.sessionId).catch(e=>errors.push(String(e).slice(0,500)));}});
 for(const size of [{name:'desktop',width:1440,height:1000},{name:'mobile',width:390,height:844},{name:'narrow',width:320,height:740}]){
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const cmd=(m,p)=>send(m,p,sessionId),evaluate=async expression=>{const r=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const until=async(expression,label,timeout=120000)=>{const end=Date.now()+timeout;while(Date.now()<end){if(await evaluate(expression))return;await pause(150);}throw Error(label+' timed out: '+await evaluate("document.getElementById('status')?.textContent+' / '+document.getElementById('foundryProofStatus')?.textContent"));};
  // Focus only the surface when needed. skipEditor also closes support panels
  // through Kiro's restoreEditorFocus -> openSource -> compact showCode path.
  const click=async id=>{await evaluate(`(()=>{if(document.body.dataset.screen!=='laptop')document.getElementById('editorOpen').click();const b=document.getElementById(${JSON.stringify(id)});if(!b||b.disabled||b.closest('[hidden],[inert]'))throw Error('Unavailable control: '+${JSON.stringify(id)});b.scrollIntoView({block:'center'});b.click();})()`);};
  const screenshot=async label=>{const image=await cmd('Page.captureScreenshot',{format:'jpeg',quality:60,captureBeyondViewport:false});assert(image.data.length<500000,'Bound screenshot size');console.log('COUNCIL_SCREENSHOT_'+label+'_BEGIN');for(let i=0;i<image.data.length;i+=4096)console.log(image.data.slice(i,i+4096));console.log('COUNCIL_SCREENSHOT_END');};
  const open=async(toggle,panel)=>{if(await evaluate(`document.getElementById('${panel}').hidden`))await click(toggle);};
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
   console.log('COUNCIL_SCREENSHOT_'+size.name+'_'+label+'_BEGIN');for(let i=0;i<image.data.length;i+=4096)console.log(image.data.slice(i,i+4096));console.log('COUNCIL_SCREENSHOT_END');
   results.push({viewport:size,panel:label,...metrics});
  }
  // Check labels as rendered boxes, including wrapped 'Before/After' examples.
  await open('learningToggle','learningPanel');
  const labels=await evaluate(`['learningFrom','learningTo'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return{id,text:e.textContent,width:r.width,height:r.height,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,left:r.left,right:r.right,parentLeft:p.left,parentRight:p.right}})`);
  for(const label of labels){assert(label.text&&label.width>0&&label.height>0,'Example label must render');assert(label.scrollWidth<=label.clientWidth+1,'Example text must wrap without clipping');assert(label.left>=label.parentLeft-1&&label.right<=label.parentRight+1,'Example label must fit its column');}
  const badges=await evaluate(`[...document.querySelectorAll('#learningChange>div>span')].map(e=>({text:e.textContent,width:e.clientWidth,scroll:e.scrollWidth,height:e.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(e).lineHeight),whiteSpace:getComputedStyle(e).whiteSpace}))`);
  assert.equal(badges.length,2);for(const badge of badges){assert(['FROM','TRY'].includes(badge.text));assert.equal(badge.whiteSpace,'nowrap');assert(badge.scroll<=badge.width+1&&badge.height<=badge.lineHeight+1,'Example badge remains on one line');}
  await click('learningReset');
  await until(`document.getElementById('learningAction').textContent==='Confirm prediction'`,'Prediction stage');
  await click('learningAction');
  assert.match(await evaluate("document.getElementById('learningNotice').textContent"),/Choose a prediction/);
  assert.equal(await evaluate("document.activeElement.id"),'learningPrediction');
  // Native input/change events must update only the draft; no source/build side effects.
  const beforeDraft=await evaluate("document.getElementById('diagnostics').textContent");
  for(const value of ['0','1','']){
   await evaluate(`(()=>{const e=document.getElementById('learningPrediction');e.focus();e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
   assert.equal(await evaluate("document.getElementById('learningPrediction').value"),value);
   assert.equal(await evaluate("document.getElementById('learningPredictionBlock').hidden"),false);
   assert.equal(await evaluate("document.getElementById('learningAction').textContent"),'Confirm prediction');
   assert.equal(await evaluate("document.getElementById('source').value"),originalSource);
   assert.equal(await evaluate("document.getElementById('diagnostics').textContent"),beforeDraft);
  }
  await evaluate("(()=>{const p=document.getElementById('learningPrediction');p.value='1';p.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await click('learningClose');await open('learningToggle','learningPanel');
  assert.equal(await evaluate("document.getElementById('learningPrediction').value"),'1','Draft survives panel refresh');
  assert.equal(await evaluate("document.getElementById('learningAction').textContent"),'Confirm prediction');
  await click('learningAction');
  assert.equal(await evaluate("document.getElementById('learningPredictionBlock').hidden"),true);
  assert.equal(await evaluate("document.getElementById('learningAction').textContent"),'Run original example');
  assert.equal(await evaluate("document.getElementById('source').value"),originalSource);
  assert.equal(await evaluate("document.getElementById('diagnostics').textContent"),beforeDraft,'Confirmation itself must not run');
  // Opening Guide before the real run lets both controllers observe actual start/frame.
  await open('creationToggle','creationGuide');await open('learningToggle','learningPanel');
  await click('learningAction');
  await until(`document.getElementById('learningAction').textContent==='Edit the entry source'`,'Original compiled runtime frame');
  const compiled=await evaluate("JSON.parse(document.getElementById('diagnostics').textContent)");
  assert.equal(compiled.kind,'compiled');assert.match(compiled.binarySha256,/^[a-f0-9]{64}$/);assert.match(compiled.sourceSha256,/^[a-f0-9]{64}$/);
  async function reveal(button){
   await evaluate("(()=>{const e=document.getElementById('source');e.scrollTop=e.scrollHeight;e.setSelectionRange(e.value.length,e.value.length);})()");
   await click(button);await pause(150);
   const m=await evaluate(`(()=>{const e=document.getElementById('source'),style=getComputedStyle(e),line=e.value.slice(0,e.selectionStart).split('\\n').length-1,lh=parseFloat(style.lineHeight);return{source:e.value,token:e.value.slice(e.selectionStart,e.selectionEnd),focus:document.activeElement.id,height:e.clientHeight,scroll:e.scrollTop,lineTop:line*lh,lineBottom:(line+1)*lh,gutter:document.getElementById('ideLineNumbers').scrollTop}})()`);
   assert.equal(m.source,originalSource);assert.equal(m.token,'80');assert.equal(m.focus,'source');assert(m.height>0,'Editor visible after reveal');assert(m.lineTop>=m.scroll-1&&m.lineBottom<=m.scroll+m.height+1,'Selected source token must be in visible textarea scroll range');assert(Math.abs(m.gutter-m.scroll)<=1,'Line-number gutter follows reveal');return m;
  }
  const learningReveal=await reveal('learningAction');
  await open('creationToggle','creationGuide');
  await until(`document.getElementById('creationAction').textContent==='Find START_X in source'`,'Guide original runtime stage');
  const guideReveal=await reveal('creationAction');
  if(size.width===1440)await screenshot('desktop_revealed_source');
  results.push({viewport:size,check:'prediction-confirm-and-token-reveal',labels,badges,learningReveal:{...learningReveal,source:undefined},guideReveal:{...guideReveal,source:undefined},compiledHash:compiled.binarySha256});
  // Return to another lesson through real DOM events without altering source.

  await evaluate("if(document.getElementById('learningPanel').hidden)document.getElementById('learningToggle').click();document.getElementById('learningBrowse').open=true;document.getElementById('learningLessonCards').children[1].click()");
  assert.equal(await evaluate("document.getElementById('learningSelect').value"),'ghost-height');assert.equal(await evaluate("document.activeElement.id"),'learningTitle');assert.equal(await evaluate("document.getElementById('source').value"),originalSource);
  await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  assert.equal(await evaluate("document.getElementById('learningPanel').hidden"),true);assert.equal(await evaluate("document.activeElement.id"),'learningToggle');
  if(size.width===1440){
   await open('foundryToggle','foundryPanel');await click('foundryProofStart');
   await until(`document.querySelectorAll('#foundryProofOutput .foundry-proof-target').length===2`,'Both local CPU pixel proofs',240000);
   for(const [index,machine] of [[0,'gameboy'],[1,'nes']]){
    await evaluate("if(document.body.dataset.screen!=='laptop')document.getElementById('editorOpen').click()");
    const section=`document.querySelectorAll('#foundryProofOutput .foundry-proof-target')[${index}]`;
    const identities=await evaluate(`(()=>{const s=${section},v=s.querySelector('pre').textContent;return{source:v.match(/Source SHA-256: ([a-f0-9]{64})/)[1],native:v.match(/Cartridge SHA-256: ([a-f0-9]{64})/)[1],frame:v.match(/Frame SHA-256: ([a-f0-9]{64})/)[1],sourceText:s.querySelector('textarea').value}})()`);
    const measuredSourceHash=await evaluate(`(async()=>{const bytes=new TextEncoder().encode(${JSON.stringify(identities.sourceText)});return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')})()`);
    assert.equal(measuredSourceHash,identities.source);
    await evaluate(`(()=>{const b=[...${section}.querySelectorAll('button')].find(e=>e.textContent.startsWith('Reveal source'));b.click();})()`);
    const reveal=await evaluate(`(()=>{const e=${section}.querySelector('textarea'),lh=parseFloat(getComputedStyle(e).lineHeight)||19.2,line=e.value.slice(0,e.selectionStart).split('\\n').length-1;return{selected:e.value.slice(e.selectionStart,e.selectionEnd),height:e.clientHeight,top:line*lh,scroll:e.scrollTop}})()`);
    assert(reveal.selected.length>0&&reveal.height>0&&reveal.top>=reveal.scroll-1&&reveal.top<reveal.scroll+reveal.height,'Measured source rows revealed');
    if(machine==='nes'){
     
     await evaluate(`(()=>{const b=[...${section}.querySelectorAll('button')].find(e=>e.textContent.startsWith('Choose '));if(b.hidden||b.disabled)throw Error('Missing target switch');b.click();})()`);
     await until(`document.querySelector('[data-machine="nes"]').getAttribute('aria-pressed')==='true'`,'Choose NES');
     await open('foundryToggle','foundryPanel');
     assert.equal(await evaluate("document.querySelectorAll('#foundryProofOutput .foundry-proof-target').length"),2,'Choosing target retains measured proof');
     await until(`document.getElementById('source').value.trim().length>0`,'NES example source');
     assert.equal(await evaluate("document.getElementById('diagnostics').textContent"),'No native output selected for this project yet.','Choosing machine never starts measured cartridge');
    }
    await until(`[...${section}.querySelectorAll('button')].some(e=>e.textContent==='Play this measured cartridge'&&!e.disabled)`,'Measured Play readiness');
    const editorBeforePlay=await evaluate("document.getElementById('source').value");
    await evaluate(`(()=>{const b=[...${section}.querySelectorAll('button')].find(e=>e.textContent==='Play this measured cartridge');if(b.disabled)throw Error('Measured Play disabled');b.click();})()`);
    await until(`document.getElementById('foundryProofStatus').textContent.includes('measured cartridge loaded; runtime')`,'Measured '+machine+' play');
    const live=await evaluate("JSON.parse(document.getElementById('diagnostics').textContent)");
    assert.equal(live.machineId,machine);assert.equal(live.kind,'imported');assert.equal(live.binarySha256,identities.native);assert.equal(live.sourceSha256,null);assert.equal(live.foundryProof.target,machine);assert.equal(live.foundryProof.sourceHash,identities.source);assert.equal(live.foundryProof.nativeHash,identities.native);assert.equal(live.foundryProof.frameHash,identities.frame);assert.match(live.foundryProof.drawingHash,/^[a-f0-9]{64}$/);assert.equal(live.bytes,machine==='gameboy'?32768:40976);
    assert.equal(await evaluate("document.getElementById('source').value"),editorBeforePlay,'Measured play never replaces source');
    await evaluate("if(document.body.dataset.screen!=='laptop')document.getElementById('editorOpen').click();document.getElementById('foundryProofStatus').scrollIntoView({block:'center'})");await screenshot('desktop_measured_'+machine);
    results.push({check:'measured-native-play',machine,sourceHash:identities.source,nativeHash:identities.native,frameHash:identities.frame,drawingHash:live.foundryProof.drawingHash,bytes:live.bytes});
   }
  }
  await send('Target.closeTarget',{targetId});
 }
 assert.equal(errors.length,0,JSON.stringify(errors));
 console.log('COUNCIL_BROWSER_REPORT='+JSON.stringify({status:'passed',scope:'Actual headless Chrome with intentional room WebGL fallback, local compilation, original runtime first-frame lesson progression, GB/NES measured proof and live imported playback identity. No physical device, GPU room, live Kiro or full product gate acceptance',results,errors}));
}catch(error){console.log('COUNCIL_BROWSER_REPORT='+JSON.stringify({status:'failed',error:String(error.stack||error),results,errors}));process.exitCode=1;}
finally{clearTimeout(deadline);ws?.close();chrome?.kill();server?.kill();for(const p of pending.values()){clearTimeout(p.timer);p.rej(Error('Browser check ended'));}await pause(500);rmSync(profile,{recursive:true,force:true});}
