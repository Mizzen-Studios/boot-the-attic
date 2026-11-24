import {projectContentIdentity} from './project-state.js';
import {WORKSPACE_META,discoverSyncPath,decodeWorkspaceText,exportWorkspace,importWorkspace,planWorkspaceWrite,validateReadMap,managedRemovalCandidates} from './workspace-sync-model.mjs';
import {readDesktopFolder,previewDesktopWrite,applyDesktopWrite} from './workspace-local-folder.mjs';
import {githubTarget,createGithubWorkspace} from './workspace-github.mjs';

export function bindWorkspaceSync({document:doc,window:win,snapshot,load,pauseInput}) {
 const $=id=>doc.getElementById(id);
 const dialog=$('ideSyncDialog'), choose=$('ideSyncChooseFolder'), read=$('ideSyncReadFolder'),
       draft=$('ideSyncReview'), tokenInput=$('ideSyncGithubToken'), remove=$('ideSyncRemove');
 const api=typeof win.showDirectoryPicker==='function';
 let folder=null, review=null, busy=false;
 const buttons=['ChooseFolder','ReadFolder','WriteFolder','Pull','Push','Apply','CancelReview','Close'].map(id=>$('ideSync'+id));
 const status=text=>{$('ideSyncStatus').textContent=text;};
 const githubActive=()=>$('ideSyncGithub').open;
 function draw(){
  for(const btn of buttons)btn.disabled=busy;
  for(const id of ['Repo','Branch','Path','Token'])$('ideSyncGithub'+id).disabled=busy;
  remove.disabled=busy;
  choose.hidden=!api;read.hidden=!api;
  $('ideSyncWriteFolder').hidden=!api;
  $('ideSyncFallbackLabel').hidden=api;
  $('ideSyncFolderName').textContent=folder?folder.name:'No desktop folder open';
  read.disabled=busy||!folder;
  draft.hidden=!review;
  $('ideSyncApply').disabled=busy||!review;
 }
 function discard(){review=null;draw();}
 function secret(){const value=tokenInput.value.trim();tokenInput.value='';return value;}
 function close(){
  if(busy)return;
  discard();tokenInput.value='';dialog.close();$('ideSyncOpen').focus();
 }
 async function task(fn){
  if(busy)return;
  busy=true;draw();
  try{await fn();}catch(error){status(error.name==='AbortError'?'Cancelled.':error.message||'Workspace sync failed.');}
  finally{busy=false;draw();}
 }
 function current(){
  const value=snapshot();
  return {...value,identity:projectContentIdentity(value.project)};
 }
 function ensureUnchanged(identity){
  if(current().identity!==identity)throw new Error('The browser workspace changed. Review the sync again.');
 }
 function showReview({identity,lines,verb,title,apply}){
  review={identity,apply};
  $('ideSyncReviewTitle').textContent=title;
  $('ideSyncApply').textContent=verb;
  $('ideSyncReviewFiles').replaceChildren(...lines.map(line=>{
   const item=doc.createElement('li');
   if(typeof line==='string'){item.textContent=line;return item;}
   const meta=doc.createElement('details'), title=doc.createElement('summary');
   title.textContent=line.action+' '+line.path;meta.append(title);
   for(const [caption,value] of [['Before',line.before],['After',line.text]]){
    if(typeof value!=='string')continue;
    const label=doc.createElement('strong'), content=doc.createElement('pre');
    label.textContent=caption;content.textContent=value;meta.append(label,content);
   }
   item.append(meta);return item;
  }));
  draw();
 }
 function reviewRead(files,source,base){
  ensureUnchanged(base.identity);
  const project=importWorkspace(files,{...base.project,mainPath:base.mainPath});
  status('Read '+source+'. Nothing has been changed.');
  showReview({identity:base.identity,title:'Open '+project.name+'?',
   lines:project.files.map(file=>file.path),verb:'Open workspace',apply:async()=>{
    const applied=await load(project,()=>current().identity===base.identity && dialog.open);
    return applied?'Workspace opened.': 'Open cancelled. The current workspace is unchanged.';
   }});
 }
 function reviewWrite({base,changes,destination,apply,remote=false}){
  ensureUnchanged(base.identity);
  if(!changes.length){discard();status('Already up to date.');return;}
  status(remote?'Review these files before committing to GitHub. Files not listed are untouched.':
   'Review the writes. Files not listed are untouched.');
  showReview({identity:base.identity,title:destination,lines:changes,
    verb:remote?'Commit and push':'Write files',apply});
 }
 async function chooseFolder(mode){
  const result=await win.showDirectoryPicker({mode,id:'boot-the-attic-workspace'});
  folder=result;return result;
 }
 async function writeFolder(){
  discard();const base=current(),desired=exportWorkspace(base.project,base.mainPath);
  let target=folder;
  if(!target)target=await chooseFolder('readwrite');
  else if(typeof target.requestPermission==='function' && await target.requestPermission({mode:'readwrite'})!=='granted')
   throw new Error('Write permission was not granted for '+target.name+'.');
  const selected=await previewDesktopWrite(target,desired.keys());
  const extras=remove.checked?managedRemovalCandidates(desired,selected.get(WORKSPACE_META)):[];
  const map=extras.length?new Map([...selected,...await previewDesktopWrite(target,extras)]):selected;
  const changes=planWorkspaceWrite(desired,map,{removeManaged:remove.checked});
  reviewWrite({base,changes,destination:'Write to '+target.name,apply:async()=>{
   const total=await applyDesktopWrite(target,changes);
   return 'Wrote '+total+' file'+(total===1?'':'s')+' to '+target.name+'.';
  }});
 }
 function github(){
  const target=githubTarget($('ideSyncGithubRepo').value.trim(),$('ideSyncGithubBranch').value.trim(),$('ideSyncGithubPath').value.trim());
  return {target,access:secret()};
 }
 function readGithub(push){
  return task(async()=>{
   discard();const base=current(),{target,access}=github();
   if(push&&!access)throw new Error('Enter a Contents-write token before previewing a push.');
   const client=createGithubWorkspace(target,access);
   status('Reading GitHub…');
   const branch=await client.read();
   const destination=target.repo+' / '+target.branch+' / '+target.folder;
   if(!push){reviewRead(branch.files,destination,base);return;}
   const desired=exportWorkspace(base.project,base.mainPath);
   const changes=planWorkspaceWrite(desired,branch.files,{removeManaged:remove.checked});
   reviewWrite({base,changes,remote:true,destination,apply:async()=>{
    const commit=await client.push(branch,changes);
    return 'Pushed '+commit.slice(0,7)+' to '+target.repo+' on '+target.branch+'.';
   }});
  });
 }
 $('ideSyncOpen').addEventListener('click',()=>{
  pauseInput();discard();remove.checked=false;status('');draw();dialog.showModal();
 });
 $('ideSyncClose').addEventListener('click',close);
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 choose.addEventListener('click',()=>task(async()=>{
  discard();const base=current(),target=await chooseFolder('read');
  reviewRead(await readDesktopFolder(target),target.name,base);
 }));
 read.addEventListener('click',()=>task(async()=>{
  if(!folder)return;
  discard();const base=current(),target=folder;
  reviewRead(await readDesktopFolder(target),target.name,base);
 }));
 $('ideSyncFolderFallback').addEventListener('change',event=>task(async()=>{
  discard();const base=current(),input=event.target, files=Array.from(input.files||[]);
  input.value='';
  if(!files.length)return;
  if(files.length>1800)throw new Error('Select a smaller source subfolder.');
  const items=new Map();let label='';
  for(const file of files){
   const [root,...rest]=file.webkitRelativePath.split('/');
   label=root;const path=rest.join('/');
   if(!discoverSyncPath(path))continue;
   if(items.has(path)||items.size>=25||file.size>32768)throw new Error('Too many, duplicate or oversized source files.');
   items.set(path,decodeWorkspaceText(new Uint8Array(await file.arrayBuffer()),path).text);
  }
  reviewRead(validateReadMap(items),label,base);
 }));
 $('ideSyncWriteFolder').addEventListener('click',()=>task(writeFolder));
 $('ideSyncPull').addEventListener('click',()=>void readGithub(false));
 $('ideSyncPush').addEventListener('click',()=>void readGithub(true));
 for(const id of ['Repo','Branch','Path','Token'])
  $('ideSyncGithub'+id).addEventListener('input',()=>{if(githubActive()&&!busy)discard();});
 remove.addEventListener('change',()=>{discard();status('Review the writes again to use that setting.');});
 $('ideSyncCancelReview').addEventListener('click',()=>{discard();status('Review discarded.');});
 $('ideSyncApply').addEventListener('click',()=>task(async()=>{
  const item=review;if(!item)return;
  discard();ensureUnchanged(item.identity);status(await item.apply());
 }));
 draw();
}
