/**
 * game-library-art.mjs
 * Deterministic inline SVG cartridge illustrations for the Cartridge Club UI.
 * Each illustration is an original geometric motif keyed to actual catalog entries.
 * All SVGs are aria-hidden decorative elements; no external assets or network calls.
 *
 * SVG ID strategy: NO defs/IDs used anywhere. All gradients replaced with flat
 * shapes or CSS class-based styling. This prevents duplicate-ID collisions when
 * multiple cartridges appear in the same DOM.
 *
 * XML safety: all text content that could contain <, >, &, ", ' is XML-escaped
 * via xmlEsc() before embedding. Art strings do not embed catalog values.
 */

/** XML-escape a string for safe embedding in SVG text/attribute content. */
function xmlEsc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Shared cartridge shell SVG wrapper.
 * Uses NO defs, NO IDs, NO gradients — only flat shapes.
 * @param {string} systemLabel  Short system name for bottom bar (XML-escaped inside)
 * @param {string} colorTop     CSS color for top band
 * @param {string} bodyContent  Inner SVG elements (must be valid XML)
 */
function shell(systemLabel, colorTop, bodyContent) {
  const sys = xmlEsc(systemLabel);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 160" role="img" aria-hidden="true" focusable="false" class="cartridge-art">
  <!-- Shell body: cream/ivory flat -->
  <rect x="2" y="2" width="116" height="156" rx="12" ry="12" fill="#f0e8cc" stroke="#c8b888" stroke-width="1.5"/>
  <!-- Bevel highlight (top-left) -->
  <rect x="3" y="3" width="114" height="8" rx="10" fill="#faf4e0" opacity="0.7"/>
  <!-- Top colour band -->
  <rect x="2" y="2" width="116" height="34" rx="12" fill="${colorTop}"/>
  <rect x="2" y="22" width="116" height="14" fill="${colorTop}"/>
  <!-- Cover illustration area background -->
  <rect x="10" y="38" width="100" height="78" rx="3" fill="#181410"/>
  <!-- Body content (motif) -->
  ${bodyContent}
  <!-- Diagonal orange stripe accent bottom-right, flat -->
  <polygon points="88,132 116,104 116,112 96,132" fill="#e07820" opacity="0.6"/>
  <polygon points="100,138 116,122 116,130 108,138" fill="#e07820" opacity="0.5"/>
  <polygon points="112,144 116,140 116,148 116,148" fill="#e07820" opacity="0.4"/>
  <!-- System label bar -->
  <rect x="2" y="132" width="116" height="20" rx="0" fill="#1a1408"/>
  <rect x="2" y="148" width="116" height="8" rx="0" ry="0" fill="#1a1408"/>
  <!-- Rounded bottom corners for label bar -->
  <rect x="2" y="144" width="116" height="14" rx="12" fill="#1a1408"/>
  <!-- Bottom connector notch -->
  <rect x="30" y="150" width="60" height="8" rx="2" fill="#c0aa70"/>
  <rect x="38" y="151" width="8" height="6" fill="#8a7040"/>
  <rect x="54" y="151" width="8" height="6" fill="#8a7040"/>
  <rect x="70" y="151" width="8" height="6" fill="#8a7040"/>
  <!-- System label text -->
  <text x="60" y="147" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7.5" fill="#d4c070" letter-spacing="0.8">${sys}</text>
</svg>`;
}

/**
 * Larger shell for hero display (viewBox 0 0 180 240).
 * Same no-ID/no-defs approach.
 */
function shellLarge(systemLabel, colorTop, bodyContent) {
  const sys = xmlEsc(systemLabel);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 240" role="img" aria-hidden="true" focusable="false" class="cartridge-art cartridge-art-hero">
  <rect x="3" y="3" width="174" height="234" rx="16" ry="16" fill="#f0e8cc" stroke="#c8b888" stroke-width="2"/>
  <rect x="4" y="4" width="172" height="10" rx="14" fill="#faf4e0" opacity="0.7"/>
  <rect x="3" y="3" width="174" height="50" rx="16" fill="${colorTop}"/>
  <rect x="3" y="30" width="174" height="23" fill="${colorTop}"/>
  <rect x="14" y="58" width="152" height="118" rx="4" fill="#181410"/>
  ${bodyContent}
  <polygon points="130,196 174,152 174,164 142,196" fill="#e07820" opacity="0.6"/>
  <polygon points="148,204 174,178 174,190 160,204" fill="#e07820" opacity="0.5"/>
  <rect x="3" y="196" width="174" height="30" rx="0" fill="#1a1408"/>
  <rect x="3" y="218" width="174" height="22" rx="16" fill="#1a1408"/>
  <rect x="44" y="224" width="92" height="12" rx="3" fill="#c0aa70"/>
  <rect x="56" y="225" width="12" height="10" fill="#8a7040"/>
  <rect x="80" y="225" width="12" height="10" fill="#8a7040"/>
  <rect x="104" y="225" width="12" height="10" fill="#8a7040"/>
  <text x="90" y="216" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" fill="#d4c070" letter-spacing="1">${sys}</text>
</svg>`;
}

// ── Licensed game motifs ──────────────────────────────────────────────────

/** Game Boy – Unbricked: brick grid + ball + paddle (BREAKOUT, 33 bricks) */
export function artUnbricked() {
  // 11 columns × 3 rows = 33 bricks
  const brickColors = ['#c03020', '#c07020', '#c0b020'];
  const bricks = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 11; col++) {
      const x = 11 + col * 9;
      const y = 42 + row * 9;
      bricks.push(`<rect x="${x}" y="${y}" width="8" height="7" rx="1" fill="${brickColors[row]}"/>`);
    }
  }
  const content = bricks.join('') + `
  <rect x="34" y="104" width="34" height="5" rx="2.5" fill="#c0ccf0"/>
  <circle cx="58" cy="97" r="4" fill="#f0ecd0"/>
  <circle cx="58" cy="97" r="2" fill="#ffffff" opacity="0.8"/>`;
  return shell('GAME BOY', '#1a3080', content);
}

