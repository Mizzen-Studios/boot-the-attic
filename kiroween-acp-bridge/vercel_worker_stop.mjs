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
