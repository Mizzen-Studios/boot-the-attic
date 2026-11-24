import {iterateSourceMatches, replaceSourceText} from './source-search.mjs';
import {workspaceFiles, workspaceEntry, projectContentIdentity} from './project-state.js';
import {sourceTokens} from './workspace-source.mjs';

/** File models live in the immutable project. Tabs, groups, carets and scroll
 * are views only. Closing a tab or editor group never removes source. */
export function createWorkspaceWorkbench({document:doc=document,snapshot,actions,report}) {
  const $=id=>doc.getElementById(id), root=$('workbenchScreen'), primary=$('source'), secondary=$('ideSecondarySource');
  let opened=[],secondaryId=null,contextGroup='primary',lastPrimaryId=null,lastMachine=null,tabSignature='',fileSignature='',baseline=new Map(),undoReplace=null,fileOperation=null,syntax=true;
  const views=new Map(),painted=new Map(),highlighted=new Map();
  let searchSnapshot=null;
  // One synchronous render shares one immutable project snapshot. Event handlers
  // omit the optional snapshot so they always observe the latest project.
  const state=()=>snapshot(), files=(current=state())=>workspaceFiles(current.project,current.mainPath), primaryId=(current=state())=>current.project.activeFileId||'main';
  const getFile=(id,current=state())=>files(current).find(file=>file.id===id), contextFileId=(current=state())=>contextGroup==='secondary'&&secondaryId?secondaryId:primaryId(current);
  const activeEditor=()=>contextGroup==='secondary'&&secondaryId?secondary:primary;
  function viewKey(group,id){return group+':'+id;}
  function saveView(group,id){if(!id)return;const e=group==='secondary'?secondary:primary;views.set(viewKey(group,id),{start:e.selectionStart||0,end:e.selectionEnd||0,top:e.scrollTop||0,left:e.scrollLeft||0});}
  function restoreView(group,id){const e=group==='secondary'?secondary:primary,v=views.get(viewKey(group,id))||{start:0,end:0,top:0,left:0};e.setSelectionRange(Math.min(v.start,e.value.length),Math.min(v.end,e.value.length));e.scrollTop=v.top;e.scrollLeft=v.left;syncScroll(group);}
  function setContext(group,{focus=false,previousId=contextFileId()}={}){
    if(group==='secondary'&&!secondaryId)group='primary';
    const previous=previousId,oldGroup=contextGroup;contextGroup=group;
    root.classList[group==='secondary'?'add':'remove']('secondary-active');
    actions.onEditorContext?.(activeEditor(),contextFileId());
    $('ideActiveFile').textContent=getFile(contextFileId())?.path||'';refreshSearch();
    if(previous!==contextFileId()||oldGroup!==group)actions.onContextChange?.();
    if(focus){actions.showCode?.();activeEditor().focus();}
  }
  function openFile(id,{secondary:toSide=false,focus=true}={}){
    if(!getFile(id))return report('That file no longer exists.');
    if(toSide){const previousId=contextFileId();saveView('secondary',secondaryId);secondaryId=id;secondary.value=getFile(id).source;restoreView('secondary',id);setContext('secondary',{previousId});}
    else{if(!lastPrimaryId||lastPrimaryId===primaryId())saveView('primary',primaryId());if(!opened.includes(id))opened.push(id);actions.activateFile(id);lastPrimaryId=id;primary.value=getFile(id).source;restoreView('primary',id);setContext('primary');}
    sync();if(focus)setContext(toSide?'secondary':'primary',{focus:true});
  }
  function openEntry(){openFile(workspaceEntry(state().project,state().mainPath).id);}
  function closeTab(id){
    saveView('primary',primaryId());opened=opened.filter(value=>value!==id);
    if(id===primaryId()&&opened.length)openFile(opened.at(-1));
    else{sync();if(!opened.length){if(secondaryId)setContext('secondary',{focus:true});else $('ideReopenFile').focus();}else primary.focus();}
  }
  function closeSplit(){saveView('secondary',secondaryId);secondaryId=null;setContext('primary');sync();if(opened.length)primary.focus();else $('ideReopenFile').focus();}
  function makeButton(text,label,handler){const button=doc.createElement('button');button.type='button';button.textContent=text;if(label)button.setAttribute('aria-label',label);button.addEventListener('click',handler);return button;}
  function renderTabs(current){
    const signature=JSON.stringify([opened.map(id=>{const f=getFile(id,current);return [id,f?.path,f?.source!==baseline.get(id)];}),primaryId(current)]);
    if(signature===tabSignature)return;tabSignature=signature;
    const focused=doc.activeElement?.dataset?.tabFile,closedFocus=doc.activeElement?.dataset?.closeFile;
    $('ideFileTabs').replaceChildren(...opened.map(id=>{
      const file=getFile(id,current),wrap=doc.createElement('div');wrap.className='ide-tab';wrap.setAttribute('role','presentation');
      const dirty=file.source!==baseline.get(id),button=makeButton(file.path+(dirty?' •':''),file.path+(dirty?', unsaved':''),()=>openFile(id));
      const active=id===primaryId(current);
      wrap.dataset.active=String(active);
      button.id='ide-tab-'+id;button.setAttribute('role','tab');button.setAttribute('aria-selected',String(active));button.setAttribute('aria-controls','idePrimaryGroup');button.tabIndex=active?0:-1;button.dataset.tabFile=id;
      button.addEventListener('keydown',event=>{if(event.isComposing)return;let index=opened.indexOf(id);if(event.key==='ArrowRight')index=(index+1)%opened.length;else if(event.key==='ArrowLeft')index=(index-1+opened.length)%opened.length;else if(event.key==='Home')index=0;else if(event.key==='End')index=opened.length-1;else if(event.key==='Delete'){event.preventDefault();closeTab(id);return;}else return;event.preventDefault();openFile(opened[index],{focus:false});const tab=[...$('ideFileTabs').children].flatMap(el=>[...el.children]).find(el=>el.dataset?.tabFile===opened[index]);tab?.focus();});
      const close=makeButton('×','Close '+file.path,()=>closeTab(id));
      close.className='ide-tab-close';close.title='Close '+file.path;close.dataset.closeFile=id;wrap.append(button,close);return wrap;
    }));
    if(focused||closedFocus){const button=[...$('ideFileTabs').children].flatMap(el=>[...el.children]).find(el=>focused?el.dataset?.tabFile===focused:el.dataset?.closeFile===closedFocus);button?.focus();}
  }
  function renderFileList(currentState){
    const current=files(currentState),signature=JSON.stringify([current.map(f=>[f.id,f.path,f.source!==baseline.get(f.id)]),primaryId(currentState),currentState.project.entryFileId||'main',secondaryId]);
    if(signature===fileSignature)return;fileSignature=signature;const focusedAction=doc.activeElement?.dataset?.fileAction;
    const container=$('ideWorkspaceFiles');
    const collapsed=new Set([...container.querySelectorAll('[data-ide-folder]')].filter(el=>!el.open).map(el=>el.dataset.ideFolder));
    const tree={folders:new Map(),files:[]};
    for(const file of current){
      const parts=file.path.split('/'),label=parts.pop();let branch=tree,path=[];
      for(const name of parts){
        path.push(name);
        if(!branch.folders.has(name))branch.folders.set(name,{folders:new Map(),files:[],path:path.join('/')});
        branch=branch.folders.get(name);
      }
      branch.files.push({file,label});
    }
    function renderTree(branch){
      const directories=[...branch.folders].sort(([a],[b])=>a.localeCompare(b)).map(([name,folder])=>{
        const element=doc.createElement('details'),summary=doc.createElement('summary');
        element.className='ide-file-folder';element.dataset.ideFolder=folder.path;element.open=!collapsed.has(folder.path);
        summary.textContent=name;summary.title=folder.path;element.append(summary,...renderTree(folder));return element;
      });
      return [...directories,...branch.files.map(({file,label})=>{
        const row=doc.createElement('div');row.className='ide-file-row';const entry=file.id===(currentState.project.entryFileId||'main');
        const open=makeButton((entry?'▸ ':'')+label+(file.source!==baseline.get(file.id)?' •':''),file.path+(entry?', build entry':''),()=>openFile(file.id));
        open.title=file.path;open.dataset.fileAction='open:'+file.id;open.className='ide-file-open';open.setAttribute('aria-current',file.id===primaryId(currentState)?'true':'false');
        const side=makeButton('⇥','Open '+file.path+' in second editor',()=>openFile(file.id,{secondary:true}));
        side.dataset.fileAction='side:'+file.id;row.append(open,side);return row;
      })];
    }
    container.replaceChildren(...renderTree(tree));
    for(const id of ['ideEntryFile','ideSecondaryFile']){
      const select=$(id);select.replaceChildren(...current.map(file=>{const option=doc.createElement('option');option.value=file.id;option.textContent=file.path;return option;}));select.value=id==='ideEntryFile'?(currentState.project.entryFileId||'main'):(secondaryId||primaryId(currentState));
    }
    if(focusedAction)[...container.querySelectorAll('[data-file-action]')].find(button=>button.dataset?.fileAction===focusedAction)?.focus();
    $('ideRenameFile').disabled=!current.length;$('ideDeleteFile').disabled=current.length<=1;
  }
  function syncScroll(group){const editor=group==='secondary'?secondary:primary,pre=$(group==='secondary'?'ideSecondaryHighlight':'ideHighlight'),gutter=$(group==='secondary'?'ideSecondaryLines':'ideLineNumbers');pre.style.transform=`translate(${-editor.scrollLeft||0}px, ${-editor.scrollTop||0}px)`;gutter.scrollTop=editor.scrollTop||0;}
  function paint(group,current=state()){
    const editor=group==='secondary'?secondary:primary,id=group==='secondary'?secondaryId:primaryId(current);if(!id)return;
    const file=getFile(id,current);if(!file)return;
    const pre=$(group==='secondary'?'ideSecondaryHighlight':'ideHighlight'),key=current.project.machineId+'\0'+file.path+'\0'+file.source;
    if(syntax&&highlighted.get(group)!==key){highlighted.set(group,key);pre.replaceChildren(...sourceTokens(file.source,/\.(?:asm|inc|s)$/i.test(file.path)?current.project.machineId:'text').map(token=>{const span=doc.createElement('span');span.className='syntax-'+token.kind;span.textContent=token.text;return span;}),doc.createTextNode(file.source.endsWith('\n')?' ':''));}
    if(painted.get(group)!==key){painted.set(group,key);
      $(group==='secondary'?'ideSecondaryLines':'ideLineNumbers').textContent=file.source.split('\n').map((_,index)=>index+1).join('\n');}
    syncScroll(group);
  }
  function refreshSearch(){renderSearch(state());}
  function renderSearch(current){
    const focusedSearch=doc.activeElement?.dataset?.searchKey;
    const query=$('ideFindText').value,matchCase=$('ideFindCase').checked,all=$('ideFindScope').value==='workspace';
    const candidates=all?files(current):[getFile(contextFileId(current),current)].filter(Boolean);
    // Undo eligibility belongs to project state, not the cached search inputs.
    $('ideUndoWorkspaceReplace').disabled=!undoReplace||undoReplace.after!==projectContentIdentity(current.project);
    if(searchSnapshot&&searchSnapshot.query===query&&searchSnapshot.matchCase===matchCase&&searchSnapshot.all===all&&
      searchSnapshot.files.length===candidates.length&&candidates.every((file,index)=>{
        const previous=searchSnapshot.files[index];return file.id===previous.id&&file.path===previous.path&&file.source===previous.source;
      }))return;
    // Copy only searchable fields: entry selection, saved time and editor focus
    // do not invalidate results; edits, renames, order and scope changes do.
    searchSnapshot={query,matchCase,all,files:candidates.map(({id,path,source})=>({id,path,source}))};
    const results=[];let total=0;
    if(query)for(const file of candidates){for(const {start:offset} of iterateSourceMatches(file.source,query,matchCase)){total++;if(results.length<200){const before=file.source.slice(0,offset),line=before.split('\n').length,start=file.source.lastIndexOf('\n',offset-1)+1,end=file.source.indexOf('\n',offset);results.push({file,offset,line,snippet:file.source.slice(start,end<0?undefined:end).slice(0,100)});}}}
    $('ideWorkspaceResults').replaceChildren(...results.map(result=>{const button=makeButton(`${result.file.path}:${result.line}\n${result.snippet}`,'Open match in '+result.file.path+' line '+result.line,()=>{
      if(getFile(result.file.id)?.source!==result.file.source){refreshSearch();return report('Search results changed. Choose the refreshed match.');}
      openFile(result.file.id);$('ideFind').hidden=true;root.classList.remove('search-open');$('ideFindToggle').setAttribute('aria-expanded','false');primary.setSelectionRange(result.offset,result.offset+query.length);primary.focus();const lineHeight=Number.parseFloat(doc.defaultView?.getComputedStyle?.(primary)?.lineHeight)||25.6;primary.scrollTop=Math.max(0,(result.line-1)*lineHeight-(primary.clientHeight||180)/3);syncScroll('primary');saveView('primary',result.file.id);
    });button.dataset.searchKey=result.file.id+':'+result.offset;return button;}));
    if(focusedSearch){const next=[...$('ideWorkspaceResults').children].find(button=>button.dataset.searchKey===focusedSearch);(next||$('ideFindText')).focus();}
    $('ideWorkspaceSearchStatus').textContent=query?`${total} match${total===1?'':'es'} in ${all?'workspace':'active file'}${total>200?' · first 200 shown':''}`:'Search source files by text.';
    $('ideWorkspaceSearchStatus').hidden=!all&&!query;
    $('ideWorkspaceReplace').hidden=!all;$('ideWorkspaceReplace').disabled=!total;
    $('ideCurrentFindActions').hidden=all;$('ideFindStatus').hidden=all;
  }
  function replaceWorkspace(){
    const query=$('ideFindText').value,replacement=$('ideReplaceText').value,matchCase=$('ideFindCase').checked;if(!query)return;
    const before=files(),updated=[];let count=0;
    try{for(const file of before){const result=replaceSourceText(file.source,query,replacement,matchCase);count+=result.count;updated.push({...file,source:result.source});}
      if(!count)return report('No matches to replace.');
      const previous={version:state().project.version,files:before.map(file=>({...file})),entryFileId:state().project.entryFileId||'main',activeFileId:primaryId()};if(previous.version===1)actions.editFile('main',updated[0].source);else actions.updateFiles(updated,previous);undoReplace={...previous,after:projectContentIdentity(state().project)};report(`Replaced ${count} matches across the workspace. Undo workspace replace is available until the next content change.`);sync();
    }catch(error){report(error.message);}
  }
  function fileDialog(mode){
    fileOperation={mode,id:contextFileId(),group:contextGroup,identity:projectContentIdentity(state().project)};const current=getFile(contextFileId());$('ideFileDialogTitle').textContent=mode==='new'?'New source file':mode==='rename'?'Rename source file':'Delete '+current.path+'?';$('ideFilePath').value=mode==='new'?'new-file.inc':current.path;$('ideFilePathLabel').hidden=mode==='delete';$('ideFileConfirm').textContent=mode==='delete'?'Delete file':mode==='rename'?'Rename file':'Create file';$('ideFileError').textContent='';
    const entry=mode==='delete'&&current.id===(state().project.entryFileId||'main');$('ideDeleteEntryLabel').hidden=!entry;$('ideDeleteEntry').replaceChildren(...files().filter(file=>file.id!==current.id).map(file=>{const option=doc.createElement('option');option.value=file.id;option.textContent=file.path;return option;}));$('ideDeleteEntry').value=files().find(file=>file.id!==current.id)?.id||'';
    $('ideFileDialogNote').textContent=mode==='delete'?'Removes this workspace file. Saved copies stay unchanged until you Save. Include references are not updated.':mode==='rename'?'Content stays unchanged. Update include references before building; they are not renamed automatically.':'Relative paths such as lib/palette.inc are supported. Up to 24 files, 32 KiB per file, 64 KiB total. Build entry stays unchanged.';
    $('ideFileDialog').showModal();
  }
  function confirmFile(){
    if(!fileOperation)return;const {mode,id,group}=fileOperation,previous=files();
    try{
      saveView('primary',primaryId());
      if(fileOperation.identity!==projectContentIdentity(state().project))throw new Error('The workspace changed while this dialog was open. Cancel and try again.');
      if(mode==='new'){const newId=crypto.randomUUID().replaceAll('-','');actions.updateFiles([...previous,{id:newId,path:$('ideFilePath').value.trim(),source:''}],{entryFileId:state().project.entryFileId||'main',activeFileId:newId});opened.push(newId);}
      else if(mode==='rename')actions.updateFiles(previous.map(file=>file.id===id?{...file,path:$('ideFilePath').value.trim()}:file),{entryFileId:state().project.entryFileId||'main',activeFileId:primaryId()});
      else{if(previous.length<=1)throw new Error('Keep at least one source file.');const next=previous.filter(file=>file.id!==id),entry=(state().project.entryFileId||'main')===id?$('ideDeleteEntry').value:(state().project.entryFileId||'main');actions.updateFiles(next,{entryFileId:entry,activeFileId:primaryId()===id?next[0].id:primaryId()});opened=opened.filter(value=>value!==id);if(secondaryId===id)secondaryId=null;}
      $('ideFileDialog').close();fileOperation=null;if(mode==='rename')openFile(id,{secondary:group==='secondary'});else openFile(primaryId());
    }catch(error){$('ideFileError').textContent=error.message;}
  }
  function sync(type){
    const current=state(),all=files(current),ids=new Set(all.map(file=>file.id));
    if(lastMachine!==current.project.machineId||['load','initialize'].includes(type)){opened=[primaryId(current)];secondaryId=null;contextGroup='primary';views.clear();baseline=new Map(all.map(file=>[file.id,file.source]));undoReplace=null;lastPrimaryId=primaryId(current);tabSignature='';fileSignature='';}
    if(!current.dirty&&['save-end','load','initialize','initial'].includes(type))baseline=new Map(all.map(file=>[file.id,file.source]));
    lastMachine=current.project.machineId;for(const key of views.keys())if(!ids.has(key.slice(key.indexOf(':')+1)))views.delete(key);opened=opened.filter(id=>ids.has(id));if(type==='file-activate'&&!opened.includes(primaryId(current)))opened.push(primaryId(current));if(secondaryId&&!ids.has(secondaryId))secondaryId=null;
    for(const [group,editor,id] of [['primary',primary,primaryId(current)],['secondary',secondary,secondaryId]]){const file=getFile(id,current);if(!file)continue;if(editor.value!==file.source){saveView(group,id);editor.value=file.source;restoreView(group,id);}else if(contextGroup!==group&&painted.get(group)!==current.project.machineId+'\0'+file.path+'\0'+file.source){restoreView(group,id);}paint(group,current);}
    if(!secondaryId&&contextGroup==='secondary')setContext('primary');
    $('ideSecondaryGroup').hidden=!secondaryId;$('ideCloseSplit').hidden=!secondaryId;root.classList[secondaryId?'add':'remove']('has-secondary');
    $('idePrimaryGroup').hidden=!opened.length;$('idePrimaryGroup').setAttribute('aria-labelledby','ide-tab-'+primaryId(current));primary.setAttribute('aria-label',getFile(primaryId(current),current)?.path+' source, first editor');secondary.setAttribute('aria-label',(getFile(secondaryId,current)?.path||'No file')+' source, second editor');
    $('ideSplit').setAttribute('aria-expanded',String(!!secondaryId));const splitName=secondaryId?'Unsplit editors':'Split editor';$('ideSplit').setAttribute('aria-label',splitName);$('ideSplit').setAttribute('title',splitName);$('ideSplitLabel').textContent=splitName;$('idePrimaryLabel').textContent=getFile(primaryId(current),current)?.path||'First editor';$('ideEditorGroups').hidden=!opened.length&&!secondaryId;$('ideNoEditors').hidden=!!opened.length||!!secondaryId;
    const entry=workspaceEntry(current.project,current.mainPath);$('ideEntryStatus').textContent='Build: '+entry.path;$('ideEntryHint').textContent='Build always starts at '+entry.path+'. Literal workspace includes are resolved before assembly; binary includes are not supported.';
    $('ideActiveFile').textContent=getFile(contextFileId(current),current)?.path||'';$('ideSecondaryLabel').textContent=getFile(secondaryId,current)?.path||'Second editor';
    renderTabs(current);renderFileList(current);renderSearch(current);actions.onEditorContext?.(activeEditor(),contextFileId(current));
  }
  for(const [id,run] of Object.entries({ideNewFile:()=>fileDialog('new'),ideRenameFile:()=>fileDialog('rename'),ideDeleteFile:()=>fileDialog('delete'),ideFileConfirm:confirmFile,ideFileCancel:()=>{$('ideFileDialog').close();fileOperation=null;},ideSplit:()=>secondaryId?closeSplit():openFile(files().find(file=>file.id!==primaryId())?.id||primaryId(),{secondary:true}),ideCloseSplit:closeSplit,ideReopenFile:()=>openFile(primaryId()),ideWorkspaceReplace:replaceWorkspace,ideUndoWorkspaceReplace:()=>{if(!undoReplace||undoReplace.after!==projectContentIdentity(state().project))return;const previous=undoReplace;undoReplace=null;if(previous.version===1&&state().project.version===1)actions.editFile('main',previous.files[0].source);else actions.updateFiles(previous.files,previous);report('Workspace replacement undone.');sync();},ideSyntaxToggle:()=>{syntax=!syntax;root.classList[syntax?'add':'remove']('syntax-enabled');$('ideSyntaxToggle').setAttribute('aria-pressed',String(syntax));if(syntax){paint('primary');paint('secondary');}}}))$(id).addEventListener('click',run);
  $('ideEntryFile').addEventListener('change',()=>{try{actions.updateFiles(files(),{entryFileId:$('ideEntryFile').value,activeFileId:primaryId()});}catch(error){report(error.message);}sync();});
  $('ideSecondaryFile').addEventListener('change',()=>openFile($('ideSecondaryFile').value,{secondary:true}));
  $('ideFindText').addEventListener('input',refreshSearch);$('ideFindCase').addEventListener('change',refreshSearch);$('ideFindScope').addEventListener('change',refreshSearch);
  doc.addEventListener('focusin',event=>{if(event.target===primary||event.target===secondary)setContext(event.target===secondary?'secondary':'primary');});
  for(const [group,editor] of [['primary',primary],['secondary',secondary]]){editor.addEventListener('scroll',()=>{syncScroll(group);saveView(group,group==='secondary'?secondaryId:primaryId());});for(const name of ['select','keyup'])editor.addEventListener(name,()=>saveView(group,group==='secondary'?secondaryId:primaryId()));}
  secondary.addEventListener('input',()=>{if(!secondaryId)return;try{actions.editFile(secondaryId,secondary.value);}catch(error){report(error.message);sync();}});
  $('ideFilePath').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();confirmFile();}});
  $('ideFileDialog').addEventListener('cancel',()=>{fileOperation=null;});root.classList.add('syntax-enabled');sync('initial');
  return {sync,refreshSearch,contextFileId,activeEditor,editorFileId:id=>id===secondary.id?secondaryId:primaryId(),getFile,openFile,openEntry,contextProject(){const project=state().project;if(project.version!==2)return project;const id=contextFileId();return {...project,activeFileId:id,source:getFile(id).source};}};
}
