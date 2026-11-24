import {exportWorkspace,importWorkspace,planWorkspaceWrite,managedRemovalCandidates,validateReadMap,WORKSPACE_META} from './workspace-sync-model.mjs';

const sameText=(a,b)=>a===b||(typeof a==='string'&&typeof b==='string'&&a.replaceAll('\r\n','\n')===b.replaceAll('\r\n','\n'));
const kind=(a,b)=>a===undefined?'A':b===undefined?'D':'M';
function settingsOf(manifest){
 if(manifest===undefined)return undefined;
 const {version,machineId,name,input,entry}=JSON.parse(manifest);
 return JSON.stringify({version,machineId,name,input,entry},null,2)+'\n';
}
function managedNames(base){
 return managedRemovalCandidates(new Map(),base.get(WORKSPACE_META));
}
function appendRows(rows,path,before,index,after,isStaged){
 if(isStaged&&!sameText(before,index))rows.push({path,before,after:index,kind:kind(before,index),staged:true});
 if(!sameText(index,after))rows.push({path,before:index,after,kind:kind(index,after),staged:false});
}
export function sourceControlChanges(base,local,staged=new Map()){
 const names=managedNames(base),allowed=new Set(names),rows=[];
 const settings=settingsOf(base.get(WORKSPACE_META)),localSettings=settingsOf(local.get(WORKSPACE_META));
 appendRows(rows,WORKSPACE_META,settings,staged.get(WORKSPACE_META)??settings,localSettings,staged.has(WORKSPACE_META));
 for(const path of new Set([...local.keys(),...staged.keys(),...names])){
  if(path===WORKSPACE_META)continue;
  const before=base.get(path),index=staged.has(path)?staged.get(path):before;
  const after=local.has(path)?local.get(path):allowed.has(path)||staged.has(path)?undefined:before;
  appendRows(rows,path,before,index,after,staged.has(path));
 }
 return rows.sort((a,b)=>Number(b.staged)-Number(a.staged)||a.path.localeCompare(b.path));
}
export function stageSourceChange(staged,row,base){
 const next=new Map(staged);
 const original=base.get(row.path),before=row.path===WORKSPACE_META?settingsOf(original):original;
 if(row.staged||sameText(before,row.after))next.delete(row.path);
 else next.set(row.path,row.after);
 return next;
}
export function planSourceCommit(base,staged){
 if(!staged.size)throw new Error('Stage at least one change first.');
 const original=base.get(WORKSPACE_META),names=managedNames(base);
 const tracked=new Set(names),result=new Map(base);
 for(const [path,text] of staged){
  if(path===WORKSPACE_META)continue;
  if(text===undefined){
   if(!tracked.has(path))throw new Error('Cannot delete a file the workspace does not manage: '+path);
   tracked.delete(path);result.delete(path);
  }else{
   tracked.add(path);result.set(path,text);
  }
 }
 const settings=staged.get(WORKSPACE_META)??settingsOf(original);
 if(!settings)throw new Error('Stage Workspace Settings and its build entry before the first commit.');
 const meta=JSON.parse(settings);
 // The explicitly staged entry can adopt an existing remote file. No other
 // unmanaged files or working-tree settings can leak into the index.
 if(!result.has(meta.entry))throw new Error('Stage the build entry file, or stage Workspace Settings with an entry that will exist after this commit.');
 if(staged.has(WORKSPACE_META))tracked.add(meta.entry);
 if(!tracked.has(meta.entry))throw new Error('Stage Workspace Settings with a managed build entry.');
 const paths=[...tracked].sort();
 const previous=JSON.parse(original??'null');
 if(!previous||settings!==settingsOf(original)||JSON.stringify(paths)!==JSON.stringify([...names].sort()))
  result.set(WORKSPACE_META,JSON.stringify({...meta,paths},null,2)+'\n');
 // Validate the derived manifest with the same parser used for checkout.
 managedNames(result);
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
