import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {createGithubWorkspace,githubTarget} from '../src/workspace-github.mjs';

const oauthCookie='__Host-attic-github-login', sessionCookie='__Host-attic-github';
const authURL='https://github.com/login/oauth', apiURL='https://api.github.com';
const endpoint='/api/github', room='/room.html';
const tokenPattern=/^ghu_[A-Za-z0-9_]{20,250}$/;
const oid=/^[a-f0-9]{40}$/;
const number=/^[1-9][0-9]{0,15}$/;
const maxBody=220000;
const secure='; Path=/; HttpOnly; Secure; SameSite=Lax';
const cookie=(name,value,age)=>name+'='+value+'; Max-Age='+age+secure;
const error=(message,status=400)=>Object.assign(new Error(message),{status});
function configuration(env){
 const {ATTIC_GITHUB_CLIENT_ID:id,ATTIC_GITHUB_CLIENT_SECRET:secret,ATTIC_GITHUB_APP_SLUG:slug,ATTIC_GITHUB_ORIGIN:origin,ATTIC_GITHUB_SESSION_KEY:key}=env;
 if(!/^Iv1\.[a-f0-9]+$|^Iv23[a-zA-Z0-9]+$/.test(id??'')||!secret||!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug??'')||
    !/^https:\/\/[a-z0-9][a-z0-9.-]+$/.test(origin??'')||!/^[a-fA-F0-9]{64}$/.test(key??''))return null;
 try{if(new URL(origin).origin!==origin)return null;}catch{return null;}
 return {id,secret,slug,origin,key:Buffer.from(key,'hex')};
}
function seal(value,key,kind){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from('boot-the-attic/github/v1/'+kind));
 return Buffer.concat([iv,cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]).toString('base64url');
}
function unseal(text,key,kind,now){
 if(!text||text.length>3800||!/^[a-zA-Z0-9_-]+$/.test(text))return null;
 try{
  const raw=Buffer.from(text,'base64url'),decipher=createDecipheriv('aes-256-gcm',key,raw.subarray(0,12));
  decipher.setAAD(Buffer.from('boot-the-attic/github/v1/'+kind));decipher.setAuthTag(raw.subarray(-16));
  const value=JSON.parse(Buffer.concat([decipher.update(raw.subarray(12,-16)),decipher.final()]));
  return Number.isFinite(value.exp)&&value.exp>now?value:null;
 }catch{return null;}
}
const parseCookies=value=>new Map(String(value??'').split(';').map(part=>{
 const split=part.indexOf('=');return [part.slice(0,split).trim(),part.slice(split+1)];
}));
function equal(a,b){return typeof a==='string'&&typeof b==='string'&&/^[A-Za-z0-9_-]{43}$/.test(b)&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));}
async function postBody(req){
 if(!String(req.headers['content-type']??'').toLowerCase().startsWith('application/json')||Number(req.headers['content-length']??0)>maxBody)throw error('Expected a bounded JSON request.');
 if(req.body!==undefined){
  const bytes=typeof req.body==='string'?req.body:JSON.stringify(req.body);
  if(typeof bytes!=='string'||Buffer.byteLength(bytes)>maxBody)throw error('Request is too large.',413);
  return JSON.parse(bytes);
 }
 const parts=[];let len=0;
 for await(const part of req){len+=part.length;if(len>maxBody)throw error('Request is too large.',413);parts.push(part);}
 return JSON.parse(Buffer.concat(parts));
}
function cleanTarget(value){
 if(!value||Array.isArray(value))throw error('Choose a repository, branch and dedicated source folder.');
 return githubTarget(value.repo,value.branch,value.folder);
}
function pack(snapshot){return {commit:snapshot.commit,root:snapshot.root,files:[...snapshot.files]};}
const encodePath=value=>value.split('/').map(encodeURIComponent).join('/');
const idPattern=/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;

