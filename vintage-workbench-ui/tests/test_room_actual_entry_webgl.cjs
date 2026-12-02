'use strict';
// Real-room test: serves the actual /src tree (no generated HTML) on an
// ephemeral loopback server, loads room.html and checks startup, WebGL2 and
// the controls -> teardown dialog focus flow.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const teardownPoints=require('./fixtures/room-teardown-points.cjs');
const anchorCache=new Map();
function anchors({width,height}){const key=width+'×'+height;if(!anchorCache.has(key))anchorCache.set(key,teardownPoints(width,height).then(p=>p.gameboy));return anchorCache.get(key);}

const SRC_ROOT = path.resolve(__dirname, '..', 'src');

const PORTRAIT_VIEWPORT = { width: 390, height: 844 };
const LANDSCAPE_VIEWPORT = { width: 844, height: 390 };
const REQUIRED_ENTRYPOINTS = ['/room.html', '/room-startup.mjs', '/room.js', '/room-scene.js', '/room-teardown-load.mjs', '/room-teardown-ui.mjs'];

// Assumptions: opened state is body.teardown-active; #teardownPanel is never visible;
// #teardownTooltip is visible only with non-empty text and has pointer-events:none;
// a native tap on canvas background closes teardown on mobile.
async function tooltipShown(page) {
  return page.evaluate(() => {
    const t = document.querySelector('#teardownTooltip');
    if (!t || !t.textContent.trim()) return false;
    const s = getComputedStyle(t), r = t.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0 && !t.hidden;
  });
}

async function assertPanelFree(page, label) {
  assert.equal(await page.evaluate(() => document.body.classList.contains('teardown-active')), true, `${label}: body.teardown-active`);
  assert.equal(await page.locator('#teardownPanel').isVisible(), false, `${label}: no visible #teardownPanel`);
  const pe = await page.evaluate(() => {
    const t = document.querySelector('#teardownTooltip');
    return t ? getComputedStyle(t).pointerEvents : 'missing';
  });
  assert.equal(pe, 'none', `${label}: #teardownTooltip must be pointer-events none`);
}

// Find a physical part using native hover (not injected scene methods). A board
// action hint is not enough: a successful hit has a component description.
async function scanForPart(page, vp) {
  const {parts}=await anchors(vp);
  for(const {x:px,y:py} of parts) for(const [dx,dy] of [[0,0],[-4,0],[4,0],[0,-4],[0,4],[-8,0],[8,0],[0,-8],[0,8]]){
    const x=px+dx,y=py+dy;
    await page.mouse.move(x,y);
    const item=await page.evaluate(()=>{
      const tip=document.getElementById('teardownTooltip'),note=document.getElementById('teardownTipInfo');
      if(!tip||tip.hidden||!note?.textContent||/^(Zoom in|View )/.test(note.textContent))return null;
      const bounds=tip.getBoundingClientRect();
      return {name:document.getElementById('teardownTipName').textContent,
        box:[bounds.left,bounds.top,bounds.right,bounds.bottom]};
    });
    if(item){
      const [left,top,right,bottom]=item.box;
      assert.ok(left>=0&&top>=0&&right<=vp.width&&bottom<=vp.height,'tooltip stays on screen');
      assert.ok(x<left||x>right||y<top||y>bottom,'tooltip leaves the hovered part clear');
      return {x,y,name:item.name};
    }
  }
  return null;
}

// Visible, enabled key controls only; tiny inline actions are not passed here.
async function assertTouchTarget(locator, label) {
  await locator.first().waitFor({ state: 'visible', timeout: 5000 });
  const box = await locator.first().boundingBox();
  assert.ok(box, `${label}: has a box`);
  assert.ok(box.width >= 43.5 && box.height >= 43.5,
    `${label}: touch target must be at least 44x44 CSS px (got ${box.width.toFixed(1)}x${box.height.toFixed(1)})`);
}

async function closeByBackgroundTap(page, vp, label) {
  const points = [[vp.width / 2, vp.height - 6], [6, vp.height / 2], [vp.width - 6, vp.height / 2], [vp.width / 2, 6], [6, vp.height - 6], [vp.width - 6, vp.height - 6]];
  for (const [x, y] of points) {
    if (!await page.evaluate(() => document.body.classList.contains('teardown-active'))) break;
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(250);
  }
  await page.waitForFunction(() => !document.body.classList.contains('teardown-active'), null, { timeout: 5000 })
    .catch(() => assert.fail(`${label}: canvas background tap must close teardown`));
}

