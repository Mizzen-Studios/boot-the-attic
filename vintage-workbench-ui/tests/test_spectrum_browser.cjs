'use strict';
// Opt-in real-browser acceptance of the production Spectrum room; requires
// local Playwright and sandboxed Chrome. No network or physical-device claim.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
  const root=path.resolve(__dirname,'..');
  const out=process.env.ATTIC_QA_OUTPUT
    ? path.join(process.env.ATTIC_QA_OUTPUT,'spectrum')
    : await fs.mkdtemp(path.join(require('node:os').tmpdir(),'attic-spectrum-browser-'));
  await fs.mkdir(out,{recursive:true});
  const server=spawn(process.platform==='win32'?'python':'python3',['serve.py','--port','0'],{cwd:root,stdio:['ignore','pipe','inherit']});
  let browser;
  try {
    const origin=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('Server readiness timeout')),10000);
      let pending='';
      server.stdout.on('data',chunk=>{pending+=chunk.toString('utf8');const hit=/http:\/\/127\.0\.0\.1:\d+\//.exec(pending);if(hit){clearTimeout(timeout);resolve(hit[0]);}});
      server.once('error',e=>{clearTimeout(timeout);reject(e);});
      server.once('exit',()=>{clearTimeout(timeout);reject(Error('Server exited'));});
    });
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_FOR_TESTING,chromiumSandbox:true,args:['--disable-background-networking','--disable-component-update','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    // Reduced motion makes projected controls stable without bypassing their
    // native pointer/focus handling. Animated camera transitions remain untested.
    const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true,reducedMotion:'reduce',serviceWorkers:'block'});
    await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',r=>requests.push(r.url()));
    const focused=()=>page.locator('body').getAttribute('data-screen');
    async function roomAction(id) {
      const dialog=page.locator('#roomControlsDialog');
      if(!await dialog.isVisible()) await page.locator('#roomControlsOpen').click();
      await dialog.locator('#'+id).click();
    }
    async function openTransport() {
      const transport=page.locator('#machineTransportActions');
      if(!await transport.isVisible()) await page.locator('#machineControls button[aria-controls="machineTransportActions"]').press('Enter');
      await transport.waitFor({state:'visible'});
    }
    async function returnToRoom() {
      if(await focused())await roomAction('deskReturn');
      await page.waitForFunction(()=>!document.body.dataset.screen);
    }
    async function focusEditor() {
      const current=await focused();
      if(current==='machine'){
        await openTransport();
        await page.locator('#machineTransportActions').getByRole('button',{name:/^Edit code/}).press('Enter');
      } else if(current!=='laptop')await roomAction('editorOpen');
      await page.waitForFunction(()=>document.body.dataset.screen==='laptop');
      assert.equal(await page.locator('#workbenchScreen').evaluate(el=>el.inert),false);
      await page.locator('#source').waitFor({state:'visible'});
      if(!await page.locator('#startBtn').isVisible()) await page.locator('#ideRunToggle').click();
      await page.locator('#startBtn').waitFor({state:'visible'});
    }
    async function focusMachine() {
      if(await focused()!=='machine') {
        await returnToRoom();
        await roomAction('playOpen');
      }
      await page.waitForFunction(()=>document.body.dataset.screen==='machine');
      assert.equal(await page.locator('#screenPanel').evaluate(el=>el.inert),false);
      await page.locator('#flatScreen').waitFor({state:'visible'});
      await openTransport();
    }
    async function selectMachine(id, beforeClick) {
      // Normal 3D uses physical shelf models. This acceptance path intentionally
      // exercises the native keyboard fallback, which appears only while focused.
      await page.locator('#skipMachines').focus();await page.keyboard.press('Enter');
      if(beforeClick) await beforeClick();       await page.locator(`[data-machine="${id}"]`).click();
    }
    const machineAction=id=>page.locator(`#machineTransportActions [data-action="${id}"]`);
    const running=()=>page.waitForFunction(()=>document.querySelector('#liveNote').textContent.includes('RUNNING'));
    const pixels=()=>page.locator('#flatScreen').evaluate(c=>{
      const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let h=2166136261;for(const n of d)h=Math.imul(h^n,16777619);return h>>>0;
    });

    await page.goto(new URL('room.html',origin).href);
    await running();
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
    await machineAction('pauseBtn').press('Enter');
    await page.waitForFunction(()=>document.querySelector('#liveNote').textContent.includes('PAUSED'));
    await focusMachine();
    const paused=await pixels();await page.waitForTimeout(150);assert.equal(await pixels(),paused);
    await machineAction('pauseBtn').press('Enter');await running();await focusMachine();
    const keyboardState=()=>page.locator('#keyboardState').textContent();
    const activeElement=()=>page.evaluate(()=>document.activeElement?.id||document.activeElement?.tagName);
    const right=page.locator('.touch-keys [data-key="ArrowRight"]');
    await page.locator('#focusBtn').press('Enter');
    console.log('capture',JSON.stringify({state:await keyboardState(),active:await activeElement(),pressed:await right.getAttribute('aria-pressed')}));
    assert.match(await keyboardState(),/Keyboard captured/);
    assert.equal(await activeElement(),'flatScreen');
    const resumed=await pixels();
    let moved=resumed;
    await page.keyboard.down('ArrowRight');
    try {
      await page.waitForFunction(()=>document.querySelector('.touch-keys [data-key="ArrowRight"]').getAttribute('aria-pressed')==='true',{},{timeout:3000});
      const start = Date.now();
      do { await page.waitForTimeout(80); moved=await pixels(); } while(moved===resumed && Date.now()-start<3300);
      console.log('held',JSON.stringify({resumed,moved,state:await keyboardState(),active:await activeElement(),pressed:await right.getAttribute('aria-pressed')}));
      assert.notEqual(moved,resumed,'A visible framebuffer change while accepted ArrowRight is held');
    } finally { await page.keyboard.up('ArrowRight'); }
    assert.notEqual(await right.getAttribute('aria-pressed'),'true','Release clears key state');
    await page.keyboard.press('Escape');
    assert.equal(await focused(),'machine','Escape releases captured keys before leaving the machine screen');
    await page.screenshot({path:path.join(out,'spectrum-desktop.png'),fullPage:true});

    // Edit code is visible from the machine screen; export and import belong to
    // the editor. Returning repeatedly must not replace source or restart a core.
    await focusEditor();assert.match(await page.locator('#liveNote').textContent(),/RUNNING/);
    const exportButton=page.locator('#binaryBtn');
    if(!await exportButton.isVisible()){
      const explorer=page.locator('#ideWorkspaceTools');
      if(!await explorer.isVisible()){
        const files=page.locator('#ideFilesToggle');
        await files.click();
      }
      await explorer.locator(':scope > summary').click();
    }
    const [download]=await Promise.all([page.waitForEvent('download',{timeout:12000}),exportButton.click()]);
    console.log('exported',download.suggestedFilename());
    const exported=await fs.readFile(await download.path());assert.equal(exported.length,49179);
    await fs.writeFile(path.join(out,'LIGHTS.SNA'),exported); if(!await page.locator('#stopBtn').isVisible())await page.locator('#ideRunToggle').click();
    await page.locator('#stopBtn').click();
    await page.locator('#programFile').setInputFiles({name:'LIGHTS.SNA',mimeType:'application/octet-stream',buffer:exported});
    await page.locator('#nativeRunBtn').click();await running();console.log('native reimport running');
    await focusMachine();await machineAction('stopBtn').press('Enter');
    await focusEditor();
    await page.locator('#programFile').setInputFiles({name:'bad.sna',mimeType:'application/octet-stream',buffer:Buffer.alloc(10)});
    await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('49,179'));
    const original=await page.locator('#source').inputValue();
    await page.locator('#source').fill(original.replace('INK EQU 6','INK EQU 2'));
    await page.locator('#startBtn').click();await running();
    await focusMachine();await page.waitForTimeout(400);
    const edited=await pixels();assert.notEqual(edited,initial);

    // Dirty-switch Cancel preserves editor, switch-request view and live session;
    // Discard returns to the room and stops the old runtime.
    let beforeSwitch; await selectMachine('dos', async()=>{ beforeSwitch=await focused(); });
    assert.notEqual(beforeSwitch,undefined,'Switch view must be sampled');
    await page.locator('#cancelSwitch').click();
    await page.waitForFunction(()=>!document.querySelector('#switchDialog').open);
    assert.equal(await page.locator('[data-machine="spectrum"]').getAttribute('aria-pressed'),'true');
    assert.equal(await focused(),beforeSwitch);
    console.log('dirty Cancel retained Spectrum and previous view',beforeSwitch);
    assert.match(await page.locator('#liveNote').textContent(),/RUNNING/);
    await focusEditor();assert.match(await page.locator('#source').inputValue(),/INK EQU 2/);
    await focusMachine();
    await selectMachine('dos');await page.locator('#discardSwitch').click();
    await page.waitForFunction(()=>document.querySelector('[data-machine="dos"]').getAttribute('aria-pressed')==='true');
    assert.equal(await page.locator('[data-machine="spectrum"]').getAttribute('aria-pressed'),'false');
    await selectMachine('spectrum');await focusEditor(); assert.match(await page.locator('#source').inputValue(),/INK EQU 6/); console.log('dirty Discard selected DOS and did not retain Spectrum edit');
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
    await machineAction('stopBtn').press('Enter');
    await page.waitForFunction(()=>!document.querySelector('#liveNote').textContent.includes('RUNNING'));
    if(await focused()==='machine'){
      await openTransport();
      await page.locator('#machineTransportActions').getByRole('button',{name:/^Edit code/}).press('Enter');
    }else if(await focused()!=='laptop')await roomAction('editorOpen');
    await page.waitForFunction(()=>document.body.dataset.screen==='laptop');
    const runToggle=page.locator('#ideRunToggle'), runPanel=page.locator('#ideRunPanel'), source=page.locator('#source');
    const expanded=await runToggle.getAttribute('aria-expanded');
    const runVisible=await runPanel.isVisible();
    assert.equal(expanded,String(runVisible),'Run accessibility state must match its actual visibility in the restored portrait IDE');
    if(runVisible)await runToggle.click();
    await source.waitFor({state:'visible'});
    assert.equal(await runToggle.getAttribute('aria-expanded'),'false');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'source');
    console.log('Portrait final check: runtime stopped, Run collapsed, source visible and focused');
    assert.equal(await page.locator('#source').inputValue(),original);
    assert.deepEqual(errors,[]);
    assert.ok(requests.every(u=>u.startsWith(origin)),'no external request');
    const evidence={outputDirectory:out,browser:await browser.version(),realBrowser:true,headless:true,graphics:'SwiftShader software WebGL',reducedMotion:true,checks:['static CSP/module-worker compiler/runtime','immersive editor and machine focus with repeated returns','visible mirrored machine controls','source build and source edit pixels','keyboard joystick and release','pause/resume','native export/reimport','malformed import rejected','ROM access error','dirty-switch Cancel and Discard','stop during startup','390px portrait Build & run, Stop, and restored source focus'],initial,moved,edited,bytes:exported.length,errors,externalRequests:0,limits:['Headless Chromium with reduced motion only; no animated camera, interactive desktop, physical mobile, audio, original hardware, commercial ROMs or cycle-accurate conformance.']};
    await fs.writeFile(path.join(out,'chromium-results.json'),JSON.stringify(evidence,null,2)+'\n');
    console.log(JSON.stringify(evidence,null,2));
  } finally {await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
