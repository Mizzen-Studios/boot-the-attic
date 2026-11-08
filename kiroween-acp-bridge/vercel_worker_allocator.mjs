/**
 * Server-only Vercel allocation boundary. Not imported by either app server.
 *
 * Uses the documented Sandbox SDK, never the fake hosted lifecycle prototype.
 * This allocates a network-denied VM with no uploaded project or commands,
 * not a live Kiro worker. Image review is a trusted host prerequisite. No login,
 * process execution, credential copying, prompt, HTTP route or enable flag exists.
 * A production host must supply real authentication, durable atomic admission
 * and fresh provider billing evidence. See HOSTED-KIRO-ARCHITECTURE.md.
 */
import { randomBytes } from 'node:crypto';

const TTL_MS = 600_000;
const EVIDENCE_TTL_MS = 60_000;
const ID = /^[A-Za-z0-9_-]{16,128}$/;
const SUBJECT = /^[^\x00-\x1f\x7f]{1,256}$/;
const REQUIRED_JOURNAL = ['reserve', 'bind', 'lookup', 'quarantine', 'claimStop', 'stopped'];

export class WorkerBoundaryError extends Error {
  constructor(code) {
    super(code);
    this.name = 'WorkerBoundaryError';
    this.code = code;
  }
}
const fail = (code) => { throw new WorkerBoundaryError(code); };
const plain = value => value !== null && typeof value === 'object' &&
  Object.getPrototypeOf(value) === Object.prototype;
const integer = value => Number.isSafeInteger(value) && value >= 0;

function identity(auth, now) {
  // Only verified middleware output belongs here. Never pass request JSON.
  if (!plain(auth) || !['issuer', 'tenant', 'subject', 'loginSession'].every(
    key => typeof auth[key] === 'string' && SUBJECT.test(auth[key])) ||
    !integer(auth.expiresAt) || auth.expiresAt <= now) fail('authentication_required');
  return Object.freeze({ issuer: auth.issuer, tenant: auth.tenant,
    subject: auth.subject, loginSession: auth.loginSession });
}
function sameOwner(a, b) {
  return plain(a) && plain(b) && ['issuer', 'tenant', 'subject', 'loginSession']
    .every(key => a[key] === b[key]);
}
function sameScope(a, b) {
  return plain(a) && plain(b) && a.teamId === b.teamId && a.projectId === b.projectId;
}
const memoryReservation = durationMs => 2048 * Math.ceil(durationMs / 60_000) * 60_000;
function validLeaseId(value) { return typeof value === 'string' && ID.test(value); }

/** Pure plan builder. This does not contact Vercel or verify an account. */
export function allocationPlan({ image, name, timeout }) {
  // Require an immutable approved image; never an unreviewed :latest image.
  if (typeof image !== 'string' || !/^[a-z0-9][a-z0-9/_-]{1,200}@sha256:[a-f0-9]{64}$/.test(image))
    fail('reviewed_image_required');
  if (typeof name !== 'string' || !/^second-life-[a-f0-9]{32}$/.test(name)) fail('invalid_worker_name');
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > TTL_MS) fail('invalid_worker_timeout');
  return Object.freeze({ name, image, resources: Object.freeze({ vcpus: 1 }),
    timeout, persistent: false, networkPolicy: 'deny-all',
    ports: Object.freeze([]), env: Object.freeze({}),
    tags: Object.freeze({ purpose: 'second-life-empty-worker' }) });
}

function checkEvidence(evidence, scope, now, durationMs) {
  if (!plain(evidence) || evidence.plan !== 'hobby' ||
      evidence.teamId !== scope.teamId || evidence.projectId !== scope.projectId ||
      evidence.source !== 'verified-vercel-account' ||
      evidence.eligibility !== 'personal-noncommercial' ||
      !validLeaseId(evidence.recordId) || !integer(evidence.checkedAt) ||
      evidence.checkedAt > now || now - evidence.checkedAt > EVIDENCE_TTL_MS ||
      !integer(evidence.validUntil) || evidence.validUntil < now + durationMs)
    fail('zero_cost_account_unverified');
  // These must be ATOMICALLY reserved with the lease, not a stale display read.
  // Network stays denied and no ports are open, so no model/API traffic exists.
  const q = evidence.reserved;
  const minimumMemoryMbMs = memoryReservation(durationMs);
  if (!plain(q) || !integer(q.creations) || q.creations < 1 ||
      !integer(q.activeCpuMs) || q.activeCpuMs < durationMs ||
      !integer(q.memoryMbMs) || q.memoryMbMs < minimumMemoryMbMs)
    fail('zero_cost_capacity_unreserved');
}

/**
 * All dependencies are TRUSTED SERVER dependencies, not user-supplied data.
 * Sandbox is the official @vercel/sandbox Sandbox class, scoped to deployment
 * OIDC. It must not be a browser SDK or an operator credential inside the VM.
 * journal is a durable transactional implementation; no in-memory default.
 */
