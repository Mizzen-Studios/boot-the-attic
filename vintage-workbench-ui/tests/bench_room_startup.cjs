'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
const appRoot=path.resolve(__dirname,'..');
const root=path.join(appRoot,'src');
const profile=process.env.BENCH_PROFILE||'mobile';
if(!['desktop','mobile'].includes(profile))throw new Error('BENCH_PROFILE must be desktop or mobile');
const mobile=profile==='mobile';
// Desktop uses the Mac default GPU; emulated mobile keeps SwiftShader unless overridden.
const gpu=process.env.BENCH_GPU||(mobile?'swiftshader':'default');
if(!['swiftshader','default'].includes(gpu))throw new Error('BENCH_GPU must be swiftshader or default');
const viewport=mobile?{width:390,height:844}:{width:1280,height:800};
const runs=Number(process.env.BENCH_RUNS||3);
if(!Number.isInteger(runs)||runs<1)throw new Error('BENCH_RUNS must be a positive integer');
const toolDelay=process.env.POT_DELAY_MS;
if(toolDelay!==undefined&&(!Number.isFinite(Number(toolDelay))||Number(toolDelay)<0))throw new Error('POT_DELAY_MS must be a non-negative number');
// BENCH_TAP: comma list of none|immediate|delayed. Default: delayed when POT_DELAY_MS is set, else none.
const tapModes=(process.env.BENCH_TAP||(toolDelay!==undefined?'delayed':'none')).split(',').map(s=>s.trim()).filter(Boolean);
for(const m of tapModes)if(!['none','immediate','delayed'].includes(m))throw new Error('BENCH_TAP entries must be none, immediate or delayed');
if(tapModes.includes('delayed')&&toolDelay===undefined)throw new Error('BENCH_TAP=delayed requires POT_DELAY_MS');
// BENCH_RELOAD=1: after the first tap measurement, reload and repeat the same tap once more.
const reloadAndRepeat=process.env.BENCH_RELOAD==='1';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!p.startsWith(root+path.sep)){res.writeHead(404).end();return;}
 fs.stat(p,(err,s)=>{if(err||!s.isFile()){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Content-Length':s.size,'Cache-Control':'no-store'});fs.createReadStream(p).pipe(res);});
});
// Armed before navigation so no measurement code runs on the critical path after ready.
function armInit(){
 performance.setResourceTimingBufferSize(1000);
 const observe=new MutationObserver(()=>{
  if(!document.body?.classList.contains('scene-ready'))return;
  const t=performance.now();observe.disconnect();
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const e=performance.getEntriesByType('resource').filter(x=>x.responseEnd<=t);
   const js=e.filter(x=>/\.(?:m?js)(?:\?|$)/.test(x.name));
   window.loadBench={ms:Math.round(t),paint:Math.round(performance.now()),requests:e.length,bytes:e.reduce((a,v)=>a+v.encodedBodySize,0),js:js.length,jsBytes:js.reduce((a,v)=>a+v.encodedBodySize,0),heavy:js.sort((a,b)=>b.encodedBodySize-a.encodedBodySize).slice(0,8).map(x=>[x.name.split('/').at(-1),x.encodedBodySize])};
  }));
 });observe.observe(document,{subtree:true,attributes:true,attributeFilter:['class'],childList:true});
 let pressed;
 addEventListener('pointerdown',event=>{if(pressed===undefined)pressed=event.timeStamp;},{capture:true});
 const watch=new MutationObserver(()=>{
  if(pressed===undefined||!document.body?.classList.contains('teardown-active'))return;
  watch.disconnect();
  const now=performance.now(),active=now-pressed;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   window.openBench={pressedAt:Math.round(pressed),active:Math.round(active),paint:Math.round(performance.now()-pressed)};
  }));
 });
 watch.observe(document,{subtree:true,attributes:true,attributeFilter:['class'],childList:true});
}
async function openOnce(page,tool,mode){
 await page.waitForFunction(()=>!!window.loadBench,null,{polling:'raf',timeout:45000});
 if(mode==='delayed')await page.waitForTimeout(Number(toolDelay));
 if(mobile)await page.touchscreen.tap(tool.x,tool.y);else await page.mouse.click(tool.x,tool.y);
 await page.waitForFunction(()=>!!window.openBench&&!!window.loadBench,null,{timeout:45000});
 return page.evaluate(()=>{
  const l=window.loadBench,o=window.openBench;
  return {tapDelayAfterReady:o.pressedAt-l.ms,tapAfterRoomPaint:o.pressedAt-l.paint,domActive:o.active,postOpenPaint:o.paint};
 });
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const needTap=tapModes.some(m=>m!=='none');
 // Geometry is computed once, before any navigation.
 const tool=needTap?(await require(path.join(appRoot,'tests/fixtures/room-teardown-points.cjs'))(viewport.width,viewport.height)).gameboy.tool:null;
 const browser=await chromium.launch({executablePath:process.env.CHROME_FOR_TESTING,headless:true,chromiumSandbox:true,args:[...(gpu==='default'?[]:['--use-gl=angle','--use-angle=swiftshader']),'--disable-background-networking','--disable-component-update']});
 try{
  for(let i=0;i<runs;i++)for(const mode of tapModes){
   const context=await browser.newContext({viewport,deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
   await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const page=await context.newPage(), cdp=await context.newCDPSession(page);
   await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:65,downloadThroughput:1500000,uploadThroughput:650000});
   await context.addInitScript(armInit);
   await page.goto(origin+'/room.html',{waitUntil:'commit'});
   if(mode==='none'){
    await page.waitForFunction(()=>!!window.loadBench,null,{timeout:45000});
    console.log(JSON.stringify({profile,gpu,mode,...await page.evaluate(()=>window.loadBench)}));
   }else{
    const open=await openOnce(page,tool,mode);
    console.log(JSON.stringify({profile,gpu,mode,...await page.evaluate(()=>window.loadBench),pot:open}));
    if(reloadAndRepeat){
     await page.reload({waitUntil:'commit'});
     console.log(JSON.stringify({profile,gpu,mode,reload:await openOnce(page,tool,mode)}));
    }
   }
   // Graphics probe runs last so it cannot warm the measured path.
   const graphics=await page.locator('#viewport canvas').evaluate(canvas=>{
    const gl=canvas.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
    if(!gl||gl.isContextLost())throw new Error('Expected the live WebGL room');
    return ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null;
   });
   console.log(JSON.stringify({profile,gpu,mode,graphics}));
   await context.close();
  }
 }finally{await browser.close();server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
