import {decodeWorkspaceText,discoverSyncPath,safeFolderSegment,validateReadMap,WORKSPACE_META} from './workspace-sync-model.mjs';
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
    if(previous!==contextFileId()||oldGroup!==group){renderFileList(state());actions.onContextChange?.();}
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
      button.id='ide-tab-'+id;button.setAttribute('role','tab');button.setAttribute('aria-selected',String(active));button.setAttribute('aria-controls','idePrimaryGroup');button.setAttribute('aria-keyshortcuts','Delete');button.tabIndex=active?0:-1;button.dataset.tabFile=id;
      button.addEventListener('keydown',event=>{if(event.isComposing)return;let index=opened.indexOf(id);if(event.key==='ArrowRight')index=(index+1)%opened.length;else if(event.key==='ArrowLeft')index=(index-1+opened.length)%opened.length;else if(event.key==='Home')index=0;else if(event.key==='End')index=opened.length-1;else if(event.key==='Delete'){event.preventDefault();closeTab(id);return;}else return;event.preventDefault();openFile(opened[index],{focus:false});const tab=[...$('ideFileTabs').children].flatMap(el=>[...el.children]).find(el=>el.dataset?.tabFile===opened[index]);tab?.focus();});
      const close=makeButton('×','Close '+file.path,()=>closeTab(id));
      // A tablist may only expose tabs. Keep the pointer X in the visual tab,
      // with Delete offered on the named keyboard/assistive-technology tab.
      close.tabIndex=-1;close.setAttribute('aria-hidden','true');
      close.addEventListener('pointerdown',event=>event.preventDefault());
      close.className='ide-tab-close';close.title='Close '+file.path;close.dataset.closeFile=id;button.title=file.path;
      // VS Code: middle-click closes a tab; the close button is a pointer/touch affordance, Delete closes from the tab.
      wrap.addEventListener('auxclick',event=>{if(event.button===1){event.preventDefault();closeTab(id);}});
      wrap.append(button,close);return wrap;
    }));
    if(focused||closedFocus){const button=[...$('ideFileTabs').children].flatMap(el=>[...el.children]).find(el=>focused?el.dataset?.tabFile===focused:el.dataset?.closeFile===closedFocus);button?.focus();}
  }
  const collapsedFolders=new Set();
  let activeExplorerActions=null,explorerActionsAnchor=null;
  function closeExplorerActions(restore=false){
    if(!activeExplorerActions)return;
    activeExplorerActions.hidden=true;explorerActionsAnchor.setAttribute('aria-expanded','false');
    if(restore)explorerActionsAnchor.focus();
    activeExplorerActions=null;explorerActionsAnchor=null;
  }
  function toggleExplorerActions(panel,anchor,{focus=false,reopen=false}={}){
    if(activeExplorerActions===panel){if(!reopen){closeExplorerActions(true);return;}panel.querySelector('button')?.focus();return;}
    closeExplorerActions();panel.hidden=false;anchor.setAttribute('aria-expanded','true');
    activeExplorerActions=panel;explorerActionsAnchor=anchor;
    if(focus)panel.querySelector('button')?.focus();
  }
  function explorerGlyph(type){
    const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg'),path=doc.createElementNS(svg.namespaceURI,'path');
    svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
    svg.setAttribute('class','ide-explorer-glyph');
    svg.dataset.glyph=type;
    path.setAttribute('d',({folder:'M2 13V4h5l2 2h5v7H2Z',assembly:'M5.5 5.5 3 8l2.5 2.5M10.5 5.5 13 8l-2.5 2.5M9 3.5l-2 9',file:'M9 2H3v12h10V6L9 2v4h4M5.5 9h5m-5 2h5',more:'M3 8h.1m4.9 0h.1m4.9 0h.1'})[type]);
    svg.append(path);return svg;
  }
  function labelNode(text,className){
    const span=doc.createElement('span');span.className=className;span.textContent=text;return span;
  }
  function rowActions(row,item,path,entries){
    const panel=doc.createElement('div');panel.className='ide-explorer-actions ide-tree-actions';panel.hidden=true;
    const trigger=makeButton('','Actions for '+path,()=>toggleExplorerActions(panel,trigger,{focus:true}));
    trigger.className='ide-explorer-icon-button ide-explorer-row-action';trigger.title='Actions for '+path;
    const id='ide-tree-actions-'+path; panel.id=id;
    trigger.setAttribute('aria-controls',id);trigger.setAttribute('aria-expanded','false');
    trigger.append(explorerGlyph('more'));
    for(const [label,run] of entries)panel.append(makeButton(label,null,()=>{closeExplorerActions(true);run();}));
    const show=event=>{event.preventDefault();toggleExplorerActions(panel,trigger,{focus:true,reopen:true});};
    item.addEventListener('contextmenu',show);
    item.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10'))show(event);});
    row.append(item,trigger);
    return panel;
  }
  function setFolderExpanded(folder,expanded){
    const item=folder.children[0].children[0],group=folder.children[2];
    item.setAttribute('aria-expanded',String(expanded));group.hidden=!expanded;
    if(expanded)collapsedFolders.delete(folder.dataset.ideFolder);else collapsedFolders.add(folder.dataset.ideFolder);
  }
  function renderFileList(currentState){
    const current=files(currentState),entryId=currentState.project.entryFileId||'main';
    $('ideExplorerName').textContent=currentState.project.name||'Workspace';
    $('ideExplorerName').title=$('ideExplorerName').textContent;
    const signature=JSON.stringify([current.map(f=>[f.id,f.path,f.source!==baseline.get(f.id)]),contextFileId(currentState),entryId,secondaryId]);
    if(signature===fileSignature)return;fileSignature=signature;
    const focusedAction=doc.activeElement?.dataset?.fileAction,container=$('ideWorkspaceFiles');
    if(activeExplorerActions&&container.contains(activeExplorerActions))closeExplorerActions();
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
        const element=doc.createElement('div'),row=doc.createElement('div'),group=doc.createElement('div');
        element.className='ide-file-folder';element.dataset.ideFolder=folder.path;
        row.className='ide-file-row';group.className='ide-file-children';
        const item=makeButton('',folder.path,()=>{closeExplorerActions();setFolderExpanded(element,group.hidden);});
        item.title=folder.path;item.className='ide-file-folder-label';item.dataset.fileAction='folder:'+folder.path;
        // Native button semantics: the group and row-action buttons sit outside the item, so ARIA tree ownership would be invalid.
        group.id='ide-tree-folder-'+folder.path;item.setAttribute('aria-controls',group.id);
        item.append(labelNode('','ide-explorer-caret'),explorerGlyph('folder'),labelNode(name,'ide-explorer-basename'));
        const create=()=>fileDialog('new',{folder:folder.path}),move=()=>fileDialog('move-folder',{folder:folder.path}),remove=()=>fileDialog('delete-folder',{folder:folder.path});
        const menu=rowActions(row,item,folder.path,[['New File…',create],['Rename or Move…',move],['Delete…',remove]]);
        item.addEventListener('keydown',event=>{
          if(event.key==='F2'||event.key==='Delete'){event.preventDefault();(event.key==='F2'?move:remove)();}
        });
        group.append(...renderTree(folder));element.append(row,menu,group);
        setFolderExpanded(element,!collapsedFolders.has(folder.path));
        return element;
      });
      return [...directories,...branch.files.sort((a,b)=>a.label.localeCompare(b.label)).map(({file,label})=>{
        const element=doc.createElement('div'),row=doc.createElement('div');row.className='ide-file-row';
        const entry=file.id===entryId,dirty=file.source!==baseline.get(file.id);
        const open=makeButton('',file.path+(entry?', build entry':'')+(dirty?', unsaved':''),()=>{closeExplorerActions();openFile(file.id);});
        open.append(explorerGlyph(/\.(?:asm|s|inc|z80|bas)$/i.test(label)?'assembly':'file'),labelNode(label,'ide-explorer-basename'));
        if(entry)open.append(labelNode('','ide-explorer-entry'));
        if(dirty)open.append(labelNode('','ide-explorer-dirty'));
        open.title=file.path+(entry?' (Build entry)':'');open.dataset.fileAction='open:'+file.id;open.className='ide-file-open';
        open.setAttribute('aria-current',file.id===contextFileId(currentState)?'true':'false');
        const rename=()=>fileDialog('rename',{id:file.id}),remove=()=>fileDialog('delete',{id:file.id});
        const menu=rowActions(row,open,file.path,[['Open to the Side',()=>openFile(file.id,{secondary:true})],['Rename or Move…',rename],
          ['Duplicate…',()=>fileDialog('duplicate',{id:file.id})],['Delete…',remove]]);
        open.addEventListener('keydown',event=>{
          if(event.key==='F2'||event.key==='Delete'){event.preventDefault();(event.key==='F2'?rename:remove)();}
        });
        element.append(row,menu);return element;
      })];
    }
    container.removeAttribute('role');container.setAttribute('aria-label','Workspace files');
    container.replaceChildren(...renderTree(tree));
    const folders=[...container.querySelectorAll('[data-ide-folder]')];
    const present=new Set(folders.map(folder=>folder.dataset.ideFolder));
    for(const path of collapsedFolders)if(!present.has(path))collapsedFolders.delete(path);
    $('ideCollapseFolders').disabled=!folders.length;
    for(const id of ['ideEntryFile','ideSecondaryFile']){
      const select=$(id);select.replaceChildren(...current.map(file=>{const option=doc.createElement('option');option.value=file.id;option.textContent=file.path;return option;}));select.value=id==='ideEntryFile'?entryId:(secondaryId||primaryId(currentState));
    }
    if(focusedAction)container.querySelectorAll('[data-file-action]').forEach(button=>{if(button.dataset.fileAction===focusedAction)button.focus();});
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
  const newId=()=>crypto.randomUUID().replaceAll('-','');
  const folderPath=value=>value.split('/').every(safeFolderSegment);
  function fileDialog(mode,{id=contextFileId(),folder=''}={}){
    const project=state().project,current=getFile(id),group=contextGroup;
    const entries=files(),isFolder=mode.endsWith('-folder'),deleting=mode.startsWith('delete');
    const targets=mode==='delete-folder'?entries.filter(f=>f.path.startsWith(folder+'/')).map(f=>f.id):mode==='delete'?[id]:[];
    if(deleting&&targets.length>=entries.length){report('Keep at least one source file in the workspace.');return;}
    fileOperation={mode,id,group,folder,targets,identity:projectContentIdentity(project)};
    const title={'new':'New source file','new-folder':'New folder with a starter file','rename':'Rename or move file','duplicate':'Duplicate source file',
       'move-folder':'Rename or move folder','delete':'Delete '+current.path+'?','delete-folder':'Delete '+folder+' and '+targets.length+' files?'};
    $('ideFileDialogTitle').textContent=title[mode];
    $('ideFilePath').value=mode==='new'?(folder?folder+'/':'')+'new-file.inc':mode==='new-folder'?'lib':mode==='move-folder'?folder:
      mode==='duplicate'?current.path.replace(/(\.[^.]+)$/,'-copy$1'):current.path;
    $('ideFilePathLabel').hidden=deleting;
    $('ideFileConfirm').textContent=deleting?'Delete':mode==='rename'||mode==='move-folder'?'Apply move':'Create';
    $('ideFileError').textContent='';
    const entry=deleting&&targets.includes(project.entryFileId||'main');
    const remaining=entries.filter(file=>!targets.includes(file.id));
    $('ideDeleteEntryLabel').hidden=!entry;
    $('ideDeleteEntry').replaceChildren(...remaining.map(file=>{const option=doc.createElement('option');option.value=file.id;option.textContent=file.path;return option;}));
    $('ideDeleteEntry').value=remaining[0]?.id||'';
    $('ideFileDialogNote').textContent=deleting?'Removes these files from the local workspace. Saved copies and GitHub stay unchanged.':
      mode==='new-folder'?'Creates the folder with main.inc. Empty folders are not stored.':
      mode==='rename'||isFolder?'Include references are not rewritten. Update them before building.':
      'Use a relative source path such as lib/palette.inc.';
    $('ideFileDialog').showModal();
  }
  function confirmFile(){
    if(!fileOperation)return;
    const {mode,id,group,folder,targets,identity}=fileOperation,previous=files();
    try{
      saveView('primary',primaryId());
      if(identity!==projectContentIdentity(state().project))throw new Error('The workspace changed while this dialog was open. Cancel and try again.');
      const path=$('ideFilePath').value.trim(),project=state().project;
      let entry=project.entryFileId||'main',active=primaryId(),next=previous;
      if(['new','duplicate','new-folder'].includes(mode)){
        if(mode==='new-folder'&&(!folderPath(path)||previous.some(f=>f.path.toLowerCase().startsWith(path.toLowerCase()+'/'))))throw new Error('Choose a new, safe folder path.');
        active=newId();next=[...previous,{id:active,path:mode==='new-folder'?path+'/main.inc':path,source:mode==='duplicate'?getFile(id).source:''}];
      }else if(mode==='rename')next=previous.map(file=>file.id===id?{...file,path}:file);
      else if(mode==='move-folder'){
        if(!folderPath(path)||path.startsWith(folder+'/'))throw new Error('Choose a safe folder path outside the folder being moved.');
        next=previous.map(file=>file.path.startsWith(folder+'/')?{...file,path:path+file.path.slice(folder.length)}:file);
      }else{
        next=previous.filter(file=>!targets.includes(file.id));
        if(targets.includes(entry))entry=$('ideDeleteEntry').value;
        if(targets.includes(active))active=next[0].id;
      }
      if(!next.every(file=>file.path!==WORKSPACE_META&&discoverSyncPath(file.path)))throw new Error('Choose supported source file names and portable folder paths.');
      validateReadMap(new Map(next.map(file=>[file.path,file.source])));
      actions.updateFiles(next,{entryFileId:entry,activeFileId:active});
      $('ideFileDialog').close();fileOperation=null;
      if(mode==='rename')openFile(id,{secondary:group==='secondary'});else openFile(active);
    }catch(error){$('ideFileError').textContent=error.message;}
  }
  $('ideSourceImport').addEventListener('change',async event=>{
    const input=event.target,selected=Array.from(input.files||[]);input.value='';
    if(!selected.length)return;
    const project=state().project,before=projectContentIdentity(project),previous=files();
    try{
      if(previous.length+selected.length>24)throw new Error('Import would exceed the 24-file workspace limit.');
      const known=new Set(previous.map(file=>file.path.toLowerCase())), additions=[];
      for(const file of selected){
        const path=file.name;
        if(path===WORKSPACE_META||!discoverSyncPath(path)||known.has(path.toLowerCase())||file.size>32768)
          throw new Error('Unsupported, duplicate or oversized file: '+path);
        known.add(path.toLowerCase());
        const source=decodeWorkspaceText(new Uint8Array(await file.arrayBuffer()),path).source;
        additions.push({id:newId(),path,source});
      }
      if(before!==projectContentIdentity(state().project))throw new Error('The workspace changed while importing. No files were added.');
      actions.updateFiles([...previous,...additions],{entryFileId:project.entryFileId||'main',activeFileId:additions[0].id});
      openFile(additions[0].id);report('Imported '+additions.length+' source file'+(additions.length===1?'':'s')+'.');
    }catch(error){report(error.message);}
  });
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
  for(const [id,run] of Object.entries({ideNewFile:()=>fileDialog('new'),ideNewFolder:()=>fileDialog('new-folder'),ideFileConfirm:confirmFile,ideFileCancel:()=>{$('ideFileDialog').close();fileOperation=null;},ideSplit:()=>secondaryId?closeSplit():openFile(files().find(file=>file.id!==primaryId())?.id||primaryId(),{secondary:true}),ideCloseSplit:closeSplit,ideReopenFile:()=>openFile(primaryId()),ideWorkspaceReplace:replaceWorkspace,ideUndoWorkspaceReplace:()=>{if(!undoReplace||undoReplace.after!==projectContentIdentity(state().project))return;const previous=undoReplace;undoReplace=null;if(previous.version===1&&state().project.version===1)actions.editFile('main',previous.files[0].source);else actions.updateFiles(previous.files,previous);report('Workspace replacement undone.');sync();},ideSyntaxToggle:()=>{syntax=!syntax;root.classList[syntax?'add':'remove']('syntax-enabled');$('ideSyntaxToggle').setAttribute('aria-pressed',String(syntax));if(syntax){paint('primary');paint('secondary');}}}))$(id).addEventListener('click',run);
  function expandExplorerRoot(expanded){
    $('ideWorkspaceFiles').hidden=!expanded;$('ideExplorerRoot').setAttribute('aria-expanded',String(expanded));
    if(!expanded)closeExplorerActions();
  }
  $('ideExplorerRoot').addEventListener('click',()=>expandExplorerRoot($('ideWorkspaceFiles').hidden));
  $('ideExplorerMore').addEventListener('click',()=>toggleExplorerActions($('ideExplorerActions'),$('ideExplorerMore')));
  $('ideImportSources').addEventListener('click',()=>{closeExplorerActions(true);$('ideSourceImport').click();});
  $('ideSyncOpen').addEventListener('click',()=>closeExplorerActions());
  $('ideExplorerRefresh').addEventListener('click',()=>{fileSignature='';renderFileList(state());});
  $('ideCollapseFolders').addEventListener('click',()=>{
    closeExplorerActions();
    for(const folder of $('ideWorkspaceFiles').querySelectorAll('[data-ide-folder]'))setFolderExpanded(folder,false);
  });
  doc.addEventListener('click',event=>{
    if(activeExplorerActions&&!activeExplorerActions.contains(event.target)&&!explorerActionsAnchor.contains(event.target))closeExplorerActions();
  });
  function leaveExplorer(){closeExplorerActions();actions.showCode?.();activeEditor().focus();}
  const explorerBar=$('ideExplorerMore').parentElement;
  if(explorerBar){const back=makeButton('Editor','Close Explorer and return to editor',leaveExplorer);back.className='ide-explorer-back';back.title='Return to editor (Escape)';explorerBar.append(back);}
  $('ideFilesPane').addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.isComposing||event.defaultPrevented)return;
    event.preventDefault();event.stopPropagation();
    if(activeExplorerActions)closeExplorerActions(true);else leaveExplorer();
  });
  $('ideWorkspaceFiles').addEventListener('keydown',event=>{
    if(event.isComposing||event.defaultPrevented)return;
    const root=$('ideWorkspaceFiles'),items=[...root.querySelectorAll('.ide-file-open,.ide-file-folder-label')].filter(node=>{
      for(let parent=node.parentElement;parent&&parent!==root;parent=parent.parentElement)if(parent.hidden)return false;
      return true;
    });
    const index=items.indexOf(event.target);if(index<0)return;
    const item=items[index],folder=item.classList.contains('ide-file-folder-label')?item.parentElement.parentElement:null;
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
      event.preventDefault();
      if(event.key==='ArrowRight'){
        if(folder&&item.getAttribute('aria-expanded')==='false')setFolderExpanded(folder,true);
        else if(folder)items[index+1]?.focus();
      }else if(folder&&item.getAttribute('aria-expanded')==='true')setFolderExpanded(folder,false);
      else (item.parentElement.parentElement.parentElement.closest('[data-ide-folder]')?.children[0].children[0]||$('ideExplorerRoot')).focus();
      return;
    }
    if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const next=event.key==='Home'?0:event.key==='End'?items.length-1:Math.max(0,Math.min(items.length-1,index+(event.key==='ArrowDown'?1:-1)));
    event.preventDefault();items[next]?.focus();
  });
  $('ideEntryFile').addEventListener('change',()=>{try{actions.updateFiles(files(),{entryFileId:$('ideEntryFile').value,activeFileId:primaryId()});}catch(error){report(error.message);}sync();});
  $('ideSecondaryFile').addEventListener('change',()=>openFile($('ideSecondaryFile').value,{secondary:true}));
  $('ideFindText').addEventListener('input',refreshSearch);$('ideFindCase').addEventListener('change',refreshSearch);$('ideFindScope').addEventListener('change',refreshSearch);
  doc.addEventListener('focusin',event=>{if(event.target===primary||event.target===secondary)setContext(event.target===secondary?'secondary':'primary');});
  for(const [group,editor] of [['primary',primary],['secondary',secondary]]){editor.addEventListener('scroll',()=>{syncScroll(group);saveView(group,group==='secondary'?secondaryId:primaryId());});for(const name of ['select','keyup'])editor.addEventListener(name,()=>saveView(group,group==='secondary'?secondaryId:primaryId()));}
  secondary.addEventListener('input',()=>{if(!secondaryId)return;try{actions.editFile(secondaryId,secondary.value);}catch(error){report(error.message);sync();}});
  $('ideFilePath').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();confirmFile();}});
  $('ideFileDialog').addEventListener('cancel',()=>{fileOperation=null;});root.classList.add('syntax-enabled');sync('initial');
  return {sync,refreshSearch,contextFileId,activeEditor,editorFileId:id=>id===secondary.id?secondaryId:primaryId(),getFile,openFile,openEntry,contextProject(){const current=state(),project=current.project;if(project.version!==2)return project;const id=contextFileId(current);return {...project,activeFileId:id,source:getFile(id,current).source};}};
}
