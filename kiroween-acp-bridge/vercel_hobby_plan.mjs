/** Current plan observation, not quota accounting or a future billing guarantee.
 * The trusted server fetches only the authenticated official team endpoint.
 * Nothing is fetched on construction. Credentials must be separately approved;
 * neither workload OIDC nor the sanitized connector team response is assumed
 * usable for this API. Published allowances and daily charges are not inputs.
 */
export const PLAN_MAX_AGE_MS = 60_000;
export const PLAN_SOURCE = 'vercel-v2-team-read';
export const HOBBY_POLICY = 'vercel-hobby-no-paid-overage';
export const PILOT_LIMITS = Object.freeze({
  creations: 20, activeCpuMs: 20 * 600_000, memoryMbMs: 20 * 2048 * 600_000,
});
const plain = v => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const integer = n => Number.isSafeInteger(n) && n >= 0;
export class PlanEvidenceError extends Error { constructor(code = 'zero_cost_account_unverified') { super(code); this.code = code; } }
export function isFreshHobbyPlan(e, scope, now, storeId) {
  return plain(e) && e.source === PLAN_SOURCE && e.noOveragePolicy === HOBBY_POLICY &&
    e.plan === 'hobby' && e.teamId === scope.teamId && e.projectId === scope.projectId &&
    e.eligibility === 'personal-noncommercial' &&
    (storeId === undefined || e.storageStoreId === storeId) &&
    integer(now) && integer(e.checkedAt) && e.checkedAt <= now && now - e.checkedAt <= PLAN_MAX_AGE_MS;
}
export function createVercelHobbyPlanReader({ scope, storeId, eligibility, getApprovedApiToken,
  fetchImpl = globalThis.fetch, clock = Date.now, timeoutMs = 5000 } = {}) {
  if (!plain(scope) || !/^team_[A-Za-z0-9_-]+$/.test(scope.teamId || '') ||
      !/^prj_[A-Za-z0-9_-]+$/.test(scope.projectId || '') ||
      !/^store_[A-Za-z0-9_-]{8,100}$/.test(storeId || '') || eligibility !== 'personal-noncommercial' ||
      typeof getApprovedApiToken !== 'function' || typeof fetchImpl !== 'function' ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 5000)
    throw new PlanEvidenceError('plan_reader_configuration_required');
  const fixedScope = Object.freeze({teamId:scope.teamId,projectId:scope.projectId});
  const url = `https://api.vercel.com/v2/teams/${fixedScope.teamId}`;
  return async function readPlan() {
    // Use start time conservatively: delayed requests cannot refresh old evidence.
    const checkedAt = clock(); let response, timer;
    const controller = new AbortController();
    const expired = new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new PlanEvidenceError());},timeoutMs);});
    const check = () => {if(controller.signal.aborted)throw new PlanEvidenceError();};
    const run = async () => { try {
      const token = await getApprovedApiToken();
      check();
      if (typeof token !== 'string' || token.length < 16 || token.length > 16384 || /[\r\n]/.test(token))
        throw new Error();
      response = await fetchImpl(url, {method:'GET', redirect:'error', cache:'no-store',
        headers:{accept:'application/json',authorization:`Bearer ${token}`}, signal:controller.signal});
      check();
      if (!response.ok || !/application\/json/i.test(response.headers.get('content-type') || '')) throw new Error();
      const length = response.headers.get('content-length');
      if (length && (!/^\d+$/.test(length) || Number(length) > 262144)) throw new Error();
      const reader = response.body.getReader(); const chunks=[]; let size=0;
      try { for (;;) { const {done,value}=await reader.read();check();if(done)break;
        size+=value.byteLength;if(size>262144){await reader.cancel();throw new Error();}chunks.push(Buffer.from(value)); } }
      finally {reader.releaseLock();}
      const team=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!plain(team) || team.id !== fixedScope.teamId || !plain(team.billing) || team.billing.plan !== 'hobby') throw new Error();
      const evidence=Object.freeze({...fixedScope,storageStoreId:storeId,plan:'hobby',source:PLAN_SOURCE,
        noOveragePolicy:HOBBY_POLICY,eligibility,checkedAt});
      if (!isFreshHobbyPlan(evidence,fixedScope,clock(),storeId)) throw new Error();
      check(); return evidence;
    } catch {throw new PlanEvidenceError();} };
    try {return await Promise.race([run(),expired]);} finally {clearTimeout(timer);}
  };
}
