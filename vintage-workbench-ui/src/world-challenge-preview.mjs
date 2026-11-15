import {parseWorldChallenge, serializeWorldChallenge} from './world-challenge.mjs';
import {createWorldPlaytest} from './world-playtest.mjs';

const NS = 'http://www.w3.org/2000/svg';
const COLS = 16, ROWS = 12;
const SYMBOLS = Object.freeze(['.', '#', '*', 'E']);
const BLOCKED = Object.freeze({wall: 'a wall', edge: 'the map edge', locked: 'the exit, which stays locked until every signal is collected'});
const OPEN = Object.freeze(['moved', 'collected', 'won']);
const freeze = Object.freeze;
const pos = index => freeze({index, row: Math.floor(index / COLS) + 1, column: (index % COLS) + 1});
const where = p => `row ${p.row}, column ${p.column}`;
const signals = n => `${n} ${n === 1 ? 'signal' : 'signals'}`;
const num = v => String(Math.round(v * 10) / 10);
const center = i => ({x: (i % COLS) * 10 + 5, y: Math.floor(i / COLS) * 10 + 5});

/** Immutable derived model. Input is first round-tripped through the strict public schema. */
export function describeWorldChallengePreview(input) {
  const c = parseWorldChallenge(serializeWorldChallenge(input)); // throws on hostile or invalid input
  const game = createWorldPlaytest(c.world);
  const first = game.snapshot();
  const steps = [], segments = [], path = [first.position];
  let previous = first.position, last = first, moves = 0, blocked = 0;
  c.route.forEach((direction, i) => {
    const s = game.move(direction);
    const isBlocked = Object.hasOwn(BLOCKED, s.event);
    if (!isBlocked && !OPEN.includes(s.event)) throw new Error('Unexpected playtest event.');
    if (isBlocked) blocked++;
    else { moves++; path.push(s.position); segments.push(freeze({attempt: i + 1, direction, from: previous, to: s.position})); }
    steps.push(freeze({attempt: i + 1, direction, event: s.event, blocked: isBlocked, reason: isBlocked ? BLOCKED[s.event] : '',
      position: pos(s.position), remaining: s.remaining, won: s.won}));
    previous = s.position; last = s;
  });
  const mapRows = [], pixelRows = [];
  for (let r = 0; r < ROWS; r++) {
    let line = '';
    for (let col = 0; col < COLS; col++) { const i = r * COLS + col; line += i === c.world.start ? 'S' : SYMBOLS[c.world.tiles[i]]; }
    mapRows.push(line);
  }
  for (let r = 0; r < 8; r++) pixelRows.push(freeze(c.pixels.slice(r * 8, r * 8 + 8)));
  return freeze({
    title: c.title, tiles: freeze(c.world.tiles.slice()), pixels: freeze(c.pixels.slice()),
    start: pos(first.position), total: first.total, steps: freeze(steps), segments: freeze(segments), path: freeze(path),
    mapRows: freeze(mapRows), pixelRows: freeze(pixelRows),
    counts: freeze({attempts: c.route.length, moves, blocked}),
    final: freeze({position: pos(last.position), remaining: last.remaining, won: last.won}),
  });
}

function svgNode(doc, tag, attrs, text) {
  const e = doc.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}
