import { prepareKiroRequest, requestIsCurrent, parseKiroProposal, approvedProposalSource } from './kiro-proposals.mjs';

// The pairing token and all context live in this tab's memory, never browser storage.
export function createKiroWorkbench({snapshot, applySource, build, releaseKeyboard, onOpen, restoreEditorFocus, document: doc = document, fetch: fetcher = fetch, randomId = () => crypto.randomUUID()}) {
  const $ = id => doc.getElementById(id);
  // Never send the local control secret to a hosted/static origin, even if a
  // visitor manually triggers a disabled control. This is not a service probe.
  const localPage = doc.location?.protocol === 'http:' && doc.location?.hostname === '127.0.0.1';
  const localMode = 'Local page · private service not yet verified. Pair only with the token from the file named by serve_kiro.py.';
  const staticMode = 'Static preview · Kiro sign-in is unavailable here. Do not paste a pairing token. Open the private service’s http://127.0.0.1 address on your Linux computer. Request preparation stays local.';
  $('kiroServiceMode').textContent = localPage ? localMode : staticMode;
  let token = '', epoch = 0, busy = false, ready = false, blocked = false;
  let connectionState = 'unpaired', loginState = 'not_started', loginTimer = null;
  let prepared = null, proposal = null, undo = null, contextIsCurrent = null, sendingEpoch = null;
  const note = text => { $('kiroStatus').textContent = text; };
  const loginPending = () => ['starting', 'awaiting_browser', 'status_unknown'].includes(loginState);
  function clearLoginDisplay() {
    clearTimeout(loginTimer); loginTimer = null;
    $('kiroDevice').hidden = true;
    $('kiroDeviceLink').removeAttribute('href'); $('kiroDeviceCode').textContent = '';
  }
  function sendBlocker() {
    if (!localPage) return 'Static preview: review is local. Sending requires the private Linux service and your connected Kiro account.';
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
  function controls() {
    $('kiroServiceMode').textContent = !localPage ? staticMode : token && connectionState !== 'unpaired' ? 'Private service paired · ' + (ready ? 'text-only account session connected.' : 'account session not ready. Use the status and account controls below.') : localMode;
    const sending=busy&&sendingEpoch===epoch;
    $('kiroCapability').textContent=!localPage?'Local preparation only':blocked?'Blocked · cleanup uncertain':sending?'Request in progress':ready?'Private account connected':busy?(connectionState==='unpaired'?'Checking private service…':'Checking account…'):token&&connectionState!=='unpaired'?'Private service paired':'Private service required';
    for(const [id,current] of [['kiroPreparePhase',!prepared&&!sending],['kiroReviewPhase',!!prepared&&!sending&&(!ready||!$('kiroShare').checked)],['kiroSendPhase',sending||!!prepared&&ready&&$('kiroShare').checked]]){if(current)$(id).setAttribute('aria-current','step');else $(id).removeAttribute('aria-current');}
    const state=snapshot(),reviewRequest=proposal?.request,review=reviewRequest?.project || state.project;
    const contextPath=state.contextPath || state.project.files?.find(file=>file.id===state.project.activeFileId)?.path || 'current source';
    const targetPath=reviewRequest?.contextPath || review.files?.find(file=>file.id===review.activeFileId)?.path || contextPath;
    const entryPath=reviewRequest?.entryPath || review.files?.find(file=>file.id===review.entryFileId)?.path || state.entryPath || contextPath;
    $('kiroFileContext').textContent=`Current file: ${contextPath}. Build & run starts at ${state.entryPath || entryPath}, using its referenced workspace files.`;
    $('kiroReplacementTarget').textContent=`Apply replaces only ${targetPath}. Apply, build & run then assembles ${entryPath}, not necessarily the file being replaced. Other source files and saved copies are unchanged. Model output may not compile.`;
    $('kiroApply').setAttribute('aria-label',`Apply source replacement to ${targetPath} only`);
    $('kiroApplyRun').setAttribute('aria-label',`Apply source replacement to ${targetPath}, then build and run entry ${entryPath} locally`);
    $('kiroPair').disabled = !localPage || busy || blocked || !!token;
    $('kiroToken').disabled = !localPage || busy || blocked || !!token;
    $('kiroLogin').disabled = busy || blocked || !token || loginPending() || ['completed_not_verified', 'failed', 'expired'].includes(loginState) || connectionState !== 'disconnected';
    $('kiroConnect').disabled = busy || blocked || !token || loginPending() || ready;
    $('kiroRefresh').disabled = busy || blocked || !token;
    $('kiroDisconnect').disabled = !token;
    $('kiroForget').disabled = !token;
    $('kiroPrepare').disabled = busy;
    for (const id of ['kiroInstruction', 'kiroMode', 'kiroIncludeSource', 'kiroIncludeDiagnostics']) $(id).disabled = busy;
    $('kiroShare').disabled = busy || blocked || !prepared;
    const reason = sendBlocker();
    $('kiroSend').disabled = !!reason;
    $('kiroSendHelp').textContent = reason || 'Approved for this exact request. Send once will use only verified free credits; no automatic retry.';
    $('kiroApply').disabled = busy || snapshot().runtimeBusy || !proposal || !contextMatches(proposal.request.contextIsCurrent) || !requestIsCurrent(proposal.request, snapshot().project, snapshot().revision);
    $('kiroApplyRun').disabled = $('kiroApply').disabled;
    $('kiroUndo').disabled = busy || snapshot().runtimeBusy || !undo || !requestIsCurrent(undo, snapshot().project, snapshot().revision);
  }
  function clearProposal() {
    proposal = null; $('kiroReview').hidden = true; $('kiroApprove').checked = false;
    $('kiroBefore').value = $('kiroAfter').value = ''; $('kiroSummary').textContent = '';
  }
  function invalidate() {
    prepared = null; $('kiroPreview').value = ''; $('kiroShare').checked = false;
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
    $('kiroToggle').textContent = opening ? 'Close Kiro' : 'Your Kiro';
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
  $('kiroPrepare').addEventListener('click', () => {
    if (busy || !contextCurrent()) return;
    invalidate();
    try {
      const state = snapshot();
      prepared = Object.freeze({...prepareKiroRequest({...state, mode:$('kiroMode').value, instruction:$('kiroInstruction').value, includeSource:$('kiroIncludeSource').checked, includeDiagnostics:$('kiroIncludeDiagnostics').checked}),contextPath:state.contextPath,entryPath:state.entryPath,contextIsCurrent});
      $('kiroPreview').value = prepared.text;
      note('Review the exact text below, then approve sharing for this request. Nothing has been sent.');
    } catch (error) { note(error.message); }
    controls();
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
    if (busy || !proposal) return;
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
    if (busy || !undo) return;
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
    showPanel(true);note('Question prepared locally. Context is in the instruction. Extra source and diagnostics are off. Review the exact text and approve Send once; nothing has been sent.');controls();return true;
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
