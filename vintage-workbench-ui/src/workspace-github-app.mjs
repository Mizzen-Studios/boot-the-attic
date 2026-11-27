// Same-origin transport; the GitHub credential is never readable by the IDE.
const endpoint='/api/github';
const oid=/^[a-f0-9]{40}$/;
export function createGithubApp({fetch:send=fetch}={}){
 async function request(action,{query={},body}={}){
  const reply=await send(endpoint+'?'+new URLSearchParams({action,...query}),{
   method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
   headers:{Accept:'application/json','X-Attic-GitHub':'1',...(body===undefined?{}:{'Content-Type':'application/json'})},
   ...(body===undefined?{}:{body:JSON.stringify(body)}),
  });
  let data;
  try{data=JSON.parse(await reply.text());}catch{data=null;}
  // Valid JSON that is not an object (e.g. null) would otherwise crash on `data.error`.
  if(data===null||typeof data!=='object'||Array.isArray(data))throw Object.assign(new Error('GitHub App service is unavailable on this preview.'),{status:reply.status});
  if(!reply.ok)throw Object.assign(new Error(typeof data.error==='string'&&data.error||'Could not reach GitHub.'),{status:reply.status});
  return data;
 }
 function workspace(target){
  const prepared=new WeakSet();
  async function read(){
   const {root,commit,files}=await request('read',{body:{target}});
   if(!oid.test(root)||!oid.test(commit)||!Array.isArray(files))throw new Error('GitHub returned an invalid workspace.');
   return {root,commit,files:new Map(files)};
  }
  async function commit(snapshot,changes,message){
   const {proof,sha}=await request('commit',{body:{target,commit:snapshot.commit,changes:changes.map(({path,action,text})=>({path,action,text})),message}});
   if(!oid.test(sha)||typeof proof!=='string')throw new Error('GitHub did not confirm the prepared commit.');
   const draft=Object.freeze({proof,sha});prepared.add(draft);return draft;
  }
  async function publish(draft){
   if(!prepared.has(draft))throw new Error('No valid commit is ready to push.');
   const {sha}=await request('publish',{body:{target,proof:draft.proof}});
   if(sha!==draft.sha)throw new Error('GitHub did not confirm this push.');
   prepared.delete(draft);return sha;
  }
  return {read,commit,publish};
 }
 return {createRepo:(name,installation)=>request('createRepo',{body:{name,installation:installation||null}}),status:()=>request('status'),installations:()=>request('installations'),repos:installation=>request('repos',{query:{installation}}),
  branches:repo=>request('branches',{query:{repo}}),logout:()=>request('logout',{body:{}}),workspace};
}
