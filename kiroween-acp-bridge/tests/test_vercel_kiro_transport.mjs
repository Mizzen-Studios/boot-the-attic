import test from 'node:test';
import assert from 'node:assert/strict';
import {createVercelKiroTransport} from '../vercel_kiro_transport.mjs';
import {createDeploymentVerifier} from '../vercel_deployment_identity.mjs';
const code = s => e => e.code === s;
const scope = {teamId:'team_private',projectId:'prj_private',projectName:'second-life-private-preview'};
function fixture() {
  const f = {now:100000, gets:[], claims:[], completes:[], failures:[], writes:[], runs:[], waitCalls:0};
  const session = {sessionId:'session_original',status:'running',stop:async()=>{f.stops=(f.stops||0)+1;},runCommand:async options => {
    f.runs.push(options); if (f.runFail) throw Error('secret');
    return {kill:async()=>{f.kills=(f.kills||0)+1;},writeStdin:async data => {f.writes.push(data);await f.onWrite?.(); if(f.writeFail) throw Error('partial');},
      closeStdin:async()=>{f.closeCalls=(f.closeCalls||0)+1;if(f.closeFail)throw Error('partial');},wait:async()=>{f.waitCalls++;await f.onWait?.();return {exitCode:f.exitCode??0};},
      logs:async function*(){ for(const log of f.logs??[{stream:'stdout',data:JSON.stringify({ok:true,result:{status:{state:'disconnected',login:{state:'not_started'},freeCredits:null,isolation:'dedicated-provider-vm',liveCliIntegrationVerified:false}}})}])yield log;}};
  }};
  f.session=session;
  f.pilot={scope,claimRuntimeOperation:async (...args)=>{f.claims.push(args);if(f.claimFail)throw Object.assign(Error(),{code:'runtime_unavailable'});return {name:'second-life-'+'a'.repeat(32),sessionId:'session_original',expiresAt:f.now+600000};},
    completeRuntimeOperation:async(...args)=>{f.completes.push(args);await f.onComplete?.();if(f.completeFail)throw Error('CAS');return true;},
    failRuntimeOperation:async(...args)=>{f.failures.push(args);return true;}};
  f.Sandbox={get:async options=>{f.gets.push(options);await f.onGet?.();return {persistent:f.persistent??false,currentSession:()=>session,runCommand:()=>{throw Error('AUTO RESUME NOT PERMITTED');}};}};
  f.transport=createVercelKiroTransport({Sandbox:f.Sandbox,pilot:f.pilot,clock:()=>f.now,operationId:()=> 'A'.repeat(43),verifyDeploymentScope:async()=>f.scopePatch??scope});
  f.request=(extras={})=>f.transport.request({subject:'owner'},{leaseId:'lease',op:'status',...extras});
  return f;
}
test('fixed session command receives bounded JSON on stdin, never args',async()=>{
 const f=fixture();const r=await f.request();assert.equal(r.ok,true);assert.equal(f.claims.length,1);assert.equal(f.completes.length,1);
 assert.deepEqual(f.gets,[{name:'second-life-'+'a'.repeat(32),resume:false}]);
 assert.equal(f.runs[0].cmd,'python3'); assert.deepEqual(f.runs[0].args,['/opt/second-life/hosted_vm_runtime.py','request']); assert.equal(f.runs[0].stdin,true); assert.equal(f.runs[0].timeoutMs,45000);
 assert.deepEqual(JSON.parse(f.writes[0]),{op:'status',expiresAt:145000});
});
test('prompt requires exact sharing consent and unmodified explicit body',async()=>{
 const f=fixture(); await assert.rejects(f.request({op:'prompt',body:{text:'x',requestId:'a'.repeat(36),consent:false}}),code('explicit_text_sharing_required'));
 assert.equal(f.claims.length,0);
 f.logs=[{stream:'stdout',data:JSON.stringify({ok:true,result:{text:'Answer',status:{state:'ready',login:{state:'account_verified_by_free_usage'},freeCredits:30,isolation:'dedicated-provider-vm',liveCliIntegrationVerified:false}}})}];
 const body={text:'Only this text',requestId:'a'.repeat(36),consent:true};await f.request({op:'prompt',expiresAt:145000,body});assert.deepEqual(JSON.parse(f.writes[0]),{op:'prompt',expiresAt:145000,body});
});
for(const op of ['shell','login; echo unsafe','status/../../'])test(`reject arbitrary operation ${op}`,async()=>{
 const f=fixture();await assert.rejects(f.request({op}),code('invalid_runtime_operation'));assert.equal(f.gets.length,0);
});
test('arbitrary fields cannot enter non-prompt command',async()=>{const f=fixture();await assert.rejects(f.request({body:{token:'secret'}}));assert.equal(f.claims.length,0);});
test('wrong workload scope rejects before claim/provider',async()=>{const f=fixture();f.scopePatch={...scope,projectId:'prj_wrong'};await assert.rejects(f.request(),code('deployment_scope_unverified'));assert.equal(f.claims.length,0);});
test('durable denied owner never contacts provider',async()=>{const f=fixture();f.claimFail=true;await assert.rejects(f.request());assert.equal(f.gets.length,0);});
test('new session under same name cannot receive a request',async()=>{const f=fixture();f.session.sessionId='session_replacement';await assert.rejects(f.request(),code('runtime_session_changed'));assert.equal(f.runs.length,0);assert.equal(f.failures.length,1);});
test('stopped session is never resumed',async()=>{const f=fixture();f.session.status='stopped';await assert.rejects(f.request());assert.equal(f.runs.length,0);});
test('provider delay beyond operation deadline prevents late execution',async()=>{const f=fixture();f.onGet=async()=>{f.now+=45001;};await assert.rejects(f.request());assert.equal(f.runs.length,0);});
for(const point of ['runFail','writeFail','closeFail'])test(`uncertain ${point} quarantines once without replay`,async()=>{const f=fixture();f[point]=true;await assert.rejects(f.request());assert.equal(f.failures.length,1);assert.equal(f.runs.length,1);assert.ok(f.writes.length<=1);assert.equal(f.completes.length,0);});
test('stderr never propagates to caller',async()=>{const f=fixture();f.logs=[{stream:'stderr',data:'PRIVATE'}];await assert.rejects(f.request(),code('invalid_runtime_response'));assert.equal(f.failures.length,1);});
test('oversized output fails closed',async()=>{const f=fixture();f.logs=[{stream:'stdout',data:'x'.repeat(1300001)}];await assert.rejects(f.request(),code('invalid_runtime_response'));});
test('invalid envelope fails closed',async()=>{const f=fixture();f.logs=[{stream:'stdout',data:'{"ok":true,"secret":"PRIVATE"}'}];await assert.rejects(f.request(),code('invalid_runtime_response'));});
test('definite runtime denial returns fixed code and no retry',async()=>{const f=fixture();f.logs=[{stream:'stdout',data:'{"ok":false,"error":"free_credit_gate_denied"}'}];assert.deepEqual(await f.request(),{ok:false,error:'free_credit_gate_denied'});assert.equal(f.runs.length,1);});
test('revocation during operation suppresses completed answer',async()=>{const f=fixture();f.completeFail=true;await assert.rejects(f.request());assert.equal(f.failures.length,1);});
test('abort before claim has no side effect',async()=>{const f=fixture();const c=new AbortController();c.abort();await assert.rejects(f.request({signal:c.signal}));assert.equal(f.claims.length,0);});
test('abort during operation suppresses completed answer',async()=>{const f=fixture();const c=new AbortController();f.onWait=async()=>c.abort();await assert.rejects(f.request({signal:c.signal}));assert.equal(f.completes.length,0);});
function identityFixture() {
 const f={options:null,jwks:null,payload:{owner_id:scope.teamId,project_id:scope.projectId,environment:'preview',sub:'owner:ols-ols4:project:second-life-private-preview:environment:preview',exp:99,iat:1},tokenCalls:0};
 f.verify=createDeploymentVerifier({scope,teamSlug:'ols-ols4',getToken:async()=>{f.tokenCalls++;return 't'.repeat(100);},createRemoteJWKSet:url=>{f.jwks=String(url);return {};},jwtVerify:async(t,j,o)=>{f.options=o; if(f.badSignature)throw Error('signature');return {payload:f.payload};}}); return f;
}
test('OIDC pinned JWKS issuer audience algorithm and claims, token loaded per call',async()=>{const f=identityFixture();assert.equal(f.tokenCalls,0);assert.deepEqual(await f.verify(),{teamId:scope.teamId,projectId:scope.projectId});assert.equal(f.jwks,'https://oidc.vercel.com/ols-ols4/.well-known/jwks');assert.deepEqual(f.options.algorithms,['RS256']);await f.verify();assert.equal(f.tokenCalls,2);});
for(const [field,value] of [['owner_id','team_foreign'],['project_id','prj_foreign'],['environment','production'],['sub','other'],['exp',1.1]])test(`OIDC rejects ${field}`,async()=>{const f=identityFixture();f.payload[field]=value;await assert.rejects(f.verify(),code('deployment_scope_unverified'));});
test('signature failure never returns scope',async()=>{const f=identityFixture();f.badSignature=true;await assert.rejects(f.verify(),code('deployment_scope_unverified'));});

