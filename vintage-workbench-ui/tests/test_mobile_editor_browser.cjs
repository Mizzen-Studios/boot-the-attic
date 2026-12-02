'use strict';
// Real Chromium layout acceptance, intentionally separate from the offline gate.
// Uses the actual page, native textareas, CSS, scroll and full-window controls.
// WebGL fallback is intentional; this is not physical-phone or GPU acceptance.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const readline = require('node:readline'), path = require('node:path');
const fs = require('node:fs'), assert = require('node:assert/strict');
(async () => {
  let browser, server;
  const output = path.resolve(process.env.OUTPUT_DIR || path.join(__dirname, '../artifacts/mobile-editor-layout/browser'));
  fs.mkdirSync(output, { recursive: true });
  const results = [];
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
    let url = process.env.BASE_URL;
    if (!url) {
      server = spawn('python3', [path.join(__dirname, '../serve.py'), '--port', '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
      const lines = readline.createInterface({ input: server.stdout });
      url = await new Promise((resolve, reject) => {
        lines.once('line', line => resolve(line.match(/http:\/\/\S+/)[0]));
        server.once('exit', () => reject(Error('Static server exited')));
      });
    }
    for (const viewport of [{ width: 320, height: 740 }, { width: 390, height: 844 }, { width: 412, height: 915 }, { width: 844, height: 390 }, { width: 390, height: 420 }, { width: 1440, height: 1000 }]) {
      const context = await browser.newContext({ viewport, hasTouch: viewport.width < 900, isMobile: viewport.width < 900 });
      await context.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) { return /webgl/i.test(type) ? null : getContext.call(this, type, ...args); };
      });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(new URL('room.html', url.endsWith('/') ? url : url + '/').href);
      await page.waitForFunction(() => document.body.classList.contains('flat-room') && document.getElementById('source').value.length > 0);
      const source = page.locator('#source');
      const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      // Enter the editor through the real controls: the room controls reveal #editorOpen when it is hidden (flat
      // fallback), then #editorOpen opens the IDE. Entering offers Learning by default; this is asserted before any
      // source edit. Programmatic fill is not an entry route. Close Learning with its own control, then prove that
      // refocusing the editor does not reopen it.
      if (!(await page.locator('#editorOpen').isVisible())) await page.locator('#roomControlsOpen').click();
      await page.locator('#editorOpen').click();
      await page.locator('#learningPanel').waitFor({ state: 'visible' });
      await page.locator('#learningClose').click();
      await page.locator('#learningPanel').waitFor({ state: 'hidden' });
      await source.focus();
      await settle();
      assert.equal(await page.locator('#learningPanel').isVisible(), false, 'Learning is offered once');
      const original = await source.inputValue();
      // Preserve the real sample (including screenshot rows 21–24), then make
      // both scroll axes unavoidable without building or saving this test file.
      const text = original + '\n' + Array.from({ length: 240 }, (_, i) => `; row ${i + 1}\t${'long source '.repeat(4)}`).join('\n') + '\n';
      await source.fill(text);
      await source.focus();
      await settle();
      assert.equal(await page.locator('#learningPanel').isVisible(), false, 'Editing does not reopen Learning');
      assert.equal(await source.inputValue(), text);
      const observations = [];
      const check = async label => {
        await settle();
        const metrics = await page.evaluate(() => {
          const root = document.getElementById('workbenchScreen'), workspace = document.getElementById('ideWorkspace');
          const bounds = node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height }; };
          const workspaceBounds = bounds(workspace), status = bounds(root.querySelector('.ide-statusbar'));
          return {
            compact: root.classList.contains('ide-compact'), full: document.body.classList.contains('ide-full-window'),
            workspace: workspaceBounds, status, overflow: getComputedStyle(workspace).overflowY,
            width: { viewport: innerWidth, root: root.clientWidth, rootScroll: root.scrollWidth },
            groups: ['primary', 'secondary'].flatMap(group => {
              const secondary = group === 'secondary', panel = document.getElementById(secondary ? 'ideSecondaryGroup' : 'idePrimaryGroup');
              if (panel.hidden) return [];
              const editor = document.getElementById(secondary ? 'ideSecondarySource' : 'source');
              const gutter = document.getElementById(secondary ? 'ideSecondaryLines' : 'ideLineNumbers');
              const pre = document.getElementById(secondary ? 'ideSecondaryHighlight' : 'ideHighlight');
              const transform = getComputedStyle(pre).transform, matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
              return [{ group, panel: bounds(panel), editor: bounds(editor), gutter: bounds(gutter),
                scrollTop: editor.scrollTop, scrollLeft: editor.scrollLeft, gutterTop: gutter.scrollTop,
                gutterMaximum: gutter.scrollHeight - gutter.clientHeight, height: editor.clientHeight, scrollHeight: editor.scrollHeight,
                font: getComputedStyle(editor).fontSize, lineHeight: getComputedStyle(editor).lineHeight,
                gutterLineHeight: getComputedStyle(gutter).lineHeight, mirrorLineHeight: getComputedStyle(pre).lineHeight,
                x: matrix.m41, y: matrix.m42 }];
            })
          };
        });
        assert.ok(['auto', 'scroll', 'hidden', 'clip'].includes(metrics.overflow), `${label}: workspace must contain gutter painting`);
        assert.ok(metrics.workspace.bottom <= metrics.status.top + 1, `${label}: workspace/status overlap ${JSON.stringify(metrics)}`);
        assert.ok(metrics.width.rootScroll <= metrics.width.root + 1, `${label}: outer horizontal overflow`);
        for (const group of metrics.groups) {
          assert.ok(group.height < group.scrollHeight, `${label}: source must have a bounded native scroll viewport`);
          assert.ok(group.editor.bottom <= group.panel.bottom + 1 && group.gutter.bottom <= group.panel.bottom + 1, `${label}: editor escaped its group`);
          assert.equal(group.lineHeight, group.gutterLineHeight);
          assert.equal(group.lineHeight, group.mirrorLineHeight);
          assert.ok(Math.abs(group.gutterTop - Math.min(group.scrollTop, group.gutterMaximum)) <= 1, `${label}: gutter drift`);
          assert.ok(Math.abs(group.x + group.scrollLeft) <= 1 && Math.abs(group.y + group.scrollTop) <= 1, `${label}: syntax scroll drift`);
        }
        observations.push({ label, ...metrics });
      };
      // Repeated transitions use the actual button and preserve the same editor.
      for (const cycle of [1, 2]) {
        await page.locator('#ideFullscreen').click();
        assert.equal(await page.locator('#ideFullscreen').getAttribute('aria-pressed'), 'true');
        await check(`expanded-${cycle}`);
        for (const [top, left] of [[480, 160], [1200, 260], [0, 0]]) {
          await source.evaluate((node, [y, x]) => { node.scrollTop = y; node.scrollLeft = x; }, [top, left]);
          await check(`scroll-${cycle}-${top}`);
        }
        await page.locator('#ideSplit').click();
        await page.locator('#ideSecondarySource').evaluate(node => { node.scrollTop = 600; node.scrollLeft = 200; });
        await check(`split-${cycle}`);
        // Output is allowed to need workspace scrolling at short heights. It
        // must stay inside the same contained workspace rather than cover status.
        await page.locator('#ideOutputToggle').click();
        await check(`output-${cycle}`);
        await page.locator('#ideWorkspace').evaluate(node => { node.scrollTop = node.scrollHeight; });
        await check(`workspace-bottom-${cycle}`);
        await page.locator('#ideOutputToggle').click();
        await page.locator('#ideSplit').click();
        // Long support panels occupy the same grid row in compact layouts.
        // Their own scrolling must expose bottom controls without painting over
        // status, and Output must actually return from every support tab.
        if (viewport.width < 900) {
          // The Game Boy guide is a project lesson chosen in Learning's one native select; its measurements use the actual #creationGuide scroll area.
          // Learning loads lazily, so Playwright waits for the real panel before selecting the real option.
          for (const [toggle, panel, scroller = panel, project] of [['learningToggle', 'learningPanel', 'learningGuidedPane'], ['learningToggle', 'creationGuide', 'creationGuide', 'Explore Game Boy source'], ['kiroToggle', 'kiroPanel'], ['foundryToggle', 'foundryPanel']]) {
            await page.locator('#ideOutputToggle').click();
            await page.locator(`#${toggle}`).click();
            if (toggle === 'learningToggle') {
              await page.locator('#learningPanel').waitFor({ state: 'visible' });
              const select = page.locator('#learningSelect');
              // The shelf holds the Game Boy, so the select lists only lessons for it.
              const values = await select.locator('option').evaluateAll(options => options.map(option => option.value));
              assert.ok(values.includes('project-draw') && values.includes('project-gameboy-source'), `${viewport.width}: Game Boy project lessons are listed`);
              assert.ok(!values.includes('project-remix') && !values.includes('nes-position'), `${viewport.width}: no other computer's lessons are listed`);
              if (project) {
                // Learning remembers a selected project, so only choose it when its guide is not already shown.
                if (!(await page.locator('#creationGuide').isVisible())) await select.selectOption({ label: `${project} · project` });
              } else if (await page.locator('#learningProjectView').isVisible()) {
                // Return to an ordinary lesson so its guided pane is the visible scroller.
                await select.selectOption(values.find(value => !value.startsWith('project-')));
              }
            }
            await page.locator(`#${panel}`).waitFor({ state: 'visible' });
            assert.equal(await page.locator('#ideWorkspace').isVisible(), false);
            assert.equal(await page.locator('#ideOutputToggle').getAttribute('aria-expanded'), 'false');
            const pane = page.locator(`#${panel}`), scrolling = page.locator(`#${scroller}`);
            // The Learning outer panel intentionally clips (overflow hidden); its visible .lw-pane child is the scroller.
            await scrolling.waitFor({ state: 'visible' });
            // Outer panels may clip (overflow hidden) and delegate scrolling to a nested element. Resolve the real
            // scroller from scoped candidates (explicit scroller, visible proposed pane, direct .ide-pane-body, outer
            // panel), taking the first with computed overflowY auto/scroll, preferring one that actually overflows.
            const resolved = await pane.evaluateHandle((outerNode, explicitId) => {
              const visible = node => !!node && node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
              const scrollable = node => ['auto', 'scroll'].includes(getComputedStyle(node).overflowY);
              const explicit = explicitId && explicitId !== outerNode.id ? document.getElementById(explicitId) : null;
              const proposed = [...outerNode.querySelectorAll('[id*="roposed" i], [class*="roposed" i]')].filter(visible);
              const bodies = [...outerNode.children].filter(node => node.classList.contains('ide-pane-body') && visible(node));
              const candidates = [explicit, ...proposed, ...bodies, outerNode].filter(node => node && visible(node) && scrollable(node));
              return candidates.find(node => node.scrollHeight > node.clientHeight + 1) || candidates[0] || null;
            }, scroller);
            const resolvedNode = resolved.asElement();
            assert.ok(resolvedNode, `${panel}: no visible element with overflowY auto/scroll to scroll`);
            await resolvedNode.evaluate(node => { node.scrollTop = node.scrollHeight; });
            await settle();
            const outer = await pane.evaluate(node => ({ bottom: node.getBoundingClientRect().bottom, statusTop: document.querySelector('.ide-statusbar').getBoundingClientRect().top }));
            assert.ok(outer.bottom <= outer.statusTop + 1, `${panel}: outer panel overlaps status ${JSON.stringify(outer)}`);
            const bounds = await resolvedNode.evaluate(node => {
              const rect = node.getBoundingClientRect(), status = document.querySelector('.ide-statusbar').getBoundingClientRect();
              return { bottom: rect.bottom, statusTop: status.top, overflow: getComputedStyle(node).overflowY, scrollTop: node.scrollTop, scrollHeight: node.scrollHeight, clientHeight: node.clientHeight };
            });
            assert.ok(['auto', 'scroll'].includes(bounds.overflow), `${panel}: resolved scroller overflowY ${bounds.overflow}`);
            assert.ok(bounds.bottom <= bounds.statusTop + 1, `${panel}: overlap ${JSON.stringify(bounds)}`);
            assert.ok(Math.abs(bounds.scrollTop - Math.max(0, bounds.scrollHeight - bounds.clientHeight)) <= 1, `${panel}: bottom is unreachable`);
            await page.screenshot({ path: path.join(output, `${viewport.width}x${viewport.height}-${cycle}-${panel}.png`) });
            await page.locator('#ideOutputToggle').click();
            assert.equal(await pane.isVisible(), false);
            assert.equal(await page.locator('#ideOutput').isVisible(), true);
            await check(`from-${panel}-${cycle}`);
            await page.locator('#ideOutputToggle').click();
          }
        }
        await page.locator('#ideRunToggle').click();
        await page.locator('#ideSyntaxToggle').click();
        await page.locator('#ideRunToggle').click();
        await check(`plain-text-${cycle}`);
        assert.equal(await source.inputValue(), text);
        await page.locator('#ideRunToggle').click();
        await page.locator('#ideSyntaxToggle').click();
        await page.locator('#ideRunToggle').click();
        await page.screenshot({ path: path.join(output, `${viewport.width}x${viewport.height}-${cycle}.png`) });
        await page.locator('#ideFullscreen').click();
        assert.equal(await page.locator('#ideFullscreen').getAttribute('aria-pressed'), 'false');
        assert.equal(await source.inputValue(), text);
      }
      assert.deepEqual(errors, []);
      results.push({ viewport, observations, passed: true, uncaughtErrors: errors });
      await context.close();
    }
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ browser: await browser.version(), mode: 'Real Chromium; intentional WebGL fallback; not physical-device acceptance', results }, null, 2) + '\n');
  } finally { await browser?.close(); server?.kill('SIGTERM'); }
})().catch(error => { console.error(error); process.exitCode = 1; });
