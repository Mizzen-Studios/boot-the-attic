import { prepareKiroRequest, requestIsCurrent, parseKiroProposal, approvedProposalSource } from './kiro-proposals.mjs';
import { createKiroHandoff, parseKiroHandoffReply } from './kiro-handoff.mjs';

// Bounded, display-only line comparison. Never supplies source to Apply.
export function sourceLineDiff(before, after) {
  const oldLines = before === '' ? [] : before.split('\n'), newLines = after === '' ? [] : after.split('\n');
  let prefix = 0, suffix = 0;
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) prefix++;
  while (suffix < oldLines.length - prefix && suffix < newLines.length - prefix && oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]) suffix++;
  const a = oldLines.slice(prefix, oldLines.length - suffix), b = newLines.slice(prefix, newLines.length - suffix);
  const coarse = (a.length + 1) * (b.length + 1) > 160000, ops = [];
  let oldNo = 1, newNo = 1, added = 0, removed = 0;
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
  const display = [];
  for (let i = 0; i < ops.length;) {
    if (ops[i].kind !== ' ') { display.push(ops[i++]); continue; }
    let end = i; while (end < ops.length && ops[end].kind === ' ') end++;
    const startKeep = i === 0 ? 0 : Math.min(2,end-i), endKeep = end === ops.length ? 0 : Math.min(2,end-i-startKeep);
    if (end-i <= startKeep+endKeep) display.push(...ops.slice(i,end));
    else { display.push(...ops.slice(i,i+startKeep)); display.push({skip:end-i-startKeep-endKeep}); display.push(...ops.slice(end-endKeep,end)); }
    i=end;
  }
  const visible = value => Array.from(value, char => {
    const code = char.codePointAt(0);
    if (code === 13) return '␍';
    if ((code < 32 && code !== 9) || (code >= 127 && code <= 159) || code === 0x061c || (code >= 0x200b && code <= 0x200f) || (code >= 0x2028 && code <= 0x202e) || (code >= 0x2060 && code <= 0x206f) || code === 0xfeff || (code >= 0xd800 && code <= 0xdfff)) return `[U+${code.toString(16).toUpperCase().padStart(4,'0')}]`;
    return char;
  }).join('');
  const finalNewline = before.endsWith('\n') === after.endsWith('\n') ? '' : after.endsWith('\n') ? ' · final newline added' : ' · final newline removed';
  let text = '     OLD → NEW | SOURCE\n', truncated = false;
  for (const row of display) {
    const line = row.skip ? `… ${row.skip} unchanged lines …\n` : `${row.kind} ${row.oldNo ?? '–'} → ${row.newNo ?? '–'} | ${visible(row.value)}\n`;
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

// The pairing token and all context live in this tab's memory, never browser storage.
export function createKiroWorkbench({snapshot, applySource, build, releaseKeyboard, onOpen, restoreEditorFocus, document: doc = document, fetch: fetcher = fetch, randomId = () => crypto.randomUUID(), copyText = text => globalThis.navigator?.clipboard?.writeText(text) || Promise.reject(Error('Clipboard unavailable'))}) {
  const $ = id => doc.getElementById(id);
  // Never send the local control secret to a hosted/static origin, even if a
  // visitor manually triggers a disabled control. This is not a service probe.
  const localPage = doc.location?.protocol === 'http:' && doc.location?.hostname === '127.0.0.1';
  const localMode = 'Local page · private service not yet verified. Pair only with the token from the file named by serve_kiro.py.';
  const staticMode = 'Use your own Kiro app: copy a reviewed request, then paste its reply here. Manual handoff, not in-browser sign-in or chat. Check your account and free credits in Kiro.';
  $('kiroServiceMode').textContent = localPage ? localMode : staticMode;
  let token = '', epoch = 0, busy = false, ready = false, blocked = false;
  let connectionState = 'unpaired', loginState = 'not_started', loginTimer = null;
  let prepared = null, proposal = null, undo = null, contextIsCurrent = null, sendingEpoch = null;
  let handoff = null, handoffApproved = false, handoffEpoch = 0, copying = false, manualReplyReceived = false;
  const note = text => { $('kiroStatus').textContent = text; };
  const loginPending = () => ['starting', 'awaiting_browser', 'status_unknown'].includes(loginState);
  function clearLoginDisplay() {
    clearTimeout(loginTimer); loginTimer = null;
    $('kiroDevice').hidden = true;
    $('kiroDeviceLink').removeAttribute('href'); $('kiroDeviceCode').textContent = '';
  }
  function sendBlocker() {
    if (handoff) return handoffApproved ? 'Paste the matching Kiro reply below to review it locally.' : 'Approve and copy to your own Kiro. This page does not send requests or verify your credits.';
    if (manualReplyReceived) return 'Reply imported. Review it below; prepare a new request to ask Kiro again.';
    if (!localPage) return 'Prepare a request, then review and copy it to your own Kiro app.';
    if (blocked) return 'Sending is blocked because private worker cleanup is uncertain. Stop the private server before restarting.';
    if (busy) return 'A Kiro action is in progress. No additional request can be sent.';
    if (!prepared) return 'Prepare and review a request before approving sharing.';
    if (!ready) return 'Request prepared locally. Connect your own Kiro account in the account controls above before sending.';
    if (!$('kiroShare').checked) return 'Review the exact text above, then check the sharing approval to enable Send once.';
    return '';
  }
  function contextMatches(check = contextIsCurrent) {
    try { return !check || !!check(); } catch { return false; }
  }
  function contextCurrent() {
    if (contextMatches()) return true;
    invalidate();
    note('The captured context changed. Prepare a fresh contextual question before sharing. Nothing was sent.');
    return false;
  }
  let diffBefore = null, diffAfter = null, diffSummary = '';
  function controls() {
    if (proposal && (diffBefore !== proposal.request.project.source || diffAfter !== proposal.source)) {
      // Textareas normalize CRLF; compare the raw snapshots that Apply actually uses.
      diffBefore = proposal.request.project.source; diffAfter = proposal.source;
      const diff = sourceLineDiff(diffBefore, diffAfter);
      diffSummary = diff.summary; $('kiroDiff').textContent = diff.text;
      $('kiroFullSource').open = diff.truncated || diff.coarse;
    }
    if (proposal) {
      const summary = diffSummary + (!contextMatches(proposal.request.contextIsCurrent) || !requestIsCurrent(proposal.request, snapshot().project, snapshot().revision) ? ' · source or context changed; prepare again' : '');
      if ($('kiroDiffSummary').textContent !== summary) $('kiroDiffSummary').textContent = summary;
    }
    $('kiroServiceMode').textContent = !localPage ? staticMode : token && connectionState !== 'unpaired' ? 'Private service paired · ' + (ready ? 'text-only account session connected.' : 'account session not ready. Use the status and account controls below.') : localMode;
    const sending=busy&&sendingEpoch===epoch, locked=busy||copying;
    $('kiroCapability').textContent=!localPage?'Native Kiro · manual handoff':blocked?'Blocked · cleanup uncertain':sending?'Request in progress':ready?'Private account connected':busy?(connectionState==='unpaired'?'Checking private service…':'Checking account…'):token&&connectionState!=='unpaired'?'Private service paired':'Private service required';
    const manualRoute = !!handoff || manualReplyReceived || !localPage;
    const phases = manualRoute
      ? [['kiroPreparePhase','01 Prepare',!prepared&&!manualReplyReceived],['kiroReviewPhase','02 Review & copy',!!prepared&&!handoffApproved],['kiroSendPhase','03 Review reply',manualReplyReceived||!!prepared&&handoffApproved]]
      : [['kiroPreparePhase','01 Prepare',!prepared&&!sending],['kiroReviewPhase','02 Review',!!prepared&&!sending&&(!ready||!$('kiroShare').checked)],['kiroSendPhase','03 Send once',sending||!!prepared&&ready&&$('kiroShare').checked]];
    for(const [id,label,current] of phases){$(id).textContent=label;if(current)$(id).setAttribute('aria-current','step');else $(id).removeAttribute('aria-current');}
    $('kiroPrepare').hidden = !localPage;
    $('kiroSend').hidden = manualRoute;
    $('kiroPreviewHelp').textContent = manualReplyReceived ? 'Request completed. Review the imported reply below.' : prepared ? 'Review exactly what you will share. Nothing has been sent by this page.' : 'Prepare a request to review its exact text. Nothing is sent.';
    $('kiroShareTitle').textContent = manualRoute ? '3. Copy to Kiro' : '3. Approve sharing and send once';
    const state=snapshot(),reviewRequest=proposal?.request,review=reviewRequest?.project || state.project;
    const contextPath=state.contextPath || state.project.files?.find(file=>file.id===state.project.activeFileId)?.path || 'current source';
    const targetPath=reviewRequest?.contextPath || review.files?.find(file=>file.id===review.activeFileId)?.path || contextPath;
    const entryPath=reviewRequest?.entryPath || review.files?.find(file=>file.id===review.entryFileId)?.path || state.entryPath || contextPath;
    $('kiroFileContext').textContent=`Current file: ${contextPath}. Build entry: ${state.entryPath || entryPath} and its included files.`;
    $('kiroReplacementTarget').textContent=`Replaces only ${targetPath}; Build & run uses ${entryPath}. Other files and saved copies stay unchanged. Model output may not compile.`;
    $('kiroApply').setAttribute('aria-label',`Apply source replacement to ${targetPath} only`);
    $('kiroApplyRun').setAttribute('aria-label',`Apply source replacement to ${targetPath}, then build and run entry ${entryPath} locally`);
    $('kiroPair').disabled = !localPage || locked || blocked || !!token;
    $('kiroToken').disabled = !localPage || locked || blocked || !!token;
    $('kiroLogin').disabled = locked || blocked || !token || loginPending() || ['completed_not_verified', 'failed', 'expired'].includes(loginState) || connectionState !== 'disconnected';
    $('kiroConnect').disabled = locked || blocked || !token || loginPending() || ready;
    $('kiroRefresh').disabled = locked || blocked || !token;
    $('kiroDisconnect').disabled = !token;
    $('kiroForget').disabled = !token;
    $('kiroPrepare').disabled = locked;
    $('kiroPrepareHandoff').disabled = locked;
    for (const id of ['kiroInstruction', 'kiroMode', 'kiroIncludeSource', 'kiroIncludeDiagnostics']) $(id).disabled = locked;
    $('kiroShare').disabled = locked || blocked || !prepared;
    $('kiroHandoff').hidden = !handoff;
    $('kiroCopyHandoff').disabled = locked || blocked || !handoff || !$('kiroShare').checked;
    $('kiroHandoffReply').disabled = locked || !handoffApproved;
    $('kiroImportHandoff').disabled = locked || !handoffApproved || !handoff || !$('kiroHandoffReply').value.trim();
    $('kiroDiscardHandoff').disabled = busy || !handoff;
    const reason = sendBlocker();
    $('kiroSend').disabled = !!reason;
    $('kiroSendHelp').textContent = reason || 'Approved for this exact request. Send once will use only verified free credits; no automatic retry.';
    $('kiroApply').disabled = locked || snapshot().runtimeBusy || !proposal || !contextMatches(proposal.request.contextIsCurrent) || !requestIsCurrent(proposal.request, snapshot().project, snapshot().revision);
    $('kiroApplyRun').disabled = $('kiroApply').disabled;
    $('kiroUndo').disabled = locked || snapshot().runtimeBusy || !undo || !requestIsCurrent(undo, snapshot().project, snapshot().revision);
  }
  function clearProposal() {
    proposal = null; diffBefore = diffAfter = null; $('kiroReview').hidden = true; $('kiroApprove').checked = false;
    $('kiroBefore').value = $('kiroAfter').value = ''; $('kiroSummary').textContent = '';
    $('kiroDiffSummary').textContent = ''; $('kiroDiff').textContent = '';
    $('kiroFullSource').open = false;
  }
  function invalidate() {
    prepared = null; $('kiroPreview').value = ''; $('kiroShare').checked = false;
    handoff = null; handoffApproved = false; copying = false; manualReplyReceived = false; handoffEpoch++;
    $('kiroHandoffReply').value = '';
    clearProposal(); controls();
  }
  function reflectState(data) {
    clearLoginDisplay();
    connectionState = String(data?.state || 'unavailable');
    loginState = String(data?.login?.state || 'not_started');
    if (connectionState === 'cleanup_unconfirmed' || loginState === 'cleanup_unconfirmed') blocked = true;
    ready = !blocked && !loginPending() && connectionState === 'ready';
    note(`${String(data?.state || 'unavailable').replaceAll('_', ' ')}${data?.freeCredits == null ? '' : ' · ' + data.freeCredits + ' reported free credits'}. No automatic requests or paid fallback.`);
    if (loginState === 'starting') note('Starting private Builder ID sign-in. No model request has been sent.');
    if (loginState === 'awaiting_browser') {
      const login = data.login;
      // Match the server's strict Builder ID allowlist. Never follow arbitrary CLI output.
      const match = typeof login.url === 'string' && /^https:\/\/view\.awsapps\.com\/start\/?#\/device(?:\?user_code=([A-Z0-9]{4}-[A-Z0-9]{4}))?$/.exec(login.url);
      if (!match || (login.code != null && !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(login.code)) || (match[1] && login.code && match[1] !== login.code)) {
        loginState = 'status_unknown'; ready = false;
        throw Error('Unsupported sign-in address or mismatched device code. Cancel / disconnect before trying again.');
      }
      $('kiroDeviceLink').href = login.url;
      $('kiroDeviceCode').textContent = login.code || match[1] || 'Use the code shown by the private CLI.';
      $('kiroDevice').hidden = false;
      note('Continue at AWS Builder ID and check the code and Kiro app. This page never asks for your account credentials.');
    }
    if (loginState === 'completed_not_verified') note('Sign-in finished. Choose Connect saved login to verify your free account and text-only session. No model request has been sent.');
    if (loginState === 'failed' || loginState === 'expired') note(`Sign-in ${loginState}. No automatic retry. Cancel / disconnect before starting a fresh sign-in.`);
    if (data?.lastFailure?.message) note(String(data.lastFailure.message));
    if (blocked) note('Private worker cleanup is uncertain. Stop the private server before restarting.');
    controls();
    if (!blocked && ['starting', 'awaiting_browser'].includes(loginState)) {
      const current = epoch;
      loginTimer = setTimeout(async () => {
        loginTimer = null;
        if (current !== epoch || !token) return;
        try { const next = await api('status'); if (current === epoch && token) reflectState(next); }
        catch (error) {
          if (current === epoch) {
            clearLoginDisplay(); loginState = 'status_unknown'; ready = false;
            note(error.message + ' Sign-in status is uncertain. Check account status or Cancel / disconnect; nothing was retried.'); controls();
          }
        }
      }, 1500);
    }
  }
  async function api(route, body) {
    if (!localPage) throw Error(staticMode);
    const response = await fetcher('/api/kiro/' + route, {method: body === undefined ? 'GET' : 'POST', cache: 'no-store', credentials: 'omit', headers: {Authorization: 'Bearer ' + token, ...(body === undefined ? {} : {'Content-Type':'application/json'})}, body: body === undefined ? undefined : JSON.stringify(body)});
    if (!(response.headers.get('Content-Type') || '').includes('application/json')) throw Error('This workroom has no private Kiro service. Open the room from serve_kiro.py on your own Linux computer. The hosted preview cannot sign in to Kiro.');
    const value = await response.json();
    if (!response.ok) {
      if (['cleanup_unconfirmed_stop_server', 'login_cleanup_timeout'].includes(value.error)) blocked = true;
      throw Error(blocked ? 'Private worker cleanup is uncertain. Stop the private server before restarting.' : String(value.message || value.error || 'Kiro request failed.'));
    }
    return value;
  }
  function showPanel(opening, {restoreFocus = false} = {}) {
    releaseKeyboard(); $('kiroPanel').hidden = !opening;
    $('workbenchScreen').classList[opening ? 'add' : 'remove']('kiro-open');
    // Keep the navigation label and brand mark stable; aria-expanded conveys state.
    $('kiroToggle').setAttribute('aria-expanded', String(opening));
    if (opening) { onOpen(); $('kiroInstruction').focus(); }
    else if (restoreFocus) { if(restoreEditorFocus)restoreEditorFocus();else $('source').focus(); }
  }
  $('kiroToggle').addEventListener('click', () => showPanel($('kiroPanel').hidden, {restoreFocus: true}));
  $('skipEditor').addEventListener('click', () => showPanel(false, {restoreFocus: true}));
  $('kiroPair').addEventListener('click', async () => {
    if (!localPage) { $('kiroToken').value = ''; return note(staticMode); }
    if (busy || blocked || token) return;
    const candidate = $('kiroToken').value.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(candidate)) return note('Use the 43-character local pairing token, never your Kiro credentials.');
    token = candidate; $('kiroToken').value = ''; ready = false; busy = true;
    const current = ++epoch; controls();
    try { const result = await api('status'); if (current === epoch) reflectState(result); }
    catch (error) { if (current === epoch) { token = ''; note(error.message); } }
    finally { if (current === epoch) { busy = false; controls(); } }
  });
  async function accountAction(route) {
    if (busy || blocked || !token) return;
    if (route === 'login' && $('kiroLogin').disabled) return;
    const current = ++epoch; clearLoginDisplay(); busy = true; ready = false; invalidate();
    note(route === 'login' ? 'Starting your private Builder ID sign-in…' : 'Checking private account status. No model request will be sent.');
    try { const result = await api(route, route === 'status' ? undefined : {}); if (current === epoch) reflectState(result); }
    catch (error) {
      if (current === epoch) { clearLoginDisplay(); loginState = 'status_unknown'; note(error.message + ' Check account status or Cancel / disconnect before trying again.'); }
    } finally { if (current === epoch) { busy = false; controls(); } }
  }
  $('kiroLogin').addEventListener('click', () => accountAction('login'));
  $('kiroRefresh').addEventListener('click', () => accountAction('status'));
  $('kiroConnect').addEventListener('click', async () => {
    if (busy || blocked || !token || loginPending() || ready) return;
    clearLoginDisplay();
    const current = ++epoch; busy = true; ready = false; controls(); note('Verifying saved login, free credits and the text-only session…');
    try { const result = await api('connect', {}); if (current === epoch) reflectState(result); }
    catch (error) { if (current === epoch) note(error.message); }
    finally { if (current === epoch) { busy = false; controls(); } }
  });
  async function disconnect(forget = false) {
    const current = ++epoch; clearLoginDisplay(); ready = false; busy = true; invalidate();
    const cancellation = token ? api('disconnect', {}) : Promise.resolve(null);
    if (forget) {
      token = ''; $('kiroToken').value = ''; $('kiroInstruction').value = ''; $('kiroResponse').textContent = '';
      $('kiroReply').open = false; contextIsCurrent = null;
      $('kiroIncludeSource').checked = $('kiroIncludeDiagnostics').checked = false;
      undo = null;
    }
    try { await cancellation; if (current === epoch) { connectionState = forget ? 'unpaired' : 'disconnected'; loginState = 'not_started'; note(forget ? 'Unpaired. Saved login remains in the private profile.' : 'Disconnected. Pending replies were discarded. Saved login remains.'); } }
    catch (error) { if (current === epoch) { blocked = true; note(error.message + ' Stop the private server if cancellation is uncertain.'); } }
    finally { if (current === epoch) { busy = false; controls(); } }
  }
  $('kiroDisconnect').addEventListener('click', () => disconnect());
  $('kiroForget').addEventListener('click', () => disconnect(true));
  for (const id of ['kiroInstruction', 'kiroMode', 'kiroIncludeSource', 'kiroIncludeDiagnostics']) $(id).addEventListener(id === 'kiroInstruction' ? 'input' : 'change', () => {
    if (id === 'kiroInstruction') contextIsCurrent = null; // Explicit user editing takes ownership of the draft text.
    invalidate();
  });
  $('kiroShare').addEventListener('change', controls);
  function prepareRequest(manual = false) {
    // Hosted pages cannot send: always produce the usable, request-bound handoff.
    manual = manual || !localPage;
    if (busy || copying || !contextCurrent()) return;
    invalidate();
    try {
      const state = snapshot();
      prepared = Object.freeze({...prepareKiroRequest({...state, mode:$('kiroMode').value, instruction:$('kiroInstruction').value, includeSource:$('kiroIncludeSource').checked, includeDiagnostics:$('kiroIncludeDiagnostics').checked}),contextPath:state.contextPath,entryPath:state.entryPath,contextIsCurrent});
      if (manual) handoff = createKiroHandoff(prepared, randomId());
      $('kiroPreview').value = handoff ? handoff.text : prepared.text;
      note(manual ? 'Manual handoff prepared. Review all text, then approve and copy it to your own native Kiro session. Nothing is sent by this page.' : 'Review the exact text below, then approve sharing for this request. Nothing has been sent.');
    } catch (error) { invalidate(); note(error.message); }
    controls();
  }
  $('kiroPrepare').addEventListener('click', () => prepareRequest(false));
  $('kiroPrepareHandoff').addEventListener('click', () => prepareRequest(true));
  $('kiroCopyHandoff').addEventListener('click', async () => {
    if (busy || copying || blocked || !handoff || !$('kiroShare').checked || !contextCurrent()) return;
    const current = handoff, state = snapshot();
    if (!requestIsCurrent(current.request, state.project, state.revision)) { invalidate(); return note('The project changed. Prepare a fresh handoff before copying.'); }
    const generation = ++handoffEpoch;
    $('kiroShare').checked = false; copying = true; controls();
    let copied = false;
    try { await copyText(current.text); copied = true; } catch { /* Never echo clipboard errors. Manual copying is still possible. */ }
    if (generation !== handoffEpoch || current !== handoff) return;
    copying = false;
    if (!contextMatches(current.request.contextIsCurrent) || !requestIsCurrent(current.request, snapshot().project, snapshot().revision)) {
      invalidate(); return note(copied ? 'The reviewed text was copied, but the project or context changed. Prepare a fresh handoff; this reply cannot be imported.' : 'The project or context changed. Prepare a fresh handoff. Nothing was sent.');
    }
    handoffApproved = true;
    if (!copied) { $('kiroPreview').focus(); $('kiroPreview').select?.(); }
    note(copied ? 'Request copied, not sent. Paste it into your native Kiro session after checking your account and credits. Paste the returned JSON below; its author cannot be verified here.' : 'Clipboard unavailable. Copy the reviewed text above manually, then paste it into your native Kiro session. This page sends nothing and cannot verify the returned author.');
    controls();
    if (copied) $('kiroHandoffReply').focus();
  });
  $('kiroHandoffReply').addEventListener('input', () => { clearProposal(); controls(); });
  $('kiroImportHandoff').addEventListener('click', () => {
    if (busy || copying || !handoff || !handoffApproved || !contextCurrent()) return;
    const current = handoff, state = snapshot();
    if (!requestIsCurrent(current.request, state.project, state.revision)) { invalidate(); return note('The project changed. Prepare a fresh handoff. The pasted reply cannot replace newer work.'); }
    clearProposal();
    try {
      const reply = parseKiroHandoffReply($('kiroHandoffReply').value, current);
      if (!contextMatches(current.request.contextIsCurrent) || !requestIsCurrent(current.request, snapshot().project, snapshot().revision)) throw Error('The project or captured context changed. Prepare a fresh handoff.');
      $('kiroResponse').textContent = reply.text; $('kiroReply').open = true;
      $('kiroReplyOrigin').textContent = 'Externally pasted reply · author unverified. The request ID matches this tab only; it is not proof of Kiro authorship.';
      handoff = null; handoffApproved = false; manualReplyReceived = true; handoffEpoch++; prepared = null;
      $('kiroShare').checked = false; $('kiroHandoffReply').value = '';
      if (reply.kind === 'build') {
        proposal = reply.proposal;
        $('kiroReview').hidden = false; $('kiroSummary').textContent = proposal.summary;
        $('kiroBefore').value = current.request.project.source; $('kiroAfter').value = proposal.source;
        note('External source proposal staged for review only. Review the exact replacement and separately approve it. Nothing was applied, compiled or run.');
      } else note('External learning feedback shown as text only. Nothing was applied or run; type and test your own solution.');
      $('kiroReplyOrigin').focus();
    } catch (error) { note(error.message); }
    controls();
  });
  $('kiroDiscardHandoff').addEventListener('click', () => {
    if (busy || !handoff) return;
    invalidate(); note('Manual handoff discarded. No connection or source change was made. Copied text remains on your clipboard.');
    $('kiroPrepareHandoff').focus();
  });
  $('kiroSend').addEventListener('click', async () => {
    if (!contextCurrent()) return;
    const reason = sendBlocker();
    if (reason) { controls(); return note(reason); }
    const request = prepared, state = snapshot();
    if (!requestIsCurrent(request, state.project, state.revision)) { invalidate(); return note('The project changed. Prepare and review a fresh request before sharing.'); }
    const current = ++epoch; busy = true; sendingEpoch = current; clearProposal(); $('kiroShare').checked = false;
    $('kiroResponse').textContent = ''; controls(); note('Checking free credits and requesting one response. No automatic retry.');
    try {
      const result = await api('prompt', {text:request.text, requestId:randomId(), consent:true});
      if (current !== epoch) return;
      if (typeof result.text !== 'string' || result.text.length > 100000) throw Error('Invalid response. Nothing was applied.');
      $('kiroResponse').textContent = result.text;
      $('kiroReplyOrigin').textContent = 'Private-service reply. Model content is untrusted and requires your review.';
      // Reveal completed text without opening a hidden panel or moving focus.
      $('kiroReply').open = true;
      reflectState(result.status);
      if (!contextMatches(request.contextIsCurrent)) { note('The captured context changed while Kiro replied. Answer is shown only as text; nothing can be applied.'); return; }
      if (request.mode !== $('kiroMode').value) { note('Mode changed while Kiro replied. Answer is shown only as text; nothing can be applied.'); return; }
      if (request.mode === 'build') {
        proposal = parseKiroProposal(result.text, request);
        $('kiroReview').hidden = false; $('kiroSummary').textContent = proposal.summary;
        $('kiroBefore').value = request.project.source; $('kiroAfter').value = proposal.source;
        note(requestIsCurrent(request, snapshot().project, snapshot().revision)
          ? 'Source proposal ready for review. It has not been compiled, applied or run.'
          : 'The project changed while Kiro replied. Proposal shown for reference; applying it is blocked.');
      } else note('Learning feedback only. Your source is unchanged. Type and test your own solution.');
      if (result.notice) note(String(result.notice));
    } catch (error) {
      if (current === epoch) { ready = false; note(error.message + ' No automatic retry.'); }
    } finally { if (current === epoch) { prepared = null; busy = false; sendingEpoch = null; controls(); } }
  });
  async function apply(run) {
    if (busy || copying || !proposal || snapshot().runtimeBusy) return;
    try {
      if (!contextMatches(proposal.request.contextIsCurrent)) throw Error('The captured context changed. Prepare a fresh contextual question; this reply cannot be applied.');
      const state = snapshot();
      const source = approvedProposalSource(proposal, state.project, state.revision, $('kiroApprove').checked);
      const previous = state.project.source;
      applySource(source); // Synchronous local editor mutation, never Kiro tools.
      const after = snapshot(); undo = Object.freeze({project:after.project, revision:after.revision, source:previous});
      invalidate(); note(`Approved source applied locally to ${state.contextPath || state.project.files?.find(file=>file.id===state.project.activeFileId)?.path || 'the current file'}, still unsaved.${run?` Building entry ${after.entryPath || after.project.files?.find(file=>file.id===after.project.entryFileId)?.path || 'source'} locally.`:' Save/export your project to keep it.'}`);
      if (run) { await build(after); }
    } catch (error) { note(error.message); }
    controls();
  }
  $('kiroApply').addEventListener('click', () => apply(false));
  $('kiroApplyRun').addEventListener('click', () => apply(true));
  $('kiroUndo').addEventListener('click', () => {
    if (busy || copying || !undo) return;
    if (snapshot().runtimeBusy) return note('Wait for the build to finish or stop it before undoing source.');
    const state = snapshot();
    if (!requestIsCurrent(undo, state.project, state.revision)) return note('The project changed after applying. Undo will not overwrite newer work.');
    try { applySource(undo.source); undo = null; invalidate(); note('Previous source restored locally. Running code is unchanged; rebuild when ready.'); }
    catch (error) { note(error.message); }
  });
  function prepareContextRequest({mode = 'learn', instruction, isCurrent = null}, confirm) {
    if(busy||blocked){note('Finish the pending Kiro request or resolve the blocked connection before preparing a contextual question.');return false;}
    if (!['build', 'learn'].includes(mode) || typeof instruction !== 'string' || (isCurrent != null && typeof isCurrent !== 'function')) return false;
    if (!contextMatches(isCurrent)) { note('The captured context changed. Prepare a fresh contextual question. Nothing was sent.'); return false; }
    if($('kiroInstruction').value.trim() && $('kiroInstruction').value!==instruction && !confirm('Replace the current unsent Kiro instruction with this contextual question? Nothing will be sent.'))return false;
    invalidate(); contextIsCurrent = isCurrent; $('kiroMode').value=mode; $('kiroInstruction').value=instruction;
    $('kiroIncludeSource').checked=false; $('kiroIncludeDiagnostics').checked=false;
    showPanel(true);
    if (!localPage) {
      prepareRequest(true);
      if (!handoff) return false;
      note('Question ready. Review, approve and copy to Kiro; paste its reply here. Extra source and diagnostics are off.');
    } else note('Question prepared locally. Choose native Kiro or prepare a private-service request. Nothing has been sent.');
    controls();return true;
  }
  controls();
  return {setOpen: showPanel,
    availability:()=>({ready,busy,blocked}),
    prepareContextRequest,
    prepareLearningQuestion(instruction,confirm){
      return prepareContextRequest({mode:'learn',instruction},confirm);
    },changed() {
    if (!contextCurrent()) return;
    // Source edits never share fresh context implicitly or authorize a stale reply.
    if (prepared && !requestIsCurrent(prepared, snapshot().project, snapshot().revision)) { invalidate(); note('The project changed. Prepare and review a fresh request before sharing.'); }
    if (proposal && !requestIsCurrent(proposal.request, snapshot().project, snapshot().revision)) $('kiroApprove').checked = false;
    controls();
  }};
}