export function artUnbrickedLarge() {
  const brickColors = ['#c03020', '#c07020', '#c0b020'];
  const bricks = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 11; col++) {
      const x = 16 + col * 13;
      const y = 62 + row * 13;
      bricks.push(`<rect x="${x}" y="${y}" width="12" height="10" rx="1" fill="${brickColors[row]}"/>`);
    }
  }
  const content = bricks.join('') + `
  <rect x="50" y="156" width="52" height="8" rx="4" fill="#c0ccf0"/>
  <circle cx="88" cy="145" r="6" fill="#f0ecd0"/>
  <circle cx="88" cy="145" r="3" fill="#ffffff" opacity="0.8"/>`;
  return shellLarge('GAME BOY', '#1a3080', content);
}

/** DOS PC – Paddle Blocks: color tile grid + paddle + ball */
export function artDOSPaddleBlocks() {
  const hues = [0, 30, 60, 120, 200, 270];
  const blocks = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 14 + col * 23;
      const y = 42 + row * 15;
      const h = hues[(col + row * 2) % hues.length];
      blocks.push(`<rect x="${x}" y="${y}" width="21" height="13" rx="1" fill="hsl(${h},65%,42%)"/>`);
    }
  }
  const content = blocks.join('') + `
  <rect x="28" y="102" width="42" height="5" rx="2.5" fill="#30a8d8"/>
  <circle cx="52" cy="96" r="4" fill="#f0d840"/>
  <!-- CRT scanline hint -->
  <rect x="10" y="38" width="100" height="78" fill="url(#none)" opacity="0"/>
  <rect x="10" y="40" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="46" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="52" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="58" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="64" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="70" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="76" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="82" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="88" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="94" width="100" height="1" fill="#ffffff" opacity="0.03"/>
  <rect x="10" y="100" width="100" height="1" fill="#ffffff" opacity="0.03"/>`;
  return shell('DOS PC', '#102810', content);
}

export function artDOSPaddleBlocksLarge() {
  const hues = [0, 30, 60, 120, 200, 270];
  const blocks = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 18 + col * 34;
      const y = 62 + row * 22;
      const h = hues[(col + row * 2) % hues.length];
      blocks.push(`<rect x="${x}" y="${y}" width="32" height="20" rx="2" fill="hsl(${h},65%,42%)"/>`);
    }
  }
  const content = blocks.join('') + `
  <rect x="42" y="156" width="64" height="8" rx="4" fill="#30a8d8"/>
  <circle cx="80" cy="146" r="6" fill="#f0d840"/>`;
  return shellLarge('DOS PC', '#102810', content);
}

/** NES – SNEK: pixel snake on green field */
export function artNESSnek() {
  const segs = [[52,80],[44,80],[44,72],[44,64],[52,64],[60,64],[68,64],[68,72],[60,72]];
  const segEls = segs.map(([x,y]) =>
    `<rect x="${x}" y="${y}" width="8" height="8" rx="1" fill="#38b830"/>`
  ).join('');
  const content = `
  <!-- Field background -->
  <rect x="10" y="38" width="100" height="78" fill="#187010"/>
  <!-- Grass texture dots -->
  <circle cx="20" cy="48" r="1.5" fill="#208818" opacity="0.6"/>
  <circle cx="34" cy="52" r="1.5" fill="#208818" opacity="0.6"/>
  <circle cx="88" cy="45" r="1.5" fill="#208818" opacity="0.6"/>
  <circle cx="98" cy="58" r="1.5" fill="#208818" opacity="0.6"/>
  <circle cx="22" cy="100" r="1.5" fill="#208818" opacity="0.6"/>
  <circle cx="96" cy="102" r="1.5" fill="#208818" opacity="0.6"/>
  ${segEls}
  <!-- Head -->
  <rect x="60" y="80" width="8" height="8" rx="1" fill="#58e040"/>
  <rect x="62" y="82" width="2" height="2" fill="#0c1808"/>
  <rect x="64" y="82" width="2" height="2" fill="#0c1808"/>
  <!-- Food -->
  <rect x="84" y="88" width="6" height="6" rx="1" fill="#d83030"/>`;
  return shell('NES', '#780808', content);
}

export function artNESSsekLarge() {
  const segs = [[78,120],[66,120],[66,108],[66,96],[78,96],[90,96],[102,96],[102,108],[90,108]];
  const segEls = segs.map(([x,y]) =>
    `<rect x="${x}" y="${y}" width="12" height="12" rx="2" fill="#38b830"/>`
  ).join('');
  const content = `
  <rect x="14" y="58" width="152" height="118" fill="#187010"/>
  <circle cx="30" cy="72" r="2" fill="#208818" opacity="0.6"/>
  <circle cx="50" cy="78" r="2" fill="#208818" opacity="0.6"/>
  <circle cx="140" cy="68" r="2" fill="#208818" opacity="0.6"/>
  <circle cx="152" cy="90" r="2" fill="#208818" opacity="0.6"/>
  ${segEls}
  <rect x="90" y="120" width="12" height="12" rx="2" fill="#58e040"/>
  <rect x="93" y="123" width="3" height="3" fill="#0c1808"/>
  <rect x="97" y="123" width="3" height="3" fill="#0c1808"/>
  <rect x="128" y="134" width="10" height="10" rx="2" fill="#d83030"/>`;
  return shellLarge('NES', '#780808', content);
}

