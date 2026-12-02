import {iterateSourceMatches, replaceSourceText} from './source-search.mjs';
/** Native source editing tools, not an embedded third-party IDE or shell. */
export function editorPosition(text, offset = 0) {
  const before = text.slice(0, Math.max(0, Math.min(text.length, offset)));
  const lines = before.split('\n');
  return {line: lines.length, column: lines.at(-1).length + 1};
}
export function lineSelection(text, line) {
  const lines = text.split('\n');
  if (!Number.isInteger(line) || line < 1 || line > lines.length) return null;
  const start = lines.slice(0, line - 1).reduce((sum, value) => sum + value.length + 1, 0);
  return {start, end: start};
}
/** @param {string} text @param {string} query @param {boolean} matchCase */
export function sourceMatches(text, query, matchCase = false) {
  return Array.from(iterateSourceMatches(text,query,matchCase));
}
export function indentSource(text, start, end, outdent = false) {
  const lineStart = start === 0 ? 0 : text.lastIndexOf('\n', start - 1) + 1;
  // A selection ending at the next line's start does not include that line.
  const effectiveEnd = end > start && text[end - 1] === '\n' ? end - 1 : end;
  const following = text.indexOf('\n', effectiveEnd), lineEnd = following < 0 ? text.length : following;
  const original = text.slice(lineStart, lineEnd), lines = original.split('\n');
  const deltas = lines.map(line => outdent ? -(line.startsWith('\t') ? 1 : line.match(/^ {0,2}/)[0].length) : 2);
  const replacement = lines.map((line, index) => outdent ? line.slice(-deltas[index]) : '  ' + line).join('\n');
  const movedStart = Math.max(lineStart, start + deltas[0]);
  return {source: text.slice(0, lineStart) + replacement + text.slice(lineEnd), start: movedStart, end: Math.max(movedStart, end + deltas.reduce((sum, value) => sum + value, 0))};
}
/** Bounded, per-open-project history includes explicit programmatic source edits. */
export class SourceHistory {
  constructor(source = '') { this.reset(source); }
  reset(source) { this.entries = [{source, start: 0, end: 0}]; this.index = 0; }
  selection(start, end) { Object.assign(this.entries[this.index], {start, end}); }
  record(source, start = 0, end = start) {
    if (this.entries[this.index].source === source) return;
    this.entries.splice(this.index + 1);
    this.entries.push({source, start, end});
    if (this.entries.length > 100) this.entries.shift();
    this.index = this.entries.length - 1;
  }
  get canUndo() { return this.index > 0; }
  get canRedo() { return this.index < this.entries.length - 1; }
  move(direction) {
    const next = this.index + direction;
    if (next < 0 || next >= this.entries.length) return null;
    this.index = next; return {...this.entries[next]};
  }
}

/** Rank workspace paths for Quick Open. Every whitespace-separated term must
 * match as a substring, or the whole query as an in-order subsequence. Returns
 * matching files, best first; an empty query returns all files by path. */
export function quickOpenMatches(files, query = '') {
  const q = String(query).toLowerCase().trim(), terms = q.split(/\s+/).filter(Boolean), compact = terms.join('');
  const scored = [];
  for (const file of files || []) {
    const path = file.path.toLowerCase(), base = path.slice(path.lastIndexOf('/') + 1);
    let score;
    if (!terms.length) score = 0;
    else if (terms.every(term => path.includes(term))) score = base === q ? 1 : base.startsWith(terms[0]) ? 2 : terms.every(term => base.includes(term)) ? 3 : 4;
    else {
      let at = 0;
      for (const char of compact) { at = path.indexOf(char, at) + 1; if (!at) break; }
      if (at) score = 5;
    }
    if (score !== undefined) scored.push({file, score});
  }
  return scored.sort((a, b) => a.score - b.score || a.file.path.localeCompare(b.file.path)).map(item => item.file);
}

/** Display parts for a Quick Open file option. The full path stays the
 * accessible name and tooltip; name and directory are only visual. */
export function quickOpenParts(path) {
  const text = String(path), cut = text.lastIndexOf('/');
  return {path: text, name: text.slice(cut + 1), dir: cut < 0 ? '' : text.slice(0, cut)};
}
/** Ranges of `text` covered by whole-query substring terms. Display only: the
 * ranking in quickOpenMatches is untouched, and subsequence-only matches get none. */
export function quickOpenHighlightRanges(text, query = '') {
  const lower = String(text).toLowerCase();
  if (lower.length !== text.length) return [];
  const ranges = [];
  for (const term of String(query).toLowerCase().split(/\s+/).filter(Boolean)) {
    for (let at = lower.indexOf(term); at >= 0; at = lower.indexOf(term, at + term.length)) ranges.push([at, at + term.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const range of ranges) {
    const last = merged.at(-1);
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]); else merged.push([...range]);
  }
  return merged;
}

/** Max height (CSS px) the compact palette may use so it stays inside the
 * visual viewport when a soft keyboard shrinks only window.visualViewport.
 * Returns null (no override) when the numbers are unusable, when pinch zoom is
 * active (visualViewport.scale !== 1), when the palette is transformed, or when
 * the layout viewport already accounts for the keyboard (no obscured bottom).
 * @param {{layoutHeight:number,vvHeight:number,vvTop:number,vvScale:number,paletteTop:number,paletteRatio?:number}} m */
