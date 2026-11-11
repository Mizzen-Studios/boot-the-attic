// Bounded real-Chrome acceptance. No dependency downloads, credentials or source edits. Synthetic recovery files are downloaded locally.
// Usage: node browser_council_transactional_ui_v5.mjs /absolute/complete/repository [--fallback] [--desktop]
// Run only on the already-authorized hosted runner. Never add --no-sandbox or GPU bypass flags.
// Default: actual WebGL, reduced-motion compact viewports. --fallback is a SEPARATE
// deliberately unavailable-WebGL pass, never evidence that the 3D room worked.
import {spawn, execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync, readFileSync, mkdirSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

assert(process.argv[2] && !process.argv[2].startsWith('--'), 'Supply a complete repository root');
const repo = resolve(process.argv[2]), options = new Set(process.argv.slice(3));
assert([...options].every(x => ['--fallback', '--desktop'].includes(x)), 'Unknown option');
assert(!options.has('--desktop') || options.has('--fallback'), 'Desktop is only an optional fallback layout check');
const fallback = options.has('--fallback'), results = [], errors = [], pending = new Map(), latestDiagnostics = new Map();
const HARNESS_REVISION='transactional-ui-v5';
const scope = 'Actual headless Chrome DOM/layout and RGBDS/binjgb on loopback. Complete acceptance also requires the separate browser_transactional_storage_v1.mjs suite; it replaces the old localStorage/Web Locks fixtures. Not a physical device, assistive technology, Vercel authentication/CDN or general seven-machine pass.';
const profile = mkdtempSync(join(tmpdir(), 'second-life-council-followup-'));
let chrome, server, ws, sequence = 0, expectedDialog = null, reportWritten = false, expectedDownload = null;
const downloads=new Map();
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const digest = data => createHash('sha256').update(data).digest('hex');
const luminance = color => {
  const channels=color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1).map(Number);
  assert(channels,'Expected opaque computed RGB color: '+color);
  return channels.map(x=>{x/=255;return x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4}).reduce((sum,x,i)=>sum+x*[0.2126,0.7152,0.0722][i],0);
};
const identityFiles = ['room.js', 'room-surfaces.js', 'room.html', 'clean-workbench.css', 'learning-state.mjs', 'learning-workbench.mjs', 'emulators/browser-gameboy.js', 'examples/ghost-garden.asm', 'native-tap.mjs', 'document-storage.mjs', 'project-storage.mjs', 'project-state.js', 'learning-catalog.mjs'];
const sourceHashes = Object.fromEntries(identityFiles.map(name => [name, digest(readFileSync(join(repo, 'vintage-workbench-ui/src', name)))]));

const expectedCommit=process.env.COUNCIL_CANDIDATE_COMMIT,expectedTree=process.env.COUNCIL_CANDIDATE_TREE;
assert(/^[a-f0-9]{40}$/.test(expectedCommit||'')&&/^[a-f0-9]{40}$/.test(expectedTree||''),'Supply exact reviewed immutable candidate commit/tree');
const checkCandidate=()=>{const git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();assert.equal(git('rev-parse','HEAD'),expectedCommit);assert.equal(git('rev-parse','HEAD^{tree}'),expectedTree);assert.equal(git('status','--porcelain','--untracked-files=no'),'');};checkCandidate();
// Reviewed source pins are inserted at freeze, before any hosted run.
const REVIEWED_SOURCE_HASHES={"room.js":"c51ca2a0833d3400bf639d2f6cd934d25eb47f3122224b1a806b5640bdf61184","room-surfaces.js":"944f4c5b6a8725de75e51a8f937b1a00090c6e6a8a91c20043787d5a41713e69","room.html":"d0e86028080eadd0aa9978e884cf501ad6f49b1a0eeca5ce3e4a8d75bf5d4bf5","clean-workbench.css":"13e7477a3062eb2233359b34c75f779eb2da6e06f6f1de5ed5e927215f2c420f","learning-state.mjs":"76bc0fc21f00caadcc0f1f09ae19ca39bf353d3b9679a60e49db8f97afdcdf52","learning-workbench.mjs":"ab773778ce551cb493307e61bf2aa959fb9e12d7e9cbd3dba52a50c7ef548863","emulators/browser-gameboy.js":"43482996e042cef7c29ec76cad9344944de92778f53986a8e97079616b9a51d3","examples/ghost-garden.asm":"b3346d3064034f82f6a504b1db326982f9e2959b8b94455ec48294303d17234b","native-tap.mjs":"e82abe34028e8cfb886863c9acdc7f0c0ebb767f0d32a80a65c280080ec17803","document-storage.mjs":"e01fd31a380125e4b0c7eecfc9c639517e40f9ac8653852f771edbc1b1029ad5","project-storage.mjs":"0fee7872ce26d885513ba985aca56e5f544b2d5a4842bbfc8704ae8c4023e6a2","project-state.js":"b58551f404a29d6fb5c1a0bce0bf5b458655ed37d3621c22b25022ae210d88b5","learning-catalog.mjs":"26523f2a7eb9cc65cf4b82206e5f6e060842b396f037dd6ab6f47a31d7b858ad"};
assert.equal(Object.keys(REVIEWED_SOURCE_HASHES).length,identityFiles.length,'Unfrozen harness: missing reviewed source pins');
for(const [name,hash] of Object.entries(REVIEWED_SOURCE_HASHES))assert.equal(sourceHashes[name],hash,'Reviewed source pin '+name);

