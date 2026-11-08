import test from 'node:test';
import assert from 'node:assert/strict';
import { allocationPlan, createWorkerAllocator } from '../vercel_worker_allocator.mjs';

const image = 'second-life/private/kiro-worker@sha256:' + 'a'.repeat(64);
const scope = { teamId: 'team_example', projectId: 'prj_example' };
const owner = { issuer: 'https://identity.example', tenant: 'private', subject: 'alice', loginSession: 'session-one' };
const auth = { ...owner, expiresAt: 900_000 };
const leaseId = 'lease_AAAAAAAAAAAAAAAAAAAA';
const name = 'second-life-' + 'b'.repeat(32);
const error = code => e => e.code === code && e.message === code;

function fixture() {
  const f = { now: 100_000, creates: [], gets: [], stops: 0, reserves: [], binds: [], quarantines: [], stopped: [], claims: 0 };
  f.box = { stop: async () => { f.stops++; if (f.stopFail) throw new Error('secret provider failure'); } };
  f.box.persistent=false;f.box.currentSession=()=>({sessionId:'session_original',status:'running',stop:async()=>{await f.box.stop();return {session:{id:'session_original',status:'stopped'}};}});
  f.Sandbox = {
    create: async options => { f.creates.push(options); await f.onCreate?.(); if (f.createFail) throw new Error('secret provider token'); return f.box; },
    get: async options => { f.gets.push(options); if (f.getFail) throw new Error('secret lookup'); return f.box; },
  };
  f.journal = {
    reserve: async request => {
      f.reserves.push(request);
      if (f.reserveFail) throw new Error('secret db');
      const evidence = { plan: 'hobby', teamId: scope.teamId, projectId: scope.projectId,
        source: 'vercel-v2-team-read', noOveragePolicy: 'vercel-hobby-no-paid-overage', eligibility: 'personal-noncommercial',
        recordId: 'billing_AAAAAAAAAAAAA', checkedAt: f.now, validUntil: 1_000_000,
        reserved: { creations: 1, activeCpuMs: 600_000, memoryMbMs: 2048 * 600_000 }, ...f.evidence };
      return { leaseId, owner: { ...owner }, scope: { ...scope }, name, expiresAt: request.expiresAt, evidence, ...f.reservation };
    },
    bind: async input => { f.binds.push(input); await f.onBind?.(); if (f.bindFail) throw new Error('secret db'); return !f.bindReject; },
    quarantine: async input => { f.quarantines.push(input); if (f.quarantineFail) throw new Error('secret db'); },
    lookup: async () => ({ owner: { ...owner }, scope: { ...scope }, state: 'active', name, sessionId:'session_original', ...f.record }),
    claimStop: async () => { f.claims++; return !f.claimReject; },
    stopped: async input => { f.stopped.push(input); if (f.stoppedFail) throw new Error('secret db'); },
  };
  f.build = () => createWorkerAllocator({ Sandbox: f.Sandbox, journal: f.journal, scope, image,
    verifyDeploymentScope: async () => ({ ...scope, ...f.deployment }),
    clock: () => f.now, makeName: () => name });
  return f;
}

test('there is no default SDK, account, journal, image or enable switch', () => {
  assert.throws(() => createWorkerAllocator(), error('host_infrastructure_required'));
  const f = fixture();
  for (const method of ['reserve', 'bind', 'lookup', 'quarantine', 'claimStop', 'stopped']) {
    const journal = { ...f.journal }; delete journal[method];
    assert.throws(() => createWorkerAllocator({ Sandbox: f.Sandbox, journal, scope, image }), error('host_infrastructure_required'));
  }
});

test('plans pin an image, remove provider defaults, and cannot accept arbitrary options', () => {
  const p = allocationPlan({ image, name, timeout: 600_000, env: { SECRET: 'ignored' }, ports: [80], persistent: true });
  assert.deepEqual(p, { image, name, timeout: 600_000, resources: { vcpus: 1 }, persistent: false,
    networkPolicy: 'deny-all', ports: [], env: {}, tags: { purpose: 'second-life-empty-worker' } });
  assert.ok(Object.isFrozen(p) && Object.isFrozen(p.env) && Object.isFrozen(p.resources));
  for (const bad of ['latest', 'https://evil.example/a', image + ':latest', 'team/repo@sha256:' + 'z'.repeat(64)]) {
    assert.throws(() => allocationPlan({ image: bad, name, timeout: 1 }), error('reviewed_image_required'));
  }
  for (const timeout of [0, -1, Infinity, NaN, 600_001, 1.5]) {
    assert.throws(() => allocationPlan({ image, name, timeout }), error('invalid_worker_timeout'));
  }
});

test('valid admission makes one real-shaped SDK create and returns no runtime handle', async () => {
  const f = fixture();
  const result = await f.build().allocate(auth);
  assert.deepEqual(result, { leaseId, state: 'isolated_empty_worker', expiresAt: 700_000,
    liveKiro: false, signInAvailable: false });
  assert.equal(f.creates.length, 1); assert.equal(f.binds.length, 1);
  assert.equal(f.creates[0].persistent, false); assert.equal(f.creates[0].networkPolicy, 'deny-all');
  assert.equal(f.creates[0].timeout, 600_000); assert.equal(f.stops, 0);
  assert.ok(!JSON.stringify(result).includes(name));
});

