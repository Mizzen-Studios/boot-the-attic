/** Private-pilot durable journal using the official @vercel/blob SDK shape.
 * No network call on import/construction. No provisioning, token handling,
 * anonymous public service, Kiro credentials, prompts or model execution.
 * All SDK reads bypass cache; every write is conditional. A single bounded
 * private blob makes ownership, revocation and capacity changes atomic.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isFreshHobbyPlan, PILOT_LIMITS } from './vercel_hobby_plan.mjs';

const PATH = 'second-life/private-pilot-ledger-v1.json';
const MAX_BYTES = 262144;
const SESSION_MS = 600_000;
const WORKER_MS = 600_000;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const MAX_SESSIONS = 64;
const MAX_LEASES = 20;
const plain = x => x !== null && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype;
const hash = x => createHash('sha256').update(x).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const clone = x => structuredClone(x);
const integer = x => Number.isSafeInteger(x) && x >= 0;
const sameScope = (a, b) => plain(a) && plain(b) && a.teamId === b.teamId && a.projectId === b.projectId;
const sameOwner = (a, b) => plain(a) && plain(b) && ['issuer', 'tenant', 'subject', 'loginSession'].every(k => a[k] === b[k]);
const matches = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export class PilotError extends Error { constructor(code) { super(code); this.code = code; this.name = 'PilotError'; } }
const fail = code => { throw new PilotError(code); };

async function decodeBody(stream) {
  if (!stream || typeof stream.getReader !== 'function') fail('ledger_invalid');
  const reader = stream.getReader(); const chunks = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); fail('ledger_too_large'); }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch (e) { if (e instanceof PilotError) throw e; fail('ledger_invalid'); }
  finally { reader.releaseLock(); }
}

export function createPilotJournal({ blob, storeId, scope, origin, planEvidence, clock = Date.now, ioTimeoutMs = 5000 } = {}) {
  if (!blob || !['get', 'put'].every(k => typeof blob[k] === 'function') ||
      typeof blob.BlobPreconditionFailedError !== 'function' ||
      typeof blob.BlobPathnameAlreadyExistsError !== 'function' ||
      !/^store_[A-Za-z0-9_-]{8,100}$/.test(storeId || '') ||
      !plain(scope) || !/^team_[A-Za-z0-9_-]+$/.test(scope.teamId || '') ||
      !/^prj_[A-Za-z0-9_-]+$/.test(scope.projectId || '') || typeof planEvidence !== 'function' || !Number.isSafeInteger(ioTimeoutMs) ||
      ioTimeoutMs < 1 || ioTimeoutMs > 5000) fail('pilot_infrastructure_required');
  let url; try { url = new URL(origin); } catch { fail('pilot_origin_required'); }
  if (url.protocol !== 'https:' || url.origin !== origin || url.username || url.password) fail('pilot_origin_required');
  const boundScope = Object.freeze(clone(scope));
  const issuer = origin + '/private-pilot';
  const tenant = `${scope.teamId}/${scope.projectId}`;
  const now = () => { const v = clock(); if (!integer(v)) fail('clock_invalid'); return v; };
  async function io(operation, code) {
    let timer;
    const timeout = new Promise((_, reject) => {timer=setTimeout(()=>reject(new PilotError(code)),ioTimeoutMs);});
    try {return await Promise.race([Promise.resolve().then(operation),timeout]);}
    finally {clearTimeout(timer);}
  }
  function empty() { return { version: 1, scope: boundScope, origin, revision: 0,
    sessions: [], leases: [], allocated: { creations: 0, activeCpuMs: 0, memoryMbMs: 0 } }; }
  function validate(state) {
    if (!plain(state) || state.version !== 1 || !sameScope(state.scope, boundScope) || state.origin !== origin ||
        !integer(state.revision) || !Array.isArray(state.sessions) || state.sessions.length > MAX_SESSIONS ||
        !Array.isArray(state.leases) || state.leases.length > MAX_LEASES || !plain(state.allocated) ||
        !['creations', 'activeCpuMs', 'memoryMbMs'].every(k => integer(state.allocated[k]))) fail('ledger_invalid');
    const sessionIds = new Set(); const leaseIds = new Set(); const workerNames = new Set();
    for (const s of state.sessions) {
      if (!plain(s) || !/^[a-f0-9]{64}$/.test(s.id || '') || sessionIds.has(s.id) ||
          !TOKEN.test(s.csrf || '') || !TOKEN.test(s.subject || '') || !integer(s.expiresAt) ||
          typeof s.revoked !== 'boolean' ||
          (s.createdAt !== undefined && (!integer(s.createdAt) || s.expiresAt > s.createdAt + SESSION_MS))) fail('ledger_invalid');
      sessionIds.add(s.id);
    }
    for (const l of state.leases) {
      if (!plain(l) || !TOKEN.test(l.leaseId || '') || leaseIds.has(l.leaseId) ||
          !/^second-life-[a-f0-9]{32}$/.test(l.name || '') || workerNames.has(l.name) ||
          !sameScope(l.scope, boundScope) || !plain(l.owner) || l.owner.issuer !== issuer || l.owner.tenant !== tenant ||
          !sessionIds.has(l.owner.loginSession) || !TOKEN.test(l.owner.subject || '') ||
          !integer(l.expiresAt) || !integer(l.createdAt) ||
          !['reserved', 'active', 'stopping', 'cleanup_due', 'reconciling', 'quarantined', 'stopped'].includes(l.state)) fail('ledger_invalid');
      if (l.sessionId !== undefined && !/^[A-Za-z0-9_-]{8,128}$/.test(l.sessionId)) fail('ledger_invalid');
      if (l.state === 'reconciling' && (!TOKEN.test(l.cleanupToken || '') || !integer(l.cleanupUntil))) fail('ledger_invalid');
      if (l.runtime !== undefined) {
        const r = l.runtime;
        if (!plain(r) || !/^[A-Za-z0-9_-]{8,128}$/.test(r.sessionId || '') ||
            !['ready', 'busy', 'blocked'].includes(r.state) || !Array.isArray(r.attempts) ||
            r.attempts.length > 64 || new Set(r.attempts).size !== r.attempts.length ||
            r.attempts.some(id => !TOKEN.test(id)) ||
            (r.state === 'busy' && (!TOKEN.test(r.operationId || '') || !r.attempts.includes(r.operationId))))
          fail('ledger_invalid');
      }
      leaseIds.add(l.leaseId); workerNames.add(l.name);
    }
    return state;
  }
  function checkEntitlement(entitlement) {
    const at = now();
    if (!isFreshHobbyPlan(entitlement, boundScope, at, storeId)) fail('zero_cost_account_unverified');
  }
  async function read() {
    const entitlement = await io(()=>planEvidence(), 'zero_cost_account_unverified');
    checkEntitlement(entitlement);
    let result;
    try { result = await io(()=>blob.get(PATH, { access: 'private', storeId, useCache: false }), 'ledger_unavailable'); }
    catch { fail('ledger_unavailable'); }
    checkEntitlement(entitlement);
    if (result === null) return { state: empty(), etag: null, entitlement };
    if (result?.statusCode !== 200 || typeof result.blob?.etag !== 'string' ||
        !result.blob.etag || result.blob.etag.length > 512 ||
        (integer(result.blob.size) && result.blob.size > MAX_BYTES)) fail('ledger_invalid');
    const state = validate(await io(()=>decodeBody(result.stream), 'ledger_unavailable'));
    checkEntitlement(entitlement);
    return { state, etag: result.blob.etag, entitlement };
  }
  async function transact(change) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { state, etag, entitlement } = await read();
      checkEntitlement(entitlement);
      const answer = change(state, entitlement);
      if (answer && typeof answer.then === 'function') fail('async_transaction_rejected');
      state.revision++; validate(state);
      const body = JSON.stringify(state);
      if (Buffer.byteLength(body) > MAX_BYTES) fail('ledger_too_large');
      checkEntitlement(entitlement);
      try {
        await io(()=>blob.put(PATH, body, { access: 'private', storeId,
          contentType: 'application/json', addRandomSuffix: false,
          allowOverwrite: etag !== null, ...(etag ? { ifMatch: etag } : {}) }), 'ledger_write_uncertain');
        return clone(answer);
      } catch (e) {
        // Only a documented, definitely-not-written CAS conflict is retried.
        // Unknown write outcome may already be committed. Do not replay it.
        if ((etag && e instanceof blob.BlobPreconditionFailedError) ||
            (!etag && e instanceof blob.BlobPathnameAlreadyExistsError)) continue;
        fail('ledger_write_uncertain');
      }
    }
    fail('ledger_busy');
  }
  function session(state, owner, at = now()) {
    if (!plain(owner) || owner.issuer !== issuer || owner.tenant !== tenant) fail('authentication_required');
    const found = state.sessions.find(s => s.id === owner.loginSession && s.subject === owner.subject);
    if (!found || found.revoked || !integer(found.createdAt) || found.expiresAt > found.createdAt + SESSION_MS || found.expiresAt <= at) fail('authentication_required');
    return found;
  }
  function ownerFor(s) { return { issuer, tenant, subject: s.subject, loginSession: s.id }; }
  function lease(state, request) {
    if (!sameScope(request.scope, boundScope)) fail('worker_not_found');
    const l = state.leases.find(x => x.leaseId === request.leaseId);
    if (!l || (request.owner && !sameOwner(l.owner, request.owner))) fail('worker_not_found');
    return l;
  }
  const journal = {
    async reserve(request) {
      const leaseId = token();
      return transact((state, evidence) => {
        const at = now(); const s = session(state, request.owner, at);
        if (!sameScope(request.scope, boundScope) || !/^second-life-[a-f0-9]{32}$/.test(request.name || '') ||
            !integer(request.expiresAt) || request.expiresAt <= at || request.expiresAt > s.expiresAt ||
            request.expiresAt > at + WORKER_MS ||
            !integer(request.requestedCpuMs) || !integer(request.requestedMemoryMbMs) ||
            request.requestedCpuMs < request.expiresAt - at ||
            request.requestedMemoryMbMs < 2048 * Math.ceil((request.expiresAt - at) / 60000) * 60000)
          fail('reservation_invalid');
        if (state.leases.some(l => sameOwner(l.owner, request.owner))) fail('session_worker_consumed');
        // One worker across the protected pilot, not one per resettable browser.
        // Quarantine and in-flight allocations consume capacity until reconciled.
        if (state.leases.some(l => l.state !== 'stopped')) fail('pilot_capacity');
        if (state.leases.length >= MAX_LEASES || state.allocated.creations >= MAX_LEASES) fail('pilot_budget_exhausted');
        const required = { creations: 1, activeCpuMs: request.requestedCpuMs, memoryMbMs: request.requestedMemoryMbMs };
        // Local lifetime admission caps, NOT claimed provider remaining quota.
        // Hobby itself refuses excess usage rather than charging overage. A
        // quota error is unavailable capacity, never permission to upgrade.
        for (const key of Object.keys(required)) {
          if (state.allocated[key] + required[key] > PILOT_LIMITS[key]) fail('pilot_budget_exhausted');
        }
        const record = { leaseId, owner: clone(request.owner), scope: boundScope,
          name: request.name, image: request.image, expiresAt: request.expiresAt,
          createdAt: at, state: 'reserved' };
        state.leases.push(record);
        for (const key of Object.keys(required)) state.allocated[key] += required[key];
        return { ...record, evidence: { ...evidence, reserved: required } };
      });
    },
    bind(request) { return transact(state => {
      const l = lease(state, request);
      if (l.state !== 'reserved' || l.expiresAt <= now() || l.name !== request.name || l.expiresAt !== request.expiresAt) return false;
      try { session(state, request.owner); } catch { return false; }
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(request.sessionId || '')) return false;
      l.sessionId = request.sessionId; l.state = 'active'; return true;
    }); },
    async lookup(request) {
      const { state } = await read();
      try { return clone(lease(state, request)); } catch { return null; }
    },
    claimStop(request) { return transact(state => {
      const l = lease(state, request);
      if (l.state !== 'active') return false;
      l.state = 'stopping'; return true;
    }); },
    quarantine(request) { return transact(state => {
      const l = lease(state, request);
      if (request.cleanupToken && request.cleanupToken !== l.cleanupToken) return false;
      if (l.state !== 'stopped') l.state = 'quarantined';
      return true;
    }); },
    stopped(request) { return transact(state => {
      const l = lease(state, request);
      if (request.cleanupToken && request.cleanupToken !== l.cleanupToken) return false;
      l.state = 'stopped';
      const ownerSession=state.sessions.find(s=>s.id===l.owner.loginSession);
      if(ownerSession)ownerSession.revoked=true;
      return true;
    }); },
  };
  return Object.freeze({
    journal: Object.freeze(journal), scope: boundScope,
    // Server-only binding after a successful reviewed bootstrap. No browser
    // input may supply sessionId. Never replace an existing VM binding.
    bindRuntime(auth, leaseId, sessionId) { return transact(state => {
      session(state, auth); const l = lease(state, { leaseId, owner: auth, scope: boundScope });
      if (l.state !== 'active' || l.expiresAt <= now() || l.runtime || sessionId !== l.sessionId ||
          !/^[A-Za-z0-9_-]{8,128}$/.test(sessionId || '')) fail('runtime_binding_rejected');
      l.runtime = { sessionId, state: 'ready', attempts: [] }; return true;
    }); },
    claimRuntimeOperation(auth, leaseId, operationId) { return transact(state => {
      session(state, auth); const l = lease(state, { leaseId, owner: auth, scope: boundScope });
      if (l.state !== 'active' || l.expiresAt <= now() || !l.runtime ||
          l.runtime.state !== 'ready') fail('runtime_unavailable');
      if (!TOKEN.test(operationId || '') || l.runtime.attempts.includes(operationId)) fail('duplicate_operation');
      if (l.runtime.attempts.length >= 64) fail('runtime_operation_limit');
      l.runtime.attempts.push(operationId); l.runtime.operationId = operationId; l.runtime.state = 'busy';
      return { name: l.name, sessionId: l.runtime.sessionId, expiresAt: l.expiresAt };
    }); },
    completeRuntimeOperation(auth, leaseId, operationId) { return transact(state => {
      session(state, auth); const l = lease(state, { leaseId, owner: auth, scope: boundScope });
      if (l.state !== 'active' || l.expiresAt <= now() || l.runtime?.state !== 'busy' ||
          l.runtime.operationId !== operationId) fail('runtime_unavailable');
      l.runtime.state = 'ready'; delete l.runtime.operationId; return true;
    }); },
    failRuntimeOperation(auth, leaseId, operationId) { return transact(state => {
      // Allow bookkeeping after revocation, but only the original owner/claim.
      const l = lease(state, { leaseId, owner: auth, scope: boundScope });
      if (!l.runtime || l.runtime.state === 'blocked' || !l.runtime.attempts.includes(operationId)) return false;
      l.runtime.state = 'blocked'; delete l.runtime.operationId;
      // Hard provider TTL is still authoritative if cleanup cannot run.
      if (l.state === 'active') l.state = 'cleanup_due';
      return true;
    }); },
    async issueSession() {
      const secret = token(); const csrf = token(); const subject = token(); const id = hash(secret);
      const createdAt=now(); const expiresAt = createdAt + SESSION_MS;
      await transact(state => {
        // Bounded lifetime journal. No user-triggered clear/reset operation.
        if (state.sessions.length >= MAX_SESSIONS) fail('pilot_session_capacity');
        state.sessions.push({ id, csrf, subject, createdAt, expiresAt, revoked: false });
        return true;
      });
      return { secret, csrf, expiresAt };
    },
    async authenticate(secret, csrf = null) {
      if (typeof secret !== 'string' || !TOKEN.test(secret)) fail('authentication_required');
      const { state } = await read(); const id = hash(secret);
      const s = state.sessions.find(x => x.id === id);
      if (!s || s.revoked || !integer(s.createdAt) || s.expiresAt > s.createdAt + SESSION_MS || s.expiresAt <= now()) fail('authentication_required');
      if (csrf !== null && (!TOKEN.test(csrf || '') || !matches(csrf, s.csrf))) fail('csrf_required');
      return { ...ownerFor(s), expiresAt: s.expiresAt, csrfDigest: hash(s.csrf) };
    },
    async status(auth) {
      const { state } = await read(); const s = session(state, auth);
      const leases = state.leases.filter(l => sameOwner(l.owner, auth) && l.state !== 'stopped');
      return { expiresAt: s.expiresAt, csrf: s.csrf, worker: leases.length ? { leaseId: leases[0].leaseId,
        state: leases[0].state, expiresAt: leases[0].expiresAt } : null,
        liveKiro: false, signInAvailable: false };
    },
    revoke(auth) { return transact(state => {
      const s = state.sessions.find(x => sameOwner(ownerFor(x), auth));
      if (!s) fail('authentication_required');
      s.revoked = true;
      for (const l of state.leases) {
        if (sameOwner(l.owner, auth) && !['stopped', 'quarantined', 'reconciling'].includes(l.state)) l.state = 'cleanup_due';
      }
      return true;
    }); },
    async cleanupStatus(auth) {
      const { state } = await read();
      return { unconfirmed: state.leases.filter(l => sameOwner(l.owner, auth) && l.state !== 'stopped').length };
    },
    async recoveryCandidates() {
      const {state}=await read();
      return state.leases.filter(l=>l.state!=='stopped' && typeof l.sessionId==='string')
        .map(l=>({leaseId:l.leaseId,name:l.name,sessionId:l.sessionId,scope:boundScope}));
    },
    observeStopped(request) { return transact(state=>{
      const l=lease(state,request);
      if(l.sessionId!==request.sessionId || l.name!==request.name)fail('worker_not_found');
      if(l.state==='stopped')return false;
      // Trusted read-only provider evidence has already verified this exact
      // original session terminal without a snapshot. Atomically revoke owner.
      l.state='stopped';delete l.cleanupToken;delete l.cleanupUntil;
      const s=state.sessions.find(s=>s.id===l.owner.loginSession);if(s)s.revoked=true;
      return true;
    }); },
    async due() {
      const { state } = await read(); const at = now();
      return state.leases.filter(l => !['stopped', 'quarantined'].includes(l.state) &&
        (l.state !== 'reconciling' || l.cleanupUntil <= at) &&
        (l.state === 'cleanup_due' || l.expiresAt <= at ||
         state.sessions.some(s => s.id === l.owner.loginSession && (s.revoked || s.expiresAt <= at))))
        .map(l => ({ leaseId: l.leaseId, scope: boundScope }));
    },
    claimCleanup(request) { return transact(state => {
      const l = lease(state, request); const at = now();
      if (['stopped', 'quarantined'].includes(l.state) ||
          (l.state === 'reconciling' && l.cleanupUntil > at)) return null;
      if (l.state !== 'cleanup_due' && l.expiresAt > at &&
          !state.sessions.some(s => s.id === l.owner.loginSession && (s.revoked || s.expiresAt <= at))) return null;
      l.state = 'reconciling'; l.cleanupToken = token(); l.cleanupUntil = at + 30_000;
      return { leaseId: l.leaseId, name: l.name, sessionId:l.sessionId, scope: boundScope, cleanupToken: l.cleanupToken };
    }); },
  });
}