test('stalled stdin after operation deadline never receives late EOF',async()=>{const f=fixture();f.onWrite=async()=>{f.now+=45001;};await assert.rejects(f.request(),code('request_cancelled'));assert.equal(f.closeCalls||0,0);assert.ok(f.kills>=1);assert.equal(f.failures.length,1);});
test('cancellation while write pending never sends EOF when write eventually resolves',async()=>{const f=fixture();const c=new AbortController();let release;f.onWrite=()=>new Promise(r=>{release=r;c.abort();});const result=f.request({signal:c.signal});await assert.rejects(result,code('request_cancelled'));release();await new Promise(r=>setImmediate(r));assert.equal(f.closeCalls||0,0);assert.equal(f.failures.length,1);});
test('credential-shaped nested output rejected even if envelope is well formed',async()=>{const f=fixture();f.logs=[{stream:'stdout',data:JSON.stringify({ok:true,result:{status:{state:'ready'},token:'secret'}})}];await assert.rejects(f.request(),code('invalid_runtime_response'));});
test('arbitrary lowercase error cannot be relayed',async()=>{const f=fixture();f.logs=[{stream:'stdout',data:'{"ok":false,"error":"private_account_identifier"}'}];await assert.rejects(f.request(),code('invalid_runtime_response'));});

