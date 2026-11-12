import test from 'node:test';
import assert from 'node:assert/strict';
import {createProbe} from '../preview-plan-probe/api/private-kiro-plan-probe.mjs';
const token='S'.repeat(200),team='team_uW4zZIujPY8dfjdMOhxwEIfY';
function fixture(){const f={tokens:0,fetches:[],now:1000};f.payload={owner_id:team,project_id:'prj_GbvLJC6arvRSjtpKtjBcvWTpOOjX',environment:'preview',sub:'owner:ols-ols4:project:second-life-private-preview:environment:preview',iat:1,exp:999999};f.options={getToken:async()=>{f.tokens++;return token;},makeKeys:()=>({}),verify:async()=>({payload:f.payload}),environment:()=>f.environment||'preview',clock:()=>f.now,expiresAt:10000,fetchImpl:async(...args)=>{f.fetches.push(args);return f.response||Response.json({id:team,billing:{plan:'hobby'}});}};f.run=()=>createProbe(f.options)(new Request('https://private.vercel.app/api/private-kiro-plan-probe'));return f;}
test('probe verifies exact Preview identity and reads only fixed team API without opening admission',async()=>{const f=fixture();const r=await f.run();assert.deepEqual(await r.json(),{probe:'hobby_verified',admission:'closed',liveKiro:false});assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(f.fetches.length,1);assert.equal(f.fetches[0][0],'https://api.vercel.com/v2/teams/'+team);assert.equal(f.fetches[0][1].redirect,'error');assert.equal(f.fetches[0][1].method,'GET');assert.equal(f.fetches[0][1].headers.authorization,'Bearer '+token);});
test('expired or nonpreview probe does not obtain credentials or call API',async()=>{for(const mode of ['expired','production']){const f=fixture();if(mode==='expired')f.now=10000;else f.environment='production';assert.ok((await f.run()).status>=400);assert.equal(f.tokens,0);assert.equal(f.fetches.length,0);}});
for(const patch of [{owner_id:'other'},{project_id:'other'},{environment:'production'},{sub:'other'},{exp:undefined}])test('wrong identity blocks token transmission '+JSON.stringify(patch),async()=>{const f=fixture();Object.assign(f.payload,patch);assert.equal((await (await f.run()).json()).probe,'deployment_identity_unverified');assert.equal(f.fetches.length,0);});
for(const status of [401,403])test('account API rejection is sanitized and never retried '+status,async()=>{const f=fixture();f.response=new Response('PRIVATE '+token,{status});const r=await f.run();assert.deepEqual(await r.json(),{probe:'account_api_not_authorized',admission:'closed',liveKiro:false});assert.equal(f.fetches.length,1);});
for(const body of [{id:team,billing:{plan:'pro'}},{id:'other',billing:{plan:'hobby'}},{id:team},{result:{id:team,billing:{plan:'hobby'}}}])test('missing or nonhobby plan never verifies '+JSON.stringify(body),async()=>{const f=fixture();f.response=Response.json(body);assert.notEqual((await (await f.run()).json()).probe,'hobby_verified');});
test('late token acquisition cannot transmit after hard timeout',async()=>{const f=fixture();let release;f.options.timeoutMs=5;f.options.getToken=()=>new Promise(r=>release=r);assert.equal((await (await f.run()).json()).probe,'probe_unconfirmed');release(token);await new Promise(r=>setImmediate(r));assert.equal(f.fetches.length,0);});
test('late verification cannot transmit after hard timeout',async()=>{const f=fixture();let release;f.options.timeoutMs=5;f.options.verify=()=>new Promise(r=>release=r);assert.equal((await (await f.run()).json()).probe,'probe_unconfirmed');release({payload:f.payload});await new Promise(r=>setImmediate(r));assert.equal(f.fetches.length,0);});
test('exceptions and oversized response never expose raw data',async()=>{const f=fixture();f.response=new Response(token.repeat(1400),{headers:{'content-type':'application/json'}});const r=await f.run();assert.equal((await r.json()).probe,'account_plan_unverified');});

// These contracts must run in a clean checkout without deployment SDK installs.
test('default SDK adapters stay unloaded for rejected environment and expiry',async()=>{
 for(const [environment,now,expected] of [['production',1000,'preview_required'],['preview',10000,'probe_expired']]){
  const run=createProbe({environment:()=>environment,clock:()=>now,expiresAt:10000,
   fetchImpl:()=>{throw Error('rejected requests must not fetch');}});
  const response=await run(new Request('https://private.vercel.app/api/private-kiro-plan-probe'));
  assert.deepEqual(await response.json(),{probe:expected,admission:'closed',liveKiro:false});
 }
});
test('asynchronous key adapter resolves before verification',async()=>{
 const f=fixture(),keys={fixture:true};let verified=0;
 f.options.makeKeys=async()=>keys;
 f.options.verify=async(receivedToken,receivedKeys)=>{
  verified++;assert.equal(receivedToken,token);assert.equal(receivedKeys,keys);return {payload:f.payload};
 };
 assert.equal((await (await f.run()).json()).probe,'hobby_verified');
 assert.equal(verified,1);assert.equal(f.fetches.length,1);
});
test('late key adapter cannot verify or transmit after hard timeout',async()=>{
 const f=fixture();let release,verified=0;f.options.timeoutMs=5;
 f.options.makeKeys=()=>new Promise(resolve=>release=resolve);
 f.options.verify=async()=>{verified++;return {payload:f.payload};};
 assert.equal((await (await f.run()).json()).probe,'probe_unconfirmed');
 release({});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(verified,0);assert.equal(f.fetches.length,0);
});
test('expiry during asynchronous key construction prevents verification and transmission',async()=>{
 const f=fixture();let verified=0;
 f.options.makeKeys=async()=>{f.now=10000;return {};};
 f.options.verify=async()=>{verified++;return {payload:f.payload};};
 assert.equal((await (await f.run()).json()).probe,'deployment_identity_unverified');
 assert.equal(verified,0);assert.equal(f.fetches.length,0);
});