function svgRoot(doc, w, h, cls, label) {
  return svgNode(doc, 'svg', {viewBox: `0 0 ${w} ${h}`, class: cls, role: 'img', 'aria-label': label, focusable: 'false', preserveAspectRatio: 'xMidYMid meet'});
}
function arrowPoints(seg) {
  const a = center(seg.from), b = center(seg.to);
  const dx = Math.sign(b.x - a.x), dy = Math.sign(b.y - a.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, px = -dy, py = dx;
  return [[mx + dx * 2, my + dy * 2], [mx - dx * 1.5 + px * 2, my - dy * 1.5 + py * 2], [mx - dx * 1.5 - px * 2, my - dy * 1.5 - py * 2]]
    .map(([x, y]) => `${num(x)},${num(y)}`).join(' ');
}

function buildMap(doc, m) {
  const label = `Map preview, ${COLS} columns by ${ROWS} rows. Start at ${where(m.start)}. Editor simulation of ${m.counts.attempts} attempts ends at ${where(m.final.position)} with ${signals(m.final.remaining)} remaining; exit ${m.final.won ? 'reached' : 'not reached'}. Full text is in the details below.`;
  const svg = svgRoot(doc, 160, 120, 'wc-map', label);
  const add = (tag, attrs, text) => svg.append(svgNode(doc, tag, attrs, text));
  add('rect', {class: 'wc-floor', x: 0, y: 0, width: 160, height: 120});
  m.tiles.forEach((t, i) => {
    const x = (i % COLS) * 10, y = Math.floor(i / COLS) * 10;
    if (t === 1) {
      add('rect', {class: 'wc-wall', x, y, width: 10, height: 10});
      add('path', {class: 'wc-wall-mark', d: `M${x} ${y}L${x + 10} ${y + 10}M${x + 10} ${y}L${x} ${y + 10}`});
    } else if (t === 3) {
      add('rect', {class: 'wc-exit', x, y, width: 10, height: 10});
      add('rect', {class: 'wc-exit-frame', x: x + 1.5, y: y + 1.5, width: 7, height: 7});
    }
  });
  if (m.path.length > 1) add('polyline', {class: 'wc-route', fill: 'none', points: m.path.map(i => { const c = center(i); return `${c.x},${c.y}`; }).join(' ')});
  m.tiles.forEach((t, i) => {
    const c = center(i);
    if (t === 2) add('polygon', {class: 'wc-signal', points: `${c.x},${c.y - 3} ${c.x + 3},${c.y} ${c.x},${c.y + 3} ${c.x - 3},${c.y}`});
    if (t === 3) add('text', {class: 'wc-label', x: c.x, y: c.y + 2, 'text-anchor': 'middle', 'font-size': 6}, 'E');
  });
  for (const seg of m.segments) add('polygon', {class: 'wc-arrow', points: arrowPoints(seg)});
  const s = center(m.start.index), f = center(m.final.position.index);
  add('text', {class: 'wc-label', x: s.x, y: s.y + 2, 'text-anchor': 'middle', 'font-size': 6}, 'S');
  add('circle', {class: 'wc-ring', cx: f.x, cy: f.y, r: 4.8, fill: 'none'});
  add('circle', {class: 'wc-ring', cx: f.x, cy: f.y, r: 3.8, fill: 'none'});
  return svg;
}

function buildPlayer(doc, m) {
  const drawn = m.pixels.filter(v => v > 0).length;
  const svg = svgRoot(doc, 80, 80, 'wc-player', `Player drawing preview, 8 by 8 pixels, indices 0 to 3. ${drawn} of 64 pixels are drawn. Full indices are in the details below.`);
  m.pixels.forEach((v, i) => {
    const x = (i % 8) * 10, y = Math.floor(i / 8) * 10;
    svg.append(svgNode(doc, 'rect', {class: `wc-px wc-px-${v}`, x, y, width: 10, height: 10}));
    if (v > 0) svg.append(svgNode(doc, 'text', {class: 'wc-label', x: x + 5, y: y + 7, 'text-anchor': 'middle', 'font-size': 6}, String(v)));
  });
  return svg;
}

const EVENT_TEXT = {moved: 'Moved to', collected: 'Collected a signal at', won: 'Entered the exit at'};

/** Returns a read-only <section>. No listeners, ids, URLs or HTML parsing. */
export function createWorldChallengePreview({document: doc, capsule} = {}) {
  if (!doc || typeof doc.createElement !== 'function' || typeof doc.createElementNS !== 'function') throw new TypeError('A document is required.');
  const m = describeWorldChallengePreview(capsule);
  const h = (tag, text, cls) => { const e = doc.createElement(tag); if (cls) e.setAttribute('class', cls); if (text !== undefined) e.textContent = text; return e; };
  const root = h('section', undefined, 'world-challenge-preview');
  root.setAttribute('aria-label', 'Challenge preview');

  const mapFig = h('figure', undefined, 'wc-map-figure'), mapCap = h('figcaption', 'S start · double ring finish · E exit · diamond signal · crossed tile wall. Arrows show successful moves only.');
  mapFig.append(buildMap(doc, m), mapCap);
  const playerFig = h('figure', undefined, 'wc-player-figure'), playerCap = h('figcaption', 'Player · 8 × 8 pixels. Dashed 0 is transparent; 1–3 are ink. Native palettes differ.');
  playerFig.append(buildPlayer(doc, m), playerCap);

  const c = m.counts, f = m.final;
  const stats = h('p', `Editor simulation, not a native proof. ${c.attempts} attempts: ${c.moves} moves, ${c.blocked} blocked. Final position: ${where(f.position)}. Signals remaining: ${f.remaining} of ${m.total}. Exit reached: ${f.won ? 'yes' : 'no'}.`);
  const details = h('details'), rows = h('pre'), px = h('pre'), list = h('ol');
  rows.textContent = m.mapRows.map((r, i) => `Row ${String(i + 1).padStart(2, '0')}: ${r}`).join('\n');
  px.textContent = m.pixelRows.map((r, i) => `Row ${i + 1}: ${r.join(' ')}`).join('\n');
  const startText = h('p', `Start: ${where(m.start)}. Signals remaining: ${m.total}.`);
  for (const s of m.steps) {
    const a = s.blocked ? `Blocked by ${s.reason}; stayed at ${where(s.position)}.` : `${EVENT_TEXT[s.event]} ${where(s.position)}.`;
    list.append(h('li', `Attempt ${s.attempt}: ${s.direction}. ${a} Signals remaining: ${s.remaining}.${s.won ? ' Exit reached.' : ''}`));
  }
  details.append(
    h('summary', 'Text version of the map, drawing and all attempts'),
    h('p', 'Map: rows run top to bottom (1 to 12) and columns left to right (1 to 16). Symbols: . floor, # wall, * signal, E exit, S start.'), rows,
    h('p', 'Player drawing: 8 rows of 8 pixel indices, rows top to bottom, columns left to right. 0 is transparent.'), px,
    h('p', 'All attempts in order. This list resolves overlapping route lines. Blocked attempts stay in place.'), startText, list);

  root.append(h('h6', 'Read-only preview'), mapFig, playerFig, stats, details);
  return root;
}
