import {GAME_LIBRARY} from './game-library-catalog.mjs';
import {parseProject} from './project-state.js';

export function libraryItem(id){const item=GAME_LIBRARY.find(x=>x.id===id);if(!item)throw Error('Unknown library item.');return item;}
export function searchLibrary({query='',machineId='all',kind='all',origin='all'}={}){
  const words=String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return GAME_LIBRARY.filter(item=>(machineId==='all'||machineId===item.machineId)&&(kind==='all'||kind===item.kind)&&(origin==='all'||(origin==='original')===(item.rightsStatus==='project-original'))&&words.every(word=>[item.title,item.machine,item.language,item.description,item.author].join(' ').toLowerCase().includes(word)));
}
export function uniqueLibraryName(title,names=[]){const base=String(title).trim().slice(0,60)+' - My copy',used=new Set(names);if(!used.has(base))return base;for(let n=2;n<10000;n++){const name=base+' '+n;if(!used.has(name))return name;}throw Error('No free copy name is available.');}
export async function verifyLibrarySource(id,source,crypto=globalThis.crypto){
  const item=libraryItem(id);if(typeof source!=='string'||source.length>32768||!/^[\x09\x0A\x20-\x7E]*$/.test(source))throw Error('Library source must be ASCII text no larger than 32 KiB.');
  if(!crypto?.subtle)throw Error('Source verification is unavailable. Nothing was opened.');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source))),x=>x.toString(16).padStart(2,'0')).join('');
  if(hash!==item.sourceSha256)throw Error('Library source does not match its pinned revision. Nothing was opened.');return source;
}
export function createLibraryProject(id,source,{names=[]}={}){
  const item=libraryItem(id);if(!item.licenseText||!item.exportScope)throw Error('This item has no complete export licence and scope.');
  const readme=[item.title,item.machine,item.description,'',`Origin: ${item.origin}`,`Author: ${item.author}`,`Upstream: ${item.upstreamURL||'Original project source'}`,`Upstream revision: ${item.upstreamRevision||'Not applicable'}`,`Catalog revision: ${item.revision}`,`Exact source SHA-256: ${item.sourceSha256}`,`Source licence: ${item.sourceLicense}`,`Assets: ${item.assetLicense}`,'',`Controls: ${item.controls}`,`Build: ${item.recipe}`,`Limits: ${item.limits}`,`Verification: ${item.verification}`,'',`One change: ${item.change.explanation}`,`From: ${item.change.fromText}`,`To: ${item.change.toText}`,'','Build & run compiles main.asm. Editing source does not change a previously running program.','Save or export your copy explicitly. The pinned library source stays unchanged.','Keep the item-specific licence and scope with redistributed copies. Later user additions are not automatically relicensed.','No physical-device acceptance or general emulator compatibility is claimed.'].join('\n');
  return parseProject(JSON.stringify({format:'second-life-project',version:2,machineId:item.machineId,source,input:'A',name:uniqueLibraryName(item.title,names),savedAt:null,entryFileId:'main',activeFileId:'main',files:[{id:'main',path:'main.asm',source},{id:'license',path:'LICENSE.txt',source:item.licenseText},{id:'scope',path:'LICENSING.md',source:item.exportScope},{id:'readme',path:'README.txt',source:readme}]}));
}
