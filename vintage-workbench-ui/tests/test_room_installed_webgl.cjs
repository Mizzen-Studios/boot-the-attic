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
async function switchMachine(page,id){
 if(await page.evaluate(()=>document.getElementById('teardownPanel').open))await closeBrowse(page);
 await page.evaluate(()=>window.room.setTeardown(false));
 await page.waitForFunction(()=>window.last===null);
 await page.evaluate(m=>window.room.setMachine(m),id);
 await page.waitForFunction(m=>window.room.stats.machine===m,id);
 await openBrowse(page);
 await page.waitForFunction(m=>window.last?.id===m&&window.last.level==='open'||window.errors.length,id);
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
const actual=createRoomScene(room,{initialMachine:'atari',onTeardown:state=>{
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
 const browser=await chromium.launch({headless:true,executablePath,chromiumSandbox:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-background-networking','--disable-component-update']});
 try {
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)});page.on('console',m=>{if(m.type()==='error')console.error('console',m.text())});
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

 await page.evaluate(()=>window.mountTeardown());
 await page.evaluate(()=>window.room.setMachine('atari2600'));
 await page.waitForFunction(()=>window.room.stats.machine==='atari2600');
 await openBrowse(page);
 await page.waitForFunction(()=>window.last?.id==='atari2600'||window.errors.length);
 console.log(await page.evaluate(()=>({last, errors:window.errors,pcbViews:document.querySelector('#teardownViews')?.innerText})));
 await page.getByRole('button',{name:'CX40 joystick PCB',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='atari2600-cx40');
 assert.match(await page.locator('#teardownPhotoStatus').textContent(),/five metal domes/i);
 await page.getByRole('button',{name:'Fire dome switch',exact:true}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/red button presses/);
 await snapshot(page,'atari2600-cx40-open');
 await page.evaluate(()=>window.room.showTeardownAssembly());
 await page.waitForFunction(()=>window.last?.level==='open'&&window.last?.view==='atari2600');
 await switchMachine(page,'atari');
 console.log('PASS native touch Atari 2600 CX40 teardown, fire contact and console assembly return');
 await page.waitForFunction(()=>window.last?.id==='atari');
 await page.getByRole('button',{name:'Rear 16 KiB RAM card',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='atari-ram-rear');
 assert.equal(await page.locator('#teardownParts > button').count(),0);
 await page.getByRole('button',{name:'Middle 16 KiB RAM card',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='atari-ram-middle');
 await page.getByRole('button',{name:'Atari 800 OS personality card',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='atari-os');
 assert.equal(await page.locator('#teardownParts > button').count(),3);
 assert.match(await page.locator('#teardownPhotoStatus').textContent(),/AK414300/);
 await page.getByRole('button',{name:/A402/}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/Contains reusable routines/);
 assert.deepEqual(errors,[]);
 assert.deepEqual(await page.evaluate(()=>window.errors),[]);
 console.log('PASS native touch installed Atari motherboard → rear RAM → middle RAM → OS → A402 with live WebGL');
 await page.getByRole('button',{name:'Power and I/O',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='atari-power');
 assert.equal(await page.locator('#teardownParts > button').count(),7);
 await page.getByRole('button',{name:/A203/}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/TV antenna signal/);
 await page.getByRole('button',{name:/S207/}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/Start key/);
 console.log('PASS fitted Atari power and I/O sideboard and Start switch');

 await page.getByRole('button',{name:'Keyboard board',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='atari-keyboard');
 assert.match(await page.locator('#teardownPhotoStatus').textContent(),/Hi-Tek/);
 await page.getByRole('button',{name:/Keyboard cable/}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/18-position J106/);
 assert.deepEqual(errors,[]);
 assert.deepEqual(await page.evaluate(()=>window.errors),[]);
 console.log('PASS fitted Atari keyboard, unplugged J106 and mobile inspection');

 await page.evaluate(()=>window.room.showTeardownAssembly());
 await page.waitForFunction(()=>window.last?.level==='open'&&window.last?.view==='atari');
 await switchMachine(page,'gameboy');
 await page.waitForFunction(()=>window.last?.view==='gameboy');
 await page.getByRole('button',{name:'Headphone board',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='dmg-jack03-installed');
 assert.match(await page.locator('#teardownPhotoStatus').textContent(),/lower edge/);
 await snapshot(page,'gameboy-installed-jack');
 await page.getByRole('button',{name:'3.5 mm socket · JACK 03',exact:true}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/lower edge/);
 await page.getByRole('button',{name:'LCD board in front shell',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='dmg-lcd06-installed');
 await snapshot(page,'gameboy-mounted-lcd');
 await page.getByRole('button',{name:'Sharp IR3E02 · U1',exact:true}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/removed front shell/);
 await page.evaluate(()=>window.room.showTeardownAssembly());
 await page.waitForFunction(()=>window.last?.level==='open'&&window.last?.view==='gameboy');
 await snapshot(page,'gameboy-installed-assembly');
 await page.getByRole('button',{name:'Power board in rear shell',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='dmg-a2-installed');
 assert.equal(await page.locator('#teardownParts > button').count(),2);
 await page.getByRole('button',{name:'Power copper (detached)',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='dmg-a2-rear');

 await switchMachine(page,'nes');
 await page.waitForFunction(()=>window.last?.view==='nes-installed');
 assert.match(await page.locator('#teardownPhotoStatus').textContent(),/Solder face up/);
 await page.getByRole('button',{name:'Power/reset PCB',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='nes-sw-02-fitted');
 assert.equal(await page.locator('#teardownParts > button').count(),5);
 await page.getByRole('button',{name:'NES-CPU-07',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='nes');
 assert.equal(await page.locator('#teardownParts > button').count(),6);
 await page.evaluate(()=>window.room.showTeardownAssembly());
 await page.waitForFunction(()=>window.last?.view==='nes-installed');
 console.log('PASS installed Game Boy power and NES orientation, detached comparisons and back');
 await switchMachine(page,'spectrum');
 await page.getByRole('button',{name:'RF modulator',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='spectrum-rf-installed');
 await page.getByRole('button',{name:'RF interior (comparison)',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='spectrum-rf-8438');
 await switchMachine(page,'dos');
 await page.getByRole('button',{name:'Monochrome adapter · slot 2',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='ibm-mda');
 await page.getByRole('button',{name:/MC6845P/}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/monochrome text/);
 await page.getByRole('button',{name:'Diskette adapter · slot 5',exact:true}).tap();
 await page.waitForFunction(()=>window.last?.view==='ibm-fdc');
 await page.getByRole('button',{name:/μPD765A/}).tap();
 assert.match(await page.locator('#teardownChipInfo').textContent(),/seek, read, write and format/);
 await page.evaluate(()=>window.room.showTeardownAssembly());
 await page.waitForFunction(()=>window.last?.view==='dos'&&window.last?.level==='open');
 assert.deepEqual(errors,[]);
 assert.deepEqual(await page.evaluate(()=>window.errors),[]);
 console.log('PASS Spectrum fitted and comparison RF, plus IBM monochrome adapter');


 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
