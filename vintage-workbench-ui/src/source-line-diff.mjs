/** @typedef {' ' | '+' | '-'} DiffKind */
/** @typedef {{kind: DiffKind, value: string, oldNo: number | null, newNo: number | null}} DiffOperation */
/** @typedef {{skip: number}} SkippedLines */
/** @typedef {{summary: string, text: string, added: number, removed: number, coarse: boolean, truncated: boolean}} SourceLineDiff */

// Bounded, display-only line comparison. Never supplies source to Apply.
/**
 * Compare source for display only; never use this preview as executable source.
 * @param {string} before
 * @param {string} after
 * @returns {SourceLineDiff}
 */
export function sourceLineDiff(before, after) {
  const oldLines = before === '' ? [] : before.split('\n'), newLines = after === '' ? [] : after.split('\n');
  let prefix = 0, suffix = 0;
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) prefix++;
  while (suffix < oldLines.length - prefix && suffix < newLines.length - prefix && oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]) suffix++;
  const a = oldLines.slice(prefix, oldLines.length - suffix), b = newLines.slice(prefix, newLines.length - suffix);
  const coarse = (a.length + 1) * (b.length + 1) > 160000;
  /** @type {DiffOperation[]} */
  const ops = [];
  let oldNo = 1, newNo = 1, added = 0, removed = 0;
  /** @param {DiffKind} kind @param {string} value */
  const emit = (kind, value) => {
    ops.push({kind, value, oldNo:kind === '+' ? null : oldNo, newNo:kind === '-' ? null : newNo});
    if (kind !== '+') oldNo++; if (kind !== '-') newNo++;
    if (kind === '+') added++; if (kind === '-') removed++;
  };
  for (let i = 0; i < prefix; i++) emit(' ', oldLines[i]);
  if (coarse) { a.forEach(line => emit('-', line)); b.forEach(line => emit('+', line)); }
  else {
    const width = b.length + 1, table = new Uint32Array((a.length + 1) * width);
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i * width + j] = a[i] === b[j] ? 1 + table[(i + 1) * width + j + 1] : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    let i = 0, j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) { emit(' ', a[i]); i++; j++; }
      else if (i < a.length && (j === b.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) emit('-', a[i++]);
      else emit('+', b[j++]);
    }
  }
  for (let i = oldLines.length - suffix; i < oldLines.length; i++) emit(' ', oldLines[i]);
  if (!added && !removed) return {summary:'No source changes.',text:'The proposed source matches the current file.',added,removed,coarse:false,truncated:false};
  /** @type {(DiffOperation | SkippedLines)[]} */
  const display = [];
  for (let i = 0; i < ops.length;) {
    if (ops[i].kind !== ' ') { display.push(ops[i++]); continue; }
    let end = i; while (end < ops.length && ops[end].kind === ' ') end++;
    const startKeep = i === 0 ? 0 : Math.min(2,end-i), endKeep = end === ops.length ? 0 : Math.min(2,end-i-startKeep);
    if (end-i <= startKeep+endKeep) display.push(...ops.slice(i,end));
    else { display.push(...ops.slice(i,i+startKeep)); display.push({skip:end-i-startKeep-endKeep}); display.push(...ops.slice(end-endKeep,end)); }
    i=end;
  }
  /** @param {string} value */
  const visible = value => Array.from(value, char => {
    const code = char.codePointAt(0) ?? 0;
    if (code === 13) return '␍';
    if ((code < 32 && code !== 9) || (code >= 127 && code <= 159) || code === 0x061c || (code >= 0x200b && code <= 0x200f) || (code >= 0x2028 && code <= 0x202e) || (code >= 0x2060 && code <= 0x206f) || code === 0xfeff || (code >= 0xd800 && code <= 0xdfff)) return `[U+${code.toString(16).toUpperCase().padStart(4,'0')}]`;
    return char;
  }).join('');
  const finalNewline = before.endsWith('\n') === after.endsWith('\n') ? '' : after.endsWith('\n') ? ' · final newline added' : ' · final newline removed';
  let text = '     OLD → NEW | SOURCE\n', truncated = false;
  for (const row of display) {
    const line = 'skip' in row ? `… ${row.skip} unchanged lines …\n` : `${row.kind} ${row.oldNo ?? '–'} → ${row.newNo ?? '–'} | ${visible(row.value)}\n`;
    if (text.length + line.length > 24000) {
      let end = Math.max(0,24000-text.length);
      if (end && /[\uD800-\uDBFF]/.test(line[end-1])) end--;
      text += line.slice(0,end); truncated = true; break;
    }
    text += line;
  }
  if (truncated) text += '\n… Diff preview shortened. Review the full source below. …';
  return {summary:`${added} added · ${removed} removed${finalNewline}${coarse ? ' · large changed block shown as replacement' : ''}${truncated ? ' · preview shortened' : ''}`,text,added,removed,coarse,truncated};
}

