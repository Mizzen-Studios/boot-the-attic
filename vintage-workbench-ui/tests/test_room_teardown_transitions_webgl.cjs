'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=path.resolve(__dirname,'../src');
const executablePath=process.env.CHROME_FOR_TESTING;
assert.ok(executablePath,'Point CHROME_FOR_TESTING at a sandbox-capable Chrome for Testing binary.');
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
const actual=createRoomScene(room,{initialMachine:'dos',onTeardown:state=>{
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

const profiles=[
 {name:'desktop',touch:false,context:{viewport:{width:1280,height:800}}},
 {name:'mobile',touch:true,context:{viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true}}
];
const views=[
 ['ibm-psu-main','PSU power board (comparison)'],
 ['ibm-psu-ac','PSU AC input board (comparison)'],
 ['ibm-psu-solder','PSU solder side (comparison)']
];
async function run(browser,profile){
 const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block',...profile.context});
 try{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!=='http://scene.qa.test')return route.abort();
   if(url.pathname==='/')return route.fulfill({body:html,contentType:'text/html'});
   if(url.pathname==='/qa.mjs')return route.fulfill({body:qa,contentType:'application/javascript'});
   const file=path.resolve(root,'.'+url.pathname);
   if(!file.startsWith(root+path.sep))return route.abort();
   try{return await route.fulfill({body:await fs.readFile(file),contentType:url.pathname.endsWith('.html')?'text/html':'application/javascript'});}
   catch{return route.fulfill({status:404,body:'Test dependency missing: '+url.pathname});}
  });
  await page.goto('http://scene.qa.test/');
  await page.waitForFunction(()=>window.room?.stats?.drawCalls>0||window.errors?.length,{},{timeout:30000});
  const press=locator=>profile.touch?locator.tap():locator.click();
  const clean=async()=>{
   assert.deepEqual(errors,[]);
   assert.deepEqual(await page.evaluate(()=>window.errors),[]);
   assert.ok(await page.evaluate(()=>window.gl instanceof WebGL2RenderingContext&&window.room.stats.drawCalls>0));
  };
  const panel=page.locator('#teardownPanel');
  const assembly=()=>page.waitForFunction(()=>window.last?.view==='dos'&&window.last?.level==='open');
  const browse=async()=>{
   await press(page.locator('#teardownBrowse'));
   await page.waitForFunction(()=>document.getElementById('teardownPanel').open);
  };
  await clean();
  await page.evaluate(()=>window.mountTeardown());
  assert.ok(await panel.isHidden(),'catalog dialog is suppressed by default');
  await browse();
  await assembly();
  for(const [key,label] of views){
   await press(page.getByRole('button',{name:label,exact:true}));
   await page.waitForFunction(id=>window.last?.view===id&&window.last?.level==='board',key);
   if(key==='ibm-psu-solder')assert.equal(await page.locator('#teardownParts > button').count(),0);
   await page.evaluate(()=>window.room.showTeardownAssembly());
   await assembly();
   assert.ok(await page.locator('#teardownZoom').isHidden(),'no obsolete zoom control in the reference dialog');
   await clean();
  }
  await press(page.getByRole('button',{name:views[0][1],exact:true}));
  await page.waitForFunction(()=>window.last?.view==='ibm-psu-main');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.getElementById('teardownPanel').open);
  assert.notEqual(await page.evaluate(()=>window.last),null,'closing the catalog keeps the scene active');
  assert.equal(await page.evaluate(()=>window.last.view),'ibm-psu-main');
  await page.evaluate(()=>window.room.setTeardown(false));
  await page.waitForFunction(()=>window.last===null);
  assert.ok(await panel.isHidden());
  assert.equal(await page.evaluate(()=>document.body.classList.contains('teardown-active')),false);
  await browse();
  await assembly();
  await clean();
  console.log('PASS '+profile.name+' WebGL IBM PSU views, Back to assembly, close and reopen');
 }finally{await page.close();}
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath,chromiumSandbox:true,
  args:['--use-gl=angle','--use-angle=swiftshader','--disable-background-networking','--disable-component-update']});
 try{for(const profile of profiles) await run(browser,profile);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
