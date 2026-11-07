import { prepareKiroRequest, requestIsCurrent, parseKiroProposal, approvedProposalSource } from './kiro-proposals.mjs';

// The pairing token and all context live in this tab's memory, never browser storage.
export function createKiroWorkbench({snapshot, applySource, build, releaseKeyboard, onOpen, restoreEditorFocus, document: doc = document, fetch: fetcher = fetch, randomId = () => crypto.randomUUID()}) {
  const $ = id => doc.getElementById(id);
  let token = '', epoch = 0, busy = false, ready = false, blocked = false;
  let prepared = null, proposal = null, undo = null;
  const note = text => { $('kiroStatus').textContent = text; };
  function controls() {
    const state=snapshot(),reviewRequest=proposal?.request,review=reviewRequest?.project || state.project;
    const contextPath=state.contextPath || state.project.files?.find(file=>file.id===state.project.activeFileId)?.path || 'current source';
    const targetPath=reviewRequest?.contextPath || review.files?.find(file=>file.id===review.activeFileId)?.path || contextPath;
    const entryPath=reviewRequest?.entryPath || review.files?.find(file=>file.id===review.entryFileId)?.path || state.entryPath || contextPath;
    $('kiroFileContext').textContent=`Current file: ${contextPath}. Build & run starts at ${state.entryPath || entryPath}, using its referenced workspace files.`;
    $('kiroReplacementTarget').textContent=`Apply replaces only ${targetPath}. Apply, build & run then assembles ${entryPath}, not necessarily the file being replaced. Other source files and saved copies are unchanged. Model output may not compile.`;
    $('kiroApply').setAttribute('aria-label',`Apply source replacement to ${targetPath} only`);
    $('kiroApplyRun').setAttribute('aria-label',`Apply source replacement to ${targetPath}, then build and run entry ${entryPath} locally`);
    $('kiroPair').disabled = busy || blocked;
    $('kiroConnect').disabled = busy || blocked || !token;
    $('kiroPrepare').disabled = busy;
    for (const id of ['kiroInstruction', 'kiroMode', 'kiroIncludeSource', 'kiroIncludeDiagnostics']) $(id).disabled = busy;
    $('kiroSend').disabled = busy || blocked || !ready || !prepared;
    $('kiroApply').disabled = busy || snapshot().runtimeBusy || !proposal || !requestIsCurrent(proposal.request, snapshot().project, snapshot().revision);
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
    ready = data?.state === 'ready';
    note(`${String(data?.state || 'unavailable').replaceAll('_', ' ')}${data?.freeCredits == null ? '' : ' · ' + data.freeCredits + ' reported free credits'}. No automatic requests or paid fallback.`);
    if (data?.lastFailure?.message) note(String(data.lastFailure.message));
    controls();
  }
  async function api(route, body) {
    const response = await fetcher('/api/kiro/' + route, {method: body === undefined ? 'GET' : 'POST', cache: 'no-store', credentials: 'omit', headers: {Authorization: 'Bearer ' + token, ...(body === undefined ? {} : {'Content-Type':'application/json'})}, body: body === undefined ? undefined : JSON.stringify(body)});
    if (!(response.headers.get('Content-Type') || '').includes('application/json')) throw Error('The static workroom has no Kiro service. Start serve_kiro.py and sign in on the private setup page first.');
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
    if (busy || blocked) return;
    const candidate = $('kiroToken').value.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(candidate)) return note('Use the 43-character local pairing token, never your Kiro credentials.');
    token = candidate; $('kiroToken').value = ''; ready = false; busy = true;
    const current = ++epoch; controls();
    try { const result = await api('status'); if (current === epoch) reflectState(result); }
    catch (error) { if (current === epoch) { token = ''; note(error.message); } }
    finally { if (current === epoch) { busy = false; controls(); } }
  });
  $('kiroConnect').addEventListener('click', async () => {
    if (busy || blocked || !token) return;
    const current = ++epoch; busy = true; ready = false; controls(); note('Verifying saved login, free credits and the text-only session…');
    try { const result = await api('connect', {}); if (current === epoch) reflectState(result); }
    catch (error) { if (current === epoch) note(error.message); }
    finally { if (current === epoch) { busy = false; controls(); } }
  });
  async function disconnect(forget = false) {
    const current = ++epoch; ready = false; busy = true; invalidate();
    const cancellation = token ? api('disconnect', {}) : Promise.resolve(null);
    if (forget) {
      token = ''; $('kiroToken').value = ''; $('kiroInstruction').value = ''; $('kiroResponse').textContent = '';
      $('kiroIncludeSource').checked = $('kiroIncludeDiagnostics').checked = false;
      undo = null;
    }
    try { await cancellation; if (current === epoch) note(forget ? 'Unpaired. Saved login remains in the private profile.' : 'Disconnected. Pending replies were discarded. Saved login remains.'); }
    catch (error) { if (current === epoch) { blocked = true; note(error.message + ' Stop the private server if cancellation is uncertain.'); } }
    finally { if (current === epoch) { busy = false; controls(); } }
  }
  $('kiroDisconnect').addEventListener('click', () => disconnect());
  $('kiroForget').addEventListener('click', () => disconnect(true));
  for (const id of ['kiroInstruction', 'kiroMode', 'kiroIncludeSource', 'kiroIncludeDiagnostics']) $(id).addEventListener(id === 'kiroInstruction' ? 'input' : 'change', invalidate);
  $('kiroPrepare').addEventListener('click', () => {
    if (busy) return;
    invalidate();
    try {
      const state = snapshot();
      prepared = Object.freeze({...prepareKiroRequest({...state, mode:$('kiroMode').value, instruction:$('kiroInstruction').value, includeSource:$('kiroIncludeSource').checked, includeDiagnostics:$('kiroIncludeDiagnostics').checked}),contextPath:state.contextPath,entryPath:state.entryPath});
      $('kiroPreview').value = prepared.text;
      note('Review the exact text below, then approve sharing for this request. Nothing has been sent.');
    } catch (error) { note(error.message); }
    controls();
  });
  $('kiroSend').addEventListener('click', async () => {
    if (busy || blocked || !ready || !prepared || !$('kiroShare').checked) return;
    const request = prepared, state = snapshot();
    if (!requestIsCurrent(request, state.project, state.revision)) { invalidate(); return note('The project changed. Prepare and review a fresh request before sharing.'); }
    const current = ++epoch; busy = true; clearProposal(); $('kiroShare').checked = false;
    $('kiroResponse').textContent = ''; controls(); note('Checking free credits and requesting one response. No automatic retry.');
    try {
      const result = await api('prompt', {text:request.text, requestId:randomId(), consent:true});
      if (current !== epoch) return;
      if (typeof result.text !== 'string' || result.text.length > 100000) throw Error('Invalid response. Nothing was applied.');
      $('kiroResponse').textContent = result.text;
      reflectState(result.status);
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
    } finally { if (current === epoch) { prepared = null; busy = false; controls(); } }
  });
  async function apply(run) {
    if (busy || !proposal) return;
    try {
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
  controls();
  return {setOpen: showPanel,
    availability:()=>({ready,busy,blocked}),
    prepareLearningQuestion(instruction,confirm){
      if(busy||blocked){note('Finish the pending Kiro request or resolve the blocked connection before preparing a lesson question.');return false;}
      if($('kiroInstruction').value.trim() && $('kiroInstruction').value!==instruction && !confirm('Replace the current unsent Kiro instruction with this lesson question? Nothing will be sent.'))return false;
      invalidate();$('kiroMode').value='learn';$('kiroInstruction').value=instruction;
      $('kiroIncludeSource').checked=false;$('kiroIncludeDiagnostics').checked=false;
      showPanel(true);note('Lesson question prepared locally. Choose any source or diagnostics to include, preview the exact text and approve Send once. No request has been sent.');controls();return true;
    },changed() {
    // Source edits never share fresh context implicitly or authorize a stale reply.
    if (prepared && !requestIsCurrent(prepared, snapshot().project, snapshot().revision)) { prepared = null; $('kiroShare').checked = false; }
    if (proposal && !requestIsCurrent(proposal.request, snapshot().project, snapshot().revision)) $('kiroApprove').checked = false;
    controls();
  }};
}
