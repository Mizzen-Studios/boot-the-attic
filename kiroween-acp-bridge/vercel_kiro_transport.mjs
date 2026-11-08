/** Portless, session-bound transport for an already reviewed/provisioned Kiro VM.
 * No create/resume, provisioning, login on import, browser credentials, shell,
 * application-level resend, raw process logs, or caller-selected executable/path. Commands receive
 * request text on stdin only; account tokens stay inside the ephemeral VM.
 * The server must use a durable pilot journal and deploy behind Vercel protection.
 */
import { randomBytes } from 'node:crypto';
import { PilotError } from './hosted_pilot_journal.mjs';
const OPS = new Set(['status', 'login', 'connect', 'prompt', 'disconnect', 'close']);
const MAX_RESPONSE = 1_300_000;
const MAX_REQUEST = 100_000;
const RUNTIME = '/opt/second-life/hosted_vm_runtime.py';
const fail = code => { throw new PilotError(code); };
const plain = v => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const safe = /^[A-Za-z0-9_-]{8,128}$/;
function payload(op, body) {
  if (!OPS.has(op)) fail('invalid_runtime_operation');
  if (op === 'prompt') {
    if (!plain(body) || Object.keys(body).sort().join() !== 'consent,requestId,text' ||
        body.consent !== true || typeof body.text !== 'string' || !body.text.trim() ||
        body.text.length > 24000 || body.text.includes('\0') ||
        typeof body.requestId !== 'string' || !/^[a-f0-9-]{36}$/.test(body.requestId))
      fail('explicit_text_sharing_required');
  } else if (body !== undefined) fail('invalid_runtime_operation');
  const encoded = JSON.stringify({ op, ...(op === 'prompt' ? {body} : {}) }) + '\n';
  if (Buffer.byteLength(encoded) > MAX_REQUEST) fail('invalid_runtime_operation');
  return encoded;
}
const ERRORS = new Set(['worker_failed', 'invalid_request', 'worker_expired', 'response_limit',
  'deployment_gate_required', 'request_expired', 'connect_first', 'request_already_attempted', 'prompt_limit_reached',
  'explicit_text_sharing_required', 'invalid_prompt', 'invalid_request_id', 'operation_in_progress',
  'kiro_authentication_required', 'kiro_sign_in_advertised', 'kiro_request_rejected',
  'free_credit_gate_denied', 'free_usage_capability_not_advertised', 'agent_disconnected', 'agent_timeout',
  'safe_session_config_not_advertised', 'safe_session_config_not_verified', 'text_only_agent_not_verified',
  'invalid_agent_protocol', 'unexpected_agent_data', 'unexpected_agent_text', 'empty_response',
  'cleanup_unconfirmed_stop_server', 'private_bridge_error']);
const STATES = new Set(['disconnected','connecting','ready','checking_credits','responding',
  'disconnecting','disconnected_after_error','cleanup_unconfirmed','unavailable']);
const LOGIN = new Set(['not_started','starting','awaiting_browser','completed_not_verified','failed','expired',
  'cleanup_unconfirmed','account_verified_by_free_usage','not_checked_saved_login_preserved','unavailable']);
