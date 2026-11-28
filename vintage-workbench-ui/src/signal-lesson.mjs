// Predict-and-check lesson: in the default NES world, four moves right collect the
// Signal at map cell 37. Every number shown comes from the existing native worker
// proof and cell-trace requests (and their runtime validators). Nothing is
// invented, and nothing here touches the editor project, the live emulator or input.
import {createWorld,WORLD_TILES} from './world-foundry-core.mjs';
import {createFoundryPixels} from './sprite-foundry-core.mjs';

export const SIGNAL_LESSON=Object.freeze({cellIndex:37,moves:4,direction:'right'});
export const SIGNAL_LESSON_IDS=Object.freeze(['signalLessonOpen','signalLessonCta','signalLessonDialog','signalLessonTitle','signalLessonClose','signalLessonChoices','signalLessonLock','signalLessonCancel','signalLessonStatus','signalLessonResult','signalLessonAgain']);

const fail=message=>{throw Error('Signal lesson unavailable: '+message);};
const tileValue=value=>Number.isInteger(value)&&value>=0&&value<WORLD_TILES.length;
export const tileLabel=value=>tileValue(value)?`${WORLD_TILES[value]} (${value})`:`Unknown (${value})`;
export const hexLabel=value=>tileValue(value)?`${WORLD_TILES[value]} $${value.toString(16).toUpperCase().padStart(2,'0')}`:`Unknown ${value}`;

/** A fresh default world, drawing and four-move route for every measurement. */
export function createSignalLessonInput(){
  const pixels=Array.from(createFoundryPixels('spark'));
  if(!pixels.some(Boolean))pixels[0]=3; // a visible player pixel is required to generate a cartridge
  return {world:createWorld(),pixels,route:Array(SIGNAL_LESSON.moves).fill(SIGNAL_LESSON.direction)};
}

const DEFAULTS={
  runProof:(input,options)=>import('./world-native-proof-client.mjs').then(m=>m.runWorldNativeProof(input,options)),
  runTrace:(proof,cell,options)=>import('./world-cell-trace-client.mjs').then(m=>m.runWorldCellTrace(proof,cell,options)),
  validateProof:(raw,input,options)=>import('./world-native-proof-result.mjs').then(m=>m.validateWorldNativeResult(raw,input,options)),
  sha256:bytes=>import('./ghost-byte-proof.mjs').then(m=>m.sha256(bytes)),
};

/** Combine a prediction with a validated proof and cell trace. Throws unless the data is complete. */
export async function buildSignalLessonResult({prediction,proof,trace,sha256=DEFAULTS.sha256}){
  if(!tileValue(prediction))fail('choose a prediction first');
  if(proof?.status!=='matched')fail('the native replay did not match its expected route');
  const points=trace?.checkpoints;
  if(!Array.isArray(points)||points.length!==SIGNAL_LESSON.moves+1)fail('expected five measured checkpoints');
  if(trace.cellIndex!==SIGNAL_LESSON.cellIndex)fail('the trace measured a different cell');
  points.forEach((point,index)=>{
    if(point?.step!==index||point.direction!==(index?SIGNAL_LESSON.direction:null))fail('checkpoint order differs from the lesson route');
    if(!Number.isInteger(point.observedValue)||point.observedValue!==point.expectedValue)fail('a measured value is missing or differs from the expected state');
  });
  const before=points[0],after=points[SIGNAL_LESSON.moves];
  // The proof and the trace are two separate runs of the same ROM. Their reported
  // identities, the recomputed ROM hash and the ROM byte must all agree, or there is no result.
  const ids=trace.identities,keys=['inputSha256','sourceSha256','binarySha256','frameSha256'];
  if(!ids||!keys.every(key=>typeof proof[key]==='string'&&ids[key]===proof[key]))fail('the proof and trace identities differ, so no result is shown');
  if(!(proof.program instanceof Uint8Array))fail('the proof has no ROM bytes to check');
  if(await sha256(proof.program)!==proof.binarySha256)fail('the recomputed ROM hash differs from the proof, so no result is shown');
  if(!Number.isInteger(trace.romValue)||trace.romValue!==before.observedValue)fail('the ROM byte differs from the starting value, so no result is shown');
  const count=value=>Number.isInteger(value)&&value>=0;
  // Fail closed: every field shown in the checkpoint table must be a real non-negative integer.
  points.forEach(point=>{if(!count(point.frame)||!count(point.remaining)||!count(point.position))fail('a checkpoint has a missing or malformed frame, position or signals-remaining value');});
  const snapshot=point=>Object.freeze({step:point.step,frame:point.frame,value:point.observedValue,label:tileLabel(point.observedValue),hex:hexLabel(point.observedValue),position:point.position,remaining:point.remaining});
  // One frozen copy of the five readings. before, after and the table all point into this array.
  const checkpoints=Object.freeze(points.map(snapshot));
  const firstChange=checkpoints.findIndex(point=>point.value!==checkpoints[0].value);
  const ram=Number.isInteger(trace.ramAddress)&&trace.ramAddress>=0&&trace.ramAddress<=0x7FF?trace.ramAddress:null;
  return Object.freeze({
    cellIndex:SIGNAL_LESSON.cellIndex,prediction,predictionLabel:tileLabel(prediction),predictionHex:hexLabel(prediction),matched:prediction===after.observedValue,
    before:checkpoints[0],after:checkpoints[SIGNAL_LESSON.moves],checkpoints,firstChangeStep:firstChange<0?null:checkpoints[firstChange].step,firstChangeFrame:firstChange<0?null:checkpoints[firstChange].frame,signalToFloor:before.observedValue===2&&after.observedValue===0,
    ramAddress:ram,
    rom:Object.freeze({value:trace.romValue,label:tileLabel(trace.romValue),hex:hexLabel(trace.romValue)}),
    hashes:Object.freeze({rom:proof.binarySha256,input:proof.inputSha256,source:proof.sourceSha256,frame:proof.frameSha256}),
    scope:typeof trace.scope==='string'?trace.scope:'',
  });
}

