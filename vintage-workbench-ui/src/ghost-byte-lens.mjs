// Optional, session-only UI. Everything presented as a measurement comes from
// a fresh replay, never from the existing live adapter or a predicted animation.
export function createGhostByteLens({ document, getContext, focusSource, runProof = async (pair, options) => (await import('./ghost-byte-client.mjs')).runGhostByteProof(pair, options) }) {
  const $ = id => document.getElementById(id), root = $('ghostByteLens');
  let abort = null, generation = 0, context = null, opened = false, result = null;
  const text = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
  const same = (a, b) => a && b && a.state.machineId === b.state.machineId && a.state.revision === b.state.revision && a.state.build === b.state.build && a.state.source === b.state.source && a.original === b.original && a.edited === b.edited && !b.state.busy && b.state.buildCurrent;
  const eligible = c => c.state.machineId === 'gameboy' && !c.state.busy && c.state.buildCurrent && c.original && c.edited && c.state.build === c.edited && c.state.source === c.edited.source && c.original.debugInfo && c.edited.debugInfo;
  const hex = (n, width = 2) => '$' + n.toString(16).toUpperCase().padStart(width, '0');
  function clear(message = '') {
    generation++; abort?.abort(); abort = null; result = null; context = null;
    $('ghostByteOutput').replaceChildren(); $('ghostByteCancel').hidden = true;
    text('ghostByteStatus', message);
  }
  function close() { clear(); opened = false; root.hidden = true; $('ghostByteOpen').setAttribute('aria-expanded', 'false'); }
  function refresh() {
    const next = getContext();
    if (context && !same(context, next)) clear('Replay cleared because the source, build or workspace changed. Build the lesson pair again to measure it.');
    $('ghostByteOpen').disabled = !eligible(next);
    text('ghostByteHint', eligible(next) ? 'Optional: measure how START_X reaches the ghost’s pixels.' : 'Available after the guide runs the original Ghost Garden and its START_X 80 → 96 edit. Rebuild after other edits; imported files are separate.');
  }
  function paragraph(parent, value, tag = 'p') { const node = document.createElement(tag); node.textContent = value; parent.append(node); return node; }
  function drawFrame(parent, trace, label, picture) {
    const figure = document.createElement('figure');
    const canvas = document.createElement('canvas'); canvas.width = 160; canvas.height = 144;
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${label}. Actual 160 by 144 replay frame; ghost left edge x ${trace.final.oamX - 8}, top y ${trace.final.oamY - 16}.`);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable. Text measurements remain available.');
    const image = ctx.createImageData(160, 144); image.data.set(trace.frame); ctx.putImageData(image, 0, 0);
    figure.append(canvas); paragraph(figure, `${label} · X ${trace.final.oamX - 8}`, 'figcaption'); parent.append(figure);
    const crop = document.createElement('canvas'); crop.width = 40; crop.height = 16; crop.className = 'ghost-byte-crop';
    crop.setAttribute('role', 'img'); crop.setAttribute('aria-label', `${label}, native-pixel crop of both sprite positions. The edited ghost is ${picture.shift} pixels to the right.`);
    const cropContext = crop.getContext('2d');
    if (cropContext) { cropContext.imageSmoothingEnabled = false; cropContext.drawImage(canvas, picture.oldX - 8, picture.y - 4, 40, 16, 0, 0, 40, 16); figure.append(crop); }
  }
  function show(proof) {
    const output = $('ghostByteOutput'); output.replaceChildren();
    const a = proof.original, b = proof.edited;
    paragraph(output, '1 · Source', 'h4');
    paragraph(output, `Definition line ${a.recipe.definitionLine}: DEF START_X EQU ${a.recipe.value} → ${b.recipe.value}. The definition emits no bytes. Line ${a.recipe.load.line}, ld a, START_X, consumes that value.`);
    const jump = document.createElement('button'); jump.textContent = 'Find the consuming instruction';
    jump.addEventListener('click', () => {
      if (!result || !same(context, getContext())) { refresh(); return; }
      focusSource?.();
      const source = getContext().state.source, lines = source.split('\n'), line = b.recipe.load.line;
      if (!Number.isInteger(line) || line < 1 || line > lines.length) return;
      const editor = $('source'), start = lines.slice(0, line - 1).reduce((offset, value) => offset + value.length + 1, 0);
      editor.setSelectionRange(start, start + lines[line - 1].length); editor.focus();
      // A textarea selection does not reliably reveal itself on focus. This
      // editor uses white-space: pre, so source lines map to rendered rows.
      // Read metrics after opening/focusing the editor for compact and fallback
      // layouts. Immediate scrolling also respects reduced-motion preferences.
      const style = document.defaultView?.getComputedStyle?.(editor);
      const lineHeight = Number.parseFloat(style?.lineHeight) || 25.6;
      const paddingTop = Number.parseFloat(style?.paddingTop) || 0;
      if (editor.clientHeight > 0) editor.scrollTop = Math.max(0, paddingTop + (line - 1) * lineHeight - (editor.clientHeight - lineHeight) / 2);
      editor.scrollLeft = 0;
    }); output.append(jump);
    paragraph(output, '2 · Cartridge', 'h4');
    paragraph(output, `At ${hex(a.recipe.load.address, 4)}, LD A, immediate is ${hex(0x3e)} ${hex(a.recipe.value)} → ${hex(0x3e)} ${hex(b.recipe.value)}. The operand at ${hex(a.recipe.load.address + 1, 4)} changes; the opcode stays the same.`);
    const checksum = proof.differences.find(d => d.address === 0x14f);
    paragraph(output, `Two cartridge bytes change in total. RGBDS also updates the global-checksum byte at ${hex(checksum.address, 4)}: ${hex(checksum.before)} → ${hex(checksum.after)}.`);
    paragraph(output, '3 · Machine', 'h4');
    const rows = [['CPU register A', 'A'], [`WRAM ${hex(a.recipe.wram, 4)}`, 'wram'], [`Shadow OAM ${hex(a.recipe.shadowX, 4)}`, 'shadowX'], ['Hardware OAM $FE01', 'oamX']];
    const list = document.createElement('ol'); rows.forEach(([label, key], i) => paragraph(list, `${label}: ${a.checkpoints[i][key]} → ${b.checkpoints[i][key]}`, 'li')); output.append(list);
    const measurements = document.createElement('details'); paragraph(measurements, 'Show recorded instruction checkpoints', 'summary');
    rows.forEach(([label], i) => paragraph(measurements, `${label}: original PC ${hex(a.checkpoints[i].pc, 4)} at tick ${a.checkpoints[i].ticks.toLocaleString('en-US')}; edited PC ${hex(b.checkpoints[i].pc, 4)} at tick ${b.checkpoints[i].ticks.toLocaleString('en-US')}.`)); output.append(measurements);
    paragraph(output, '4 · Picture', 'h4');
    paragraph(output, `Measured shift: ${proof.picture.shift} pixels right, x ${proof.picture.oldX} → ${proof.picture.newX}, y ${proof.picture.y}. Game Boy screen X = OAM X − 8. ${proof.picture.changedPixels} RGBA pixels changed, all within the old and new 8×8 sprite positions; the complete sprite pixels match after translation.`);
    const frames = document.createElement('div'); frames.className = 'ghost-byte-frames'; output.append(frames);
    try { drawFrame(frames, a, 'Original', proof.picture); drawFrame(frames, b, 'Edited', proof.picture); } catch (error) { paragraph(output, error.message); }
    paragraph(output, 'Full native frames above; enlarged crops below each use nearest-neighbor pixels. These are the latest completed frames after one emulated second (4,194,304 ticks), not live screenshots at every checkpoint.');
    const identity = document.createElement('details'); paragraph(identity, 'Build, workspace and runtime identities', 'summary');
    for (const [label, trace] of [['Original', a], ['Edited', b]]) paragraph(identity, `${label} · ${trace.recipe.path}\nSource SHA-256: ${trace.recipe.identity.sourceSha256}\nCartridge SHA-256: ${trace.recipe.identity.binarySha256}\nWorkspace SHA-256: ${trace.recipe.identity.workspaceSha256}\nSymbols SHA-256: ${trace.recipe.identity.symbolsSha256}\nFrame SHA-256: ${trace.frameSha256}`, 'pre');
    paragraph(identity, `${a.recipe.identity.compilerVersion}\n${proof.runtimeVersion}\nRuntime WASM SHA-256: ${proof.runtimeSha256}\nPalette ${proof.palette}; hardware setting ${proof.hardware}; input: ${proof.input}.`, 'pre'); output.append(identity);
    paragraph(output, 'A bounded lesson for this exact sample and compiler, not a general debugger or a physical-hardware test. Measurements remain in this page session. No source, cartridge or frame is uploaded.');
  }
  $('ghostByteOpen').addEventListener('click', async () => {
    const current = getContext(); if (!eligible(current)) return;
    clear(); opened = true; root.hidden = false; $('ghostByteOpen').setAttribute('aria-expanded', 'true');
    context = current; abort = new AbortController(); const token = generation, signal = abort.signal;
    $('ghostByteCancel').hidden = false;
    text('ghostByteStatus', 'Measuring fresh no-input replays of these exact cartridge bytes. Your live game is unchanged.');
    try {
      const measured = await runProof({ original: current.original, edited: current.edited }, { signal });
      if (token !== generation || signal.aborted || !same(current, getContext()) || !opened) return;
      result = measured; show(measured); text('ghostByteStatus', 'Measured locally. Fresh no-input replays of the exact original and edited cartridges.');
    } catch (error) {
      if (token === generation && !signal.aborted) text('ghostByteStatus', `Replay unavailable: ${error.message || 'local measurement failed'}. No predicted results are substituted.`);
    } finally { if (token === generation) { abort = null; $('ghostByteCancel').hidden = true; } }
  });
  $('ghostByteCancel').addEventListener('click', () => { clear('Replay cancelled. Your live game is unchanged.'); $('ghostByteOpen').focus(); });
  $('ghostByteClose').addEventListener('click', () => { close(); $('ghostByteOpen').focus(); });
  return { refresh, close };
}