async function runPortraitTouch(browser, origin) {
  const context = await browser.newContext({
    viewport: PORTRAIT_VIEWPORT, deviceScaleFactor: 3, hasTouch: true, isMobile: true,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  try {
    const external = [];
    await context.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin + '/') || u.startsWith('data:') || u.startsWith('blob:') || u === 'about:blank') {
        return route.continue();
      }
      external.push(u);
      return route.abort();
    });
    // Test-side listener only; records context loss without touching production code.
    await context.addInitScript(() => {
      window.__glLost = 0;
      window.addEventListener('webglcontextlost', () => { window.__glLost++; }, true);
    });

    const page = await context.newPage();
    const pageErrors = [];
    const failed = [];
    const statuses = new Map();
    page.on('pageerror', (e) => pageErrors.push(String(e && e.stack || e)));
    page.on('console',message=>{
      if(message.type()==='error'&&/WebGLProgram.*Shader Error|VALIDATE_STATUS/.test(message.text()))
        pageErrors.push(message.text());
    });
    page.on('requestfailed', (r) => {
      if (r.url().startsWith(origin + '/')) failed.push(r.url());
    });
    page.on('response', (r) => {
      if (r.url().startsWith(origin + '/')) statuses.set(new URL(r.url()).pathname, r.status());
    });

    const resp = await page.goto(`${origin}/room.html`, { waitUntil: 'load' });
    assert.ok(resp && resp.ok(), 'mobile: room.html must load with 2xx');
    await page.waitForFunction(() => document.body.classList.contains('scene-ready'), null, { timeout: 30000 });

    const liveGl = () => page.evaluate(() => {
      const canvas = document.querySelector('#viewport > canvas');
      const gl = canvas?.getContext('webgl2');
      return !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0;
    });
    const dpr = await page.evaluate(() => window.devicePixelRatio);
    assert.equal(dpr, 3, 'mobile: devicePixelRatio must be 3');
    assert.ok(await liveGl(), 'mobile portrait: live WebGL2 context');

    const openAndClose = async (point, vp, label) => {
      await page.touchscreen.tap(point.x, point.y);
      await page.waitForFunction(() => document.body.classList.contains('teardown-active'), null, { timeout: 15000 });
      await assertPanelFree(page, `${label}: physical tap`);
      assert.equal(await page.locator('body').getAttribute('data-teardown-machine'),'gameboy');
      const part=await scanForPart(page,vp);
      assert.ok(part,`${label}: a component is reachable on the real canvas`);
      await page.touchscreen.tap(part.x,part.y);
      // Clear hover through real pointer movement; a touched part stays pinned.
      await page.mouse.move(2,2);
      await page.waitForFunction(name=>{
        const tip=document.getElementById('teardownTooltip');
        return !tip.hidden&&document.getElementById('teardownTipName').textContent===name;
      },part.name,{timeout:5000});
      console.log('verified component',label,part.name,part.x,part.y);
      await assertPanelFree(page, `${label}: pinned`);
      const back=page.getByRole('button',{name:'Back',exact:true});
      const front=page.getByRole('button',{name:'Front',exact:true});
      await assertTouchTarget(back, `${label}: Back view button`);
      await assertTouchTarget(front, `${label}: Front view button`);
      await back.tap();assert.equal(await back.getAttribute('aria-pressed'),'true');
      await front.tap();assert.equal(await front.getAttribute('aria-pressed'),'true');
      await closeByBackgroundTap(page, vp, label);
      assert.equal(await tooltipShown(page), false, `${label}: tooltip cleared on close`);
      console.log('PASS real screwdriver open, tap pin and background close ('+label+')');
    };

    await openAndClose((await anchors(PORTRAIT_VIEWPORT)).tool, PORTRAIT_VIEWPORT, 'portrait');
    assert.ok(await liveGl(), 'mobile portrait: WebGL live after teardown close');

    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForFunction(() => window.innerWidth === 844 && window.innerHeight === 390, null, { timeout: 15000 });
    await page.waitForFunction(() => {
      const c=document.querySelector('#viewport > canvas');
      return c?.getBoundingClientRect().width===844;
    }, null, {timeout:15000});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.ok(await liveGl(), 'mobile landscape: live WebGL2 on the same page');

    await openAndClose((await anchors(LANDSCAPE_VIEWPORT)).tool, LANDSCAPE_VIEWPORT, 'landscape');
    assert.ok(await liveGl(), 'mobile landscape: WebGL live after second close');
    await assertTouchTarget(page.locator('#roomStartLearning'), 'landscape: Start Learning');
    await page.locator('#roomStartLearning').tap();
    await page.locator('#learningPanel').waitFor({state:'visible'});
    await assertTouchTarget(page.locator('#learningClose'), 'landscape: Learning close');
    await page.locator('#learningClose').tap();
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    const rail=page.locator('#workbenchScreen .ide-activity');
    await page.waitForFunction(()=>{const e=document.querySelector('#workbenchScreen .ide-activity');return e.clientWidth>0&&e.scrollWidth>e.clientWidth;});
    for(const [scroll,side] of [[0,'end'],[.5,'both'],[1,'start']]){
      await rail.evaluate((e,p)=>{e.scrollLeft=(e.scrollWidth-e.clientWidth)*p;},scroll);
      await page.waitForFunction(value=>document.querySelector('#workbenchScreen .ide-activity')?.getAttribute('data-more')===value,side);
    }
    const edge=await rail.evaluate(e=>getComputedStyle(e,'::before').pointerEvents);
    assert.equal(edge,'none','overflow hint does not intercept touch');
    await page.setViewportSize(LANDSCAPE_VIEWPORT);
    await page.waitForFunction(()=>{const e=document.querySelector('#workbenchScreen .ide-activity');return e.clientWidth>=840&&!e.hasAttribute('data-more');});
    console.log('PASS compact rail gives directional overflow cues without taking input');
    await assertTouchTarget(page.locator('#ideOutputToggle'), 'landscape: Output toggle');
    await page.locator('#ideOutputToggle').tap();
    await page.waitForFunction(()=>{
      const tabs=document.getElementById('ideOutputDebugTab');
      const r=tabs?.getBoundingClientRect();
      return !!r&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&document.querySelector('#workbenchScreen').scrollTop===0;
    },null,{timeout:5000});
    assert.ok(await page.locator('#ideOutputClose').isVisible());
    await assertTouchTarget(page.locator('#ideOutputClose'), 'landscape: Output close');
    await assertTouchTarget(page.locator('#ideOutputDebugTab'), 'landscape: Output Debug tab');
    await assertTouchTarget(page.locator('#ideOutputInspectorTab'), 'landscape: Output Inspector tab');
    await page.locator('#ideOutputDebugTab').tap();
    await page.locator('#ideOutputDebugBody').waitFor({state:'visible'});
    await page.locator('#ideOutputInspectorTab').tap();
    await page.locator('#ideOutputInspectorBody').waitFor({state:'visible'});
    await page.getByRole('button',{name:'Maximize Output',exact:true}).tap();
    await page.locator('#ideOutput.ide-window-maximized').waitFor({state:'visible'});
    assert.ok((await page.locator('#ideOutput').boundingBox()).height>=200,'expanded Output uses the landscape pane row');
    await page.getByRole('button',{name:'Restore Output',exact:true}).tap();
    assert.equal(await page.locator('#ideOutput.ide-window-maximized').count(),0);

    await page.locator('#ideOutputClose').tap();
    console.log('PASS landscape Output tabs and maximize/restore work without scrolling the IDE');
    await assertTouchTarget(page.locator('#libraryOpen'), 'landscape: Library open');
    await page.locator('#libraryOpen').tap();
    await page.locator('#gameLibraryPanel').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.activeElement?.id),'gameLibraryHeading');
    await assertTouchTarget(page.locator('#libraryClose'), 'landscape: Library close');
    await page.locator('#libraryClose').tap();
    await assertTouchTarget(page.locator('#kiroToggle'), 'landscape: Kiro toggle');
    await page.locator('#kiroToggle').tap();
    await page.locator('#kiroPanel').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.activeElement?.id),'kiroPaneTitle');
    console.log('PASS touch Library and Kiro opens do not focus editable fields');

    // Touch-only command discovery: a visible, touch-sized control whose accessible
    // name mentions commands must open the command palette without a keyboard and
    // leave browser focus in the palette query field.
    // Simulate a keyboard shrinking the visual viewport only, not the layout.
    // This exercises actual browser DOM/listener/CSS integration, not an OS keyboard.
    await page.evaluate(()=>{
      const viewport=Object.assign(new EventTarget(),{height:260,offsetTop:0,scale:1});
      Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});
    });
    const commandsButton = page.locator('#ideCommandsToggle');
    assert.ok(await commandsButton.count(), 'touch: a visible Commands button is discoverable without a keyboard');
    await assertTouchTarget(commandsButton, 'touch: Commands button');
    await commandsButton.tap();
    await page.locator('#ideCommandQuery').waitFor({ state: 'visible', timeout: 5000 });
    const palette=page.locator('#ideCommands');
    await page.waitForFunction(()=>document.getElementById('ideCommands').hasAttribute('data-vv-fit'));
    assert.ok((await palette.boundingBox()).y+(await palette.boundingBox()).height<=262,'palette fits simulated keyboard area');

    assert.equal(await page.locator('#idePaletteLabel').textContent(), 'OPEN A FILE');
    for(const [name,value] of [['autocapitalize','none'],['autocorrect','off'],['spellcheck','false']]){
      assert.equal(await page.locator('#ideCommandQuery').getAttribute(name),value);
    }
    await assertTouchTarget(page.locator('#ideCommandsClose'), 'touch: palette close');

    await assertTouchTarget(page.locator('#ideModeCommands'), 'touch: Commands mode');
    await page.locator('#ideModeCommands').tap();
    assert.equal(await page.locator('#idePaletteLabel').textContent(), 'RUN A COMMAND');
    assert.equal(await page.locator('#ideModeCommands').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'ideCommandQuery', 'touch: palette query holds browser focus');
    await page.keyboard.press('Escape');
    await page.locator('#ideCommandQuery').waitFor({ state: 'hidden', timeout: 5000 });
    assert.equal(await palette.getAttribute('data-vv-fit'),null);
    await commandsButton.tap();
    const fileOption=page.locator('#ideCommandList [role="option"]').first();
    await assertTouchTarget(fileOption,'touch: file search result');
    await fileOption.tap();
    await palette.waitFor({state:'hidden'});

    await page.evaluate(()=>{delete window.visualViewport;});
    console.log('PASS touch-only Commands discovery, 44px target and browser focus');
    await page.setViewportSize({width:320,height:720});
    await page.waitForFunction(()=>innerWidth===320&&document.getElementById('workbenchScreen').classList.contains('ide-compact'));
    const filesToggle=page.locator('#ideFilesToggle');
    const openFiles=async()=>{if(!await page.locator('#ideNewFile').isVisible())await filesToggle.tap();};
    await openFiles();
    for(const id of ['ideNewFile','ideNewFolder','ideExplorerRefresh','ideCollapseFolders']){
      await assertTouchTarget(page.locator('#'+id),'320px Explorer '+id);
      const hit=await page.locator('#'+id).evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));});
      assert.ok(hit,'320px Explorer control stays reachable: '+id);
    }
    console.log('PASS 320px touch Explorer has four reachable 44px controls');
    await page.setViewportSize(PORTRAIT_VIEWPORT);
    await page.waitForFunction(()=>innerWidth===390);
    const editor=page.locator('#source');
    for(const path of ['actors/check.inc','ui/check.inc']){
      await openFiles();
      await page.locator('#ideNewFile').tap();
      await page.locator('#ideFilePath').fill(path);
      await page.locator('#ideFileConfirm').tap();
      await page.locator('#ideFileDialog').waitFor({state:'hidden'});
      await editor.fill(path.startsWith('actors/')?'WARN "QA warning before errors"\nDEF QA_LEVEL EQU\n; split errors\nDEF QA_OTHER_ERROR EQU':'DEF QA_OTHER EQU 2');
    }
    await commandsButton.tap();
    await page.locator('#ideModeCommands').tap();
    await assertTouchTarget(page.locator('#ideCommandList [role="option"]').first(),'portrait command row');
    await page.locator('#ideModeFiles').tap();
    await page.locator('#ideCommandQuery').fill('garden.asm');
    await page.getByRole('option',{name:/^garden\.asm$/i}).tap();
    await editor.fill('INCLUDE "actors/check.inc"\n'+await editor.inputValue());
    await page.locator('#idePrimaryAction').tap();
    const go=page.getByRole('button',{name:'Go to build error: actors/check.inc line 2'});
    await go.waitFor({state:'visible',timeout:25000});
    const next=page.locator('#ideBuildProblemNext'),prev=page.locator('#ideBuildProblemPrev'),summary=page.locator('#ideBuildProblemSummary');
    await assertTouchTarget(next,'portrait next problem');await assertTouchTarget(prev,'portrait previous problem');
    await next.tap();assert.match(await summary.textContent(),/Selected 1 of 2.*line 2/);
    await next.tap();assert.match(await summary.textContent(),/Selected 2 of 2.*line 4/);
    await prev.tap();assert.match(await summary.textContent(),/Selected 1 of 2.*line 2/);
    console.log('PASS compact touch Problems navigation retains 44px control targets');

    await assertTouchTarget(go,'portrait exact build diagnostic');
    const second=page.getByRole('button',{name:/actors\/check\.inc.*line 4/i});
    await assertTouchTarget(second,'portrait second build diagnostic');
    await second.tap();
    assert.equal(await editor.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),'DEF QA_OTHER_ERROR EQU');
    await go.tap();
    assert.match(await editor.getAttribute('aria-label'),/actors\/check.inc/);
    assert.equal(await editor.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),'DEF QA_LEVEL EQU');
    await editor.fill('DEF QA_LEVEL EQU 1');
    assert.equal(await go.isVisible(),false);
    await page.locator('#idePrimaryAction').tap();
    await page.waitForFunction(()=>/Running/.test(document.getElementById('ideRuntimeState').textContent)&&document.getElementById('ideBuildState').textContent==='Matches current source',null,{timeout:30000});
    console.log('PASS portrait touch jumps to exact RGBDS error and runs the repaired Game Boy workspace');



    assert.equal(await page.evaluate(() => window.__glLost), 0, 'no WebGL context loss');
    assert.deepEqual(pageErrors, [], 'mobile: no uncaught page errors');
    assert.deepEqual(failed, [], 'mobile: no failed same-origin requests');
    for (const p of REQUIRED_ENTRYPOINTS) {
      const s = statuses.get(p);
      assert.ok(s >= 200 && s < 300, `mobile: required entrypoint ${p} must return 2xx (got ${s})`);
    }
    assert.deepEqual(external, [], 'mobile: no external network requests');
  } finally {
    await context.close().catch(() => {});
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.glsl': 'text/plain; charset=utf-8',
};

