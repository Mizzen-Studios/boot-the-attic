import {WORKSPACE_META} from './workspace-sync-model.mjs';
import {githubTarget,createGithubWorkspace} from './workspace-github.mjs';
import {currentSourceControl,sourceControlChanges,stageSourceChange,planSourceCommit,checkoutSourceControl} from './workspace-source-control.mjs';
import {sourceLineDiff} from './source-line-diff.mjs';
import {projectContentIdentity} from './project-state.js';
const labelFor=path=>path===WORKSPACE_META?'Workspace Settings':path;
export function bindWorkspaceSourceControl({document:doc,snapshot,load,pauseInput}){
 const $=id=>doc.getElementById('scm'+id);
 let link=null,busy=false,pending=null,staged=new Map(),selected=null,last=null,workspace=null,lastDiff='';
 const setStatus=text=>{$('Status').textContent=text;};
 function work(){const state=snapshot();return currentSourceControl(state.project,state.mainPath);}
 const identity=()=>projectContentIdentity(snapshot().project);
 function changeRows(){return link&&workspace===snapshot().key?sourceControlChanges(pending?.files??link.remote.files,work(),staged):[];}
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
  for(const id of ['More','Connected','Groups'])$(id).hidden=!link;
  if(!link)setActions(false);
  const signature=JSON.stringify([busy,!!link,pending?.draft.sha,error,rows.map(({path,kind,staged})=>[path,kind,staged])]);
  $('Connect').disabled=busy||!!link;$('Disconnect').disabled=busy||!link||!!pending;
  $('Refresh').disabled=busy||!link||!!pending||foreign;
  $('Commit').disabled=busy||!link||!!pending||!staged.size||!!error||foreign;
  $('Push').disabled=busy||!pending||foreign;$('Drop').disabled=busy||!pending;
  $('StageAll').disabled=busy||!!pending||!rows.some(row=>!row.staged);
  $('UnstageAll').disabled=busy||!staged.size;
  $('Pull').disabled=busy||!link||!!pending||!!error||foreign||snapshot().dirty||(!link.allowCheckout&&(rows.length>0||snapshot().dirty));
  $('Outgoing').hidden=!pending;
  $('CommitRef').textContent=pending?'Commit '+pending.draft.sha.slice(0,7)+' ready to push.':'';
  for(const id of ['Repo','Branch','Folder','Token'])$(id).disabled=!!link||busy;
  $('Settings').hidden=!!link;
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
      const live=changeRows().find(x=>x.path===row.path&&x.staged===row.staged);if(!live||pending)return;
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
 $('Connect').addEventListener('click',()=>void task(async()=>{
  const key=snapshot().key,token=$('Token').value.trim();$('Token').value='';
  const target=githubTarget($('Repo').value.trim(),$('Branch').value.trim(),$('Folder').value.trim()),client=createGithubWorkspace(target,token);
  const remote=await client.read();
  if(snapshot().key!==key)throw new Error('Workspace changed while connecting.');
  workspace=key;link={target,client,remote,allowCheckout:true};staged.clear();setStatus('Connected. Review your changes, or open the GitHub copy.');
 }));
 $('Disconnect').addEventListener('click',()=>{if(busy||pending)return;link=null;staged.clear();selected=null;$('Review').hidden=true;setStatus('Disconnected. Local source is unchanged.');draw();});
 $('Refresh').addEventListener('click',()=>void task(async()=>{
  sameProject();
  const remote=await link.client.read();sameProject();
  // Merely fetching a newer head must never reinterpret incoming changes as
  // outgoing edits. Keep the attached baseline until the user pulls it.
  if(remote.commit!==link.remote.commit){setStatus('Remote has new commits. Use Pull when your working tree is clean.');return;}
  setStatus('GitHub branch is up to date.');
 }));
 $('Pull').addEventListener('click',()=>void task(async()=>{
  sameProject();
  if(pending||staged.size||snapshot().dirty||(!link.allowCheckout&&changeRows().length))throw new Error('Save or commit local work before opening the remote version.');
  const start=identity(),remote=await link.client.read();sameProject();if(start!==identity())throw new Error('Local source changed. Pull cancelled.');
  const state=snapshot(),project=checkoutSourceControl(remote.files,{...state.project,mainPath:state.mainPath});
  if(project.machineId!==state.project.machineId||project.name!==state.project.name){
   if(!link.allowCheckout)throw new Error('Remote metadata changed the project identity. Use File sync to review and open it.');
  }
  if(!await load(project,()=>identity()===start))throw new Error('Pull cancelled. Local source is unchanged.');
  workspace=snapshot().key;link.remote=remote;link.allowCheckout=false;setStatus('Opened GitHub '+remote.commit.slice(0,7)+'. Save to keep a local copy.');
 }));
 $('StageAll').addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if(busy||pending||!link)return;for(const row of changeRows().filter(row=>!row.staged))staged=stageSourceChange(staged,row,link.remote.files);draw();});
 $('UnstageAll').addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if(!busy&&!pending){staged.clear();draw();}});
 $('Commit').addEventListener('click',()=>void task(async()=>{
  sameProject();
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
  pending=null;link.remote={...link.remote,commit:sha,files};link.allowCheckout=false;
  setStatus('Pushed '+sha.slice(0,7)+' to '+link.target.branch+'.');
  // A failed post-push refresh must not report the successful write as failed.
  try{const remote=await link.client.read();if(remote.commit===sha)link.remote=remote;else setStatus('Pushed '+sha.slice(0,7)+'. The branch advanced again; pull before writing.');}
  catch{link.remote=null;link=null;setStatus('Pushed '+sha.slice(0,7)+'. Reconnect to refresh the GitHub tree.');}
 }));
 $('Drop').addEventListener('click',()=>{if(busy||!pending)return;staged=pending.index;pending=null;setStatus('Unpushed commit dropped. Its changes are staged again.');draw();});
 doc.defaultView?.addEventListener?.('beforeunload',event=>{
  if(staged.size||pending){event.preventDefault();event.returnValue='';}
 });
 return {draw,changed:draw,open(){pauseInput();draw();}};
}
