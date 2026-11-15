'use strict';
// Static markup and explicitly scoped cascade contracts, not rendered-browser
// layout or screen-reader QA. Library is an embedded section, not a dialog.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

function runDialogContracts({read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8')} = {}) {
  const html = read('room.html');
  let checks = 0;
  const check = (condition, message) => { checks++; assert.ok(condition, message); };
  const attribute = (tag, name) => tag.match(new RegExp('\\b' + name + '="([^"]*)"'))?.[1];
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dialogs = [...html.matchAll(/(<dialog\b[^>]*>)([\s\S]*?)<\/dialog>/g)];
  const dialogIDs = dialogs.map(([, tag]) => attribute(tag, 'id'));
  for (const id of ['atariDiscardDialog', 'atariSavedDialog', 'switchDialog', 'diskDialog', 'roomControlsDialog', 'ideFileDialog']) {
    check(dialogIDs.includes(id), `The ${id} native dialog remains covered`);
  }
  check(dialogIDs.every(Boolean) && new Set(dialogIDs).size === dialogs.length, 'Native dialog IDs are present and unique');
  function accessibleNameAndDescription(tag, content, staticDescription = false) {
    const id = attribute(tag, 'id');
    for (const name of ['aria-labelledby', 'aria-describedby']) {
      const references = attribute(tag, name)?.trim().split(/\s+/).filter(Boolean) || [];
      check(references.length > 0, `${id} has ${name}`);
      for (const reference of references) {
        const matches = [...html.matchAll(new RegExp('\\bid="' + escape(reference) + '"', 'g'))];
        check(matches.length === 1, `${id} ${name} references a unique ID: ${reference}`);
        const element = content.match(new RegExp('<([a-z][a-z0-9]*)\\b[^>]*\\bid="' + escape(reference) + '"[^>]*>([\\s\\S]*?)<\\/\\1>'));
        check(!!element, `${id} ${name} points inside that surface`);
        // Native disk-discard descriptions are filled at open time.
        if (name === 'aria-labelledby' || staticDescription) check(element[2].replace(/<[^>]+>/g, '').trim().length > 0,
          `${id} has nonempty static ${name} text`);
      }
    }
  }
  for (const [, tag, content] of dialogs) accessibleNameAndDescription(tag, content);

  // Find the complete nested section without ending at its first child section.
  const panelStart = /<section\b[^>]*\bid="gameLibraryPanel"[^>]*>/.exec(html);
  check(!!panelStart, 'Library is an embedded section');
  let depth = 1, panelEnd = null;
  const sectionTags = /<\/?section\b[^>]*>/g;
  sectionTags.lastIndex = panelStart.index + panelStart[0].length;
  for (let tag; (tag = sectionTags.exec(html));) {
    depth += tag[0].startsWith('</') ? -1 : 1;
    if (depth === 0) { panelEnd = tag.index; break; }
  }
  check(panelEnd !== null, 'Embedded Library section closes');
  const panelTag = panelStart[0], panelContent = html.slice(panelStart.index + panelTag.length, panelEnd);
  check(/\bhidden(?:\s|>)/.test(panelTag), 'Embedded Library is initially hidden');
  check(!/\b(?:open|aria-modal)(?:\s|=|>)/.test(panelTag) && attribute(panelTag, 'role') !== 'dialog',
    'Embedded Library does not acquire modal semantics');
  check(!dialogIDs.includes('gameLibraryPanel') && !dialogIDs.includes('gameLibraryDialog'), 'Library is not duplicated as a native dialog');
  accessibleNameAndDescription(panelTag, panelContent, true);
  const opener = html.match(/<button\b[^>]*\bid="libraryOpen"[^>]*>/)?.[0];
  check(attribute(opener || '', 'aria-controls') === 'gameLibraryPanel', 'Library opener controls the embedded panel');
  check(attribute(opener || '', 'aria-expanded') === 'false', 'Library opener starts collapsed');
  check(!attribute(opener || '', 'aria-haspopup'), 'Library opener does not announce a modal popup');

  const sheets = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/g)].map(match => match[1]);
  check(sheets.includes('game-library.css') && sheets.indexOf('game-library-panel.css') > sheets.indexOf('game-library.css'),
    'Embedded Library overrides load after the base Library styles');
  // Only inspect these simple, explicitly named selectors. This is not a CSS
  // engine: conditional media/container rules and layout are browser acceptance.
  function* unconditionalRules(css) {
    let cursor = 0;
    while (cursor < css.length) {
      const open = css.indexOf('{', cursor);
      if (open < 0) break;
      const selectors = css.slice(cursor, open).trim();
      let depth = 1, end = open + 1;
      for (; end < css.length && depth; end++) {
        if (css[end] === '{') depth++;
        else if (css[end] === '}') depth--;
      }
      if (!selectors.startsWith('@')) yield [selectors, css.slice(open + 1, end - 1)];
      cursor = end;
    }
  }
  const rules = [];
  for (const sheet of sheets) {
    const css = read(sheet).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [selectors, declarations] of unconditionalRules(css)) {
      for (const selector of selectors.split(',').map(value => value.trim())) {
        for (const declaration of declarations.split(';')) {
          const [property, ...parts] = declaration.split(':');
          if (!parts.length) continue;
          const raw = parts.join(':').trim();
          rules.push({selector, property: property.trim(), value: raw.replace(/\s*!important\s*$/, ''), important: /!important\s*$/.test(raw)});
        }
      }
    }
  }
  const specificity = selector => {
    const plain = selector.replace(/:not\(([^()]*)\)/g, '$1');
    return [(plain.match(/#[\w-]+/g) || []).length,
      (plain.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) || []).length,
      (plain.replace(/#[\w-]+|\.[\w-]+|\[[^\]]+\]|:[\w-]+/g, '').match(/\b[a-z][\w-]*\b/g) || []).length];
  };
  const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  function winner(selectors, property) {
    let best = null;
    for (const rule of rules) {
      if (!selectors.includes(rule.selector) || rule.property !== property) continue;
      if (!best || Number(rule.important) > Number(best.important) || rule.important === best.important && compare(specificity(rule.selector), specificity(best.selector)) >= 0) best = rule;
    }
    return best;
  }
  check(winner(['dialog', '.immersive-room dialog'], 'max-width')?.value === 'min(640px,calc(100% - 28px))',
    'Native immersive dialogs keep their bounded width');
  const panelSelectors = ['.game-library', '#gameLibraryPanel.game-library:not([hidden])'];
  for (const [property, value] of [['display', 'flex'], ['width', '100%'], ['max-width', 'none'], ['min-width', '0'], ['position', 'static']]) {
    const rule = winner(panelSelectors, property);
    check(rule?.selector === '#gameLibraryPanel.game-library:not([hidden])' && rule.value === value,
      `Embedded Library ${property} uses its grid-panel override, not modal sizing`);
  }
  check(winner(['.game-library', '#gameLibraryPanel[hidden]'], 'display')?.value === 'none',
    'The hidden Library remains absent from layout');
  const luminance = hex => {
    const channels = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  // Use grouped-selector declarations, later overrides and the actual embedded
  // surfaces. Do not accidentally measure the obsolete generic remix banner.
  for (const [label, textSelectors, surfaceSelectors] of [
    ['Library', ['.game-library p'], panelSelectors],
    ['Library remix', ['.game-library p', '.library-remix-start p', '.game-library .library-remix-start p'], ['.library-remix-start', '.game-library .library-remix-start']],
  ]) {
    const color = winner(textSelectors, 'color')?.value, background = winner(surfaceSelectors, 'background')?.value;
    check(/^#[a-f\d]{6}$/i.test(color || '') && /^#[a-f\d]{6}$/i.test(background || ''), `${label} contrast uses declared opaque colors`);
    const values = [luminance(color), luminance(background)], ratio = (Math.max(...values) + .05) / (Math.min(...values) + .05);
    check(ratio >= 4.5, `${label} paragraph contrast is at least 4.5:1 (actual ${ratio.toFixed(2)}:1)`);
  }
  return checks;
}

module.exports = runDialogContracts;
if (require.main === module) {
  console.log(`Room surfaces: ${runDialogContracts()} static contracts passed. No rendered-browser or screen-reader claim.`);
}