function createServer() {
  return http.createServer((req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405).end();
        return;
      }
      const url = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/room.html';
      const file = path.resolve(SRC_ROOT, '.' + rel);
      if (file !== SRC_ROOT && !file.startsWith(SRC_ROOT + path.sep)) {
        res.writeHead(403).end();
        return;
      }
      fs.stat(file, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404).end();
          return;
        }
        const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': type,
          'Content-Length': st.size,
          'Cache-Control': 'no-store',
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
      });
    } catch {
      res.writeHead(400).end();
    }
  });
}

async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
  const executablePath = process.env.CHROME_FOR_TESTING;
  assert.ok(executablePath, 'Point CHROME_FOR_TESTING at a sandbox-capable Chrome binary.');
  const server = createServer();
  const sockets = new Set();
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });

  let browser = null;
  let context = null;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = server.address();
    const origin = `http://127.0.0.1:${port}`;

    browser = await chromium.launch({
      headless: true, executablePath, chromiumSandbox: true,
      args: ['--use-angle=swiftshader', '--use-gl=angle', '--disable-background-networking', '--disable-component-update'],
    });
    context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });

    // Block anything that is not the loopback server.
    const external = [];
    await context.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin + '/') || u.startsWith('data:') || u.startsWith('blob:') || u === 'about:blank') {
        return route.continue();
      }
      external.push(u);
      return route.abort();
    });

    const page = await context.newPage();
    const pageErrors = [];
    const requested = [];
    page.on('pageerror', (e) => pageErrors.push(String(e && e.stack || e)));
    page.on('console',message=>{
      if(message.type()==='error'&&/WebGLProgram.*Shader Error|VALIDATE_STATUS/.test(message.text()))
        pageErrors.push(message.text());
    });
    page.on('request', (r) => requested.push(r.url()));

    const wasmTypes = [];
    page.on('response', (r) => {
      if (new URL(r.url()).pathname.endsWith('.wasm')) {
        wasmTypes.push(r.headers()['content-type']);
      }
    });

    const resp = await page.goto(`${origin}/room.html`, { waitUntil: 'load' });
    assert.ok(resp && resp.ok(), 'room.html must load with 2xx');

    // room.js is loaded by the startup entrypoint, not a second script element.
    await page.waitForFunction(() => document.body.classList.contains('scene-ready'), null, {timeout:30000});
    const paths = requested.map((u) => new URL(u).pathname);
    assert.ok(paths.some((p) => p.endsWith('/room-startup.mjs')), 'room-startup.mjs must be requested');
    assert.ok(paths.some((p) => p.endsWith('/room.js')), 'room.js must be requested');
    for (const t of wasmTypes) assert.equal(t, 'application/wasm', 'wasm must be served as application/wasm');

    // WebGL2 renders, no fallback.
    const gl = await page.evaluate(() => {
      const canvas = document.querySelector('#viewport > canvas');
      const gl = canvas?.getContext('webgl2');
      return !!gl && !gl.isContextLost() && gl.drawingBufferWidth>0 && gl.drawingBufferHeight>0;
    });
    assert.ok(gl, 'the actual room canvas must hold a live WebGL2 context');
    assert.equal(await page.locator('#webglFallback').isVisible(), false, 'WebGL fallback must stay hidden');
    assert.ok(!paths.some(p=>p.endsWith('/room-teardown.mjs')), 'first usable room does not download PCB geometry');

    // Desktop dialog focus flow.
    const activeId = () => page.evaluate(() => document.activeElement && document.activeElement.id);
    await page.focus('#roomControlsOpen');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#roomControlsDialog', { state: 'visible' });

    await page.focus('#roomControlsDialog #teardownOpen');
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.body.classList.contains('teardown-active'));
    await assertPanelFree(page, 'desktop keyboard open');
    const teardownPaths=requested.map(url=>new URL(url).pathname);
    assert.ok(teardownPaths.some(p=>p.endsWith('/room-teardown-load.mjs')),'selected-machine teardown loader requested');
    const offTarget=teardownPaths.filter(p=>p.endsWith('/room-teardown.mjs')||/\/room-(?:nes-|c64-|ibm|spectrum-rf|atari-rf)/.test(p));
    assert.deepEqual(offTarget,[],'Game Boy opening must not load the full catalog or unrelated machines');

    assert.equal(await tooltipShown(page), false, 'desktop: no tooltip before the pointer hovers a component');

    // Native pointer movement over a component shows the tooltip; leaving clears it.
    const desktopVp = { width: 1280, height: 800 };
    const hovered = await scanForPart(page, desktopVp);
    assert.ok(hovered, 'desktop: hovering a component must show #teardownTooltip with text');
    await assertPanelFree(page, 'desktop hover');
    const cleared = await (async () => {
      for (const [x, y] of [[2, desktopVp.height - 2], [desktopVp.width - 2, desktopVp.height - 2], [desktopVp.width - 2, 2], [2, 2]]) {
        await page.mouse.move(x, y, { steps: 4 });
        await page.waitForTimeout(250);
        if (!await tooltipShown(page)) return true;
      }
      return false;
    })();
    assert.ok(cleared, 'desktop: moving the pointer off the component must clear the tooltip');
    await page.mouse.click(hovered.x,hovered.y); // focus the real PCB via a component
    const front=page.getByRole('button',{name:'Front',exact:true});
    const back=page.getByRole('button',{name:'Back',exact:true});
    assert.equal(await front.getAttribute('aria-pressed'),'true');
    await back.click();
    assert.equal(await back.getAttribute('aria-pressed'),'true');
    await page.waitForFunction(()=>/Unit #1 underside/.test(document.getElementById('teardownAnnouncement').textContent));
    await front.focus();
    await page.keyboard.press('Enter');
    assert.equal(await front.getAttribute('aria-pressed'),'true');
    await page.waitForFunction(()=>/DMG-CPU-04 mainboard/.test(document.getElementById('teardownAnnouncement').textContent));

    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.body.classList.contains('teardown-active'), null, { timeout: 10000 });
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'roomControlsOpen');
    assert.equal(await activeId(), 'roomControlsOpen', 'Escape must restore focus to the opener');

    assert.equal(await page.locator('#teardownPanel').isVisible(), false);
    assert.equal(await tooltipShown(page), false, 'desktop: tooltip cleared after Escape');
    assert.ok(!requested.map(url=>new URL(url).pathname).some(p=>p.endsWith('/learning-catalog.mjs')||p.endsWith('/game-library-art.mjs')),
      'lesson and library payloads are absent until the user opens the panel');
    await page.locator('#roomStartLearning').click();
    await page.locator('#learningPanel').waitFor({state:'visible'});
    // The one native lesson select lists the shelf machine's lessons (and its project lessons), filled by the lazy module.
    await page.waitForFunction(()=>document.getElementById('learningSelect').options.length>1);
    assert.equal(await page.locator('#learningSelect').evaluate(node=>node.tagName),'SELECT','the lesson chooser is a native select');
    assert.equal(await page.locator('#learningSelect').getAttribute('aria-label'),'Lesson');
    for(const removed of ['learningMachine','learningPicker','learningBrowse','learningProjectCards','learningStartBack'])
      assert.equal(await page.locator('#'+removed).count(),0,removed+' no longer exists');
    assert.equal(await activeId(),'learningTitle','first Learning click focuses the initialized panel');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#learningPanel').isVisible(),false);
    await page.locator('#libraryOpen').focus();
    await page.keyboard.press('Enter');
    await page.locator('#gameLibraryPanel').waitFor({state:'visible'});
    assert.equal(await activeId(),'librarySearch','first Library keyboard activation focuses search');
    console.log('PASS lazy Learning and Library open on first real user action');
    await page.locator('#libraryClose').click();
    const editor=page.locator('#source');
    await editor.focus();
    await page.keyboard.press('Control+p');
    const query=page.locator('#ideCommandQuery');
    await query.waitFor({state:'visible'});
    assert.equal(await page.locator('#idePaletteLabel').textContent(),'OPEN A FILE');
    await query.fill('grdn.asm');
    await page.keyboard.press('Enter');
    assert.equal(await query.isVisible(),false);
    assert.match(await editor.getAttribute('aria-label'),/garden.asm/i);
    await page.keyboard.press('Control+Shift+p');
    assert.equal(await page.locator('#idePaletteLabel').textContent(),'RUN A COMMAND');
    assert.equal(await query.getAttribute('role'),'combobox');
    const activeOption=()=>query.getAttribute('aria-activedescendant');
    const firstOption=await activeOption();
    assert.ok(firstOption);
    await page.keyboard.press('ArrowDown');
    assert.notEqual(await activeOption(),firstOption);
    assert.equal(await activeId(),'ideCommandQuery');
    await page.keyboard.press('ArrowUp');
    assert.equal(await activeOption(),firstOption);
    const selected=page.locator('#ideCommandList [role="option"][aria-selected="true"]');
    assert.equal(await selected.count(),1);
    assert.equal(await selected.getAttribute('id'),firstOption);

    await page.keyboard.press('Escape');
    assert.equal(await activeId(),'source');
    assert.equal(await page.locator('#workbenchScreen .ide-activity').getAttribute('data-more'),null);
    console.log('PASS real Quick Open, fuzzy match, separate command palette and focus return');

    // Keyboard sidebar resizing, only when the page exposes a focusable ARIA
    // separator with a numeric value (the standard splitter pattern).
    const splitter = page.locator('#ideExplorerResize');
    await splitter.waitFor({ state: 'visible', timeout: 5000 });
    {
      await splitter.focus();
      const readValue = () => splitter.getAttribute('aria-valuenow');
      const before = Number(await readValue());
      assert.ok(Number.isFinite(before), 'sidebar splitter exposes aria-valuenow');
      const widthBefore = (await splitter.boundingBox()).x;
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(v => document.activeElement?.getAttribute('aria-valuenow') !== String(v), before, { timeout: 5000 });
      assert.notEqual(Number(await readValue()), before, 'ArrowRight changes the sidebar size');
      assert.notEqual((await splitter.boundingBox()).x, widthBefore, 'splitter moved with the sidebar');
      const grown = Number(await readValue());
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(v => Number(document.activeElement?.getAttribute('aria-valuenow')) < v, grown, { timeout: 5000 });
      assert.equal(await splitter.evaluate(el => el === document.activeElement), true, 'splitter keeps focus while resizing');
      console.log('PASS keyboard sidebar resize keeps focus');
      await page.locator('#source').focus();
      await page.keyboard.press('Control+Shift+U');
      assert.equal(await page.locator('#ideOutputToggle').getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Control+Shift+U');
      assert.equal(await page.locator('#ideOutputToggle').getAttribute('aria-expanded'),'false');
      await page.keyboard.press('Control+Shift+G');
      assert.equal(await page.locator('#ideScmToggle').getAttribute('aria-expanded'),'true');
      await page.keyboard.press('Control+Shift+E');
      assert.equal(await page.locator('#ideFilesToggle').getAttribute('aria-expanded'),'true');
      await page.locator('#source').focus();
      await page.keyboard.press('Control+B');
      assert.equal(await page.locator('#ideFilesToggle').getAttribute('aria-expanded'),'false');
      await page.keyboard.press('Control+Shift+F');
      await page.locator('#ideFind').waitFor({state:'visible'});
      console.log('PASS scoped desktop shortcuts for Output, SCM, Explorer and Find');
      const closeFind=page.locator('#ideFindClose');
      await closeFind.click();
      if (await page.locator('#ideExplorer').isVisible()) {
        await editor.focus();
        await page.keyboard.press('Control+B');
      }
      assert.equal(await page.locator('#ideExplorer').isVisible(),false);
      for (const withSearch of [false,true]) {
        if(withSearch){await editor.focus();await page.keyboard.press('Control+Shift+F');}
        await editor.focus();await page.keyboard.press('Control+p');
        await query.waitFor({state:'visible'});
        assert.equal(await query.evaluate(e=>!!e.closest('#ideExplorer')),false);
        if(withSearch)assert.ok(await page.locator('#ideFind').isVisible(),'search remains open behind Quick Open');
        await query.fill('grdn.as');
        const cdp=await context.newCDPSession(page);
        try{
          await cdp.send('Input.imeSetComposition',{text:'m',selectionStart:1,selectionEnd:1});
          assert.ok(await query.isVisible(),'Chromium composition leaves palette open');
          assert.ok(await query.getAttribute('aria-activedescendant'),'a matching option remains during composition');
          await query.evaluate(e=>e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true})));
          assert.ok(await query.isVisible(),'Enter during composition does not activate a result');
          await cdp.send('Input.imeSetComposition',{text:'',selectionStart:0,selectionEnd:0});
        }finally{await cdp.detach();}
        await query.fill('grdn.asm');await page.keyboard.press('Enter');
        assert.equal(await query.isVisible(),false);
        assert.match(await editor.getAttribute('aria-label'),/garden.asm/i);
      }
      console.log('PASS Quick Open independent of Explorer, alongside Search, and composition guard');
      await page.locator('#ideFindClose').click();
      await editor.focus();await page.keyboard.press('Control+Shift+E');
      for(const path of ['level1/check.asm','level2/check.asm']){
        await page.locator('#ideNewFile').click();
        await page.locator('#ideFilePath').fill(path);
        await page.locator('#ideFileConfirm').click();
        await page.locator('#ideFileDialog').waitFor({state:'hidden'});
      }
      await editor.focus();await page.keyboard.press('Control+p');
      await query.fill('check.asm');
      for(const folder of ['level1','level2']){
        const option=page.getByRole('option',{name:folder+'/check.asm',exact:true});
        assert.equal(await option.locator('.ide-qo-name').textContent(),'check.asm');
        assert.equal(await option.locator('.ide-qo-dir').textContent(),folder);
        assert.equal(await option.locator('mark').textContent(),'check.asm');
      }
      await page.getByRole('option',{name:'level2/check.asm',exact:true}).click();
      assert.match(await editor.getAttribute('aria-label'),/level2\/check.asm/i);
      console.log('PASS Quick Open distinguishes identical filenames by folder and opens the exact selected file');
      for(const path of ['actors/check.inc','ui/check.inc']){
        await page.locator('#ideNewFile').click();
        await page.locator('#ideFilePath').fill(path);
        await page.locator('#ideFileConfirm').click();
        await page.locator('#ideFileDialog').waitFor({state:'hidden'});
        await editor.fill(path.startsWith('actors/')?'WARN "QA warning before errors"\nDEF QA_LEVEL EQU\n; split errors\nDEF QA_OTHER_ERROR EQU':'DEF QA_OTHER EQU 2');
      }
      await editor.focus();await page.keyboard.press('Control+p');await query.fill('garden.asm');
      await page.getByRole('option',{name:/^garden\.asm$/i}).click();
      assert.match(await editor.getAttribute('aria-label'),/garden.asm/i);
      const goodSource=await editor.inputValue();
      await editor.fill('INCLUDE "actors/check.inc"\n'+goodSource);
      await editor.focus();await page.keyboard.press('Control+Enter');
      await page.waitForFunction(()=>document.getElementById('diagnostics').textContent.includes('actors/check.inc:2'),null,{timeout:25000});
      console.log('PASS real RGBDS failed at exact included actors/check.inc line, not its same-named sibling');
      const diagnostic=page.getByRole('button',{name:'Go to build error: actors/check.inc line 2'});
      await diagnostic.waitFor({state:'visible'});
      assert.equal(await activeId(),'source','build failure leaves editor focus alone');
      const summary=page.locator('#ideBuildProblemSummary');
      assert.match(await summary.textContent(),/2 build problems \(2 errors\)/);
      assert.match(await summary.textContent(),/Other diagnostics are in the full output/);
      assert.match(await page.locator('#diagnostics').textContent(),/QA warning before errors/);
      const next=page.locator('#ideBuildProblemNext');
      await next.focus();
      await page.keyboard.press('F8');
      assert.equal(await activeId(),'ideBuildProblemNext');
      assert.match(await summary.textContent(),/Selected 1 of 2.*line 2/);
      await page.keyboard.press('F8');
      assert.equal(await activeId(),'ideBuildProblemNext');
      assert.match(await summary.textContent(),/Selected 2 of 2.*line 4/);
      await page.keyboard.press('Shift+F8');
      assert.match(await summary.textContent(),/Selected 1 of 2.*line 2/);
      await diagnostic.focus();
      await page.keyboard.press('ArrowDown');
      assert.match(await page.evaluate(()=>document.activeElement.textContent),/^Error · actors\/check\.inc line 4/);
      await editor.focus();
      await page.keyboard.press('F8');
      assert.match(await summary.textContent(),/Selected 1 of 2.*line 2/);
      console.log('PASS scoped Problems navigation moves next/previous with focus retained and ignores F8 outside the list');

      await page.getByRole('tab',{name:/^ui\/check\.inc/}).click();
      assert.match(await editor.getAttribute('aria-label'),/ui\/check.inc/);
      assert.ok(await diagnostic.isVisible(),'tab-only navigation keeps the diagnostic visible');
      await page.locator('#ideSplit').click();
      await page.locator('#ideCloseSplit').click();
      assert.ok(await diagnostic.isVisible(),'split-only navigation keeps the diagnostic visible');

      await diagnostic.click();
      assert.equal(await activeId(),'source');
      assert.match(await editor.getAttribute('aria-label'),/actors\/check.inc/);
      assert.equal(await editor.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),'DEF QA_LEVEL EQU');
      assert.ok(await diagnostic.isVisible(),'opening the location itself preserves the current diagnostic');
      const second=page.getByRole('button',{name:/actors\/check\.inc.*line 4/i});
      await second.click();
      assert.equal(await editor.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),'DEF QA_OTHER_ERROR EQU');
      assert.equal(await page.getByRole('button',{name:/build error.*actors\/check\.inc.*line 1$/i}).count(),0);

      await editor.fill('DEF QA_LEVEL EQU 1');
      await editor.fill('WARN "QA warning before errors"\nDEF QA_LEVEL EQU\n; split errors\nDEF QA_OTHER_ERROR EQU');
      assert.equal(await diagnostic.isVisible(),false,'restoring original text does not revive the stale diagnostic');

      await editor.fill('DEF QA_LEVEL EQU 1');
      assert.equal(await page.locator('#ideBuildErrorGo').isVisible(),false,'edit invalidates old location');
      await page.keyboard.press('Control+Enter');
      await page.waitForFunction(()=>/Running/.test(document.getElementById('ideRuntimeState').textContent)&&document.getElementById('ideBuildState').textContent==='Matches current source',null,{timeout:30000});
      assert.match(await page.locator('#screenRole').textContent(),/REAL EMULATION/);
      console.log('PASS click exact build diagnostic, repair included file, and run in real emulator');
      await page.locator('#ideSplit').click();
      const secondary=page.locator('#ideSecondarySource');
      await secondary.waitFor({state:'visible'});
      const beforeSplit=await secondary.inputValue();
      await secondary.fill(beforeSplit+'\n; unsaved split-editor check');
      const secondaryName=(await secondary.getAttribute('aria-label')).replace(/ source, second editor$/,'');
      await page.locator('#ideCloseSplit').click();
      await editor.focus();await page.keyboard.press('Control+p');await query.fill(secondaryName);
      await page.getByRole('option',{name:secondaryName,exact:true}).click();
      assert.equal(await editor.inputValue(),beforeSplit+'\n; unsaved split-editor check');
      console.log('PASS unsaved split edits persist after closing the split and switching tabs');





    }


    assert.deepEqual(external, [], 'no external network requests');
    assert.deepEqual(pageErrors, [], 'no uncaught page errors');
    console.log('PASS actual room entry, live WebGL2, and keyboard teardown focus return');

    await context.close();
    context=null;
    await runPortraitTouch(browser, origin);
    console.log('PASS actual room 390x844 DPR3 touch teardown, rotation to 844x390, live WebGL2');
  } finally {
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
    for (const s of sockets) s.destroy();
    await new Promise((resolve) => (server.listening ? server.close(() => resolve()) : resolve()));
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
