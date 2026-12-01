import {SnapshotHistory} from './snapshot-history.mjs';
import {createFoundryPixels,encodeFoundryTile,formatFoundryAssembly,generateFoundrySource,serializeFoundryDrawing,parseFoundryDrawing} from './sprite-foundry-core.mjs';
import {createProject,serializeProject} from './project-state.js';
import {generateWorldSource,WORLD_TARGETS,WORLD_DETAILS} from './world-foundry-core.mjs';
import {createWorldFoundry} from './world-foundry-view.mjs';
import {createFoundryPixelView} from './foundry-pixel-view.mjs';

/** Original art → two genuine assembly layouts. No build, upload or save on open. */
export function createSpriteFoundry({document:doc=document,getState,actions,onOpen=()=>{}}) {
  const $=id=>doc.getElementById(id),cells=[];
  let pixels=createFoundryPixels(),paint=3,cursor=0,target='gameboy',opened=false,targetChosen=false;
  let revision=0,intent=0,pending=false,applying=false,prepared=null;
  // Build & play is separate from review/apply. It owns only this status and one abortable job.
  let playJob=0,playAbort=null,playState='idle',playMessage='',playOrigin=null;
  // Optional source lane: session-only links {id,path,design} per project, mode and target.
  // Files are always resolved by ID through the workspace; nothing is created without a click.
  const links=new Map();let creating=false,sourceMessage='';
  const history=new SnapshotHistory(pixels,value=>value.slice());
  const targetNames={gameboy:'Game Boy',nes:'NES',c64:'Commodore 64',spectrum:'ZX Spectrum 48K',atari:'Atari 800',atari2600:'Atari 2600',dos:'DOS PC'};
  const name=()=>targetNames[target]||target;
  let targetOptions='gameboy,nes';
  const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
  const note=value=>text('foundryStatus',value);
  const proofView=createFoundryPixelView({document:doc,getDrawing:()=>({pixels,cursor,revision,opened,busy:applying||!!getState().busy}),selectPixel:index=>{cursor=index;render();},download:actions.download,prepareKiro:actions.prepareKiro,getPlaybackState:getState,chooseMachine:actions.chooseMachine,playMeasured:actions.playMeasured});
  const worldEditor=createWorldFoundry({document:doc,getPixels:()=>pixels,setPixels:next=>change(next),getRevision:()=>revision,isOpen:()=>opened,isBusy:()=>applying,onChange:()=>{invalidate();note('Composition changed. Review fresh source when ready.');render();},download:actions.download,getPlaybackState:getState,chooseMachine:actions.chooseMachine,playVerified:actions.playVerifiedWorld});
  function invalidate(){revision++;intent++;pending=false;prepared=null;sourceMessage='';$('foundryReview').hidden=true;$('foundrySource').value='';cancelPlay();}
  // Supersedes a pending build. A preview that already started keeps running; only its label changes.
  function cancelPlay(reason='Build cancelled because your drawing, map or target changed. Press Build & play to try again.'){
    const building=playState==='building';
    playJob++;playAbort?.abort();playAbort=null;
    if(building){playState='cancelled';playMessage=reason;}
    else if(playState==='started'&&!playOrigin?.file)playMessage='A preview from your earlier drawing and map is on the vintage screen. Press Build & play to refresh it.';
  }
  // One source-preparation path for review and for Build & play. World source is synchronous.
  function prepareSource(machine,drawing,world){
    return world?generateWorldSource(machine,drawing,world):(async()=>generateFoundrySource(machine,drawing,await actions.readTemplate(machine)))();
  }
  const mode=()=>worldEditor.enabled?'world':'sprite';
  const linkKey=(state=getState())=>JSON.stringify([state.projectKey??'',mode(),target]);
  const designKey=()=>JSON.stringify([mode(),target,pixels,worldEditor.enabled?worldEditor.snapshot():null]);
  // Current link state. A renamed file keeps its ID, so the path is refreshed from the workspace.
  function linkedFile(state=getState()){
    const link=links.get(linkKey(state));if(!link)return null;
    const file=actions.findSourceFile?.(link.id);
    if(!file)return {missing:true,path:link.path};
    link.path=file.path;
    return {id:file.id,path:file.path,diverged:link.design!==designKey()};
  }
  // Explicit only: generates the same assembly as Build & play, then asks the workspace to add a new file.
  async function createSourceFile(){
    const state=getState();
    if(!opened||applying||creating||state.busy||playState==='building'||state.machineId!==target||!actions.createSourceFile)return;
    const machine=target,version=revision,drawing=pixels.slice(),world=worldEditor.enabled?worldEditor.snapshot():null,key=linkKey(state),design=designKey();
    creating=true;sourceMessage='Generating source from your design…';render();
    try{
      const made=await prepareSource(machine,drawing,world);
      const now=getState();
      if(version!==revision||!opened||target!==machine||now.machineId!==machine||linkKey(now)!==key||now.busy){sourceMessage='Not created: the design, target or project changed. Press again.';return;}
      const file=actions.createSourceFile({machineId:machine,kind:world?'world':'sprite',source:made.source});
      links.set(key,{id:file.id,path:file.path,design});
      sourceMessage=`Created ${file.path}. Build entry and other files unchanged.`;
    }catch(error){sourceMessage=`Source file not created: ${String(error?.message||error).replace(/[.\s]+$/,'')}.`;}
    finally{creating=false;render();}
  }
  function openSourceFile(){
    const linked=linkedFile();
    if(linked&&!linked.missing){actions.openSourceFile?.(linked.id);sourceMessage=`Opened ${linked.path}.`;render();}
    else void createSourceFile();
  }
  function renderSource(state,wrongMachine){
    if(!$('foundrySourceOpen'))return;
    const linked=linkedFile(state),live=linked&&!linked.missing,blocked=creating||playState==='building'||applying||!!state.busy||wrongMachine;
    text('foundrySourceOpen',live?'Open source file':'Create source file');
    $('foundrySourceOpen').disabled=blocked;
    $('foundrySourcePlay').hidden=!live;$('foundrySourcePlay').disabled=blocked;
    if(live)text('foundrySourcePlay',`Play ${linked.path}`);
    $('foundrySourceFresh').hidden=!live||!linked.diverged;$('foundrySourceFresh').disabled=blocked;
    const origin=playOrigin?`${playState==='building'?'Building':playState==='started'?'Running':'Last'}: ${playOrigin.source} · ${playOrigin.target}`:`Build & play uses: Design snapshot · ${name()}`;
    const link=linked?.missing?`${linked.path} was deleted or replaced. Create source file makes a new one.`:live?(linked.diverged?`Design changed since ${linked.path} was created. The file is not regenerated.`:`Linked: ${linked.path} · ${name()}`):'No source file linked. Optional.';
    text('foundrySourceStatus',[sourceMessage,link].filter(Boolean).join(' '));
    text('foundrySourceOrigin',origin);
  }
  function change(next,message){
    if(applying)return;
    if(next.every((v,i)=>v===pixels[i]))return;
    pixels=next.slice();history.record(pixels);
    invalidate();note(message||'Drawing changed. Prepare a new source project when ready.');render();
  }
  function focusCell(index){cursor=Math.max(0,Math.min(63,index));render();cells[cursor].focus();}
  function renderCells(){cells.forEach((cell,index)=>{
    cell.tabIndex=index===cursor?0:-1;cell.dataset.shade=String(pixels[index]);
    cell.textContent=String(pixels[index]);cell.disabled=applying;
    cell.setAttribute('aria-label',`Row ${Math.floor(index/8)+1}, column ${index%8+1}, index ${pixels[index]}${pixels[index]===0?', transparent':''}`);
  });}
  for(let y=0;y<8;y++){
    const row=doc.createElement('div');row.setAttribute('role','row');row.className='foundry-grid-row';
    for(let x=0;x<8;x++){
      const i=y*8+x,cell=doc.createElement('button');cell.type='button';cell.setAttribute('role','gridcell');
      cell.addEventListener('focus',()=>{cursor=i;render();});
      cell.addEventListener('click',()=>{cursor=i;const next=pixels.slice();next[i]=paint;change(next);});
      cell.addEventListener('keydown',event=>{
        if(event.isComposing||applying||event.metaKey||event.altKey||(event.ctrlKey&&!['Home','End'].includes(event.key)))return;
        const destinations={ArrowLeft:y*8+Math.max(0,x-1),ArrowRight:y*8+Math.min(7,x+1),ArrowUp:Math.max(0,y-1)*8+x,ArrowDown:Math.min(7,y+1)*8+x,Home:event.ctrlKey?0:y*8,End:event.ctrlKey?63:y*8+7};
        if(Object.hasOwn(destinations,event.key)){event.preventDefault();focusCell(destinations[event.key]);}
        else if(/^[0-3]$/.test(event.key)){event.preventDefault();paint=Number(event.key);$('foundryPaint').value=String(paint);const next=pixels.slice();next[i]=paint;change(next);}
      });
      cells.push(cell);row.append(cell);
    }
    $('foundryGrid').append(row);
  }
  function renderPlay(state,wrongMachine){
    if(!$('foundryPlay'))return;
    const building=playState==='building',machineName=targetNames[state.machineId]||state.machineId;
    text('foundryPlay',`Build & play on ${name()}`);
    $('foundryPlay').disabled=building||applying||!!state.busy||wrongMachine;
    $('foundryPlay').setAttribute('aria-busy',String(building));
    $('foundryPlayChoose').hidden=!wrongMachine||building;$('foundryPlayChoose').disabled=applying||!!state.busy;
    text('foundryPlayChoose',`Choose ${name()}`);
    $('foundryPlayCancel').hidden=!building;
    text('foundryTargetNote',worldEditor.enabled?'The playable signal quest can run on all seven machines.':'Sprite demos support Game Boy and NES. Choose Playable signal quest to target the other five machines.');
    text('foundryPlayStatus',building?playMessage:wrongMachine?`${machineName} is on the desk. Choose ${name()}, then build and play.`:playState==='idle'?`Ready. Builds a fresh snapshot of your drawing${worldEditor.enabled?' and map':''} and starts it on the vintage screen.`:playMessage);
  }
  async function play(fromFile=false){
    const state=getState();
    if(!opened||applying||creating||state.busy||playState==='building'||state.machineId!==target)return;
    const linked=fromFile?linkedFile(state):null;
    if(fromFile&&(!linked||linked.missing))return;
    const machine=target,version=revision,drawing=pixels.slice(),world=worldEditor.enabled?worldEditor.snapshot():null,label=name();
    const job=++playJob,controller=new AbortController();
    playOrigin=Object.freeze({source:linked?linked.path:'Design snapshot',target:label,file:!!linked});
    playAbort=controller;playState='building';playMessage=linked?`Building ${linked.path} for ${label}… The build entry and other files are not changed.`:`Building for ${label}… Your drawing and source files are not changed.`;render();
    const current=()=>job===playJob&&version===revision&&opened&&target===machine&&!controller.signal.aborted;
    let outcome=null;
    try{
      if(linked)outcome=await actions.playFoundry({machineId:machine,fileId:linked.id,kind:world?'world':'sprite'},{signal:controller.signal,isCurrent:current});
      else{
        const made=await prepareSource(machine,drawing,world);
        if(!current())return;
        outcome=await actions.playFoundry({machineId:machine,source:made.source,kind:world?'world':'sprite'},{signal:controller.signal,isCurrent:current});
      }
    }catch(error){
      if(job===playJob){
        if(controller.signal.aborted||error?.name==='AbortError'){playState='cancelled';playMessage='Cancelled. Nothing new was started.';}
        else{playState='failed';playMessage=`Not started: ${String(error?.message||error).replace(/[.\s]+$/,'')}. ${linked?'Your files are unchanged. Fix the source, then play again.':'Your drawing and source files are unchanged. Press Build & play to retry.'}`;}
      }
    }finally{
      const started=outcome?.status==='started';
      if(started&&job===playJob){playState='started';playMessage=linked?`Started ${linked.path} on ${label}. Build entry and saved projects are unchanged. Use Back to Create to edit.`:`Started on ${label}. Your drawing, source files and saved projects are unchanged. Use Back to Create to edit.`;}
      else if(started&&playState!=='building'){playState='started';playMessage='A preview from your earlier drawing and map is on the vintage screen. Press Build & play to refresh it.';}
      else if(!started&&job===playJob&&playState==='building'){playState='cancelled';playMessage=outcome?.message||'Cancelled. Nothing new was started.';}
      if(job===playJob)playAbort=null;
      render();
    }
  }
  function render(){
    $('foundryPanel').hidden=!opened;$('foundryToggle').setAttribute('aria-expanded',String(opened));
    $('workbenchScreen').classList[opened?'add':'remove']('foundry-open');
    const allowedTargets=worldEditor.enabled?WORLD_TARGETS:['gameboy','nes'];
    if(!allowedTargets.includes(target)){target='gameboy';invalidate();}
    if(targetOptions!==allowedTargets.join(',')){
      $('foundryTarget').replaceChildren(...allowedTargets.map(id=>{const option=doc.createElement('option');option.value=id;option.textContent=targetNames[id]||id;return option;}));
      targetOptions=allowedTargets.join(',');
    }
    $('foundryTarget').value=target;
    proofView.refresh();worldEditor.render();
    if(!opened)return;
    renderCells();
    $('foundryUndo').disabled=applying||!history.canUndo;$('foundryRedo').disabled=applying||!history.canRedo;
    for(const id of ['foundryPaint','foundryTarget','foundryPreset','foundryReset','foundryFlip','foundryRotate','foundryImport'])$(id).disabled=applying;
    text('foundryPixelBits',`Selected pixel: row ${Math.floor(cursor/8)+1}, column ${cursor%8+1}, index ${pixels[cursor]}. Bit ${7-cursor%8}: low plane = ${pixels[cursor]&1}, high plane = ${pixels[cursor]>>1}. Game Boy byte offsets ${2*Math.floor(cursor/8)} and ${2*Math.floor(cursor/8)+1}; NES offsets ${Math.floor(cursor/8)} and ${Math.floor(cursor/8)+8} (zero-based).`);
    text('foundryCount',`${pixels.filter(v=>v!==0).length} of 64 pixels visible · ${['gameboy','nes'].includes(target)?'each native tile is 16 bytes.':'native size and colour conversion depend on the selected target.'}`);
    for(const id of ['gameboy','nes']){
      const bytes=encodeFoundryTile(pixels,id);
      text(id==='gameboy'?'foundryGbBytes':'foundryNesBytes',Array.from(bytes,v=>v.toString(16).toUpperCase().padStart(2,'0')).join(' '));
    }
    text('foundryTargetDetails',worldEditor.enabled?`${WORLD_DETAILS[target].controls} ${WORLD_DETAILS[target].artwork}`:'Sprite demo: arrows move, A / Z changes the background palette. Native palettes differ.');
    text('foundryAssembly',['gameboy','nes'].includes(target)?formatFoundryAssembly(pixels,target):'Review the full generated source below for this target’s native tile representation.');
    text('foundryPrepare',pending?'Preparing source…':`Review ${name()} source`);
    $('foundryPrepare').disabled=pending||applying;
    const state=getState(),wrongMachine=state.machineId!==target;
    renderPlay(state,wrongMachine);renderSource(state,wrongMachine);
    $('foundryChoose').hidden=!wrongMachine;$('foundryChoose').disabled=applying||!!state.busy;
    text('foundryChoose',`Choose ${name()} machine`);
    $('foundryOpen').disabled=!prepared||applying||!!state.busy||wrongMachine;
    $('foundryDownload').disabled=!prepared||applying;
    $('foundryExport').disabled=applying;
    text('foundryOpen',wrongMachine?`Choose ${name()} before applying`:`Replace ${state.entryPath||'build entry'} source`);text('foundryDownload',`Download ${name()} project`);
  }
  function setOpen(value,{restoreFocus=false}={}){
    opened=!!value;
    if(opened){
      // First opening follows the desk machine when this mode can build for it. Later reopenings keep the user's choice.
      if(!targetChosen){
        targetChosen=true;
        const machine=getState().machineId;
        if((worldEditor.enabled?WORLD_TARGETS:['gameboy','nes']).includes(machine)&&machine!==target){target=machine;invalidate();}
      }
      actions.releaseKeyboard();onOpen();
    }
    else {intent++;pending=false;cancelPlay('Build cancelled because Create was closed. Nothing new was started.');worldEditor.cancelPendingImport();proofView.clear();}
    render();if(opened)$('foundryPaint').focus();else if(restoreFocus)$('foundryToggle').focus();
  }
  $('foundryToggle').addEventListener('click',()=>setOpen(!opened,{restoreFocus:opened}));
  $('foundryClose').addEventListener('click',()=>setOpen(false,{restoreFocus:true}));
  $('foundryPaint').addEventListener('change',()=>{const value=Number($('foundryPaint').value);if(Number.isInteger(value)&&value>=0&&value<=3)paint=value;});
  $('foundryTarget').addEventListener('change',()=>{
    if(applying||!(worldEditor.enabled?WORLD_TARGETS:['gameboy','nes']).includes($('foundryTarget').value))return;
    target=$('foundryTarget').value;targetChosen=true;invalidate();note('Target selected. Your drawing, open source and running machine are unchanged.');render();
  });
  $('foundryReset').addEventListener('click',()=>{if(!applying)change(createFoundryPixels($('foundryPreset').value),'Preset loaded. Undo restores your previous drawing.');});
  $('foundryFlip').addEventListener('click',()=>change(pixels.map((_,i)=>pixels[Math.floor(i/8)*8+7-i%8]),'Drawing mirrored horizontally.'));
  $('foundryRotate').addEventListener('click',()=>change(pixels.map((_,i)=>pixels[(7-i%8)*8+Math.floor(i/8)]),'Drawing rotated clockwise.'));
  for(const [id,step] of [['foundryUndo',-1],['foundryRedo',1]])$(id).addEventListener('click',()=>{
    if(applying)return;
    const previous=history.move(step);if(previous===null)return;
    pixels=previous;invalidate();note(step<0?'Drawing edit undone.':'Drawing edit restored.');render();
  });
  $('foundryPrepare').addEventListener('click',async()=>{
    if(pending||applying)return;
    const job=++intent,version=revision,machine=target,drawing=pixels.slice();pending=true;prepared=null;
    $('foundryReview').hidden=true;note(worldEditor.enabled?'Generating your original native world locally…':'Reading the bundled original homebrew template locally…');render();
    try{
      const world=worldEditor.enabled?worldEditor.snapshot():null,made=prepareSource(machine,drawing,world),result=world?made:await made;
      if(job!==intent||version!==revision||target!==machine||!opened)return;
      const project=Object.freeze({...createProject(machine,result.source),name:worldEditor.enabled?'World Foundry':'Sprite Foundry'});
      prepared={project,revision:version};$('foundrySource').value=result.source;$('foundryReview').hidden=false;
      text('foundryReviewNote',worldEditor.enabled?`${name()} · original 16×12 native game · ${result.signalCount} signals, wall collision, locked exit and victory. ${WORLD_DETAILS[target].controls} ${WORLD_DETAILS[target].artwork} Generated source, not yet compiled or running.`:`${name()} · ${result.templateName} · your 16 tile bytes replace the moving character only. This is generated source, not compiled or running output.`);
      note('Source ready to review. Apply it to the selected machine’s build entry or download an editable project. Building is a separate action.');
    }catch(error){if(job===intent)note('Source not prepared: '+error.message);}
    finally{if(job===intent){pending=false;render();}}
  });
  $('foundryDownload').addEventListener('click',()=>{
    if(!prepared||applying)return;
    actions.download(new Blob([serializeProject(prepared.project)],{type:'application/json'}),`${worldEditor.enabled?'world':'sprite'}-foundry-${target}.second-life.json`);
    note('Editable source project download started. It is not a cartridge or emulator snapshot. Your open source is unchanged.');
  });
  $('foundryChoose').addEventListener('click',()=>{if(!applying&&!getState().busy)actions.chooseMachine(target);});
  // Switching machines is always this explicit request; it never builds, and the user presses Build & play afterwards.
  $('foundryPlayChoose')?.addEventListener('click',()=>{if(!applying&&!getState().busy&&playState!=='building')actions.chooseMachine(target);});
  $('foundryPlay')?.addEventListener('click',()=>{void play();});
  $('foundrySourceOpen')?.addEventListener('click',openSourceFile);
  $('foundrySourcePlay')?.addEventListener('click',()=>{void play(true);});
  // New sibling file from the current design. The previously linked file stays in the workspace.
  $('foundrySourceFresh')?.addEventListener('click',()=>{void createSourceFile();});
  $('foundryPlayCancel')?.addEventListener('click',()=>{if(playState!=='building')return;cancelPlay('Cancelled. Nothing new was started.');render();});
  $('foundryOpen').addEventListener('click',async()=>{
    if(!prepared||applying||getState().busy||getState().machineId!==target)return;
    const candidate=prepared;applying=true;render();
    try{
      const loaded=await actions.applySource(candidate.project);
      note(loaded?'Source applied to the build entry. Stop the old run if needed, then Build & run and view the vintage screen. Save/export source and the compiled native program separately.':'Apply cancelled. Your drawing and prepared source are kept.');
    }catch(error){note('Source not applied: '+error.message);}
    finally{applying=false;render();}
  });
  $('foundryExport').addEventListener('click',()=>{
    if(applying)return;
    actions.download(new Blob([serializeFoundryDrawing(pixels)],{type:'application/json'}),'sprite-foundry.sprite.json');
    note('Drawing download started. Keep this file to edit the pixels again. A started download does not verify a saved file.');
  });
  $('foundryImport').addEventListener('change',async event=>{
    const file=event.target.files?.[0];if(!file||applying)return;
    event.target.value=''; // Keep the captured File, and allow the same file to be chosen again.
    const version=revision,job=++intent;pending=false;render();
    try{
      if(file.size>4096)throw Error('Choose a Sprite Foundry drawing under 4 KiB.');
      const drawing=parseFoundryDrawing(await file.text());
      if(job!==intent||version!==revision||!opened)return;
      change(drawing,'Drawing imported locally. Undo restores your previous pixels. Source and runtime are unchanged.');
    }catch(error){if(job===intent)note('Drawing not imported: '+error.message);}
  });
  $('foundryPanel').addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopPropagation();setOpen(false,{restoreFocus:true});}});
  note('Draw one character for two real consoles. Nothing changes in your source until you explicitly apply prepared source.');
  render();return {setOpen,refresh:render,focusPlay:()=>$('foundryPlay')?.focus({preventScroll:true}),snapshot:()=>({pixels:pixels.slice(),target,opened,pending,play:playState,origin:playOrigin,sourceFile:linkedFile(),prepared:prepared?.project||null,world:worldEditor.snapshot(),worldEnabled:worldEditor.enabled})};
}
