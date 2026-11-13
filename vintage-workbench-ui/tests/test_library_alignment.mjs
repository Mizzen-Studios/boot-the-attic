/**
 * Source-contract regression checks for embedded Library alignment.
 * These check sizing/clearance declarations and generated SVG geometry, not
 * browser layout or rendered pixels. Run browser visual QA separately.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {getCartridgeArt, getCartridgeArtLarge} from '../src/game-library-art.mjs';
import {GAME_LIBRARY} from '../src/game-library-catalog.mjs';

const css = (await readFile(new URL('../src/game-library-panel.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
// Exact selector lookup, deliberately not a pretend CSS cascade/layout engine.
function declarations(selector) {
  const result = {};
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(',').map(s => s.trim()).includes(selector)) continue;
    for (const declaration of body.split(';')) {
      const colon = declaration.indexOf(':');
      if (colon >= 0) result[declaration.slice(0, colon).trim()] = declaration.slice(colon + 1).trim();
    }
  }
  return result;
}
const panel = '#gameLibraryPanel ';

test('embedded cartridge normal, hovered and selected states neutralize IDE button chrome', () => {
  for (const state of ['', ':hover:not(:disabled)', '[aria-pressed="true"]']) {
    const d = declarations(panel + '.cartridge-btn' + state);
    for (const [key, value] of Object.entries({width: '120px', height: '160px', padding: '0', margin: '0', border: '0', background: 'transparent', transform: 'none', 'box-sizing': 'border-box', 'min-height': '0', 'box-shadow': 'none'})) {
      assert.equal(d[key], value, `${state || 'normal'} ${key}`);
    }
  }
});

test('art fills the button without independent fixed-size overflow', () => {
  const d = declarations(panel + '.cartridge-btn .cartridge-art');
  assert.equal(d.display, 'block');
  assert.equal(d.width, '100%');
  assert.equal(d.height, '100%');
  assert.equal(declarations(panel + '.cartridge-slot').width, '120px');
});

test('selection stays inset and shelf padding leaves space for keyboard focus', () => {
  const selected = declarations(panel + '.cartridge-btn[aria-pressed="true"]::after');
  assert.equal(selected.inset, '0');
  assert.equal(selected['border-radius'], declarations(panel + '.cartridge-btn')['border-radius']);
  const focus = declarations(panel + '.cartridge-btn:focus-visible');
  const extent = parseFloat(focus.outline) + parseFloat(focus['outline-offset']);
  const padding = declarations(panel + '.library-shelf').padding.split(/\s+/).map(parseFloat);
  assert.ok(Number.isFinite(extent) && extent > 0);
  assert.ok(padding[0] >= extent, 'top clearance accommodates focus outline');
  assert.ok(padding[1] >= extent, 'inline clearance accommodates first/last focus outline');
});

test('search and disclosure have matching touch-target heights', () => {
  const search = declarations(panel + '#librarySearch');
  const summary = declarations(panel + '.gl-filters-disc > summary');
  assert.equal(search.height, '44px');
  assert.equal(search['min-height'], '44px');
  assert.equal(summary.height, search.height);
  assert.equal(search.margin, '0');
  assert.ok(parseFloat(declarations(panel + '.library-close')['min-height']) >= 44);
});

test('title/system captions share a stable baseline and title plates remain inside artwork', () => {
  const caption = declarations(panel + '.cartridge-slot-title');
  assert.equal(caption.width, '100%');
  assert.equal(caption['min-height'], '2.5em');
  assert.equal(caption['line-height'], '1.25');
  for (const selector of ['.cartridge-title-overlay', '.cartridge-hero-title-overlay']) {
    const d = declarations(panel + selector);
    assert.ok(parseFloat(d.top) > 2.5);
    assert.ok(parseFloat(d.left) >= 7 && d.left === d.right);
    assert.ok(parseFloat(d.top) + parseFloat(d.height) <= 22.5, 'title plate stays above illustration');
    assert.ok(parseFloat(d['border-radius']) > 0);
  }
  const plate = declarations(panel + '.cartridge-title-overlay');
  const text = declarations(panel + '.cartridge-title-overlay span');
  // Base Library CSS supplies a 1px border and 1.1 text line-height.
  const usableHeight = 160 * parseFloat(plate.height) / 100 - 2 * parseFloat(plate.padding) - 2;
  assert.ok(usableHeight >= 2 * parseFloat(text['font-size']) * 1.1, 'small title plate fits both clamped lines without clipping');
  assert.equal(declarations(panel + '.library-hero-art').margin, '0');
});

test('every cartridge size uses one rounded footer instead of square overpainting rectangles', () => {
  for (const id of [...GAME_LIBRARY.map(item => item.id), '__unknown__']) {
    for (const [render, width, height, edge] of [[getCartridgeArt, 120, 160, 2], [getCartridgeArtLarge, 180, 240, 3]]) {
      const svg = render(id);
      assert.ok(svg.includes(`viewBox="0 0 ${width} ${height}"`));
      const paths = [...svg.matchAll(/<path\b[^>]*\bfill="#1a1408"[^>]*>/g)];
      assert.equal(paths.length, 1, `${id} ${width}: one bottom contour`);
      const d = paths[0][0].match(/\bd="([^"]+)"/)[1];
      assert.equal(d, width === 120
        ? 'M2 132H118V146A12 12 0 0 1 106 158H14A12 12 0 0 1 2 146Z'
        : 'M3 196H177V221A16 16 0 0 1 161 237H19A16 16 0 0 1 3 221Z',
        'footer arcs match shell rect corner radii and bounds exactly');
      assert.match(d, /Z$/i, 'footer is closed');
      assert.ok(d.startsWith(`M${edge} `), 'footer starts at shell left edge');
      assert.ok(d.includes(`H${width - edge}`), 'footer matches shell right edge');
      assert.ok(d.includes(String(height - edge)), 'footer ends at shell bottom, not viewport bottom');
      for (const [, attrs] of svg.matchAll(/<rect\b([^>]*)>/g)) {
        const attr = name => attrs.match(new RegExp(`\\b${name}="([^"]+)"`))?.[1];
        if (attr('fill') !== '#1a1408') continue;
        assert.ok(!(Number(attr('width')) >= width - 2 * edge && Number(attr('y')) >= height * .8), 'no full-width rectangular footer overpaints corners');
      }
      assert.doesNotMatch(svg, /<(?:defs|clipPath)\b|\bid=/, 'shared shell does not introduce duplicate SVG IDs');
    }
  }
});
