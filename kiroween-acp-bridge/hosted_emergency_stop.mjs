/** Stop-only, process-local emergency handles. Never an authority to start or
 * resume a VM, execute commands, read Blob or declare durable revocation.
 * Registration accepts only a Session already verified by trusted server code.
 * A cold serverless instance has no handle and must report cleanup unconfirmed.
 */
import { createHash } from 'node:crypto';
const OWNER_KEYS=['issuer','tenant','subject','loginSession'];
const SECRET=/^[A-Za-z0-9_-]{43}$/;
const HASH=/^[a-f0-9]{64}$/;
const id=s=>typeof s==='string' && /^[A-Za-z0-9_-]{8,128}$/.test(s);
export function createEmergencyStopRegistry({stopTimeoutMs=2000}={}) {
  if(!Number.isSafeInteger(stopTimeoutMs)||stopTimeoutMs<1||stopTimeoutMs>2000)throw Error('emergency_timeout_rejected');
  const records=new Map();
  function remember(auth, session, {persistent,expiresAt}={}) {
    if (!auth || !HASH.test(auth.loginSession||'') || !HASH.test(auth.csrfDigest||'') || !OWNER_KEYS.every(k=>typeof auth[k]==='string' && auth[k].length>0) ||
        persistent!==false || !session || !id(session.sessionId) || session.status!=='running' || typeof session.stop!=='function' ||
        !Number.isSafeInteger(expiresAt) || expiresAt<=0) throw Error('emergency_binding_rejected');
    const existing=records.get(auth.loginSession);
    if (existing) {
      if (existing.sessionId!==session.sessionId || !OWNER_KEYS.every(k=>existing.owner[k]===auth[k]) || existing.outcome)
        throw Error('emergency_binding_rejected');
      return;
    }
    if(records.size>=64)throw Error('emergency_capacity');
    records.set(auth.loginSession,{owner:Object.fromEntries(OWNER_KEYS.map(k=>[k,auth[k]])),
      csrfDigest:auth.csrfDigest,sessionId:session.sessionId,session,expiresAt,outcome:null});
  }
  async function stopRecord(record) {
    if (!record) return {known:false,stopAcknowledged:false,durableRevocationConfirmed:false};
    if (!record.outcome) record.outcome=(async()=>{
      let acknowledged=false, timer;
      const controller=new AbortController();
      const deadline=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(false);},stopTimeoutMs);});
      const stopping=(async()=>{
        try {
          const response=await record.session.stop({signal:controller.signal});
          return response?.session?.id===record.sessionId &&
            ['stopped','aborted','failed'].includes(response.session.status) && !response.snapshot;
        } catch {return false;}
      })();
      try {acknowledged=await Promise.race([stopping,deadline]);}
      finally {clearTimeout(timer);}
      // Keep only bounded identifiers/outcome. No credentials, prompts, logs,
      // response payloads, mutable provider object or resume capability retained.
      record.session=null;
      return Object.freeze({known:true,stopAcknowledged:acknowledged,durableRevocationConfirmed:false});
    })();
    return record.outcome;
  }
  return Object.freeze({remember,
    stopForCookie(secret, csrf) {
      if(typeof secret!=='string'||!SECRET.test(secret)||typeof csrf!=='string'||!SECRET.test(csrf))return Promise.resolve({known:false,stopAcknowledged:false,durableRevocationConfirmed:false});
      const record=records.get(createHash('sha256').update(secret).digest('hex'));
      return stopRecord(record?.csrfDigest===createHash('sha256').update(csrf).digest('hex')?record:null);
    },
    stopForOwner(auth) {
      const r=auth && records.get(auth.loginSession);
      return stopRecord(r&&OWNER_KEYS.every(k=>r.owner[k]===auth[k])?r:null);
    },
  });
}
