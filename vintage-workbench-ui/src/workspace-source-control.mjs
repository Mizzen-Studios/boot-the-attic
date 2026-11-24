import {exportWorkspace,importWorkspace,planWorkspaceWrite,managedRemovalCandidates,validateReadMap,WORKSPACE_META} from './workspace-sync-model.mjs';

const sameText=(a,b)=>a===b||(typeof a==='string'&&typeof b==='string'&&a.replaceAll('\r\n','\n')===b.replaceAll('\r\n','\n'));
const kind=(a,b)=>a===undefined?'A':b===undefined?'D':'M';
function managed(snapshot,local){
 const keep=JSON.parse(local.get(WORKSPACE_META));
 const attached=snapshot.get(WORKSPACE_META);
 // Use the same validated deletion boundary as desktop/manual GitHub sync.
 const names=attached===undefined?[]:managedRemovalCandidates(new Map(),attached);
 return {keep,names,oldEntry:attached===undefined?null:JSON.parse(attached).entry};
}
export function sourceControlChanges(base,local,staged=new Map()){
 const {names}=managed(base,local),allowed=new Set(names),rows=[];
 for(const path of new Set([...local.keys(),...staged.keys(),...names])){
  if(path===WORKSPACE_META)continue;
  const before=base.get(path),index=staged.has(path)?staged.get(path):before;
  const after=local.has(path)?local.get(path):allowed.has(path)||staged.has(path)?undefined:before;
  if(staged.has(path)&&!sameText(before,index))rows.push({path,before,after:index,kind:kind(before,index),staged:true});
  if(!sameText(index,after))rows.push({path,before:index,after,kind:kind(index,after),staged:false});
 }
 return rows.sort((a,b)=>Number(b.staged)-Number(a.staged)||a.path.localeCompare(b.path));
}
export function stageSourceChange(staged,row,base){
 const next=new Map(staged);
 if(row.staged||sameText(base.get(row.path),row.after))next.delete(row.path);
 else next.set(row.path,row.after);
 return next;
}
export function planSourceCommit(base,local,staged){
 if(!staged.size)throw new Error('Stage at least one change first.');
 const {keep,names,oldEntry}=managed(base,local);
 const tracked=new Set(names),result=new Map(base);
 for(const [path,text] of staged){
  if(text===undefined){
   if(!tracked.has(path))throw new Error('Cannot delete a file the workspace does not manage: '+path);
   tracked.delete(path);result.delete(path);
  }else{
   tracked.add(path);result.set(path,text);
  }
 }
 // Preserve unchanged files already shared with this workspace; do not
 // silently enroll unrelated remote files or not-yet-staged local content.
 for(const path of keep.paths)if(result.has(path)&&sameText(result.get(path),local.get(path)))tracked.add(path);
 const entry=[keep.entry,oldEntry].find(path=>path&&tracked.has(path)&&result.has(path));
 if(!entry)throw new Error('Stage or keep a build entry before committing.');
 const meta={...keep,entry,paths:[...tracked].filter(path=>result.has(path)).sort()};
 result.set(WORKSPACE_META,JSON.stringify(meta,null,2)+'\n');
 validateReadMap(result);
 const changes=planWorkspaceWrite(result,base,{removeManaged:true});
 if(!changes.length)throw new Error('Nothing to commit.');
 return {changes,files:result};
}
export function checkoutSourceControl(files,fallback){
 const meta=files.get(WORKSPACE_META);
 if(meta===undefined)return importWorkspace(files,fallback);
 const names=managedRemovalCandidates(new Map(),meta);
 const snapshot=new Map([[WORKSPACE_META,meta]]);
 for(const path of names){
  if(!files.has(path))throw new Error('GitHub workspace is missing '+path+'.');
  snapshot.set(path,files.get(path));
 }
 return importWorkspace(snapshot,fallback);
}
export function currentSourceControl(project,mainPath){return exportWorkspace(project,mainPath);}