test('shorter login lifetime bounds provider TTL and reservation', async () => {
  const f = fixture();
  const result = await f.build().allocate({ ...auth, expiresAt: 150_000 });
  assert.equal(result.expiresAt, 150_000); assert.equal(f.creates[0].timeout, 50_000);
  assert.equal(f.reserves[0].requestedMemoryMbMs, 2048 * 60_000);
});

for (const patch of [
  { plan: 'pro' }, { plan: 'unknown' }, { source: 'request-json' },
  { teamId: 'team_other' }, { projectId: 'prj_other' },
  { eligibility: 'commercial' }, { eligibility: 'unknown' },
  { checkedAt: 1 }, { checkedAt: 100_001 }, { checkedAt: NaN },
  { noOveragePolicy: 'unknown' }, { source:'vercel-daily-charges' },
]) test(`rejects unverified zero-cost admission: ${JSON.stringify(patch)}`, async () => {
  const f = fixture(); f.evidence = patch;
  await assert.rejects(f.build().allocate(auth), error('zero_cost_account_unverified'));
  assert.equal(f.creates.length, 0); assert.equal(f.quarantines.length, 1);
});

for (const reserved of [null, {}, { creations: 0, activeCpuMs: 600_000, memoryMbMs: 2048 * 600_000 },
  { creations: 1, activeCpuMs: 599_999, memoryMbMs: 2048 * 600_000 },
  { creations: 1, activeCpuMs: 600_000, memoryMbMs: 2048 },
]) test(`rejects unreserved capacity: ${JSON.stringify(reserved)}`, async () => {
  const f = fixture(); f.evidence = { reserved };
  await assert.rejects(f.build().allocate(auth), error('zero_cost_capacity_unreserved'));
  assert.equal(f.creates.length, 0);
});

test('invalid and expired sessions never reserve resources', async () => {
  const f = fixture();
  for (const value of [null, {}, { ...auth, expiresAt: f.now }, { ...auth, subject: '' }, { ...auth, issuer: '\nsecret' }]) {
    await assert.rejects(f.build().allocate(value), error('authentication_required'));
  }
  assert.equal(f.reserves.length, 0); assert.equal(f.creates.length, 0);
});

test('foreign or inconsistent reservations never dispatch', async () => {
  for (const patch of [{ owner: { ...owner, subject: 'bob' } }, { name: 'different' }, { expiresAt: 999_999 }]) {
    const f = fixture(); f.reservation = patch;
    await assert.rejects(f.build().allocate(auth), error('admission_invalid'));
    assert.equal(f.creates.length, 0);
  }
});

test('provider create uncertainty is quarantined and never retried', async () => {
  const f = fixture(); f.createFail = true;
  await assert.rejects(f.build().allocate(auth), error('allocation_uncertain'));
  assert.equal(f.creates.length, 1); assert.equal(f.binds.length, 0);
  assert.deepEqual(f.quarantines, [{ leaseId, scope, reason: 'provider_create_uncertain' }]);
});

test('pre-cancel makes no reservation; cancellation during allocation stops returned worker', async () => {
  const f = fixture(); const cancel = new AbortController(); cancel.abort();
  await assert.rejects(f.build().allocate(auth, { signal: cancel.signal }), error('request_cancelled'));
  assert.equal(f.reserves.length, 0);
  const g = fixture(); const during = new AbortController(); g.onCreate = () => during.abort();
  await assert.rejects(g.build().allocate(auth, { signal: during.signal }), error('request_cancelled'));
  assert.equal(g.stops, 1); assert.equal(g.binds.length, 0); assert.equal(g.stopped.length, 1);
});

test('late allocation cannot outlive authentication or lease', async () => {
  const f = fixture(); f.onCreate = () => { f.now = 700_001; };
  await assert.rejects(f.build().allocate(auth), error('request_cancelled'));
  assert.equal(f.stops, 1); assert.equal(f.binds.length, 0);
});

test('failed/revoked bind stops the worker instead of exposing it', async () => {
  for (const failure of ['bindFail', 'bindReject']) {
    const f = fixture(); f[failure] = true;
    await assert.rejects(f.build().allocate(auth), error('allocation_not_committed'));
    assert.equal(f.stops, 1); assert.equal(f.stopped.length, 1);
  }
});

test('cancellation racing bind is observed before return', async () => {
  const f = fixture(); const cancel = new AbortController(); f.onBind = () => cancel.abort();
  await assert.rejects(f.build().allocate(auth, { signal: cancel.signal }), error('request_cancelled'));
  assert.equal(f.stops, 1); assert.equal(f.stopped.length, 1);
});

