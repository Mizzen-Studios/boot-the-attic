'use strict';
// Real-room test: serves the actual /src tree (no generated HTML) on an
// ephemeral loopback server, loads room.html and checks startup, WebGL2 and
// the controls -> teardown dialog focus flow.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

// Full-page control-occlusion checks; uses Kiro's elementFromPoint strategy.
const SRC_ROOT=path.resolve(__dirname,'..','src');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.glsl': 'text/plain; charset=utf-8',
};

function createServer() {
  return http.createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405).end();
        return;
      }
      const url = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/room.html';
      const file = path.resolve(SRC_ROOT, '.' + rel);
      if (file !== SRC_ROOT && !file.startsWith(SRC_ROOT + path.sep)) {
        res.writeHead(403).end();
        return;
      }
      fs.stat(file, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404).end();
          return;
        }
        const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': type,
          'Content-Length': st.size,
          'Cache-Control': 'no-store',
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
      });
    } catch {
      res.writeHead(400).end();
    }
  });
}


const sizes=[[360,780],[390,844],[844,390],[1024,768]];
const machines=['gameboy','dos','c64','spectrum','nes','atari','atari2600'];

async function topmost(locator,label){
 await locator.scrollIntoViewIfNeeded({timeout:10000});
 const coverage=await locator.evaluate(el=>{
  const r=el.getBoundingClientRect(),hits=[];
  for(const x of [.24,.5,.76])for(const y of [.28,.5,.72]){
   const hit=document.elementFromPoint(r.left+r.width*x,r.top+r.height*y);
   if(!hit||!el.contains(hit))hits.push(hit?.id||hit?.className||hit?.tagName||'<none>');
  }
  return {width:r.width,height:r.height,hits};
 });
 assert.ok(coverage.width>0&&coverage.height>0,label+' is visible');
 assert.deepEqual(coverage.hits,[],label+' intercepted by another object');
}
// Assumptions: opened state is body.teardown-active; no #teardownPanel is visible;
// #teardownTooltip (if in the DOM) never intercepts pointers; Escape closes the
// Room Controls dialog; a native tap on canvas background closes teardown.
async function assertPanelFree(page,label){
 await page.waitForFunction(()=>document.body.classList.contains('teardown-active'),null,{timeout:15000});
 assert.equal(await page.locator('#teardownPanel').isVisible(),false,label+' no visible #teardownPanel');
 const tip=await page.evaluate(()=>{const t=document.querySelector('#teardownTooltip');return t?getComputedStyle(t).pointerEvents:'missing';});
 assert.equal(tip,'none',label+' #teardownTooltip must not intercept pointers');
}
async function closeByBackgroundTap(page,width,height,label){
 const points=[[width/2,height-6],[6,height/2],[width-6,height/2],[width/2,6],[6,height-6],[width-6,height-6]];
 for(const [x,y] of points){
  if(!await page.evaluate(()=>document.body.classList.contains('teardown-active')))break;
  await page.touchscreen.tap(x,y);
  await page.waitForTimeout(250);
 }
 await page.waitForFunction(()=>!document.body.classList.contains('teardown-active'),null,{timeout:5000})
  .catch(()=>assert.fail(label+' canvas background tap must close teardown'));
}
async function run(browser,origin,[width,height]){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:true,isMobile:true,
  reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin||['blob:','data:','about:'].includes(u.protocol))return route.continue();
   external.push(u.origin);return route.abort();
  });
  await page.goto(origin+'/room.html');
  await page.waitForFunction(()=>document.body.classList.contains('scene-ready'),null,{timeout:30000});
  for(const id of machines){
   const label=width+'×'+height+' '+id;
   await page.locator('#roomControlsOpen').tap();
   await page.locator('#roomMachines').tap();
   const selector=page.locator('#machineSelector button[data-machine="'+id+'"]');
   // Focus keeps the accessible selector visible while Playwright scrolls it to the right item.
   await selector.focus();await selector.tap();
   await page.waitForFunction(id=>document.querySelector('#machineSelector button[aria-pressed="true"]')?.dataset.machine===id,id);
   assert.ok(await page.evaluate(()=>!document.getElementById('machineSelector').contains(document.activeElement)),label+' shelf picker releases focus after a selection');
   await page.locator('#roomControlsOpen').tap();
   await page.locator('#teardownOpen').tap();
   await assertPanelFree(page,label);
   assert.equal(await page.locator('body').getAttribute('data-teardown-machine'),id,label+' intended machine');
   // Room Controls and its machine picker stay reachable while teardown is open.
   const opener=page.locator('#roomControlsOpen');
   await topmost(opener,label+' Room Controls opener');
   await opener.tap();
   const machinesButton=page.locator('#roomMachines');
   await topmost(machinesButton,label+' machine picker button');
   await page.keyboard.press('Escape');
   await page.locator('#roomControlsDialog').waitFor({state:'hidden'});
   await closeByBackgroundTap(page,width,height,label);
   assert.equal(await page.locator('#teardownPanel').isVisible(),false,label+' no #teardownPanel after close');
   console.log('PASS real viewport controls',label);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  assert.ok(await page.evaluate(()=>{const gl=document.querySelector('#viewport canvas')?.getContext('webgl2');return !!gl&&!gl.isContextLost();}));
 }finally{await context.close();}
}
(async()=>{
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
 const executablePath=process.env.CHROME_FOR_TESTING;
 assert.ok(executablePath,'Set CHROME_FOR_TESTING to sandbox-capable Chrome');
 const server=createServer();
 let browser;
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,executablePath,chromiumSandbox:true,
   args:['--use-gl=angle','--use-angle=swiftshader','--disable-background-networking','--disable-component-update']});
  const filter=process.env.ROOM_CLASH_VIEWPORT;
  const chosen=sizes.filter(v=>!filter||v.join('x')===filter);
  assert.ok(chosen.length,'No requested QA viewport');
  for(const size of chosen)await run(browser,origin,size);
 }finally{await browser?.close();server.closeAllConnections();if(server.listening)await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
