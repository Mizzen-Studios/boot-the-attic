/** Private-pilot Fetch handler and durable cleanup orchestration.
 * NOT mounted. No public anonymous deployment is supported. The surrounding
 * deployment must remain Vercel-login-protected on every route. Cookies prove
 * possession of a browser session, not a Kiro/person account identity.
 */
import { createWorkerAllocator } from './vercel_worker_allocator.mjs';
import { PilotError } from './hosted_pilot_journal.mjs';
import { stopBoundWorker, inspectBoundWorker } from './vercel_worker_stop.mjs';

const COOKIE = '__Host-second_life_pilot';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const ROUTE = '/api/private-kiro';
const codes = {
  authentication_required: 401, csrf_required: 403, origin_not_allowed: 403,
  invalid_request: 400, method_not_allowed: 405, route_not_found: 404,
  worker_not_found: 404, session_worker_consumed: 409, pilot_capacity: 429, pilot_budget_exhausted: 429,
  pilot_session_capacity: 429, request_cancelled: 409,
  allocation_uncertain: 503, allocation_not_committed: 503, cleanup_unconfirmed: 503,
  ledger_write_uncertain: 503, ledger_busy: 503, ledger_unavailable: 503,
  ledger_invalid: 503, ledger_too_large: 503, deployment_scope_unverified: 503,
  admission_unavailable: 503, admission_invalid: 503, journal_unavailable: 503,
  zero_cost_account_unverified: 503, zero_cost_capacity_unreserved: 503,
  reconciliation_required: 503, logout_outcome_uncertain: 503,
};
const fail = code => { throw new PilotError(code); };
function cookie(secret, age) {
  return `${COOKIE}=${secret}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`;
}
function secretFrom(request) {
  const parts = (request.headers.get('cookie') || '').split(';').map(x => x.trim()).filter(Boolean);
  if (parts.length > 32) fail('invalid_request');
  const found = parts.filter(x => x.split('=')[0] === COOKIE);
  if (found.length > 1) fail('invalid_request');
  if (!found.length) return null;
  const secret = found[0].slice(COOKIE.length + 1);
  if (!TOKEN.test(secret)) fail('authentication_required');
  return secret;
}
function result(value, status = 200, extra = {}) {
  return new Response(JSON.stringify(value), { status,
    headers: { 'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra } });
}
async function exactBody(request, pattern) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') fail('invalid_request');
  const size = request.headers.get('content-length');
  if (size !== null && (!/^\d{1,4}$/.test(size) || Number(size) > 128)) fail('invalid_request');
  if (!request.body) fail('invalid_request');
  const reader = request.body.getReader(); const chunks = []; let count = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      count += value.byteLength;
      if (count > 128) { await reader.cancel(); fail('invalid_request'); }
      chunks.push(Buffer.from(value));
    }
    // Fixed JSON shapes exclude duplicate keys, caller identities, SDK options,
    // commands, account credentials, profile paths and provider handles.
    if (!pattern.test(Buffer.concat(chunks).toString('utf8'))) fail('invalid_request');
  } finally { reader.releaseLock(); }
}

