'use strict';
// Real page + RGBDS/binjgb. Run on a host permitted to launch Chromium.
// BASE_URL may point to a coordinated preview. WEBGL=1 requires a working 3D
// scene; default deliberately tests fallback. Neither mode substitutes for a
// physical mobile device or assistive-technology review.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process'),readline=require('node:readline');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 let server,browser;const evidence=path.resolve(__dirname,'../artifacts/first-success');fs.mkdirSync(evidence,{recursive:true});
 try{
  let url=process.env.BASE_URL;
  if(!url){server=spawn('python3',[path.join(__dirname,'../serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});const lines=readline.createInterface({input:server.stdout});url=await new Promise((resolve,reject)=>{lines.once('line',line=>resolve(line.match(/http:\/\/\S+/)[0]));server.once('exit',()=>reject(Error('Static server exited')));});}
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const mode=process.env.WEBGL==='1'?'3d':'fallback',results=[];
  for(const viewport of [{width:1440,height:1000},{width:390,height:844},{width:320,height:740}]){
   const context=await browser.newContext({viewport});
   if(mode==='fallback')await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};});
   const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
   await page.goto(new URL('room.html',url.endsWith('/')?url:url+'/').href);
   await page.waitForFunction(()=>document.getElementById('source').value.length>0);
   if(mode==='3d'){await page.waitForFunction(()=>document.body.classList.contains('scene-ready')&&!document.body.classList.contains('flat-room'));await page.locator('#roomControlsOpen').click();await page.locator('#editorOpen').click();}
   else await page.waitForFunction(()=>document.body.classList.contains('flat-room'));
   const primary=page.locator('#idePrimaryAction');
   async function inViewport(){const b=await primary.boundingBox();assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=viewport.width+1&&b.y+b.height<=viewport.height+1,JSON.stringify(b));assert.equal(await primary.isVisible(),true);}
   const original=await page.locator('#source').inputValue();
   await inViewport();assert.equal(await primary.innerText(),'Build & run');assert.equal(await page.locator('#ideRunPanel').isVisible(),false);
   await page.screenshot({path:path.join(evidence,`${mode}-${viewport.width}-before.png`)});
   // Exercise native keyboard activation, not a programmatic click handler.
   await primary.focus();await page.keyboard.press('Enter');
   await page.locator('#source').focus();await page.locator('#source').evaluate(node=>node.setSelectionRange(15,25));
   await page.waitForFunction(()=>document.getElementById('idePrimaryAction').textContent==='View running screen'&&!document.getElementById('idePrimaryAction').disabled,{},{timeout:60000});
   await inViewport();assert.equal(await page.evaluate(()=>document.activeElement.id),'source');assert.equal(await page.locator('#source').inputValue(),original);
   assert.deepEqual(await page.locator('#source').evaluate(node=>[node.selectionStart,node.selectionEnd]),[15,25]);
   assert.equal(await page.locator('#keyboardState').textContent(),'Keyboard released');
   await page.screenshot({path:path.join(evidence,`${mode}-${viewport.width}-success.png`)});
   await primary.click();await page.waitForFunction(()=>document.body.dataset.screen==='machine');assert.equal(await page.evaluate(()=>document.activeElement.id),'flatScreen');
   assert.equal(await page.locator('#keyboardState').textContent(),'Keyboard released');
   if(mode==='3d'){await page.locator('#roomControlsOpen').click();await page.locator('#gameboyTools').click();}
   assert.equal(await page.locator('#focusBtn').isVisible(),true);
   await page.locator('#focusBtn').click();assert.match(await page.locator('#keyboardState').textContent(),/captured/);await page.keyboard.press('Escape');assert.equal(await page.locator('#keyboardState').textContent(),'Keyboard released');
   await page.screenshot({path:path.join(evidence,`${mode}-${viewport.width}-machine.png`)});
   // Reopening source and viewing a run from full window use existing navigation.
   await page.locator('#roomControlsOpen').click();await page.locator('#editorOpen').click();await page.locator('#ideFullscreen').click();await inViewport();
   await primary.click();assert.equal(await page.evaluate(()=>document.body.classList.contains('ide-full-window')),false);
   await page.locator('#roomControlsOpen').click();await page.locator('#editorOpen').click();
   // Actual first lesson: run original, replace selected 80 with 96, rebuild.
   await page.locator('#learningToggle').click();await inViewport();await page.locator('#learningPrediction').selectOption('0');
   assert.equal(await page.locator('#learningPrediction').isVisible(),true);assert.equal(await page.locator('#learningAction').innerText(),'Confirm prediction');
   await page.locator('#learningAction').click();assert.equal(await page.locator('#learningAction').innerText(),'Run original example');await page.locator('#learningAction').click();
   await page.waitForFunction(()=>document.getElementById('learningAction').textContent==='Edit the entry source'&&!document.getElementById('learningAction').disabled,{},{timeout:60000});
   assert.equal(await page.locator('#learningPanel').isVisible(),true);await page.locator('#learningAction').click();
   assert.equal(await page.locator('#source').evaluate(node=>node.value.slice(node.selectionStart,node.selectionEnd)),'80');
   await page.keyboard.insertText('96');assert.equal(await page.locator('#source').inputValue(),original.replace('DEF START_X           EQU 80','DEF START_X           EQU 96'));
   if(!await page.locator('#learningPanel').isVisible())await page.locator('#learningToggle').click();
   await page.locator('#learningAction').click();
   await page.waitForFunction(()=>document.getElementById('learningAction').textContent==='Open build evidence'&&!document.getElementById('learningAction').disabled,{},{timeout:60000});
   await inViewport();assert.equal(await page.locator('#learningObserved').isChecked(),false);assert.equal(await page.locator('#learningCompletion').isVisible(),false);
   await primary.click();await page.waitForFunction(()=>document.body.dataset.screen==='machine');assert.deepEqual(errors,[]);
   results.push({viewport,passed:true,uncaughtErrors:errors,coverage:'visible native primary control; real RGBDS/binjgb build; keyboard activation; no automatic focus/capture; explicit view/focus/release; full-window exit; actual START_X typing and changed-byte/first-frame learning stage; no automatic visual observation or completion'});
   await context.close();
  }
  fs.writeFileSync(path.join(evidence,`browser-${mode}-results.json`),JSON.stringify({browser:await browser.version(),mode,results},null,2)+'\n');
 }finally{if(browser)await browser.close();server?.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
