/** Temporary, read-only Preview diagnostic. Does not mount the Kiro service.
 * Existing workload OIDC only; no exchange, credentials, Blob, Sandbox or logs.
 */
// Keep module import and rejected requests independent of deployment-only SDKs.
// Offline callers supply adapters; admitted Preview requests load the pinned SDKs.
const getDefaultToken=async()=> (await import('@vercel/oidc')).getVercelOidcTokenSync();
const verifyDefaultToken=async(...args)=> (await import('jose')).jwtVerify(...args);
const makeDefaultKeys=async(...args)=> (await import('jose')).createRemoteJWKSet(...args);
const TEAM='team_uW4zZIujPY8dfjdMOhxwEIfY';
const PROJECT='prj_GbvLJC6arvRSjtpKtjBcvWTpOOjX';
const ISSUER='https://oidc.vercel.com/ols-ols4';
const AUDIENCE='https://vercel.com/ols-ols4';
const SUBJECT='owner:ols-ols4:project:second-life-private-preview:environment:preview';
export const PROBE_EXPIRES_AT=Date.parse('2026-11-08T14:00:00Z');
const reply=(result,status=200)=>Response.json({probe:result,admission:'closed',liveKiro:false},
 {status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive'}});
export function createProbe({getToken=getDefaultToken,verify=verifyDefaultToken,
 makeKeys=makeDefaultKeys,fetchImpl=globalThis.fetch,clock=Date.now,
 environment=()=>process.env.VERCEL_ENV,expiresAt=PROBE_EXPIRES_AT,timeoutMs=8000}={}){
 return async function fetch(request){
  if(request.method!=='GET'||new URL(request.url).pathname!=='/api/private-kiro-plan-probe')return reply('not_found',404);
  if(environment()!=='preview')return reply('preview_required',403);
  if(clock()>=expiresAt)return reply('probe_expired',410);
  const controller=new AbortController();let timer;
  const check=()=>{if(controller.signal.aborted||clock()>=expiresAt)throw Error();};
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(reply('probe_unconfirmed',503));},timeoutMs);});
  const run=async()=>{
   let token;
   try{
    token=await getToken();check();
    if(typeof token!=='string'||token.length<80||token.length>16384||/[\r\n]/.test(token))throw Error();
    const keys=await makeKeys(new URL(ISSUER+'/.well-known/jwks'),{timeoutDuration:1500,cooldownDuration:5000});check();
    const {payload}=await verify(token,keys,{issuer:ISSUER,audience:AUDIENCE,algorithms:['RS256'],
     requiredClaims:['exp','iat','sub','owner_id','project_id','environment']});check();
    if(payload.owner_id!==TEAM||payload.project_id!==PROJECT||payload.environment!=='preview'||payload.sub!==SUBJECT||
     !Number.isSafeInteger(payload.exp)||!Number.isSafeInteger(payload.iat))throw Error();
   }catch{return reply('deployment_identity_unverified',503);}
   try{
    const response=await fetchImpl('https://api.vercel.com/v2/teams/'+TEAM,{method:'GET',redirect:'error',cache:'no-store',
     headers:{accept:'application/json',authorization:'Bearer '+token},signal:controller.signal});check();
    if(response.status===401||response.status===403){await response.body?.cancel();return reply('account_api_not_authorized');}
    if(!response.ok||!/application\/json/i.test(response.headers.get('content-type')||''))throw Error();
    const declared=response.headers.get('content-length');if(declared&&(!/^\d+$/.test(declared)||Number(declared)>262144))throw Error();
    const reader=response.body.getReader();let size=0;const chunks=[];
    try{for(;;){const {done,value}=await reader.read();check();if(done)break;size+=value.byteLength;
     if(size>262144){await reader.cancel();throw Error();}chunks.push(Buffer.from(value));}}
    finally{reader.releaseLock();}
    const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));check();
    if(data?.id!==TEAM||typeof data?.billing?.plan!=='string')throw Error();
    return reply(data.billing.plan==='hobby'?'hobby_verified':'hobby_not_verified');
   }catch{return reply('account_plan_unverified',503);}
  };
  try{return await Promise.race([run(),timeout]);}finally{clearTimeout(timer);}
 };
}
export default {fetch:createProbe()};