const NOTICE = 'Further chat is blocked because the post-response free-credit check failed. Do not resend this message.';
function statusView(s) {
  if (!plain(s) || Object.keys(s).some(k => !['state','login','freeCredits','isolation',
      'liveCliIntegrationVerified','promptsThisLaunch','promptLimit'].includes(k)) ||
      !STATES.has(s.state) || !plain(s.login) || !LOGIN.has(s.login.state) ||
      Object.keys(s.login).some(k => !['state','url','code'].includes(k)) ||
      s.isolation !== 'dedicated-provider-vm' || s.liveCliIntegrationVerified !== false ||
      !(s.freeCredits === null || (Number.isFinite(s.freeCredits) && s.freeCredits >= 0 && s.freeCredits <= 1e9)))
    fail('invalid_runtime_response');
  for (const k of ['promptsThisLaunch','promptLimit']) if (s[k] !== undefined &&
      (!Number.isSafeInteger(s[k]) || s[k] < 0 || s[k] > 1000)) fail('invalid_runtime_response');
  if ('url' in s.login || 'code' in s.login) {
    if (s.login.state !== 'awaiting_browser' ||
        !/^https:\/\/view\.awsapps\.com\/start\/?#\/device(?:\?user_code=[A-Z0-9]{4}-[A-Z0-9]{4})?$/.test(s.login.url || '') ||
        !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(s.login.code || '')) fail('invalid_runtime_response');
  }
  return s;
}
function validOutput(value, op) {
  if (!plain(value) || typeof value.ok !== 'boolean') fail('invalid_runtime_response');
  if (!value.ok) {
    if (Object.keys(value).sort().join() !== 'error,ok' || !ERRORS.has(value.error)) fail('invalid_runtime_response');
    return {ok: false, error: value.error};
  }
  if (Object.keys(value).sort().join() !== 'ok,result' || !plain(value.result)) fail('invalid_runtime_response');
  const r = value.result;
  if (op === 'close') {
    if (Object.keys(r).join() !== 'closed' || r.closed !== true) fail('invalid_runtime_response');
  } else if (op === 'prompt') {
    if (Object.keys(r).some(k => !['status','text','notice'].includes(k)) ||
        typeof r.text !== 'string' || r.text.length > 200000 ||
        (r.notice !== undefined && r.notice !== NOTICE)) fail('invalid_runtime_response');
    statusView(r.status);
  } else {
    if (Object.keys(r).join() !== 'status') fail('invalid_runtime_response');
    statusView(r.status);
  }
  return {ok: true, result: r};
}