/** Atari 800 – Olympic Hockey: rink + skater figure */
export function artAtariHockey() {
  const content = `
  <rect x="12" y="40" width="96" height="74" rx="10" fill="#0a1828"/>
  <!-- Rink outline -->
  <rect x="14" y="42" width="92" height="70" rx="10" fill="none" stroke="#6090c0" stroke-width="1.5" opacity="0.7"/>
  <!-- Center line + circle -->
  <line x1="60" y1="42" x2="60" y2="112" stroke="#6090c0" stroke-width="0.8" opacity="0.4"/>
  <circle cx="60" cy="77" r="10" fill="none" stroke="#6090c0" stroke-width="0.8" opacity="0.4"/>
  <!-- Goal creases -->
  <rect x="18" y="67" width="10" height="20" rx="2" fill="none" stroke="#e07028" stroke-width="1.2" opacity="0.8"/>
  <rect x="92" y="67" width="10" height="20" rx="2" fill="none" stroke="#e07028" stroke-width="1.2" opacity="0.8"/>
  <!-- Skater -->
  <circle cx="48" cy="68" r="4" fill="#1840c8"/>
  <line x1="48" y1="72" x2="48" y2="84" stroke="#1840c8" stroke-width="2.5"/>
  <line x1="42" y1="77" x2="54" y2="77" stroke="#1840c8" stroke-width="2"/>
  <line x1="48" y1="84" x2="42" y2="92" stroke="#1840c8" stroke-width="2"/>
  <line x1="48" y1="84" x2="54" y2="92" stroke="#1840c8" stroke-width="2"/>
  <!-- Puck -->
  <ellipse cx="62" cy="79" rx="3" ry="2" fill="#202020"/>`;
  return shell('ATARI 800', '#902800', content);
}

export function artAtariHockeyLarge() {
  const content = `
  <rect x="14" y="58" width="152" height="118" fill="#0a1828"/>
  <rect x="16" y="60" width="148" height="114" rx="14" fill="none" stroke="#6090c0" stroke-width="2" opacity="0.7"/>
  <line x1="90" y1="60" x2="90" y2="174" stroke="#6090c0" stroke-width="1" opacity="0.4"/>
  <circle cx="90" cy="117" r="16" fill="none" stroke="#6090c0" stroke-width="1" opacity="0.4"/>
  <rect x="20" y="97" width="16" height="30" rx="3" fill="none" stroke="#e07028" stroke-width="1.5" opacity="0.8"/>
  <rect x="144" y="97" width="16" height="30" rx="3" fill="none" stroke="#e07028" stroke-width="1.5" opacity="0.8"/>
  <circle cx="72" cy="100" r="6" fill="#1840c8"/>
  <line x1="72" y1="106" x2="72" y2="126" stroke="#1840c8" stroke-width="3.5"/>
  <line x1="62" y1="116" x2="82" y2="116" stroke="#1840c8" stroke-width="3"/>
  <line x1="72" y1="126" x2="62" y2="140" stroke="#1840c8" stroke-width="3"/>
  <line x1="72" y1="126" x2="82" y2="140" stroke="#1840c8" stroke-width="3"/>
  <ellipse cx="94" cy="119" rx="5" ry="3" fill="#202020"/>`;
  return shellLarge('ATARI 800', '#902800', content);
}

/** Atari 2600 – 2048: tile grid with values */
export function artAtari2048() {
  const tiles = [
    ['2','#b89050'],['4','#b87830'],['8','#c06020'],['16','#b02818'],
    ['32','#981838'],['64','#782080'],['128','#2850b8'],['256','#204890'],
  ];
  const rows = [];
  tiles.forEach(([num, color], i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 13 + col * 24;
    const y = 40 + row * 24;
    const fs = num.length >= 3 ? 6 : 7;
    rows.push(`<rect x="${x}" y="${y}" width="22" height="22" rx="3" fill="${color}"/>`);
    rows.push(`<text x="${x+11}" y="${y+15}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="${fs}" font-weight="bold" fill="#f8f0d0">${xmlEsc(num)}</text>`);
  });
  return shell('ATARI 2600', '#404890', rows.join(''));
}

export function artAtari2048Large() {
  const tiles = [
    ['2','#b89050'],['4','#b87830'],['8','#c06020'],['16','#b02818'],
    ['32','#981838'],['64','#782080'],['128','#2850b8'],['256','#204890'],
  ];
  const rows = [];
  tiles.forEach(([num, color], i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const x = 18 + col * 36;
    const y = 62 + row * 36;
    const fs = num.length >= 3 ? 9 : 11;
    rows.push(`<rect x="${x}" y="${y}" width="34" height="34" rx="4" fill="${color}"/>`);
    rows.push(`<text x="${x+17}" y="${y+22}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="${fs}" font-weight="bold" fill="#f8f0d0">${xmlEsc(num)}</text>`);
  });
  return shellLarge('ATARI 2600', '#404890', rows.join(''));
}

/** ZX Spectrum – Futoshiki: number grid with inequality arrows.
 *  NOTE: All text values XML-escaped; inequality operators use &lt; and > */
export function artSpectrumFutoshiki() {
  const nums = [[1,3,2,4],[4,1,3,2],[2,4,1,3],[3,2,4,1]];
  const inkColors = ['#d82020','#2020d8','#20b820','#c0a000'];
  const cells = [];
  nums.forEach((row, ri) => {
    row.forEach((n, ci) => {
      const x = 16 + ci * 23;
      const y = 42 + ri * 18;
      cells.push(`<rect x="${x}" y="${y}" width="18" height="14" fill="#080808" stroke="${inkColors[ri]}" stroke-width="0.8"/>`);
      cells.push(`<text x="${x+9}" y="${y+11}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9" fill="${inkColors[ri]}">${xmlEsc(String(n))}</text>`);
    });
  });
  // Inequality signs — use &gt; and < (XML entities)
  // Between columns in row 0: 1<3 (so >) , 3>2 (so <), 2<4 (so >)
  // Using xmlEsc on the sign characters:
  const signs = [
    [29,51,'>'],[52,51,'<'],[75,51,'>'],
    [29,69,'<'],[52,69,'>'],[75,69,'<'],
  ];
  signs.forEach(([x,y,s]) => {
    // Escape inequality characters before embedding as SVG text.
    cells.push(`<text x="${x}" y="${y}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7" fill="#909090" opacity="0.8">${xmlEsc(s)}</text>`);
  });
  return shell('ZX SPECTRUM', '#0c180c', cells.join(''));
}