// The canonical source, not a guessed delay or a fabricated emulator, defines
// the complete expected no-input frame. Tile indices 1/2 alternate by column;
// ghost index 0 is transparent and the same normal palette serves BG and OBJ.
const sampleSource=readFileSync(join(repo,'vintage-workbench-ui/src/examples/ghost-garden.asm'),'utf8');
const tileSource=sampleSource.match(/\nTileData:\s*([\s\S]*?)\nTileDataEnd:/)?.[1];
assert(tileSource,'Canonical TileData section is required');
const tileBytes=[...tileSource.matchAll(/^\s*DB\s+([^;\n]+)/gm)].flatMap(match=>match[1].split(',').map(value=>{assert(/^\s*\$[a-f0-9]{2}\s*$/i.test(value),'Literal canonical tile byte');return parseInt(value.trim().slice(1),16)}));
assert.equal(tileBytes.length,48,'Canonical three 8x8 two-bit tiles');
assert.match(sampleSource,/DEF START_X\s+EQU 80\b/);assert.match(sampleSource,/DEF START_Y\s+EQU 72\b/);
assert.match(sampleSource,/DEF PALETTE_NORMAL\s+EQU %11100100\b/);
// Pure source-backed semantic oracle, also independently unit-tested locally.
function ghostFrameOracle(pixels,width,height,tiles,x,y) {
  if(width!==160||height!==144||pixels.length!==160*144*4)return {ready:false,reason:'Not a native 160x144 RGBA frame',width,height};
  const rgba=(px,py)=>Array.from(pixels.slice((py*160+px)*4,(py*160+px)*4+4));
  const palette={0:rgba(0,0),3:rgba(2,1),2:rgba(x+2,y+2)};
  if(Object.values(palette).some(color=>color[3]!==255)||new Set(Object.values(palette).map(color=>color.join(','))).size!==3)return {ready:false,reason:'Expected three distinct opaque palette anchors',palette};
  const index=(tile,row,col)=>{const offset=tile*16+row*2,bit=7-col;return ((tiles[offset]>>bit)&1)|(((tiles[offset+1]>>bit)&1)<<1)};
  let mismatchedPixels=0;const firstMismatches=[];
  for(let py=0;py<144;py++)for(let px=0;px<160;px++){
    let shade=index(1+(Math.floor(px/8)%2),py%8,px%8);
    if(px>=x&&px<x+8&&py>=y&&py<y+8){const sprite=index(0,py-y,px-x);if(sprite!==0)shade=sprite;}
    const expected=palette[shade],offset=(py*160+px)*4;
    if(!expected||expected.some((channel,i)=>channel!==pixels[offset+i])){mismatchedPixels++;if(firstMismatches.length<6)firstMismatches.push({x:px,y:py,shade,actual:rgba(px,py),expected});}
  }
  return {ready:mismatchedPixels===0,width,height,ghost:{x,y},palette,mismatchedPixels,firstMismatches};
}
const diagnosticsExpression=`(()=>{const f=window.__councilFrames,c=document.querySelector('#flatScreen');return {now:performance.now(),visibility:document.visibilityState,hidden:document.hidden,focus:{id:document.activeElement?.id,tag:document.activeElement?.tagName},status:document.querySelector('#status')?.textContent,step:document.querySelector('#learningAction')?.textContent,runtimeState:document.querySelector('#ideRuntimeState')?.textContent,pauseLabel:document.querySelector('#pauseBtn')?.textContent,focusDisabled:document.querySelector('#focusBtn')?.disabled,liveNote:document.querySelector('#liveNote')?.textContent,scene:{ready:document.body?.classList.contains('scene-ready')??false,flat:document.body?.classList.contains('flat-room')??false,screen:document.body?.dataset.screen??null,fullWorkspace:document.body?.classList.contains('ide-full-window')??false},workspace:(()=>{const e=document.getElementById('workbenchScreen'),display=id=>{const element=document.getElementById(id);return element?getComputedStyle(element).display:null};return e?{classes:e.className,width:e.clientWidth,height:e.clientHeight,filesExpanded:document.getElementById('ideFilesToggle')?.getAttribute('aria-expanded'),runExpanded:document.getElementById('ideRunToggle')?.getAttribute('aria-expanded'),explorerDisplay:display('ideExplorer'),filesPaneDisplay:display('ideFilesPane'),editorDisplay:display('ideWorkspace'),runHidden:document.getElementById('ideRunPanel')?.hidden}:null})(),canvas:c?{width:c.width,height:c.height}:null,frames:f?{count:f.count,firstDrawAt:f.firstDrawAt,lastDrawAt:f.lastDrawAt,maxDrawGapMs:f.maxDrawGapMs,lastDrawAgeMs:f.lastDrawAt===null?null:performance.now()-f.lastDrawAt,draws:f.draws,raf:f.raf,clicks:f.clicks}:null,lastFrameProbe:window.__councilLastFrameProbe??null,nativeButtons:[...document.querySelectorAll('.touch-keys [data-key],.physical-key-grid button')].slice(0,40).map(button=>({key:button.dataset.key||button.getAttribute('aria-label'),pressed:button.getAttribute('aria-pressed'),disabled:button.disabled}))}})()`;
const hardDeadline = setTimeout(() => {
  console.log('COUNCIL_FOLLOWUP_REPORT=' + JSON.stringify({status:'failed', harnessRevision:HARNESS_REVISION,error:'Hard 12-minute deadline',scope,fallback,sourceHashes,results,errors,latestDiagnostics:[...latestDiagnostics.values()]}));
  ws?.close(); chrome?.kill(); server?.kill(); process.exit(1);
}, 720000);
function ready(child, stream, expression) {
  return new Promise((resolve, reject) => {
    let text = '', done = false;
    const finish = (error, value) => { if (done) return; done = true; clearTimeout(timer); error ? reject(error) : resolve(value); };
    const timer = setTimeout(() => finish(Error('Startup deadline: ' + text.slice(-1500))), 20000);
    child[stream].on('data', chunk => { text = (text + chunk).slice(-16000); const match = text.match(expression); if (match) finish(null, match[1]); });
    child.on('error', error => finish(error));
    child.on('exit', () => finish(Error('Startup exited: ' + text.slice(-1500))));
  });
}
function send(method, params = {}, sessionId) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id);const diagnostic=latestDiagnostics.get(sessionId);reject(Error(method+' exceeded 20 seconds. Last observed browser diagnostics (may be stale): '+JSON.stringify(diagnostic??{available:false,reason:'No page sample yet; startup/target creation may not have completed'}))); }, 20000);
    pending.set(id, {resolve, reject, timer});
    ws.send(JSON.stringify({id, method, params, ...(sessionId ? {sessionId} : {})}));
  });
}
async function page(context, size, path = 'room.html') {
  const {targetId} = await send('Target.createTarget', {url:'about:blank', browserContextId:context});
  const {sessionId} = await send('Target.attachToTarget', {targetId, flatten:true});
  const cmd = (method, params) => send(method, params, sessionId);
  const evaluate = async expression => {
    const response = await cmd('Runtime.evaluate', {expression, returnByValue:true, awaitPromise:true});
    if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    return response.result.value;
  };
  const diagnostics=async label=>{const value={label,sampledAt:new Date().toISOString(),sessionId,targetId,...await evaluate(diagnosticsExpression)};latestDiagnostics.set(sessionId,value);return value;};
  const until = async (expression, label, duration = 20000) => {
    const start=Date.now(),initial=await diagnostics(label+' start'),end=start+duration;let lastSample=start;
    while(Date.now()<end){
      if(await evaluate(expression))return {elapsedMs:Date.now()-start,start:initial,end:await diagnostics(label+' satisfied')};
      if(Date.now()-lastSample>=1000){await diagnostics(label+' pending');lastSample=Date.now();}
      await delay(120);
    }
    const final=await diagnostics(label+' deadline');
    throw Error(label+' timed out after '+(Date.now()-start)+'ms. '+JSON.stringify({predicate:expression.slice(0,1200),start:initial,end:final}));
  };
  const deliveries=async(label,count=1)=>{const baseline=await evaluate('window.__councilFrames.count');return until(`window.__councilFrames.count>=${baseline+count}`,label);};
  const expectedFrame=async(label,x,y,baseline)=>until(`(()=>{const c=document.getElementById('flatScreen'),f=window.__councilFrames;if(f.count<=${baseline})return false;const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;window.__councilLastFrameProbe=window.__councilGhostOracle(pixels,c.width,c.height,${JSON.stringify(tileBytes)},${x},${y});return window.__councilLastFrameProbe.ready})()`,label);
  const point = async selector => evaluate(`(() => {
    const e=document.querySelector(${JSON.stringify(selector)});
    if(!e || e.disabled || e.closest('[hidden],[inert]')) throw Error('Unavailable: '+${JSON.stringify(selector)});
    e.scrollIntoView({block:'center',inline:'nearest'});
    const r=e.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2, hit=document.elementFromPoint(x,y);
    if(r.width<1 || r.height<1 || x<0 || y<0 || x>=innerWidth || y>=innerHeight || !(e===hit || e.contains(hit))) throw Error('Not visibly hittable: '+${JSON.stringify(selector)});
    return {x,y,width:r.width,height:r.height};
  })()`);
  const click = async selector => {
    const {x,y} = await point(selector);
    await cmd('Input.dispatchMouseEvent', {type:'mouseMoved', x,y});
    await cmd('Input.dispatchMouseEvent', {type:'mousePressed', x,y,button:'left',clickCount:1});
    await cmd('Input.dispatchMouseEvent', {type:'mouseReleased', x,y,button:'left',clickCount:1});
  };
  const key = async (key, code, windowsVirtualKeyCode) => {
    await cmd('Input.dispatchKeyEvent', {type:'keyDown',key,code,windowsVirtualKeyCode});
    await cmd('Input.dispatchKeyEvent', {type:'keyUp',key,code,windowsVirtualKeyCode});
  };
  const choose = async (selector, index) => {
    // Focus an actual native select, then select by native keyboard events.
    await point(selector);
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    await key('Home','Home',36);
    for(let n=0;n<index;n++) await key('ArrowDown','ArrowDown',40);
  };
  const shot = async label => {
    const result = await cmd('Page.captureScreenshot', {format:'jpeg',quality:65,captureBeyondViewport:false});
    assert(result.data.length < 700000, 'Bound screenshot log size');
    console.log('COUNCIL_FOLLOWUP_SCREENSHOT_' + label + '_BEGIN');
    for(let i=0;i<result.data.length;i+=4096) console.log(result.data.slice(i,i+4096));
    console.log('COUNCIL_FOLLOWUP_SCREENSHOT_END');
    return digest(Buffer.from(result.data,'base64'));
  };
  await cmd('Page.enable'); await cmd('Runtime.enable');
  await cmd('Emulation.setDeviceMetricsOverride', {width:size.width,height:size.height,deviceScaleFactor:1,mobile:false});
  await cmd('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  if(path==='room.html') {
    // Observe, never replace, drawing/rAF work. A copy is a presentation, not a
    // native frame count: binjgb can batch several native frames into one copy.
    await cmd('Page.addScriptToEvaluateOnNewDocument', {source:`
      window.__councilGhostOracle=${ghostFrameOracle.toString()};
      const f=window.__councilFrames={count:0,firstDrawAt:null,lastDrawAt:null,maxDrawGapMs:0,draws:[],clicks:[],raf:{requested:0,cancelled:0,callbacks:0,batches:0,lastTimestamp:null,lastDeliveredAt:null,maxGapMs:0,maxCallbackMs:0}};
      const originalDraw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(...args){const result=originalDraw.apply(this,args);if(this.canvas.id==='flatScreen'){const now=performance.now();f.count++;f.firstDrawAt??=now;if(f.lastDrawAt!==null)f.maxDrawGapMs=Math.max(f.maxDrawGapMs,now-f.lastDrawAt);f.lastDrawAt=now;f.draws.push({count:f.count,at:now,rafCallbacks:f.raf.callbacks});if(f.draws.length>32)f.draws.shift();}return result};
      const originalRAF=window.requestAnimationFrame,originalCancel=window.cancelAnimationFrame;
      window.requestAnimationFrame=function(callback){if(typeof callback!=='function')return originalRAF.call(this,callback);f.raf.requested++;return originalRAF.call(this,function(timestamp){const start=performance.now();f.raf.callbacks++;if(timestamp!==f.raf.lastTimestamp){f.raf.batches++;if(f.raf.lastTimestamp!==null)f.raf.maxGapMs=Math.max(f.raf.maxGapMs,timestamp-f.raf.lastTimestamp);f.raf.lastTimestamp=timestamp;}f.raf.lastDeliveredAt=start;try{return callback.call(this,timestamp)}finally{f.raf.maxCallbackMs=Math.max(f.raf.maxCallbackMs,performance.now()-start)}})};
      window.cancelAnimationFrame=function(id){f.raf.cancelled++;return originalCancel.call(this,id)};
      document.addEventListener('click',event=>{const target=event.target.closest?.('[data-key],.physical-key-grid button');if(target){f.clicks.push({key:target.dataset.key||target.getAttribute('aria-label'),detail:event.detail,at:performance.now(),draws:f.count,rafCallbacks:f.raf.callbacks});if(f.clicks.length>12)f.clicks.shift();}},true);
    `});
    if(fallback) await cmd('Page.addScriptToEvaluateOnNewDocument', {source:"const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args)}"});
  }
  await cmd('Page.navigate', {url:server.endpoint + path});
  await send('Target.activateTarget', {targetId}); await cmd('Page.bringToFront');
  await until("document.readyState==='complete'", 'Document load');
  return {targetId,sessionId,cmd,evaluate,until,diagnostics,deliveries,expectedFrame,point,click,key,choose,shot};
}
async function openLearning(p) {
  if(await p.evaluate("document.getElementById('learningPanel').hidden")) await p.click('#learningToggle');
  await p.until("!document.getElementById('learningPanel').hidden",'Learning open');
}
async function showProgressControls(p) {
  const selector='#learningPanel details:has(#learningClearProgress)';
  if(!await p.evaluate(`document.querySelector(${JSON.stringify(selector)}).open`)) await p.click(selector+' > summary');
}
async function clickOnlyNativeInput(p,selector,label) {
  // aria-pressed is genuine product accessibility feedback, not a test hook.
  // Keep exactly one click. Never hold, repeat, extend or fake native delivery.
  const expression="(async()=>{const c=document.getElementById('flatScreen'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return [...new Uint8Array(await crypto.subtle.digest('SHA-256',d))].map(x=>x.toString(16).padStart(2,'0')).join('')})()";
  await p.point(selector);
  const before=await p.evaluate(expression),start=await p.diagnostics(label+' before single click');
  const activation=await p.evaluate(`(()=>{const button=document.querySelector(${JSON.stringify(selector)});if(!button||button.disabled)throw Error('Unavailable native tap');button.click();return {pressed:button.getAttribute('aria-pressed'),count:window.__councilFrames.count,at:performance.now()}})()`);
  assert.equal(activation.pressed,'true',label+' exposes an actual pending/held owner synchronously');
  const movement=await p.until(`(async()=>await ${expression}!==${JSON.stringify(before)})()`,label+' single click reaches actual changed framebuffer');
  const release=await p.until(`document.querySelector(${JSON.stringify(selector)})?.getAttribute('aria-pressed')==='false'`,label+' actual pressed state releases');
  const status=()=>p.evaluate("document.getElementById('status').textContent");
  assert.doesNotMatch(await status(),/Input released before native delivery was confirmed/,label+' must not pass via the unconfirmed safety deadline');
  // Flush the sample's CopyOAM/ReadInput pipeline after observed release, then
  // prove stability during more real native delivery. No fixed-ms assumption.
  const releaseFlush=await p.deliveries(label+' flushes native OAM pipeline after release',2);
  const after=await p.evaluate(expression);assert.notEqual(before,after,label+' moves the actual native framebuffer');
  const stableDelivery=await p.deliveries(label+' remains released during continued native delivery',2);
  assert.equal(await p.evaluate(expression),after,label+' release stops movement while emulation advances');
  assert.equal(await p.evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-pressed')`),'false');
  assert.doesNotMatch(await status(),/Input released before native delivery was confirmed/,label+' retains no unconfirmed-delivery warning');
  return {status:'passed',selector,before,after,start,activation,movement,release,releaseFlush,stableDelivery,kind:'One programmatic click-only activation in real Chrome; actual native movement and observed semantic release, not a screen-reader session'};
}
async function firstUse(p, result) {
  await p.until("!!document.querySelector('#source')?.value && (document.body.classList.contains('scene-ready')||document.body.classList.contains('flat-room'))", 'Room ready');
  result.scene=await p.evaluate(`(()=>{const c=document.querySelector('#viewport>canvas'),g=c&&(c.getContext('webgl2')||c.getContext('webgl'));const ext=g?.getExtension('WEBGL_debug_renderer_info');return{ready:document.body.classList.contains('scene-ready'),flat:document.body.classList.contains('flat-room'),context:g?{version:g.getParameter(g.VERSION),renderer:ext?g.getParameter(ext.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),lost:g.isContextLost()}:null}})()`);
  if(fallback) assert(result.scene.flat,'Intentional fallback must load');
  else {assert(result.scene.ready&&!result.scene.flat&&result.scene.context,'Actual app WebGL is required');assert.equal(result.scene.context.lost,false);}
  const initial=await p.evaluate("({source:document.getElementById('source').value,diagnostics:document.getElementById('diagnostics').textContent})");
  if(fallback) {await p.click('#ideFullscreen');await openLearning(p);}
  else {
    const invitation=await p.point('#roomStartLearning'),roomMenu=await p.point('#roomControlsOpen');
    assert(invitation.height>=44&&invitation.x-invitation.width/2>=roomMenu.x+roomMenu.width/2,'Invitation has a separate 44px target and does not overlap Room');
    await p.click('#roomStartLearning');
  }
  await p.until("!document.getElementById('learningPanel').hidden && document.body.classList.contains('ide-full-window')", 'First-use opens full workspace and lesson');
  assert.equal(await p.evaluate("document.activeElement.id"),'learningTitle');
  assert.deepEqual(await p.evaluate("({source:document.getElementById('source').value,diagnostics:document.getElementById('diagnostics').textContent})"),initial,'First-use never edits or builds');
  const geometry=await p.evaluate(`(()=>{const b=document.getElementById('workbenchScreen'),r=b.getBoundingClientRect(),panel=document.getElementById('learningPanel'),q=panel.getBoundingClientRect();const buttons=['idePrimaryAction','ideSplit','ideFullscreen'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect();return{id,x:r.x,y:r.y,w:r.width,h:r.height,text:e.textContent.trim(),color:getComputedStyle(e).color,background:getComputedStyle(e.closest('.ide-titlebar')).backgroundColor}});return{workspace:{x:r.x,y:r.y,w:r.width,h:r.height},panel:{x:q.x,right:q.right,w:q.width,scroll:panel.scrollWidth,client:panel.clientWidth},bodyWidth:document.documentElement.scrollWidth,viewport:{w:innerWidth,h:innerHeight},buttons}})()`);
  assert(Math.abs(geometry.workspace.w-result.viewport.width)<=1&&Math.abs(geometry.workspace.h-result.viewport.height)<=1,'Full workspace fills viewport');
  assert(geometry.panel.x>=-1&&geometry.panel.right<=result.viewport.width+1&&geometry.panel.scroll<=geometry.panel.client+1,'Learning panel fits without horizontal clipping');
  assert(geometry.bodyWidth<=result.viewport.width+1,'No document horizontal overflow');
  for(const button of geometry.buttons) {const minimum=result.viewport.width<900?43.5:35.5;assert(button.w>=minimum&&button.h>=minimum,'Toolbar target minimum');assert(button.x>=-1&&button.x+button.w<=result.viewport.width+1,'Toolbar button remains in viewport');}
  for(const button of geometry.buttons.filter(x=>['ideSplit','ideFullscreen'].includes(x.id))){const foreground=luminance(button.color),background=luminance(button.background);button.contrast=(Math.max(foreground,background)+0.05)/(Math.min(foreground,background)+0.05);assert(button.contrast>=(button.id==='ideFullscreen'?4.5:3),'Rendered icon/text contrast');}
  assert.equal(geometry.buttons.find(b=>b.id==='ideFullscreen').text,'Restore monitor');
  result.geometry=geometry; result.firstUseScreenshot=await p.shot(result.name+'_first-use');
  await p.key('Escape','Escape',27);
  assert.equal(await p.evaluate("document.getElementById('learningPanel').hidden"),true);
  assert.equal(await p.evaluate("document.activeElement.id"),'learningToggle');
  assert.equal(await p.evaluate("document.body.classList.contains('ide-full-window')"),true,'First Escape dismisses panel only');
  // Native Tab must not enter the scene or other inert room controls.
  await p.evaluate("document.getElementById('ideFullscreen').focus()");
  const tabSequence=[];
  for(let i=0;i<12;i++) {
    await p.key('Tab','Tab',9);
    const focused=await p.evaluate("({id:document.activeElement.id,inert:!!document.activeElement.closest('[inert]'),hidden:!!document.activeElement.closest('[hidden]'),tag:document.activeElement.tagName})");
    assert(!focused.inert&&!focused.hidden,'Tab never enters inert/hidden UI');assert.notEqual(focused.id,'viewport');tabSequence.push(focused);
  }
  await p.click('#ideSplit'); assert.equal(await p.evaluate("document.getElementById('ideSplit').getAttribute('aria-expanded')"),'true');
  await p.click('#ideSplit'); assert.equal(await p.evaluate("document.getElementById('ideSplit').getAttribute('aria-expanded')"),'false');
  await openLearning(p); await p.key('Escape','Escape',27); await p.key('Escape','Escape',27);
  assert.equal(await p.evaluate("document.body.classList.contains('ide-full-window')"),false);
  assert.equal(await p.evaluate("document.getElementById('ideFullscreenLabel').textContent"),'Full workspace');
  await p.key('Escape','Escape',27);
  if(fallback){
    assert.equal(await p.evaluate("document.body.dataset.screen"),'laptop');
    assert.equal(await p.evaluate("document.activeElement.id"),'roomControlsOpen');
    await p.click('#ideFullscreen');await openLearning(p);
  }else{
    await p.until("!document.body.dataset.screen",'Return to room');
    assert.equal(await p.evaluate("document.activeElement.id"),'roomStartLearning');
    await p.click('#roomStartLearning');
  }
  result.checks.push(fallback?'Visible Full workspace + Learning route works in fallback; Escape restores Room; Split/Unsplit and keyboard Tab work':'Visible Learn in full workspace opens lessons without editing/building; native Escape restores invitation focus; Split/Unsplit and keyboard Tab work');
  result.tabSequence=tabSequence;
}
async function lessonAndRuntime(p, result, context) {
  const {evaluate,click,key,until}=p;
  assert.equal(await evaluate("document.getElementById('learningAction').textContent"),'Confirm prediction');
  await click('#learningAction');
  assert.match(await evaluate("document.getElementById('learningNotice').textContent"),/Choose a prediction/);
  assert.equal(await evaluate("document.activeElement.id"),'learningPrediction');
  await p.choose('#learningPrediction',1);
  await click('#learningAction');
  assert.match(await evaluate("document.getElementById('learningNotice').textContent"),/Prediction recorded/);
  const framesBefore=await evaluate('window.__councilFrames.count');
  await click('#learningAction');
  await until("document.getElementById('learningAction').textContent==='Edit the entry source'",'Actual original compile/run',120000);
  result.originalFrameReady=await p.expectedFrame('Original canonical garden and ghost initialized',72,56,framesBefore);
  // A correct still image alone is not liveness. Require a later genuine copy,
  // recording observed delivery timing without imposing an unrequested FPS rate.
  result.originalContinuedDelivery=await p.deliveries('Original runtime continues delivering after exact frame');
  assert.doesNotMatch(await evaluate("document.getElementById('learningNotice').textContent"),/Prediction recorded|Run the original example/);
  result.originalBuild=await evaluate("JSON.parse(document.getElementById('diagnostics').textContent)");
  assert.equal(result.originalBuild.kind,'compiled'); assert.match(result.originalBuild.binarySha256,/^[a-f0-9]{64}$/);
  await evaluate("window.__councilFrames.original=document.getElementById('flatScreen').getContext('2d').getImageData(0,0,160,144).data.slice()");
  await click('#learningAction');
  assert.equal(await evaluate("document.activeElement.id"),'source');
  assert.equal(await evaluate("document.getElementById('source').value.slice(document.getElementById('source').selectionStart,document.getElementById('source').selectionEnd)"),'80');
  await p.cmd('Input.insertText',{text:'96'});
  assert.match(await evaluate("document.getElementById('source').value"),/DEF START_X\s+EQU 96/);
  await openLearning(p);
  assert.equal(await evaluate("document.getElementById('learningAction').textContent"),'Stop & run changed source');
  const editedBefore=await evaluate('window.__councilFrames.count');
  await click('#learningAction');
  await until("document.getElementById('learningAction').textContent==='Open build evidence'",'Actual edited compile/run',120000);
  result.editedFrameReady=await p.expectedFrame('Edited canonical garden and ghost initialized',88,56,editedBefore);
  result.editedContinuedDelivery=await p.deliveries('Edited runtime continues delivering after exact frame');
  result.editedBuild=await evaluate("JSON.parse(document.getElementById('diagnostics').textContent)");
  assert.notEqual(result.editedBuild.binarySha256,result.originalBuild.binarySha256);
  result.pixelDifference=await evaluate(`(()=>{const a=window.__councilFrames.original,b=document.getElementById('flatScreen').getContext('2d').getImageData(0,0,160,144).data;let changed=0,outside=0,mismatchedShift=0;for(let y=0;y<144;y++)for(let x=0;x<160;x++){const i=(y*160+x)*4;if(a[i]!==b[i]){changed++;if(!(y>=56&&y<64&&((x>=72&&x<80)||(x>=88&&x<96))))outside++}}for(let y=56;y<64;y++)for(let x=72;x<80;x++)for(let channel=0;channel<4;channel++)if(a[(y*160+x)*4+channel]!==b[(y*160+x+16)*4+channel])mismatchedShift++;return{changed,outside,mismatchedShift}})()`);
  assert(result.pixelDifference.changed>0&&result.pixelDifference.changed<=128);assert.equal(result.pixelDifference.outside,0);assert.equal(result.pixelDifference.mismatchedShift,0);
  await click('#learningAction');
  assert.equal(await evaluate("document.activeElement.id"),'learningEvidenceHeading');
  // Explicitly test-supplied reflection follows a separately checked 16px frame change.
  // This is NOT evidence of a human learner observation or assistive-technology test.
  const answer=await evaluate("import('./learning-catalog.mjs').then(m=>m.lessonById('ghost-position').answer)");
  await click('#learningObserved');await p.choose('#learningAnswer',answer+1);
  await until("!document.getElementById('learningCompletion').hidden",'Lesson completion');
  assert.equal(await evaluate("document.activeElement.id"),'learningSaveProgress');
  const sourceBeforeSave=await evaluate("document.getElementById('source').value");
  await click('#learningSaveProgress');
  await until("document.getElementById('learningNotice').textContent.startsWith('Completion saved in this browser:')&&!document.getElementById('learningSaveProgress').disabled",'UI transaction commit save');
  const readCommitted=()=>evaluate("import('./learning-state.mjs').then(m=>m.readLearningProgress(localStorage))");
  const savedSnapshot=await readCommitted(),saved=savedSnapshot.progress;
  assert(Number.isSafeInteger(savedSnapshot.revision)&&savedSnapshot.revision>=1);
  assert.equal(await evaluate("localStorage.getItem('second-life.learning.v1')"),null,'Fresh UI saves never write the legacy backend');
  assert.equal(saved.records.length,1);assert.equal(saved.records[0].id,'ghost-position');assert.equal(saved.records[0].binarySha256,result.editedBuild.binarySha256);
  await showProgressControls(p);
  expectedDialog={sessionId:p.sessionId,message:'Clear current saved learning completion records in this browser? Source projects, native files and this session are unchanged.',accept:false,seen:false};
  await click('#learningClearProgress');await until("document.getElementById('learningClearProgress').disabled===false",'Cancel clear');await delay(100);
  assert(expectedDialog.seen,'Cancellation dialog opened');expectedDialog=null;
  assert.deepEqual(await readCommitted(),savedSnapshot,'Cancelled clear leaves authoritative records and revision unchanged');
  expectedDialog={sessionId:p.sessionId,message:'Clear current saved learning completion records in this browser? Source projects, native files and this session are unchanged.',accept:true,seen:false};
  await click('#learningClearProgress');
  await until("document.getElementById('learningNotice').textContent==='Current saved learning records cleared.'&&!document.getElementById('learningClearProgress').disabled",'UI transaction commit clear');
  assert(expectedDialog.seen);expectedDialog=null;
  const clearedSnapshot=await readCommitted();assert.deepEqual(clearedSnapshot.progress,{version:1,records:[]});assert(clearedSnapshot.revision>savedSnapshot.revision);
  assert.equal(await evaluate("localStorage.getItem('second-life.learning.v1')"),null,'Clear never deletes or rewrites legacy backup storage');
  assert.equal(await evaluate("document.getElementById('source').value"),sourceBeforeSave);
  result.checks.push('Real RGBDS/binjgb lesson moves sprite exactly 16px; stale prediction notice clears; UI completion save/cancel-clear/clear preserves source');
  await click('#learningClose');await click('#idePrimaryAction');
  await until("document.body.dataset.screen==='machine'",'Open running screen');
  await click('#flatScreen');await until("document.getElementById('focusBtn').textContent==='Release keyboard'",'Capture keyboard');
  const frameHash=()=>evaluate("(async()=>{const c=document.getElementById('flatScreen');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return [...new Uint8Array(await crypto.subtle.digest('SHA-256',d))].map(x=>x.toString(16).padStart(2,'0')).join('')})()");
  result.beforeKeyboard=await frameHash();
  await p.cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});
  try{result.keyboardMovement=await until(`(async()=>{const c=document.getElementById('flatScreen'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return [...new Uint8Array(await crypto.subtle.digest('SHA-256',d))].map(x=>x.toString(16).padStart(2,'0')).join('')!==${JSON.stringify(result.beforeKeyboard)}})()`,'Held keyboard reaches actual changed framebuffer');}
  finally{await p.cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39});}
  // CopyOAM precedes ReadInput/UpdateShadowOAM: permit the two-stage native
  // pipeline to flush after release, then test stability over further delivery.
  result.keyboardReleaseFlush=await p.deliveries('Flush native OAM pipeline after keyboard release',2);
  result.afterKeyboard=await frameHash();assert.notEqual(result.beforeKeyboard,result.afterKeyboard);
  result.keyboardReleasedDelivery=await p.deliveries('Keyboard release remains stable while runtime advances',2);
  assert.equal(await frameHash(),result.afterKeyboard,'Released keyboard no longer moves the ghost despite further native frames');
  await key('Escape','Escape',27);assert.equal(await evaluate("document.getElementById('focusBtn').textContent"),'Focus keyboard');
  // Game Boy hides generic tools by default. The accessible Room route exposes them.
  if(!fallback){await click('#roomControlsOpen');await click('#gameboyTools');await until("document.getElementById('gameboyTools').getAttribute('aria-expanded')==='true'",'Machine tools');}
  // The prior keyboard test moved right and may reach its source-defined clamp
  // on a slow host. A single left pulse always points back into valid play space.
  result.clickOnly=await clickOnlyNativeInput(p,'.touch-keys [data-key="ArrowLeft"]','Standard touch-key Left');
  const generated=await evaluate("(()=>{const d=document.querySelector('#machineControls .physical-key-details');return {scene:document.body.classList.contains('scene-ready'),flat:document.body.classList.contains('flat-room'),detailsHidden:d?.hidden??null,count:d?.querySelectorAll('.physical-key-grid button').length??0}})()");
  if(fallback){
    assert(generated.flat&&!generated.scene,'Intentional fallback genuinely has no 3D scene');
    assert(generated.detailsHidden===true&&generated.count===0,'Do not synthesize physical controls in fallback');
    result.physicalClickOnly={status:'not-applicable',reason:'Intentional no-scene fallback has no scene-generated All physical keys; actual standard touch-key route tested above.',availability:generated};
  }else{
    assert(generated.scene&&!generated.flat,'Generated physical controls require the actual 3D scene');
    await until("!document.querySelector('#machineControls .physical-key-details').hidden&&!!document.querySelector('#machineControls .physical-key-grid button[aria-label=\"Hold →\"]')",'Real scene generates Game Boy physical-key alternatives');
    if(!await evaluate("document.querySelector('#machineControls .physical-key-details').open"))await click('#machineControls .physical-key-details > summary');
    // The successful Left test moved inward from the prior rightward position,
    // so Right has space to move even if the earlier keyboard reached its clamp.
    result.physicalClickOnly=await clickOnlyNativeInput(p,'#machineControls .physical-key-grid button[aria-label="Hold →"]','Generated All physical keys Right');
    await click('#machineControls .physical-key-details > summary');
  }
  if(!fallback&&!await evaluate("document.getElementById('machineControls').classList.contains('show-transport')"))await click('#machineControls .controls-toggle');
  await click('#machineTransportActions [data-action="pauseBtn"]');
  await until("document.getElementById('pauseBtn').textContent==='Resume'",'Pause');
  const pausedCount=await evaluate('window.__councilFrames.count'),pausedRAF=await evaluate('window.__councilFrames.raf.batches');await delay(350);
  if(!fallback)result.pauseAcrossRAF=await until(`window.__councilFrames.raf.batches>${pausedRAF}`,'Paused native runtime stays stopped while real 3D rAF advances');
  assert.equal(await evaluate('window.__councilFrames.count'),pausedCount,'Paused emulator emits no native frames');
  assert.match(await evaluate("document.getElementById('status').textContent"),/^Emulation paused\./);
  await click('#machineTransportActions [data-action="pauseBtn"]');
  result.resumeDelivery=await until(`window.__councilFrames.count>${pausedCount}`,'Resume actually delivers a new native frame');
  result.resumeContinuedDelivery=await p.deliveries('Resumed runtime continues delivering');
  assert.match(await evaluate("document.getElementById('status').textContent"),/^Real browser emulation is running\./);
  const other=await page(context,result.viewport,'licences.html');
  await p.until('document.hidden','Actual tab switch produces hidden visibility');
  await p.until("document.getElementById('pauseBtn').textContent==='Resume'",'Hidden tab pause');
  assert.match(await evaluate("document.getElementById('status').textContent"),/paused while this tab is hidden/);
  await send('Target.activateTarget',{targetId:p.targetId});await p.cmd('Page.bringToFront');await p.until('!document.hidden','Return to original tab');
  const hiddenCount=await evaluate('window.__councilFrames.count'),returnedRAF=await evaluate('window.__councilFrames.raf.batches');await delay(200);
  if(!fallback)result.returnPausedAcrossRAF=await until(`window.__councilFrames.raf.batches>${returnedRAF}`,'Returning tab receives 3D rAF but does not auto-resume');
  assert.equal(await evaluate('window.__councilFrames.count'),hiddenCount,'Tab return does not auto-resume');
  await click('#machineTransportActions [data-action="pauseBtn"]');result.hiddenResumeDelivery=await until(`window.__councilFrames.count>${hiddenCount}`,'Explicit resume after hidden tab delivers a new native frame');
  result.hiddenResumeContinuedDelivery=await p.deliveries('Runtime continues after explicit hidden-tab resume');
  await send('Target.closeTarget',{targetId:other.targetId});
  result.runtimeScreenshot=await p.shot(result.name+'_runtime');
  result.checks.push('Native keyboard changes pixels and Escape releases; standard single-click input moves and semantically releases; real-3D generated physical input independently moves and releases when available; Pause/Resume and actual hidden-tab pause match real frame delivery');
}


