'use strict';
// Real page + RGBDS/binjgb. Requires a host permitted to launch Chromium.
// BASE_URL can target a coordinated preview; default serves this checkout.
// Default forces the readable WebGL fallback. WEBGL=1 requires the 3D scene.
// This does not certify physical mobile devices or assistive technology.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const readline = require('node:readline'), path = require('node:path');
const fs = require('node:fs'), assert = require('node:assert/strict');
(async () => {
  let server, browser;
  const output = path.resolve(process.env.OUTPUT_DIR || path.join(__dirname, '../artifacts/trace-source-reveal/browser'));
  fs.mkdirSync(output, { recursive: true });
  try {
    let url = process.env.BASE_URL;
    if (!url) {
      server = spawn('python3', [path.join(__dirname, '../serve.py'), '--port', '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
      const lines = readline.createInterface({ input: server.stdout });
      url = await new Promise((resolve, reject) => {
        lines.once('line', line => resolve(line.match(/http:\/\/\S+/)[0]));
        server.once('exit', () => reject(Error('Static server exited')));
      });
    }
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
    const mode = process.env.WEBGL === '1' ? '3d' : 'fallback', results = [];
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }, { width: 320, height: 740 }]) {
      for (const reducedMotion of ['no-preference', 'reduce']) {
        const context = await browser.newContext({ viewport, reducedMotion });
        if (mode === 'fallback') await context.addInitScript(() => {
          const getContext = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (type, ...args) {
            return /webgl/i.test(type) ? null : getContext.call(this, type, ...args);
          };
        });
        const page = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(new URL('room.html', url.endsWith('/') ? url : url + '/').href);
        await page.waitForFunction(() => document.getElementById('source').value.length > 0);
        if (mode === '3d') {
          await page.waitForFunction(() => document.body.classList.contains('scene-ready') && !document.body.classList.contains('flat-room'));
          await page.locator('#roomControlsOpen').click(); await page.locator('#editorOpen').click();
        } else await page.waitForFunction(() => document.body.classList.contains('flat-room'));
        const source = page.locator('#source'), action = page.locator('#creationAction');
        // The Game Boy lesson is a project in the existing Learning lesson picker, and Learning may already be open
        // by default. Open each level only when it is not showing, then explicitly choose the project card.
        const guide = async () => {
          const panel = page.locator('#learningPanel'), start = page.locator('#creationGuide'), browse = page.locator('#learningBrowse');
          if (!await panel.isVisible()) { await page.locator('#learningToggle').click(); await panel.waitFor({ state: 'visible' }); }
          if (!await start.isVisible()) {
            if (!await browse.isVisible()) { await page.locator('#learningPicker').click(); await browse.waitFor({ state: 'visible' }); }
            await page.locator('#learningProjectCards button').filter({ has: page.locator('strong', { hasText: 'Explore Game Boy source' }) }).click();
            await start.waitFor({ state: 'visible' });
          }
          await action.waitFor({ state: 'visible' });
        };
        const original = await source.inputValue();
        await guide();
        assert.equal(await action.innerText(), 'Build & run original');
        await action.focus(); await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.getElementById('creationAction').textContent === 'Find START_X in source', {}, { timeout: 60000 });
        await action.click();
        assert.equal(await source.evaluate(node => node.value.slice(node.selectionStart, node.selectionEnd)), '80');
        await page.keyboard.insertText('96');
        if (!await page.locator('#creationGuide').isVisible()) await guide();
        await action.click();
        await page.waitForFunction(() => !document.getElementById('ghostByteOpen').disabled, {}, { timeout: 60000 });
        const edited = original.replace(/(DEF START_X\s+EQU )80/, (_, prefix) => prefix + '96');
        assert.equal(await source.inputValue(), edited);
        const observations = [];
        for (const activation of ['Enter', 'Space', 'pointer']) {
          // Compact source navigation can close the guide, so exercise reopening
          // and fresh replay too rather than invoking detached button handlers.
          if (!await page.locator('#creationGuide').isVisible()) await guide();
          if (!await page.locator('#ghostByteLens').isVisible()) await page.locator('#ghostByteOpen').click();
          const jump = page.getByRole('button', { name: 'Find the consuming instruction', exact: true });
          await jump.waitFor({ state: 'visible', timeout: 60000 });
          await source.evaluate(node => { node.scrollTop = 600; node.scrollLeft = 200; });
          if (activation === 'pointer') await jump.click();
          else { await jump.focus(); await page.keyboard.press(activation); }
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          const metrics = await source.evaluate(node => {
            const css = getComputedStyle(node), height = parseFloat(css.lineHeight);
            const row = node.value.slice(0, node.selectionStart).split('\n').length;
            const top = parseFloat(css.paddingTop) + (row - 1) * height;
            const rect = node.getBoundingClientRect(), scaleY = rect.height / node.offsetHeight;
            const rowTop = rect.top + (node.clientTop + top - node.scrollTop) * scaleY;
            const mirror = getComputedStyle(document.getElementById('ideHighlight')).transform;
            const matrix = new DOMMatrixReadOnly(mirror === 'none' ? undefined : mirror);
            return { row, selected: node.value.slice(node.selectionStart, node.selectionEnd), top, lineHeight: height,
              scrollTop: node.scrollTop, scrollLeft: node.scrollLeft, clientHeight: node.clientHeight,
              focused: document.activeElement === node, rect: { top: rect.top, bottom: rect.bottom },
              rowViewport: { top: rowTop, bottom: rowTop + height * scaleY },
              gutter: document.getElementById('ideLineNumbers').scrollTop,
              highlight: { x: matrix.m41, y: matrix.m42 } };
          });
          assert.equal(metrics.row, 118); assert.match(metrics.selected, /^\s*ld a, START_X$/);
          assert.ok(metrics.top >= metrics.scrollTop && metrics.top + metrics.lineHeight <= metrics.scrollTop + metrics.clientHeight, JSON.stringify(metrics));
          assert.equal(metrics.scrollLeft, 0); assert.equal(metrics.focused, true);
          assert.ok(Math.abs(metrics.gutter - metrics.scrollTop) <= 1, JSON.stringify(metrics));
          assert.ok(metrics.rowViewport.top >= 0 && metrics.rowViewport.bottom <= viewport.height, JSON.stringify(metrics));
          assert.ok(Math.abs(metrics.highlight.x + metrics.scrollLeft) <= 1 && Math.abs(metrics.highlight.y + metrics.scrollTop) <= 1, JSON.stringify(metrics));
          assert.equal(await source.inputValue(), edited);
          assert.equal(await page.locator('#keyboardState').textContent(), 'Keyboard released');
          observations.push({ activation, ...metrics });
        }
        await page.screenshot({ path: path.join(output, `${mode}-${viewport.width}-${reducedMotion}.png`) });
        // Native Tab must still leave the editor; the jump adds no key trap.
        await page.keyboard.press('Tab'); assert.notEqual(await page.evaluate(() => document.activeElement.id), 'source');
        assert.deepEqual(errors, []);
        results.push({ viewport, reducedMotion, observations, uncaughtErrors: errors, passed: true });
        await context.close();
      }
    }
    fs.writeFileSync(path.join(output, `results-${mode}.json`), JSON.stringify({ browser: await browser.version(), mode, results }, null, 2) + '\n');
  } finally { await browser?.close(); server?.kill('SIGTERM'); }
})().catch(error => { console.error(error); process.exitCode = 1; });