test('abort while final ledger CAS pending suppresses success',async()=>{const f=fixture();const c=new AbortController();f.onComplete=async()=>{c.abort();};await assert.rejects(f.request({signal:c.signal}),code('request_cancelled'));assert.equal(f.failures.length,1);});
test('deadline while final ledger CAS pending suppresses success',async()=>{const f=fixture();f.onComplete=async()=>{f.now+=45001;};await assert.rejects(f.request(),code('request_cancelled'));assert.equal(f.failures.length,1);});

test('persistent VM is rejected before commands and not snapshotted by stop',async()=>{const f=fixture();f.persistent=true;await assert.rejects(f.request(),code('runtime_persistence_rejected'));assert.equal(f.runs.length,0);assert.equal(f.stops||0,0);});
test('uncertain operation stops original VM once, not just relay',async()=>{const f=fixture();f.writeFail=true;await assert.rejects(f.request());assert.equal(f.stops,1);});

test('Function does not return before bounded original-VM cleanup resolves',async()=>{const f=fixture();f.writeFail=true;let releaseStop;f.session.stop=()=>new Promise(r=>{releaseStop=r;});let settled=false;const pending=f.request().finally(()=>{settled=true;});pending.catch(()=>{});await new Promise(r=>setImmediate(r));assert.equal(settled,false);releaseStop({session:{id:'session_original',status:'stopped'}});await assert.rejects(pending);assert.equal(settled,true);});