export function createWorkerAllocator({ Sandbox, journal, scope, image, verifyDeploymentScope,
  clock = Date.now, makeName = () => `second-life-${randomBytes(16).toString('hex')}` } = {}) {
  if (!Sandbox || typeof Sandbox.create !== 'function' || typeof Sandbox.get !== 'function' ||
      !journal || !REQUIRED_JOURNAL.every(key => typeof journal[key] === 'function') ||
      typeof verifyDeploymentScope !== 'function' ||
      !plain(scope) || typeof scope.teamId !== 'string' || !scope.teamId.startsWith('team_') ||
      typeof scope.projectId !== 'string' || !scope.projectId.startsWith('prj_'))
    fail('host_infrastructure_required');
  const configuredScope = Object.freeze({ teamId: scope.teamId, projectId: scope.projectId });
  // Validate the immutable image at construction, before journal/provider calls.
  allocationPlan({ image, name: 'second-life-' + '0'.repeat(32), timeout: TTL_MS });

  async function verifyScope() {
    // OIDC chooses the actual SDK project. Merely passing a project label to
    // this allocator does not select it. The host must independently verify
    // the current deployment identity using supported OIDC verification.
    let actual;
    try { actual = await verifyDeploymentScope(); }
    catch { fail('deployment_scope_unverified'); }
    if (!plain(actual) || actual.teamId !== configuredScope.teamId ||
        actual.projectId !== configuredScope.projectId) fail('deployment_scope_unverified');
  }
  async function quarantine(leaseId, reason) {
    try { await journal.quarantine({ leaseId, scope: configuredScope, reason }); }
    catch { fail('journal_unavailable'); }
  }
  async function stopCreated(box, leaseId) {
    try { await box.stop(); }
    catch { await quarantine(leaseId, 'provider_stop_uncertain'); fail('cleanup_unconfirmed'); }
    try { await journal.stopped({ leaseId, scope: configuredScope }); }
    catch { await quarantine(leaseId, 'stop_record_uncertain'); fail('cleanup_unconfirmed'); }
  }

  return Object.freeze({
    async allocate(auth, { signal } = {}) {
      const started = clock();
      const owner = identity(auth, started);
      if (signal?.aborted) fail('request_cancelled');
      await verifyScope();
      const expiresAt = Math.min(started + TTL_MS, auth.expiresAt);
      const name = makeName();
      const requestPlan = allocationPlan({ image, name, timeout: expiresAt - started });
      let reservation;
      try {
        reservation = await journal.reserve({ owner, scope: configuredScope, name,
          expiresAt, image, requestedCpuMs: requestPlan.timeout,
          requestedMemoryMbMs: memoryReservation(requestPlan.timeout) });
      } catch { fail('admission_unavailable'); }
      if (!plain(reservation) || !validLeaseId(reservation.leaseId)) fail('admission_invalid');
      const leaseId = reservation.leaseId;
      try {
        if (!sameOwner(reservation.owner, owner) || !sameScope(reservation.scope, configuredScope) ||
            reservation.name !== name ||
            reservation.expiresAt !== expiresAt) fail('admission_invalid');
        const now = clock();
        if (!integer(now) || now >= expiresAt) fail('authentication_expired');
        checkEvidence(reservation.evidence, configuredScope, now, expiresAt - now);
        if (signal?.aborted) fail('request_cancelled');
      } catch (error) {
        await quarantine(leaseId, 'admission_rejected_before_create');
        throw error instanceof WorkerBoundaryError ? error : new WorkerBoundaryError('admission_invalid');
      }
      let box;
      try {
        // Exactly one create attempt. No caller options, resume, source repo,
        // account credentials, mounts, ports, network allow-all or snapshots.
        box = await Sandbox.create(allocationPlan({ image, name, timeout: expiresAt - clock() }));
      } catch {
        // A timeout does not prove no VM was allocated. Keep the unique name
        // and quota reservation durable for operator reconciliation; never retry.
        await quarantine(leaseId, 'provider_create_uncertain');
        fail('allocation_uncertain');
      }
      if (!box || typeof box.stop !== 'function') {
        await quarantine(leaseId, 'provider_result_invalid');
        fail('allocation_uncertain');
      }
      if (signal?.aborted || clock() >= expiresAt) {
        await stopCreated(box, leaseId);
        fail('request_cancelled');
      }
      try {
        // bind MUST atomically reject revoked logins, expired leases, duplicate
        // transitions, and exhausted capacity. It persists name, not credentials.
        const bound = await journal.bind({ leaseId, owner, scope: configuredScope, name, expiresAt });
        if (bound !== true) throw new Error('not bound');
      } catch {
        await stopCreated(box, leaseId);
        fail('allocation_not_committed');
      }
      // This check handles cancellation/time racing bind, not concurrent logout.
      // The durable host logout transaction must tombstone and enqueue cleanup.
      if (signal?.aborted || clock() >= expiresAt) {
        await stopCreated(box, leaseId);
        fail('request_cancelled');
      }
      return Object.freeze({ leaseId, state: 'isolated_empty_worker', expiresAt,
        liveKiro: false, signInAvailable: false });
    },

    async release(auth, leaseId) {
      const owner = identity(auth, clock());
      if (!validLeaseId(leaseId)) fail('worker_not_found');
      await verifyScope();
      let record;
      try { record = await journal.lookup({ leaseId, scope: configuredScope }); }
      catch { fail('journal_unavailable'); }
      // An opaque handle is a reference, never authorization.
      if (!plain(record) || !sameOwner(record.owner, owner) ||
          !sameScope(record.scope, configuredScope)) fail('worker_not_found');
      if (record.state === 'stopped') return Object.freeze({ state: 'stopped' });
      if (record.state !== 'active' || typeof record.name !== 'string' ||
          !/^second-life-[a-f0-9]{32}$/.test(record.name)) fail('reconciliation_required');
      let claimed;
      try { claimed = await journal.claimStop({ leaseId, owner, scope: configuredScope }); }
      catch { fail('journal_unavailable'); }
      if (claimed !== true) fail('reconciliation_required');
      let box;
      try {
        // Retrieving without resume + stop only. Never run a command or restart
        // an expired worker in order to clean it up.
        box = await Sandbox.get({ name: record.name, resume: false });
      } catch {
        await quarantine(leaseId, 'provider_lookup_uncertain');
        fail('cleanup_unconfirmed');
      }
      await stopCreated(box, leaseId);
      return Object.freeze({ state: 'stopped' });
    },
  });
}
