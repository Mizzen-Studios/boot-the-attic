import test from 'node:test';
import assert from 'node:assert/strict';
import { createPilotJournal } from '../hosted_pilot_journal.mjs';
import { createPilotController } from '../hosted_pilot_controller.mjs';
import { createEmergencyStopRegistry } from '../hosted_emergency_stop.mjs';

const origin = 'https://private.example.test';
const scope = { teamId: 'team_private', projectId: 'prj_private' };
const storeId = 'store_privatepilot';
const image = 'second-life/private/worker@sha256:' + 'a'.repeat(64);
const CODE = code => e => e.code === code;

function fixture() {
  const f = { now: 100_000, raw: null, revision: 0, gets: [], puts: [], creates: [],
    workerGets: [], stopCalls: [], workers: new Map(), evidencePatch: {} };
  class Conflict extends Error {} class Exists extends Error {}
  f.blob = {
    BlobPreconditionFailedError: Conflict, BlobPathnameAlreadyExistsError: Exists,
    get: async (path, options) => {
      f.gets.push({ path, options });
      await f.onGet?.();
      if (f.readFail) throw Error('PRIVATE store credentials');
      if (f.raw === null) return null;
      const body = f.raw; const revision = f.revision;
      return { statusCode: 200, blob: { etag: `e${revision}`, size: Buffer.byteLength(body) },
        stream: new ReadableStream({ start(c) { c.enqueue(Buffer.from(body)); c.close(); } }) };
    },
    put: async (path, body, options) => {
      f.puts.push({ path, options });
      await f.onPut?.();
      if (f.alwaysConflict) throw new Conflict();
      if (options.allowOverwrite ? options.ifMatch !== `e${f.revision}` : f.raw !== null) {
        throw options.allowOverwrite ? new Conflict() : new Exists();
      }
      if (f.writeFailBefore) throw Error('PRIVATE write failure');
      f.raw = body; f.revision++;
      if (f.writeFailAfter) throw Error('PRIVATE lost acknowledgement');
      return { etag: `e${f.revision}` };
    },
  };
  f.planEvidence = async () => ({ plan: 'hobby', teamId: scope.teamId, projectId: scope.projectId,
    storageStoreId: storeId, source: 'vercel-v2-team-read', noOveragePolicy: 'vercel-hobby-no-paid-overage', eligibility: 'personal-noncommercial',
    recordId: 'billing_AAAAAAAAAAAAA', checkedAt: f.now, validUntil: f.now + 1_800_000,
    remaining: { creations: 5000, activeCpuMs: 18_000_000, memoryMbMs: 420 * 1024 * 3_600_000 },
    ...f.evidencePatch });
  f.Sandbox = {
    create: async options => {
      f.creates.push(options);
      const box = { stopped: false, stop: async () => {
        f.stopCalls.push(options.name);
        if (f.stopFail) throw Error('PRIVATE worker credential');
        box.stopped = true;
      } };
      box.persistent=false;box.currentSession=()=>({sessionId:'session_original',status:box.stopped?'stopped':'running',stop:async()=>{await box.stop();return {session:{id:'session_original',status:'stopped'}};}});
      box.listSessions=async()=>({sessions:[{id:'session_original',status:box.stopped?'stopped':'running',snapshottedAt:null}],pagination:{count:1,next:null}});
      f.workers.set(options.name, box);
      await f.onCreate?.();
      if (f.createFail) throw Error('PRIVATE provider error');
      return box;
    },
    get: async options => {
      f.workerGets.push(options);
      if (f.lookupFail || !f.workers.has(options.name)) throw Error('PRIVATE not found');
      return f.workers.get(options.name);
    },
  };
  f.newPilot = () => createPilotJournal({ blob: f.blob, storeId, scope, origin,
    planEvidence: f.planEvidence, clock: () => f.now });
  f.pilot = f.newPilot();
  f.build = (pilot = f.pilot) => createPilotController({ pilot, Sandbox: f.Sandbox, origin, image, emergencyStops: f.emergencyStops || null, logoutTimeoutMs:f.logoutTimeoutMs||5000,
    verifyDeploymentScope: async () => ({ ...scope, ...f.scopePatch }), clock: () => f.now });
  f.controller = f.build();
  f.state = () => JSON.parse(f.raw);
  return f;
}
function request(path, method = 'GET', { secret, csrf, body, headers = {} } = {}) {
  return new Request(origin + '/api/private-kiro/' + path, { method,
    headers: { 'sec-fetch-site': 'same-origin', ...(method !== 'GET' ? { origin } : {}),
      ...(secret ? { cookie: `__Host-second_life_pilot=${secret}` } : {}),
      ...(csrf ? { 'x-csrf-token': csrf } : {}),
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body });
}
// Internal draft sessions for isolated allocator/journal tests. Production HTTP
// never exposes their secrets until a worker is successfully bound (tested below).
async function login(f) {
  const issued=await f.pilot.issueSession();
  return {secret:issued.secret,csrf:issued.csrf,responseBody:{expiresAt:issued.expiresAt}};
}
async function browserLogin(f) {
  const response=await f.controller.handle(request('session','POST',{body:'{"consent":true}'}));
  assert.equal(response.status,201,JSON.stringify(await response.clone().json()));
  const body=await response.json();const secret=response.headers.get('set-cookie').split(';')[0].split('=')[1];
  return {secret,csrf:body.csrf,responseBody:body,response};
}
async function allocate(f, s) { return f.controller.handle(request('worker', 'POST', { ...s, body: '{"consent":true}' })); }

test('construction and imports perform no SDK I/O and require real dependencies', () => {
  const f = fixture(); assert.equal(f.gets.length, 0); assert.equal(f.creates.length, 0);
  assert.throws(() => createPilotJournal(), CODE('pilot_infrastructure_required'));
  assert.throws(() => createPilotController(), CODE('pilot_infrastructure_required'));
});

test('session cookie is secure, HttpOnly, host-only and absent from private ledger', async () => {
  const f = fixture(); const s = await browserLogin(f);
  const cookie = s.response.headers.get('set-cookie');
  for (const attr of ['Secure', 'HttpOnly', 'SameSite=Strict', 'Path=/', 'Max-Age=600']) assert.ok(cookie.includes(attr));
  assert.ok(!cookie.includes('Domain=')); assert.ok(!f.raw.includes(s.secret));
  assert.equal(s.responseBody.liveKiro, false); assert.equal(s.responseBody.signInAvailable, false);
  assert.equal(s.response.headers.get('cache-control'), 'no-store');
  assert.equal(s.response.headers.get('access-control-allow-origin'), null);
  assert.equal(f.creates.length, 1);
});

test('session ownership survives another Function instance, without process-local state', async () => {
  const f = fixture(); const s = await login(f);
  const other = f.build(f.newPilot());
  const response = await other.handle(request('session', 'GET', s));
  assert.equal(response.status, 200); assert.equal((await response.json()).csrf, s.csrf);
  assert.ok(f.gets.every(x => x.options.useCache === false && x.options.access === 'private' && x.options.storeId === storeId));
});

test('concurrent session writes use CAS and preserve both sessions', async () => {
  const f = fixture(); const other = f.newPilot();
  const results = await Promise.all([f.pilot.issueSession(), other.issueSession()]);
  assert.equal(f.state().sessions.length, 2); assert.notEqual(results[0].secret, results[1].secret);
  assert.ok(f.puts.some(x => x.options.ifMatch));
  assert.ok(f.puts.every(x => x.options.addRandomSuffix === false && x.options.access === 'private'));
});

test('uncertain write acknowledgement is not automatically replayed', async () => {
  const f = fixture(); f.writeFailAfter = true;
  await assert.rejects(f.pilot.issueSession(), CODE('ledger_write_uncertain'));
  assert.equal(f.puts.length, 1); assert.equal(f.state().sessions.length, 1);
});

test('bounded confirmed CAS retries stop at four attempts', async () => {
  const f = fixture(); await login(f); const before = f.puts.length; f.alwaysConflict = true;
  await assert.rejects(f.pilot.issueSession(), CODE('ledger_busy'));
  assert.equal(f.puts.length - before, 4);
});

for (const evidencePatch of [{ plan: 'pro' }, { eligibility: 'unknown' }, { storageStoreId: 'store_other' },
  { teamId: 'team_other' }, { projectId: 'prj_other' }, { checkedAt: 1 }, { checkedAt: 100_001 },
  { noOveragePolicy:'unknown' }, { source: 'browser-claim' }]) {
  test(`unverified Blob cost/scope rejects before storage I/O: ${JSON.stringify(evidencePatch)}`, async () => {
    const f = fixture(); f.evidencePatch = evidencePatch;
    await assert.rejects(f.pilot.issueSession(), CODE('zero_cost_account_unverified'));
    assert.equal(f.gets.length, 0); assert.equal(f.puts.length, 0); assert.equal(f.creates.length, 0);
  });
}

test('consented allocation joins real journal and actual SDK contract without fake sign-in', async () => {
  const f = fixture(); const s = await login(f); const response = await allocate(f, s); const body = await response.json();
  assert.equal(response.status, 201, JSON.stringify(body));
  assert.equal(body.state, 'isolated_empty_worker'); assert.equal(body.liveKiro, false);
  assert.equal(body.signInAvailable, false); assert.equal(f.state().leases[0].state, 'active');
  assert.equal(f.creates[0].networkPolicy, 'deny-all'); assert.equal(f.creates[0].persistent, false);
  assert.deepEqual(f.creates[0].ports, []); assert.deepEqual(f.creates[0].env, {});
});

test('concurrent owners reserve only one global private-pilot worker', async () => {
  const f = fixture(); const a = await login(f); const b = await login(f);
  const responses = await Promise.all([allocate(f, a), allocate(f, b)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [201, 503]);
  assert.equal(f.creates.length, 1); assert.equal(f.state().leases.length, 1);
});

test('new login does not reveal or adopt another session worker', async () => {
  const f = fixture(); const a = await login(f); const b = await login(f); await allocate(f, a);
  const status = await f.controller.handle(request('session', 'GET', b));
  assert.equal((await status.json()).worker, null);
  const foreignOwner = await f.pilot.authenticate(b.secret, b.csrf);
  const record = f.state().leases[0];
  assert.equal(await f.pilot.journal.lookup({ leaseId: record.leaseId, scope, owner: foreignOwner }), null);
});

test('logout persists revocation before stop and does not refund monthly reservations', async () => {
  const f = fixture(); const s = await login(f); await allocate(f, s);
  const before = { ...f.state().allocated };
  const response = await f.controller.handle(request('session', 'DELETE', { ...s, body: '{}' }));
  assert.equal(response.status, 200); assert.equal((await response.json()).signedOut, true);
  assert.ok(response.headers.get('set-cookie').includes('Max-Age=0'));
  assert.equal(f.state().sessions[0].revoked, true); assert.equal(f.state().leases[0].state, 'stopped');
  assert.deepEqual(f.state().allocated, before);
  await assert.rejects(f.newPilot().authenticate(s.secret, s.csrf), CODE('authentication_required'));
  assert.deepEqual(f.workerGets[0], { name: f.creates[0].name, resume: false });
});

test('failed logout cleanup leaves a revoked session and capacity-consuming quarantine', async () => {
  const f = fixture(); const s = await login(f); await allocate(f, s); f.stopFail = true;
  const response = await f.controller.handle(request('session', 'DELETE', { ...s, body: '{}' }));
  assert.equal(response.status, 503); assert.equal((await response.json()).cleanup, 'unconfirmed');
  assert.equal(f.state().sessions[0].revoked, true); assert.equal(f.state().leases[0].state, 'quarantined');
  const other = await login(f); await allocate(f, other); assert.equal(f.creates.length, 1);
});

test('logout while allocation awaits SDK cannot bind or resurrect the session', async () => {
  const f = fixture(); const s = await login(f);
  let logout;
  f.onCreate = async () => { logout = await f.controller.handle(request('session', 'DELETE', { ...s, body: '{}' })); };
  const response = await allocate(f, s);
  assert.equal(logout.status, 503); assert.equal(response.status, 503);
  assert.equal(f.state().sessions[0].revoked, true); assert.equal(f.state().leases[0].state, 'stopped');
  assert.ok([...f.workers.values()].every(w => w.stopped));
});

test('expiry reconciliation works in a different instance and never resumes a worker', async () => {
  const f = fixture(); const s = await login(f); await allocate(f, s);
  f.now += 600_001; const fresh = f.build(f.newPilot());
  assert.deepEqual(await fresh.reconcile(), { stopped: 1, uncertain: 0 });
  assert.equal(f.state().leases[0].state, 'stopped');
  assert.ok(f.workerGets.every(x => x.resume === false));
});

test('concurrent reconcilers claim each stop once', async () => {
  const f = fixture(); const s = await login(f); await allocate(f, s); f.now += 600_001;
  const counts = await Promise.all([f.controller.reconcile(), f.build(f.newPilot()).reconcile()]);
  assert.equal(counts.reduce((n,x) => n+x.stopped,0), 1); assert.equal(f.stopCalls.length, 1);
});

test('uncertain creation is never recreated or automatically retried by reconciliation', async () => {
  const f = fixture(); const s = await login(f); f.createFail = true;
  const response = await allocate(f, s); assert.equal(response.status, 503);
  assert.equal(f.state().leases[0].state, 'quarantined');
  f.now += 600_001; await f.controller.reconcile();
  assert.equal(f.creates.length, 1); assert.equal(f.workerGets.length, 0);
});

test('unknown stop target is quarantined, never treated as absent and cleaned', async () => {
  const f = fixture(); const s = await login(f); await allocate(f, s);
  f.now += 600_001; f.lookupFail = true;
  assert.deepEqual(await f.controller.reconcile(), { stopped: 0, uncertain: 1 });
  assert.equal(f.state().leases[0].state, 'quarantined');
});

test('wrong deployment scope performs no worker calls or new session write', async () => {
  const f = fixture(); f.scopePatch = { projectId: 'prj_other' };
  const response = await f.controller.handle(request('session', 'POST', { body: '{"consent":true}' }));
  assert.equal(response.status, 503); assert.equal(f.puts.length, 0);
  await assert.rejects(f.controller.reconcile(), CODE('deployment_scope_unverified'));
  assert.equal(f.creates.length, 0); assert.equal(f.workerGets.length, 0);
});

test('bad CSRF, missing consent, duplicate keys and caller identities cannot dispatch', async () => {
  const f = fixture(); const s = await login(f);
  for (const variant of [{ csrf: 'x'.repeat(43), body: '{"consent":true}' },
    { body: '{"consent":false}' }, { body: '{}' },
    { body: '{"consent":false,"consent":true}' },
    { body: '{"consent":true,"owner":"victim"}' }, { body: 'x'.repeat(200) }]) {
    const response = await f.controller.handle(request('worker', 'POST', { ...s, ...variant }));
    assert.ok([400,403].includes(response.status));
  }
  assert.equal(f.creates.length, 0); assert.equal(f.state().leases.length, 0);
});

for (const headers of [{ origin: 'https://evil.test' }, { 'sec-fetch-site': 'cross-site' },
  { origin: origin + ',https://evil.test' }, { 'sec-fetch-site': '' }]) {
  test(`cross-origin session creation is rejected: ${JSON.stringify(headers)}`, async () => {
    const f = fixture(); const response = await f.controller.handle(request('session', 'POST', { body: '{"consent":true}', headers }));
    assert.equal(response.status, 403); assert.equal(f.puts.length, 0);
  });
}

test('duplicate session cookies, wrong routes/methods and query strings fail closed', async () => {
  const f = fixture(); const s = await login(f);
  const headers = { cookie: `__Host-second_life_pilot=${s.secret}; __Host-second_life_pilot=${s.secret}` };
  assert.equal((await f.controller.handle(request('session', 'GET', { headers }))).status, 400);
  assert.equal((await f.controller.handle(request('unknown'))).status, 404);
  assert.equal((await f.controller.handle(request('session', 'PUT'))).status, 405);
  assert.equal((await f.controller.handle(request('session?user=other'))).status, 403);
});

test('raw provider exceptions, secrets and names never appear in HTTP errors', async () => {
  const f = fixture(); const s = await login(f); f.createFail = true;
  const response = await allocate(f, s); const text = await response.text();
  assert.ok(!text.includes('PRIVATE')); assert.ok(!text.includes(s.secret)); assert.ok(!text.includes(f.creates[0].name));
  assert.equal(JSON.parse(text).error, 'allocation_uncertain');
});

test('ledger schema, scope, oversize and read failures reject without overwriting', async () => {
  for (const raw of ['{broken', JSON.stringify({ version: 1 }), ' '.repeat(262145)]) {
    const f = fixture(); f.raw = raw;
    await assert.rejects(f.pilot.issueSession()); assert.equal(f.puts.length, 0);
  }
  const f = fixture(); await login(f); const state = f.state(); state.scope.projectId = 'prj_other'; f.raw = JSON.stringify(state);
  const before = f.puts.length;
  await assert.rejects(f.pilot.issueSession(), CODE('ledger_invalid')); assert.equal(f.puts.length, before);
});

test('session journal is bounded and cannot be reset by a browser', async () => {
  const f = fixture();
  for (let i=0;i<64;i++) await f.pilot.issueSession();
  await assert.rejects(f.pilot.issueSession(), CODE('pilot_session_capacity'));
  assert.equal(f.state().sessions.length,64); assert.equal(f.creates.length,0);
});

test('expired cookie is not accepted even with correct CSRF', async () => {
  const f = fixture(); const s = await login(f); f.now += 1_200_001;
  const response = await f.controller.handle(request('session', 'GET', s));
  assert.equal(response.status,401);
});

test('logout never reports confirmed cleanup for an existing quarantine', async () => {
  const f = fixture(); const s = await login(f); f.createFail = true; await allocate(f, s);
  const response = await f.controller.handle(request('session', 'DELETE', { ...s, body: '{}' }));
  assert.equal(response.status,503); assert.equal((await response.json()).cleanup,'unconfirmed');
  assert.equal(f.state().leases[0].state,'quarantined'); assert.equal(f.stopCalls.length,0);
});

test('logout reports unconfirmed while another reconciler owns the stop claim', async () => {
  const f = fixture(); const s = await login(f); await allocate(f,s); f.now += 600_001;
  await f.pilot.claimCleanup((await f.pilot.due())[0]);
  const response = await f.controller.handle(request('session','DELETE',{...s,body:'{}'}));
  assert.equal(response.status,401); assert.equal((await response.json()).cleanup,'unconfirmed');
  assert.equal(f.stopCalls.length,0);
});

test('a crashed cleanup claim expires and a fresh instance can stop without resuming', async () => {
  const f=fixture();const s=await login(f);await allocate(f,s);f.now+=600_001;
  const old=await f.pilot.claimCleanup((await f.pilot.due())[0]);
  assert.ok(old.cleanupToken);f.now+=30_001;
  assert.deepEqual(await f.build(f.newPilot()).reconcile(),{stopped:1,uncertain:0});
  assert.equal(f.state().leases[0].state,'stopped'); assert.equal(f.stopCalls.length,1);
});

test('stale cleanup claims cannot overwrite a newer claim or its confirmation', async () => {
  const f=fixture();const s=await login(f);await allocate(f,s);f.now+=600_001;
  const request=(await f.pilot.due())[0];const old=await f.pilot.claimCleanup(request);f.now+=30_001;
  const fresh=await f.newPilot().claimCleanup(request);
  assert.notEqual(old.cleanupToken,fresh.cleanupToken);
  assert.equal(await f.pilot.journal.stopped(old),false);
  assert.equal(await f.pilot.journal.quarantine(old),false);
  assert.equal(f.state().leases[0].state,'reconciling');
  assert.equal(await f.pilot.journal.stopped(fresh),true);
  assert.equal(await f.pilot.journal.quarantine(old),false);
  assert.equal(f.state().leases[0].state,'stopped');
});

test('untrusted quota display is not mistaken for provider plan or local pilot capacity',async()=>{
  const f=fixture();const s=await login(f);
  f.evidencePatch={remaining:{creations:0,activeCpuMs:0,memoryMbMs:0}};
  const response=await allocate(f,s);assert.equal(response.status,201);
  assert.equal(f.creates.length,1);assert.equal(f.state().leases.length,1);
});

test('pilot allocation lifetime budget persists after every successful logout',async()=>{
  const f=fixture();
  for(let i=0;i<20;i++){
    const s=await login(f);assert.equal((await allocate(f,s)).status,201);
    assert.equal((await f.controller.handle(request('session','DELETE',{...s,body:'{}'}))).status,200);
  }
  const s=await login(f);assert.equal((await allocate(f,s)).status,503);
  assert.equal(f.creates.length,20);assert.equal(f.state().allocated.creations,20);
});

async function boundRuntime(f) {
  const s = await login(f); const allocated = await (await allocate(f,s)).json();
  const auth = await f.pilot.authenticate(s.secret,s.csrf);
  await f.pilot.bindRuntime(auth,allocated.leaseId,'session_original');
  return {s,auth,leaseId:allocated.leaseId};
}
test('runtime session binding is durable and cannot be replaced',async()=>{
 const f=fixture();const {auth,leaseId}=await boundRuntime(f);
 const other=f.newPilot();const binding=await other.claimRuntimeOperation(auth,leaseId,'A'.repeat(43));
 assert.equal(binding.sessionId,'session_original');
 await assert.rejects(other.bindRuntime(auth,leaseId,'session_replacement'),CODE('runtime_binding_rejected'));
});
test('runtime claim refuses other owner and serializes independent instances',async()=>{
 const f=fixture();const {auth,leaseId}=await boundRuntime(f);const other=f.newPilot();
 await assert.rejects(other.claimRuntimeOperation({...auth,subject:'B'.repeat(43)},leaseId,'A'.repeat(43)));
 const results=await Promise.allSettled([f.pilot.claimRuntimeOperation(auth,leaseId,'A'.repeat(43)),other.claimRuntimeOperation(auth,leaseId,'B'.repeat(43))]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
});
test('runtime completion retains attempted id and rejects replay',async()=>{
 const f=fixture();const {auth,leaseId}=await boundRuntime(f);const id='A'.repeat(43);
 await f.pilot.claimRuntimeOperation(auth,leaseId,id);await f.pilot.completeRuntimeOperation(auth,leaseId,id);
 await assert.rejects(f.pilot.claimRuntimeOperation(auth,leaseId,id),CODE('duplicate_operation'));
 assert.ok(!f.raw.includes('prompt text'));assert.equal(f.state().leases[0].runtime.attempts[0],id);
});
test('logout cannot be undone by late runtime completion',async()=>{
 const f=fixture();const {auth,leaseId}=await boundRuntime(f);const id='A'.repeat(43);
 await f.pilot.claimRuntimeOperation(auth,leaseId,id);await f.pilot.revoke(auth);
 await assert.rejects(f.pilot.completeRuntimeOperation(auth,leaseId,id),CODE('authentication_required'));
 assert.equal(await f.pilot.failRuntimeOperation(auth,leaseId,id),true);
 assert.equal(f.state().leases[0].runtime.state,'blocked');assert.equal(f.state().leases[0].state,'cleanup_due');
});
test('uncertain runtime blocks new work and enqueues cleanup once',async()=>{
 const f=fixture();const {auth,leaseId}=await boundRuntime(f);const id='A'.repeat(43);
 await f.pilot.claimRuntimeOperation(auth,leaseId,id);await f.pilot.failRuntimeOperation(auth,leaseId,id);
 assert.equal(await f.pilot.failRuntimeOperation(auth,leaseId,id),false);
 await assert.rejects(f.pilot.claimRuntimeOperation(auth,leaseId,'B'.repeat(43)),CODE('runtime_unavailable'));
 assert.equal((await f.pilot.due()).length,1);
});
test('runtime operation counter has a non-resettable 64-attempt cap',async()=>{
 const f=fixture();const {auth,leaseId}=await boundRuntime(f);
 for(let i=0;i<64;i++){const id=String(i).padStart(43,'A');await f.pilot.claimRuntimeOperation(auth,leaseId,id);await f.pilot.completeRuntimeOperation(auth,leaseId,id);}
 await assert.rejects(f.pilot.claimRuntimeOperation(auth,leaseId,'Z'.repeat(43)),CODE('runtime_operation_limit'));
});
test('reserve uses same verified billing sample, not earlier unchecked quota sample',async()=>{
 const f=fixture();const s=await login(f);let calls=0;const original=f.planEvidence;
 // Every response now represents a different scope. No sample may be trusted
 // merely because a later sample might be valid.
 f.pilot=createPilotJournal({blob:f.blob,storeId,scope,origin,clock:()=>f.now,planEvidence:async()=>{calls++;return {...await original(),teamId:'team_foreign'};}});
 const response=await f.build().handle(request('worker','POST',{...s,body:'{"consent":true}'}));
 assert.equal(response.status,503);assert.equal(f.creates.length,0);assert.ok(calls>=1);
});

test('slow ledger read cannot spend stale evidence',async()=>{const f=fixture();await login(f);f.onGet=async()=>{f.now+=60001;};const writes=f.puts.length;await assert.rejects(f.pilot.issueSession(),CODE('zero_cost_account_unverified'));assert.equal(f.puts.length,writes);});
test('failure after completed CAS still blocks runtime and newer operations',async()=>{const f=fixture();const {auth,leaseId}=await boundRuntime(f);const id='A'.repeat(43);await f.pilot.claimRuntimeOperation(auth,leaseId,id);await f.pilot.completeRuntimeOperation(auth,leaseId,id);await f.pilot.failRuntimeOperation(auth,leaseId,id);await assert.rejects(f.pilot.claimRuntimeOperation(auth,leaseId,'B'.repeat(43)),CODE('runtime_unavailable'));});

test('logout clears local cookie and stops trusted original VM even when Hobby plan read rejects',async()=>{
 const f=fixture();const s=await login(f);await allocate(f,s);const auth=await f.pilot.authenticate(s.secret,s.csrf);
 const registry=createEmergencyStopRegistry();let emergencyStops=0;
 registry.remember(auth,{sessionId:'trusted_original',status:'running',stop:async()=>{emergencyStops++;return {session:{id:'trusted_original',status:'stopped'}};}},{persistent:false,expiresAt:f.now+600000});
 f.emergencyStops=registry;f.evidencePatch={plan:'pro'};
 const gets=f.gets.length,puts=f.puts.length;
 const response=await f.build().handle(request('session','DELETE',{...s,body:'{}'}));const body=await response.json();
 assert.equal(response.status,503);assert.equal(body.localSessionCleared,true);assert.equal(body.durableRevocationConfirmed,false);assert.equal(body.cleanup,'stop_acknowledged');
 assert.ok(response.headers.get('set-cookie').includes('Max-Age=0'));assert.equal(emergencyStops,1);
 assert.equal(f.gets.length,gets);assert.equal(f.puts.length,puts);assert.equal(f.state().sessions[0].revoked,false);
});
test('cold instance logout never claims revocation or worker destruction on evidence failure',async()=>{
 const f=fixture();const s=await login(f);f.evidencePatch={source:'unavailable'};
 const response=await f.controller.handle(request('session','DELETE',{...s,body:'{}'}));const body=await response.json();
 assert.equal(response.status,503);assert.equal(body.localSessionCleared,true);assert.equal(body.durableRevocationConfirmed,false);assert.equal(body.cleanup,'unconfirmed');assert.equal(f.stopCalls.length,0);
});
test('local admission exhaustion does not block durable revocation or cleanup under verified Hobby',async()=>{
 const f=fixture();const s=await login(f);await allocate(f,s);
 let state=f.state();state.allocated.creations=20;f.raw=JSON.stringify(state);
 const response=await f.controller.handle(request('session','DELETE',{...s,body:'{}'}));assert.equal(response.status,200);
 assert.equal(f.state().sessions[0].revoked,true);assert.equal(f.stopCalls.length,1);
});
test('unknown current plan never permits storage IO to record emergency stop outcome',async()=>{
 const f=fixture();const {auth,leaseId}=await boundRuntime(f);f.evidencePatch={plan:'unknown'};
 const gets=f.gets.length,puts=f.puts.length;
 await assert.rejects(f.pilot.failRuntimeOperation(auth,leaseId,'A'.repeat(43)),CODE('zero_cost_account_unverified'));
 assert.equal(f.gets.length,gets);assert.equal(f.puts.length,puts);
});

test('stalled ledger cannot prevent local cookie clearing and late auth cannot revoke',async()=>{
 const f=fixture();const s=await login(f);f.logoutTimeoutMs=5;let release;f.onGet=()=>new Promise(r=>{release=r;});const puts=f.puts.length;
 const response=await f.build().handle(request('session','DELETE',{...s,body:'{}'}));const body=await response.json();
 assert.equal(body.error,'logout_outcome_uncertain');assert.equal(body.localSessionCleared,true);assert.equal(body.durableRevocationConfirmed,false);assert.ok(response.headers.get('set-cookie').includes('Max-Age=0'));
 release();await new Promise(r=>setImmediate(r));assert.equal(f.puts.length,puts);assert.equal(f.state().sessions[0].revoked,false);
});
test('timed-out Blob write is uncertain and never blindly replayed',async()=>{
 const f=fixture();let release;f.onPut=()=>new Promise(r=>{release=r;});
 const pilot=createPilotJournal({blob:f.blob,storeId,scope,origin,planEvidence:f.planEvidence,clock:()=>f.now,ioTimeoutMs:5});
 await assert.rejects(pilot.issueSession(),CODE('ledger_write_uncertain'));assert.equal(f.puts.length,1);
 release();await new Promise(r=>setImmediate(r));assert.equal(f.puts.length,1);
});

test('HTTP login requires consent before allocating or exposing a browser credential',async()=>{
 for(const body of ['{}','{"consent":false}','{"consent":true,"consent":true}']){
  const f=fixture();const r=await f.controller.handle(request('session','POST',{body}));
  assert.equal(r.status,400);assert.equal(r.headers.get('set-cookie'),null);assert.equal(f.raw,null);assert.equal(f.creates.length,0);
 }
});
test('HTTP login exposes its cookie only after the original worker is durably bound',async()=>{
 const f=fixture();let observedDraft;
 f.onCreate=async()=>{observedDraft=f.state();assert.equal(observedDraft.leases[0].state,'reserved');};
 const s=await browserLogin(f);assert.ok(observedDraft);assert.equal(f.state().leases[0].state,'active');
 assert.equal(f.state().leases[0].sessionId,'session_original');assert.equal(s.responseBody.worker.leaseId,f.state().leases[0].leaseId);
 const expiresAt=s.responseBody.expiresAt;f.now+=1000;
 const again=await f.controller.handle(request('session','POST',{...s,body:'{"consent":true}'}));
 assert.equal(again.status,200);assert.equal(again.headers.get('set-cookie'),null);assert.equal((await again.json()).expiresAt,expiresAt);assert.equal(f.creates.length,1);
 const auth=await f.pilot.authenticate(s.secret,s.csrf);
 await assert.rejects(f.pilot.journal.reserve({...f.state().leases[0],owner:auth,scope,requestedCpuMs:600000,requestedMemoryMbMs:2048*600000}),CODE('session_worker_consumed'));
 assert.notEqual((await allocate(f,s)).status,201);assert.equal(f.creates.length,1);
});
for(const mode of ['create','bind'])test('uncertain '+mode+' exposes no cookie and cannot become an unused bearer session',async()=>{
 const f=fixture();if(mode==='create')f.createFail=true;else f.onCreate=async()=>{f.writeFailBefore=true;};
 const r=await f.controller.handle(request('session','POST',{body:'{"consent":true}'}));
 assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);
 const body=await r.json();assert.equal(body.csrf,undefined);assert.equal(body.worker,undefined);assert.equal(f.creates.length,1);
 assert.equal(f.state().leases[0].sessionId,undefined);
 f.writeFailBefore=false;const other=f.build(f.newPilot());await other.reconcile();assert.equal(f.creates.length,1);
 const fresh=await other.handle(request('session','POST',{body:'{"consent":true}'}));assert.equal(fresh.status,503);assert.equal(fresh.headers.get('set-cookie'),null);assert.equal(f.creates.length,1);
});
test('cold unconfirmed logout cannot renew copied authority or allocate a replacement',async()=>{
 const f=fixture();const s=await browserLogin(f);f.evidencePatch={plan:'unknown'};
 const response=await f.build(f.newPilot()).handle(request('session','DELETE',{...s,body:'{}'}));
 assert.equal((await response.json()).durableRevocationConfirmed,false);assert.ok(response.headers.get('set-cookie').includes('Max-Age=0'));
 f.evidencePatch={};const auth=await f.newPilot().authenticate(s.secret,s.csrf);assert.equal(auth.expiresAt,s.responseBody.expiresAt);
 assert.notEqual((await f.build(f.newPilot()).handle(request('worker','POST',{...s,body:'{"consent":true}'}))).status,201);
 assert.equal(f.creates.length,1);f.now=s.responseBody.expiresAt;
 await assert.rejects(f.newPilot().authenticate(s.secret,s.csrf),CODE('authentication_required'));
});
test('new instance recovers terminal original from history then atomically revokes copied cookie before replacement',async()=>{
 const f=fixture();const s=await browserLogin(f);const old=[...f.workers.values()][0];f.evidencePatch={plan:'unknown'};
 await f.build(f.newPilot()).handle(request('session','DELETE',{...s,body:'{}'}));
 old.stopped=true;old.currentSession=()=>{throw Error('No active session');};f.evidencePatch={};
 const other=f.build(f.newPilot());const r=await other.handle(request('session','POST',{body:'{"consent":true}'}));assert.equal(r.status,201);
 assert.equal(f.creates.length,2);assert.equal(f.state().leases[0].state,'stopped');assert.equal(f.state().sessions[0].revoked,true);
 await assert.rejects(f.newPilot().authenticate(s.secret,s.csrf),CODE('authentication_required'));
 assert.equal(f.stopCalls.length,0);assert.ok(f.workerGets.every(x=>x.resume===false));
});
for(const mode of ['running','missing','snapshot'])test('unconfirmed '+mode+' original blocks replacement and emits no new cookie',async()=>{
 const f=fixture();await browserLogin(f);const box=[...f.workers.values()][0];
 if(mode!=='running'){box.currentSession=()=>{throw Error('No active session');};box.listSessions=async()=>({sessions:mode==='missing'?[]:[{id:'session_original',status:'stopped',snapshottedAt:123}],pagination:{next:null}});}
 const other=f.build(f.newPilot());assert.deepEqual(await other.reconcile(),{stopped:0,uncertain:1});
 const r=await other.handle(request('session','POST',{body:'{"consent":true}'}));assert.equal(r.status,503);assert.equal(r.headers.get('set-cookie'),null);assert.equal(f.creates.length,1);assert.equal(f.stopCalls.length,0);
});
test('quarantined uncertain stop is recovered by read-only history, not a repeated stop',async()=>{
 const f=fixture();const s=await browserLogin(f);f.stopFail=true;
 await f.controller.handle(request('session','DELETE',{...s,body:'{}'}));assert.equal(f.state().leases[0].state,'quarantined');assert.equal(f.stopCalls.length,1);
 const box=[...f.workers.values()][0];box.stopped=true;box.currentSession=()=>{throw Error('No active session');};
 assert.deepEqual(await f.build(f.newPilot()).reconcile(),{stopped:1,uncertain:0});assert.equal(f.stopCalls.length,1);assert.equal(f.state().leases[0].state,'stopped');
});
test('concurrent terminal observation revokes once and cannot overwrite a newer allocation',async()=>{
 const f=fixture();await browserLogin(f);const record=(await f.pilot.recoveryCandidates())[0];
 const results=await Promise.all([f.pilot.observeStopped(record),f.newPilot().observeStopped(record)]);
 assert.deepEqual(results.sort(),[false,true]);assert.equal(f.state().sessions[0].revoked,true);
 const s=await browserLogin(f);assert.equal(f.creates.length,2);assert.equal(await f.pilot.observeStopped(record),false);
 assert.equal(f.state().sessions[1].revoked,false);assert.equal((await f.controller.handle(request('session','GET',s))).status,200);
});
test('absolute expiry rejects runtime claims, final CAS, binding and old legacy cookies',async()=>{
 const f=fixture();const {s,auth,leaseId}=await boundRuntime(f);const operationId='A'.repeat(43);await f.pilot.claimRuntimeOperation(auth,leaseId,operationId);
 f.now=s.responseBody.expiresAt;
 await assert.rejects(f.pilot.authenticate(s.secret,s.csrf),CODE('authentication_required'));
 await assert.rejects(f.pilot.claimRuntimeOperation(auth,leaseId,'B'.repeat(43)),CODE('authentication_required'));
 await assert.rejects(f.pilot.completeRuntimeOperation(auth,leaseId,operationId),CODE('authentication_required'));
 await assert.rejects(f.pilot.bindRuntime(auth,leaseId,'session_original'),CODE('authentication_required'));
 const legacy=fixture();const old=await login(legacy);const state=legacy.state();delete state.sessions[0].createdAt;legacy.raw=JSON.stringify(state);
 await assert.rejects(legacy.newPilot().authenticate(old.secret,old.csrf),CODE('authentication_required'));
});
