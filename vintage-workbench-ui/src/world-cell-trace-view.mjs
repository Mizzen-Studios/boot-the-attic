import {findFirstObservedTransition} from './world-replay-transition.mjs';
import {chooseCellTransfer} from './cell-transfer.mjs';
import {captureCellPrediction,evaluateCellPrediction,CELL_PREDICTION_SCOPE} from './cell-prediction.mjs';

// Optional read-only experiment for an already validated, current NES proof.
// runTrace owns fresh Worker execution and bounded result validation; no imports.
export function createWorldCellTraceView({document:doc,mount,proof,isCurrent,isBusy=()=>false,download,
  runTrace=async(proof,cellIndex,options)=>(await import('./world-cell-trace-client.mjs')).runWorldCellTrace(proof,cellIndex,options)}){
  const make=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const hex=(n,width=2)=>'$'+n.toString(16).toUpperCase().padStart(width,'0');
  const tileName=n=>['floor','wall','signal','exit'][n]??'unknown';
  const details=make('details',undefined,'world-cell-trace');
  details.append(make('summary','Follow a map cell: source → cartridge → RAM'));
  details.append(make('p','Choose one cell, then trace its generated data byte through a fresh NES replay. This leaves your map, editor and live game unchanged.'));
  const controls=make('div',undefined,'world-cell-trace-controls');
  const validMap=Array.isArray(proof.world?.tiles)&&proof.world.tiles.length===192;
  const firstSignal=validMap?proof.world.tiles.indexOf(2):-1;
  const initial=firstSignal>=0?firstSignal:0;
  const field=(label,max,value)=>{const wrapper=make('label',label),input=make('input');input.type='number';input.min='1';input.max=String(max);input.step='1';input.value=String(value);input.setAttribute('aria-label',label);wrapper.append(input);controls.append(wrapper);return input;};
  const row=field('Map row (1–12)',12,Math.floor(initial/16)+1);
  const column=field('Map column (1–16)',16,initial%16+1);
  const start=make('button','Trace this cell'),cancel=make('button','Cancel cell trace');start.type=cancel.type='button';controls.append(start);controls.append(cancel);details.append(controls);
  // Prediction controls contain choices, never precomputed answer data.
  const predictStart=make('button','Predict first');predictStart.type='button';controls.append(predictStart);
  const predictionPanel=make('section',undefined,'world-cell-prediction');predictionPanel.hidden=true;predictionPanel.setAttribute('aria-label','Predict a RAM byte');
  predictionPanel.append(make('h5','Predict a RAM byte'));
  predictionPanel.append(make('p','The map is the starting state. Predict this cell after an attempt, then check a fresh NES reading.'));
  const predictionField=(name)=>{const label=make('label',name),select=make('select');select.setAttribute('aria-label',name);label.append(select);predictionPanel.append(label);return select;};
  const predictionStep=predictionField('Prediction checkpoint');
  const route=Array.isArray(proof.route)&&proof.route.length>=1&&proof.route.length<=256?proof.route.slice():[];
  for(let step=1;step<=route.length;step++){const option=make('option',`Attempt ${step}: ${route[step-1]}`);option.value=String(step);predictionStep.append(option);}predictionStep.value=String(route.length);
  const predictionValue=predictionField('Your predicted RAM value');
  for(const [value,label] of [['','Choose a value'],['0','Floor · $00'],['1','Wall · $01'],['2','Signal · $02'],['3','Exit · $03']]){const option=make('option',label);option.value=value;predictionValue.append(option);}predictionValue.value='';
  const commit=make('button','Commit & check'),back=make('button','Return to tracing');commit.type=back.type='button';predictionPanel.append(commit);predictionPanel.append(back);
  predictionPanel.append(make('p','Practice only. You can retry; nothing is stored.'));
  controls.append(predictionPanel);
  const selected=make('p');details.append(selected);
  const miniMap=make('div',undefined,'world-cell-trace-map');miniMap.setAttribute('role','img');
  const cells=[];
  if(validMap)for(const value of proof.world.tiles){const cell=make('span',['·','■','◆','E'][value]??'?');cell.className='world-cell-tile world-cell-tile-'+value;cell.setAttribute('aria-hidden','true');cells.push(cell);miniMap.append(cell);}
  details.append(miniMap);
  const status=make('p','Nothing runs until you press Trace this cell.');status.setAttribute('role','status');status.setAttribute('aria-live','polite');details.append(status);
  const output=make('div',undefined,'world-cell-trace-output');details.append(output);mount.append(details);
  let generation=0,controller=null,result=null,disposed=false,predictionMode=false,committed=null;
  // Local question history only; a successful trace reveals every checkpoint of its cell.
  const revealedCells=new Set();
  const selection=()=>{
    if(!validMap)return null;
    if(!/^(?:[1-9]|1[0-2])$/.test(row.value)||!/^(?:[1-9]|1[0-6])$/.test(column.value))return null;
    return (Number(row.value)-1)*16+Number(column.value)-1;
  };
  const current=()=>!disposed&&validMap&&isCurrent();
  function selectionText(){
    const index=selection();
    selected.textContent=index===null?'Choose a whole-number row from 1–12 and column from 1–16.':`Row ${Math.floor(index/16)+1}, column ${index%16+1}: ${tileName(proof.world.tiles[index])}. Zero-based data index ${index} = ${Math.floor(index/16)} × 16 + ${index%16}.`;
    miniMap.setAttribute('aria-label',index===null?'Captured starting-state 16 by 12 map. No valid cell selected.':`Captured starting-state 16 by 12 map. Selected row ${Math.floor(index/16)+1}, column ${index%16+1}, ${tileName(proof.world.tiles[index])}.`);
    cells.forEach((cell,i)=>{cell.className='world-cell-tile world-cell-tile-'+proof.world.tiles[i]+(i===index?' world-cell-selected':'');});
  }
  function invalidate(message='Cell trace cleared. Trace the current selection again.'){
    generation++;controller?.abort();controller=null;result=null;committed=null;output.replaceChildren();status.textContent=message;refresh();
  }
  function refresh(){
    if((controller||result)&&(!current()||isBusy())){invalidate('Cell trace cleared because the captured proof or workbench changed.');return;}
    selectionText();const unavailable=!current()||isBusy()||!!controller||selection()===null;
    start.disabled=unavailable||predictionMode;start.hidden=predictionMode;
    predictStart.hidden=predictionMode;predictStart.disabled=unavailable||!route.length;
    predictionPanel.hidden=!predictionMode;
    predictionStep.disabled=predictionValue.disabled=unavailable;
    commit.disabled=unavailable||!predictionMode||!readPrediction();back.disabled=!current()||isBusy();
    cancel.hidden=!controller;cancel.disabled=!controller;
  }
  function readPrediction(){
    if(!/^[1-9][0-9]{0,2}$/.test(predictionStep.value)||! /^[0-3]$/.test(predictionValue.value))return null;
    try{return captureCellPrediction({cellIndex:selection(),step:Number(predictionStep.value),value:Number(predictionValue.value),routeLength:route.length,reference:{inputSha256:proof.inputSha256,sourceSha256:proof.sourceSha256,binarySha256:proof.binarySha256,frameSha256:proof.frameSha256}});}catch{return null;}
  }
  function show(trace,feedback=null){
    const card=(title,text)=>{const box=make('section');box.append(make('h5',title));box.append(make('p',text));output.append(box);return box;};
    if(feedback){const answer=card(feedback.matched?'Your prediction matched':'Your prediction differed',`You predicted ${tileName(feedback.predictedValue)} ${hex(feedback.predictedValue)}. Native RAM measured ${tileName(feedback.observedValue)} ${hex(feedback.observedValue)} at ${feedback.step===0?'the initial state':`attempt ${feedback.step}`} (frame ${feedback.frame}).`);answer.setAttribute('aria-label','Checked prediction');answer.append(make('p',CELL_PREDICTION_SCOPE));
      const next=make('button','Try a new cell');next.type='button';answer.append(next);
      next.addEventListener('click',()=>{
        if(next.disabled||!details.open||!predictionMode||!current()||isBusy()||controller||result!==trace||selection()!==feedback.cellIndex)return;
        let pick;
        try{pick=chooseCellTransfer({world:{tiles:proof.world.tiles.slice(),start:proof.world.start},route:route.slice(),seenCells:[...revealedCells],previousCell:feedback.cellIndex,previousObservedValue:feedback.observedValue});}
        catch{next.disabled=true;status.textContent='New cell unavailable. You can choose a cell manually.';return;}
        if(!pick){next.disabled=true;status.textContent='No contrasting untraced cell remains for this route. You can choose a cell manually.';return;}
        // Select a question only. The editor model never supplies the measured answer.
        invalidate('New cell for this practice. Choose a value, then commit to check it.');
        row.value=String(Math.floor(pick.cellIndex/16)+1);column.value=String(pick.cellIndex%16+1);
        predictionStep.value=String(pick.step);predictionValue.value='';refresh();predictionValue.focus();
      });
    }
    const source=card('1. Generated source',`WorldData, line ${trace.sourceLineNumber}, character ${trace.tokenColumn}: ${trace.sourceToken} (${tileName(trace.tileValue)}). This is map data, not a CPU instruction.`);
    source.append(make('pre',trace.sourceLine));
    card('2. Compiled cartridge',`${hex(trace.romValue)} read from ROM file offset ${hex(trace.romOffset,4)}. The linker maps this data byte to NES CPU ROM address ${hex(trace.cpuAddress,4)}. File offsets and CPU addresses are different.`);
    const ram=card('3. Native RAM observation',`The generated CopyWorld routine copies the map into RAM. This cell is at RAM address ${hex(trace.ramAddress,4)}. Values below were read from the replayed NES core, not inferred from the source or a whole-map hash.`);
    const label=make('label','Replay checkpoint'),checkpoint=make('select');checkpoint.setAttribute('aria-label','Replay checkpoint');
    for(const point of trace.checkpoints){const option=make('option',point.step===0?'Initial state':`Attempt ${point.step}: ${point.direction}`);option.value=String(point.step);checkpoint.append(option);}
    checkpoint.value=String(feedback?.step??0);label.append(checkpoint);ram.append(label);
    const navigation=make('div',undefined,'world-replay-navigation');
    const previous=make('button','Previous checkpoint'),next=make('button','Next checkpoint'),jump=make('button','Jump to byte change');
    previous.type=next.type=jump.type='button';
    const transition=findFirstObservedTransition(trace.checkpoints);
    navigation.append(previous,next);
    if(transition)navigation.append(jump);
    ram.append(navigation);
    const reading=make('p');reading.setAttribute('role','status');reading.setAttribute('aria-live','polite');ram.append(reading);
    const compare=make('dl',undefined,'world-replay-comparison');ram.append(compare);
    const valueRow=(name)=>{const row=make('div'),value=make('dd');row.append(make('dt',name),value);compare.append(row);return value;};
    const beforeValue=valueRow('Previous NES RAM'),afterValue=valueRow('Selected NES RAM'),cartridge=valueRow('Cartridge');
    cartridge.textContent=hex(trace.romValue);
    const change=make('p'),explain=make('p');ram.append(change,explain);
    if(!transition)ram.append(make('p','This RAM byte did not change during the captured route.'));
    const available=()=>result===trace&&current()&&!isBusy();
    const describeByte=(point)=>hex(point.observedValue)+' '+tileName(point.observedValue)+' · frame '+point.frame;
    const update=()=>{
      if(!available())return;
      if(!/^(?:0|[1-9][0-9]{0,2})$/.test(checkpoint.value))return;
      const point=trace.checkpoints[Number(checkpoint.value)];if(!point)return;
      const before=trace.checkpoints[point.step-1];
      previous.disabled=!before;next.disabled=point.step>=trace.checkpoints.length-1;
      beforeValue.textContent=before?describeByte(before):'No earlier checkpoint';
      afterValue.textContent=describeByte(point);
      change.textContent=before?(before.observedValue===point.observedValue?'RAM byte unchanged.':'RAM byte changed.'):'Initial RAM reading.';
      reading.textContent=`${point.step===0?'Initial state':`After attempt ${point.step} (${point.direction})`}, NES frame ${point.frame}: measured RAM ${hex(point.observedValue)}; editor model expected ${hex(point.expectedValue)}. Player cell ${point.position}; ${point.remaining} signals remain; ${point.won===1?'exit reached':'exit not reached'}.`;
      explain.textContent=trace.romValue===2&&point.observedValue===0?'This signal was collected: its RAM cell is now floor ($00), while its initial cartridge data remains signal ($02).':`The cartridge keeps its initial ${tileName(trace.romValue)} byte ${hex(trace.romValue)}. This checkpoint's RAM cell is ${tileName(point.observedValue)} ${hex(point.observedValue)}.`;
    };
    const goTo=(step)=>{
      if(!available()||!trace.checkpoints[step])return;
      checkpoint.value=String(step);update();
    };
    previous.addEventListener('click',()=>{if(!previous.disabled)goTo(Number(checkpoint.value)-1);});
    next.addEventListener('click',()=>{if(!next.disabled)goTo(Number(checkpoint.value)+1);});
    jump.addEventListener('click',()=>{if(transition)goTo(transition.after.step);});
    checkpoint.addEventListener('change',update);update();
    const identities=make('details');identities.append(make('summary','Source, ROM and replay identity checks'));
    identities.append(make('p','The fresh replay matches the existing verified input, source, cartridge and final-frame SHA-256 identities. Every complete 192-byte RAM snapshot matches its native checkpoint hash; the selected byte is read from that copied snapshot. Linker metadata supplies the addresses and source span.'));
    identities.append(make('pre',Object.entries(trace.identities).map(([key,value])=>`${key}: ${value}`).join('\n')));output.append(identities);
    output.append(make('p','Only this captured generated program and route were checked. Browser emulation, not physical hardware. The debugger metadata is produced by the local compiler Worker; this is not a signed attestation, imported proof or learning grade. Live play starts separately at reset.'));
    if(typeof download==='function'){
      const save=make('button','Download cell trace');save.type='button';save.addEventListener('click',()=>{if(result!==trace||!current()||isBusy()||controller)return;download(new Blob([JSON.stringify(trace,null,2)+'\n'],{type:'application/json'}),'world-cell-trace.json');});output.append(save);
    }
  }
  async function execute(prediction=null){
    const index=selection();if(!current()||isBusy()||controller||index===null||Boolean(prediction)!==predictionMode)return;
    invalidate('Compiling the same captured source with linker metadata…');committed=prediction;controller=new AbortController();const signal=controller.signal,token=generation;refresh();cancel.focus();
    const active=()=>token===generation&&!signal.aborted&&current()&&!isBusy()&&selection()===index&&committed===prediction&&(!prediction||(predictionMode&&predictionStep.value===String(prediction.step)&&predictionValue.value===String(prediction.value)));
    try{
      const trace=await runTrace(proof,index,{signal,onProgress:progress=>{if(active())status.textContent=progress.stage==='compile'?'Compiling the same captured source with linker metadata…':progress.stage==='replay'?`Reading real NES RAM after attempt ${progress.step} of ${progress.total}…`:'Checking source, cartridge and RAM identities…';}});
      if(!active())return;
      const feedback=prediction?evaluateCellPrediction(prediction,trace):null;
      result=trace;show(trace,feedback);revealedCells.add(index);status.textContent=feedback?`${feedback.matched?'Prediction matched':'Prediction differed'}: you chose ${hex(feedback.predictedValue)}; native RAM measured ${hex(feedback.observedValue)} after attempt ${feedback.step}.`:`Cell trace measured ${trace.checkpoints.length} native RAM checkpoints. Inspect source, cartridge and RAM below.`;
    }catch(error){if(active()){result=null;output.replaceChildren();status.textContent='Cell trace unavailable: '+(error?.message||'local replay failed')+'. No predicted reading is substituted.';}}
    finally{if(token===generation){const focusedCancel=doc.activeElement===cancel;controller=null;refresh();if(focusedCancel&&current()&&!isBusy())(predictionMode?commit:start).focus();}}
  }
  start.addEventListener('click',()=>execute());
  predictStart.addEventListener('click',()=>{if(!details.open||!current()||isBusy()||controller||predictionMode||selection()===null||!route.length)return;predictionMode=true;predictionValue.value='';invalidate('Choose a RAM value to enable Commit & check. No answer is revealed yet.');predictionStep.focus();});
  back.addEventListener('click',()=>{if(!predictionMode||!current()||isBusy())return;predictionMode=false;predictionValue.value='';invalidate('Prediction cleared. Trace directly when you are ready.');start.focus();});
  commit.addEventListener('click',()=>{if(!details.open||!predictionMode||!current()||isBusy()||controller)return;const prediction=readPrediction();if(prediction)return execute(prediction);});
  cancel.addEventListener('click',()=>{if(!controller)return;invalidate('Cell trace cancelled. Your verified route and exports are unchanged.');(predictionMode?commit:start).focus();});
  for(const input of [row,column])input.addEventListener('input',()=>{predictionValue.value='';invalidate('Selection changed. Trace this cell to measure it.');});
  predictionStep.addEventListener('change',()=>{predictionValue.value='';invalidate('Checkpoint changed. Choose a value, then commit.');});
  predictionValue.addEventListener('change',()=>invalidate('Prediction selected. Commit to check a fresh NES reading.'));
  details.addEventListener('toggle',()=>{if(!details.open){revealedCells.clear();if(controller||result||predictionMode){predictionMode=false;predictionValue.value='';invalidate('Cell trace closed. Trace again when you reopen it.');}}});
  refresh();return {invalidate,refresh,dispose(){disposed=true;revealedCells.clear();invalidate('Cell trace closed.');}};
}