function validateRecoveryDownload(actual,expected){
  assert.deepEqual(Object.keys(actual).sort(),['documentId','generation','revision','originalRaw','acceptedRaw','previousAcceptedRaws','currentRaw','currentUnavailable'].sort(),'Downloaded JSON has exact labeled recovery snapshot schema');
  assert.deepEqual(actual,expected,'Actual completed download exactly matches separately read production recovery snapshot');
}
async function completedRecoveryDownload(expectation){
  const start=Date.now();let latest;
  while(Date.now()-start<20000){
    const matches=[...downloads.values()].filter(item=>item.expectation===expectation.name);
    assert(matches.length<=1,'One export click produces one recovery download');latest=matches[0];
    if(latest?.state==='canceled')throw Error('Recovery download was canceled: '+JSON.stringify(latest));
    if(latest?.state==='completed'){
      assert.equal(latest.suggestedFilename,expectation.filename);assert(/^[a-zA-Z0-9-]+$/.test(latest.guid),'Safe native download GUID');
      const path=join(expectation.directory,latest.guid);
      if(existsSync(path)){
        const bytes=readFileSync(path);assert(bytes.length>0&&bytes.length<200000,'Bound synthetic recovery JSON file');
        if(latest.totalBytes>0)assert.equal(bytes.length,latest.totalBytes,'Completed download byte count');
        const parsed=JSON.parse(bytes.toString('utf8'));validateRecoveryDownload(parsed,expectation.snapshot);
        return {guid:latest.guid,filename:latest.suggestedFilename,state:latest.state,bytes:bytes.length,sha256:digest(bytes),parsed};
      }
    }
    await delay(50); // Wait for actual download completion/file availability, not storage convergence.
  }
  throw Error('Recovery download/file deadline: '+JSON.stringify(latest??{started:false}));
}
async function recoveryUI(context,kind,result){
  assert(fallback,'Recovery UI scenario is explicitly the no-scene fallback route');
  const size={width:640,height:480},seed=await page(context,size,'licences.html');
  const fixture=await seed.evaluate(`(async()=>{
    const lm=await import('./learning-state.mjs'),catalog=await import('./learning-catalog.mjs'),pm=await import('./project-storage.mjs'),ps=await import('./project-state.js');
    const record=id=>({id,revision:catalog.lessonById(id).revision,completedAt:'2026-11-10T00:00:00.000Z',sourceSha256:'a'.repeat(64),binarySha256:'b'.repeat(64)});
    const project=source=>({...ps.createProject('gameboy',source),name:'Recovery proof'});
    const learningKind=${JSON.stringify(kind)}==='learning',key=learningKind?lm.LEARNING_STORAGE_KEY:pm.PROJECT_STORAGE_KEY;
    const originalRaw=JSON.stringify(learningKind?{version:1,records:[record('ghost-position')]}:[project('; current preserved source')]);
    const currentRaw=JSON.stringify(learningKind?{version:1,records:[record('nes-palette')]}:[project('; older client replacement')]);
    localStorage.setItem(key,originalRaw);localStorage.setItem('council-recovery-sentinel','unchanged');
    const store=learningKind?lm.createLearningStorage({storage:localStorage}):pm.createProjectStorage({storage:localStorage});let initial;try{initial=await store.read()}finally{store.close()}
    return {key,originalRaw,currentRaw,initial};
  })()`);
  const directory=join(profile,result.name+'-downloads');mkdirSync(directory,{recursive:true});
  await send('Browser.setDownloadBehavior',{behavior:'allowAndName',browserContextId:context,downloadPath:directory,eventsEnabled:true});
  const p=await page(context,size);
  await p.until("!!document.querySelector('#source')?.value&&document.body.classList.contains('flat-room')",'Recovery fallback ready');
  assert.equal(await p.evaluate("document.body.classList.contains('scene-ready')"),false,'No fake scene in fallback recovery UI');
  const sourceBefore=await p.evaluate("document.getElementById('source').value");
  await p.evaluate(`localStorage.setItem(${JSON.stringify(fixture.key)},${JSON.stringify(fixture.currentRaw)});true`);
  await p.click('#ideFullscreen');
  if(kind==='learning'){await openLearning(p);await p.until("document.getElementById('learningSaved').getAttribute('aria-busy')==='false'&&!document.getElementById('learningRecoveryAccept').hidden",'Learning observes known old-client change');await showProgressControls(p);}
  else{
    // At 640px full workspace still uses compact panes. Open the actual Files
    // view before interacting with its Explorer; never click hidden controls.
    result.viewport=size;result.navigation=[];
    await p.until("document.body.classList.contains('ide-full-window')&&document.getElementById('workbenchScreen').classList.contains('ide-compact')",'Project recovery compact full workspace');
    assert.equal(await p.evaluate("document.getElementById('ideFilesToggle').getAttribute('aria-expanded')"),'false','Fresh compact editor starts with Files closed');
    result.navigation.push(await p.diagnostics('Project recovery before Files'));
    await p.click('#ideFilesToggle');
    await p.until("document.getElementById('ideFilesToggle').getAttribute('aria-expanded')==='true'&&document.getElementById('workbenchScreen').classList.contains('files-peek')&&getComputedStyle(document.getElementById('ideFilesPane')).display!=='none'",'Files opens the compact Explorer');
    result.navigation.push(await p.diagnostics('Project recovery Files visible'));
    await p.click('#ideProjectsOpen');await p.until("document.getElementById('diskDialog').open&&document.getElementById('diskList').getAttribute('aria-busy')==='false'&&!document.getElementById('projectRecoveryAccept').hidden",'Project dialog observes known old-client change');
  }
  const prefix=kind==='learning'?'learning':'project',exportSelector='#'+prefix+'RecoveryExport',acceptSelector='#'+prefix+'RecoveryAccept';
  assert.equal(await p.evaluate(`document.querySelector(${JSON.stringify(acceptSelector)}).disabled`),true,'Explicit keep-current decision disabled before exporting');
  const inspect=()=>p.evaluate(`(async()=>{const m=await import(${JSON.stringify(kind==='learning'?'./learning-state.mjs':'./project-storage.mjs')}),store=m[${JSON.stringify(kind==='learning'?'createLearningStorage':'createProjectStorage')}]({storage:localStorage});try{return {current:await store.read(),recovery:await store.readRecovery()}}finally{store.close()}})()`);
  const before=await inspect();assert.equal(before.recovery.originalRaw,fixture.originalRaw);assert.equal(before.recovery.currentRaw,fixture.currentRaw);
  if(kind==='learning')assert.deepEqual(before.current.progress,fixture.initial.progress);else assert.deepEqual(before.current,fixture.initial);
  const filename=kind==='learning'?'second-life-learning-recovery.json':'second-life-project-recovery.json';
  expectedDownload={name:result.name,directory,filename,snapshot:before.recovery};
  try{await p.click(exportSelector);result.download=await completedRecoveryDownload(expectedDownload);}finally{expectedDownload=null;}
  await p.until(`!document.querySelector(${JSON.stringify(acceptSelector)}).disabled`,'Keep-current enabled after actual UI export');
  assert.equal(await p.evaluate("document.getElementById('source').value"),sourceBefore,'Export never changes open source');
  const message=kind==='learning'?'Keep using the current saved learning records and ignore these older-version edits? Check that your recovery download is saved first. Both current records and all recovery copies are kept; nothing is imported or deleted. Close older tabs before continuing.':'Keep using current saved source projects and ignore these older-version edits? Check that your recovery download is saved first. Both current projects and all recovery copies are kept; nothing is imported or deleted. This does not authorize replacing any project. Close older tabs before continuing.';
  expectedDialog={sessionId:p.sessionId,message,accept:false,seen:false};await p.click(acceptSelector);
  await p.until(`!document.querySelector(${JSON.stringify(acceptSelector)}).disabled`,'Canceled keep-current UI settles');
  assert(expectedDialog.seen,'Exact recovery cancellation dialog appeared');expectedDialog=null;
  assert.deepEqual(await inspect(),before,'Cancel preserves current authoritative payload, revision and recovery metadata');
  assert.equal(await p.evaluate("document.getElementById('source').value"),sourceBefore,'Cancel leaves source untouched');
  expectedDialog={sessionId:p.sessionId,message,accept:true,seen:false};await p.click(acceptSelector);
  const success=kind==='learning'?"document.getElementById('learningNotice').textContent.startsWith('Current saved learning records kept.')":"document.getElementById('diskError').textContent.startsWith('Current saved projects kept.')";
  await p.until(success,'Confirmed recovery metadata transaction completes');assert(expectedDialog.seen,'Exact recovery confirmation dialog appeared');expectedDialog=null;
  const after=await inspect();result.before=before;result.after=after;
  if(kind==='learning')assert.deepEqual(after.current.progress,before.current.progress,'Keep current cannot import older completions');else assert.deepEqual(after.current,before.current,'Keep current cannot import older source');
  assert.equal(after.recovery.generation,before.recovery.generation);assert(after.recovery.revision>before.recovery.revision);assert.equal(after.recovery.originalRaw,fixture.originalRaw);assert.equal(after.recovery.acceptedRaw,fixture.currentRaw);assert(after.recovery.previousAcceptedRaws.includes(fixture.currentRaw));
  assert.equal(await p.evaluate(`localStorage.getItem(${JSON.stringify(fixture.key)})`),fixture.currentRaw,'UI acknowledgment neither deletes nor replaces old-client bytes');
  assert.equal(await p.evaluate("localStorage.getItem('council-recovery-sentinel')"),'unchanged');assert.equal(await p.evaluate("document.getElementById('source').value"),sourceBefore,'Metadata-only acknowledgment preserves open source');
  if(kind==='project'){
    await p.click('[data-close="diskDialog"]');
    await p.point('#projectName');await p.evaluate("document.getElementById('projectName').focus();document.getElementById('projectName').select()");await p.cmd('Input.insertText',{text:'Recovery proof'});
    // Name belongs to Files; the editor is hidden while that compact pane is
    // open. Close Files through its visible button before native text input.
    await p.click('#ideFilesToggle');
    await p.until("document.getElementById('ideFilesToggle').getAttribute('aria-expanded')==='false'&&!document.getElementById('workbenchScreen').classList.contains('files-peek')&&getComputedStyle(document.getElementById('ideWorkspace')).display!=='none'",'Closing Files restores the compact editor');
    result.navigation.push(await p.diagnostics('Project recovery editor visible'));
    await p.point('#source');await p.evaluate("document.getElementById('source').focus();document.getElementById('source').select()");await p.cmd('Input.insertText',{text:'; attempted overwrite without Load'});
    // The existing Save action is in Run, not in the compact source view.
    await p.click('#ideRunToggle');
    await p.until("document.getElementById('ideRunToggle').getAttribute('aria-expanded')==='true'&&!document.getElementById('ideRunPanel').hidden&&document.getElementById('workbenchScreen').classList.contains('run-open')",'Run opens the actual Save action');
    result.navigation.push(await p.diagnostics('Project recovery Run visible'));
    await p.click('#ideSave');await p.until("document.getElementById('status').textContent.includes('changed in another tab')&&!document.getElementById('saveBtn').disabled",'Recovery acknowledgment does not grant actual UI project overwrite baseline');
    assert.deepEqual((await inspect()).current,before.current,'Rejected UI overwrite leaves actual saved project unchanged');assert.equal(await p.evaluate("document.getElementById('source').value"),'; attempted overwrite without Load','Failed save keeps explicitly edited source open');
    result.noImplicitBaseline={status:'passed',method:'Actual UI rename/edit/Save without Load after acknowledgment rejects conflict; saved document preserved'};
  }
  result.screenshot=await p.shot(result.name+'_recovery');result.checks.push('Actual local recovery download completed and parsed; real UI cancel preserves all data; confirm commits metadata only and preserves source/completions/legacy copies');
}