export function artSpectrumFutoshikiLarge() {
  const nums = [[1,3,2,4],[4,1,3,2],[2,4,1,3],[3,2,4,1]];
  const inkColors = ['#d82020','#2020d8','#20b820','#c0a000'];
  const cells = [];
  nums.forEach((row, ri) => {
    row.forEach((n, ci) => {
      const x = 20 + ci * 34;
      const y = 62 + ri * 28;
      cells.push(`<rect x="${x}" y="${y}" width="28" height="22" fill="#080808" stroke="${inkColors[ri]}" stroke-width="1"/>`);
      cells.push(`<text x="${x+14}" y="${y+17}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="13" fill="${inkColors[ri]}">${xmlEsc(String(n))}</text>`);
    });
  });
  const signs = [
    [42,78,'>'],[76,78,'<'],[110,78,'>'],
    [42,106,'<'],[76,106,'>'],[110,106,'<'],
  ];
  signs.forEach(([x,y,s]) => {
    cells.push(`<text x="${x}" y="${y}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="10" fill="#909090" opacity="0.8">${xmlEsc(s)}</text>`);
  });
  return shellLarge('ZX SPECTRUM', '#0c180c', cells.join(''));
}

/** C64 – Wild Snake Boa: wavy snake segments */
export function artC64WildSnake() {
  const segs = [
    [18,62],[26,54],[34,54],[42,62],[50,70],[58,70],
    [66,62],[74,54],[82,54],[90,62],[90,72],[82,80],[74,80]
  ];
  const path = segs.map(([x,y], i) => (i === 0 ? `M${x},${y}` : `L${x},${y}`)).join(' ');
  const content = `
  <path d="${path}" fill="none" stroke="#30c030" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${path}" fill="none" stroke="#186018" stroke-width="8" stroke-dasharray="5 5" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>
  <circle cx="74" cy="80" r="6" fill="#50e050"/>
  <circle cx="72" cy="78" r="1.5" fill="#0c1808"/>
  <circle cx="76" cy="78" r="1.5" fill="#0c1808"/>
  <line x1="74" y1="86" x2="71" y2="90" stroke="#c01818" stroke-width="1.5"/>
  <line x1="74" y1="86" x2="77" y2="90" stroke="#c01818" stroke-width="1.5"/>
  <circle cx="28" cy="92" r="5" fill="#c03030"/>
  <line x1="28" y1="87" x2="28" y2="84" stroke="#184008" stroke-width="1.5"/>`;
  return shell('C64', '#501890', content);
}

export function artC64WildSnakeLarge() {
  const segs = [
    [26,96],[40,80],[54,80],[68,96],[82,112],[96,112],
    [110,96],[124,80],[138,80],[152,96],[152,116],[138,130],[124,130]
  ];
  const path = segs.map(([x,y], i) => (i === 0 ? `M${x},${y}` : `L${x},${y}`)).join(' ');
  const content = `
  <path d="${path}" fill="none" stroke="#30c030" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${path}" fill="none" stroke="#186018" stroke-width="12" stroke-dasharray="8 8" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>
  <circle cx="124" cy="130" r="10" fill="#50e050"/>
  <circle cx="120" cy="126" r="2.5" fill="#0c1808"/>
  <circle cx="128" cy="126" r="2.5" fill="#0c1808"/>
  <line x1="124" y1="140" x2="118" y2="148" stroke="#c01818" stroke-width="2"/>
  <line x1="124" y1="140" x2="130" y2="148" stroke="#c01818" stroke-width="2"/>
  <circle cx="42" cy="148" r="8" fill="#c03030"/>`;
  return shellLarge('C64', '#501890', content);
}

// ── Original example motifs ───────────────────────────────────────────────

/** Ghost Garden (Game Boy example) */
export function artGhostGarden() {
  const tiles = [];
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 3; row++) {
      const x = 12 + col * 20;
      const y = 78 + row * 8;
      const dark = (col + row) % 2 === 0;
      tiles.push(`<rect x="${x}" y="${y}" width="20" height="8" fill="${dark ? '#202818' : '#283020'}"/>`);
    }
  }
  const content = tiles.join('') + `
  <path d="M44,46 Q44,38 54,38 Q64,38 64,46 L64,66 Q62,62 60,66 Q58,62 56,66 Q54,62 52,66 Q50,62 48,66 Q46,62 44,66 Z" fill="#d0d0f0" opacity="0.9"/>
  <circle cx="51" cy="48" r="3" fill="#181828"/>
  <circle cx="57" cy="48" r="3" fill="#181828"/>
  <circle cx="52" cy="47" r="1" fill="#ffffff"/>
  <circle cx="58" cy="47" r="1" fill="#ffffff"/>`;
  return shell('GAME BOY', '#284048', content);
}

export function artGhostGardenLarge() {
  const tiles = [];
  for (let col = 0; col < 5; col++) {
    for (let row = 0; row < 4; row++) {
      const x = 16 + col * 30;
      const y = 128 + row * 12;
      const dark = (col + row) % 2 === 0;
      tiles.push(`<rect x="${x}" y="${y}" width="30" height="12" fill="${dark ? '#202818' : '#283020'}"/>`);
    }
  }
  const content = tiles.join('') + `
  <path d="M68,68 Q68,54 84,54 Q100,54 100,68 L100,98 Q97,92 94,98 Q91,92 88,98 Q85,92 82,98 Q79,92 76,98 Q73,92 70,98 Q68,92 68,98 Z" fill="#d0d0f0" opacity="0.9"/>
  <circle cx="78" cy="72" r="5" fill="#181828"/>
  <circle cx="90" cy="72" r="5" fill="#181828"/>
  <circle cx="80" cy="70" r="2" fill="#ffffff"/>
  <circle cx="92" cy="70" r="2" fill="#ffffff"/>`;
  return shellLarge('GAME BOY', '#284048', content);
}