export function createVercelKiroTransport({ Sandbox, pilot, verifyDeploymentScope, emergencyStops = null, clock = Date.now,
  operationId = () => randomBytes(32).toString('base64url') } = {}) {
  if (!Sandbox || typeof Sandbox.get !== 'function' || !pilot ||
      !['claimRuntimeOperation', 'completeRuntimeOperation', 'failRuntimeOperation'].every(k => typeof pilot[k] === 'function') ||
      typeof verifyDeploymentScope !== 'function' || (emergencyStops !== null &&
        !['remember','stopForOwner'].every(k=>typeof emergencyStops[k]==='function'))) fail('runtime_infrastructure_required');
  return Object.freeze({
    async request(auth, {leaseId, op, body, signal} = {}) {
      const input = payload(op, body);
      if (signal?.aborted) fail('request_cancelled');
      const scope = await verifyDeploymentScope();
      if (scope?.teamId !== pilot.scope.teamId || scope?.projectId !== pilot.scope.projectId)
        fail('deployment_scope_unverified');
      const id = operationId();
      // CAS claim reserves an attempt BEFORE contacting the VM. Revocation,
      // wrong owner, duplicates and concurrent operations fail in the journal.
      const binding = await pilot.claimRuntimeOperation(auth, leaseId, id);
      let deadline, command, originalSession, cleanupPromise, emergencyRegistered = false, terminal = false;
      const controller = new AbortController();
      let rejectAbort;
      const abortPromise = new Promise((_, reject) => { rejectAbort = reject; });
      const stopRelay = () => {
        terminal = true; controller.abort();
        if (command) { try { command.kill('SIGKILL', {abortSignal: AbortSignal.timeout(2000)}).catch(() => {}); } catch {} }
        // Relay death alone cannot cancel the independent Kiro daemon. Stop the
        // exact verified nonpersistent session, never a resumable sandbox name.
        // Keep the journal cleanup-due even if this succeeds; do not claim erasure.
        if (originalSession && !cleanupPromise) cleanupPromise=(async()=>{
          let stopTimer; const stopController=new AbortController();
          const timedOut=new Promise(resolve=>{stopTimer=setTimeout(()=>{stopController.abort();resolve(null);},2000);});
          const stopping=Promise.resolve().then(()=>emergencyRegistered ? emergencyStops.stopForOwner(auth) :
            originalSession.stop({signal:stopController.signal})).catch(()=>null);
          try {return await Promise.race([stopping,timedOut]);} finally {clearTimeout(stopTimer);}
        })();
      };
      const onAbort = () => { stopRelay(); rejectAbort(new PilotError('request_cancelled')); };
      signal?.addEventListener('abort', onAbort, {once:true});
      try {
        if (!plain(binding) || !/^second-life-[a-f0-9]{32}$/.test(binding.name || '') ||
            !safe.test(binding.sessionId || '') || !Number.isSafeInteger(binding.expiresAt) ||
            binding.expiresAt <= clock() || signal?.aborted) fail('runtime_unavailable');
        const remaining = Math.min(45_000, binding.expiresAt - clock());
        const endsAt = clock() + remaining;
        const deadlinePromise = new Promise((_, reject) => {
          deadline = setTimeout(() => { stopRelay(); reject(new PilotError('runtime_outcome_uncertain')); }, remaining);
        });
        const check = () => { if (terminal || signal?.aborted || clock() >= endsAt) { stopRelay(); fail('request_cancelled'); } };
        const execute = async () => {
          const box = await Sandbox.get({name: binding.name, resume: false});
          // Never use box.runCommand/getCommand: those can silently resume.
          check();
          if (box.persistent !== false) fail('runtime_persistence_rejected');
          const session = box.currentSession();
          if (session.sessionId !== binding.sessionId || session.status !== 'running' || signal?.aborted || clock() >= endsAt)
            fail('runtime_session_changed');
          originalSession = session;
          if (emergencyStops) { emergencyStops.remember(auth, session, {persistent:false, expiresAt:binding.expiresAt}); emergencyRegistered = true; }
          // SDK may retry relay creation. An orphan relay has no input, cannot
          // call Kiro, and exits after its stdin deadline. Never resend a prompt.
          command = await session.runCommand({cmd: 'python3', args: [RUNTIME, 'request'],
            cwd: '/opt/second-life', detached: true, stdin: true,
            signal: controller.signal, timeoutMs: remaining});
          check();
          // Start draining before stdin to avoid deadlock on bounded pipe output.
          let output = ''; let bytes = 0;
          const drain = (async () => {
            for await (const log of command.logs({signal: controller.signal})) {
              if (log.stream !== 'stdout' || typeof log.data !== 'string') fail('invalid_runtime_response');
              bytes += Buffer.byteLength(log.data);
              if (bytes > MAX_RESPONSE) fail('invalid_runtime_response');
              output += log.data;
            }
          })();
          // Catch immediately so a stream error cannot become an unhandled promise
          // while a stdin write is pending. Promise.all below observes the error.
          drain.catch(() => {});
          if (signal?.aborted || clock() >= endsAt) fail('request_cancelled');
          // One write, once. A failed write can be partial: NEVER resend it.
          await command.writeStdin(JSON.stringify({...JSON.parse(input), expiresAt: endsAt}) + '\n', {abortSignal: controller.signal});
          check(); // A delayed write must never be followed by a late EOF.
          await command.closeStdin({abortSignal: controller.signal});
          check();
          const [finished] = await Promise.all([command.wait({signal: controller.signal}), drain]);
          check();
          if (finished.exitCode !== 0) fail('runtime_outcome_uncertain');
          let response;
          try { response = JSON.parse(output); } catch { fail('invalid_runtime_response'); }
          return validOutput(response, op);
        };
        const result = await Promise.race([execute(), deadlinePromise, abortPromise]);
        if (signal?.aborted || clock() >= binding.expiresAt) fail('request_cancelled');
        // Final CAS rechecks owner revocation and worker expiry. Never deliver a
        // late answer after logout or restore a revoked worker to ready.
        if (await Promise.race([pilot.completeRuntimeOperation(auth, leaseId, id), deadlinePromise, abortPromise]) !== true) fail('runtime_unavailable');
        check();
        if (clock() >= binding.expiresAt) fail('request_cancelled');
        return result;
      } catch (error) {
        stopRelay();
        // Retain the attempted ID; block further operations and enqueue cleanup.
        // A failed ledger write may already have committed. Never replay it here.
        let bookkeepingTimer;
        try { await Promise.race([pilot.failRuntimeOperation(auth, leaseId, id),
          new Promise(resolve=>{bookkeepingTimer=setTimeout(resolve,5000);})]); } catch {}
        finally {clearTimeout(bookkeepingTimer);}
        throw error instanceof PilotError ? error : new PilotError('runtime_outcome_uncertain');
      } finally {
        clearTimeout(deadline); signal?.removeEventListener('abort', onAbort);
        // Do not let the Function return/freeze while cleanup is merely queued.
        if (cleanupPromise) await cleanupPromise;
      }
    },
  });
}
