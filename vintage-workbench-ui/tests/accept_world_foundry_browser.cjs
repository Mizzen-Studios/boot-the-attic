'use strict';
// Real local page, compiler Workers, native runtimes and user-facing controls.
// Opt-in browser acceptance, not part of the offline Node gate or device QA.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process'),readline=require('node:readline');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 let server,browser;const evidence=path.resolve(__dirname,'../artifacts/world-foundry');fs.mkdirSync(evidence,{recursive:true});
 try{
  server=spawn('python3',[path.join(__dirname,'../serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});const lines=readline.createInterface({input:server.stdout});
  const url=await new Promise((resolve,reject)=>{lines.once('line',line=>resolve(line.match(/http:\/\/\S+/)[0]));server.once('exit',()=>reject(Error('Server exited')));});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});const results=[];
  for(const [target,width] of [['gameboy',1440],['nes',390],['gameboy',320]]){
   const context=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
   await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
   await page.goto(url+'room.html');await page.waitForFunction(()=>document.getElementById('source').value.length>0&&document.body.classList.contains('flat-room'));
   await page.locator('#foundryToggle').click();await page.locator('#worldMode').selectOption('world');assert.equal(await page.locator('#worldGrid button').count(),192);
   // Native file input imports an original test world with a locked-exit detour.
   const tiles=Array(192).fill(1);for(const i of [17,18,19,20,33,34,35])tiles[i]=0;tiles[18]=3;tiles[19]=tiles[35]=2;
   const pixels=Array.from({length:64},(_,i)=>(i%9===0||i%8===0)?3:0);
   await page.locator('#worldImport').setInputFiles({name:'original-world.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'second-life-world',version:1,world:{tiles,start:17},pixels}))});
   await page.waitForFunction(()=>document.getElementById('worldStatus').textContent.includes('imported locally'));
   await page.locator('#worldGrid button').nth(20).focus();await page.keyboard.press('1');assert.match(await page.locator('#worldGrid button').nth(20).getAttribute('aria-label'),/Wall/);
   await page.locator('#worldUndo').click();assert.match(await page.locator('#worldGrid button').nth(20).getAttribute('aria-label'),/Floor/);
   await page.locator('#foundryGrid button').nth(1).focus();await page.keyboard.press('2');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'map scroll stays inside panel');
   await page.locator('#worldGrid').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(evidence,`${target}-${width}-map.png`)});
   await page.locator('#foundryTarget').selectOption(target);await page.locator('#foundryPrepare').click();await page.waitForFunction(()=>!document.getElementById('foundryReview').hidden);
   const source=await page.locator('#foundrySource').inputValue();assert.match(source,/WORLD FOUNDRY/);assert.match(source,/TryMove:/);
   const projectDownload=page.waitForEvent('download');await page.locator('#foundryDownload').click();const project=JSON.parse(fs.readFileSync(await (await projectDownload).path(),'utf8'));assert.equal(project.source,source);
   if(target==='nes'){await page.locator('#foundryChoose').click();await page.waitForFunction(()=>!document.getElementById('foundryOpen').disabled);}
   await page.locator('#foundryOpen').click();await page.waitForFunction(()=>document.getElementById('foundryStatus').textContent.includes('Source applied'));assert.equal(await page.locator('#source').inputValue(),source);
   await page.locator('#foundryClose').click();await page.locator('#idePrimaryAction').click();
   await page.waitForFunction(()=>document.getElementById('idePrimaryAction').textContent==='View running screen'&&!document.getElementById('idePrimaryAction').disabled,{},{timeout:60000});
   await page.locator('#idePrimaryAction').click();await page.waitForFunction(()=>document.body.dataset.screen==='machine');await page.waitForTimeout(500);
   const frame=()=>page.locator('#flatScreen').evaluate(canvas=>canvas.toDataURL());const initial=await frame();
   await page.locator('#focusBtn').click();
   const press=async key=>{await page.keyboard.down(key);await page.waitForTimeout(100);await page.keyboard.up(key);await page.waitForTimeout(100);};
   await press('ArrowLeft');assert.equal(await frame(),initial,'wall blocks in actual browser runtime');await press('ArrowRight');assert.equal(await frame(),initial,'locked exit blocks');
   for(const key of ['ArrowDown','ArrowRight','ArrowRight','ArrowUp','ArrowLeft'])await press(key);
   const won=await frame();assert.notEqual(won,initial);await press('ArrowRight');assert.equal(await frame(),won,'victory stops movement');
   await page.screenshot({path:path.join(evidence,`${target}-${width}-won.png`)});await press('z');assert.equal(await frame(),initial,'restart restores actual browser frame');await page.keyboard.press('Escape');
   await page.locator('#roomControlsOpen').click();await page.locator('#editorOpen').click();
   if(!await page.locator('#binaryBtn').isVisible())await page.locator('#ideRunToggle').click();
   const nativeDownload=page.waitForEvent('download');await page.locator('#binaryBtn').click();const bytes=fs.readFileSync(await (await nativeDownload).path());assert.equal(bytes.length,target==='gameboy'?32768:40976);
   assert.deepEqual(errors,[]);results.push({target,viewport:{width,height:900},sourceSha256:sha(source),binarySha256:sha(bytes),nativeBytes:bytes.length,passed:true,uncaughtErrors:errors,coverage:'real map import/keyboard edit/undo; source review and export; explicit application; real compiler Worker and native runtime; collision/locked exit/victory/restart frames; native download; fallback viewport only, not physical hardware'});
   await context.close();
  }
  fs.writeFileSync(path.join(evidence,'browser-results.json'),JSON.stringify({browser:await browser.version(),results},null,2)+'\n');
 }finally{if(browser)await browser.close();server?.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