/** Lantern Patrol (NES example) */
export function artLanternPatrol() {
  const content = `
  <rect x="10" y="38" width="100" height="78" fill="#06061a"/>
  <circle cx="60" cy="76" r="28" fill="#c88010" opacity="0.08"/>
  <circle cx="60" cy="76" r="18" fill="#c88010" opacity="0.14"/>
  <circle cx="60" cy="76" r="10" fill="#c88010" opacity="0.22"/>
  <rect x="54" y="68" width="12" height="16" rx="2" fill="#c07818"/>
  <rect x="56" y="70" width="8" height="12" rx="1" fill="#f8d870" opacity="0.9"/>
  <rect x="58" y="64" width="4" height="6" rx="1" fill="#906010"/>
  <circle cx="60" cy="64" r="2.5" fill="#f0b828"/>
  <ellipse cx="60" cy="90" rx="8" ry="2.5" fill="#000018" opacity="0.5"/>`;
  return shell('NES', '#380620', content);
}

export function artLanternPatrolLarge() {
  const content = `
  <rect x="14" y="58" width="152" height="118" fill="#06061a"/>
  <circle cx="90" cy="117" r="44" fill="#c88010" opacity="0.08"/>
  <circle cx="90" cy="117" r="28" fill="#c88010" opacity="0.14"/>
  <circle cx="90" cy="117" r="16" fill="#c88010" opacity="0.22"/>
  <rect x="82" y="103" width="18" height="24" rx="3" fill="#c07818"/>
  <rect x="85" y="106" width="12" height="18" rx="2" fill="#f8d870" opacity="0.9"/>
  <rect x="88" y="96" width="6" height="9" rx="1" fill="#906010"/>
  <circle cx="91" cy="96" r="4" fill="#f0b828"/>
  <ellipse cx="90" cy="134" rx="12" ry="4" fill="#000018" opacity="0.5"/>`;
  return shellLarge('NES', '#380620', content);
}

/** Firefly Field (C64 example) */
export function artFireflyField() {
  const grass = [];
  for (let i = 0; i < 8; i++) {
    const x = 14 + i * 11;
    grass.push(`<rect x="${x}" y="${95 + (i % 3) * 2}" width="2" height="${10 + (i % 3) * 4}" rx="1" fill="#186028" opacity="0.8"/>`);
    grass.push(`<rect x="${x+5}" y="${92 + (i % 2) * 3}" width="2" height="${8 + (i % 2) * 6}" rx="1" fill="#206830" opacity="0.7"/>`);
  }
  const content = grass.join('') + `
  <circle cx="58" cy="66" r="12" fill="#a8e030" opacity="0.12"/>
  <circle cx="58" cy="66" r="7" fill="#a8e030" opacity="0.25"/>
  <ellipse cx="58" cy="66" rx="4" ry="6" fill="#283010"/>
  <ellipse cx="58" cy="64" rx="3" ry="3" fill="#405018"/>
  <ellipse cx="58" cy="70" rx="3" ry="2" fill="#c0e030" opacity="0.9"/>
  <ellipse cx="50" cy="64" rx="6" ry="3" fill="#90d820" opacity="0.35"/>
  <ellipse cx="66" cy="64" rx="6" ry="3" fill="#90d820" opacity="0.35"/>`;
  return shell('C64', '#101e08', content);
}

export function artFireflyFieldLarge() {
  const grass = [];
  for (let i = 0; i < 10; i++) {
    const x = 18 + i * 14;
    grass.push(`<rect x="${x}" y="${145 + (i % 3) * 3}" width="3" height="${15 + (i % 3) * 6}" rx="1" fill="#186028" opacity="0.8"/>`);
    grass.push(`<rect x="${x+6}" y="${140 + (i % 2) * 4}" width="3" height="${12 + (i % 2) * 8}" rx="1" fill="#206830" opacity="0.7"/>`);
  }
  const content = grass.join('') + `
  <circle cx="90" cy="100" r="20" fill="#a8e030" opacity="0.12"/>
  <circle cx="90" cy="100" r="12" fill="#a8e030" opacity="0.25"/>
  <ellipse cx="90" cy="100" rx="6" ry="10" fill="#283010"/>
  <ellipse cx="90" cy="96" rx="5" ry="5" fill="#405018"/>
  <ellipse cx="90" cy="108" rx="5" ry="3" fill="#c0e030" opacity="0.9"/>
  <ellipse cx="76" cy="97" rx="10" ry="5" fill="#90d820" opacity="0.35"/>
  <ellipse cx="104" cy="97" rx="10" ry="5" fill="#90d820" opacity="0.35"/>`;
  return shellLarge('C64', '#101e08', content);
}

/** Beacon Pond (Atari 800 example) */
export function artBeaconPond() {
  const content = `
  <rect x="10" y="38" width="100" height="78" fill="#061428"/>
  <rect x="10" y="82" width="100" height="34" fill="#082040"/>
  <ellipse cx="60" cy="90" rx="8" ry="2.5" fill="#2060a8" opacity="0.5"/>
  <ellipse cx="60" cy="97" rx="13" ry="4" fill="#1848a0" opacity="0.4"/>
  <ellipse cx="60" cy="104" rx="18" ry="5" fill="#1038a0" opacity="0.3"/>
  <rect x="56" y="52" width="8" height="30" fill="#606870"/>
  <polygon points="60,36 50,54 70,54" fill="#484e58"/>
  <circle cx="60" cy="48" r="6" fill="#f8e840" opacity="0.95"/>
  <circle cx="60" cy="48" r="4" fill="#ffffff"/>
  <line x1="60" y1="42" x2="60" y2="38" stroke="#f8e840" stroke-width="2" opacity="0.6"/>
  <line x1="66" y1="44" x2="70" y2="40" stroke="#f8e840" stroke-width="1.5" opacity="0.5"/>
  <line x1="54" y1="44" x2="50" y2="40" stroke="#f8e840" stroke-width="1.5" opacity="0.5"/>`;
  return shell('ATARI 800', '#002848', content);
}

