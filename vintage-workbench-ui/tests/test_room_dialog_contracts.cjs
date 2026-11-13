'use strict';
// Static markup and cascade contracts, not rendered-browser or screen-reader QA.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');

function runDialogContracts() {
  const read = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');
  const html = read('room.html');
  let checks = 0;
  const check = (condition, message) => { checks++; assert.ok(condition, message); };
  const attribute = (tag, name) => tag.match(new RegExp('\\b' + name + '="([^"]*)"'))?.[1];
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dialogs = [...html.matchAll(/(<dialog\b[^>]*>)([\s\S]*?)<\/dialog>/g)];
  check(dialogs.length >= 7, 'Check every current native Room dialog');
  for (const [, tag, content] of dialogs) {
    const id = attribute(tag, 'id');
    for (const name of ['aria-labelledby', 'aria-describedby']) {
      const references = attribute(tag, name)?.trim().split(/\s+/).filter(Boolean) || [];
      check(references.length > 0, `${id} has ${name}`);
      for (const reference of references) {
        const matches = [...html.matchAll(new RegExp('\\bid="' + escape(reference) + '"', 'g'))];
        check(matches.length === 1, `${id} ${name} references a unique ID: ${reference}`);
        const element = content.match(new RegExp('<([a-z][a-z0-9]*)\\b[^>]*\\bid="' + escape(reference) + '"[^>]*>([\\s\\S]*?)<\\/\\1>'));
        check(!!element, `${id} ${name} points inside that dialog`);
        // Descriptions such as the disk-discard reason are filled at open time.
        if (name === 'aria-labelledby') check(element[2].replace(/<[^>]+>/g, '').trim().length > 0,
          `${id} has a nonempty static dialog title`);
      }
    }
  }

  // Scope this cascade calculation to the simple selectors used for these
  // dialog width declarations. It deliberately does not simulate layout.
  const specificity = selector => [
    (selector.match(/#[\w-]+/g) || []).length,
    (selector.match(/\.[\w-]+/g) || []).length,
    (selector.replace(/[.#][\w-]+/g, '').match(/\b[a-z][\w-]*\b/g) || []).length,
  ];
  const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  const sheets = [...html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/g)].map(match => match[1]);
  const candidates = [];
  for (const sheet of sheets) {
    const css = read(sheet).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, selectors, declarations] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      for (const selector of selectors.split(',').map(value => value.trim())) {
        if (!['dialog', '.game-library', '.immersive-room dialog', '.immersive-room dialog.game-library'].includes(selector)) continue;
        for (const declaration of declarations.split(';')) {
          const [property, ...parts] = declaration.split(':');
          if (property.trim() !== 'max-width') continue;
          candidates.push({ selector, value: parts.join(':').trim(), specificity: specificity(selector) });
        }
      }
    }
  }
  let winner = null;
  for (const candidate of candidates) {
    if (!winner || compare(candidate.specificity, winner.specificity) >= 0) winner = candidate;
  }
  check(winner?.selector === '.immersive-room dialog.game-library',
    'The library-specific maximum width beats the generic immersive dialog cap');
  check(winner?.value === 'min(1040px,calc(100% - 28px))',
    'The library retains its intended desktop width and existing narrow-screen gutters');
  check(candidates.some(rule => rule.selector === '.immersive-room dialog' && rule.value === 'min(640px,calc(100% - 28px))'),
    'Other immersive dialogs keep their existing width cap');
  check(!winner?.value.includes('!important'), 'The library fix does not require an important override');
  // The shared light-dialog paragraph rule uses a dark green. Library
  // paragraphs must explicitly override it on both dark library surfaces.
  const declaration = (css, selector, property) => {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(match => match[1].trim() === selector);
    return rule?.[2].split(';').map(value => value.split(':')).find(parts => parts[0].trim() === property)?.slice(1).join(':').trim();
  };
  const libraryCSS = read('game-library.css');
  const paragraphColor = declaration(libraryCSS, '.game-library p', 'color');
  check(/^#[a-f\d]{6}$/i.test(paragraphColor || ''), 'Library paragraphs have an explicit readable text color');
  check(compare(specificity('.game-library p'), specificity('dialog p')) > 0,
    'Library paragraph color outranks the light-dialog paragraph rule');
  const luminance = hex => {
    const channels = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  const backgrounds = [declaration(libraryCSS, '.game-library', 'background')];
  if (sheets.includes('library-remix.css')) backgrounds.push(declaration(read('library-remix.css'), '.library-remix-start', 'background'));
  for (const background of backgrounds) {
    check(/^#[a-f\d]{6}$/i.test(background || ''), 'Library contrast test uses its declared opaque surface color');
    const light = luminance(paragraphColor), dark = luminance(background);
    const ratio = (Math.max(light, dark) + .05) / (Math.min(light, dark) + .05);
    check(ratio >= 4.5, `Library paragraph contrast is at least 4.5:1 against ${background} (actual ${ratio.toFixed(2)}:1)`);
  }
  return checks;
}

module.exports = runDialogContracts;
if (require.main === module) {
  console.log(`Room dialogs: ${runDialogContracts()} static contracts passed. No rendered-browser or screen-reader claim.`);
}
