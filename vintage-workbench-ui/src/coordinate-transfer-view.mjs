import {TRANSFER_GOALS} from './coordinate-transfer-goals.mjs';
// The Challenge owns one generated, editable workspace file (durable ID lesson-coordinate-transfer--<uuid32>).
// It never uses the build entry, an imported file, the Guided lesson's file or a same-name file.
// `byteEvidence` asks the host to keep the exact program, workspaceSha256, compilerVersion and debugInfo
// from the same detached compile, only for this lesson.
export const TRANSFER_LESSON=Object.freeze({id:'coordinate-transfer',machineId:'gameboy',machine:'Game Boy',title:'Coordinate transfer challenge',
  sample:'./examples/ghost-garden.asm',from:'DEF START_X EQU 80',to:'DEF START_X EQU 96',requiresWorkspace:false,byteEvidence:true});
// An independent transfer task.
const TRANSFER_NO_PROJECT=Symbol('no project yet');
export function createCoordinateTransferView({document,getState:readState,actions,runProof=async(pair,options)=>(await import('./coordinate-transfer-client.mjs')).runCoordinateTransferProof(pair,options)}){
  const $=id=>document.getElementById(id),root=$('coordinateTransfer');
  const getState=()=>readState(TRANSFER_LESSON);
  const fileOf=state=>state?.lessonFileSupported===true&&state.lessonFileMissing!==true&&state.lessonFile&&typeof state.lessonFile.id==='string'&&state.lessonFile.id?state.lessonFile:null;
  // A build counts only when it is this Challenge file's own detached projection, made in the current
  // project (same reset boundary). A copied file ID in another project never matches.
  const ownBuild=(build,file,state)=>!!file&&build?.kind==='compiled'&&build.lessonId===TRANSFER_LESSON.id&&build.fileId===file.id&&build.projectId===state?.projectId;
  let sample=null,pending=null,seenProject=TRANSFER_NO_PROJECT;
  let available=false,original=null,originalFile=null,goal=TRANSFER_GOALS[0],generation=0,abort=null,context=null,result=null,launching=false,launchToken=0;
  const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
  const openLabel=$('transferOriginal').textContent;
  const eligible=state=>{const file=fileOf(state);return available&&root.open&&!state.busy&&!launching&&state.machineId==='gameboy'&&!!file&&!!original&&file.id===originalFile&&ownBuild(state.build,file,state)&&state.buildCurrent&&state.build.source===state.source&&state.build!==original;};
  const same=(a,b)=>{const file=fileOf(b);return a&&file&&a.fileId===file.id&&a.projectId===b.projectId&&a.original===original&&a.goalId===goal.id&&a.build===b.build&&a.source===b.source&&b.buildCurrent&&!b.busy&&b.machineId==='gameboy';};
  function clear(message=''){
    generation++;abort?.abort();abort=null;context=null;result=null;$('transferOutput').replaceChildren();$('transferCancel').hidden=true;text('transferStatus',message);
  }
  function render(){
    const state=getState(),file=fileOf(state);
    // Everything here belongs to one project. A different project (switch, load, initialize) drops the
    // baseline, the pending run and the canonical sample even if it contains a file with the same ID.
    // Editing this project's own file never changes the identity.
    if(seenProject!==state.projectId){
      const first=seenProject===TRANSFER_NO_PROJECT;seenProject=state.projectId;
      if(!first){sample=null;original=null;originalFile=null;pending=null;clear('The project changed. Open the original in this project and run it again.');}
    }
    // A baseline belongs to one Challenge file. A missing, deleted or recreated file leaves it stale.
    if(original&&(!file||file.id!==originalFile)){original=null;originalFile=null;pending=null;clear('The Challenge file changed or is missing. Open the original and run it again.');}
    if(context&&(!available||!root.open||!same(context,state)))clear('Measurement cleared. The source, build, lesson or goal changed. Rebuild and verify again.');
    root.hidden=!available;
    const canReset=!!file&&sample!==null&&state.source!==sample&&typeof actions.resetLessonFile==='function';
    text('transferOriginal',canReset?'Reset file to original':openLabel);
    text('transferGoal',`Place the ghost’s top-left pixel at screen X ${goal.screenX}, Y ${goal.screenY}.`);
    text('transferReady',state.machineId!=='gameboy'?'Choose Game Boy to continue.':!file?'Open the original Ghost Garden file first. This adds a separate Challenge file; your build entry is unchanged.':!original?(state.source===sample?'Build & run the original Challenge file first.':'Open the original Ghost Garden first: this Challenge file no longer matches it. Choose Reset file to original (you confirm first) to start over.'):!state.buildCurrent||!ownBuild(state.build,file,state)?'Your Challenge file changed. Build your attempt before checking it.':state.build===original?'The original is ready. Work out both source values, edit the Challenge file, then rebuild.':'Check this exact build against the goal.');
    $('transferVerify').disabled=!eligible(state)||!!abort;
    $('transferBuild').disabled=!available||state.machineId!=='gameboy'||!!state.busy||launching||!file||(!original&&state.source!==sample);
    text('transferBuild',original?'Stop & build my attempt':'Build & run original');
    $('transferOriginal').disabled=!available||state.machineId!=='gameboy'||!!state.busy||launching;
    $('transferEdit').disabled=!available||state.machineId!=='gameboy'||!file;
    $('transferView').disabled=!available||state.machineId!=='gameboy';
    $('transferReceipt').disabled=!result;
  }
  function paragraph(parent,value,tag='p'){const node=document.createElement(tag);node.textContent=value;parent.append(node);return node;}
  function show(proof){
    const output=$('transferOutput');output.replaceChildren();
    paragraph(output,`Goal reached: screen X ${proof.goal.screenX}, Y ${proof.goal.screenY}.`,'h4');
    paragraph(output,`Measured: OAM X ${proof.edited.final.oamX}, Y ${proof.edited.final.oamY}. Screen position subtracts 8 from X and 16 from Y.`);
    paragraph(output,`${proof.picture.changedPixels} pixels changed, all inside the old and new ghost boxes. Every pixel of the 8×8 box matches after translation.`);
    const frames=document.createElement('div');frames.className='transfer-frames';output.append(frames);
    for(const [label,trace] of [['Original',proof.original],['Your attempt',proof.edited]]){
      const figure=document.createElement('figure'),canvas=document.createElement('canvas');canvas.width=160;canvas.height=144;
      canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${label}: measured Game Boy frame, ghost top-left X ${trace.final.oamX-8}, Y ${trace.final.oamY-16}.`);
      figure.append(canvas);paragraph(figure,`${label}: X ${trace.final.oamX-8}, Y ${trace.final.oamY-16}`,'figcaption');frames.append(figure);
      try{const ctx=canvas.getContext('2d');if(!ctx)throw Error();const image=ctx.createImageData(160,144);image.data.set(trace.frame);ctx.putImageData(image,0,0);}catch{paragraph(figure,'Frame drawing unavailable. Numeric measurements are still shown.');}
    }
    const details=document.createElement('details');paragraph(details,'Exact local identities','summary');
    for(const [label,trace] of [['Original',proof.original],['Attempt',proof.edited]])paragraph(details,`${label}\nSource SHA-256: ${trace.identity.sourceSha256}\nNative SHA-256: ${trace.identity.binarySha256}\nWorkspace SHA-256: ${trace.identity.workspaceSha256}\nFrame SHA-256: ${trace.frameSha256}`,'pre');
    paragraph(details,`${proof.runtimeVersion}\nRuntime SHA-256: ${proof.runtimeSha256}\nNo input; ${proof.targetTicks} ticks.`);output.append(details);
    paragraph(output,'You reached a new target. Explain to yourself why the source values differ from the screen coordinates.');
  }
  // One host file action at a time. A close, machine change or newer view state cancels its follow-up.
  async function launch(kind){
    const state=getState();
    if(!available||launching||state.machineId!=='gameboy'||state.busy)return;
    const file=fileOf(state);
    if(kind!=='open'&&!file)return;
    const action=kind==='open'?actions.openLessonFile:kind==='reset'?actions.resetLessonFile:actions.runLessonFile;
    if(typeof action!=='function')return;
    clear();
    const token=++launchToken;launching=true;render();
    const isCurrent=()=>token===launchToken&&available&&getState().machineId==='gameboy';
    let outcome,failure=null;
    try{outcome=await action(TRANSFER_LESSON,{isCurrent});}catch(error){failure=error;}
    finally{launching=false;}
    if(!isCurrent()){render();return;}
    const detail=typeof outcome==='string'?outcome:typeof outcome?.message==='string'?outcome.message:'';
    const notStarted=outcome?.status==='cancelled'||outcome?.status==='not-started'||outcome?.started===false||outcome===false||outcome?.ok===false;
    text('transferStatus',failure?`Challenge file action did not finish: ${failure.message||failure} Nothing was measured.`
      :notStarted?(detail||(kind==='open'?'The Challenge file was not opened. Nothing was changed.':kind==='reset'?'The Challenge file was not reset. Nothing was changed.':'The Challenge file was not started. Nothing was measured; run it again when ready.'))
      :detail||(kind==='open'?'Challenge file opened. Edit it, then run it from here.':kind==='reset'?'Challenge file reset to the original. Build & run the original again.':'Started the Challenge file.'));
    render();
  }
  $('transferGoalSelect').replaceChildren(...TRANSFER_GOALS.map(item=>{const option=document.createElement('option');option.value=item.id;option.textContent=`X ${item.screenX}, Y ${item.screenY}`;return option;}));
  $('transferGoalSelect').value=goal.id;
  $('transferGoalSelect').addEventListener('change',()=>{const next=TRANSFER_GOALS.find(item=>item.id===$('transferGoalSelect').value);if(!next)return;goal=next;clear('New target selected.');render();});
  root.addEventListener('toggle',()=>{if(!root.open)clear();render();});
  $('transferOriginal').addEventListener('click',()=>{
    const state=getState();
    // A Challenge file that no longer matches the sample is restored by the host's confirmed reset, not by deleting it.
    return launch(fileOf(state)&&sample!==null&&state.source!==sample&&typeof actions.resetLessonFile==='function'?'reset':'open');
  });
  $('transferEdit').addEventListener('click',()=>{
    const state=getState();if(!available||state.machineId!=='gameboy'||!fileOf(state))return;
    if(typeof actions.focusLessonFile==='function'&&actions.focusLessonFile(TRANSFER_LESSON)===false)text('transferStatus','The Challenge file is missing. Open the original to create it again.');
  });
  $('transferBuild').addEventListener('click',()=>{const state=getState();if(!original&&state.source!==sample)return;return launch('run');});
  $('transferView').addEventListener('click',()=>{if(available&&getState().machineId==='gameboy')actions.viewMachine();});
  $('transferVerify').addEventListener('click',async()=>{
    const state=getState();if(!eligible(state)||abort)return;
    clear();context={build:state.build,source:state.source,original,goalId:goal.id,fileId:originalFile,projectId:state.projectId};const captured=context,token=generation;abort=new AbortController();const signal=abort.signal;
    $('transferCancel').hidden=false;text('transferStatus','Measuring fresh no-input replays.');render();
    try{
      const proof=await runProof({original,edited:state.build,goalId:goal.id},{signal});
      if(token!==generation||signal.aborted||!available||!root.open||!same(captured,getState()))return;
      result=proof;show(proof);text('transferStatus','Verified locally: your build reached the target.');
    }catch(error){if(token===generation&&!signal.aborted)text('transferStatus',`Not verified: ${error.message||'local replay failed'}.`);}
    finally{if(token===generation){abort=null;$('transferCancel').hidden=true;render();}}
  });
  $('transferCancel').addEventListener('click',()=>{clear('Measurement cancelled.');render();$('transferVerify').focus();});
  $('transferReceipt').addEventListener('click',()=>{
    if(!result||!same(context,getState())){render();return;}
    const {recipe,goal,picture,differences,runtimeVersion,runtimeSha256,targetTicks,input}=result;
    const trace=value=>({identity:value.identity,frameSha256:value.frameSha256,final:value.final});
    actions.downloadTransfer?.({format:'second-life-coordinate-transfer',version:1,recipe,goal,picture,differences,runtimeVersion,runtimeSha256,targetTicks,input,original:trace(result.original),edited:trace(result.edited),scope:'Fresh local no-input emulator measurements. Not a grade, a physical-hardware test or editable source. Verify the download arrived on disk.'});
  });
  return {refresh({visible}){available=!!visible;if(!available)launchToken++;render();},close(){available=false;launchToken++;clear();render();},observe(type,event={}){
    if(type==='sample'&&event.machineId==='gameboy'&&typeof event.source==='string'){
      // A sample observed under another project (or before one was loaded) is not this project's.
      if(event.projectId!==undefined&&event.projectId!==getState().projectId)return;
      if(sample!==event.source){sample=event.source;original=null;originalFile=null;pending=null;clear();}render();return;
    }
    // Only this Challenge file's own run counts: matched lesson, file, build object and runtime epoch.
    // Main-entry builds, imports and other lessons' linked files are ignored.
    const state=getState(),build=event.build,file=fileOf(state);
    if(!['started','frame'].includes(type)||event.machineId!=='gameboy'||state.machineId!=='gameboy'||!file||event.lessonId!==TRANSFER_LESSON.id||event.fileId!==file.id||!Number.isInteger(event.epoch)||!ownBuild(build,file,state)||build!==state.build||!state.buildCurrent||build.source!==sample||state.source!==sample)return;
    if(!pending||pending.build!==build||pending.epoch!==event.epoch)pending={build,epoch:event.epoch,started:false,frame:false};
    pending[type]=true;
    if(pending.started&&pending.frame){original=build;originalFile=file.id;render();}
  }};
}