export function artBeaconPondLarge() {
  const content = `
  <rect x="14" y="58" width="152" height="118" fill="#061428"/>
  <rect x="14" y="128" width="152" height="48" fill="#082040"/>
  <ellipse cx="90" cy="138" rx="12" ry="4" fill="#2060a8" opacity="0.5"/>
  <ellipse cx="90" cy="148" rx="20" ry="6" fill="#1848a0" opacity="0.4"/>
  <ellipse cx="90" cy="158" rx="28" ry="8" fill="#1038a0" opacity="0.3"/>
  <rect x="84" y="78" width="12" height="50" fill="#606870"/>
  <polygon points="90,58 72,80 108,80" fill="#484e58"/>
  <circle cx="90" cy="72" r="10" fill="#f8e840" opacity="0.95"/>
  <circle cx="90" cy="72" r="6" fill="#ffffff"/>
  <line x1="90" y1="62" x2="90" y2="56" stroke="#f8e840" stroke-width="3" opacity="0.6"/>
  <line x1="100" y1="66" x2="106" y2="60" stroke="#f8e840" stroke-width="2" opacity="0.5"/>
  <line x1="80" y1="66" x2="74" y2="60" stroke="#f8e840" stroke-width="2" opacity="0.5"/>`;
  return shellLarge('ATARI 800', '#002848', content);
}

/** Signal Garden (Atari 2600 example) */
export function artSignalGarden() {
  const bars = [];
  for (let i = 0; i < 9; i++) {
    const y = 40 + i * 8;
    const g = 18 + i * 7;
    bars.push(`<rect x="10" y="${y}" width="100" height="6" fill="rgb(0,${g},${Math.round(g*0.3)})" opacity="0.75"/>`);
  }
  const content = bars.join('') + `
  <rect x="52" y="62" width="16" height="20" rx="3" fill="#c08018"/>
  <rect x="55" y="65" width="10" height="14" rx="2" fill="#f8d060" opacity="0.9"/>
  <rect x="57" y="57" width="6" height="7" rx="1" fill="#906010"/>
  <circle cx="60" cy="59" r="3" fill="#f0b020"/>`;
  return shell('ATARI 2600', '#001a1a', content);
}

export function artSignalGardenLarge() {
  const bars = [];
  for (let i = 0; i < 10; i++) {
    const y = 60 + i * 11;
    const g = 18 + i * 7;
    bars.push(`<rect x="14" y="${y}" width="152" height="9" fill="rgb(0,${g},${Math.round(g*0.3)})" opacity="0.75"/>`);
  }
  const content = bars.join('') + `
  <rect x="80" y="96" width="22" height="30" rx="4" fill="#c08018"/>
  <rect x="84" y="100" width="14" height="22" rx="3" fill="#f8d060" opacity="0.9"/>
  <rect x="86" y="88" width="8" height="10" rx="2" fill="#906010"/>
  <circle cx="90" cy="89" r="5" fill="#f0b020"/>`;
  return shellLarge('ATARI 2600', '#001a1a', content);
}

/** Spectrum Lights (ZX Spectrum example) */
export function artSpectrumLights() {
  const content = `
  <rect x="10" y="38" width="100" height="78" fill="#000000"/>
  ${Array.from({length:5},(_,i)=>Array.from({length:4},(_,j)=>
    `<rect x="${12+i*20}" y="${40+j*18}" width="18" height="16" fill="none" stroke="#222" stroke-width="0.5"/>`
  ).join('')).join('')}
  <rect x="38" y="54" width="34" height="30" fill="#d8d800"/>
  <rect x="10" y="38" width="4" height="78" fill="#d8d800" opacity="0.6"/>
  <rect x="106" y="38" width="4" height="78" fill="#d8d800" opacity="0.6"/>
  <rect x="14" y="38" width="92" height="2" fill="#c82020"/>
  <rect x="14" y="40" width="92" height="2" fill="#d8d800"/>
  <rect x="14" y="42" width="92" height="2" fill="#20c820"/>`;
  return shell('ZX SPECTRUM', '#141414', content);
}

export function artSpectrumLightsLarge() {
  const content = `
  <rect x="14" y="58" width="152" height="118" fill="#000000"/>
  ${Array.from({length:5},(_,i)=>Array.from({length:4},(_,j)=>
    `<rect x="${18+i*30}" y="${62+j*28}" width="28" height="26" fill="none" stroke="#222" stroke-width="0.5"/>`
  ).join('')).join('')}
  <rect x="58" y="84" width="52" height="46" fill="#d8d800"/>
  <rect x="14" y="58" width="6" height="118" fill="#d8d800" opacity="0.6"/>
  <rect x="160" y="58" width="6" height="118" fill="#d8d800" opacity="0.6"/>
  <rect x="20" y="58" width="142" height="3" fill="#c82020"/>
  <rect x="20" y="61" width="142" height="3" fill="#d8d800"/>
  <rect x="20" y="64" width="142" height="3" fill="#20c820"/>`;
  return shellLarge('ZX SPECTRUM', '#141414', content);
}

