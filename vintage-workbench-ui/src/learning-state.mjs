import {createDocumentStorage} from './document-storage.mjs';
import { LEARNING_LESSONS, lessonById, lessonVariant, dedicatedSampleTarget, DEDICATED_SAMPLE_TARGETS, DOS_POSITION_SAMPLE_ASSET, DOS_COLOUR_SAMPLE_ASSET, DOS_BOUNDARY_SAMPLE_ASSET, SPECTRUM_BOUNDARY_SAMPLE_ASSET } from './learning-catalog.mjs';

// Text includes often add a trailing newline. Ignore blank lines and trailing
// horizontal whitespace only; every instruction, value and comment stays exact.
export const lessonSourceIdentity=source=>typeof source==='string'?source.split('\n').map(line=>line.replace(/[\t ]+$/,'')).filter(line=>line.trim()!=='').join('\n'):null;
const sameSource=(a,b)=>typeof a==='string'&&typeof b==='string'&&lessonSourceIdentity(a)===lessonSourceIdentity(b);

// A default sample belongs to a machine and is keyed by machineId. A dedicated sample belongs to one lesson and is keyed by
// machine and lesson, so it never replaces or satisfies the machine's default example, or another dedicated lesson's sample
// (and the reverse). Only the fixed targets in DEDICATED_SAMPLE_TARGETS (learning-catalog.mjs) are trusted: the event must
// name the exact lesson, machine and bundled asset path. Room.js fetches those same literal paths (a test keeps them in
// step). Any other tag combination is refused.
export {DEDICATED_SAMPLE_TARGETS,DOS_POSITION_SAMPLE_ASSET,DOS_COLOUR_SAMPLE_ASSET,DOS_BOUNDARY_SAMPLE_ASSET,SPECTRUM_BOUNDARY_SAMPLE_ASSET};
export const lessonSampleKey=lesson=>lesson?.dedicatedSample===true?`${lesson.machineId}:${lesson.id}`:lesson?.machineId;
// The key a sample event is stored under (the host keeps its own copy to replay). Validity is still decided by the model.
export const sampleEventKey=event=>event?.lessonId!==undefined?`${event.machineId}:${event.lessonId}`:event?.machineId;

