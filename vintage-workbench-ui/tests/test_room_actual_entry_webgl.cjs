'use strict';
// Real-room test: serves the actual /src tree (no generated HTML) on an
// ephemeral loopback server, loads room.html and checks startup, WebGL2 and
// the controls -> teardown dialog focus flow.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const SRC_ROOT = path.resolve(__dirname, '..', 'src');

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

    // Desktop dialog focus flow.
    const activeId = () => page.evaluate(() => document.activeElement && document.activeElement.id);
    await page.focus('#roomControlsOpen');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#roomControlsDialog', { state: 'visible' });

    await page.focus('#roomControlsDialog #teardownOpen');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'teardownClose');
    assert.equal(await activeId(), 'teardownClose');
    assert.equal(await page.locator('#teardownPanel').isVisible(), true);

    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement && document.activeElement.id === 'roomControlsOpen');
    assert.equal(await activeId(), 'roomControlsOpen', 'Escape must restore focus to the opener');

    assert.equal(await page.locator('#teardownPanel').isHidden(), true);
    assert.deepEqual(external, [], 'no external network requests');
    assert.deepEqual(pageErrors, [], 'no uncaught page errors');
    console.log('PASS actual room entry, live WebGL2, and keyboard teardown focus return');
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
