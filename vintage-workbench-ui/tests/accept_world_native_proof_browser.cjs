'use strict';
// Opt-in real local-browser Worker, UI and export acceptance. Not physical-device/3D QA.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process'),readline=require('node:readline');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
(async()=>{
  let server,browser;const evidence=path.resolve(__dirname,'../artifacts/world-native-proof');fs.mkdirSync(evidence,{recursive:true});
  try{
    server=spawn('python3',[path.join(__dirname,'../serve.py'),'--port','0'],{stdio:['ignore','pipe','inherit']});
    const lines=readline.createInterface({input:server.stdout});const url=await new Promise((resolve,reject)=>{lines.once('line',line=>resolve(line.match(/http:\/\/\S+/)[0]));server.once('exit',()=>reject(Error('Server exited')));});
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});const results=[];
    for(const width of [1440,390]){
      const context=await browser.newContext({viewport:{width,height:900},acceptDownloads:true});
      await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/i.test(type)?null:original.call(this,type,...args);};});
      const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url+'room.html');
      await page.waitForFunction(()=>document.getElementById('source').value.length>0&&document.body.classList.contains('flat-room'));
      const source=(await page.locator('#source').inputValue())+'\n; preserve this unsaved edit\n';await page.locator('#source').fill(source);
      await page.locator('#foundryToggle').click();await page.locator('#worldMode').selectOption('world');
      const tiles=Array(192).fill(1);for(const i of [17,18,19,20,33,34,35])tiles[i]=0;tiles[18]=3;tiles[19]=tiles[35]=2;
      const fixture={format:'second-life-world',version:1,world:{tiles,start:17},pixels:Array.from({length:64},(_,i)=>i%4)};
      await page.locator('#worldImport').setInputFiles({name:'native-proof-world.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
      await page.waitForFunction(()=>document.getElementById('worldStatus').textContent.includes('imported locally'));
      const storage=await page.evaluate(()=>JSON.stringify({...localStorage}));const panel=page.locator('.world-playtest'),proof=panel.locator('.world-native-proof');
      await panel.getByRole('button',{name:'Test map',exact:true}).click();
      for(const key of ['ArrowLeft','ArrowRight','ArrowDown','ArrowRight','ArrowRight','ArrowUp','ArrowLeft'])await page.keyboard.press(key);
      await proof.getByRole('button',{name:'Verify route on NES',exact:true}).click();
      await page.waitForFunction(()=>document.querySelector('.world-native-proof-output .world-native-match'),{},{timeout:90000});
      assert.match(await proof.locator('.world-native-match').textContent(),/7 recorded attempts matched.*exit was reached/);
      const nativeFrame=await proof.locator('canvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data));
      const files={};for(const [label,key] of [['Download NES cartridge','program'],['Download exact source','source'],['Download verification receipt','receipt']]){
        const waiting=page.waitForEvent('download');await proof.getByRole('button',{name:label,exact:true}).click();const file=await waiting;files[key]=fs.readFileSync(await file.path());
      }
      const receipt=JSON.parse(files.receipt);assert.equal(receipt.status,'matched');assert.equal(receipt.comparedMoves,7);assert.equal(receipt.observations.length,8);assert.equal(receipt.observations.at(-1).observed.won,1);
      assert.equal(sha(files.program),receipt.binarySha256);assert.equal(sha(files.source),receipt.sourceSha256);assert.equal(sha(Buffer.from(nativeFrame)),receipt.frameSha256);assert.equal(files.source.toString(),receipt.source);
      const {compileInWorker}=await import(new URL('../src/compilers/cc65-core.mjs','file://'+__filename));
      const wasmBinary=Object.fromEntries(['ca65','ld65'].map(k=>[k,fs.readFileSync(path.join(__dirname,'../src/vendor/cc65/'+k+'.wasm'))]));const rebuilt=await compileInWorker(receipt.source,{wasmBinary});assert.deepEqual(Buffer.from(rebuilt.program),files.program);
      assert.equal(await page.locator('#source').inputValue(),source);assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),storage);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await proof.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(evidence,`route-proof-${width}.png`)});
      await panel.getByRole('button',{name:'Restart test',exact:true}).click();assert.equal(await proof.getByRole('button',{name:'Download NES cartridge',exact:true}).count(),0);
      await page.keyboard.press('ArrowLeft');await proof.getByRole('button',{name:'Verify route on NES',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.world-native-proof-output .world-native-match'),{},{timeout:90000});assert.match(await proof.locator('.world-native-match').textContent(),/exit has not been reached/);
      await page.locator('#foundryClose').click();await page.locator('#foundryToggle').click();assert.equal(await proof.getByRole('button',{name:'Download NES cartridge',exact:true}).count(),0);
      assert.deepEqual(errors,[]);results.push({viewport:{width,height:900},passed:true,sourceSha256:receipt.sourceSha256,binarySha256:receipt.binarySha256,frameSha256:receipt.frameSha256,checks:['actual browser Worker compilation/replay','7-attempt winning route','actual replay framebuffer','all exact exports and independent recompilation','matched incomplete route says no victory','source/storage unchanged','restart and close invalidate exports','viewport containment'],uncaughtErrors:errors});
      await context.close();
    }
    fs.writeFileSync(path.join(evidence,'browser-results.json'),JSON.stringify({browser:await browser.version(),scope:'Actual Chromium fallback UI and local Worker. Not WebGL, physical device or hosted-preview acceptance.',results},null,2)+'\n');console.log(JSON.stringify({passed:results.length}));
  }finally{if(browser)await browser.close();server?.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