/**
 * Lesson state machine. Each measurement owns an epoch and an AbortController.
 * Results, progress and errors from an older epoch are dropped, so a late worker
 * reply after Cancel, Close or a restart can never change what is displayed.
 */
export function createSignalLesson(options={}){
  const deps={...DEFAULTS,...options};
  const listeners=new Set();
  let epoch=0,abort=null;
  let state={phase:'idle',prediction:null,stage:null,result:null,error:null,notice:''};
  const publish=patch=>{state=Object.freeze({...state,...patch});for(const listener of [...listeners])listener(state);};
  const stop=()=>{epoch++;abort?.abort();abort=null;};
  return {
    get state(){return state;},
    subscribe(listener){listeners.add(listener);listener(state);return()=>listeners.delete(listener);},
    open(){if(state.phase==='idle')publish({phase:'predicting',notice:''});},
    close(){stop();publish({phase:'idle',prediction:null,stage:null,result:null,error:null,notice:''});},
    choose(value){
      if(state.phase!=='predicting'||!tileValue(value))return false;
      publish({prediction:value,notice:''});return true;
    },
    reset(){if(['done','error'].includes(state.phase)){stop();publish({phase:'predicting',prediction:null,stage:null,result:null,error:null,notice:''});}},
    cancel(){
      if(state.phase!=='measuring')return false;
      stop();publish({phase:'predicting',stage:null,notice:'Measurement cancelled. Your prediction is kept and nothing was recorded.'});return true;
    },
    async measure(){
      if(state.phase!=='predicting'||!tileValue(state.prediction))return false;
      stop();
      const mine=++epoch,controller=new AbortController(),{signal}=controller,prediction=state.prediction;
      abort=controller;
      const current=()=>mine===epoch&&!signal.aborted;
      publish({phase:'measuring',stage:'proof',result:null,error:null,notice:''});
      try{
        const input=createSignalLessonInput();
        const raw=await deps.runProof(structuredClone(input),{signal,onProgress:()=>{}});
        if(!current())return false;
        const proof=await deps.validateProof(raw,structuredClone(input),{signal});
        if(!current())return false;
        if(proof?.status!=='matched')fail('the native replay differed from the expected route, so no cell was traced');
        publish({stage:'trace'});
        const trace=await deps.runTrace(proof,SIGNAL_LESSON.cellIndex,{signal,onProgress:()=>{}});
        if(!current())return false;
        const result=await buildSignalLessonResult({prediction,proof,trace,sha256:deps.sha256});
        if(!current())return false;
        abort=null;publish({phase:'done',stage:null,result});return true;
      }catch(error){
        if(!current())return false;
        abort=null;
        publish({phase:'error',stage:null,error:error instanceof Error&&error.message?error.message:'The native measurement failed. Nothing was changed.'});
        return false;
      }
    },
  };
}

