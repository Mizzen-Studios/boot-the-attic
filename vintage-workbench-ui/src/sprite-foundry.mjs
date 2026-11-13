import {createFoundryPixels,encodeFoundryTile,formatFoundryAssembly,generateFoundrySource,serializeFoundryDrawing,parseFoundryDrawing} from './sprite-foundry-core.mjs';
import {createProject,serializeProject} from './project-state.js';
import {generateWorldSource,WORLD_TARGETS,WORLD_DETAILS} from './world-foundry-core.mjs';
import {createWorldFoundry} from './world-foundry-view.mjs';
import {createFoundryPixelView} from './foundry-pixel-view.mjs';

/** Original art → two genuine assembly layouts. No build, upload or save on open. */
export function createSpriteFoundry({document:doc=document,getState,actions,onOpen=()=>{}}) {
  const $=id=>doc.getElementById(id),cells=[];
  let pixels=createFoundryPixels(),paint=3,cursor=0,target='gameboy',opened=false;
  let revision=0,intent=0,pending=false,applying=false,prepared=null;
  const history=[pixels.slice()];let historyAt=0;
  const targetNames={gameboy:'Game Boy',nes:'NES',c64:'Commodore 64',spectrum:'ZX Spectrum 48K',atari:'Atari 800',atari2600:'Atari 2600',dos:'DOS PC'};
  const name=()=>targetNames[target]||target;
  let targetOptions='gameboy,nes';
  const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
  const note=value=>text('foundryStatus',value);
  const proofView=createFoundryPixelView({document:doc,getDrawing:()=>({pixels,cursor,revision,opened,busy:applying||!!getState().busy}),selectPixel:index=>{cursor=index;render();},download:actions.download,prepareKiro:actions.prepareKiro,getPlaybackState:getState,chooseMachine:actions.chooseMachine,playMeasured:actions.playMeasured});
  const worldEditor=createWorldFoundry({document:doc,getPixels:()=>pixels,setPixels:next=>change(next),getRevision:()=>revision,isOpen:()=>opened,isBusy:()=>applying,onChange:()=>{invalidate();note('Composition changed. Review fresh source when ready.');render();},download:actions.download,getPlaybackState:getState,chooseMachine:actions.chooseMachine,playVerified:actions.playVerifiedWorld});
  function invalidate(){revision++;intent++;pending=false;prepared=null;$('foundryReview').hidden=true;$('foundrySource').value='';}
  function change(next,message){
    if(applying)return;
    if(next.every((v,i)=>v===pixels[i]))return;
    pixels=next.slice();history.splice(historyAt+1);history.push(pixels.slice());
    if(history.length>100)history.shift();historyAt=history.length-1;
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
    $('foundryUndo').disabled=applying||historyAt===0;$('foundryRedo').disabled=applying||historyAt===history.length-1;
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
    $('foundryChoose').hidden=!wrongMachine;$('foundryChoose').disabled=applying||!!state.busy;
    text('foundryChoose',`Choose ${name()} machine`);
    $('foundryOpen').disabled=!prepared||applying||!!state.busy||wrongMachine;
    $('foundryDownload').disabled=!prepared||applying;
    $('foundryExport').disabled=applying;
    text('foundryOpen',wrongMachine?`Choose ${name()} before applying`:`Replace ${state.entryPath||'build entry'} source`);text('foundryDownload',`Download ${name()} project`);
  }
  function setOpen(value,{restoreFocus=false}={}){
    opened=!!value;
    if(opened){actions.releaseKeyboard();onOpen();}
    else {intent++;pending=false;worldEditor.cancelPendingImport();proofView.clear();}
    render();if(opened)$('foundryPaint').focus();else if(restoreFocus)$('foundryToggle').focus();
  }
  $('foundryToggle').addEventListener('click',()=>setOpen(!opened,{restoreFocus:opened}));
  $('foundryClose').addEventListener('click',()=>setOpen(false,{restoreFocus:true}));
  $('foundryPaint').addEventListener('change',()=>{const value=Number($('foundryPaint').value);if(Number.isInteger(value)&&value>=0&&value<=3)paint=value;});
  $('foundryTarget').addEventListener('change',()=>{
    if(applying||!(worldEditor.enabled?WORLD_TARGETS:['gameboy','nes']).includes($('foundryTarget').value))return;
    target=$('foundryTarget').value;invalidate();note('Target selected. Your drawing, open source and running machine are unchanged.');render();
  });
  $('foundryReset').addEventListener('click',()=>{if(!applying)change(createFoundryPixels($('foundryPreset').value),'Preset loaded. Undo restores your previous drawing.');});
  $('foundryFlip').addEventListener('click',()=>change(pixels.map((_,i)=>pixels[Math.floor(i/8)*8+7-i%8]),'Drawing mirrored horizontally.'));
  $('foundryRotate').addEventListener('click',()=>change(pixels.map((_,i)=>pixels[(7-i%8)*8+Math.floor(i/8)]),'Drawing rotated clockwise.'));
  for(const [id,step] of [['foundryUndo',-1],['foundryRedo',1]])$(id).addEventListener('click',()=>{
    const next=historyAt+step;if(applying||next<0||next>=history.length)return;
    historyAt=next;pixels=history[next].slice();invalidate();note(step<0?'Drawing edit undone.':'Drawing edit restored.');render();
  });
  $('foundryPrepare').addEventListener('click',async()=>{
    if(pending||applying)return;
    const job=++intent,version=revision,machine=target,drawing=pixels.slice();pending=true;prepared=null;
    $('foundryReview').hidden=true;note(worldEditor.enabled?'Generating your original native world locally…':'Reading the bundled original homebrew template locally…');render();
    try{
      const result=worldEditor.enabled?generateWorldSource(machine,drawing,worldEditor.snapshot()):await generateFoundrySource(machine,drawing,await actions.readTemplate(machine));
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
    const version=revision,job=++intent;pending=false;render();
    try{
      if(file.size>4096)throw Error('Choose a Sprite Foundry drawing under 4 KiB.');
      const drawing=parseFoundryDrawing(await file.text());
      if(job!==intent||version!==revision||!opened)return;
      change(drawing,'Drawing imported locally. Undo restores your previous pixels. Source and runtime are unchanged.');
    }catch(error){if(job===intent)note('Drawing not imported: '+error.message);}
    finally{if(job===intent||revision!==version)event.target.value='';}
  });
  $('foundryPanel').addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing){event.preventDefault();event.stopPropagation();setOpen(false,{restoreFocus:true});}});
  note('Draw one character for two real consoles. Nothing changes in your source until you explicitly apply prepared source.');
  render();return {setOpen,refresh:render,snapshot:()=>({pixels:pixels.slice(),target,opened,pending,prepared:prepared?.project||null,world:worldEditor.snapshot(),worldEnabled:worldEditor.enabled})};
}
