'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=path.resolve(__dirname,'../src');
const screenshots=process.env.PCB_SCREENSHOTS;
const executablePath=process.env.CHROME_FOR_TESTING;
assert.ok(executablePath,'Point CHROME_FOR_TESTING at a sandbox-capable Chrome for Testing binary.');
async function snapshot(page,name){
 if(!screenshots)return;
 await fs.mkdir(screenshots,{recursive:true});
 await page.screenshot({path:path.join(screenshots,name+'.png'),timeout:35000});
}
const tap=l=>l.tap();
async function openBrowse(page,press=tap){
 await press(page.locator('#teardownBrowse'));
 await page.waitForFunction(()=>document.getElementById('teardownPanel').open);
}
async function closeBrowse(page){
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.getElementById('teardownPanel').open);
 assert.notEqual(await page.evaluate(()=>window.last),null,'closing the catalog keeps the scene active');
}
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body,#room {width:100%;height:100%;margin:0;overflow:hidden}canvas{display:block;width:100%;height:100%}</style></head><body><div id="room"></div><script type="module" src="/qa.mjs"></script></body></html>`;
const qa=`
import {createRoomScene} from './room-scene.js';
import {bindRoomTeardown} from './room-teardown-ui.mjs';
const room=document.getElementById('room');
// Observe the genuine canvas context without substituting a renderer or a
// scene object. Input is routed through native browser pointer/touch events.
window.last=null;window.errors=[];
const viewport=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(type,...opts){
 const ctx=viewport.call(this,type,...opts);
 if(type==='webgl2'&&ctx){window.gl=ctx;}
 return ctx;
};
let binder;
const actual=createRoomScene(room,{initialMachine:'nes',onTeardown:state=>{
 window.last=state&&{id:state.id,view:state.view,level:state.level};
 binder?.update(state);
},onMachine:id=>actual.setMachine(id),onError:error=>window.errors.push(error.message)});
window.room=actual;
window.mountTeardown=async()=>{
 const markup=new DOMParser().parseFromString(await(await fetch('/room.html')).text(),'text/html');
 const get=id=>{const e=markup.getElementById(id);if(!e)throw new Error('room.html lacks #'+id);return e;};
 const open=get('teardownOpen'),browse=get('teardownBrowse');
 open.style.cssText='position:fixed;bottom:0;left:0;z-index:5;background:white';
 browse.style.cssText='position:fixed;bottom:0;right:0;z-index:5;background:white';
 document.body.append(get('teardownPanel'),get('teardownAnnouncement'),get('teardownTooltip'),open,browse);
 binder=bindRoomTeardown({document,getScene:()=>actual,getMachine:()=>actual.stats.machine,beforeOpen:()=>{}});
};

room.querySelector('canvas').addEventListener('webglcontextlost',()=>window.errors.push('WebGL context lost'));

`;
(async()=>{
 const anchors=await require('./fixtures/room-teardown-points.cjs')(390,844,['nes','atari2600','spectrum','dos','c64','atari','gameboy']);
 const browser=await chromium.launch({headless:true,executablePath,chromiumSandbox:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-background-networking','--disable-component-update']});
 try {
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!=='http://scene.qa.test')return r.abort();
  if(u.pathname==='/')return r.fulfill({body:html,contentType:'text/html'});
  if(u.pathname==='/qa.mjs')return r.fulfill({body:qa,contentType:'application/javascript'});
  const file=path.resolve(root,'.'+u.pathname);
  if(!file.startsWith(root+path.sep))return r.abort();
  try{return await r.fulfill({body:await fs.readFile(file),contentType:u.pathname.endsWith('.html')?'text/html':'application/javascript'});}catch{return r.fulfill({status:404,body:'test dependency missing: '+u.pathname})}
 });
 await page.goto('http://scene.qa.test/');
 await page.waitForFunction(()=>window.room?.stats?.drawCalls>0||window.errors?.length,{},{timeout:30000});
 assert.deepEqual(errors,[]);
 assert.deepEqual(await page.evaluate(()=>window.errors),[]);
 assert.equal(await page.evaluate(()=>window.room.stats.layoutProfile),'portrait');
 console.log(await page.evaluate(()=>({stats:window.room.stats,webgl:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})));
 assert.equal(await page.evaluate(()=>gl.drawingBufferWidth),390,'ordinary mobile mode has a 1× buffer');
 await snapshot(page,'mobile-overview');
 for(const [machine,x,y] of [['nes',null,null],['atari2600',194,160],['spectrum',286,160],['dos',69,232],['c64',151,234],['atari',235,234],['gameboy',318,230]]){
  if(x!==null){
   await page.touchscreen.tap(x,y);
   await page.waitForFunction(m=>window.room.stats.machine===m,machine,{timeout:10000});
  }
  await page.touchscreen.tap(anchors[machine].tool.x,anchors[machine].tool.y);
  await page.waitForFunction(m=>window.last?.id===m&&window.last.level==='open',machine,{timeout:10000});
  assert.equal(await page.evaluate(()=>gl.drawingBufferWidth),780,'teardown uses a 2× buffer');
  assert.equal(await page.locator('#room > canvas').evaluate(c=>c.getBoundingClientRect().width),390,'CSS viewport and pointer coordinates do not scale');
  if(['nes','dos'].includes(machine))await snapshot(page,'mobile-'+machine+'-open');
  if(machine==='dos'){
   await page.touchscreen.tap(anchors.dos.parts[0].x,anchors.dos.parts[0].y);
   await page.waitForFunction(()=>window.last?.level==='board',null,{timeout:10000});
   await snapshot(page,'mobile-dos-board');
  }
  await page.touchscreen.tap(5,20);
  await page.waitForFunction(()=>window.last===null,null,{timeout:10000});
  assert.equal(await page.evaluate(()=>gl.drawingBufferWidth),390,'closing case restores 1×');
  console.log('TAP OPEN AND DISMISS',machine);
 }
 // Cross the layout breakpoint while the same renderer and machine stay live.
 await page.setViewportSize({width:844,height:390});
 await page.waitForFunction(()=>window.room.stats.layoutProfile==='desktop'&&window.room.stats.drawCalls>0,null,{timeout:10000});
 await snapshot(page,'landscape-overview');
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>window.room.stats.layoutProfile==='portrait'&&window.room.stats.drawCalls>0,null,{timeout:10000});
 for(let i=0;i<3;i++){
  await page.touchscreen.tap(anchors.gameboy.tool.x,anchors.gameboy.tool.y);
  await page.waitForFunction(()=>window.last?.id==='gameboy'&&window.last.level==='open',null,{timeout:10000});
  await page.touchscreen.tap(5,20);
  await page.waitForFunction(()=>window.last===null,null,{timeout:10000});
 }
 console.log('PASS landscape round trip and three additional Game Boy teardown cycles');
 await page.evaluate(async()=>{window.room.setMachine('nes');await window.mountTeardown()});
 await openBrowse(page);
 await page.waitForFunction(()=>window.last?.id==='nes'&&window.last.level==='open');
 await page.getByRole('button',{name:'Power/reset PCB',exact:true}).tap();
 assert.equal(await page.evaluate(()=>window.last?.view),'nes-sw-02-fitted');
 assert.equal(await page.locator('#teardownParts > button').count(),5);
 await page.getByRole('button',{name:'Reset switch',exact:true}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/Returns when the button is released/);
 await page.getByRole('button',{name:'Power/reset copper',exact:true}).tap();
 assert.equal(await page.locator('#teardownParts > button').count(),0,'copper has no clickable controls');
 assert.match(await page.locator('#teardownChipInfo').textContent(),/pin 3 to reset and LED anode/);
 await snapshot(page,'mobile-nes-static-copper');
 await page.getByRole('button',{name:'CPU-07 underside',exact:true}).tap();
 assert.equal(await page.evaluate(()=>window.last?.view),'nes-cpu07-solder');
 assert.equal(await page.locator('#teardownParts > button').count(),0,'observed rear is non-interactive');
 assert.match(await page.locator('#teardownPhotoStatus').textContent(),/15 observed rear paths/);
 assert.match(await page.locator('#teardownChipInfo').textContent(),/not tested electrical continuity/);
 await snapshot(page,'mobile-nes-cpu07-rear');

 await page.getByRole('button',{name:'NES-CPU-07',exact:true}).tap();
 assert.match(await page.locator('#teardownPhotoStatus').textContent(),/Detached teaching view/);
 console.log('PASS non-interactive copper and explicit routing limits');
 assert.deepEqual(errors,[]);
 assert.deepEqual(await page.evaluate(()=>window.errors),[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
