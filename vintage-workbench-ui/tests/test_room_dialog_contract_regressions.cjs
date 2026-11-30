'use strict';
// Mutation checks for the static contract, not browser or assistive-tech tests.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const run = require('./test_room_dialog_contracts.cjs');
const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
const mutate = (name, change) => ({read: file => file === name ? change(read(file)) : read(file)});

test('current six native dialogs and embedded Library satisfy surface contracts', () => {
  assert.ok(run() >= 77);
});
for (const [name, change, failure] of [
  ['missing required native dialog', html => html.replace(/<dialog id="diskDialog"[\s\S]*?<\/dialog>/, ''), /diskDialog native dialog/],
  ['new native dialog without labels', html => html + '<dialog id="newDialog"></dialog>', /newDialog has aria-labelledby/],
  ['native reference outside its dialog', html => html.replace('aria-describedby="switchText"', 'aria-describedby="diskDescription"'), /switchDialog aria-describedby points inside/],
  ['duplicated referenced ID', html => html + '<span id="switchTitle">Duplicate</span>', /references a unique ID: switchTitle/],
  ['Library is no longer a labelled section', html => html.replace('<section id="gameLibraryPanel"', '<div id="gameLibraryPanel"'), /Library is an embedded section/],
  ['Library starts visible', html => {
    // Remove the boolean hidden attribute from the panel tag wherever it sits.
    const tag = /<section\b[^>]*\bid="gameLibraryPanel"[^>]*>/.exec(html)?.[0];
    assert.ok(tag, 'fixture: Library section tag exists');
    assert.match(tag, /\shidden(?=[\s=>/])/, 'fixture: Library section starts with hidden');
    const visible = tag.replace(/\shidden(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?(?=[\s>/])/, '');
    assert.notEqual(visible, tag, 'fixture: hidden attribute was removed');
    assert.doesNotMatch(visible, /\shidden(?=[\s=>/])/, 'fixture: no hidden attribute remains');
    return html.replace(tag, visible);
  }, /Library is initially hidden/],
  ['Library claims modal semantics', html => html.replace('<section id="gameLibraryPanel"', '<section role="dialog" id="gameLibraryPanel"'), /does not acquire modal semantics/],
  ['Library description outside its section', html => html.replace('aria-describedby="libraryDialogDesc"', 'aria-describedby="diskDescription"'), /gameLibraryPanel aria-describedby points inside/],
  ['Library opener announces a popup', html => html.replace('<button id="libraryOpen"', '<button aria-haspopup="dialog" id="libraryOpen"'), /does not announce a modal popup/],
  ['panel stylesheet is missing', html => html.replace('<link rel="stylesheet" href="/game-library-panel.css">', ''), /overrides load after/],
]) test('contract rejects ' + name, () => {
  assert.throws(() => run(mutate('room.html', change)), failure);
});

test('contract rejects modal width leaking into embedded panel', () => {
  assert.throws(() => run(mutate('game-library-panel.css', css => css.replace('max-width: none;', 'max-width: 640px;'))), /max-width uses its grid-panel override/);
});
test('contract rejects a hidden panel with visible display', () => {
  assert.throws(() => run(mutate('game-library-panel.css', css => css.replace('display: none !important;', 'display: flex !important;'))), /hidden Library remains absent/);
});
test('grouped Library paragraph selectors are measured, including later overrides', () => {
  assert.throws(() => run(mutate('game-library.css', css => css + '\n.game-library p, .game-library dd { color: #1c1a16; }')), /Library paragraph contrast/);
});
test('remix contrast measures the actual Library-specific surface', () => {
  assert.throws(() => run(mutate('game-library.css', css => css + '\n.game-library .library-remix-start { background: #e0f0e0; }')), /Library remix paragraph contrast/);
});
test('generic lower-specificity remix background cannot replace the Library surface', () => {
  assert.ok(run(mutate('library-remix.css', css => css + '\n.library-remix-start { background: #e0f0e0; }')) >= 77);
});
test('forced-colors overrides are excluded from default-palette static contrast', () => {
  assert.ok(run(mutate('game-library-panel.css', css => css + '\n@media (forced-colors: active) { #gameLibraryPanel.game-library:not([hidden]) { background: Canvas; color: CanvasText; } }')) >= 77);
});