/** Session evidence only. Never hydrate a live run from persisted completion. */
export function createLearningState() {
  let selected=lessonById('ghost-position'),active=false,prediction=null,original=null,edited=null,inspected=false,observed=false,answer=null;
  const samples=new Map(),runs=new Map();
  const reset=()=>{prediction=original=edited=answer=null;inspected=observed=false;runs.clear();};
  const sampleFor=lesson=>samples.get(lessonSampleKey(lesson));
  const expected=()=>lessonVariant(selected,sampleFor(selected));
  function acceptSample(event){
    if(typeof event?.source!=='string'||typeof event.machineId!=='string')return;
    // Default events carry neither tag and keep feeding the machine's default example only.
    if(event.lessonId===undefined&&event.asset===undefined){
      // A machine id is plain letters and digits, so a default event can never name a dedicated key.
      if(/^[a-z0-9]+$/.test(event.machineId))samples.set(event.machineId,event.source);
      return;
    }
    const lesson=typeof event.lessonId==='string'?lessonById(event.lessonId):null;
    const target=dedicatedSampleTarget(lesson);
    if(!target||event.machineId!==target.machineId||event.asset!==target.asset)return;
    // The unedited starting line must be present exactly once and the lesson's edit absent.
    if(lessonVariant(lesson,event.source)===null||event.source.includes(lesson.to))return;
    samples.set(lessonSampleKey(lesson),event.source);
  }
  // Only the Game Boy ghost-position edit may vary on its one directive line
  // (horizontal whitespace and a trailing semicolon comment). Everything else is exact.
  const START_DIRECTIVE=/^[ \t]*DEF[ \t]+START_X[ \t]+EQU[ \t]+96[ \t]*(?:;[^\r\n]*)?\r?$/;
  const withoutDirective=source=>{
    if(typeof source!=='string')return null;
    const lines=source.split('\n');
    let hit=-1;
    for(let index=0;index<lines.length;index++){
      if(!START_DIRECTIVE.test(lines[index]))continue;
      if(hit!==-1)return null;
      hit=index;
    }
    if(hit===-1)return null;
    lines[hit]='\u0000START_X';
    return lessonSourceIdentity(lines.join('\n'));
  };
  const variantMatches=(source,variant)=>{
    if(sameSource(source,variant))return true;
    if(selected.id!=='ghost-position')return false;
    const left=withoutDirective(source);
    return left!==null&&left===withoutDirective(variant);
  };
  const validBuild=build=>build?.kind==='compiled' && /^[a-f0-9]{64}$/.test(build.binarySha256||'') && /^[a-f0-9]{64}$/.test(build.sourceSha256||'');
  function workspaceMatches(build){
    if(!selected.requiresWorkspace)return true;
    if(!build || !Array.isArray(build.dependencies) || build.dependencies.length<2 || !Array.isArray(build.lineMap))return false;
    const offset=build.source?.indexOf(selected.to);if(!(offset>=0))return false;
    const line=build.source.slice(0,offset).split('\n').length-1,origin=build.lineMap[line];
    return !!origin && origin.fileId!==build.entryFileId && /(?:^|\/)config\.inc$/i.test(origin.path) && build.dependencies.some(file=>file.id===origin.fileId&&file.path===origin.path);
  }
  function observe(type,event={}) {
    if(type==='sample'){acceptSample(event);return;}
    if(!active || event.machineId!==selected.machineId || !['started','frame'].includes(type) || !validBuild(event.build))return;
    const {build,epoch}=event;
    if(!Number.isInteger(epoch))return;
    const run=runs.get(epoch)||{build,started:false,frame:false};
    if(run.build!==build)return;
    run[type]=true;runs.set(epoch,run);if(runs.size>12)runs.delete(runs.keys().next().value);
    if(!run.started||!run.frame||prediction===null)return;
    if(sameSource(build.source,sampleFor(selected)) && !original)original=build;
    if(original && variantMatches(build.source,expected()) && build.binarySha256!==original.binarySha256 && workspaceMatches(build)) {
      if(edited!==build){inspected=observed=false;answer=null;}
      edited=build;
    }
  }
  function snapshot(state={}) {
    const sample=sampleFor(selected),variant=expected(),source=state.source;
    const wrongMachine=state.machineId!==selected.machineId;
    const isSample=sameSource(source,sample),isVariant=variantMatches(source,variant);
    const sourceMatches=!!variant&&(isSample||isVariant);
    const currentEdited=!!edited && state.build===edited && isVariant && state.build?.kind==='compiled' && state.buildCurrent===true && workspaceMatches(state.build);
    const step=!sample || !variant || (!original && !isSample)?0:prediction===null?1:!original?2:!isVariant?3:!currentEdited?4:!inspected||!observed||answer!==selected.answer?5:6;
    const editIssue=original&&variant&&typeof source==='string'&&!isSample&&!isVariant
      ?(selected.id==='ghost-position'?'Change only the START_X line to DEF START_X EQU 96.':'The source differs from the lesson sample and the expected edit. Restore the sample, then make only the lesson change.'):undefined;
    return {lesson:selected,active,step,wrongMachine,sourceMatches,...(editIssue?{editIssue}:{}),expected:variant,prediction,original,edited,inspected,observed,answer,currentEdited,complete:!wrongMachine&&step===6};
  }
  return {observe,snapshot,
    select(id){const next=lessonById(id);if(!next)throw Error('Unknown lesson.');if(next.id!==selected.id){selected=next;reset();}active=true;},
    restart(){active=true;reset();},
    predict(index){if(Number.isInteger(index)&&index>=0&&index<selected.prediction.choices.length)prediction=index;},
    inspect(state){if(snapshot(state).currentEdited)inspected=true;},
    reflect({observed:seen,answer:choice},state){if(!snapshot(state).currentEdited)return;observed=seen===true;answer=Number.isInteger(choice)&&choice>=0&&choice<selected.choices.length?choice:null;},
  };
}

