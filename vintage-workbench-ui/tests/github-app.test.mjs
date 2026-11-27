import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {createGithubHandler} from '../server/github-app.mjs';
import {createGithubApp} from '../src/workspace-github-app.mjs';

const origin='https://preview.example.test',token='ghu_'+'a'.repeat(40),secret='not-a-real-secret';
const env={ATTIC_GITHUB_CLIENT_ID:'Iv23ExampleID123',ATTIC_GITHUB_CLIENT_SECRET:secret,
 ATTIC_GITHUB_APP_SLUG:'boot-the-attic-test',ATTIC_GITHUB_ORIGIN:origin,ATTIC_GITHUB_SESSION_KEY:'12'.repeat(32)};
const A='a'.repeat(40),B='b'.repeat(40),C='c'.repeat(40),D='d'.repeat(40),newer='e'.repeat(40);
const target={repo:'tester/native',branch:'main',folder:'attic'};
const meta='attic-workspace.json';
function harness(){
 let now=1760000000000,head=A,challenge;
 const calls=[];
 const api=createGithubHandler({env,clock:()=>now,send:async(url,options)=>{
  calls.push({url,...options});const path=new URL(url).pathname;
  const respond=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
  if(path==='/login/oauth/access_token'){
   assert.equal(createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'),challenge);
   assert.equal(options.body.get('client_secret'),secret);return respond({access_token:token,expires_in:28800});
  }
  assert.equal(options.headers.Authorization,'Bearer '+token);
  if(path==='/user')return respond({login:'tester'});
  if(path==='/user/installations')return respond({installations:[{id:12,account:{login:'tester'}},{id:13,account:{login:'suspended'},suspended_at:'y'},{id:14,account:{login:'testorg',type:'Organization'}}]});
  if(path==='/user/repos'||path==='/orgs/testorg/repos'){
   assert.deepEqual(JSON.parse(options.body),{name:'demo',private:true,auto_init:true});
   return new Response(JSON.stringify({full_name:(path==='/user/repos'?'tester':'testorg')+'/demo',default_branch:'main',private:true}),{status:201});
  }
  if(path==='/user/installations/12/repositories')return respond({repositories:[{full_name:'tester/native',default_branch:'main',private:true}]});
  if(path==='/repos/tester/native/branches')return respond([{name:'main'},{name:'feature/demo'}]);
  if(path.endsWith('/git/ref/heads/main'))return respond({ref:'refs/heads/main',object:{sha:head,type:'commit'}});
  if(path.endsWith('/git/commits/'+head))return respond({tree:{sha:B}});
  if(path.endsWith('/git/trees/'+B))return respond({tree:[]});
  if(path.endsWith('/git/trees')&&options.method==='POST'){
   const body=JSON.parse(options.body);
   assert.equal(body.base_tree,B);assert.ok(body.tree.every(e=>e.path.startsWith('attic/')));
   return respond({sha:C});
  }
  if(path.endsWith('/git/commits')&&options.method==='POST'){
   assert.deepEqual(JSON.parse(options.body).parents,[head]);return respond({sha:D});
  }
  if(path.endsWith('/git/refs/heads/main')&&options.method==='PATCH'){
   assert.deepEqual(JSON.parse(options.body),{force:false,sha:D});head=D;return respond({object:{sha:D}});
  }
  throw new Error('Unexpected mock call '+path);
 }});
 async function request(action,{body,session,query={},headers={},method}={}){
  const requestedMethod=method??(body===undefined?'GET':'POST'),response={headers:{},setHeader(k,v){this.headers[k]=v;},end(text){this.text=text;this.body=text?JSON.parse(text):null;}};
  await api({method:requestedMethod,url:'/api/github?'+new URLSearchParams({action,...query}),body,headers:{host:'preview.example.test',cookie:session,
   origin,'x-attic-github':'1','content-type':'application/json',...headers}},response);return response;
 }
 async function signIn(){
  const auth=await request('start'),opts=new URL(auth.headers.Location);
  assert.equal(opts.origin,'https://github.com');
  assert.equal(opts.searchParams.get('code_challenge_method'),'S256');
  assert.equal(opts.searchParams.get('redirect_uri'),origin+'/api/github?action=callback');
  challenge=opts.searchParams.get('code_challenge');
  const flow=auth.headers['Set-Cookie'].split(';')[0];
  const result=await request('callback',{session:flow,query:{code:'github-code',state:opts.searchParams.get('state')}});
  assert.match(result.headers.Location,/github=connected/);
  const [cleared,cookie]=result.headers['Set-Cookie'];
  assert.match(cleared,/Max-Age=0/);
  assert.match(cookie,/HttpOnly; Secure; SameSite=Lax/);
  assert.doesNotMatch(cookie,new RegExp(token));return cookie.split(';')[0];
 }
 return {calls,request,signIn,advance:()=>{now+=30000000;},moveHead:()=>{head=newer;}};
}
test('configured GitHub App uses provider authorization with PKCE, never returns a token, and lists only installed repositories',async()=>{
 const h=harness();
 const status=await h.request('status');assert.equal(status.body.signedIn,false);
 const signed=await h.signIn();
 assert.deepEqual((await h.request('status',{session:signed})).body,{configured:true,signedIn:true,login:'tester',installURL:'https://github.com/apps/boot-the-attic-test/installations/new'});
 assert.deepEqual((await h.request('installations',{session:signed})).body.installations,[{id:'12',login:'tester'},{id:'14',login:'testorg'}]);
 assert.deepEqual((await h.request('repos',{session:signed,query:{installation:'12'}})).body.repos,[{name:'tester/native',branch:'main',private:true}]);
 assert.deepEqual((await h.request('branches',{session:signed,query:{repo:target.repo}})).body.branches,['main','feature/demo']);
 assert.match((await h.request('logout',{session:signed,body:{}})).headers['Set-Cookie'],/Max-Age=0/);
 h.advance();assert.equal((await h.request('installations',{session:signed})).statusCode,401);
});
test('callbacks reject missing state and cross-origin writes without reaching GitHub',async()=>{
 const h=harness(),a=await h.request('start');
 const flow=a.headers['Set-Cookie'].split(';')[0];
 const invalid=await h.request('callback',{session:flow,query:{code:'github-code',state:'forged'}});
 assert.match(invalid.headers.Location,/cancelled/);assert.equal(h.calls.length,0);
 assert.equal((await h.request('commit',{body:{target},headers:{origin:'https://other.example'}})).statusCode,403);
 assert.equal((await h.request('publish',{body:{target},headers:{'x-attic-github':undefined}})).statusCode,403);
 assert.equal((await h.request('read',{body:{target},headers:{host:'other.example'}})).statusCode,421);
 assert.equal(h.calls.length,0);
});
test('prepare and push use a fresh bounded plan, signed session-bound proof, and non-force branch update',async()=>{
 const h=harness(),session=await h.signIn();
 const changes=[{action:'Add',path:'main.asm',text:'NOP'},
  {action:'Add',path:meta,text:JSON.stringify({version:1,machineId:'nes',name:'Retro',input:'A',entry:'main.asm',paths:['main.asm']})}];
 const read=await h.request('read',{session,body:{target}});assert.deepEqual(read.body,{root:B,commit:A,files:[]});
 const prepared=await h.request('commit',{session,body:{target,commit:A,changes,message:'Create source'}});
 assert.equal(prepared.body.sha,D);assert.ok(prepared.body.proof);assert.equal(h.calls.some(c=>c.method==='PATCH'),false);
 for(const body of [{target,proof:'fake'},{target:{...target,folder:'unrelated'},proof:prepared.body.proof}])
  assert.equal((await h.request('publish',{session,body})).statusCode,400);
 const secondSession=await h.signIn();
 assert.equal((await h.request('publish',{session:secondSession,body:{target,proof:prepared.body.proof}})).statusCode,400);
 assert.deepEqual((await h.request('publish',{session,body:{target,proof:prepared.body.proof}})).body,{sha:D});
 assert.equal(h.calls.filter(c=>c.method==='PATCH').length,1);
 const replay=await h.request('publish',{session,body:{target,proof:prepared.body.proof}});
 assert.equal(replay.statusCode,502);assert.match(replay.body.error,/branch changed/);
 assert.equal(h.calls.filter(c=>c.method==='PATCH').length,1);
});

test('repo creation forces private README initialization, validates owners and does not push source',async()=>{
 const h=harness(),session=await h.signIn();
 assert.equal((await h.request('createRepo',{session,body:{name:'../wrong',installation:null}})).statusCode,400);
 assert.equal((await h.request('createRepo',{session,body:{name:'demo',installation:'13'}})).statusCode,403);
 assert.equal((await h.request('createRepo',{session,body:{name:'demo',installation:'99'}})).statusCode,403);
 const personal=await h.request('createRepo',{session,body:{name:'demo',installation:null,private:false}});
 assert.equal(personal.statusCode,201);assert.deepEqual(personal.body,{name:'tester/demo',branch:'main',private:true});
 const org=await h.request('createRepo',{session,body:{name:'demo',installation:'14'}});
 assert.equal(org.statusCode,201);assert.equal(org.body.name,'testorg/demo');
 assert.equal(h.calls.some(c=>c.url.includes('/git/')),false);
});

test('client treats non-object JSON replies as an unavailable service and keeps the HTTP status',async()=>{
 const reply=(status,text)=>async()=>new Response(text,{status});
 for(const [status,text] of [[200,'null'],[502,'null'],[500,'not json'],[200,'[]']]){
  const app=createGithubApp({fetch:reply(status,text)});
  await assert.rejects(app.status(),e=>/unavailable/.test(e.message)&&e.status===status);
 }
});

test('client surfaces server error text, falls back for non-string errors, and returns valid data',async()=>{
 const json=(status,data)=>async()=>new Response(JSON.stringify(data),{status});
 await assert.rejects(createGithubApp({fetch:json(403,{error:'Not allowed'})}).status(),e=>e.message==='Not allowed'&&e.status===403);
 await assert.rejects(createGithubApp({fetch:json(500,{error:{x:1}})}).status(),e=>e.message==='Could not reach GitHub.'&&e.status===500);
 assert.deepEqual(await createGithubApp({fetch:json(200,{signedIn:false})}).status(),{signedIn:false});
});