export function paletteViewportFit({layoutHeight, vvHeight, vvTop = 0, vvScale = 1, paletteTop, paletteRatio = 1}) {
  const finite = [layoutHeight, vvHeight, vvTop, vvScale, paletteTop, paletteRatio].every(Number.isFinite);
  if (!finite || layoutHeight <= 0 || vvHeight <= 0) return null;
  if (Math.abs(vvScale - 1) > 0.01 || Math.abs(paletteRatio - 1) > 0.05) return null;
  const obscuredBottom = layoutHeight - (vvTop + vvHeight);
  // A visual viewport extending past the layout viewport means the layout already
  // accounts for the keyboard (or the metrics are unusable).
  if (obscuredBottom < 0) return null;
  // When the visual viewport is scrolled down, the palette top (and its Close
  // button) can sit above it. Shift the palette down by that overflow, then size
  // it from the corrected top. The header stays reachable in a very short viewport.
  const shift = Math.max(0, Math.ceil(vvTop - paletteTop));
  // Negligible bottom overlap needs no override unless the top must be shifted.
  if (obscuredBottom < 48 && shift === 0) return null;
  const maxHeight = Math.max(96, Math.floor(vvTop + vvHeight - (paletteTop + shift) - 4));
  return {shift, maxHeight};
}
export function paletteViewportLimit(metrics) {
  return paletteViewportFit(metrics)?.maxHeight ?? null;
}

