'use strict';
// Layout contracts and actual workspace/controller behavior using DOM doubles.
// These checks do not render pixels. See test_mobile_editor_browser.cjs.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { ready, edit, flush } = require('./test_room_ui.cjs');
const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');

test('compact source and gutter share a bounded flex viewport, contained above status rows', () => {
  const modern = read('modern-workbench.css'), workspace = read('workspace-workbench.css'), clean = read('clean-workbench.css');
  assert.match(modern, /\.modern-workbench\.ide-compact>\.ide-workspace\{[^}]*grid-row:3;[^}]*overflow-x:hidden;overflow-y:auto;[^}]*\}/);
  assert.match(workspace, /\.modern-workbench\.ide-compact \.ide-editor-groups\{display:flex;flex-direction:column;min-height:180px\}/);
  assert.match(workspace, /\.ide-editor-group\{[^}]*flex:1;[^}]*min-width:0;[^}]*overflow:hidden\}/);
  assert.match(workspace, /\.ide-editor-stack\{[^}]*min-width:0;[^}]*overflow:hidden/);
  assert.match(modern, /\.modern-workbench\.ide-compact \.ide-statusbar\{[^}]*grid-row:4/);
  assert.match(modern, /\.modern-workbench\.ide-compact>#status\{[^}]*grid-row:5/);
  // Split panes keep their deliberate stacked native edit areas. Short windows
  // still have an outer scroll route rather than clipping controls or status.
  assert.match(clean, /ide-compact\.has-secondary \.ide-editor-groups\{display:flex;flex-direction:column;gap:8px;flex:none\}/);
  assert.match(clean, /ide-compact\.has-secondary \.ide-editor-stack\{height:240px/);
  assert.match(clean, /body\.immersive-room\.ide-full-window #workbenchScreen\{[^}]*height:100dvh!important;[^}]*overflow:auto!important\}/);
  assert.match(modern, /\.modern-workbench\.ide-compact>:is\(#kiroPanel,\.creation-guide\)\{[^}]*grid-row:3;[^}]*overflow:auto;/);
  for (const [file, pane] of [['learning-workbench.css', 'learning-panel'], ['sprite-foundry.css', 'foundry-panel']]) {
    assert.match(read(file), new RegExp(`\\.modern-workbench\\.ide-compact>\\.${pane}\\{[^}]*grid-row:3;[^}]*overflow:auto`));
  }
});

test('long source keeps gutter and syntax scrolling together across compact and split transitions', async () => {
  const e = await ready(false);
  const source = Array.from({ length: 240 }, (_, i) => `; row ${i + 1}\t${'long source '.repeat(4)}`).join('\n') + '\n';
  edit(e, source);
  for (const compact of [true, false, true]) {
    e.value(`modernWorkbench.setCompact(${compact})`);
    for (const split of [false, true, false]) {
      if (e.e.ideSecondaryGroup.hidden === split) e.e.ideSplit.click();
      for (const [editor, gutter, highlight] of [[e.e.source, e.e.ideLineNumbers, e.e.ideHighlight], ...split ? [[e.e.ideSecondarySource, e.e.ideSecondaryLines, e.e.ideSecondaryHighlight]] : []]) {
        assert.equal(editor.value, source);
        for (const [top, left] of [[0, 0], [480, 160], [1200, 260], [0, 0]]) {
          editor.scrollTop = top; editor.scrollLeft = left; editor.fire('scroll');
          assert.equal(gutter.scrollTop, top);
          assert.equal(highlight.style.transform, `translate(${-left || 0}px, ${-top || 0}px)`);
          assert.equal(gutter.textContent.split('\n').length, 241);
        }
      }
      e.e.ideSyntaxToggle.click();
      assert.equal(e.e.workbenchScreen.classList.contains('syntax-enabled'), false);
      assert.equal(e.e.source.value, source);
      e.e.ideSyntaxToggle.click();
      assert.equal(e.e.workbenchScreen.classList.contains('syntax-enabled'), true);
    }
  }
});

test('compact Output and support views remain mutually exclusive across repeated tab transitions', async () => {
  const e = await ready(false);
  e.value('modernWorkbench.setCompact(true)');
  const source = e.e.source.value;
  const supports = [['learningToggle', 'learningPanel'], ['creationToggle', 'creationGuide'], ['kiroToggle', 'kiroPanel'], ['foundryToggle', 'foundryPanel']];
  for (const [toggle, panel] of [...supports, ...supports]) {
    if (e.e.ideOutput.hidden) e.e.ideOutputToggle.click();
    e.e[toggle].click();
    // Learning loads lazily; wait for its actual open instead of assuming it is synchronous.
    await flush();
    assert.equal(e.e[panel].hidden, false, panel);
    assert.equal(e.e.ideOutputToggle.attrs['aria-expanded'], 'false', `Output is covered by ${panel}`);
    e.e.ideOutputToggle.click();
    await flush();
    assert.equal(e.e[panel].hidden, true, `Output dismisses ${panel}`);
    assert.equal(e.e.ideOutput.hidden, false);
    assert.equal(e.e.ideOutputToggle.attrs['aria-expanded'], 'true');
    assert.equal(e.e.source.value, source);
  }
});
