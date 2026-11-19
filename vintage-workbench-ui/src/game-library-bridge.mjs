import {parseProject,serializeProject} from './project-state.js';

/** Explicit interface to room state. No storage fallback, autosave or discard.
 * readSaved may be synchronous or authoritative asynchronous storage. Media
 * protection is intentionally AFTER that read; a late read owns no runtime pause.
 */
export function createLibraryBridge({document,readSaved,getState,getProjects,dirtyFor,load,prepareMedia,resumeMedia,reveal,onMessage,releaseKeyboard}){
  document.addEventListener('second-life:library-open',releaseKeyboard);
  async function copy(event){
    const request=event.detail;
    if(!request||typeof request.stillCurrent!=='function'||typeof request.complete!=='function'||typeof request.fail!=='function')return;
    request.handled=true;let loaded=false,mediaToken=null;
    try{
      const proposed=parseProject(serializeProject(request.project)),target=proposed.machineId,initial=getState();
      const contextCurrent=()=>{const state=getState();return request.stillCurrent()&&['machineId','revision','runtimeEpoch','writeVersion'].every(key=>state[key]===initial[key]);};
      const check=()=>{
        if(!request.stillCurrent())throw Error('Library was closed or changed. Nothing was opened.');
        const state=getState();if(state.busy)throw Error('Finish the current save, switch, recovery or runtime operation first.');
        for(const id of new Set([state.machineId,target]))if(dirtyFor(id))throw Error(`Save the unsaved ${id} project before opening a library copy. Your edits are unchanged.`);
        for(const key of ['machineId','revision','runtimeEpoch','writeVersion'])if(state[key]!==initial[key])throw Error('The project, runtime or storage action changed. Open the copy again.');
      };
      check();const saved=await readSaved();check();
      if(!Array.isArray(saved))throw Error('Saved projects could not be read. Nothing was opened.');
      const media=await prepareMedia(token=>{mediaToken=token;},contextCurrent);
      if(!media?.approved){request.complete(false);return;}
      check();
      const names=new Set([...saved,...getProjects()].filter(p=>p.machineId===target).map(p=>p.name));
      const base=proposed.name.slice(0,70);let name=base,n=2;
      while(names.has(name)){if(n>9999)throw Error('No free copy name is available.');name=base+' '+n++;}
      const project=parseProject(serializeProject({...proposed,name,savedAt:null}));
      if(!load(project)?.loaded)throw Error('A project acquired unsaved edits. Nothing was replaced.');
      loaded=true;
      // Mark only an actual successful load, before reveal closes its source panel.
      // The load committed. Observer failures cannot undo it or report it as failed.
      try{request.didLoad?.();}catch{}
      try{reveal();onMessage('Your editable library copy is open. Edit, then Build & run. Save or export explicitly to keep it.');}catch{}
      try{request.complete(true);}catch{}
    }catch(error){request.fail(error);}
    finally{if(!loaded&&mediaToken)resumeMedia(mediaToken);}
  }
  document.addEventListener('second-life:library-copy',copy);
  return Object.freeze({copy});
}
