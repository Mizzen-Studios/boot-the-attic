import { isLocalKiroPage, isKiroPreviewPage, fetchKiroService } from './kiro-transport.mjs';
import { prepareKiroRequest, requestIsCurrent, parseKiroProposal, approvedProposalSource } from './kiro-proposals.mjs';
import { createKiroHandoff, parseKiroHandoffReply } from './kiro-handoff.mjs';

import { sourceLineDiff } from './source-line-diff.mjs';
export { sourceLineDiff };

// The pairing token and all context live in this tab's memory, never browser storage.
export function createKiroWorkbench({snapshot, applySource, build, releaseKeyboard, onOpen, restoreEditorFocus, lessonDraft = null, document: doc = document, fetch: fetcher = fetch, randomId = () => crypto.randomUUID(), copyText = text => globalThis.navigator?.clipboard?.writeText(text) || Promise.reject(Error('Clipboard unavailable'))}) {
  const $ = id => doc.getElementById(id);
  // Pairing is explicit and requests go directly to loopback, never to Vercel.
  const preview = isKiroPreviewPage(doc.location);
  const canPair = preview || isLocalKiroPage(doc.location);
  const localMode = preview ? 'Start the local Kiro companion with preview access enabled, then pair this tab. Your browser may ask for loopback access.' : 'Local page · private service not yet verified. Pair only with the token from the file named by serve_kiro.py.';
  const staticMode = 'Use your own Kiro app: copy a reviewed request, then paste its reply here. Manual handoff, not in-browser sign-in or chat. Check your account and free credits in Kiro.';
  $('kiroServiceMode').textContent = canPair ? localMode : staticMode;
  const setContextOpen = open => {
    $('kiroContextOptions').hidden = !open;
    $('kiroContextToggle').setAttribute('aria-expanded', String(open));
  };
  $('kiroContextToggle').addEventListener('click', () => setContextOpen($('kiroContextOptions').hidden));
  let token = '', epoch = 0, busy = false, ready = false, blocked = false;
  let connectionState = 'unpaired', loginState = 'not_started', loginTimer = null;
  let prepared = null, proposal = null, undo = null, contextIsCurrent = null, sendingEpoch = null;
  let handoff = null, handoffApproved = false, handoffEpoch = 0, copying = false, manualReplyReceived = false;
  // Conversation turns are real events only: a request the user sent or copied, a reply
  // that arrived or was pasted, and honest errors. Everything is rendered as text.
  const MAX_TURNS = 40, turns = [];
  let turnMeta = null, handoffMeta = null, replyLabel = '', replySummary = '', contextDrafts = 0;
  const attachmentSummary = () => {
    const list = [];
    if ($('kiroIncludeSource').checked) list.push('current source file');
    if ($('kiroIncludeDiagnostics').checked) list.push('build diagnostics');
    return list.length ? 'Included: ' + list.join(' and ') : 'No source or diagnostics included';
  };
  // The log is append-only: each new turn adds one row and old rows are never rebuilt, so a
  // screen reader announces only the new row. Trimming old history removes the oldest row.
  const rows = [];
  const canRender = list => typeof doc.createElement === 'function' && typeof list.append === 'function';
  function scrollToLatest() {
    const pane = $('kiroConversation');
    if (pane) pane.scrollTop = pane.scrollHeight || 0;
  }
  function appendRow(turn) {
    const list = $('kiroTurns');
    if (!canRender(list)) return;
    const item = doc.createElement('article'), label = doc.createElement('p'), body = doc.createElement('p');
    item.className = 'kiro-turn kiro-turn-' + turn.role;
    label.className = 'kiro-turn-label'; label.textContent = turn.label;
    body.className = 'kiro-turn-text'; body.textContent = turn.text;
    item.append(label, body);
    rows.push(item); list.append(item);
    while (rows.length > turns.length) {
      const oldest = rows.shift();
      if (typeof oldest.remove === 'function') oldest.remove();
      else if (typeof list.replaceChildren === 'function') list.replaceChildren(...rows);
    }
  }
  function clearTurns() {
    turns.length = 0; rows.length = 0;
    const list = $('kiroTurns');
    if (typeof list.replaceChildren === 'function') list.replaceChildren();
  }
  function addTurn(role, text, label) {
    const turn = Object.freeze({role, text: String(text), label: String(label)});
    turns.push(turn);
    while (turns.length > MAX_TURNS) turns.shift();
    appendRow(turn); scrollToLatest();
  }
  // Build replies show their human summary in the conversation. The exact raw reply stays in
  // the existing disclosure and the staged source stays behind the diff and approval gate.
  function showReplySummary(text) {
    replySummary = String(text || '');
    $('kiroReplySummary').textContent = replySummary;
    $('kiroReplySummaryTurn').hidden = !replySummary;
  }
  // The latest reply keeps its stable element; a new exchange moves it into history first.
  // Callers archive before adding the next user turn so history stays in true order.
  function archiveReply() {
    const raw = $('kiroResponse').textContent;
    if (raw) addTurn('assistant', replySummary || raw, (replyLabel || 'Kiro reply') + (replySummary ? ' · proposal summary, source not applied' : ''));
    $('kiroResponse').textContent = ''; $('kiroReplyOrigin').textContent = ''; replyLabel = '';
    showReplySummary('');
    $('kiroReply').open = false;
  }
  // After a reply is accepted the sent prompt lives on in its user turn, so the composer
  // returns to a blank draft. Never discard text the user has edited since.
  function clearDraftIfUnchanged(asked) {
    if (typeof asked !== 'string' || $('kiroInstruction').value.trim() !== asked) return;
    $('kiroInstruction').value = ''; contextIsCurrent = null;
  }
  const cleanupHelp = 'Private Kiro is blocked. Stop the companion before restarting it. You can still review and copy a request to your own Kiro app.';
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
    if (!canPair) return 'Prepare a request, then review and copy it to your own Kiro app.';
    if (blocked) return 'Sending is blocked because private worker cleanup is uncertain. Stop the private server before restarting.';
    if (busy) return 'A Kiro action is in progress. No additional request can be sent.';
    if (!prepared) return 'Prepare and review a request before approving sharing.';
    if (!ready) return 'Request prepared locally. Use Connection & account to connect Kiro before sending.';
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
    const state = snapshot();
    if (proposal && (diffBefore !== proposal.request.project.source || diffAfter !== proposal.source)) {
      // Textareas normalize CRLF; compare the raw snapshots that Apply actually uses.
      diffBefore = proposal.request.project.source; diffAfter = proposal.source;
      const diff = sourceLineDiff(diffBefore, diffAfter);
      diffSummary = diff.summary; $('kiroDiff').textContent = diff.text;
      $('kiroFullSource').open = diff.truncated || diff.coarse;
    }
    if (proposal) {
      const summary = diffSummary + (!contextMatches(proposal.request.contextIsCurrent) || !requestIsCurrent(proposal.request, state.project, state.revision) ? ' · source or context changed; prepare again' : '');
      if ($('kiroDiffSummary').textContent !== summary) $('kiroDiffSummary').textContent = summary;
    }
    $('kiroServiceMode').textContent = !canPair ? staticMode : blocked ? cleanupHelp : token && connectionState !== 'unpaired' ? 'Private service paired · ' + (ready ? 'text-only account session connected.' : 'account session not ready. Use the status and account controls below.') : localMode;
    const sending=busy&&sendingEpoch===epoch, locked=busy||copying;
    $('kiroCapability').textContent=!canPair?'Manual handoff · not connected':blocked?'Blocked · cleanup uncertain':sending?'Request in progress':ready?'Local companion · account connected':busy?(connectionState==='unpaired'?'Checking private service…':'Checking account…'):token&&connectionState!=='unpaired'?'Local companion · paired, not ready':'Local companion · not paired · manual handoff available';
    // Chat surface state. Starters only fill the draft, so they hide once the user has typed.
    const draftText = $('kiroInstruction').value.trim();
    $('kiroPending').hidden = !sending;
    $('kiroStarters').hidden = !!draftText || turns.length > 0;
    for (const id of ['kiroStarterExplain', 'kiroStarterBug', 'kiroStarterError', 'kiroStarterChange']) $(id).disabled = locked;
    $('kiroLessonDraft').hidden = typeof lessonDraft !== 'function';
    $('kiroLessonDraft').disabled = locked;
    $('kiroEmpty').hidden = turns.length > 0 || sending || !!$('kiroResponse').textContent || !!prepared;
    $('kiroEmptyText').textContent = !canPair ? 'Manual handoff. Write a question, review the exact text, copy it to your own Kiro and paste the reply back. Nothing is sent from this page.' : ready ? 'Local companion connected. Review the exact text, approve it, then send once. Nothing is shared automatically.' : 'Write a question and review it. Without a paired local companion you can copy it to your own Kiro and paste the reply back.';
    $('kiroModeHint').textContent = $('kiroMode').value === 'learn' ? 'Learn gives hints and explanations. It never stages or applies source.' : 'Build proposes a source replacement for review. Nothing is applied until you separately approve it.';
    const manualRoute = !!handoff || manualReplyReceived || !canPair || (preview && !ready);
    $('kiroRequestReview').hidden = !prepared;
    $('kiroStop').hidden = !sending;
    $('kiroPrepare').hidden = !canPair || (preview && !ready);
    // One clear review action per route. With a local companion the direct review leads and
    // the manual copy route is secondary; otherwise manual review is the only action.
    const directReview = !$('kiroPrepare').hidden;
    $('kiroPrepare').textContent = 'Review to send';
    $('kiroPrepareHandoff').textContent = canPair ? 'Review to copy' : 'Review request';
    $('kiroPrepare').setAttribute('data-cta', directReview ? 'primary' : 'secondary');
    $('kiroPrepareHandoff').setAttribute('data-cta', directReview ? 'secondary' : 'primary');
    $('kiroHandoffHelp').textContent = canPair ? 'Review shows the exact text first. Nothing is sent or copied until you approve.' : 'Copy the reviewed request into Kiro and paste back the reply.';
    $('kiroSend').hidden = manualRoute;
    $('kiroPreviewHelp').textContent = manualReplyReceived ? 'Request completed. Review the imported reply below.' : prepared ? 'Review exactly what you will share. Nothing has been sent by this page.' : 'Prepare a request to review its exact text. Nothing is sent.';
    $('kiroShareTitle').textContent = manualRoute ? 'Approve handoff' : 'Approve sharing';
    const reviewRequest=proposal?.request,review=reviewRequest?.project || state.project;
    const contextPath=state.contextPath || state.project.files?.find(file=>file.id===state.project.activeFileId)?.path || 'current source';
    const targetPath=reviewRequest?.contextPath || review.files?.find(file=>file.id===review.activeFileId)?.path || contextPath;
    const entryPath=reviewRequest?.entryPath || review.files?.find(file=>file.id===review.entryFileId)?.path || state.entryPath || contextPath;
    $('kiroFileContext').textContent=`Current file: ${contextPath}. Build entry: ${state.entryPath || entryPath} and its included files.`;
    const attachments = [];
    if ($('kiroIncludeSource').checked) attachments.push(contextPath);
    if ($('kiroIncludeDiagnostics').checked) attachments.push('Build diagnostics');
    $('kiroContextSummary').textContent = attachments.join(' · ') || 'No context attached';
    $('kiroReplacementTarget').textContent=`Replaces only ${targetPath}; Build & run uses ${entryPath}. Other files and saved copies stay unchanged. Model output may not compile.`;
    $('kiroApply').setAttribute('aria-label',`Apply source replacement to ${targetPath} only`);
    $('kiroApplyRun').setAttribute('aria-label',`Apply source replacement to ${targetPath}, then build and run entry ${entryPath} locally`);
    $('kiroPair').disabled = !canPair || locked || blocked || !!token;
    $('kiroToken').disabled = !canPair || locked || blocked || !!token;
    $('kiroLogin').disabled = locked || blocked || !token || loginPending() || ['completed_not_verified', 'failed', 'expired'].includes(loginState) || connectionState !== 'disconnected';
    $('kiroConnect').disabled = locked || blocked || !token || loginPending() || ready;
    $('kiroRefresh').disabled = locked || blocked || !token;
    $('kiroDisconnect').disabled = !token;
    $('kiroForget').disabled = !token;
    $('kiroPrepare').disabled = locked || blocked;
    $('kiroPrepareHandoff').disabled = locked;
    $('kiroContextToggle').disabled = locked;
    for (const id of ['kiroInstruction', 'kiroMode', 'kiroIncludeSource', 'kiroIncludeDiagnostics']) $(id).disabled = locked;
    $('kiroShare').disabled = locked || !prepared || (blocked && !handoff);
    $('kiroHandoff').hidden = !handoff;
    $('kiroCopyHandoff').disabled = locked || !handoff || !$('kiroShare').checked;
    $('kiroHandoffReply').disabled = locked || !handoffApproved;
    $('kiroImportHandoff').disabled = locked || !handoffApproved || !handoff || !$('kiroHandoffReply').value.trim();
    $('kiroDiscardHandoff').disabled = busy || !handoff;
    const reason = sendBlocker();
    $('kiroSend').disabled = !!reason;
    $('kiroSendHelp').textContent = reason || 'Approved for this exact request. Send once will use only verified free credits; no automatic retry.';
    $('kiroApply').disabled = locked || state.runtimeBusy || !proposal || !contextMatches(proposal.request.contextIsCurrent) || !requestIsCurrent(proposal.request, state.project, state.revision);
    $('kiroApplyRun').disabled = $('kiroApply').disabled;
    $('kiroUndo').disabled = locked || state.runtimeBusy || !undo || !requestIsCurrent(undo, state.project, state.revision);
  }
  function clearProposal() {
    proposal = null; diffBefore = diffAfter = null; $('kiroReview').hidden = true; $('kiroApprove').checked = false;
    $('kiroBefore').value = $('kiroAfter').value = ''; $('kiroSummary').textContent = '';
    $('kiroDiffSummary').textContent = ''; $('kiroDiff').textContent = '';
    $('kiroFullSource').open = false;
  }
  function invalidate() {
    prepared = null; $('kiroPreview').value = ''; $('kiroShare').checked = false; turnMeta = null; handoffMeta = null;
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
    if (!canPair) throw Error(staticMode);
    const response = await fetchKiroService({location:doc.location, fetcher, token, route, body});
    if (!(response.headers.get('Content-Type') || '').includes('application/json')) throw Error('This workroom has no private Kiro service. Open the room from serve_kiro.py on your own Linux computer. Check the companion setup and use the exact address it prints.');
    let value;
    try {
      value = await response.json();
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid response shape');
    }
    catch { throw Error('Invalid private-service response. Nothing was applied. Check the local service before trying again.'); }
    if (!response.ok) {
      if (['cleanup_unconfirmed_stop_server', 'login_cleanup_timeout'].includes(value.error)) blocked = true;
      throw Error(blocked ? 'Private worker cleanup is uncertain. Stop the private server before restarting.' : String(value.message || value.error || 'Kiro request failed.'));
    }
    return value;
  }
  // On a coarse primary pointer, opening must not raise the software keyboard.
  // Initial opens focus the pane heading; explicit Ask actions pass focusInput.
  const touchFirst = () => {
    try { return !!doc.defaultView?.matchMedia?.('(pointer: coarse)')?.matches; }
    catch { return false; }
  };
  function showPanel(opening, {restoreFocus = false, focusInput = false} = {}) {
    releaseKeyboard(); $('kiroPanel').hidden = !opening;
    $('workbenchScreen').classList[opening ? 'add' : 'remove']('kiro-open');
    // Keep the navigation label and brand mark stable; aria-expanded conveys state.
    $('kiroToggle').setAttribute('aria-expanded', String(opening));
    if (opening) {
      onOpen();
      const heading = !focusInput && touchFirst() ? $('kiroPaneTitle') : null;
      (heading || ($('kiroInstruction').disabled ? $('ideKiroClose') : $('kiroInstruction'))).focus();
    }
    else if (restoreFocus) { if(restoreEditorFocus)restoreEditorFocus();else $('source').focus(); }
  }
  $('kiroToggle').addEventListener('click', () => showPanel($('kiroPanel').hidden, {restoreFocus: true}));
  $('skipEditor').addEventListener('click', () => showPanel(false, {restoreFocus: true}));
  $('kiroPair').addEventListener('click', async () => {
    if (!canPair) { $('kiroToken').value = ''; return note(staticMode); }
    if (busy || blocked || token) return;
    const candidate = $('kiroToken').value.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(candidate)) return note('Use the 43-character local pairing token, never your Kiro credentials.');
    token = candidate; $('kiroToken').value = ''; ready = false; busy = true;
    const current = ++epoch; controls();
    try { const result = await api('status'); if (current === epoch) reflectState(result); }
    catch (error) { if (current === epoch) { token = ''; note(preview ? 'Could not pair. Check the companion is running with preview access enabled, that loopback access is allowed, and that the token matches.' : error.message); } }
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
    if (busy && sendingEpoch === epoch) addTurn('error', 'Request cancelled by you. Any late reply is discarded and nothing was applied.', 'Cancelled');
    const current = ++epoch; clearLoginDisplay(); ready = false; busy = true; invalidate();
    const cancellation = token ? api('disconnect', {}) : Promise.resolve(null);
    if (forget) {
      token = ''; $('kiroToken').value = ''; $('kiroInstruction').value = ''; $('kiroResponse').textContent = '';
      $('kiroReply').open = false; contextIsCurrent = null; clearTurns(); turnMeta = handoffMeta = null; replyLabel = ''; showReplySummary('');
      $('kiroIncludeSource').checked = $('kiroIncludeDiagnostics').checked = false;
      undo = null;
    }
    try { await cancellation; if (current === epoch) { connectionState = forget ? 'unpaired' : 'disconnected'; loginState = 'not_started'; note(forget ? 'Unpaired. Saved login remains in the private profile.' : 'Disconnected. Pending replies were discarded. Saved login remains.'); } }
    catch (error) { if (current === epoch) { blocked = true; note(error.message + ' Stop the private server if cancellation is uncertain.'); } }
    finally { if (current === epoch) { busy = false; controls(); } }
  }
  $('kiroDisconnect').addEventListener('click', () => disconnect());
  $('kiroForget').addEventListener('click', () => disconnect(true));
  $('kiroStop').addEventListener('click', () => {
    if (!busy || sendingEpoch !== epoch) return;
    $('ideKiroClose').focus();
    return disconnect();
  });
  for (const id of ['kiroInstruction', 'kiroMode', 'kiroIncludeSource', 'kiroIncludeDiagnostics']) $(id).addEventListener(id === 'kiroInstruction' ? 'input' : 'change', () => {
    if (id === 'kiroInstruction') contextIsCurrent = null; // Explicit user editing takes ownership of the draft text.
    invalidate();
  });
  $('kiroShare').addEventListener('change', controls);
  function prepareRequest(manual = false) {
    manual = manual || !canPair || (preview && !ready);
    if (busy || copying || !contextCurrent()) return;
    invalidate();
    try {
      const state = snapshot();
      prepared = Object.freeze({...prepareKiroRequest({...state, mode:$('kiroMode').value, instruction:$('kiroInstruction').value, includeSource:$('kiroIncludeSource').checked, includeDiagnostics:$('kiroIncludeDiagnostics').checked}),contextPath:state.contextPath,entryPath:state.entryPath,contextIsCurrent});
      if (manual) handoff = createKiroHandoff(prepared, randomId());
      turnMeta = Object.freeze({instruction: $('kiroInstruction').value.trim(), mode: prepared.mode, included: attachmentSummary()});
      if (handoff) handoffMeta = turnMeta;
      $('kiroPreview').value = handoff ? handoff.text : prepared.text;
      note(manual ? 'Manual handoff prepared. Review all text, then approve and copy it to your own native Kiro session. Nothing is sent by this page.' : 'Review the exact text below, then approve sharing for this request. Nothing has been sent.');
    } catch (error) { invalidate(); note(error.message); }
    controls();
  }
  function reviewFromComposer(manual) {
    prepareRequest(manual);
    if (prepared && !busy && !copying) $('kiroPreview').focus();
  }
  $('kiroPrepare').addEventListener('click', () => reviewFromComposer(false));
  $('kiroPrepareHandoff').addEventListener('click', () => reviewFromComposer(true));
  $('kiroInstruction').addEventListener('keydown', event => {
    if (event.isComposing || event.repeat || event.altKey || event.shiftKey ||
        event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    reviewFromComposer(!ready);
  });
  $('kiroCopyHandoff').addEventListener('click', async () => {
    if (busy || copying || !handoff || !$('kiroShare').checked || !contextCurrent()) return;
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
    archiveReply();
    if (handoffMeta) addTurn('user', handoffMeta.instruction, `You · ${handoffMeta.mode === 'learn' ? 'Learn' : 'Build'} · ${copied ? 'copied to your own Kiro, not sent' : 'reviewed for manual copy, not sent'} · ${handoffMeta.included}`);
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
      archiveReply(); // Defensive: the prior reply was already archived when the request was copied.
      const asked = handoffMeta?.instruction;
      $('kiroResponse').textContent = reply.text; $('kiroReply').open = true; replyLabel = 'Kiro · pasted reply, author unverified';
      $('kiroReplyOrigin').textContent = 'Externally pasted reply · author unverified. The request ID matches this tab only; it is not proof of Kiro authorship.';
      handoff = null; handoffApproved = false; manualReplyReceived = true; handoffEpoch++; prepared = null; handoffMeta = null;
      $('kiroShare').checked = false; $('kiroHandoffReply').value = '';
      clearDraftIfUnchanged(asked);
      if (reply.kind === 'build') {
        proposal = reply.proposal;
        showReplySummary(proposal.summary);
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
    const meta = turnMeta;
    archiveReply();
    if (meta) addTurn('user', meta.instruction, `You · ${meta.mode === 'learn' ? 'Learn' : 'Build'} · submitted to local companion · ${meta.included}`);
    controls(); note('Checking free credits and requesting one response. No automatic retry.');
    try {
      const result = await api('prompt', {text:request.text, requestId:randomId(), consent:true});
      if (current !== epoch) return;
      if (typeof result.text !== 'string' || result.text.length > 100000) throw Error('Invalid response. Nothing was applied.');
      $('kiroResponse').textContent = result.text; replyLabel = 'Kiro · private service';
      $('kiroReplyOrigin').textContent = 'Private-service reply. Model content is untrusted and requires your review.';
      clearDraftIfUnchanged(meta?.instruction);
      // Reveal completed text without opening a hidden panel or moving focus.
      $('kiroReply').open = true;
      reflectState(result.status);
      if (!contextMatches(request.contextIsCurrent)) { note('The captured context changed while Kiro replied. Answer is shown only as text; nothing can be applied.'); return; }
      if (request.mode !== $('kiroMode').value) { note('Mode changed while Kiro replied. Answer is shown only as text; nothing can be applied.'); return; }
      if (request.mode === 'build') {
        // Invalid model content is not a connection failure. Keep the service's
        // verified status and the raw answer; never retry or apply it silently.
        try { proposal = parseKiroProposal(result.text, request); }
        catch (error) {
          note(error.message + (result.notice ? ' ' + String(result.notice) : ''));
          return;
        }
        $('kiroReview').hidden = false; $('kiroSummary').textContent = proposal.summary; showReplySummary(proposal.summary);
        $('kiroBefore').value = request.project.source; $('kiroAfter').value = proposal.source;
        note(requestIsCurrent(request, snapshot().project, snapshot().revision)
          ? 'Source proposal ready for review. It has not been compiled, applied or run.'
          : 'The project changed while Kiro replied. Proposal shown for reference; applying it is blocked.');
      } else note('Learning feedback only. Your source is unchanged. Type and test your own solution.');
      if (result.notice) note(String(result.notice));
    } catch (error) {
      if (current === epoch) { ready = false; note(error.message + ' No automatic retry.'); addTurn('error', error.message + ' No automatic retry. Nothing was applied.', 'Request failed'); }
    } finally { if (current === epoch) { prepared = null; turnMeta = null; busy = false; sendingEpoch = null; controls(); } }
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
      if (run) {
        try { await build(after); }
        catch (error) {
          const current = snapshot();
          const canUndo = requestIsCurrent(undo, current.project, current.revision);
          note(`Source was applied. ${error.message} ${canUndo ? 'Use Undo to restore the previous source.' : 'Newer edits were kept; Undo will not overwrite them.'}`);
        }
      }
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
    invalidate(); contextIsCurrent = isCurrent; contextDrafts++; $('kiroMode').value=mode; $('kiroInstruction').value=instruction;
    $('kiroIncludeSource').checked=false; $('kiroIncludeDiagnostics').checked=false;
    showPanel(true, {focusInput: true});
    if (!canPair || (preview && !ready)) {
      prepareRequest(true);
      if (!handoff) return false;
      note('Question ready. Review, approve and copy to Kiro; paste its reply here. Extra source and diagnostics are off.');
    } else note('Question prepared locally. Choose native Kiro or prepare a private-service request. Nothing has been sent.');
    controls();return true;
  }
  // Starters only fill the draft. They never attach source or diagnostics and never prepare or send.
  const starterText = (kind, state) => {
    const file = state.contextPath || state.entryPath || 'the current file';
    return {
      explain: ['learn', `Explain what ${file} does, step by step, in plain language.`],
      bug: ['learn', `Look for bugs in ${file}. Tell me what to check first and why. Do not rewrite it.`],
      error: ['learn', 'Explain my latest build error in plain language and what I should check first.'],
      change: ['build', `Propose a small change to ${file}: `],
    }[kind];
  };
  for (const [id, kind] of [['kiroStarterExplain', 'explain'], ['kiroStarterBug', 'bug'], ['kiroStarterError', 'error'], ['kiroStarterChange', 'change']]) {
    $(id).addEventListener('click', () => {
      if (busy || copying || $('kiroInstruction').value.trim()) return;
      const [mode, text] = starterText(kind, snapshot());
      invalidate(); contextIsCurrent = null; $('kiroMode').value = mode; $('kiroInstruction').value = text;
      controls(); $('kiroInstruction').focus();
      note(kind === 'error' ? 'Draft ready. Open Add context and tick Build diagnostics if you want Kiro to see the error text. Nothing is shared or sent yet.' : 'Draft ready. Edit it, then review the exact request. Nothing is shared or sent yet.');
    });
  }
  // The lesson owner builds the question for its current step; this panel only hosts it.
  $('kiroLessonDraft').addEventListener('click', () => {
    if (busy || copying || typeof lessonDraft !== 'function') return;
    const before = contextDrafts, statusBefore = $('kiroStatus').textContent;
    let started = false;
    try { started = lessonDraft() !== false; } catch { started = false; }
    if (contextDrafts === before && (!started || $('kiroStatus').textContent === statusBefore)) note('No lesson question was drafted. Open Learning and choose a lesson step, or finish the current Kiro action. Nothing was shared or sent.');
    controls();
  });
  controls();
  return {setOpen: showPanel,
    turns:()=>turns.map(turn=>({...turn})),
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

