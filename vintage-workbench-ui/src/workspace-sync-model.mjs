import {createProject,parseProject,serializeProject,validWorkspacePath,workspaceFiles} from './project-state.js';

export const WORKSPACE_META='attic-workspace.json';
const RESERVED=new Set([WORKSPACE_META,'__proto__','constructor','prototype','node_modules','vendor','dist','build']);
const MAX_FILES=24, MAX_FILE_BYTES=32768, MAX_TOTAL=65536;
const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const order=(a,b)=>a<b?-1:a>b?1:0;
const sort=map=>[...map.keys()].sort(order);
function parseMeta(text) {
 let meta;
 try{meta=JSON.parse(text);}catch{throw new Error('Invalid '+WORKSPACE_META+'.');}
 if(!meta||meta.version!==1||!discoverSyncPath(meta.entry)||meta.entry===WORKSPACE_META||typeof meta.name!=='string'||
    typeof meta.input!=='string'||typeof meta.machineId!=='string'||!Array.isArray(meta.paths)||meta.paths.length>MAX_FILES||
    !meta.paths.every(path=>path!==WORKSPACE_META&&discoverSyncPath(path))||
    new Set(meta.paths).size!==meta.paths.length||!meta.paths.includes(meta.entry))
  throw new Error('Invalid '+WORKSPACE_META+'.');
 ensurePortableCase(meta.paths);
 return meta;
}
export const safeFolderSegment=name=>typeof name==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(name)&&
  !RESERVED.has(name.toLowerCase())&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name);
export const syncPath=path=>validWorkspacePath(path)&&path.toLowerCase()!==WORKSPACE_META&&path.split('/').slice(0,-1).every(safeFolderSegment);
export const safeSyncPath=path=>path===WORKSPACE_META||syncPath(path);
export const discoverSyncPath=path=>path===WORKSPACE_META||(syncPath(path)&&/\.(asm|s|inc|z80|bas|txt|md|cfg|json|c|h|lst|sym)$/i.test(path));

export function decodeWorkspaceText(bytes,path) {
 if(!(bytes instanceof Uint8Array)||bytes.byteLength>MAX_FILE_BYTES)throw new Error('File exceeds 32 KiB: '+path);
 let text;
 try{text=decoder.decode(bytes);}catch{throw new Error('Not valid UTF-8: '+path);}
 const source=text.replace(/\r\n/g,'\n');
 if(path!==WORKSPACE_META&&/[^\x20-\x7E\t\n]/.test(source))throw new Error('Not printable ASCII source: '+path);
 return {text,source};
}

/** @param {Map<string,string>} source */
export function importWorkspace(source, fallback) {
 const metaText=source.get(WORKSPACE_META);
 let machineId=fallback.machineId,name=fallback.name,input=fallback.input,entryPath=null;
 if(metaText!==undefined){
  ({machineId,name,input,entry:entryPath}=parseMeta(metaText));
 }
 const keys=sort(source).filter(syncPath);
 ensurePortableCase(keys);
 if(!keys.length||keys.length>MAX_FILES)throw new Error('Choose a workspace with 1–24 supported source files.');
 if(entryPath!==null&&!keys.includes(entryPath))throw new Error('Missing build entry: '+entryPath);
 entryPath ||= keys.find(path=>path.toLowerCase()===fallback.mainPath.toLowerCase())||
  keys.find(path=>/\.(asm|s|z80|bas)$/i.test(path));
 const files=keys.map((path,i)=>({id:'sync_'+(i+1),path,source:decodeWorkspaceText(encoder.encode(source.get(path)),path).source}));
 const entry=files.find(file=>file.path===entryPath);
 if(!entry)throw new Error('No assembly or BASIC build entry. Keep '+WORKSPACE_META+' with the source folder, or include a source entry file.');
 return parseProject(serializeProject({...createProject(machineId),version:2,name,input,source:entry.source,
  files,entryFileId:entry.id,activeFileId:entry.id}));
}

export function exportWorkspace(project,mainPath) {
 const files=workspaceFiles(project,mainPath);
 if(!files.every(file=>file.path!==WORKSPACE_META&&discoverSyncPath(file.path)))throw new Error('Rename the reserved or unsupported paths before syncing.');
 ensurePortableCase(files.map(file=>file.path));
 const entry=files.find(file=>file.id===(project.entryFileId||'main'));
 const destinations=new Map(files.map(file=>[file.path,file.source]));
 const paths=sort(destinations);
 destinations.set(WORKSPACE_META,JSON.stringify({version:1,machineId:project.machineId,name:project.name,input:project.input,
  entry:entry.path,paths},null,2)+'\n');
 return destinations;
}

function ensurePortableCase(paths){
 const casing=new Map();
 for(const path of paths){
  const parts=path.split('/');
  for(let n=1;n<=parts.length;n++){
   const part=parts.slice(0,n).join('/'), key=part.toLowerCase(), prior=casing.get(key);
   if(prior&&prior!==part)throw new Error('Case collision between '+prior+' and '+part+'.');
   casing.set(key,part);
  }
 }
}
export function validateReadMap(map) {
 ensurePortableCase(map.keys());
 if(map.size>MAX_FILES+1)throw new Error('Workspace sync supports up to 24 source files.');
 const paths=new Set();let bytes=0;
 for(const [path,text] of map){
  if(!safeSyncPath(path)||paths.has(path.toLowerCase()))throw new Error('Conflicting or unsafe path: '+path);
  paths.add(path.toLowerCase());
  const item=encoder.encode(text);
  decodeWorkspaceText(item,path);
  if(path!==WORKSPACE_META)bytes+=item.byteLength;
 }
 if(bytes>MAX_TOTAL)throw new Error('Workspace source exceeds 64 KiB.');
 return map;
}

export function managedRemovalCandidates(desired,existingMeta){
 if(existingMeta===undefined)return [];
 const meta=parseMeta(existingMeta);
 const retained=new Set([...desired.keys()].map(path=>path.toLowerCase()));
 return meta.paths.filter(path=>!retained.has(path.toLowerCase()));
}

/** Only explicitly reviewed paths named in the previous portable manifest can be removed. */
export function planWorkspaceWrite(desired,existing,{removeManaged=false}={}) {
 const caseLookup=new Map(sort(existing).map(path=>[path.toLowerCase(),path]));
 const added=sort(desired).sort((a,b)=>a===WORKSPACE_META?1:b===WORKSPACE_META?-1:order(a,b)).flatMap(path=>{
  const other=caseLookup.get(path.toLowerCase());
  if(other&&other!==path)throw new Error('Destination has a different spelling for '+path+'.');
  const old=existing.get(path),text=desired.get(path);
  if(old===text)return [];
  return [{path,action:old===undefined?'Add':'Replace',before:old,text}];
 });
 const removals=removeManaged?managedRemovalCandidates(desired,existing.get(WORKSPACE_META))
  .filter(path=>existing.has(path)).map(path=>({path,action:'Delete',before:existing.get(path),text:null})):[];
 const metaIndex=added.findIndex(item=>item.path===WORKSPACE_META);
 added.splice(metaIndex<0?added.length:metaIndex,0,...removals);
 return added;
}
