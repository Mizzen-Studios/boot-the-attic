import {parseProject, serializeProject, projectContentIdentity} from './project-state.js';
import {createDocumentStorage,DocumentStorageError} from './document-storage.mjs';
export const PROJECT_STORAGE_KEY='second-life.project-disks.v1';
const slot=project=>JSON.stringify([project.machineId,project.name]);
const conflict=()=>new DocumentStorageError('CONFLICT','This saved project changed in another tab, or its name already belongs to a different saved project. Your edits are still open. Export a backup, save under a new name, or load the latest copy from Project disks before editing it.');
export function parseProjectDisks(raw){
  if(raw===null)return [];
  if(typeof raw!=='string'||raw.length>8*1024*1024)throw Error('The local disk box is invalid or too large. Existing browser data was kept.');
  const records=JSON.parse(raw);
  if(!Array.isArray(records)||records.length>40)throw Error('The local disk box is invalid. Export or recover existing browser data before replacing it.');
  const projects=records.map(record=>parseProject(serializeProject(record))),keys=projects.map(slot);
  if(new Set(keys).size!==keys.length)throw Error('The local disk box contains duplicate project names. Recover existing browser data before replacing it.');
  return projects;
}
/** Authoritative async reads, atomic saves and explicit-load baselines.
 * Legacy localStorage bytes remain available as upgrade recovery data.
 * Listing never authorizes replacing another tab's work.
 */
export function createProjectStorage(options={}){
  const storage=options.storage??{getItem:key=>globalThis.localStorage.getItem(key)},now=options.now??(()=>new Date().toISOString());
  const documents=createDocumentStorage({...options,storage,id:PROJECT_STORAGE_KEY,parse:parseProjectDisks}),baselines=new Map();
  let recovery=Object.freeze({legacyBackupRetained:false,legacyChanged:false,legacyCheckUnavailable:false});
  const rememberRecovery=result=>{recovery=Object.freeze({legacyBackupRetained:result.legacyBackupRetained,legacyChanged:result.legacyChanged,legacyCheckUnavailable:result.legacyCheckUnavailable});};
  function rememberLoaded(project){const copy=parseProject(serializeProject(project));baselines.set(slot(copy),projectContentIdentity(copy));}
  async function read(){const result=await documents.read();rememberRecovery(result);return result.value;}
  async function save(snapshot){
    // Both content and expected baseline are captured before asynchronous work.
    const project=parseProject(serializeProject({...snapshot,savedAt:now()})),key=slot(project),desired=projectContentIdentity(project),expected=baselines.get(key);
    let saved;
    const result=await documents.change(projects=>{
      const index=projects.findIndex(item=>slot(item)===key),current=index<0?undefined:projectContentIdentity(projects[index]);
      if(current!==desired&&current!==expected)throw conflict();
      if(current===desired){saved=projects[index];return projects;}
      if(index<0&&projects.length>=40)throw new DocumentStorageError('LIMIT','Disk box is full. Export your projects before using another browser profile.');
      if(index<0)projects.push(project);else projects[index]=project;saved=project;return projects;
    });
    // No baseline or saved claim before the WHOLE transaction commits.
    baselines.set(key,desired);rememberRecovery(result);return saved;
  }
  return Object.freeze({read,save,rememberLoaded,getRecoveryInfo:()=>recovery,readRecovery:()=>documents.readRecovery(),async acceptLegacy(snapshot){const result=await documents.acceptLegacy(snapshot);rememberRecovery(result);return recovery;},close:()=>documents.close()});
}
