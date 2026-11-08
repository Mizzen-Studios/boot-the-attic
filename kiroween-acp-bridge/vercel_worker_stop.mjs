/** Stop only an original provider session after verifying nonpersistence.
 * No create, resume, commands or billing/Blob dependencies. Stop acknowledgment
 * is not forensic erasure, and an uncertain result is never retried here.
 */
const ID=/^[A-Za-z0-9_-]{8,128}$/;
const TERMINAL=new Set(['stopped','aborted','failed']);
export class WorkerStopError extends Error {constructor(){super('cleanup_unconfirmed');this.code='cleanup_unconfirmed';}}
export function originalSession(box, expectedId) {
  if(box?.persistent!==false || typeof box.currentSession!=='function')throw new WorkerStopError();
  const session=box.currentSession();
  if(!session || !ID.test(session.sessionId||'') || (expectedId!==undefined && session.sessionId!==expectedId) ||
      typeof session.stop!=='function')throw new WorkerStopError();
  return session;
}
async function bounded(operation,ms) {
  let timer;const controller=new AbortController();
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new WorkerStopError());},ms);});
  const work=Promise.resolve().then(()=>operation(controller.signal));
  try {return await Promise.race([work,timeout]);} finally {clearTimeout(timer);}
}
export async function stopOriginalSession(session) {
  try {
    if(!session || !ID.test(session.sessionId||'') || typeof session.stop!=='function')throw new Error();
    const result=await bounded(signal=>session.stop({signal}),2000);
    if(result?.session?.id!==session.sessionId || !TERMINAL.has(result.session.status) || result.snapshot)throw new Error();
    return {sessionId:session.sessionId,state:'stopped'};
  } catch {throw new WorkerStopError();}
}
export async function stopBoundWorker(Sandbox,record) {
  try {
    if(!/^second-life-[a-f0-9]{32}$/.test(record?.name||'') || !ID.test(record?.sessionId||''))throw new Error();
    const box=await bounded(()=>Sandbox.get({name:record.name,resume:false}),5000);
    const session=originalSession(box,record.sessionId);
    if(TERMINAL.has(session.status))return {sessionId:session.sessionId,state:'stopped'};
    return await stopOriginalSession(session);
  } catch {throw new WorkerStopError();}
}

/** Read-only recovery. Absence/404 is never proof that an original VM stopped. */
export async function inspectBoundWorker(Sandbox,record) {
  try {
    if(!/^second-life-[a-f0-9]{32}$/.test(record?.name||'') || !ID.test(record?.sessionId||''))throw new Error();
    return await bounded(async signal=>{
      const box=await Sandbox.get({name:record.name,resume:false});
      if(box.persistent!==false || signal.aborted)throw new Error();
      try {
        const current=box.currentSession();
        if(current?.sessionId===record.sessionId && !TERMINAL.has(current.status))
          return {state:'not_terminal',sessionId:record.sessionId};
      } catch {}
      if(typeof box.listSessions!=='function')throw new Error();
      let cursor;const seen=new Set();
      for(let page=0;page<4;page++){
        if(signal.aborted)throw new Error();
        const result=await box.listSessions({limit:50,sortOrder:'desc',...(cursor?{cursor}:{}),signal});
        if(signal.aborted || !Array.isArray(result?.sessions) || result.sessions.length>50)throw new Error();
        const matching=result.sessions.filter(s=>s?.id===record.sessionId);
        if(matching.length>1)throw new Error();
        if(matching.length){const s=matching[0];if(s.snapshottedAt!=null)throw new Error();
          return {state:TERMINAL.has(s.status)?'stopped':'not_terminal',sessionId:record.sessionId};}
        const next=result.pagination?.next;
        if(next==null)throw new Error();
        if(typeof next!=='string'||!next||next.length>4096||seen.has(next))throw new Error();
        seen.add(next);cursor=next;
      }
      throw new Error();
    },5000);
  } catch {throw new WorkerStopError();}
}