try {
  assert(Number(process.versions.node.split('.')[0])>=22&&typeof WebSocket==='function','Use preinstalled Node 22+; nothing is installed');
  const executable=execFileSync('bash',['-lc','command -v google-chrome || command -v chromium || command -v chromium-browser'],{encoding:'utf8'}).trim();
  console.log('COUNCIL_FOLLOWUP_BROWSER='+execFileSync(executable,['--version'],{encoding:'utf8'}).trim());
  server=spawn('python3',['-u',join(repo,'vintage-workbench-ui/serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});
  server.endpoint=await ready(server,'stdout',/(http:\/\/127\.0\.0\.1:\d+\/)/);
  chrome=spawn(executable,['--headless','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
  ws=new WebSocket(await ready(chrome,'stderr',/DevTools listening on (ws:\/\/\S+)/));
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})});
  ws.addEventListener('message',event=>{
    const value=JSON.parse(event.data);
    if(value.id){const p=pending.get(value.id);if(!p)return;pending.delete(value.id);clearTimeout(p.timer);value.error?p.reject(Error(value.error.message)):p.resolve(value.result);}
    else if(value.method==='Browser.downloadWillBegin'){
      const entry={...value.params,state:'started',expectation:expectedDownload?.name??null};downloads.set(value.params.guid,entry);if(!expectedDownload&&errors.length<30)errors.push({message:'Unexpected download: '+value.params.suggestedFilename});
    }
    else if(value.method==='Browser.downloadProgress'){const entry=downloads.get(value.params.guid);if(entry)Object.assign(entry,value.params);}
    else if(value.method==='Runtime.exceptionThrown'&&errors.length<30)errors.push({sessionId:value.sessionId,message:(value.params.exceptionDetails.exception?.description||value.params.exceptionDetails.text).slice(0,2000)});
    else if(value.method==='Page.javascriptDialogOpening'){
      const expected=expectedDialog&&expectedDialog.sessionId===value.sessionId&&value.params.type==='confirm'&&value.params.message===expectedDialog.message;
      if(expected)expectedDialog.seen=true;else if(errors.length<30)errors.push({message:'Unexpected dialog: '+value.params.message.slice(0,500)});
      void send('Page.handleJavaScriptDialog',{accept:expected?expectedDialog.accept:false},value.sessionId).catch(e=>errors.push({message:String(e)}));
    }
  });
  const sizes=[{name:'390x844',width:390,height:844},{name:'640x480',width:640,height:480},...(options.has('--desktop')?[{name:'1440x1000-fallback',width:1440,height:1000}]:[])];
  for(const size of sizes){
    const {browserContextId}=await send('Target.createBrowserContext');
    const result={name:size.name,viewport:size,status:'running',checks:[]};results.push(result);
    try {const p=await page(browserContextId,size);await firstUse(p,result);if(size.width===640)await lessonAndRuntime(p,result,browserContextId);result.status='passed';}
    catch(error){result.status='failed';result.error=String(error.stack||error);result.lastDiagnostics=[...latestDiagnostics.values()];result.unreached='Later checks in this scenario were not run after this failure. No retry.';}
    finally {await send('Target.disposeBrowserContext',{browserContextId});}
  }
  if(fallback)for(const kind of ['learning','project']){
    const {browserContextId}=await send('Target.createBrowserContext');const result={name:'fallback-'+kind+'-recovery-ui',status:'running',checks:[]};results.push(result);
    try{await recoveryUI(browserContextId,kind,result);result.status='passed';}
    catch(error){result.status='failed';result.error=String(error.stack||error);result.lastDiagnostics=[...latestDiagnostics.values()];result.unreached='Later checks in this independent recovery UI scenario were not reached. No retry.';}
    finally{expectedDialog=null;expectedDownload=null;await send('Target.disposeBrowserContext',{browserContextId});}
  }
  assert.equal(errors.length,0,JSON.stringify(errors));
  checkCandidate();
  for(const [name,hash] of Object.entries(sourceHashes)) assert.equal(digest(readFileSync(join(repo,'vintage-workbench-ui/src',name))),hash,'Candidate source never changes');
  assert(results.every(result=>result.status==='passed'),'One or more required scenarios failed. Independent later passes do not erase those failures.');
  console.log('COUNCIL_FOLLOWUP_REPORT='+JSON.stringify({status:'passed',harnessRevision:HARNESS_REVISION,scope,fallback,sourceHashes,results,errors,latestDiagnostics:[...latestDiagnostics.values()]}));reportWritten=true;
} catch(error) {
  console.log('COUNCIL_FOLLOWUP_REPORT='+JSON.stringify({status:'failed',harnessRevision:HARNESS_REVISION,scope,fallback,sourceHashes,error:String(error.stack||error),results,errors,latestDiagnostics:[...latestDiagnostics.values()]}));reportWritten=true;process.exitCode=1;
} finally {
  clearTimeout(hardDeadline);ws?.close();chrome?.kill();server?.kill();
  for(const item of pending.values()){clearTimeout(item.timer);item.reject(Error('Browser closed'));}pending.clear();
  await delay(300);rmSync(profile,{recursive:true,force:true});
  if(!reportWritten)process.exitCode=1;
}