export function createPilotController({ pilot, Sandbox, origin, image, verifyDeploymentScope,
  emergencyStops = null, clock = Date.now, logoutTimeoutMs = 5000 } = {}) {
  if (!pilot || !Sandbox || typeof verifyDeploymentScope !== 'function' ||
      (emergencyStops !== null && typeof emergencyStops.stopForCookie !== 'function') ||
      !Number.isSafeInteger(logoutTimeoutMs) || logoutTimeoutMs < 1 || logoutTimeoutMs > 5000) fail('pilot_infrastructure_required');
  let parsed; try { parsed = new URL(origin); } catch { fail('pilot_origin_required'); }
  if (parsed.protocol !== 'https:' || parsed.origin !== origin) fail('pilot_origin_required');
  const allocator = createWorkerAllocator({ Sandbox, journal: pilot.journal, scope: pilot.scope,
    image, verifyDeploymentScope, clock });
  async function verifyScope() {
    let actual; try { actual = await verifyDeploymentScope(); } catch { fail('deployment_scope_unverified'); }
    if (actual?.teamId !== pilot.scope.teamId || actual?.projectId !== pilot.scope.projectId) fail('deployment_scope_unverified');
  }
  async function reconcile({signal} = {}) {
    // This is a trusted host operation, never an unauthenticated browser route.
    // Durable records, not a caller-provided name, identify every stop target.
    if (signal?.aborted) fail('request_cancelled');
    await verifyScope();
    if (signal?.aborted) fail('request_cancelled');
    const summary = { stopped: 0, uncertain: 0 }; const unresolved=new Set();
    // Recovery never retries uncertain create/stop. Read exact original history,
    // then atomically revoke the old login only if terminal state is proven.
    for(const record of (await pilot.recoveryCandidates()).slice(0,8)) {
      if(signal?.aborted)fail('request_cancelled');
      try {
        const observed=await inspectBoundWorker(Sandbox,record);
        if(signal?.aborted)fail('request_cancelled');
        if(observed.state==='stopped' && await pilot.observeStopped(record)){summary.stopped++;unresolved.delete(record.leaseId);}
        else unresolved.add(record.leaseId);
      } catch {unresolved.add(record.leaseId);}
    }
    for (const request of (await pilot.due()).slice(0, 8)) {
      if (signal?.aborted) fail('request_cancelled');
      const record = await pilot.claimCleanup(request);
      if (signal?.aborted) fail('request_cancelled');
      if (!record) continue;
      try {
        await stopBoundWorker(Sandbox, record);
      } catch {
        await pilot.journal.quarantine(record);
        unresolved.add(record.leaseId); continue;
      }
      try {
        if (await pilot.journal.stopped(record)){summary.stopped++;unresolved.delete(record.leaseId);}
        else unresolved.add(record.leaseId);
      }
      catch { await pilot.journal.quarantine(record); unresolved.add(record.leaseId); }
    }
    summary.uncertain=unresolved.size;return summary;
  }
  async function handle(request) {
    let clearingCookie = false, revocationConfirmed = false, emergency = null;
    try {
      const url = new URL(request.url);
      if (url.origin !== origin || url.search || url.hash) fail('origin_not_allowed');
      if (request.headers.get('sec-fetch-site') !== 'same-origin') fail('origin_not_allowed');
      const suppliedOrigin = request.headers.get('origin');
      if ((request.method !== 'GET' || suppliedOrigin !== null) && suppliedOrigin !== origin) fail('origin_not_allowed');
      const path = url.pathname;
      if (![ROUTE + '/session', ROUTE + '/worker'].includes(path)) fail('route_not_found');
      if ((path.endsWith('/session') && !['GET', 'POST', 'DELETE'].includes(request.method)) ||
          (path.endsWith('/worker') && request.method !== 'POST')) fail('method_not_allowed');
      const secret = secretFrom(request);
      if (path.endsWith('/session') && request.method === 'DELETE') {
        await exactBody(request, /^\s*\{\s*\}\s*$/);
        // Strict same-origin checks above prevent cross-site logout. Clear the
        // local cookie even if plan evidence/Blob is unavailable. This is NOT
        // durable revocation of a copied credential.
        clearingCookie = true;
        emergency = emergencyStops ? await emergencyStops.stopForCookie(secret, request.headers.get('x-csrf-token') || '') :
          {known:false,stopAcknowledged:false,durableRevocationConfirmed:false};
      }
      if (path.endsWith('/session') && request.method === 'POST') {
        await exactBody(request, /^\s*\{\s*"consent"\s*:\s*true\s*\}\s*$/);
        await verifyScope();
        if (secret) {
          const auth=await pilot.authenticate(secret);
          return result(await pilot.status(auth)); // Never renew the cookie.
        }
        await reconcile();
        const session=await pilot.issueSession();
        const auth=await pilot.authenticate(session.secret,session.csrf);
        let worker;
        try {worker=await allocator.allocate(auth,{signal:request.signal});
          await pilot.authenticate(session.secret,session.csrf);
          if(request.signal?.aborted)fail('request_cancelled');
        } catch(error) {
          // Draft secret is never exposed if allocation/bind is uncertain.
          // Existing hard TTL and quarantine remain authoritative.
          try {await pilot.revoke(auth);await reconcile();} catch {}
          throw error;
        }
        return result({csrf:session.csrf,expiresAt:session.expiresAt,worker,
          liveKiro:false,signInAvailable:false},201,
          {'set-cookie':cookie(session.secret,Math.max(0,Math.floor((session.expiresAt-clock())/1000)))});
      }
      if (path.endsWith('/session') && request.method === 'DELETE') {
        let timer; const cleanupSignal = new AbortController();
        const check = () => {if(cleanupSignal.signal.aborted)fail('logout_outcome_uncertain');};
        const expired = new Promise((_,reject)=>{timer=setTimeout(()=>{
          cleanupSignal.abort();reject(new PilotError('logout_outcome_uncertain'));
        },logoutTimeoutMs);});
        const logout = async () => {
          const auth = await pilot.authenticate(secret, request.headers.get('x-csrf-token') || ''); check();
          await pilot.revoke(auth); check(); revocationConfirmed = true;
          await reconcile({signal:cleanupSignal.signal}); check();
          const cleanup = await pilot.cleanupStatus(auth); check();
          return result({ signedOut: true, cleanup: cleanup.unconfirmed ? 'unconfirmed' : 'acknowledged',
            liveKiro: false }, cleanup.unconfirmed ? 503 : 200, { 'set-cookie': cookie('', 0) });
        };
        try {return await Promise.race([logout(),expired]);} finally {clearTimeout(timer);}
      }
      const auth = await pilot.authenticate(secret,
        request.method === 'GET' ? null : request.headers.get('x-csrf-token') || '');
      if (request.method === 'GET') return result(await pilot.status(auth));
      await exactBody(request, /^\s*\{\s*"consent"\s*:\s*true\s*\}\s*$/);
      await reconcile(); // Observe old expired workers, but never retry quarantined creates.
      const worker = await allocator.allocate(auth, { signal: request.signal });
      // Recheck durable revocation after bind. Logout also atomically enqueues
      // cleanup, so a later race cannot restore a valid browser session.
      try { await pilot.authenticate(secret, request.headers.get('x-csrf-token') || ''); }
      catch { await reconcile(); fail('authentication_required'); }
      return result(worker, 201);
    } catch (error) {
      const code = Object.hasOwn(codes, error?.code) ? error.code : 'pilot_unavailable';
      return result({ error: code, liveKiro: false, signInAvailable: false, ...(clearingCookie ?
        {localSessionCleared:true, durableRevocationConfirmed:revocationConfirmed,
          cleanup:emergency?.stopAcknowledged ? 'stop_acknowledged' : 'unconfirmed'} : {}) }, codes[code] || 503,
        clearingCookie ? { 'set-cookie': cookie('', 0) } : {});
    }
  }
  return Object.freeze({ handle, reconcile });
}
