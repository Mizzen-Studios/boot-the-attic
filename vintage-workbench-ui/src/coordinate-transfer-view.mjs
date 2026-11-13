import {TRANSFER_GOALS} from './coordinate-transfer-goals.mjs';
// An independent transfer task, not a grade or a saved lesson completion.
export function createCoordinateTransferView({document,getState,actions,runProof=async(pair,options)=>(await import('./coordinate-transfer-client.mjs')).runCoordinateTransferProof(pair,options)}){
  const $=id=>document.getElementById(id),root=$('coordinateTransfer');
  let sample=null,pending=null;
  let available=false,original=null,goal=TRANSFER_GOALS[0],generation=0,abort=null,context=null,result=null;
  const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
  const eligible=state=>available&&root.open&&!state.busy&&state.machineId==='gameboy'&&state.buildCurrent&&state.build?.kind==='compiled'&&state.build.source===state.source&&original&&state.build!==original;
  const same=(a,b)=>a&&a.original===original&&a.goalId===goal.id&&a.build===b.build&&a.source===b.source&&b.buildCurrent&&!b.busy&&b.machineId==='gameboy';
  function clear(message=''){
    generation++;abort?.abort();abort=null;context=null;result=null;$('transferOutput').replaceChildren();$('transferCancel').hidden=true;text('transferStatus',message);
  }
  function render(){
    const state=getState();
    if(context&&(!available||!root.open||!same(context,state)))clear('Measurement cleared. The source, build, lesson or goal changed. Rebuild and verify again.');
    root.hidden=!available;
    text('transferGoal',`Place the ghost’s top-left pixel at screen X ${goal.screenX}, Y ${goal.screenY}.`);
    text('transferReady',!original?(state.source===sample?'Build & run the original Ghost Garden first. This practice does not need a lesson prediction.':'Open the original Ghost Garden first. Save experiments before replacing them; normal confirmation still applies.'):state.machineId!=='gameboy'?'Choose Game Boy to continue.':!state.buildCurrent?'Your source changed. Build your attempt before checking it.':state.build===original?'The original is ready. Work out both source values, edit them, then rebuild.':'Check this exact build against the goal. Other source edits and included files are outside this bounded challenge.');
    $('transferVerify').disabled=!eligible(state)||!!abort;
    $('transferBuild').disabled=!available||state.machineId!=='gameboy'||!!state.busy||(!original&&state.source!==sample);
    text('transferBuild',original?'Stop & build my attempt':'Build & run original');
    $('transferOriginal').disabled=!available||state.machineId!=='gameboy'||!!state.busy;
    $('transferEdit').disabled=!available||state.machineId!=='gameboy';
    $('transferView').disabled=!available||state.machineId!=='gameboy';
    $('transferReceipt').disabled=!result;
  }
  function paragraph(parent,value,tag='p'){const node=document.createElement(tag);node.textContent=value;parent.append(node);return node;}
  function show(proof){
    const output=$('transferOutput');output.replaceChildren();
    paragraph(output,`Goal reached: screen X ${proof.goal.screenX}, Y ${proof.goal.screenY}.`,'h4');
    paragraph(output,`Actual no-input replay: OAM X ${proof.edited.final.oamX}, Y ${proof.edited.final.oamY}. Screen position subtracts 8 from X and 16 from Y.`);
    paragraph(output,`${proof.picture.changedPixels} pixels changed, all inside the old and new ghost boxes. Every pixel of the 8×8 box matches after translation. Unrelated cartridge bytes stayed unchanged except the global checksum.`);
    const frames=document.createElement('div');frames.className='transfer-frames';output.append(frames);
    for(const [label,trace] of [['Original',proof.original],['Your attempt',proof.edited]]){
      const figure=document.createElement('figure'),canvas=document.createElement('canvas');canvas.width=160;canvas.height=144;
      canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${label}: measured Game Boy frame, ghost top-left X ${trace.final.oamX-8}, Y ${trace.final.oamY-16}.`);
      figure.append(canvas);paragraph(figure,`${label}: X ${trace.final.oamX-8}, Y ${trace.final.oamY-16}`,'figcaption');frames.append(figure);
      try{const ctx=canvas.getContext('2d');if(!ctx)throw Error();const image=ctx.createImageData(160,144);image.data.set(trace.frame);ctx.putImageData(image,0,0);}catch{paragraph(figure,'Frame drawing unavailable. Numeric measurements are still shown.');}
    }
    const details=document.createElement('details');paragraph(details,'Exact local identities','summary');
    for(const [label,trace] of [['Original',proof.original],['Attempt',proof.edited]])paragraph(details,`${label}\nSource SHA-256: ${trace.identity.sourceSha256}\nNative SHA-256: ${trace.identity.binarySha256}\nWorkspace SHA-256: ${trace.identity.workspaceSha256}\nFrame SHA-256: ${trace.frameSha256}`,'pre');
    paragraph(details,`${proof.runtimeVersion}\nRuntime SHA-256: ${proof.runtimeSha256}\nNo input; ${proof.targetTicks} ticks. Fresh local replays, not live screenshots or physical hardware.`);output.append(details);
    paragraph(output,'You reached a new target. Explain to yourself why the source values differ from the screen coordinates. This measurement does not assess understanding, grade an explanation or save your project.');
  }
  $('transferGoalSelect').replaceChildren(...TRANSFER_GOALS.map(item=>{const option=document.createElement('option');option.value=item.id;option.textContent=`X ${item.screenX}, Y ${item.screenY}`;return option;}));
  $('transferGoalSelect').value=goal.id;
  $('transferGoalSelect').addEventListener('change',()=>{const next=TRANSFER_GOALS.find(item=>item.id===$('transferGoalSelect').value);if(!next)return;goal=next;clear('New target selected. Your source and live game are unchanged.');render();});
  root.addEventListener('toggle',()=>{if(!root.open)clear();render();});
  $('transferOriginal').addEventListener('click',async()=>{const state=getState();if(!available||state.machineId!=='gameboy'||state.busy)return;clear();await actions.loadSample();render();});
  $('transferEdit').addEventListener('click',()=>{if(!available||getState().machineId!=='gameboy')return;actions.focusSource();});
  $('transferBuild').addEventListener('click',async()=>{const state=getState();if(!available||state.machineId!=='gameboy'||state.busy||(!original&&state.source!==sample))return;clear();await actions.build();render();});
  $('transferView').addEventListener('click',()=>{if(available&&getState().machineId==='gameboy')actions.viewMachine();});
  $('transferVerify').addEventListener('click',async()=>{
    const state=getState();if(!eligible(state)||abort)return;
    clear();context={build:state.build,source:state.source,original,goalId:goal.id};const captured=context,token=generation;abort=new AbortController();const signal=abort.signal;
    $('transferCancel').hidden=false;text('transferStatus','Measuring fresh no-input replays. Your live game and source are unchanged.');render();
    try{
      const proof=await runProof({original,edited:state.build,goalId:goal.id},{signal});
      if(token!==generation||signal.aborted||!available||!root.open||!same(captured,getState()))return;
      result=proof;show(proof);text('transferStatus','Verified locally: your exact source and cartridge reached the new coordinate target.');
    }catch(error){if(token===generation&&!signal.aborted)text('transferStatus',`Not verified: ${error.message||'local replay failed'}. No predicted result is substituted.`);}
    finally{if(token===generation){abort=null;$('transferCancel').hidden=true;render();}}
  });
  $('transferCancel').addEventListener('click',()=>{clear('Measurement cancelled. Your live game is unchanged.');render();$('transferVerify').focus();});
  $('transferReceipt').addEventListener('click',()=>{
    if(!result||!same(context,getState())){render();return;}
    const {recipe,goal,picture,differences,runtimeVersion,runtimeSha256,targetTicks,input}=result;
    const trace=value=>({identity:value.identity,frameSha256:value.frameSha256,final:value.final});
    actions.downloadTransfer?.({format:'second-life-coordinate-transfer',version:1,recipe,goal,picture,differences,runtimeVersion,runtimeSha256,targetTicks,input,original:trace(result.original),edited:trace(result.edited),scope:'Fresh local no-input emulator measurements. Not a grade, a physical-hardware test or editable source. Verify the download arrived on disk.'});
  });
  return {refresh({visible}){available=!!visible;render();},close(){available=false;clear();render();},observe(type,event={}){
    if(type==='sample'&&event.machineId==='gameboy'&&typeof event.source==='string'){
      if(sample!==event.source){sample=event.source;original=null;pending=null;clear();}render();return;
    }
    const state=getState(),build=event.build;
    if(!['started','frame'].includes(type)||event.machineId!=='gameboy'||state.machineId!=='gameboy'||!Number.isInteger(event.epoch)||build!==state.build||!state.buildCurrent||build?.kind!=='compiled'||build.source!==sample||state.source!==sample)return;
    if(!pending||pending.build!==build||pending.epoch!==event.epoch)pending={build,epoch:event.epoch,started:false,frame:false};
    pending[type]=true;
    if(pending.started&&pending.frame){original=build;render();}
  }};
}