/** DOS Keyproof (DOS example) */
export function artDOSKeyproof() {
  const keys = [];
  const row1 = ['Q','W','E','R','T','Y','U','I','O','P'];
  const row2 = ['A','S','D','F','G','H','J','K','L'];
  row1.forEach((k, i) => {
    const x = 11 + i * 10;
    keys.push(`<rect x="${x}" y="82" width="9" height="8" rx="1" fill="#283848" stroke="#405060" stroke-width="0.5"/>`);
    keys.push(`<text x="${x+4.5}" y="${89}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="4.5" fill="#b0c8d8">${xmlEsc(k)}</text>`);
  });
  row2.forEach((k, i) => {
    const x = 15 + i * 10;
    keys.push(`<rect x="${x}" y="92" width="9" height="8" rx="1" fill="#283848" stroke="#405060" stroke-width="0.5"/>`);
    keys.push(`<text x="${x+4.5}" y="${99}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="4.5" fill="#b0c8d8">${xmlEsc(k)}</text>`);
  });
  const content = `
  <rect x="10" y="38" width="100" height="78" fill="#080e14"/>
  <rect x="12" y="40" width="96" height="38" rx="2" fill="#08100a" stroke="#385048" stroke-width="0.8"/>
  <text x="16" y="52" font-family="ui-monospace,monospace" font-size="5.5" fill="#28e050">KEYPROOF&gt;</text>
  <text x="16" y="60" font-family="ui-monospace,monospace" font-size="5.5" fill="#28e050">KEY=41 A</text>
  <text x="16" y="68" font-family="ui-monospace,monospace" font-size="5.5" fill="#28e050">KEY=42 B_</text>
  ${keys.join('')}`;
  return shell('DOS PC', '#080e08', content);
}

export function artDOSKeyproofLarge() {
  const keys = [];
  const row1 = ['Q','W','E','R','T','Y','U','I','O'];
  const row2 = ['A','S','D','F','G','H','J','K','L'];
  row1.forEach((k, i) => {
    const x = 16 + i * 16;
    keys.push(`<rect x="${x}" y="128" width="14" height="12" rx="1" fill="#283848" stroke="#405060" stroke-width="0.8"/>`);
    keys.push(`<text x="${x+7}" y="${138}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7" fill="#b0c8d8">${xmlEsc(k)}</text>`);
  });
  row2.forEach((k, i) => {
    const x = 20 + i * 16;
    keys.push(`<rect x="${x}" y="142" width="14" height="12" rx="1" fill="#283848" stroke="#405060" stroke-width="0.8"/>`);
    keys.push(`<text x="${x+7}" y="${152}" text-anchor="middle" font-family="ui-monospace,monospace" font-size="7" fill="#b0c8d8">${xmlEsc(k)}</text>`);
  });
  const content = `
  <rect x="14" y="58" width="152" height="118" fill="#080e14"/>
  <rect x="18" y="62" width="144" height="58" rx="3" fill="#08100a" stroke="#385048" stroke-width="1"/>
  <text x="24" y="78" font-family="ui-monospace,monospace" font-size="8" fill="#28e050">KEYPROOF></text>
  <text x="24" y="90" font-family="ui-monospace,monospace" font-size="8" fill="#28e050">KEY=41 A</text>
  <text x="24" y="102" font-family="ui-monospace,monospace" font-size="8" fill="#28e050">KEY=42 B_</text>
  ${keys.join('')}`;
  return shellLarge('DOS PC', '#080e08', content);
}

// ── Signal Quest variants ─────────────────────────────────────────────────

function signalQuestMotif(playerColor) {
  // 10×9 tile map (each tile = 10×8 px, fits in 100×72 cover area at x=10,y=38)
  const map = [
    '##########',
    '#P..S....#',
    '#.####.#.#',
    '#....S.#.#',
    '#.##.###.#',
    '#.S......#',
    '#.######.#',
    '#.......E#',
    '##########',
  ];
  const cells = [];
  map.forEach((row, ri) => {
    [...row].forEach((ch, ci) => {
      const x = 10 + ci * 10;
      const y = 38 + ri * 8;
      if (ch === '#') {
        cells.push(`<rect x="${x}" y="${y}" width="10" height="8" fill="#282e36"/>`);
        cells.push(`<rect x="${x}" y="${y}" width="10" height="1" fill="#383e48" opacity="0.8"/>`);
      } else {
        cells.push(`<rect x="${x}" y="${y}" width="10" height="8" fill="#141820"/>`);
      }
      if (ch === 'P') {
        cells.push(`<rect x="${x+2}" y="${y+1}" width="6" height="6" rx="1" fill="${playerColor}"/>`);
      } else if (ch === 'S') {
        cells.push(`<circle cx="${x+5}" cy="${y+4}" r="2.5" fill="#e8b820" opacity="0.9"/>`);
        cells.push(`<circle cx="${x+5}" cy="${y+4}" r="1.2" fill="#ffffff" opacity="0.7"/>`);
      } else if (ch === 'E') {
        cells.push(`<rect x="${x+1}" y="${y+1}" width="8" height="6" rx="1" fill="none" stroke="#30c878" stroke-width="1"/>`);
      }
    });
  });
  return cells.join('');
}

function signalQuestMotifLarge(playerColor) {
  const map = [
    '##########',
    '#P..S....#',
    '#.####.#.#',
    '#....S.#.#',
    '#.##.###.#',
    '#.S......#',
    '#.######.#',
    '#.......E#',
    '##########',
  ];
  const cells = [];
  map.forEach((row, ri) => {
    [...row].forEach((ch, ci) => {
      const x = 14 + ci * 15;
      const y = 58 + ri * 13;
      if (ch === '#') {
        cells.push(`<rect x="${x}" y="${y}" width="15" height="13" fill="#282e36"/>`);
        cells.push(`<rect x="${x}" y="${y}" width="15" height="1.5" fill="#383e48" opacity="0.8"/>`);
      } else {
        cells.push(`<rect x="${x}" y="${y}" width="15" height="13" fill="#141820"/>`);
      }
      if (ch === 'P') {
        cells.push(`<rect x="${x+3}" y="${y+2}" width="9" height="9" rx="1.5" fill="${playerColor}"/>`);
      } else if (ch === 'S') {
        cells.push(`<circle cx="${x+7}" cy="${y+6}" r="4" fill="#e8b820" opacity="0.9"/>`);
        cells.push(`<circle cx="${x+7}" cy="${y+6}" r="2" fill="#ffffff" opacity="0.7"/>`);
      } else if (ch === 'E') {
        cells.push(`<rect x="${x+2}" y="${y+2}" width="11" height="9" rx="1.5" fill="none" stroke="#30c878" stroke-width="1.5"/>`);
      }
    });
  });
  return cells.join('');
}

