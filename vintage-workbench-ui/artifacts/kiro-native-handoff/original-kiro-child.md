```javascript
// src/kiro-handoff.mjs
// Pure manual-handoff core. No network, storage, DOM, clipboard, timers or tools.
// A request ID is a correlation value only. It is not proof of who wrote the reply.
import { parseKiroProposal } from './kiro-proposals.mjs';

export const HANDOFF_FORMAT = 'second-life-kiro-handoff-v1';
const ID_RE = /^[A-Za-z0-9_-]{16,80}$/;
const MAX_REPLY_BYTES = 120000;
const MAX_LEARN_CHARS = 100000;
const MAX_DEPTH = 2;      // envelope object, then Build reply object
const MAX_KEYS = 8;
const ENVELOPE_KEYS = ['format', 'requestId', 'mode', 'reply'];
const issued = new WeakSet(); // only handoffs made by createKiroHandoff are accepted

const MSG = Object.freeze({
  request: 'This request cannot be prepared for manual handoff. Prepare it again. Nothing was sent.',
  id: 'The handoff identifier is not valid. Nothing was sent.',
  handoff: 'This handoff is missing or no longer valid. Prepare a new request.',
  reply: 'The pasted reply is not one valid handoff envelope. Nothing was applied.',
  size: 'The pasted reply is empty or too large. Nothing was applied.',
  binding: 'The pasted reply does not match this request. Nothing was applied.',
  learn: 'The Learn reply must be non-empty text within the size limit. Nothing was applied.',
  build: 'The Build reply is not an acceptable source proposal. Nothing was applied.',
});
const fail = (key) => { throw new Error(MSG[key]); };

// UTF-8 length without TextEncoder. Lone surrogates count as 3 bytes, as the encoder's U+FFFD does.
function utf8Length(s) {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length && (s.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

// Strict, bounded JSON subset parser: objects and strings only.
// Rejects duplicate keys, arrays, numbers, literals, excess depth and NUL. Never uses eval.
function parseStrict(src) {
  let i = 0;
  const bad = () => { throw new SyntaxError('x'); };
  const ws = () => { while (i < src.length && (src[i] === ' ' || src[i] === '\t' || src[i] === '\n' || src[i] === '\r')) i++; };
  function str() {
    if (src[i] !== '"') bad();
    i++;
    let out = '';
    for (;;) {
      if (i >= src.length) bad();
      const ch = src[i], code = src.charCodeAt(i);
      if (ch === '"') { i++; return out; }
      if (code < 0x20) bad();
      if (ch === '\\') {
        const e = src[i + 1];
        const simple = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
        if (e !== undefined && Object.hasOwn(simple, e)) { out += simple[e]; i += 2; }
        else if (e === 'u') {
          const hex = src.slice(i + 2, i + 6);
          if (!/^[0-9A-Fa-f]{4}$/.test(hex)) bad();
          const unit = parseInt(hex, 16);
          if (unit === 0) bad();
          out += String.fromCharCode(unit); i += 6;
        } else bad();
      } else { out += ch; i++; }
      if (out.length > MAX_REPLY_BYTES) bad();
    }
  }
  function obj(depth) {
    if (depth > MAX_DEPTH) bad();
    i++; // '{'
    const result = Object.create(null), seen = new Set();
    ws();
    if (src[i] === '}') { i++; return result; }
    for (;;) {
      ws();
      const key = str();
      if (seen.has(key) || seen.size >= MAX_KEYS) bad();
      seen.add(key);
      ws();
      if (src[i] !== ':') bad();
      i++;
      const value = val(depth);
      Object.defineProperty(result, key, { value, enumerable: true, writable: true, configurable: true });
      ws();
      if (src[i] === ',') { i++; continue; }
      if (src[i] === '}') { i++; return result; }
      bad();
    }
  }
  function val(depth) {
    ws();
    if (src[i] === '"') return str();
    if (src[i] === '{') return obj(depth + 1);
    return bad();
  }
  ws();
  if (src[i] !== '{') bad();
  const top = val(0);
  ws();
  if (i !== src.length) bad();
  return top;
}

export function createKiroHandoff(request, requestId) {
  if (!request || typeof request !== 'object' || !Object.isFrozen(request) ||
      typeof request.text !== 'string' || !request.text.trim() || request.text.includes('\0') ||
      !['build', 'learn'].includes(request.mode) ||
      !Number.isSafeInteger(request.revision) || request.revision < 0 ||
      !request.project || typeof request.project !== 'object') fail('request');
  if (typeof requestId !== 'string' || !ID_RE.test(requestId)) fail('id');
  const replyShape = request.mode === 'build'
    ? 'a JSON object (not a string) with exactly the four fields format, machineId, summary and source, exactly as the earlier BUILD MODE instructions describe'
    : 'one JSON string containing plain-text hints or explanations (at most 100,000 characters, no complete replacement program)';
  const text = [
    request.text,
    'MANUAL RETURN CONTRACT (overrides any earlier instruction about the shape of the whole answer):',
    'Answer with exactly one JSON object and nothing else. It has exactly these four fields:',
    `{"format":${JSON.stringify(HANDOFF_FORMAT)},"requestId":${JSON.stringify(requestId)},"mode":${JSON.stringify(request.mode)},"reply":...}`,
    `The "reply" value is ${replyShape}.`,
    request.mode === 'build'
      ? 'The format "second-life-source-v1" belongs only to the nested reply object. The outer envelope format is the one shown above.'
      : 'Do not return source code as a staged replacement.',
    'No duplicate keys, no extra fields, no arrays, numbers or null, no NUL characters. At most one json code fence may wrap the object. Total size at most 120,000 bytes.',
  ].join('\n\n');
  const handoff = Object.freeze({ request, requestId, text });
  issued.add(handoff);
  return handoff;
}

export function parseKiroHandoffReply(text, handoff) {
  if (!handoff || typeof handoff !== 'object' || !issued.has(handoff)) fail('handoff');
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_REPLY_BYTES || text.includes('\0')) fail('size');
  if (utf8Length(text) > MAX_REPLY_BYTES) fail('size');
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?[ \t]*\n([\s\S]*?)\n```$/);
  let env;
  try { env = parseStrict(fenced ? fenced[1] : trimmed); } catch { fail('reply'); }
  const keys = Object.keys(env);
  if (keys.length !== ENVELOPE_KEYS.length || !ENVELOPE_KEYS.every(k => Object.hasOwn(env, k))) fail('reply');
  if (env.format !== HANDOFF_FORMAT) fail('reply');
  if (env.requestId !== handoff.requestId || env.mode !== handoff.request.mode) fail('binding');
  const { request } = handoff;
  if (request.mode === 'learn') {
    const reply = env.reply;
    if (typeof reply !== 'string' || !reply.trim() || reply.length > MAX_LEARN_CHARS || reply.includes('\0')) fail('learn');
    return Object.freeze({ kind: 'learn', text: reply, request });
  }
  if (!env.reply || typeof env.reply !== 'object') fail('build');
  let proposal;
  try { proposal = parseKiroProposal(JSON.stringify(env.reply), request); } catch { fail('build'); }
  return Object.freeze({ kind: 'build', text: JSON.stringify(env.reply, null, 2), proposal, request });
}
```

Not executed or tested. I only wrote it against the supplied files.

**Integration**
- Create the handoff from the frozen object `prepareKiroRequest` returns. The workbench's `Object.freeze({...prepared, contextPath, entryPath, contextIsCurrent})` also qualifies. Pass a fresh `randomId()` value that matches `[A-Za-z0-9_-]{16,80}`. Note that `crypto.randomUUID()` has 36 characters and fits.
- Show and copy `handoff.text`. Show the parsed `text` with an "external, unverified reply" label, and render it with `textContent`.
- Call `parseKiroHandoffReply` only after the UI's own checks pass: `requestIsCurrent`, `contextIsCurrent`, and an unchanged mode and opt-ins. On success, discard the handoff, reset the approval checkbox, and keep `proposal` for the existing `approvedProposalSource` path. After any outcome other than a retryable parse error, drop the handoff reference so a repeat import fails.
- The module keeps no consumed-state flag. A `WeakSet` records handoffs made by `createKiroHandoff`, so objects forged to look like handoffs are refused. The UI must still discard the handoff after import.
- `parseKiroProposal` runs unchanged on `JSON.stringify(reply)`. Its errors are replaced with a fixed message, so hostile text is never echoed.
- Tests should cover these cases:
  - duplicate keys at both levels, and `\u0000`
  - arrays, numbers, `null` and nesting deeper than two levels
  - Unicode over the 120,000-byte limit while under 120,000 characters
  - the 100,000-character Learn cap
  - a wrong ID, a wrong mode, and a reply from an earlier handoff
  - repeated import
  - a Build reply to a Learn request, and the reverse
  - a hand-built handoff object
  - zero network calls on the hosted page

**Security notes**
- The requestId binds a reply to one prepared request. It does not show that Kiro wrote the reply, and anyone can type it. Keep the "external/unverified" label and the human approval step.
- The module never acts on pasted content. Summaries and Learn text are display-only. Do not turn URLs or commands in them into links or actions.
- The parser accepts only strings and objects, so number, array and literal handling cannot cause surprises. It rejects duplicate keys, which `JSON.parse` would silently collapse. Objects are null-prototype and set with `defineProperty`, so a `__proto__` key cannot change a prototype.
- Size checks run before parsing. Bytes are counted without allocating, and depth, key count and string length are all capped.
- The fence regex is applied only to input already capped at 120,000 characters.
- The `issued` WeakSet and the frozen request keep a caller from getting a different handoff or request accepted. They do not stop a UI bug that holds a stale handoff. The UI must still invalidate it on any change.
- Clipboard use, copy failures, the stale-resolve guards and the approve step stay in the UI. This module has no I/O.