export const LEARNING_STORAGE_KEY='second-life.learning.v1';
/** Explicitly saved completion only: no source, prompt, account or observations. */
export function parseLearningProgress(raw) {
  if(raw===null)return {version:1,records:[]};
  if(typeof raw!=='string'||raw.length>20000)throw Error('Learning progress is too large.');
  const value=JSON.parse(raw);
  if(!value || value.version!==1 || !Array.isArray(value.records) || value.records.length>LEARNING_LESSONS.length || Object.keys(value).sort().join(',')!=='records,version')throw Error('Learning progress format is invalid. Existing data was kept.');
  const seen=new Set();
  for(const record of value.records){
    const lesson=lessonById(record?.id);
    if(!lesson || record.revision!==lesson.revision || seen.has(record.id) || Object.keys(record).sort().join(',')!=='binarySha256,completedAt,id,revision,sourceSha256' || !/^[a-f0-9]{64}$/.test(record.sourceSha256) || !/^[a-f0-9]{64}$/.test(record.binarySha256) || typeof record.completedAt!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(record.completedAt) || !Number.isFinite(Date.parse(record.completedAt)) || new Date(record.completedAt).toISOString()!==record.completedAt)throw Error('Learning progress is invalid or belongs to a different lesson version. Existing data was kept.');
    seen.add(record.id);
  }
  return value;
}
// IndexedDB is the authority after one validated, non-destructive legacy import.
export function createLearningStorage(options={}) {
  const storage=options.storage??{getItem:key=>globalThis.localStorage.getItem(key)};
  const documents=createDocumentStorage({...options,storage,id:LEARNING_STORAGE_KEY,parse:parseLearningProgress});
  const present=snapshot=>Object.freeze({documentId:snapshot.documentId,generation:snapshot.generation,revision:snapshot.revision,progress:snapshot.value,legacyBackupRetained:snapshot.legacyBackupRetained,legacyChanged:snapshot.legacyChanged,legacyCheckUnavailable:snapshot.legacyCheckUnavailable});
  return Object.freeze({
    async read(){return present(await documents.read());},
    readRecovery:()=>documents.readRecovery(),
    async acceptLegacy(recovery){return present(await documents.acceptLegacy(recovery));},
    async save(progress,now=new Date()){
      if(!progress?.complete||!progress.edited)throw Error('Finish the current challenge before saving completion.');
      // Capture approved fields before asynchronous open/transaction scheduling.
      const {lesson,edited}=progress,record={id:lesson.id,revision:lesson.revision,completedAt:now.toISOString(),sourceSha256:edited.sourceSha256,binarySha256:edited.binarySha256};
      parseLearningProgress(JSON.stringify({version:1,records:[record]}));
      return present(await documents.change(current=>({version:1,records:[...current.records.filter(item=>item.id!==record.id),record]})));
    },
    async clear(expectedSnapshot){
      const documentId=expectedSnapshot?.documentId,revision=expectedSnapshot?.revision,generation=expectedSnapshot?.generation;
      if(documentId!==LEARNING_STORAGE_KEY||!Number.isSafeInteger(revision)||revision<1||typeof generation!=='string'||!/^[0-9a-f-]{36}$/.test(generation))throw Error('Read the current saved learning records before confirming Clear.');
      return present(await documents.change(()=>({version:1,records:[]}),{expectedRevision:revision,expectedGeneration:generation}));
    },
    close:()=>documents.close(),
  });
}
// Named compatibility entry points retain saved completion payloads. Clearing
// requires an authoritative snapshot, never a localStorage string or null.
export async function readLearningProgress(storage,options={}) {
  const store=createLearningStorage({...options,storage});try{return await store.read();}finally{store.close();}
}
export async function saveLearningCompletion(storage,progress,now=new Date(),options={}) {
  const store=createLearningStorage({...options,storage});try{return (await store.save(progress,now)).progress;}finally{store.close();}
}
export async function clearLearningProgress(storage,expectedSnapshot,options={}) {
  const store=createLearningStorage({...options,storage});try{return (await store.clear(expectedSnapshot)).progress;}finally{store.close();}
}
