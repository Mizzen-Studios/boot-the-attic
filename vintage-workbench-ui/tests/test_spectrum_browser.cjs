// Proposed real-Chromium acceptance for the immersive room. UNVERIFIED: do not
// treat these assertions as passed until a permitted browser run completes.
// Uses the static server/CSP, production module Workers and Canvas/WebGL.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/browser-spectrum');
  await fs.mkdir(out,{recursive:true});
  const server=spawn('python3',['serve.py','--port','8796'],{cwd:root,stdio:['ignore','pipe','inherit']});
  let browser;
  try {
    await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('exit',()=>reject(Error('Server exited')));});
    browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    // Reduced motion makes projected controls stable without bypassing their
    // native pointer/focus handling. Animated camera transitions remain untested.
    const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true,reducedMotion:'reduce'});
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>requests.push(r.url()));
    const focused=()=>page.locator('body').getAttribute('data-screen');
    async function returnToRoom() {
      if(await focused())await page.locator('#deskReturn').click();
      await page.waitForFunction(()=>!document.body.dataset.screen);
    }
    async function focusEditor() {
      const current=await focused();
      if(current==='machine')await page.getByRole('button',{name:'Edit code ↗',exact:true}).click();
      else if(current!=='laptop')await page.locator('#editorOpen').click();
      await page.waitForFunction(()=>document.body.dataset.screen==='laptop');
      assert.equal(await page.locator('#workbenchScreen').evaluate(el=>el.inert),false);
      await page.locator('#source').waitFor({state:'visible'});
    }
    async function focusMachine() {
      if(await focused()!=='machine') {
        await returnToRoom();
        await page.locator('#playOpen').click();
      }
      await page.waitForFunction(()=>document.body.dataset.screen==='machine');
      assert.equal(await page.locator('#screenPanel').evaluate(el=>el.inert),false);
      await page.locator('#flatScreen').waitFor({state:'visible'});
    }
    async function selectMachine(id) {
      // Normal 3D uses physical shelf models. This acceptance path intentionally
      // exercises the native keyboard fallback, which appears only while focused.
      await page.locator('#skipMachines').focus();await page.keyboard.press('Enter');
      await page.locator(`[data-machine="${id}"]`).click();
    }
    const machineAction=id=>page.locator(`#screenPanel [data-action="${id}"]`);
    const running=()=>page.waitForFunction(()=>document.querySelector('#liveNote').textContent.includes('RUNNING'));
    const pixels=()=>page.locator('#flatScreen').evaluate(c=>{
      const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let h=2166136261;for(const n of d)h=Math.imul(h^n,16777619);return h>>>0;
    });

    await page.goto('http://127.0.0.1:8796/');
    await selectMachine('spectrum');
    await page.waitForFunction(()=>document.querySelector('#source').value.includes('INK EQU 6'));
    // A distant screen's first click only focuses it. Enter through the visible
    // shortcut before clicking Build rather than accidentally consuming Build.
    await focusEditor();
    await page.locator('#startBtn').click();await running();
    await focusMachine();await page.waitForTimeout(400);
    const initial=await pixels();
    assert.equal(await page.locator('#flatScreen').getAttribute('width'),'320');
    assert.equal(await page.locator('#flatScreen').getAttribute('height'),'240');
    // The original editor buttons are inert while playing. Exercise the visible
    // native machine-screen controls, which forward to those original actions.
    await machineAction('pauseBtn').click();
    const paused=await pixels();await page.waitForTimeout(150);assert.equal(await pixels(),paused);
    await machineAction('pauseBtn').click();await running();
    await page.locator('#focusBtn').click();
    await page.keyboard.down('ArrowRight');await page.waitForTimeout(260);await page.keyboard.up('ArrowRight');
    await page.keyboard.press('Escape');await page.waitForTimeout(80);
    assert.equal(await focused(),'machine','Escape releases captured keys before leaving the machine screen');
    const moved=await pixels();assert.notEqual(initial,moved);
    await page.screenshot({path:path.join(out,'spectrum-desktop.png'),fullPage:true});

    // Edit code is visible from the machine screen; export and import belong to
    // the editor. Returning repeatedly must not replace source or restart a core.
    await focusEditor();assert.match(await page.locator('#liveNote').textContent(),/RUNNING/);
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#binaryBtn').click()]);
    const exported=await fs.readFile(await download.path());assert.equal(exported.length,49179);
    await fs.writeFile(path.join(out,'LIGHTS.SNA'),exported);
    await page.locator('#stopBtn').click();
    await page.locator('#programFile').setInputFiles({name:'LIGHTS.SNA',mimeType:'application/octet-stream',buffer:exported});
    await page.locator('#nativeRunBtn').click();await running();
    await focusMachine();await machineAction('stopBtn').click();
    await focusEditor();
    await page.locator('#programFile').setInputFiles({name:'bad.sna',mimeType:'application/octet-stream',buffer:Buffer.alloc(10)});
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('49,179'));
    const original=await page.locator('#source').inputValue();
    await page.locator('#source').fill(original.replace('INK EQU 6','INK EQU 2'));
    await page.locator('#startBtn').click();await running();
    await focusMachine();await page.waitForTimeout(400);
    const edited=await pixels();assert.notEqual(edited,initial);

    // Dirty-switch Cancel preserves editor, camera focus and live session;
    // Discard returns to the room and stops the old runtime.
    await selectMachine('dos');await page.locator('#cancelSwitch').click();
    assert.equal(await focused(),'machine');
    assert.match(await page.locator('#liveNote').textContent(),/RUNNING/);
    await focusEditor();assert.match(await page.locator('#source').inputValue(),/INK EQU 2/);
    await focusMachine();
    await selectMachine('dos');await page.locator('#discardSwitch').click();
    await page.waitForFunction(()=>document.querySelector('[data-machine="dos"]').getAttribute('aria-pressed')==='true');
    assert.doesNotMatch(await page.locator('#liveNote').textContent(),/RUNNING/);
    assert.equal(await focused(),null);
    await selectMachine('spectrum');await focusEditor();
    await page.locator('#source').fill('JP $0000');await page.locator('#startBtn').click();
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('missing Spectrum ROM'));
    await page.locator('#stopBtn').click();await page.locator('#source').fill(original);
    await page.locator('#startBtn').click();await page.locator('#stopBtn').click();
    await page.waitForTimeout(150);assert.doesNotMatch(await page.locator('#liveNote').textContent(),/RUNNING/);

    // Explicitly enter both native surfaces after switching to mobile layout.
    // A viewport emulation is not evidence for a physical mobile device.
    await returnToRoom();await page.setViewportSize({width:390,height:844});
    await focusEditor();await page.locator('#startBtn').click();await running();
    await focusMachine();await page.waitForTimeout(120);
    await page.screenshot({path:path.join(out,'spectrum-mobile-viewport.png'),fullPage:true});
    await machineAction('stopBtn').click();await focusEditor();
    assert.equal(await page.locator('#source').inputValue(),original);
    assert.deepEqual(errors,[]);
    assert.ok(requests.every(u=>u.startsWith('http://127.0.0.1:8796/')),'no external request');
    const evidence={browser:await browser.version(),realBrowser:true,headless:true,graphics:'SwiftShader software WebGL',reducedMotion:true,checks:['static CSP/module-worker compiler/runtime','immersive editor and machine focus with repeated returns','visible mirrored machine controls','source build and source edit pixels','keyboard joystick and release','pause/resume','native export/reimport','malformed import rejected','ROM access error','dirty-switch Cancel and Discard','stop during startup','390px mobile viewport with explicit screen focus'],initial,moved,edited,bytes:exported.length,errors,externalRequests:0,limits:['Headless Chromium with reduced motion only; no animated camera, interactive desktop, physical mobile, audio, original hardware, commercial ROMs or cycle-accurate conformance.']};
    await fs.writeFile(path.join(out,'chromium-results.json'),JSON.stringify(evidence,null,2)+'\n');
    console.log(JSON.stringify(evidence,null,2));
  } finally {await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