export function artSignalQuestGameBoy()   { return shell('GAME BOY',   '#1a2a38', signalQuestMotif('#60b8e8')); }
export function artSignalQuestNES()       { return shell('NES',        '#580808', signalQuestMotif('#e86820')); }
export function artSignalQuestC64()       { return shell('C64',        '#401878', signalQuestMotif('#b050e8')); }
export function artSignalQuestAtari()     { return shell('ATARI 800',  '#882000', signalQuestMotif('#e05818')); }
export function artSignalQuestAtari2600() { return shell('ATARI 2600', '#484880', signalQuestMotif('#9090e0')); }
export function artSignalQuestSpectrum()  { return shell('ZX SPECTRUM','#0c0c0c', signalQuestMotif('#d8d820')); }
export function artSignalQuestDOS()       { return shell('DOS PC',     '#081408', signalQuestMotif('#40e840')); }

export function artSignalQuestGameBoyLarge()   { return shellLarge('GAME BOY',   '#1a2a38', signalQuestMotifLarge('#60b8e8')); }
export function artSignalQuestNESLarge()       { return shellLarge('NES',        '#580808', signalQuestMotifLarge('#e86820')); }
export function artSignalQuestC64Large()       { return shellLarge('C64',        '#401878', signalQuestMotifLarge('#b050e8')); }
export function artSignalQuestAtariLarge()     { return shellLarge('ATARI 800',  '#882000', signalQuestMotifLarge('#e05818')); }
export function artSignalQuestAtari2600Large() { return shellLarge('ATARI 2600', '#484880', signalQuestMotifLarge('#9090e0')); }
export function artSignalQuestSpectrumLarge()  { return shellLarge('ZX SPECTRUM','#0c0c0c', signalQuestMotifLarge('#d8d820')); }
export function artSignalQuestDOSLarge()       { return shellLarge('DOS PC',     '#081408', signalQuestMotifLarge('#40e840')); }

// ── Map catalog id → art functions ───────────────────────────────────────

const ART_SMALL = {
  'unbricked':              artUnbricked,
  'dos-paddle-blocks':      artDOSPaddleBlocks,
  'nes-snek':               artNESSnek,
  'atari-olympic-hockey':   artAtariHockey,
  '2048-2600':              artAtari2048,
  'spectrum-futoshiki':     artSpectrumFutoshiki,
  'c64-wild-snake-boa':     artC64WildSnake,
  'ghost-garden':           artGhostGarden,
  'lantern-patrol':         artLanternPatrol,
  'firefly-field':          artFireflyField,
  'beacon-pond':            artBeaconPond,
  'signal-garden':          artSignalGarden,
  'spectrum-lights':        artSpectrumLights,
  'dos-keyproof':           artDOSKeyproof,
  'signal-quest-gameboy':   artSignalQuestGameBoy,
  'signal-quest-nes':       artSignalQuestNES,
  'signal-quest-c64':       artSignalQuestC64,
  'signal-quest-atari':     artSignalQuestAtari,
  'signal-quest-atari2600': artSignalQuestAtari2600,
  'signal-quest-spectrum':  artSignalQuestSpectrum,
  'signal-quest-dos':       artSignalQuestDOS,
};

const ART_LARGE = {
  'unbricked':              artUnbrickedLarge,
  'dos-paddle-blocks':      artDOSPaddleBlocksLarge,
  'nes-snek':               artNESSsekLarge,
  'atari-olympic-hockey':   artAtariHockeyLarge,
  '2048-2600':              artAtari2048Large,
  'spectrum-futoshiki':     artSpectrumFutoshikiLarge,
  'c64-wild-snake-boa':     artC64WildSnakeLarge,
  'ghost-garden':           artGhostGardenLarge,
  'lantern-patrol':         artLanternPatrolLarge,
  'firefly-field':          artFireflyFieldLarge,
  'beacon-pond':            artBeaconPondLarge,
  'signal-garden':          artSignalGardenLarge,
  'spectrum-lights':        artSpectrumLightsLarge,
  'dos-keyproof':           artDOSKeyproofLarge,
  'signal-quest-gameboy':   artSignalQuestGameBoyLarge,
  'signal-quest-nes':       artSignalQuestNESLarge,
  'signal-quest-c64':       artSignalQuestC64Large,
  'signal-quest-atari':     artSignalQuestAtariLarge,
  'signal-quest-atari2600': artSignalQuestAtari2600Large,
  'signal-quest-spectrum':  artSignalQuestSpectrumLarge,
  'signal-quest-dos':       artSignalQuestDOSLarge,
};

/** Safe prototype-property guard for map lookup. */
function safeMapGet(map, id) {
  if (
    typeof id !== 'string' ||
    id === '__proto__' ||
    id === 'constructor' ||
    id === 'prototype' ||
    !Object.prototype.hasOwnProperty.call(map, id)
  ) return undefined;
  return map[id];
}

/** Returns small (shelf/list) SVG string for a catalog id. */
export function getCartridgeArt(id) {
  const fn = safeMapGet(ART_SMALL, id);
  if (typeof fn === 'function') return fn();
  return shell('?', '#282828',
    `<text x="60" y="84" text-anchor="middle" font-family="ui-monospace,monospace" font-size="30" fill="#606060">?</text>`);
}

/** Returns large (hero) SVG string for a catalog id. */
export function getCartridgeArtLarge(id) {
  const fn = safeMapGet(ART_LARGE, id);
  if (typeof fn === 'function') return fn();
  return shellLarge('?', '#282828',
    `<text x="90" y="124" text-anchor="middle" font-family="ui-monospace,monospace" font-size="44" fill="#606060">?</text>`);
}