export function createGithubHandler({env=process.env,send=fetch,clock=()=>Date.now()}={}){
 return async(req,res)=>{
  const now=clock();
  const json=(status,body)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(body));};
  const move=target=>{res.statusCode=303;res.setHeader('Location',target);res.end();};
  const configured=configuration(env);
  res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  try{
   const url=new URL(req.url,'https://local.invalid'),action=url.searchParams.get('action')??'status';
   const method=['logout','read','commit','publish','createRepo'].includes(action)?'POST':'GET';
   if(req.method!==method)return json(405,{error:'Method not allowed.'});
   if(!configured)return (action==='status'?json(200,{configured:false,signedIn:false}):json(503,{error:'GitHub App setup is not enabled on this deployment.'}));
   const {id,secret,slug,origin,key}=configured;
   if(req.headers.host!==new URL(origin).host)return (action==='status'?json(200,{configured:false,signedIn:false,connectionOrigin:origin}):json(421,{error:'Open the configured GitHub integration address.'}));
   if(method==='POST'&&(req.headers.origin!==origin||req.headers['x-attic-github']!=='1'))return json(403,{error:'This action must come from the IDE.'});
   if(method==='GET'&&!['start','callback'].includes(action)&&req.headers['x-attic-github']!=='1')return json(403,{error:'Open Source Control in the IDE.'});
   const cookieJar=parseCookies(req.headers.cookie),result=(name,value,age)=>res.setHeader('Set-Cookie',cookie(name,value,age));
   const session=unseal(cookieJar.get(sessionCookie),key,'session',now);
   const redirectURI=origin+endpoint+'?action=callback';
   const installURL='https://github.com/apps/'+slug+'/installations/new';
   async function github(path,token){
    const reply=await send(apiURL+path,{redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'User-Agent':'Boot-the-Attic','X-GitHub-Api-Version':'2026-03-10'}});
    if(!reply.ok)throw error(reply.status===401?'GitHub sign-in has expired. Sign in again.':reply.status===403?'GitHub denied access. Check the app installation and account permissions.':'GitHub request failed ('+reply.status+').',reply.status===401?401:502);
    const content=await reply.text();if(content.length>3000000)throw error('GitHub response exceeds the supported size.',502);
    return JSON.parse(content);
   }
   async function list(path,token,pick,limit=3){
    const result=[];
    for(let page=1;page<=limit;page++){
     const data=pick(await github(path+'?per_page=100&page='+page,token));
     if(!Array.isArray(data))throw error('GitHub returned an unexpected list.',502);
     result.push(...data);
     if(data.length<100)return {items:result,limited:false};
    }
    return {items:result,limited:true};
   }
   if(action==='status')return json(200,{configured:true,signedIn:!!session,login:session?.login,installURL});
   if(action==='start'){
    // PKCE/state are bound to this browser and the configured callback.
    const state=randomBytes(32).toString('base64url'),verifier=randomBytes(32).toString('base64url');
    result(oauthCookie,seal({state,verifier,exp:now+600000},key,'flow'),600);
    const dest=new URL(authURL+'/authorize');
    dest.search=new URLSearchParams({client_id:id,redirect_uri:redirectURI,state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
    return move(dest.href);
   }
   if(action==='callback'){
    const pending=unseal(cookieJar.get(oauthCookie),key,'flow',now);
    const code=url.searchParams.get('code');
    result(oauthCookie,'',0);
    if(!pending||!equal(pending.state,url.searchParams.get('state'))||!code||!/^[A-Za-z0-9_-]{1,256}$/.test(code))
     return move(room+'?github=cancelled');
    try{
     const reply=await send(authURL+'/access_token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:id,client_secret:secret,redirect_uri:redirectURI,code,code_verifier:pending.verifier})});
     if(!reply.ok)throw Error();
     const auth=await reply.json();
     if(!tokenPattern.test(auth.access_token??'')||!Number.isInteger(auth.expires_in)||auth.expires_in<60||auth.expires_in>28800)throw Error();
     const user=await github('/user',auth.access_token);
     if(!idPattern.test(user?.login??''))throw Error();
     const period=Math.min(auth.expires_in-30,28800);
     res.setHeader('Set-Cookie',[cookie(oauthCookie,'',0),cookie(sessionCookie,seal({token:auth.access_token,login:user.login,sid:randomBytes(16).toString('base64url'),exp:now+period*1000},key,'session'),period)]);
     return move(room+'?github=connected');
    }catch{return move(room+'?github=failed');}
   }
   if(action==='logout'){result(sessionCookie,'',0);return json(200,{ok:true});}
   if(!session||!tokenPattern.test(session.token))return json(401,{error:'Sign in to GitHub first.'});
   if(action==='installations'){
    const {items,limited}=await list('/user/installations',session.token,d=>d.installations);
    return json(200,{limited,installations:items.filter(i=>!i.suspended_at&&number.test(String(i.id))&&idPattern.test(i.account?.login??'')).map(i=>({id:String(i.id),login:i.account.login}))});
   }
   if(action==='repos'){
    const install=url.searchParams.get('installation');
    if(!number.test(install??''))throw error('Choose a GitHub account or organization.');
    const {items,limited}=await list('/user/installations/'+install+'/repositories',session.token,d=>d.repositories);
    return json(200,{limited,repos:items.filter(i=>!i.archived&&!i.disabled&&typeof i.full_name==='string').map(i=>({name:i.full_name,branch:i.default_branch,private:i.private===true}))});
   }
   if(action==='createRepo'){
    const body=await postBody(req),name=body?.name,installation=body?.installation;
    if(typeof name!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(name)||/\.git$/i.test(name))throw error('Use 1–100 letters, numbers, dots, hyphens or underscores for the repository name.');
    let owner=session.login,path='/user/repos';
    if(installation!==null&&installation!==undefined){
     if(typeof installation!=='string'||!number.test(installation))throw error('Choose a GitHub account or organization.');
     const {items}=await list('/user/installations',session.token,d=>d.installations);
     const item=items.find(i=>String(i.id)===installation&&!i.suspended_at);
     if(!item||!idPattern.test(item.account?.login??''))throw error('This GitHub installation is not available.',403);
     if(item.account.type==='Organization'){owner=item.account.login;path='/orgs/'+encodeURIComponent(owner)+'/repos';}
     else if(item.account.login.toLowerCase()!==owner.toLowerCase())throw error('Choose your own GitHub account or an authorized organization.',403);
    }
    const reply=await send(apiURL+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
     headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+session.token,'Content-Type':'application/json','User-Agent':'Boot-the-Attic','X-GitHub-Api-Version':'2026-03-10'},
     body:JSON.stringify({name,private:true,auto_init:true})});
    if(reply.status===401)throw error('GitHub sign-in has expired. Sign in again.',401);
    if(reply.status===403||reply.status===404)throw error('GitHub did not grant repository creation. Ask the app owner to enable Repository creation, or create the private repository on GitHub.',403);
    if(reply.status===422)throw error('GitHub did not accept the repository name. It may already be in use.',422);
    if(reply.status!==201)throw error('GitHub did not confirm creation. Check GitHub before trying again.',502);
    const created=await reply.json();
    const repo=owner+'/'+name;
    if(created.private!==true||typeof created.full_name!=='string'||created.full_name.toLowerCase()!==repo.toLowerCase())throw error('Check GitHub for the new repository before trying again.',502);
    return json(201,{name:created.full_name,branch:created.default_branch,private:true});
   }
   if(action==='branches'){
    const {repo}=githubTarget(url.searchParams.get('repo'),'main','attic');
    const {items,limited}=await list('/repos/'+encodePath(repo)+'/branches',session.token,d=>d);
    return json(200,{limited,branches:items.map(i=>i.name).filter(name=>{try{githubTarget(repo,name,'attic');return true;}catch{return false;}})});
   }
   if(!['read','commit','publish'].includes(action))return json(404,{error:'Unknown GitHub action.'});
   const body=await postBody(req);if(!body||typeof body!=='object')throw error('Invalid request.');
   const target=cleanTarget(body.target),client=createGithubWorkspace(target,session.token,{fetch:(url,opts)=>send(url,{...opts,signal:AbortSignal.timeout(8000)})});
   if(action==='read')return json(200,pack(await client.read()));
   if(action==='commit'){
    if(!oid.test(body.commit??'')||!Array.isArray(body.changes)||!body.changes.length||body.changes.length>49||new Set(body.changes.map(c=>c?.path)).size!==body.changes.length||body.changes.some(c=>!c||typeof c.path!=='string'||!['Add','Replace','Delete'].includes(c.action)))throw error('Review a fresh GitHub sync plan.');
    const base=await client.read();if(base.commit!==body.commit)throw error('GitHub branch changed since review. Nothing was pushed.',409);
    // Rebuild the expected old bytes from the server-observed branch, never from client metadata.
    const changes=body.changes.map(c=>({...c,before:base.files.get(c.path)}));
    const draft=await client.commit(base,changes,body.message);
    return json(200,{sha:draft.sha,proof:seal({target,sha:draft.sha,parent:draft.parent,sid:session.sid,exp:Math.min(session.exp,now+3600000)},key,'draft')});
   }
   const draft=unseal(body.proof,key,'draft',now);
   if(!draft||draft.sid!==session.sid||JSON.stringify(draft.target)!==JSON.stringify(target))throw error('This prepared commit expired. Stage and commit again.');
   return json(200,{sha:await client.publishVerified(draft)});
  }catch(e){
   // Never echo errors from fetch/token exchange (requests may contain credentials).
   const message=e?.status||e instanceof Error&&/^GitHub |^Enter |^Choose |^Review |^Invalid GitHub |^No valid |^[A-Za-z ]+exceeds /.test(e.message)?e.message:'Could not complete the GitHub action.';
   return json(e?.status??(e instanceof SyntaxError?400:502),{error:message});
  }
 };
}
