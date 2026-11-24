import {WORKSPACE_META} from './workspace-sync-model.mjs';
import {githubTarget} from './workspace-github.mjs';
import {createGithubApp} from './workspace-github-app.mjs';
import {currentSourceControl,sourceControlChanges,stageSourceChange,planSourceCommit,checkoutSourceControl} from './workspace-source-control.mjs';
import {sourceLineDiff} from './source-line-diff.mjs';
import {projectContentIdentity} from './project-state.js';
const labelFor=path=>path===WORKSPACE_META?'Workspace Settings':path;
export function bindWorkspaceSourceControl({document:doc,snapshot,load,pauseInput,app=createGithubApp(),storage=()=>doc.defaultView?.localStorage}){
 const $=id=>doc.getElementById('scm'+id);
 let account=null,repoDefault=new Map(),installationNames=new Map(),createdRepo=null,lookup=false,awaitingGitHub=false;
 let link=null,busy=false,pending=null,staged=new Map(),selected=null,last=null,workspace=null,lastDiff='';
 const setStatus=text=>{$('Status').textContent=text;};
 function work(){const state=snapshot();return currentSourceControl(state.project,state.mainPath);}
 const identity=()=>projectContentIdentity(snapshot().project);
 const recordKey=()=>account?.login?'attic-github-link-v1:'+JSON.stringify([account.login,snapshot().key]):null;
 function remembered(){
  const key=recordKey();if(!key)return null;
  try{
   const data=JSON.parse(storage()?.getItem(key)??'null');
   if(!data||!/^\d{1,16}$/.test(data.installation))return null;
   const target=githubTarget(data.target.repo,data.target.branch,data.target.folder);
   return {installation:data.installation,target,head:/^[a-f0-9]{40}$/.test(data.head)?data.head:null};
  }catch{return null;}
 }
 function remember(target,head){
  const key=recordKey();if(!key)return;
  try{storage()?.setItem(key,JSON.stringify({installation:$('Installation').value,target,head}));}catch{/* private storage may be disabled */}
 }
 function sameTarget(a,b){return a?.repo===b.repo&&a?.branch===b.branch&&a?.folder===b.folder;}
 const writable=()=>link?.gate==='ready'&&workspace===snapshot().key;
 function changeRows(){return writable()?sourceControlChanges(pending?.files??link.remote.files,work(),staged):[];}
 function pullBlocked(foreign){
  return busy||!link||!!pending||foreign||snapshot().dirty||!!staged.size||
    (link.gate==='ready'&&!link.allowCheckout&&changeRows().length>0)||link.localDiverged;
 }

 function button(label,onClick){const b=doc.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',onClick);return b;}
 function span(text,cls){const s=doc.createElement('span');s.textContent=text;s.className=cls;return s;}
 function setActions(open){$('Actions').hidden=!open;$('More').setAttribute('aria-expanded',String(open));}
 function showDiff(row){
  selected=row?{path:row.path,staged:row.staged}:null;
  $('Review').hidden=!row;
  for(const id of ['StagedList','ChangesList'])for(const item of $(id).children)
   item.dataset.selected=String(!!row&&item.dataset.path===row.path&&item.dataset.staged===String(row.staged));
  const signature=row?JSON.stringify([row.path,row.staged,row.before,row.after]):'';
  if(!row||signature===lastDiff){lastDiff=signature;return;}lastDiff=signature;
  const diff=sourceLineDiff(row.before??'',row.after??'');
  $('DiffPath').textContent=(row.staged?'Staged · ':'Working tree · ')+labelFor(row.path);
  $('DiffSummary').textContent=diff.summary;
  const nodes=diff.text.split('\n').map(text=>{
   const line=doc.createElement('span');line.textContent=text+'\n';
   if(text.startsWith('+'))line.dataset.change='add';else if(text.startsWith('-'))line.dataset.change='delete';
   return line;
  });
  $('Diff').replaceChildren(...nodes);
 }
 const groupFor=staged=>staged?'Staged':'Changes';
 function rowFor(rows,{path,staged}){
  return rows.find(row=>row.path===path&&row.staged===staged)??rows.find(row=>row.path===path);
 }
 function restoreRowFocus(focus,rows){
  const split=focus.indexOf(':'),action=focus.slice(0,split),path=focus.slice(split+1);
  const wasStaged=action==='staged'||action==='unstage';
  const next=rowFor(rows,{path,staged:wasStaged}),group=groupFor(next?.staged??wasStaged);
  const heading=$(group+'Heading');
  if(!next||!$(group+'Group').open){heading.focus();return;}
  const item=[...$(group+'List').children].find(node=>node.dataset.path===path);
  if(!item){heading.focus();return;}
  const exact=[...item.children].find(node=>node.dataset.scmAction===focus&&!node.disabled);
  (exact??item.firstChild??heading).focus();
 }
 function draw(){
  if($('Panel').hidden)return;
  let rows=[],error=null;
  try{rows=changeRows();}catch(e){error=e.message;}
  const foreign=!!link&&workspace!==snapshot().key;
  $('ModelError').textContent=error||(foreign?'Source Control is attached to another workspace. Return to it, or disconnect.':'');
  $('Destination').textContent=link?link.target.repo+' · '+link.target.branch+' · '+link.target.folder:'Connect a GitHub workspace';
  $('Destination').title=$('Destination').textContent;
  $('More').hidden=!link;
  const blocked=!!link&&link.gate!=='ready';
  for(const id of ['Connected','Groups'])$(id).hidden=!link||blocked;
  $('Baseline').hidden=!blocked||foreign;
  $('BaselineStatus').textContent=link?.gate==='incoming'?
    'GitHub has incoming commits. Export your local copy if you need it, then open GitHub’s copy before staging.':
    'This GitHub folder already has files. Open its copy or explicitly compare your local workspace before staging.';
  $('Compare').hidden=link?.gate!=='compare';
  $('Compare').disabled=busy||foreign;
  $('OpenRemote').disabled=busy||foreign||!link||snapshot().dirty||!!pending||!!staged.size||!!link?.localDiverged;
  if(!link)setActions(false);
  const signature=JSON.stringify([busy,!!link,pending?.draft.sha,error,rows.map(({path,kind,staged})=>[path,kind,staged])]);
  $('Connect').disabled=busy||lookup||!!link||!account?.signedIn||!$('Repo').value||!$('Branch').value;$('Disconnect').disabled=busy||!link||!!pending;
  $('Refresh').disabled=busy||!link||!!pending||foreign;
  $('Commit').disabled=busy||!writable()||!!pending||!staged.size||!!error||foreign;
  $('Push').disabled=busy||!pending||foreign;$('Drop').disabled=busy||!pending;
  $('StageAll').disabled=busy||!!pending||!!link?.comparison||!rows.some(row=>!row.staged);
  $('StageAll').title=link?.comparison?'Comparison mode: review and stage files individually.':'Stage all changes';
  $('UnstageAll').disabled=busy||!staged.size;
  $('Pull').disabled=!!error||pullBlocked(foreign);
  $('Outgoing').hidden=!pending;
  $('CommitRef').textContent=pending?'Commit '+pending.draft.sha.slice(0,7)+' ready to push.':'';
  for(const id of ['Installation','Repo','Branch','Folder','Reload','SignOut'])$(id).disabled=!!link||busy||lookup;
  $('Settings').hidden=!!link;
  $('CreateRepoPanel').hidden=!account?.signedIn;
  $('CreateRepo').disabled=busy||lookup||!!link||!account?.signedIn;
  $('CreateRepoName').disabled=busy||lookup||!!link;
  $('CreateRepoOwner').textContent='Owner: '+(installationNames.get($('Installation').value)??account?.login??'');
  $('Empty').textContent=rows.length?'':link?'No source changes.':'Connect to compare files with a branch.';
  if(signature!==last){
   last=signature;const focus=doc.activeElement?.dataset?.scmAction;
   for(const [flag,id] of [[true,'Staged'],[false,'Changes']]){
    const selectedRows=rows.filter(row=>row.staged===flag);
    $(id+'Count').textContent=String(selectedRows.length);
    $(id+'List').replaceChildren(...selectedRows.map(row=>{
     const wrapper=doc.createElement('li');wrapper.className='scm-row';wrapper.dataset.kind=row.kind;wrapper.dataset.path=row.path;wrapper.dataset.staged=String(flag);
     const segments=labelFor(row.path).split('/'),name=segments.pop(),directory=segments.join('/');
     const open=button('',()=>showDiff(changeRows().find(x=>x.path===row.path&&x.staged===row.staged)));
     open.className='scm-file-open';
     open.append(span(name,'ide-explorer-basename'));
     if(directory)open.append(span(directory,'scm-file-directory'));
     open.dataset.scmAction=(flag?'staged:':'work:')+row.path;open.title=labelFor(row.path);
     const status=!flag&&row.kind==='A'?'U':row.kind;
     const description={U:'Untracked',A:'Added',M:'Modified',D:'Deleted'}[status];
     open.setAttribute('aria-label',labelFor(row.path)+', '+description.toLowerCase());
     const flip=button(flag?'−':'+',()=>{
      const live=changeRows().find(x=>x.path===row.path&&x.staged===row.staged);if(!live||busy||pending||!writable())return;
      staged=stageSourceChange(staged,live,link.remote.files);draw();
     });
     flip.disabled=busy||!!pending;flip.className='ide-explorer-icon-button ide-explorer-row-action';
     flip.title=(flag?'Unstage ':'Stage ')+labelFor(row.path);flip.setAttribute('aria-label',flip.title);
     flip.dataset.scmAction=(flag?'unstage:':'stage:')+row.path;
     const badge=span(status,'scm-file-status');badge.title=description;badge.setAttribute('aria-hidden','true');
     wrapper.append(open,flip,badge);return wrapper;
    }));
   }
   if(focus)restoreRowFocus(focus,rows);
  }
  if(selected)showDiff(rowFor(rows,selected));
 }
 async function task(run){
  if(busy)return;busy=true;draw();
  try{await run();}catch(e){setStatus(e.message||'Source Control failed.');}
  finally{busy=false;draw();}
 }
 function sameProject(){
  if(!link||workspace!==snapshot().key)throw new Error('The workspace changed. Reconnect before changing GitHub.');
 }
 $('More').addEventListener('click',()=>setActions($('Actions').hidden));
 doc.addEventListener('click',event=>{
  if(!$('Actions').hidden&&!$('Actions').contains(event.target)&&!$('More').contains(event.target))setActions(false);
 });
 $('Panel').addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!$('Actions').hidden){event.preventDefault();event.stopPropagation();setActions(false);$('More').focus();}
 });
 for(const id of ['Refresh','Pull','Disconnect'])$(id).addEventListener('click',()=>{setActions(false);if(id!=='Disconnect')$('More').focus();});
 const accountStatus=text=>{$('AccountStatus').textContent=text;};
 function options(id,items,preferred){
  const select=$(id);
  select.replaceChildren(...items.map(({value,label})=>{const option=doc.createElement('option');option.value=value;option.textContent=label;return option;}));
  select.value=items.some(item=>item.value===preferred)?preferred:items[0]?.value??'';
 }
 async function listBranches(preferred){
  const repo=$('Repo').value;options('Branch',[]);
  if(!repo)return;
  const {branches,limited}=await app.branches(repo);
  options('Branch',branches.map(value=>({value,label:value})),preferred||repoDefault.get(repo));
  if(limited)accountStatus('Showing the first 300 branches GitHub returned.');
  else if(!branches.length)accountStatus('That repository needs an initial commit before it can be connected.');
 }
 async function listRepos(preferredRepo,preferredBranch){
  const chosen=$('Installation').value;options('Repo',[]);options('Branch',[]);repoDefault=new Map();
  if(!chosen)return;
  const {repos,limited}=await app.repos(chosen);
  repoDefault=new Map(repos.map(repo=>[repo.name,repo.branch]));
  options('Repo',repos.map(repo=>({value:repo.name,label:repo.name+(repo.private?' · private':'')})),preferredRepo);
  if(!repos.length)accountStatus('No repositories are assigned to the app. Manage its GitHub installation, then refresh.');
  else if(limited)accountStatus('Showing the first 300 repositories GitHub returned.');
  await listBranches($('Repo').value===preferredRepo?preferredBranch:null);
 }
 async function accountTask(run){
  if(lookup||busy||link)return;lookup=true;draw();
  try{await run();}catch(e){
   accountStatus(e.message);
   if(e.status===401){account={configured:true,signedIn:false};$('Picker').hidden=true;$('SignIn').hidden=false;$('SignOut').hidden=true;}
  }finally{lookup=false;draw();}
 }
 function loadAccount(){
  return accountTask(async()=>{
   accountStatus('Checking GitHub…');
   const prior=[$('Installation').value,$('Repo').value,$('Branch').value];
   account=await app.status();
   $('SignIn').hidden=!account.configured||account.signedIn;
   $('SignOut').hidden=!account.signedIn;$('Install').hidden=!account.signedIn;$('Picker').hidden=true;
   const own=account.connectionOrigin;
   $('SetupOrigin').hidden=typeof own!=='string'||!/^https:\/\/[a-z0-9][a-z0-9.-]+$/.test(own);
   if(!$('SetupOrigin').hidden)$('SetupOrigin').href=own+'/room.html';
   if(!account.configured)return accountStatus('GitHub App setup is not enabled on this deployment.');
   if(!account.signedIn)return accountStatus('Sign in to GitHub, then come back here to choose a repository.');
   if(typeof account.installURL==='string'&&/^https:\/\/github\.com\/apps\/[a-z0-9-]+\/installations\/new$/.test(account.installURL))$('Install').href=account.installURL;
   accountStatus('Signed in as '+account.login+'.');
   const saved=remembered();
   const {installations}=await app.installations();
   installationNames=new Map(installations.map(({id,login})=>[id,login]));
   options('Installation',installations.map(item=>({value:item.id,label:item.login})),prior[0]||saved?.installation);
   if(!installations.length)return accountStatus('Install the GitHub App on an account or organization, then refresh.');
   const restoring=!prior[0]&&saved?.installation===$('Installation').value;
   if(restoring)$('Folder').value=saved.target.folder;
   $('Picker').hidden=false;await listRepos(createdRepo?.name||prior[1]||(restoring?saved.target.repo:''),createdRepo?.branch||prior[2]||(restoring?saved.target.branch:''));
  });
 }
 $('Reload').addEventListener('click',()=>void loadAccount());
 $('SignIn').addEventListener('click',()=>{awaitingGitHub=true;accountStatus('Finish sign-in on GitHub, then return here.');});
 $('Install').addEventListener('click',()=>{awaitingGitHub=true;});
 doc.defaultView?.addEventListener('focus',()=>{
  if(awaitingGitHub&&!$('Panel').hidden&&!link){awaitingGitHub=false;void loadAccount();}
 });
 $('SignOut').addEventListener('click',()=>void accountTask(async()=>{
  await app.logout();account=null;options('Installation',[]);options('Repo',[]);options('Branch',[]);
  $('Picker').hidden=true;$('SignOut').hidden=true;$('Install').hidden=true;$('SignIn').hidden=false;accountStatus('Signed out of GitHub here.');
 }));
 $('CreateRepo').addEventListener('click',()=>void accountTask(async()=>{
  if(!account?.signedIn)return;
  const name=$('CreateRepoName').value.trim();
  if(!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(name)||/\.git$/i.test(name))throw new Error('Enter a valid repository name.');
  const installation=$('Installation').value;
  accountStatus('Creating private repository…');
  createdRepo=await app.createRepo(name,installation);
  $('CreateRepoName').value='';
  let selected=false;
  if(installation){
   try{await listRepos(createdRepo.name,createdRepo.branch);selected=$('Repo').value===createdRepo.name;}catch{/* Creation already succeeded. */}
  }
  if(selected){$('CreateRepoPanel').open=false;accountStatus('Created '+createdRepo.name+'. Connect the workspace when ready. No files were uploaded.');}
  else accountStatus('Created '+createdRepo.name+'. Add it under Install or manage GitHub App, then refresh. No files were uploaded.');
 }));
 $('Installation').addEventListener('change',()=>void accountTask(()=>listRepos()));
 $('Repo').addEventListener('change',()=>void accountTask(()=>listBranches()));
 $('Connect').addEventListener('click',()=>void task(async()=>{
  const key=snapshot().key;
  if(!account?.signedIn)throw new Error('Sign in to GitHub first.');
  const target=githubTarget($('Repo').value,$('Branch').value,$('Folder').value.trim()),client=app.workspace(target);
  const remote=await client.read();
  if(snapshot().key!==key)throw new Error('Workspace changed while connecting.');
  const saved=remembered(),acceptedHead=sameTarget(saved?.target,target)?saved.head:null;
  const sameFiles=sourceControlChanges(remote.files,work()).length===0;
  const gate=sameFiles?'ready':acceptedHead&&acceptedHead!==remote.commit?'incoming':remote.files.size?'compare':'ready';
  workspace=key;link={target,client,remote,gate,comparison:false,allowCheckout:gate!=='ready'||!remote.files.size,localDiverged:false};
  staged.clear();
  if(gate==='ready')remember(target,remote.commit);
  setStatus('Connected to GitHub '+remote.commit.slice(0,7)+'.');
 }));
 $('Disconnect').addEventListener('click',()=>{if(busy||pending)return;link=null;staged.clear();selected=null;$('Review').hidden=true;setStatus('Disconnected. Local source is unchanged.');draw();});
 $('Refresh').addEventListener('click',()=>void task(async()=>{
  sameProject();
  const remote=await link.client.read();sameProject();
  // Merely fetching a newer head must never reinterpret incoming changes as
  // outgoing edits. Keep the attached baseline until the user pulls it.
  if(remote.commit!==link.remote.commit){
   if(writable())link.localDiverged=changeRows().length>0;
   link.gate='incoming';
   setStatus(link.localDiverged?'GitHub and the browser both changed. Export or save a separate copy, then reconcile before replacing your local work.':'Remote has new commits. Use Open GitHub Copy before staging.');
   return;
  }
  setStatus('GitHub branch is up to date.');
 }));
 $('Compare').addEventListener('click',()=>{
  if(busy||workspace!==snapshot().key||link?.gate!=='compare')return;
  link.gate='ready';link.allowCheckout=false;link.comparison=true;
  remember(link.target,link.remote.commit);
  setStatus('Comparing this workspace to GitHub. Review and stage files individually.');draw();
 });
 $('OpenRemote').addEventListener('click',()=>{if(!pullBlocked(workspace!==snapshot().key))$('Pull').click();});
 $('Pull').addEventListener('click',()=>void task(async()=>{
  sameProject();
  if(pending||staged.size||snapshot().dirty||link.localDiverged||(!link.allowCheckout&&changeRows().length))throw new Error('Save a separate local copy or resolve the incoming changes before opening GitHub.');
  const start=identity(),remote=await link.client.read();sameProject();if(start!==identity())throw new Error('Local source changed. Pull cancelled.');
  const state=snapshot(),project=checkoutSourceControl(remote.files,{...state.project,mainPath:state.mainPath});
  if(project.machineId!==state.project.machineId||project.name!==state.project.name){
   if(!link.allowCheckout)throw new Error('Remote metadata changed the project identity. Create a separate workspace before opening the GitHub copy.');
  }
  if(!await load(project,()=>identity()===start))throw new Error('Pull cancelled. Local source is unchanged.');
  workspace=snapshot().key;link.remote=remote;link.gate='ready';link.allowCheckout=false;link.comparison=false;remember(link.target,remote.commit);setStatus('Opened GitHub '+remote.commit.slice(0,7)+'. Save to keep a local copy.');
 }));
 $('StageAll').addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if(busy||pending||!writable()||link.comparison)return;for(const row of changeRows().filter(row=>!row.staged))staged=stageSourceChange(staged,row,link.remote.files);draw();});
 $('UnstageAll').addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if(!busy&&!pending){staged.clear();draw();}});
 $('Commit').addEventListener('click',()=>void task(async()=>{
  sameProject();
  if(!writable())throw new Error('Resolve incoming changes or explicitly compare this workspace before committing.');
  const start=identity(),base=link.remote,{changes,files}=planSourceCommit(base.files,staged),message=$('Message').value;
  if(start!==identity())return;
  const draft=await link.client.commit(base,changes,message);
  pending={draft,files,index:new Map(staged)};staged.clear();$('Message').value='';link.allowCheckout=false;
  setStatus('Commit prepared. The branch will not change until you choose Push.');
 }));
 $('Push').addEventListener('click',()=>void task(async()=>{
  sameProject();
  if(!pending)return;
  const {draft,files}=pending,sha=await link.client.publish(draft);
  pending=null;link.remote={...link.remote,commit:sha,files};link.allowCheckout=false;remember(link.target,sha);
  setStatus('Pushed '+sha.slice(0,7)+' to '+link.target.branch+'.');
  // A failed post-push refresh must not report the successful write as failed.
  try{const remote=await link.client.read();if(remote.commit===sha)link.remote=remote;else{link.localDiverged=changeRows().length>0;link.gate='incoming';setStatus('Pushed '+sha.slice(0,7)+'. The branch advanced again; resolve incoming changes before staging.');}}
  catch{link.remote=null;link=null;setStatus('Pushed '+sha.slice(0,7)+'. Reconnect to refresh the GitHub tree.');}
 }));
 $('Drop').addEventListener('click',()=>{if(busy||!pending)return;staged=pending.index;pending=null;setStatus('Unpushed commit dropped. Its changes are staged again.');draw();});
 doc.defaultView?.addEventListener?.('beforeunload',event=>{
  if(staged.size||pending){event.preventDefault();event.returnValue='';}
 });
 return {draw,changed:draw,open(){pauseInput();draw();if(!account&&!link)void loadAccount();}};
}
