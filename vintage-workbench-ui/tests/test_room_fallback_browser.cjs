'use strict';
// Real local Chromium DOM/CSS/pointer/focus regression. WebGL initialization is
// deliberately unavailable; no claim of GPU rendering, emulation or device QA.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const readline=require('node:readline'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const server=spawn('python3',[path.join(__dirname,'../serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});
 let browser;
 try{
  const lines=readline.createInterface({input:server.stdout});
  const url=await new Promise((resolve,reject)=>{lines.once('line',line=>resolve(line.match(/http:\/\/\S+/)[0]));server.once('exit',()=>reject(Error('Static fixture exited')));});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const evidence=path.resolve(__dirname,'../artifacts/fallback-navigation');fs.mkdirSync(evidence,{recursive:true});
  const results=[];
  for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
   const context=await browser.newContext({viewport});
   await context.addInitScript(()=>{const getContext=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:getContext.call(this,type,...args);};});
   const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.goto(url+'room.html');
   await page.waitForFunction(()=>document.body.classList.contains('flat-room')&&document.getElementById('source').value.length>0);
   const checkEditor=async()=>{assert.equal(await page.locator('#workbenchScreen').isVisible(),true);assert.equal(await page.locator('#source').isVisible(),true);assert.deepEqual(await page.evaluate(()=>({screen:document.body.dataset.screen,editorInert:document.getElementById('workbenchScreen').inert,machineInert:document.getElementById('screenPanel').inert})),{screen:'laptop',editorInert:false,machineInert:true});};
   const choose=async id=>{await page.locator(`[data-machine="${id}"]`).click();await page.waitForFunction(id=>document.body.dataset.activeMachine===id,id);};
   await checkEditor();
   const sample=await page.locator('#source').inputValue();
   // All seven real selector buttons, repeated, without Room-menu recovery.
   for(const id of ['dos','c64','atari','nes','atari2600','spectrum','gameboy','dos','gameboy']){
    await choose(id);await checkEditor();
    await page.waitForFunction(()=>document.getElementById('source').value.length>0);
   }
   assert.equal(await page.locator('#source').inputValue(),sample);
   await page.screenshot({path:path.join(evidence,`fallback-${viewport.width}-machine-switch.png`)});
   // The same-source machine is also safe. Typing and dirty-switch cancellation
   // use the actual native dialog, then Save and Discard follow their real paths.
   await choose('gameboy');await checkEditor();
   await page.locator('#source').fill(sample+'\n; fallback navigation test');
   await page.locator('[data-machine="dos"]').click();await page.locator('#switchDialog').waitFor({state:'visible'});
   await page.locator('#cancelSwitch').click();await checkEditor();
   assert.equal(await page.locator('#source').inputValue(),sample+'\n; fallback navigation test');
   await page.locator('[data-machine="dos"]').click();await page.locator('#saveSwitch').click();await page.waitForFunction(()=>document.body.dataset.activeMachine==='dos');await checkEditor();
   await page.locator('#source').fill('discard fallback DOS edits');
   await page.locator('[data-machine="gameboy"]').click();await page.locator('#discardSwitch').click();await page.waitForFunction(()=>document.body.dataset.activeMachine==='gameboy');await checkEditor();
   assert.equal(await page.locator('#source').inputValue(),sample+'\n; fallback navigation test');
   // Room -> Choose a computer must retain the editor while moving focus to the
   // visible selector. Closing the emulator and repeated Escape never strand it.
   await page.locator('#roomControlsOpen').click();await page.locator('#roomMachines').click();await checkEditor();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'machineSelector');
   await choose('dos');await checkEditor();
   await page.locator('#roomControlsOpen').click();await page.locator('#playOpen').click();
   assert.equal(await page.locator('#screenPanel').isVisible(),true);
   await choose('gameboy');assert.equal(await page.locator('#screenPanel').isVisible(),true);
   await page.locator('#closeScreen').click();await checkEditor();
   assert.equal(await page.evaluate(()=>document.activeElement.id),'roomControlsOpen');
   await page.locator('#source').focus();await page.keyboard.press('Escape');await checkEditor();
   await page.locator('#source').focus();await page.keyboard.press('Escape');await checkEditor();
   // Full-window machine changes through the native IDE selector stay expanded.
   // Use the Files view to expose the real selector in compact viewports.
   await page.locator('#ideFullscreen').click();
   if(!await page.locator('#ideMachine').isVisible())await page.locator('#ideFilesToggle').click();
   await page.locator('#ideMachine').selectOption('dos');
   await page.waitForFunction(()=>document.body.dataset.activeMachine==='dos');
   if(!await page.locator('#source').isVisible())await page.locator('#ideFilesToggle').click();
   await checkEditor();
   assert.equal(await page.evaluate(()=>document.body.classList.contains('ide-full-window')),true);
   assert.equal(await page.locator('#machineSelector').evaluate(node=>node.inert),true);
   await page.keyboard.press('Escape');await page.keyboard.press('Escape');await checkEditor();
   assert.equal(await page.evaluate(()=>document.body.classList.contains('ide-full-window')),false);
   assert.equal(await page.locator('#machineSelector').evaluate(node=>node.inert),false);
   await page.screenshot({path:path.join(evidence,`fallback-${viewport.width}-after-escape.png`)});
   assert.deepEqual(errors,[]);
   results.push({viewport,passed:true,uncaughtErrors:errors,coverage:'all seven machine selectors, repeated and same-machine selection, dirty Cancel/Save/Discard, Room machine shortcut, emulator selection and Close, repeated Escape, IDE full-window selection and restoration'});
   console.log(`PASS Chromium fallback ${viewport.width}x${viewport.height}`);await context.close();
  }
  fs.writeFileSync(path.join(evidence,'browser-results.json'),JSON.stringify({browser:await browser.version(),mode:'headless local Chromium; WebGL intentionally unavailable',results},null,2)+'\n');
 }finally{if(browser)await browser.close();server.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