test('uncertain cleanup never becomes stopped', async () => {
  const f = fixture(); f.bindReject = true; f.stopFail = true;
  await assert.rejects(f.build().allocate(auth), error('cleanup_unconfirmed'));
  assert.equal(f.stopped.length, 0);
  assert.deepEqual(f.quarantines, [{ leaseId, scope, reason: 'provider_stop_uncertain' }]);
});

test('release binds all four identity fields, even with a valid opaque handle', async () => {
  for (const key of ['issuer', 'tenant', 'subject', 'loginSession']) {
    const f = fixture();
    await assert.rejects(f.build().release({ ...auth, [key]: 'other' }, leaseId), error('worker_not_found'));
    assert.equal(f.claims, 0); assert.equal(f.gets.length, 0);
  }
});

test('release is lookup without resume, stop-only and idempotent when journal confirms stopped', async () => {
  const f = fixture();
  assert.deepEqual(await f.build().release(auth, leaseId), { state: 'stopped' });
  assert.deepEqual(f.gets, [{ name, resume: false }]); assert.equal(f.stops, 1);
  f.record = { state: 'stopped' };
  await f.build().release(auth, leaseId);
  assert.equal(f.gets.length, 1); assert.equal(f.stops, 1);
});

test('unknown provider lookup is not treated as successful deletion', async () => {
  const f = fixture(); f.getFail = true;
  await assert.rejects(f.build().release(auth, leaseId), error('cleanup_unconfirmed'));
  assert.equal(f.stopped.length, 0);
  assert.deepEqual(f.quarantines, [{ leaseId, scope, reason: 'provider_stop_uncertain' }]);
});

test('quarantine, concurrent stop and unknown states require reconciliation', async () => {
  for (const state of ['quarantined', 'creating', 'stopping', undefined]) {
    const f = fixture(); f.record = { state };
    await assert.rejects(f.build().release(auth, leaseId), error('reconciliation_required'));
    assert.equal(f.gets.length, 0);
  }
  const f = fixture(); f.claimReject = true;
  await assert.rejects(f.build().release(auth, leaseId), error('reconciliation_required'));
  assert.equal(f.gets.length, 0);
});

test('journal failures surface only fixed errors', async () => {
  const f = fixture(); f.reserveFail = true;
  await assert.rejects(f.build().allocate(auth), error('admission_unavailable'));
  const g = fixture(); g.createFail = true; g.quarantineFail = true;
  await assert.rejects(g.build().allocate(auth), error('journal_unavailable'));
  const h = fixture(); h.stoppedFail = true;
  await assert.rejects(h.build().release(auth, leaseId), error('cleanup_unconfirmed'));
});


test('wrong deployment OIDC scope cannot spend against another project or stop its workers', async () => {
  for (const deployment of [{ teamId: 'team_other' }, { projectId: 'prj_other' }]) {
    const f = fixture(); f.deployment = deployment;
    await assert.rejects(f.build().allocate(auth), error('deployment_scope_unverified'));
    await assert.rejects(f.build().release(auth, leaseId), error('deployment_scope_unverified'));
    assert.equal(f.reserves.length, 0); assert.equal(f.creates.length, 0); assert.equal(f.gets.length, 0);
  }
});


test('foreign lease scope cannot be released or reserved into the current project', async () => {
  const f = fixture(); f.record = { scope: { ...scope, projectId: 'prj_other' } };
  await assert.rejects(f.build().release(auth, leaseId), error('worker_not_found'));
  assert.equal(f.claims, 0); assert.equal(f.gets.length, 0);
  const g = fixture(); g.reservation = { scope: { ...scope, teamId: 'team_other' } };
  await assert.rejects(g.build().allocate(auth), error('admission_invalid'));
  assert.equal(g.creates.length, 0);
});

test('memory reservation conservatively rounds every partial minute up', async () => {
  const f = fixture();
  await f.build().allocate({ ...auth, expiresAt: f.now + 60_001 });
  assert.equal(f.reserves[0].requestedMemoryMbMs, 2048 * 120_000);
  const g = fixture(); g.evidence = { reserved: { creations: 1, activeCpuMs: 600_000, memoryMbMs: 2048 * 60_001 } };
  await assert.rejects(g.build().allocate({ ...auth, expiresAt: g.now + 60_001 }), error('zero_cost_capacity_unreserved'));
  assert.equal(g.creates.length, 0);
});

test('created provider session identity is recorded during durable bind',async()=>{const f=fixture();await f.build().allocate(auth);assert.equal(f.binds[0].sessionId,'session_original');});
test('unexpected persistence in create response is quarantined and not snapshotted',async()=>{const f=fixture();f.box.persistent=true;await assert.rejects(f.build().allocate(auth),error('allocation_uncertain'));assert.equal(f.stops,0);assert.equal(f.binds.length,0);assert.equal(f.quarantines.length,1);});
test('release refuses a different original session without stopping by name',async()=>{const f=fixture();f.record={sessionId:'other_session'};await assert.rejects(f.build().release(auth,leaseId),error('cleanup_unconfirmed'));assert.equal(f.stops,0);});
