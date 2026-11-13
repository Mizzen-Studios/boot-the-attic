'use strict';
// Explicit browser acceptance, deliberately outside test_* offline discovery.
// Real ca65/ld65 + JSNES on local static server. No account or network service.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process'),readline=require('node:readline');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 let server,browser;const evidence=path.resolve(process.env.REMIX_EVIDENCE||path.join(__dirname,'../artifacts/library-remix-browser'));fs.mkdirSync(evidence,{recursive:true});
 try{
  server=spawn('python3',[path.join(__dirname,'../serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});const lines=readline.createInterface({input:server.stdout});const url=await new Promise((resolve,reject)=>{lines.once('line',line=>resolve(line.match(/http:\/\/\S+/)[0]));server.once('exit',()=>reject(Error('Static server exited')));});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const results=[],mode=process.env.WEBGL==='1'?'3d':'fallback',widths=process.env.REMIX_WIDTHS?process.env.REMIX_WIDTHS.split(',').map(Number):[1440,390,320];
  for(const width of widths){
   const viewport={width,height:width>700?1000:844},context=await browser.newContext({viewport,acceptDownloads:true});
   if(mode==='fallback')await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
   await page.goto(new URL('room.html',url.endsWith('/')?url:url+'/').href);await page.waitForFunction(()=>document.getElementById('source').value.length>0);
   if(mode==='3d'){await page.waitForFunction(()=>document.body.classList.contains('scene-ready')&&!document.body.classList.contains('flat-room'));await page.locator('#roomControlsOpen').click();await page.locator('#editorOpen').click();}
   else await page.waitForFunction(()=>document.body.classList.contains('flat-room'));
   await page.locator('#libraryOpen').click();await page.locator('#libraryRemixStart').click();await page.waitForFunction(()=>!document.getElementById('libraryRemixCopy').disabled);
   await page.screenshot({path:path.join(evidence,`${mode}-${width}-library.png`)});
   await page.locator('#libraryRemixCopy').click();await page.waitForFunction(()=>!document.getElementById('remixGuide').hidden);assert.equal(await page.locator('#gameLibraryDialog').isVisible(),false);
   const original=await page.locator('#source').inputValue();assert.ok(original.includes('FIELD_COLOR = $09'));assert.equal(await page.locator('#remixAction').innerText(),'Build & run original');
   await page.locator('#remixAction').click();await page.waitForFunction(()=>document.getElementById('remixAction').textContent==='I saw the original field'&&!document.getElementById('remixAction').disabled,{},{timeout:60000});
   await page.locator('#remixView').click();await page.waitForFunction(()=>document.body.dataset.screen==='machine');
   await page.locator('#flatScreen').click();await page.keyboard.press('Enter');await page.keyboard.press('ArrowDown');await page.waitForTimeout(300);await page.keyboard.press('Escape');
   await page.screenshot({path:path.join(evidence,`${mode}-${width}-original.png`)});
   await page.locator('#roomControlsOpen').click();await page.locator('#editorOpen').click();
   if(!await page.locator('#remixGuide').isVisible())await page.locator('#remixToggle').click();
   await page.locator('#remixAction').click();assert.equal(await page.locator('#remixAction').innerText(),'Find FIELD_COLOR in source');await page.locator('#remixAction').click();
   assert.equal(await page.locator('#source').evaluate(n=>n.value.slice(n.selectionStart,n.selectionEnd)),'FIELD_COLOR = $09');await page.keyboard.insertText('FIELD_COLOR = $0C');assert.equal(await page.locator('#source').inputValue(),original.replace('FIELD_COLOR = $09','FIELD_COLOR = $0C'));
   if(!await page.locator('#remixGuide').isVisible())await page.locator('#remixToggle').click();await page.locator('#remixAction').click();
   await page.waitForFunction(()=>document.getElementById('remixAction').textContent==='Record my explanation',{},{timeout:60000});
   await page.locator('#remixView').click();await page.locator('#flatScreen').click();await page.keyboard.press('Enter');await page.waitForTimeout(300);await page.keyboard.press('Escape');await page.screenshot({path:path.join(evidence,`${mode}-${width}-remix.png`)});
   await page.locator('#roomControlsOpen').click();await page.locator('#editorOpen').click();if(!await page.locator('#remixGuide').isVisible())await page.locator('#remixToggle').click();
   assert.equal(await page.locator('#remixAction').isDisabled(),true);await page.locator('#remixExplanation').fill('The lighter field squares changed to blue-green. Rebuilding compiled my edit into a new cartridge.');await page.locator('#remixAction').click();assert.equal(await page.locator('#remixAction').innerText(),'Save editable project');await page.locator('#remixAction').click();await page.waitForFunction(()=>document.getElementById('remixProgress').textContent.includes('source saved here'));
   const receiptWait=page.waitForEvent('download');await page.locator('#remixReceipt').click();const receiptDownload=await receiptWait;const receiptPath=path.join(evidence,`${mode}-${width}-receipt.json`);await receiptDownload.saveAs(receiptPath);const receipt=JSON.parse(fs.readFileSync(receiptPath,'utf8'));assert.notEqual(receipt.baseline.binarySha256,receipt.edited.binarySha256);assert.equal(receipt.sourceSavedInThisBrowser,true);
   const projectWait=page.waitForEvent('download');await page.locator('#remixAction').click();const projectDownload=await projectWait;const projectPath=path.join(evidence,`${mode}-${width}-project.json`);await projectDownload.saveAs(projectPath);const project=JSON.parse(fs.readFileSync(projectPath,'utf8'));assert.equal(project.files.length,4);assert.ok(project.files.find(x=>x.id==='license').source.includes('2023 Zorchenhimer'));assert.ok(project.source.includes('FIELD_COLOR = $0C'));
   await page.screenshot({path:path.join(evidence,`${mode}-${width}-saved.png`)});
   await page.locator('#remixClose').click();assert.equal(await page.evaluate(()=>document.activeElement.id),'remixToggle');await page.locator('#remixToggle').click();await page.locator('#remixAction').focus();await page.keyboard.press('Escape');assert.equal(await page.locator('#remixGuide').isVisible(),false);assert.equal(await page.evaluate(()=>document.activeElement.id),'remixToggle');assert.deepEqual(errors,[]);
   results.push({viewport,mode,passed:true,sourceSha256:receipt.edited.sourceSha256,originalCartridge:receipt.baseline.binarySha256,editedCartridge:receipt.edited.binarySha256,uncaughtErrors:errors,coverage:'Real library verified-copy, ca65/ld65 and JSNES run; normal keyboard source edit; explicit observation/explanation; browser save; downloaded receipt and four-file source project verified; close/reopen/Escape focus. No physical-device or general compatibility claim.'});
   fs.writeFileSync(path.join(evidence,`browser-${mode}-results.json`),JSON.stringify({browser:await browser.version(),results},null,2)+'\n');await context.close();
  }
 }finally{await browser?.close();server?.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
