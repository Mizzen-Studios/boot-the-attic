import {safeFolderSegment,discoverSyncPath,decodeWorkspaceText,validateReadMap,managedRemovalCandidates,WORKSPACE_META} from './workspace-sync-model.mjs';

const api='https://api.github.com';
const sha=value=>typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const cleanRef=branch=>typeof branch==='string'&&branch.length<=100&&branch.split('/').every(name=>name&&/^[a-z0-9][a-z0-9_.-]*$/i.test(name)&&!name.includes('..')&&!name.endsWith('.')&&!name.endsWith('.lock'));

export function githubTarget(repo,branch,folder){
 const match=/^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9_.-]{1,100})$/.exec(repo);
 if(!match||['.','..'].includes(match[2]))throw new Error('Enter the repository as owner/name.');
 if(!cleanRef(branch))throw new Error('Enter the name of an existing branch.');
 if(!folder||folder.length>90||!folder.split('/').every(safeFolderSegment))throw new Error('Choose a dedicated repository subfolder.');
 return {repo,branch,folder};
}

export function createGithubWorkspace(target,token,{fetch:send=fetch}={}){
 if(token&&!/^(github_pat_|ghu_)[A-Za-z0-9_]{20,250}$/.test(token))throw new Error('Invalid GitHub credential.');
 const {repo,branch,folder}=githubTarget(target.repo,target.branch,target.folder);
 const base=api+'/repos/'+repo.split('/').map(encodeURIComponent).join('/');
 const ref=branch.split('/').map(encodeURIComponent).join('/'), drafts=new WeakSet();
 async function request(path,{method='GET',body}={}){
  const res=await send(base+path,{method,redirect:'error',credentials:'omit',cache:'no-store',headers:{
   Accept:'application/vnd.github+json',
   ...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),
  },...(body?{body:JSON.stringify(body)}:{})});
  if(!res.ok)throw new Error('GitHub HTTP '+res.status+(res.status===401||res.status===403?' · Check the app installation and repository Contents permissions.':'.'));
  const json=await res.text();
  if(json.length>6_000_000)throw new Error('GitHub folder is too large; choose a smaller source folder.');
  try{return JSON.parse(json);}catch{throw new Error('GitHub returned unreadable data.');}
 }
 async function head(){
  const data=await request('/git/ref/heads/'+ref);
  if(data?.ref!=='refs/heads/'+branch||!sha(data?.object?.sha)||data.object.type!=='commit')throw new Error('GitHub did not return that branch head.');
  return data.object.sha;
 }
 async function tree(treeSha,recursive=false){
  const data=await request('/git/trees/'+treeSha+(recursive?'?recursive=1':''));
  if(!Array.isArray(data?.tree)||data.truncated)throw new Error('GitHub tree was truncated; use a smaller workspace folder.');
  return data.tree;
 }
 async function read(){
  const commit=await head(), detail=await request('/git/commits/'+commit), root=detail?.tree?.sha;
  if(!sha(root))throw new Error('GitHub did not return the commit tree.');
  let sub=root;
  for(const part of folder.split('/')){
   const entries=await tree(sub), found=entries.find(row=>row.path?.toLowerCase()===part.toLowerCase());
   if(!found){sub=null;break;}
   if(found.path!==part||found.type!=='tree'||!sha(found.sha))throw new Error('Requested GitHub folder collides with an existing path.');
   sub=found.sha;
  }
  const entries=sub?await tree(sub,true):[];
  const rows=entries.filter(row=>discoverSyncPath(row.path));
  if(rows.length>25)throw new Error('Choose a GitHub source folder with no more than 24 files.');
  const actual=new Map();
  for(const row of rows){
   if(row.type==='tree')continue;
   if(row.type!=='blob'||!['100644','100755'].includes(row.mode)||!sha(row.sha)||!Number.isInteger(row.size)||row.size<0||row.size>32768)
    throw new Error('GitHub path is not a normal source file: '+row.path);
   const blob=await request('/git/blobs/'+row.sha);
   if(blob?.encoding!=='base64'||blob.sha!==row.sha||typeof blob.content!=='string'||blob.content.length>50000)throw new Error('Invalid GitHub file: '+row.path);
   let bytes;
   try{bytes=Uint8Array.from(atob(blob.content.replace(/\n/g,'')),c=>c.charCodeAt(0));}catch{throw new Error('Invalid GitHub file encoding.');}
   if(bytes.byteLength!==row.size)throw new Error('GitHub file length mismatch.');
   actual.set(row.path,decodeWorkspaceText(bytes,row.path).text);
  }
  return {commit,root,entries,files:validateReadMap(actual)};
 }
 async function commit(snapshot,changes,message="Sync Boot the Attic workspace"){
  if(!token)throw new Error('GitHub Contents write access is required.');
  if(typeof message!=='string'||!message.trim()||message.length>500||/[^\x20-\x7e\n]/.test(message))throw new Error('Enter a commit message up to 500 printable characters.');
  if(!sha(snapshot.root)||!sha(snapshot.commit)||!changes.length||changes.length>49)throw new Error('Review a fresh GitHub sync plan.');
  if(await head()!==snapshot.commit)throw new Error('GitHub branch changed since review. Nothing was pushed.');
  const treePaths=new Map(snapshot.entries.map(row=>[row.path.toLowerCase(),row]));
  const manifest=changes.find(row=>row.path===WORKSPACE_META);
  const removed=new Set(manifest&&typeof manifest.text==='string'?managedRemovalCandidates(
   new Map(JSON.parse(manifest.text).paths.map(path=>[path,''])),snapshot.files.get(WORKSPACE_META)) : []);
  for(const item of changes){
   if(!discoverSyncPath(item.path)||item.before!==snapshot.files.get(item.path)||
      (item.action==='Delete'?item.before===undefined||!removed.has(item.path):typeof item.text!=='string'))throw new Error('Invalid GitHub sync plan.');
   const names=item.path.split('/');
   for(let i=1;i<=names.length;i++){
    const path=names.slice(0,i).join('/'),old=treePaths.get(path.toLowerCase());
    if(old&&(old.path!==path||(i<names.length?old.type!=='tree':old.type!=='blob'||!['100644','100755'].includes(old.mode))))
     throw new Error('GitHub path collision: '+path);
   }
  }
  const entries=changes.map(({path,text,action})=>({path:folder+'/'+path,mode:treePaths.get(path.toLowerCase())?.mode||'100644',
   type:'blob',...(action==='Delete'?{sha:null}:{content:text})}));
  const nextTree=await request('/git/trees',{method:'POST',body:{base_tree:snapshot.root,tree:entries}});
  if(!sha(nextTree?.sha))throw new Error('GitHub did not return a new tree.');
  const nextCommit=await request('/git/commits',{method:'POST',body:{message:message.trim(),tree:nextTree.sha,parents:[snapshot.commit]}});
  if(!sha(nextCommit?.sha))throw new Error('GitHub did not return a new commit.');
  const draft=Object.freeze({parent:snapshot.commit,sha:nextCommit.sha});drafts.add(draft);return draft;
 }
 async function publishVerified(draft){
  if(!token||!sha(draft?.parent)||!sha(draft?.sha))throw new Error('No valid commit is ready to push.');
  if(await head()!==draft.parent)throw new Error('GitHub branch changed. The reviewed changes were not pushed.');
  const result=await request('/git/refs/heads/'+ref,{method:'PATCH',body:{sha:draft.sha,force:false}});
  if(result?.object?.sha!==draft.sha)throw new Error('GitHub did not confirm the new branch head. Refresh before retrying.');
  return draft.sha;
 }
 async function publish(draft){
  if(!drafts.has(draft))throw new Error('No valid commit is ready to push.');
  const result=await publishVerified(draft);drafts.delete(draft);return result;
 }
 async function push(snapshot,changes){return publish(await commit(snapshot,changes));}
 return {read,push,commit,publish,publishVerified};
}
