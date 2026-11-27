import {discoverSyncPath,safeFolderSegment,safeSyncPath,decodeWorkspaceText,validateReadMap} from './workspace-sync-model.mjs';

function relative(path) {
 if(!safeSyncPath(path))throw new Error('Unsafe workspace path.');
 return path.split('/');
}
async function parentIn(folder,path,create=false){
 let current=folder;const names=relative(path),name=names.pop();
 for(const segment of names)current=await current.getDirectoryHandle(segment,{create});
 return {current,name};
}
async function fileIn(folder,path,create=false){
 const {current,name}=await parentIn(folder,path,create);
 return current.getFileHandle(name,{create});
}
async function readFile(handle,path){
 const file=await handle.getFile();
 if(file.size>32768)throw new Error('File exceeds 32 KiB: '+path);
 return decodeWorkspaceText(new Uint8Array(await file.arrayBuffer()),path).text;
}
async function readCurrent(folder,path){
 try{return await readFile(await fileIn(folder,path),path);}
 catch(error){if(error.name==='NotFoundError')return undefined;throw error;}
}

export async function readDesktopFolder(folder) {
 let visited=0;
 const values=new Map();
 async function visit(dir,prefix,depth){
  if(depth>12)throw new Error('Folder tree is too deep; select the source subfolder.');
  for await(const [name,handle] of dir.entries()){
   if(++visited>1800)throw new Error('Folder has too many entries; select the source subfolder.');
   const path=prefix+name;
   if(handle.kind==='directory'&&safeFolderSegment(name))await visit(handle,path+'/',depth+1);
   else if(handle.kind==='file'&&discoverSyncPath(path)){
    if(values.size>=25)throw new Error('Choose a source subfolder with no more than 24 files.');
    values.set(path,await readFile(handle,path));
   }
  }
 }
 await visit(folder,'',0);
 return validateReadMap(values);
}

export async function previewDesktopWrite(folder,paths){
 paths=[...paths];
 const map=new Map();
 for(const path of paths){const value=await readCurrent(folder,path);if(value!==undefined)map.set(path,value);}
 // Detect case aliases even on case-insensitive systems without walking unrelated files.
 for(const path of paths){
  const parts=relative(path);let dir=folder;
  for(let i=0;i<parts.length;i++){
   const part=parts[i];let nameFound;
   for await(const [name] of dir.entries()){if(name.toLowerCase()===part.toLowerCase()){nameFound=name;break;}}
   if(nameFound&&part!==nameFound)throw new Error('Destination already has a differently capitalized '+nameFound+'.');
   if(!nameFound||i===parts.length-1)break;
   dir=await dir.getDirectoryHandle(nameFound);
  }
 }
 return map;
}

export async function applyDesktopWrite(folder,changes){
 const baseline=await previewDesktopWrite(folder,changes.map(item=>item.path));
 for(const item of changes)if(baseline.get(item.path)!==item.before)
  throw new Error('Desktop file changed since review: '+item.path+'. Nothing was written.');
 let written=0;
 try{
  for(const item of changes){
   if(await readCurrent(folder,item.path)!==item.before)throw new Error('Desktop file changed: '+item.path+'.');
   if(item.action==='Delete'){
    if(item.before===undefined)throw new Error('Refusing to delete an unmanaged file.');
    const {current,name}=await parentIn(folder,item.path);
    await current.removeEntry(name,{recursive:false});written++;continue;
   }
   const handle=await fileIn(folder,item.path,true);
   const stream=await handle.createWritable({mode:'exclusive'});
   try{
    // A reviewed Add must still find a new (empty) file, or a file created after review is overwritten.
    if(await readFile(handle,item.path)!==(item.before??''))throw new Error('Desktop file changed: '+item.path+'.');
    await stream.write(item.text);await stream.close();written++;}
   catch(error){await stream.abort().catch(()=>{});throw error;}
  }
 }catch(error){throw new Error(written+' of '+changes.length+' files written. '+error.message);}
 return written;
}