const STATUS={
  idle:'',predicting:'Choose an answer, then select Check prediction.',
};
const STAGE_TEXT={
  proof:'Step 1 of 2: building the default NES cartridge and replaying the four moves locally. This can take a few seconds.',
  trace:'Step 2 of 2: reading the NES working memory after each move.',
};

/** Connects the lesson to the dialog and entry points in room.html. */
export function bindSignalLesson({document:doc=globalThis.document,location:where=globalThis.location,lesson=createSignalLesson()}={}){
  const el=Object.fromEntries(SIGNAL_LESSON_IDS.map(id=>[id,doc.getElementById(id)]));
  if(SIGNAL_LESSON_IDS.some(id=>!el[id]))return null;
  const dialog=el.signalLessonDialog;
  let opener=null,previousPhase='idle';
  const radios=WORLD_TILES.map((_name,value)=>{
    const label=doc.createElement('label'),input=doc.createElement('input');
    input.type='radio';input.name='signalLessonGuess';input.value=String(value);
    input.addEventListener('change',()=>{if(input.checked)lesson.choose(value);});
    const text=doc.createElement('span');text.textContent=hexLabel(value);
    label.append(input,text);el.signalLessonChoices.append(label);return input;
  });
  let showCta=false;
  try{showCta=new URLSearchParams(where?.search||'').get('lesson')==='trace';}catch{}
  el.signalLessonCta.hidden=!showCta;

  function row(table,head,...cells){
    const tr=doc.createElement('tr'),th=doc.createElement('th');th.scope='row';th.textContent=head;tr.append(th);
    for(const text of cells){const td=doc.createElement('td');td.textContent=text;tr.append(td);}table.append(tr);
  }
  function renderResult(result){
    const box=el.signalLessonResult;box.replaceChildren();
    const make=(tag,text,className)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
    const heading=make('h3','Measured result');
    const verdict=make('p',`You predicted ${result.predictionHex}. ${result.matched?'Your prediction matched.':'Your prediction did not match.'}`,'signal-lesson-verdict');
    const state=(name,point)=>{const box=make('div',undefined,'signal-lesson-state');box.append(make('span',name,'signal-lesson-state-name'),make('strong',point.hex,'signal-lesson-state-value'));return box;};
    const compare=make('div',undefined,'signal-lesson-compare');compare.setAttribute('role','group');compare.setAttribute('aria-label','NES working memory, before and after');
    compare.append(state('Before',result.before),make('span','→','signal-lesson-arrow'),state('After',result.after));
    const first=make('p',result.firstChangeStep===null?'First RAM change: none observed in the measured moves':`First RAM change: move ${result.firstChangeStep} (frame ${result.firstChangeFrame})`,'signal-lesson-first-change');
    const where=make('p','Observed in NES working memory (RAM).','signal-lesson-where');
    const rom=make('p',`Cartridge ROM: ${result.rom.hex} unchanged`,'signal-lesson-rom');
    box.append(heading,verdict,compare,first,where,rom);
    if(!result.signalToFloor)box.append(make('p',`This lesson expected Signal $02 to Floor $00, but the measurement was ${result.before.hex} to ${result.after.hex}. Check the details.`));
    const details=make('details',undefined,'signal-lesson-details');
    details.append(make('summary','Details'));
    const all=make('table'),allCaption=make('caption','All five checkpoints read from NES working memory');all.append(allCaption);
    const allHead=doc.createElement('tr');for(const text of ['Step','Frame','Tile','Left']){const th=make('th',text);th.scope='col';allHead.append(th);}all.append(allHead);
    for(const point of result.checkpoints)row(all,point.step===result.firstChangeStep?`${point.step} (first change)`:String(point.step),String(point.frame),point.hex,String(point.remaining));
    details.append(all,make('p','Tile is the selected NES RAM tile value. Left is signals remaining.'));
    const table=make('table'),caption=make('caption','Readings from NES working memory');table.append(caption);
    const head=doc.createElement('tr');for(const text of ['Reading',`Before (step ${result.before.step}, frame ${result.before.frame})`,`After (step ${result.after.step}, frame ${result.after.frame})`]){const th=make('th',text);th.scope='col';head.append(th);}table.append(head);
    row(table,'Tile value',result.before.hex,result.after.hex);
    row(table,'Player position',String(result.before.position),String(result.after.position));
    row(table,'Signals remaining',String(result.before.remaining),String(result.after.remaining));
    details.append(table);
    if(result.ramAddress!==null)details.append(make('p',`Observed RAM address: $${result.ramAddress.toString(16).toUpperCase().padStart(4,'0')}`));
    const short=hash=>hash.slice(0,12)+'…';
    details.append(make('p',`ROM SHA-256 ${short(result.hashes.rom)}, recomputed and matching the proof and the trace. Input ${short(result.hashes.input)}, source ${short(result.hashes.source)}, frame ${short(result.hashes.frame)}.`));
    details.append(make('p','The proof and the trace were two separate runs of the same ROM, not one shared execution.'));
    details.append(make('p',(result.scope||'Local emulated measurement of one generated NES program.')+' This is a local check, not a test of your learning.','signal-lesson-scope'));
    box.append(details);
  }
  function focusSoon(node){if(node&&dialog.open)node.focus({preventScroll:false});}
  function render(state){
    const busy=state.phase==='measuring';
    radios.forEach((radio,value)=>{radio.checked=state.prediction===value;radio.disabled=state.phase!=='predicting';});
    el.signalLessonChoices.disabled=state.phase!=='predicting';
    el.signalLessonChoices.hidden=['done','error'].includes(state.phase);
    el.signalLessonLock.hidden=!['predicting','measuring'].includes(state.phase);
    el.signalLessonLock.disabled=state.phase!=='predicting'||state.prediction===null;
    el.signalLessonCancel.hidden=!busy;
    el.signalLessonAgain.hidden=!['done','error'].includes(state.phase);
    el.signalLessonResult.hidden=state.phase!=='done';
    if(state.phase==='done'&&state.result)renderResult(state.result);else if(state.phase!=='done')el.signalLessonResult.replaceChildren();
    el.signalLessonStatus.textContent=state.phase==='error'?`Measurement failed: ${state.error} Nothing in your project, editor or running machine was changed.`
      :busy?STAGE_TEXT[state.stage]||'Measuring…'
      :state.phase==='done'?'Measurement complete.'
      :state.notice||STATUS[state.phase]||'';
    if(state.phase!==previousPhase&&dialog.open){
      if(busy)focusSoon(el.signalLessonCancel);
      else if(state.phase==='done')focusSoon(el.signalLessonResult);
      else if(state.phase==='error')focusSoon(el.signalLessonStatus);
      else if(state.phase==='predicting'&&previousPhase==='measuring')focusSoon(el.signalLessonLock.disabled?radios[0]:el.signalLessonLock);
    }
    previousPhase=state.phase;
  }
  lesson.subscribe(render);

  function open(trigger){
    if(dialog.open)return;
    opener=trigger;
    const controls=doc.getElementById('roomControlsDialog');
    if(controls?.open)controls.close();
    lesson.open();dialog.showModal();el.signalLessonTitle.focus();
  }
  function restoreFocus(){
    const usable=node=>node?.isConnected&&!node.hidden&&!node.closest?.('dialog:not([open])');
    const target=[opener,doc.getElementById('roomControlsOpen')].find(usable);
    target?.focus();opener=null;
  }
  el.signalLessonOpen.addEventListener('click',()=>open(el.signalLessonOpen));
  el.signalLessonCta.addEventListener('click',()=>open(el.signalLessonCta));
  el.signalLessonClose.addEventListener('click',()=>dialog.close());
  el.signalLessonLock.addEventListener('click',()=>{void lesson.measure();});
  el.signalLessonCancel.addEventListener('click',()=>{lesson.cancel();});
  el.signalLessonAgain.addEventListener('click',()=>{lesson.reset();radios[0].focus();});
  // Closing (button, Escape or programmatic) cancels any measurement and drops late results.
  dialog.addEventListener('close',()=>{lesson.close();restoreFocus();});
  // Keys typed in the lesson must not reach room or emulator key handlers.
  for(const type of ['keydown','keyup','keypress'])dialog.addEventListener(type,event=>event.stopPropagation());
  return {lesson,open,close:()=>dialog.close()};
}
