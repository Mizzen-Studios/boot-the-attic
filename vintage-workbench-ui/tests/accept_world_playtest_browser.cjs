'use strict';
// Opt-in Chromium fallback-viewport acceptance; not 3D or physical-device QA.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const readline=require('node:readline');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  let server,browser;
  const evidence=path.resolve(__dirname,'../artifacts/world-playtest');fs.mkdirSync(evidence,{recursive:true});
  try{
    server=spawn('python3',[path.join(__dirname,'../serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});
    const lines=readline.createInterface({input:server.stdout});
    const url=await new Promise((resolve,reject)=>{lines.once('line',line=>resolve(line.match(/http:\/\/\S+/)[0]));server.once('exit',()=>reject(Error('Server exited')));});
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
    const results=[];
    for(const width of [1440,390,320]){
      const context=await browser.newContext({viewport:{width,height:900}});
      await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};});
      const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.goto(url+'room.html');
      await page.waitForFunction(()=>document.getElementById('source').value.length>0&&document.body.classList.contains('flat-room'));
      await page.locator('#foundryToggle').click();await page.locator('#worldMode').selectOption('world');
      const tiles=Array(192).fill(1);for(const i of [17,18,19,20,33,34,35])tiles[i]=0;tiles[18]=3;tiles[19]=tiles[35]=2;
      const payload=JSON.stringify({format:'second-life-world',version:1,world:{tiles,start:17},pixels:Array(64).fill(1)});
      await page.locator('#worldImport').setInputFiles({name:'original-world.json',mimeType:'application/json',buffer:Buffer.from(payload)});
      await page.waitForFunction(()=>document.getElementById('worldStatus').textContent.includes('imported locally'));
      const source=await page.locator('#source').inputValue();
      const storage=await page.evaluate(()=>JSON.stringify({...localStorage}));
      const panel=page.locator('.world-playtest'),board=panel.locator('.world-playtest-board'),status=panel.locator('#worldPlaytestStatus');
      await panel.getByRole('button',{name:'Test map',exact:true}).click();await page.keyboard.press('ArrowLeft');assert.match(await status.textContent(),/wall blocks/);
      await page.keyboard.press('ArrowRight');assert.match(await status.textContent(),/exit is locked/);
      for(const key of ['ArrowDown','ArrowRight','ArrowRight','ArrowUp','ArrowLeft'])await page.keyboard.press(key);
      assert.match(await status.textContent(),/Map complete!/);assert.equal(await panel.getByRole('button',{name:'Move right'}).isDisabled(),true);
      assert.equal(await page.locator('#source').inputValue(),source);assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),storage);
      assert.equal(await page.locator('#worldGrid button').nth(19).getAttribute('data-tile'),'2');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no document horizontal overflow');
      const box=await board.boundingBox();assert.ok(box.width<=width,'playtest board fits viewport');
      await panel.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(evidence,`editor-playtest-${width}.png`)});
      await panel.getByRole('button',{name:'Restart test'}).click();assert.match(await status.textContent(),/Test ready.*0 of 2 signals collected, 2 remaining.*0 moves/);
      await panel.getByRole('button',{name:'Move down'}).click();assert.match(await status.textContent(),/Row 3, column 2/);
      // Changing the map ends the test; undo restores the authored map, not playtest progress.
      await page.locator('#worldGrid button').nth(20).focus();await page.keyboard.press('1');assert.equal(await board.isVisible(),false);
      await page.locator('#worldUndo').click();await panel.getByRole('button',{name:'Test map',exact:true}).click();
      await page.locator('#foundryClose').click();await page.locator('#foundryToggle').click();assert.equal(await board.isVisible(),false);
      await panel.getByRole('button',{name:'Test map',exact:true}).click();await page.locator('#worldMode').selectOption('sprite');await page.locator('#worldMode').selectOption('world');assert.equal(await board.isVisible(),false);
      assert.deepEqual(errors,[]);
      results.push({viewport:{width,height:900},passed:true,checks:['explicit editor-simulation label','wall/locked-exit/pickups/victory','keyboard and button input','restart','source/storage/map isolation','edit/undo invalidation','close/reopen cancellation','mode-switch cancellation','viewport containment'],uncaughtErrors:errors});
      await context.close();
    }
    fs.writeFileSync(path.join(evidence,'browser-results.json'),JSON.stringify({browser:await browser.version(),scope:'Real Chromium fallback viewports. No WebGL, physical-device, hosted-preview or native-runtime acceptance claim.',results},null,2)+'\n');
    console.log(JSON.stringify({passed:results.length,viewports:results.map(r=>r.viewport.width)}));
  }finally{if(browser)await browser.close();server?.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
