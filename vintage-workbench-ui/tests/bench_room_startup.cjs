'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE);
const root=path.resolve(__dirname,'../src');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!p.startsWith(root+path.sep)){res.writeHead(404).end();return;}
 fs.stat(p,(err,s)=>{if(err||!s.isFile()){res.writeHead(404).end();return;}
 res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Content-Length':s.size,'Cache-Control':'no-store'});fs.createReadStream(p).pipe(res);});
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROME_FOR_TESTING,headless:true,chromiumSandbox:true,args:['--use-gl=angle','--use-angle=swiftshader','--disable-background-networking','--disable-component-update']});
 try{
  for(let i=0;i<3;i++){
   const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
   await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   const page=await context.newPage(), cdp=await context.newCDPSession(page);
   await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:65,downloadThroughput:1500000,uploadThroughput:650000});
   await context.addInitScript(()=>{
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
   });
   await page.goto(origin+'/room.html',{waitUntil:'commit'});
   await page.waitForFunction(()=>!!window.loadBench,null,{timeout:45000});
   console.log(JSON.stringify(await page.evaluate(()=>window.loadBench)));
   await context.close();
  }
 }finally{await browser.close();server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