export function createModernWorkbench({ onScmOpen=()=>{},document: doc = document, snapshot, editSource, openWorkspaceFile=()=>false, chooseMachine, showSource, report, refreshWorkspaceSearch=()=>{}}) {
  const $ = id => doc.getElementById(id), root = $('workbenchScreen'), primarySource = $('source'), secondarySource = $('ideSecondarySource');
  let source=primarySource, fileId=snapshot().activeFileId||'main', history=new SourceHistory(source.value);
  const histories=new Map([[fileId,history]]);
  const lineNumbers=()=>$(source===secondarySource?'ideSecondaryLines':'ideLineNumbers');
  let restoring = false, compact = false, filesVisible = true, lastSource = null, commandReturn = null;
  let paletteMode = 'commands';
  let findIndex = -1, currentMatches = [], searchSelection = null, observedBuildError = null, commandSignature = null;
  const changeClass = (name, value) => root.classList[value ? 'add' : 'remove'](name);
  const setText = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
  const getSelection = () => ({start: source.selectionStart || 0, end: source.selectionEnd || 0});
  function rememberSelection() { const {start, end} = getSelection(); history.selection(start, end); updateCaret(); }
  function updateCaret() { const {line, column} = editorPosition(source.value, source.selectionStart || 0); setText('ideCaret', `Ln ${line}, Col ${column}`); }
  function ensureEditorOpen(){if(!$('ideNoEditors').hidden)$('ideReopenFile').click();}
  function select(start, end = start, focus = true) {
    ensureEditorOpen();
    if (focus) { showCode(); source.focus(); }
    source.setSelectionRange(start, end);
    // Native textarea selection is canonical. Reveal a matched line even when
    // focus stays in the search input; no synthetic overlay captures typing.
    const line = editorPosition(source.value, start).line;
    revealLine(line);
    rememberSelection();
  }
  function revealLine(line, editor=source) {
    if (!Number.isInteger(line) || line<1) return;
    const lineHeight = Number.parseFloat(doc.defaultView?.getComputedStyle?.(editor)?.lineHeight) || (compact ? 25.6 : 22.4);
    if (editor.clientHeight) editor.scrollTop = Math.max(0, (line - 1) * lineHeight - editor.clientHeight / 3);
    $('ide'+(editor.id==='ideSecondarySource'?'SecondaryLines':'LineNumbers')).scrollTop = editor.scrollTop || 0;
  }
  // Lesson handoffs use the same measured line reveal as Find and Go to line.
  // Invalid/missing ranges leave the current editor view untouched.
  function revealSelection(start, end = start,{focus=true}={}) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > source.value.length) return false;
    select(start, end,focus);
    source.scrollLeft = 0;
    return true;
  }
  function apply(sourceText, start, end = start) {
    ensureEditorOpen();
    const previous = source.value, previousSelection = getSelection();
    try {
      source.value = sourceText; source.setSelectionRange(start, end);
      editSource(sourceText,fileId);
      select(start, end);
      history.selection(start, end);
      refresh();
      return true;
    } catch (error) { source.value = previous; source.setSelectionRange(previousSelection.start, previousSelection.end); report(error.message); refresh(); return false; }
  }
  function travel(direction) {
    ensureEditorOpen();rememberSelection();
    const previous = history.index, entry = history.move(direction);
    if (!entry) return;
    restoring = true;
    try { if (!apply(entry.source, entry.start, entry.end)) history.index = previous; }
    finally { restoring = false; refresh(); }
  }
  function showCode() {
    _libraryCtrl?.setOpen(false,{restoreFocus:false});
    changeClass('files-peek', false);
    if (compact) { closeScm();showSource(); filesVisible = false; $('ideFilesToggle').setAttribute('aria-expanded', 'false'); }
    $('ideOutputToggle').setAttribute('aria-expanded', String(outputIsVisible()));
  }
  // Exposed so room.js can wire the library controller after creating it.
  let _libraryCtrl = null;
  function setLibraryController(ctrl) { _libraryCtrl = ctrl; }
  function openSource() { if(!$('ideNoEditors').hidden){$('ideReopenFile').click();return;}showCode(); source.focus(); _libraryCtrl?.setOpen(false,{restoreFocus:false}); }
  // A selected project lesson's next control: the inline Game Boy lesson's action, or the other lessons' handoff. A busy (disabled) control falls back to the lesson title.
  const projectShown=()=>$('learningPanel')?.hidden===false&&$('learningProjectView')?.hidden===false;
  const projectTarget=()=>{const target=!$('creationGuide').hidden?$('creationAction'):$('learningProjectAction');return target.disabled?$('learningProjectTitle'):target;};
  function setCompact(value) {
    if (compact !== value) {
      const keepSidebar=(root.classList.contains('search-open')||root.classList.contains('run-open')||root.classList.contains('scm-open'))&&$('ideExplorer').contains(doc.activeElement);
      compact = value;if(compact&&keepSidebar)showSource();changeClass('ide-compact', compact); filesVisible = !compact||keepSidebar;
      changeClass('explorer-hidden', false); changeClass('files-peek', compact&&keepSidebar);
      if (root.classList.contains('run-open')) $('ideRunToggle').setAttribute('aria-expanded', String(!compact||keepSidebar));
      $('ideFilesToggle').setAttribute('aria-expanded', String(filesVisible&&!root.classList.contains('search-open')&&!root.classList.contains('run-open')&&!root.classList.contains('scm-open')));
      const libraryPanelOpen = $('gameLibraryPanel')&&!$('gameLibraryPanel').hidden;
      if (compact && !keepSidebar && $('ideExplorer').contains(doc.activeElement)) {
        (!$('kiroPanel').hidden ? $('kiroInstruction') : projectShown() ? projectTarget() : $('remixGuide')?.hidden===false ? $('remixAction') : $('learningPanel')?.hidden===false ? $('learningAction') : $('foundryPanel')?.hidden===false ? $('foundryPaint') : libraryPanelOpen ? $('librarySearch') : source).focus();
      } else if (compact && $('ideWorkspace').contains(doc.activeElement)) {
        if (!$('kiroPanel').hidden) $('kiroInstruction').focus();
        else if (projectShown()) projectTarget().focus();
        else if ($('remixGuide')?.hidden===false) $('remixAction').focus();
        else if ($('learningPanel')?.hidden===false) $('learningAction').focus();
        else if ($('foundryPanel')?.hidden===false) $('foundryPaint').focus();
        else if (libraryPanelOpen) $('librarySearch').focus();
      }
    }
  }
  function closeScm() {
    root.classList.remove('scm-open');$('scmPanel').hidden=true;$('ideScmToggle').setAttribute('aria-expanded','false');
  }
  function openScm() {
    if(root.classList.contains('scm-open')&&!$('scmPanel').hidden&&(!compact||root.classList.contains('files-peek'))){
      closeScm();filesVisible=false;changeClass(compact?'files-peek':'explorer-hidden',!compact);source.focus();return;
    }
    showCode();closeFind(false);root.classList.remove('run-open');$('ideRunPanel').hidden=true;$('ideRunToggle').setAttribute('aria-expanded','false');
    filesVisible=true;changeClass('explorer-hidden',false);if(compact)changeClass('files-peek',true);
    $('ideFilesToggle').setAttribute('aria-expanded','false');$('scmPanel').hidden=false;
    root.classList.add('scm-open');$('ideScmToggle').setAttribute('aria-expanded','true');
    $('scmHeading').tabIndex=-1;$('scmHeading').focus();onScmOpen();
  }
  function toggleFiles() {
    _libraryCtrl?.setOpen(false,{restoreFocus:false});
    const other=root.classList.contains('search-open')||root.classList.contains('run-open')||root.classList.contains('scm-open');
    closeScm();closeFind(false);root.classList.remove('run-open');$('ideRunPanel').hidden=true;$('ideRunToggle').setAttribute('aria-expanded','false');
    filesVisible = other || !filesVisible;
    if (compact && filesVisible) showSource();
    changeClass(compact ? 'files-peek' : 'explorer-hidden', compact ? filesVisible : !filesVisible);
    $('ideFilesToggle').setAttribute('aria-expanded', String(filesVisible&&!root.classList.contains('search-open')&&!root.classList.contains('run-open')&&!root.classList.contains('scm-open')));
    (filesVisible ? $('projectName') : source).focus();
  }
  function closeFind(restore = true) {
    $('ideFind').hidden = true; root.classList.remove('search-open'); $('ideFilesToggle').setAttribute('aria-expanded',String(filesVisible&&!root.classList.contains('run-open'))); $('ideFindToggle').setAttribute('aria-expanded', 'false');
    if(compact)changeClass('files-peek',false);
    if (restore) {
      const selected = searchSelection?.editor === source && searchSelection.fileId === fileId ? searchSelection : getSelection();
      select(selected.start, selected.end);
    }
  }
  function openFind() {
    closeScm();ensureEditorOpen();showCode(); $('ideGo').hidden = true; $('ideGoToggle').setAttribute('aria-expanded', 'false');
    searchSelection = {...getSelection(), editor: source, fileId}; $('ideFind').hidden = false; $('ideFindToggle').setAttribute('aria-expanded', 'true');
    if (searchSelection.end > searchSelection.start) $('ideFindText').value = source.value.slice(searchSelection.start, searchSelection.end);
    root.classList.add('search-open');root.classList.remove('run-open');$('ideRunPanel').hidden=true;$('ideRunToggle').setAttribute('aria-expanded','false');
    filesVisible=true;changeClass('explorer-hidden',false);if(compact)changeClass('files-peek',true);$('ideFilesToggle').setAttribute('aria-expanded','false');
    findIndex = -1; updateMatches(); refreshWorkspaceSearch(); $('ideFindText').focus();
  }
  function updateMatches() {
    currentMatches = sourceMatches(source.value, $('ideFindText').value, $('ideFindCase').checked);
    if (findIndex >= currentMatches.length) findIndex = -1;
    const count = currentMatches.length;
    setText('ideFindStatus', !$('ideFindText').value ? 'Find text in the current source.' : count ? `${findIndex >= 0 ? findIndex + 1 + ' of ' : ''}${count} match${count === 1 ? '' : 'es'}` : 'No matches');
    for (const id of ['ideFindPrevious', 'ideFindNext', 'ideReplace', 'ideReplaceAll']) $(id).disabled = !count;
  }
  function findNext(direction = 1) {
    updateMatches();
    if (!currentMatches.length) return;
    if (findIndex < 0) {
      const selection = getSelection();
      findIndex = direction > 0 ? currentMatches.findIndex(item => item.start >= selection.start) : currentMatches.findLastIndex(item => item.start < selection.start);
      if (findIndex < 0) findIndex = direction > 0 ? 0 : currentMatches.length - 1;
    } else findIndex = (findIndex + direction + currentMatches.length) % currentMatches.length;
    const match = currentMatches[findIndex]; select(match.start, match.end, false); updateMatches();
  }
  function replaceOne() {
    updateMatches();
    const {start, end} = getSelection(), match = currentMatches.find(item => item.start === start && item.end === end);
    if (!match) { findNext(); return; }
    const replacement = $('ideReplaceText').value;
    if (apply(source.value.slice(0, start) + replacement + source.value.slice(end), start, start + replacement.length)) {
      root.classList.add('search-open');root.classList.remove('run-open');$('ideRunPanel').hidden=true;$('ideRunToggle').setAttribute('aria-expanded','false');
    filesVisible=true;changeClass('explorer-hidden',false);if(compact)changeClass('files-peek',true);$('ideFilesToggle').setAttribute('aria-expanded','false');
    findIndex = -1; updateMatches(); refreshWorkspaceSearch(); $('ideFindText').focus();
    }
  }
  function replaceAll() {
    updateMatches(); if (!currentMatches.length) return;
    const text = source.value, count = currentMatches.length, replacement = $('ideReplaceText').value;
    const length = text.length + count * (replacement.length - $('ideFindText').value.length);
    if (length > 32768) { report('Source exceeds 32768 bytes. Replacement was not applied.'); return; }
    const result=replaceSourceText(text,$('ideFindText').value,replacement,$('ideFindCase').checked);
    if (apply(result.source, 0)) { findIndex = -1; updateMatches(); setText('ideFindStatus', `Replaced ${count} match${count === 1 ? '' : 'es'}. Undo restores the source.`); $('ideFindText').focus(); }
  }
  function closeGo(restore = true) { $('ideGo').hidden = true; $('ideGoToggle').setAttribute('aria-expanded', 'false'); if (restore) source.focus(); }
  function openGo() { ensureEditorOpen();showCode(); closeFind(false); $('ideGo').hidden = false; $('ideGoToggle').setAttribute('aria-expanded', 'true'); $('ideLine').value = String(editorPosition(source.value, source.selectionStart || 0).line); setText('ideGoStatus', `1–${source.value.split('\n').length}`); $('ideLine').focus(); }
  function goToLine() {
    const value = $('ideLine').value.trim(), range = /^\d+$/.test(value) ? lineSelection(source.value, Number(value)) : null;
    if (!range) { setText('ideGoStatus', `Enter a line from 1 to ${source.value.split('\n').length}.`); return; }
    closeGo(false); select(range.start);
  }
  function openRun(){closeScm();const open=!root.classList.contains('run-open')||(compact&&(!root.classList.contains('files-peek')||!$('kiroPanel').hidden||!$('creationGuide').hidden||$('learningPanel')?.hidden===false||$('remixGuide')?.hidden===false||$('gameLibraryPanel')?.hidden===false));if(open)showCode();closeFind(false);changeClass('run-open',open);$('ideRunPanel').hidden=!open;$('ideRunToggle').setAttribute('aria-expanded',String(open));filesVisible=open;$('ideFilesToggle').setAttribute('aria-expanded','false');changeClass('explorer-hidden',!open);if(compact)changeClass('files-peek',open);if(open)$('ideEntryFile').focus();else openSource();}
  function indent(outdent = false) { const {start, end} = getSelection(), result = indentSource(source.value, start, end, outdent); apply(result.source, result.start, result.end); }
  function outputIsVisible() { return !$('ideOutput').hidden && !(compact && (!$('kiroPanel').hidden || !$('creationGuide').hidden || $('learningPanel')?.hidden===false || $('remixGuide')?.hidden===false || $('foundryPanel')?.hidden===false || ($('gameLibraryPanel')&&!$('gameLibraryPanel').hidden) || root.classList.contains('files-peek'))); }
  function setOutput(open, focus = false) {
    if (open) showCode();
    $('ideOutput').hidden = !open; $('ideOutputToggle').setAttribute('aria-expanded', String(open));
    if (focus) (open ? $('ideOutputClose') : $('ideOutputToggle')).focus();
  }
  const commandItems = [
    ['Show GitHub Source Control', openScm], ['Edit current source', openSource], ['Find and replace in source', openFind], ['Go to line', openGo], ['Open file by name (Quick Open)', () => openCommands('files')],
    ['Save project in this browser', () => $('saveBtn').click(), 'saveBtn'],
    ['Build & run entry file', () => $('startBtn').click(), 'startBtn'],
    ['Stop current build or program', () => $('stopBtn').click(), 'stopBtn'],
    ['Pause / resume program', () => $('pauseBtn').click(), 'pauseBtn'],
    ['View vintage computer', () => $('screenBtn').click()],
    ['Open saved project', () => $('disksOpen').click()],
    ['Export editable project', () => $('exportBtn').click()],
    ['Export last native output', () => $('binaryBtn').click(), 'binaryBtn'],
    ['Show build output and limitations', () => setOutput(true, true)],
    ['Split / unsplit editors',()=> $('ideSplit').click()],
    ['Expand / restore editor window',()=> $('ideFullscreen').click()],
    ['Open room controls and accessibility',()=> $('roomControlsOpen').click()],
    ['Show run and editor actions',openRun],
    ['Open Sprite Foundry', () => { if ($('foundryPanel').hidden) $('foundryToggle').click(); }],
    ['Open Cartridge Club library', () => { if ($('gameLibraryPanel').hidden) $('libraryOpen').click(); }],
    ['Open Learning challenges', () => { if ($('learningPanel').hidden) $('learningToggle').click(); }],
    ['Kiro: Open Chat', () => { if ($('kiroPanel').hidden) $('kiroToggle').click(); else ($('kiroInstruction').disabled ? $('ideKiroClose') : $('kiroInstruction')).focus(); }],
    ['Undo source edit', () => travel(-1), 'ideUndo'], ['Redo source edit', () => travel(1), 'ideRedo'],
  ];
  // Palette-only visualViewport fallback. Listeners exist only while the compact
  // palette is open; nothing else (editor, emulator, root, body) is resized.
  let vvDetach = null;
  function clearPaletteFit() { const palette = $('ideCommands'); palette.removeAttribute('data-vv-fit'); palette.style.removeProperty('--ide-palette-vv-max'); palette.style.removeProperty('--ide-palette-vv-shift'); }
  function fitPaletteToVisualViewport() {
    const palette = $('ideCommands'), vv = doc.defaultView?.visualViewport;
    if (!vv || palette.hidden || !compact) { clearPaletteFit(); return; }
    clearPaletteFit(); // Measure with the stylesheet limits, not our previous override.
    const rect = palette.getBoundingClientRect(), layoutHeight = doc.documentElement.clientHeight;
    const fit = paletteViewportFit({layoutHeight, vvHeight: vv.height, vvTop: vv.offsetTop, vvScale: vv.scale ?? 1, paletteTop: rect.top, paletteRatio: palette.offsetHeight ? rect.height / palette.offsetHeight : 1});
    if (fit === null) return;
    palette.style.setProperty('--ide-palette-vv-max', fit.maxHeight + 'px'); palette.style.setProperty('--ide-palette-vv-shift', fit.shift + 'px'); palette.setAttribute('data-vv-fit', '');
  }
  function attachPaletteFit() {
    const vv = doc.defaultView?.visualViewport;
    if (vvDetach || !vv || typeof vv.addEventListener !== 'function') return;
    const win = doc.defaultView; let frame = 0;
    const run = () => { frame = 0; fitPaletteToVisualViewport(); };
    const schedule = () => { if (frame) return; if (typeof win.requestAnimationFrame === 'function') frame = win.requestAnimationFrame(run); else run(); };
    vv.addEventListener('resize', schedule); vv.addEventListener('scroll', schedule);
    vvDetach = () => {
      vv.removeEventListener('resize', schedule); vv.removeEventListener('scroll', schedule);
      if (frame && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(frame);
      frame = 0; vvDetach = null;
    };
    fitPaletteToVisualViewport();
  }
  // Editable combobox: DOM focus stays in #ideCommandQuery; the selected option
  // is exposed through aria-activedescendant. Option ids derive from the item's
  // identity (file id or command position), so they survive filtering.
  let selectedOptionId = null;
  const isDisabledOption = option => option.getAttribute('aria-disabled') === 'true';
  const paletteOptions = () => [...$('ideCommandList').children];
  const enabledOptions = () => paletteOptions().filter(option => !isDisabledOption(option));
  function selectOption(option, scroll = true) {
    const query = $('ideCommandQuery');
    selectedOptionId = option ? option.id : null;
    for (const item of paletteOptions()) item.setAttribute('aria-selected', String(item === option));
    if (option) { query.setAttribute('aria-activedescendant', option.id); if (scroll) option.scrollIntoView?.({block: 'nearest'}); }
    else query.removeAttribute('aria-activedescendant');
  }
  function moveOption(step) {
    const options = enabledOptions(); if (!options.length) return;
    const at = options.findIndex(option => option.id === selectedOptionId);
    selectOption(options[at < 0 ? (step > 0 ? 0 : options.length - 1) : (at + step + options.length) % options.length]);
  }
  function closeCommands(restore = true) {
    vvDetach?.(); clearPaletteFit();
    $('ideCommands').hidden = true; $('ideCommandsToggle').setAttribute('aria-expanded', 'false');
    $('ideCommandQuery').setAttribute('aria-expanded', 'false'); $('ideCommandQuery').removeAttribute('aria-activedescendant'); selectedOptionId = null;
    if (restore) (commandReturn?.isConnected && !commandReturn.disabled ? commandReturn : source).focus();
    paletteMode = 'commands';
  }
  // Builds text nodes and <mark> elements only; never innerHTML.
  function fillHighlighted(parent, text, query) {
    let at = 0;
    for (const [start, end] of quickOpenHighlightRanges(text, query)) {
      if (start > at) parent.append(doc.createTextNode(text.slice(at, start)));
      const mark = doc.createElement('mark'); mark.textContent = text.slice(start, end); parent.append(mark); at = end;
    }
    if (at < text.length || !text) parent.append(doc.createTextNode(text.slice(at)));
  }
  function fillOption(option, label, file, query, duplicate) {
    if (!file) { option.textContent = label; return; }
    const parts = quickOpenParts(label), name = doc.createElement('span'), dir = doc.createElement('span');
    option.dataset.kind = 'file'; if (duplicate) option.dataset.duplicate = '';
    option.setAttribute('aria-label', parts.path); option.title = parts.path;
    name.className = 'ide-qo-name'; fillHighlighted(name, parts.name, query);
    dir.className = 'ide-qo-dir'; fillHighlighted(dir, parts.dir || '(project root)', parts.dir ? query : '');
    option.append(name, dir);
  }
  function renderCommands() {
    const query = $('ideCommandQuery').value.toLowerCase().trim(), quick = paletteMode === 'files';
    // Quick Open reuses this list. Selecting a file only opens it through the
    // workspace API; it never edits source or touches clipboard/auth/navigation.
    const all = snapshot().files || [];
    const commands = quick
      ? quickOpenMatches(all, query).map(file => {
        const id = 'ideOpt-file-' + [...String(file.id)].map(c=>c.codePointAt(0).toString(16)).join('-');
        return [file.path, () => openWorkspaceFile(file.id), undefined, id, file];
      })
      : commandItems.map(([label, run, disabledId], index) => [label, run, disabledId, 'ideOpt-cmd-' + index]).filter(([label]) => label.toLowerCase().includes(query));
    const signature = JSON.stringify([paletteMode, quick ? query : '', commands.map(([label,, , id]) => [id, label])]);
    if (signature !== commandSignature) {
      commandSignature = signature;
      const nameCounts = new Map();
      if (quick) for (const [label] of commands) { const name = quickOpenParts(label).name; nameCounts.set(name, (nameCounts.get(name) || 0) + 1); }
      $('ideCommandList').replaceChildren(...commands.map(([label, run,, id, file]) => {
        const option = doc.createElement('div'); option.id = id; option.setAttribute('role', 'option'); option.setAttribute('aria-selected', 'false');
        fillOption(option, label, file, query, nameCounts.get(quickOpenParts(label).name) > 1);
        option.addEventListener('click', () => { if (isDisabledOption(option) || $('ideCommands').hidden) return; closeCommands(); run(); }); return option;
      }));
    }
    paletteOptions().forEach((option, index) => {
      const disabledId = commands[index][2];
      if (!!disabledId && $(disabledId).disabled) option.setAttribute('aria-disabled', 'true'); else option.removeAttribute('aria-disabled');
    });
    // Keep the user's selection while it stays enabled; otherwise select the first enabled option.
    const options = enabledOptions();
    selectOption(options.find(option => option.id === selectedOptionId) || options[0], false);
    setText('ideCommandStatus', commands.length
      ? `${commands.length} ${quick ? 'file' : 'command'}${commands.length === 1 ? '' : 's'}. Up and Down choose, Enter ${quick ? 'opens' : 'runs'}, Escape closes.`
      : quick ? 'No matching files.' : 'No matching commands.');
  }
  function openCommands(mode = 'commands', keepQuery = false) {
    const switching = !$('ideCommands').hidden && commandReturn;
    const previousQuery = keepQuery ? $('ideCommandQuery').value : '';
    paletteMode = mode === 'files' ? 'files' : 'commands'; commandSignature = null; selectedOptionId = null;
    const openingFile=paletteMode==='files';
    setText('idePaletteLabel',openingFile?'OPEN A FILE':'RUN A COMMAND');
    $('ideCommandQuery').setAttribute('placeholder',openingFile?'Find a workspace file… (type > for commands)':'Find a workbench command…');
    $('ideCommands').setAttribute('aria-label',openingFile?'Open a workspace file':'Workbench commands');
    $('ideModeFiles').setAttribute('aria-pressed', String(openingFile)); $('ideModeCommands').setAttribute('aria-pressed', String(!openingFile));
    if (!switching) commandReturn = doc.activeElement;
    root.scrollTop = 0; $('ideCommands').hidden = false; $('ideCommandsToggle').setAttribute('aria-expanded', 'true'); $('ideCommandQuery').setAttribute('aria-expanded', 'true'); $('ideCommandQuery').value = previousQuery; renderCommands(); if (compact) attachPaletteFit(); $('ideCommandQuery').focus(); }
  function refresh(state = snapshot()) {
    const project = state.project, built = state.build;
    setText('ideFileName', $('sourceLabel').textContent); $('ideMachine').value = project.machineId;
    setText('ideLanguage', state.language);
    const runtimeLabel = {idle:'Idle', building:'Building…', stopping:'Stopping…', running:'Running', paused:'Paused', error:'Runtime error'}[state.runtime] || state.runtime;
    setText('ideRuntimeState', runtimeLabel + (['running','paused'].includes(state.runtime) && built?.source !== null && (state.buildCurrent===false || (state.buildCurrent===undefined && built?.source!==project.source)) ? ' · previous source' : ''));
    // Keep the next action beside the code, not behind the Run sidebar. Runtime
    // completion never navigates, captures keys, or advances learning evidence.
    const viewRun = !state.demo && !state.atDesk && ['running','paused'].includes(state.runtime);
    setText('idePrimaryAction', viewRun ? (state.runtime === 'paused' ? 'View paused screen' : 'View running screen') : $('startBtn').textContent.replace(/^▶\s*/, ''));
    $('idePrimaryAction').disabled = !viewRun && $('startBtn').disabled;
    $('idePrimaryAction').setAttribute('title', viewRun ? (state.runtime === 'paused' ? 'Open the vintage screen. Resume there before choosing Focus keyboard.' : 'Open the vintage screen. Choose Focus keyboard there to control it.') : 'Build the workspace entry and run it locally (Ctrl or Command + Enter)');
    $('ideOutputToggle').setAttribute('aria-expanded', String(outputIsVisible()));
    setText('ideSaveState', state.dirty ? 'Unsaved edits' : state.savedInBrowser ? 'Saved in this browser' : 'Unchanged · not saved');
    let buildState = !built ? 'No successful build selected' : built.source === null ? `Imported / bundled output · not editor source` : (state.buildCurrent===false || (state.buildCurrent===undefined && built.source!==project.source)) ? 'Previous source · rebuild to update' : 'Matches current source';
    if (state.buildError) buildState = `Last attempt failed · ${buildState.toLowerCase()}`;
    if (state.runtime === 'building') buildState = state.buildingSource === null ? 'Loading native file…' : (state.buildingCurrent===true || state.buildingCurrent===undefined && state.buildingSource===project.source) ? 'Building current source…' : 'Building previous source…';
    setText('ideBuildState', buildState);
    $('ideSave').disabled = $('saveBtn').disabled; $('ideUndo').disabled = !history.canUndo; $('ideRedo').disabled = !history.canRedo;
    if (lastSource !== source.value) { lastSource = source.value; lineNumbers().textContent=source.value.split('\n').map((_, index) => index + 1).join('\n'); updateMatches(); }
    updateCaret();
    // A new compiler failure should be discoverable without opening an unrelated
    // disclosure. Do not steal focus or close support panels on async completion.
    if (state.buildError && state.buildError !== observedBuildError) {
      $('ideOutputLogTab').click();
      $('ideOutput').hidden = false; $('ideOutputToggle').setAttribute('aria-expanded', String(outputIsVisible()));
    }
    observedBuildError = state.buildError || null;
    if (!$('ideCommands').hidden) renderCommands();
  }
  function setEditorContext(editor,id){
    if(!editor||!id)return;
    if(source===editor&&fileId===id)return;
    source=editor;fileId=id;
    if(!histories.has(id))histories.set(id,new SourceHistory(source.value));
    history=histories.get(id);lastSource=null;findIndex=-1;refresh();
  }
  function changed(type) {
    const {start,end}=getSelection();
    if(['switch','load','initialize'].includes(type)){histories.clear();history=new SourceHistory(source.value);histories.set(fileId,history);findIndex=-1;searchSelection=null;}
    const state=snapshot(),documents=state.files||[{id:fileId,source:source.value}];
    for(const id of histories.keys())if(!documents.some(file=>file.id===id))histories.delete(id);
    for(const file of documents){
      if(!histories.has(file.id))histories.set(file.id,new SourceHistory(file.source));
      else if(!restoring)histories.get(file.id).record(file.source,file.id===fileId?start:0,file.id===fileId?end:0);
    }
    history=histories.get(fileId)||history;refresh(state);
  }
  for (const [id, action] of Object.entries({ideRunToggle:openRun,ideScmToggle:openScm,ideFilesToggle:toggleFiles,ideSourceFile:openSource,ideFindToggle:openFind,ideFindClose:()=>closeFind(),ideFindNext:()=>findNext(),ideFindPrevious:()=>findNext(-1),ideReplace:replaceOne,ideReplaceAll:replaceAll,ideGoToggle:openGo,ideCaret:openGo,ideGoClose:()=>closeGo(),ideUndo:()=>travel(-1),ideRedo:()=>travel(1),ideIndent:()=>indent(),ideOutdent:()=>indent(true),ideOutputToggle:()=>setOutput(!outputIsVisible(),true),ideOutputClose:()=>setOutput(false,true),ideSave:()=>$('saveBtn').click(),ideViewRun:()=>$('screenBtn').click(),ideProjectsOpen:()=>$('disksOpen').click(),ideCommandsToggle:()=>{if($('ideCommands').hidden)openCommands('files');else closeCommands();},ideModeFiles:()=>openCommands('files',true),ideModeCommands:()=>openCommands('commands',true),ideCommandsClose:()=>closeCommands(),ideKiroClose:()=>{if(!$('kiroPanel').hidden)$('kiroToggle').click();}})) $(id).addEventListener('click', action);
  $('idePrimaryAction').addEventListener('click', () => {
    if ($('idePrimaryAction').disabled) return;
    const state=snapshot(),active=!state.demo&&!state.atDesk&&['running','paused'].includes(state.runtime);
    $(active ? 'screenBtn' : 'startBtn').click();
  });
  $('ideMachine').addEventListener('change', () => { chooseMachine($('ideMachine').value); refresh(); });
  $('ideGo').addEventListener('submit', event => { event.preventDefault(); goToLine(); });
  $('ideFindText').addEventListener('input', () => { findIndex = -1; updateMatches(); });
  $('ideFindCase').addEventListener('change', () => { findIndex = -1; updateMatches(); });
  $('ideFindText').addEventListener('keydown', event => { if (!event.isComposing && event.key === 'Enter') { event.preventDefault(); if($('ideFindScope').value==='workspace'){const results=[...$('ideWorkspaceResults').children];(event.shiftKey?results.at(-1):results[0])?.click();}else findNext(event.shiftKey ? -1 : 1); } });
  // A leading ">" switches the file palette to commands, keeping the rest of the text.
  $('ideCommandQuery').addEventListener('input', () => {
    const input = $('ideCommandQuery');
    if (paletteMode === 'files' && input.value.startsWith('>')) { input.value = input.value.slice(1).trimStart(); openCommands('commands', true); return; }
    selectedOptionId = null; renderCommands();
  });
  // Keep real focus in the query when pointer/tap lands on the list; click still chooses one item.
  $('ideCommandList').addEventListener('mousedown', event => event.preventDefault());
  $('ideCommandQuery').addEventListener('keydown', event => {
    // IME composition (keyCode 229) and modified keys stay native.
    if (event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); moveOption(event.key === 'ArrowDown' ? 1 : -1); return; }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (event.repeat) return;
    paletteOptions().find(option => option.id === selectedOptionId)?.click();
  });
  for(const editor of [primarySource,secondarySource]){
    editor.addEventListener('scroll',()=>{$(editor===secondarySource?'ideSecondaryLines':'ideLineNumbers').scrollTop=editor.scrollTop;});
    for(const type of ['click','keyup','select'])editor.addEventListener(type,()=>{if(editor===source)rememberSelection();});
    editor.addEventListener('beforeinput',event=>{
      if(event.isComposing||editor!==source)return;
      if(['historyUndo','historyRedo'].includes(event.inputType)){event.preventDefault();travel(event.inputType==='historyUndo'?-1:1);}else rememberSelection();
    });
  }
  // Quick Open is available from the editors and non-text workbench chrome. Other
  // inputs (account pairing, prompts, find fields) keep their native shortcuts.
  const quickOpenTarget = target => target === primarySource || target === secondarySource || target === $('ideCommandQuery') ||
    !target?.closest?.('input,textarea,select,[contenteditable],dialog');
  // Sidebar/panel shortcuts are narrower: editors and plain workbench chrome only.
  // Never the emulator surface, any text field (auth, prompts, find, palette), or IME.
  const sidebarTarget = target => target === primarySource || target === secondarySource ||
    !target?.closest?.('input,textarea,select,[contenteditable],dialog,canvas,iframe,[role="application"],[data-emulator],#emulator,.emulator');
  const explorerForeground = () => filesVisible && !root.classList.contains('search-open') && !root.classList.contains('run-open') && !root.classList.contains('scm-open') && (!compact || root.classList.contains('files-peek'));
  function showExplorer() { if (explorerForeground()) $('projectName').focus(); else { filesVisible = false; toggleFiles(); } }
  function showScm() { if (root.classList.contains('scm-open') && !$('scmPanel').hidden && (!compact || root.classList.contains('files-peek'))) $('scmHeading').focus(); else openScm(); }
  // Visible equivalents already exist as these buttons; advertise the keys on them.
  for (const [id, keys, hint] of [['ideFilesToggle','Control+B Meta+B','Ctrl/Command+B'], ['ideFindToggle','Control+Shift+F Meta+Shift+F','Ctrl/Command+Shift+F'], ['ideScmToggle','Control+Shift+G Meta+Shift+G','Ctrl/Command+Shift+G'], ['ideOutputToggle','Control+Shift+U Meta+Shift+U','Ctrl/Command+Shift+U']]) {
    const button = $(id); if (!button) continue;
    button.setAttribute('aria-keyshortcuts', keys);
    const title = button.getAttribute('title'); if (!title?.includes(hint)) button.setAttribute('title', `${title ? title + ' ' : ''}(${hint} in the editor)`);
  }
  root.addEventListener('keydown', event => {
    if (event.isComposing || event.defaultPrevented) return;
    const key = event.key || event.code, modifier = event.ctrlKey || event.metaKey;
    if (key === 'Escape') {
      if (!$('ideCommands').hidden) closeCommands();
      else if (!$('ideFind').hidden) closeFind();
      else if (!$('ideGo').hidden) closeGo();
      else if ($('gameLibraryPanel')&&!$('gameLibraryPanel').hidden) { _libraryCtrl?.setOpen(false); }
      else if ($('remixGuide')?.hidden===false) $('remixClose').click();
      else if ($('learningPanel')?.hidden===false) $('learningClose').click();
      else if (!$('kiroPanel').hidden) { $('kiroToggle').click(); openSource(); }
      else if(root.classList.contains('run-open'))openRun();
      else if (compact && root.classList.contains('files-peek')) openSource();
      else if (!$('ideOutput').hidden) setOutput(false, true);
      else return;
      event.preventDefault(); event.stopPropagation(); return;
    }
    if (!modifier || event.altKey) return;
    // Do not commandeer text operations in account pairing or prompt inputs.
    const inSource = event.target === source;
    const lower = key.toLowerCase();
    let action;
    if (lower === 's') action = () => $('saveBtn').click();
    else if (lower === 'p' && event.shiftKey) action = () => openCommands();
    else if (lower === 'p' && quickOpenTarget(event.target)) action = () => openCommands('files');
    else if (lower === 'b' && !event.shiftKey && !event.repeat && sidebarTarget(event.target)) action = toggleFiles;
    else if (lower === 'e' && event.shiftKey && !event.repeat && sidebarTarget(event.target)) action = showExplorer;
    else if (lower === 'f' && event.shiftKey && !event.repeat && sidebarTarget(event.target)) action = openFind;
    else if (lower === 'g' && event.shiftKey && !event.repeat && sidebarTarget(event.target)) action = showScm;
    else if (lower === 'u' && event.shiftKey && !event.repeat && sidebarTarget(event.target)) action = () => setOutput(!outputIsVisible(), true);
    else if (inSource && lower === 'f' && !event.shiftKey) action = openFind;
    else if (inSource && lower === 'g' && !event.shiftKey) action = openGo;
    else if (inSource && lower === 'z') action = () => travel(event.shiftKey ? 1 : -1);
    else if (inSource && lower === 'y') action = () => travel(1);
    else if (inSource && key === ']') action = () => indent();
    else if (inSource && key === '[') action = () => indent(true);
    else if (inSource && key === 'Enter') action = () => $('startBtn').click();
    if (action) { event.preventDefault(); event.stopPropagation(); action(); }
  });
  // Account and lesson controls remain the original modules. Hide file peek
  // before they open, preserving their independent source-consent workflows.
  for (const id of ['kiroToggle', 'learningToggle', 'foundryToggle', 'remixToggle', 'libraryOpen']) $(id).addEventListener('click', () => { changeClass('files-peek', false); if (compact) { filesVisible = false; $('ideFilesToggle').setAttribute('aria-expanded','false'); } });
  if (typeof ResizeObserver === 'function') new ResizeObserver(entries => { const width = entries[0]?.contentRect.width; if (width > 0) setCompact(width < 900); }).observe(root);
  setCompact(root.classList.contains('compact-screen') || !!root.clientWidth && root.clientWidth < 900);
  refresh();
  return {refresh, changed, openOutput:()=>setOutput(true), revealSelection, revealLine, setEditorContext, setCompact, showCode, openSource, openFind, openCommands, setLibraryController, supportOpened(){changeClass('files-peek',false);if(compact){filesVisible=false;$('ideFilesToggle').setAttribute('aria-expanded','false');$('ideOutputToggle').setAttribute('aria-expanded','false');}}};
}
