// Real headless Chromium, same static server/CSP, module workers and Canvas/WebGL.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');const path=require('node:path');const assert=require('node:assert/strict');
(async()=>{
 const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/browser-spectrum');await fs.mkdir(out,{recursive:true});
 const server=spawn('python3',['serve.py','--port','8796'],{cwd:root,stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',()=>reject(Error('Server exited')));});
  browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>requests.push(r.url()));
  await page.goto('http://127.0.0.1:8796/');
  await page.locator('[data-machine="spectrum"]').click();await page.waitForFunction(()=>document.querySelector('#source').value.includes('INK EQU 6'));
  await page.locator('#startBtn').click();await page.waitForFunction(()=>document.querySelector('#liveNote').textContent.includes('RUNNING'));
  await page.waitForTimeout(400);await page.locator('#screenBtn').click();
  const pixels=()=>page.locator('#flatScreen').evaluate(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=2166136261;for(const n of d)h=Math.imul(h^n,16777619);return h>>>0;});
  const initial=await pixels();assert.equal(await page.locator('#flatScreen').getAttribute('width'),'320');
  await page.locator('#pauseBtn').click();const paused=await pixels();await page.waitForTimeout(150);assert.equal(await pixels(),paused);await page.locator('#pauseBtn').click();
  await page.locator('#focusBtn').click();await page.keyboard.down('ArrowRight');await page.waitForTimeout(260);await page.keyboard.up('ArrowRight');await page.keyboard.press('Escape');await page.waitForTimeout(80);const moved=await pixels();assert.notEqual(initial,moved);
  await page.screenshot({path:path.join(out,'spectrum-desktop.png'),fullPage:true});
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#binaryBtn').click()]);const exported=await fs.readFile(await download.path());assert.equal(exported.length,49179);await fs.writeFile(path.join(out,'LIGHTS.SNA'),exported);
  await page.locator('#stopBtn').click();await page.locator('#programFile').setInputFiles({name:'LIGHTS.SNA',mimeType:'application/octet-stream',buffer:exported});await page.locator('#nativeRunBtn').click();await page.waitForFunction(()=>document.querySelector('#liveNote').textContent.includes('RUNNING'));await page.locator('#stopBtn').click();
  await page.locator('#programFile').setInputFiles({name:'bad.sna',mimeType:'application/octet-stream',buffer:Buffer.alloc(10)});await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('49,179'));
  const original=await page.locator('#source').inputValue();await page.locator('#source').fill(original.replace('INK EQU 6','INK EQU 2'));await page.locator('#startBtn').click();await page.waitForFunction(()=>document.querySelector('#liveNote').textContent.includes('RUNNING'));await page.waitForTimeout(400);const edited=await pixels();assert.notEqual(edited,initial);
  // Dirty-switch Cancel preserves the editor and live session; Discard stops it.
  await page.locator('[data-machine="dos"]').click();await page.locator('#cancelSwitch').click();assert.match(await page.locator('#liveNote').textContent(),/RUNNING/);assert.match(await page.locator('#source').inputValue(),/INK EQU 2/);
  await page.locator('[data-machine="dos"]').click();await page.locator('#discardSwitch').click();await page.waitForFunction(()=>document.querySelector('[data-machine="dos"]').getAttribute('aria-pressed')==='true');assert.doesNotMatch(await page.locator('#liveNote').textContent(),/RUNNING/);
  await page.locator('[data-machine="spectrum"]').click();await page.locator('#source').fill('JP $0000');await page.locator('#startBtn').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('missing Spectrum ROM'));
  await page.locator('#stopBtn').click();await page.locator('#source').fill(original);await page.locator('#startBtn').click();await page.locator('#stopBtn').click();await page.waitForTimeout(150);assert.doesNotMatch(await page.locator('#liveNote').textContent(),/RUNNING/);
  await page.setViewportSize({width:390,height:844});await page.locator('#startBtn').click();await page.waitForFunction(()=>document.querySelector('#liveNote').textContent.includes('RUNNING'));await page.waitForTimeout(120);await page.screenshot({path:path.join(out,'spectrum-mobile-viewport.png'),fullPage:true});await page.locator('#stopBtn').click();
  assert.deepEqual(errors,[]);assert.ok(requests.every(u=>u.startsWith('http://127.0.0.1:8796/')),'no external request');
  const evidence={browser:await browser.version(),realBrowser:true,headless:true,graphics:'SwiftShader software WebGL',checks:['static CSP/module-worker compiler/runtime','source build and source edit pixels','keyboard joystick and release','pause/resume','native export/reimport','malformed import rejected','ROM access error','dirty-switch Cancel and Discard','stop during startup','390px mobile viewport'],initial,moved,edited,bytes:exported.length,errors,externalRequests:0,limits:['Headless Chromium only; no interactive desktop, physical mobile, audio, original hardware, commercial ROMs or cycle-accurate conformance.']};
  await fs.writeFile(path.join(out,'chromium-results.json'),JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
