import {REPLAY_MACHINES} from './world-replay-contract.mjs';
import {DEFAULT_PAIR_TARGETS,evidenceLabel,judgeRouteSplit,runWorldReplayPair} from './world-replay-pair.mjs';
import {SAMPLE_REPLAY,createSampleReplayInput} from './world-replay-sample.mjs';

export function createWorldReplayView({document:doc,mount,getInput,isAvailable,pairIsAvailable=()=>false,getRevision=()=>0,run:injectedRun,checkpoints:checkpointOption}){
 // The real worker client reports checkpoints. An injected runner must opt in with checkpoints:true.
 const run=injectedRun??(async(request,options)=>(await import('./world-replay-client.mjs')).runWorldReplayClient(request,options));
 const wantCheckpoints=checkpointOption??injectedRun===undefined;
 const node=(tag,label='')=>{const n=doc.createElement(tag);n.textContent=label;return n;};
 const section=node('details');section.className='world-cell-trace world-route-comparison';
 const summary=node('summary','Try another move · compare machines'),intro=node('p','Change one recorded move. Compare two fresh runs of the same build, or compare two machines.');
 section.append(summary,intro);
 const toolbar=node('div');toolbar.className='world-cell-trace-controls';section.append(toolbar);
 const wrappers=new Map();
 const field=(label,element,parent=toolbar)=>{const wrap=node('label',label+' ');wrap.append(element);parent.append(wrap);wrappers.set(element,wrap);return element;};
 const machine=field('Machine',node('select'));
 const option=(select,value,label)=>{const o=node('option',label);o.value=value;select.append(o);};
 for(const [id,label] of Object.entries(REPLAY_MACHINES))option(machine,id,label);
 const attempt=field('Attempt',node('select')),alternate=field('Try',node('select'));
 const number=(label,max,parent)=>{const control=field(label,node('input'),parent);control.type='number';control.min='1';control.max=String(max);control.step='1';return control;};
 const row=number('Row',12),column=number('Column',16);
 const rowWrap=wrappers.get(row),columnWrap=wrappers.get(column);
 const compare=node('button','Compare runs'),cancel=node('button','Cancel');
 compare.type=cancel.type='button';
 const readout=node('p');readout.setAttribute('role','status');
 toolbar.append(compare,cancel);
 const output=node('div');
 section.append(readout,output);

 // Same game, two machines: one captured world and route built and run on two targets in turn.
 const pairBox=node('fieldset');pairBox.className='world-replay-pair';
 pairBox.append(node('legend','Same game, two machines'),node('p','Uses the Attempt, Try, Row and Column above (Row and Column are not needed for DOS). Each machine builds and runs the same map, drawing and route, one after the other.'));
 const pairBar=node('div');pairBar.className='world-cell-trace-controls world-replay-pair-controls';pairBox.append(pairBar);
 const pairA=field('First machine',node('select'),pairBar),pairB=field('Second machine',node('select'),pairBar);
 for(const [id,label] of Object.entries(REPLAY_MACHINES)){option(pairA,id,label);option(pairB,id,label);}
 [pairA.value,pairB.value]=DEFAULT_PAIR_TARGETS;
 const pairPrediction=field('Which move leaves fewer signals?',node('select'),pairBar);
 for(const [v,l] of [['none','No prediction'],['recorded','Recorded'],['changed','Changed'],['same','Same'],['unsure','Unsure']])option(pairPrediction,v,l);
 pairPrediction.value='none';
 const pairRun=node('button','Compare machines'),pairCancel=node('button','Cancel');
 pairRun.type=pairCancel.type='button';pairBar.append(pairRun,pairCancel);
 const pairHint=node('p','Choose two different machines.');
 const pairReadout=node('p');pairReadout.setAttribute('role','status');
 const pairOutput=node('div');
 pairBox.append(pairHint,pairReadout,pairOutput);section.append(pairBox);

 // Offline sample: fixed fixture and its own controls. It never reads or writes the user's map, drawing, route or machine.
 const sampleBox=node('fieldset');sampleBox.className='world-replay-pair world-replay-sample';
 const sampleCell=SAMPLE_REPLAY.cell;
 sampleBox.append(node('legend','Try the sample'),node('p',`No file or route needed. A built-in map runs on two machines, one after the other. Route: ${SAMPLE_REPLAY.route.join(', ')}. Changed move at attempt ${SAMPLE_REPLAY.attempt}: ${SAMPLE_REPLAY.alternate}. Compares signal counts; position is shown only where measured. Your map, drawing, route, source and machine are not used or changed.`));
 // The result sits above the controls so it is visible without scrolling past the form.
 const sampleResult=node('div');sampleResult.className='world-replay-sample-result';
 sampleResult.setAttribute('role','region');sampleResult.setAttribute('aria-label','Sample result');sampleResult.setAttribute('tabindex','-1');sampleResult.hidden=true;
 const sampleReadout=node('p');sampleReadout.setAttribute('role','status');
 const sampleOutput=node('div');
 sampleResult.append(sampleReadout,sampleOutput);sampleBox.append(sampleResult);
 const sampleBar=node('div');sampleBar.className='world-cell-trace-controls world-replay-pair-controls';sampleBox.append(sampleBar);
 const sampleA=field('First machine',node('select'),sampleBar),sampleB=field('Second machine',node('select'),sampleBar);
 for(const [id,label] of Object.entries(REPLAY_MACHINES)){option(sampleA,id,label);option(sampleB,id,label);}
 [sampleA.value,sampleB.value]=DEFAULT_PAIR_TARGETS;
 const samplePrediction=field('Which move leaves fewer signals?',node('select'),sampleBar);
 for(const [v,l] of [['none','No prediction'],['recorded','Recorded'],['changed','Changed'],['same','Same'],['unsure','Unsure']])option(samplePrediction,v,l);
 samplePrediction.value='none';
 const sampleRun=node('button','Run the sample on both machines'),sampleCancel=node('button','Cancel');
 sampleRun.type=sampleCancel.type='button';sampleRun.className='world-replay-sample-run';sampleBar.append(sampleRun,sampleCancel);
 const sampleHint=node('p','Choose two different machines.');
 sampleBox.append(sampleHint);section.append(sampleBox);
 mount.append(section);

 const fields=[machine,attempt,alternate,row,column];
 const pairFields=[pairA,pairB,pairPrediction];
 const sampleFields=[sampleA,sampleB,samplePrediction];
 let pending=null,pairPending=null,samplePending=null,pairKey=null,lastRoute=null,lastRevision,sampleOpened=false;
 const verdictMessage=result=>{
  if(!result.verdict)return 'No verdict: both machines must finish with matching, verified readings.';
  const {score}=result;
  const guess=score.outcome==='correct'?' Your prediction was correct.':score.outcome==='incorrect'?' Your prediction was not correct.':score.outcome==='unsure'?' You were unsure.':'';
  const said={recorded:'The recorded move leaves fewer signals.',changed:'The changed move leaves fewer signals.',same:'Both moves leave the same number of signals.'}[result.verdict.kind];
  return said+' Both machines agree. Compares observed signal counts only, not program bytes.'+guess;
 };
 const cell=()=>{const r=Number(row.value),c=Number(column.value);return Number.isInteger(r)&&r>=1&&r<=12&&Number.isInteger(c)&&c>=1&&c<=16?(r-1)*16+c-1:null;};
 // Reuse the Row/Column above. They are hidden for DOS, which reads no cell, so cell zero stands in.
 const pairCell=()=>machine.value==='dos'?0:cell();
 const inputKey=()=>{const i=isAvailable()?getInput():null;return i?.route?.length?JSON.stringify([i.world,i.pixels,i.route]):null;};
 function directions(route){
  const current=route[Number(attempt.value)-1];
  const previous=alternate.value;
  alternate.replaceChildren();
  for(const move of ['up','down','left','right'])if(move!==current)option(alternate,move,move);
  if(previous!==current&&['up','down','left','right'].includes(previous))alternate.value=previous;
 }
 function clearPair(){pairOutput.replaceChildren();pairReadout.textContent='';}
 function abortPair(){pairPending?.abort();pairPending=null;pairKey=null;clearPair();}
 function clearSample(){sampleOutput.replaceChildren();sampleReadout.textContent='';syncSample();}
 function syncSample(){sampleResult.hidden=!sampleOutput.children.length&&!sampleReadout.textContent;}
 function say(text){sampleReadout.textContent=text;syncSample();}
 // Bring the whole result into the nearest scrolling panel. Never scrolls the page or scene; no animation.
 function revealSample(){
  try{
   const view=doc.defaultView;
   const target=sampleOutput.querySelector?.('table')||sampleResult;
   if(typeof target.getBoundingClientRect!=='function'||typeof view?.getComputedStyle!=='function')return;
   let panel=sampleResult.parentElement;
   while(panel&&panel!==doc.body&&panel!==doc.documentElement){
    const y=view.getComputedStyle(panel).overflowY;
    if(/^(auto|scroll|overlay)$/.test(y)&&panel.scrollHeight>panel.clientHeight)break;
    panel=panel.parentElement;
   }
   if(!panel||panel===doc.body||panel===doc.documentElement||typeof panel.getBoundingClientRect!=='function')return;
   // Aim at the numeric table (not the result region, whose evidence may be long) and use the part of
   // the panel that is actually on screen. Only the panel scrolls.
   const r=target.getBoundingClientRect(),p=panel.getBoundingClientRect(),pad=8;
   const top=Math.max(p.top,0)+pad,bottom=Math.min(p.bottom,Number(view.innerHeight)||p.bottom)-pad;
   // Prefer the verdict and the numeric table together (optional Details/stepper excluded). When
   // that pair cannot fit, keep the table-first behaviour.
   if(target!==sampleResult&&typeof sampleReadout.getBoundingClientRect==='function'){
    const v=sampleReadout.getBoundingClientRect();
    const joinTop=Math.min(v.top,r.top),joinBottom=Math.max(v.bottom,r.bottom);
    if(joinBottom-joinTop<=bottom-top){
     if(joinTop<top||joinBottom>bottom)panel.scrollTop+=joinTop-top;
     return;
    }
   }
   if(r.top<top||r.bottom>bottom)panel.scrollTop+=r.top-top;
  }catch{}
 }
 function focusSampleResult(){
  try{sampleResult.focus({preventScroll:true});}catch{try{sampleResult.focus();}catch{}}
  revealSample();
 }
 function abortSample(){samplePending?.abort();samplePending=null;clearSample();}
 function refresh(){
  const revision=getRevision();
  if(lastRevision!==undefined&&lastRevision!==revision)invalidate();
  lastRevision=revision;
  if(pairPending&&inputKey()!==pairKey){abortPair();}
  const pairOk=Boolean(pairIsAvailable());
  if(samplePending&&!pairOk)abortSample();
  const input=isAvailable()?getInput():null;
  const route=input?.route||[];
  if(!route.length&&(pending||lastRoute))invalidate();
  // Without a recorded route only the sample path is shown; the single-target flow stays hidden.
  const flow=route.length>0;
  section.hidden=!flow&&!pairOk;
  // First World availability without a recorded route opens the sample once; a user's close is kept.
  if(pairOk&&!sampleOpened){sampleOpened=true;if(!flow)section.open=true;}
  summary.textContent=flow?'Try another move · compare machines':'Try the sample · compare machines';
  intro.hidden=toolbar.hidden=readout.hidden=output.hidden=pairBox.hidden=!flow;
  const signature=route.length?route.join(','):null;
  if(signature!==lastRoute&&signature!==null){
   lastRoute=signature;
   attempt.replaceChildren();
   route.forEach((move,i)=>option(attempt,String(i+1),`${i+1}: ${move}`));
   attempt.value=String(route.length);
   const first=Math.max(0,input.world.tiles.indexOf(2));
   row.value=String(Math.floor(first/16)+1);column.value=String(first%16+1);
   directions(route);
  }
  const busy=Boolean(pending||pairPending||samplePending);
  for(const f of fields)f.disabled=busy||!route.length;
  for(const f of pairFields)f.disabled=busy||!route.length;
  for(const f of sampleFields)f.disabled=busy||!pairOk;
  const hideCell=machine.value==='dos'?'none':'';
  if(rowWrap?.style)rowWrap.style.display=hideCell;
  if(columnWrap?.style)columnWrap.style.display=hideCell;
  compare.disabled=busy||!route.length||(machine.value!=='dos'&&cell()===null);
  cancel.hidden=!pending;
  const distinct=pairA.value!==pairB.value;
  pairRun.disabled=busy||!route.length||pairCell()===null||!distinct;
  pairCancel.hidden=!pairPending;
  pairHint.hidden=distinct&&pairCell()!==null;
  pairHint.textContent=distinct?'Enter a row from 1 to 12 and a column from 1 to 16 above.':'Choose two different machines.';
  const sampleDistinct=sampleA.value!==sampleB.value;
  sampleRun.disabled=busy||!pairOk||!sampleDistinct;
  sampleCancel.hidden=!samplePending;
  sampleHint.hidden=sampleDistinct;
 }
 function clear(){output.replaceChildren();readout.textContent='';}
 function invalidate(){
  pending?.abort();pending=null;lastRoute=null;clear();abortPair();abortSample();
 }
 for(const f of fields)f.addEventListener('input',()=>{
  clear();if(f===attempt)directions(getInput()?.route||[]);
  clearPair();
  refresh();
 });
 for(const f of pairFields)f.addEventListener('input',()=>{clearPair();refresh();});
 for(const f of sampleFields)f.addEventListener('input',()=>{clearSample();refresh();});
 sampleCancel.addEventListener('click',()=>{abortSample();say('Replay cancelled.');refresh();sampleRun.focus();});
 cancel.addEventListener('click',()=>{pending?.abort();pending=null;clear();readout.textContent='Replay cancelled.';refresh();compare.focus();});
 pairCancel.addEventListener('click',()=>{abortPair();pairReadout.textContent='Replay cancelled.';refresh();pairRun.focus();});
 section.addEventListener('toggle',()=>{if(!section.open&&(pending||pairPending||samplePending)){invalidate();refresh();}});
 compare.addEventListener('click',async()=>{
  if(compare.disabled||!isAvailable()||pending||pairPending||samplePending)return;
  const input=getInput();if(!input?.route?.length)return;
  const index=machine.value==='dos'?0:cell();if(index===null)return;
  const controller=new AbortController();pending=controller;clear();refresh();
  const revision=getRevision();
  const current=()=>pending===controller&&!controller.signal.aborted&&isAvailable()&&getRevision()===revision;
  const request={...input,target:machine.value,attempt:Number(attempt.value),alternate:alternate.value,cell:index};
  try{
   const result=await run(request,{signal:controller.signal,onProgress:({stage})=>{
    if(current())readout.textContent=stage==='build'?'Building once…':'Running both routes…';
   }});
   if(!current())return;
   const source=evidenceLabel(result.observation);
   const lane=(label,value)=>{
    const {tile,position,remaining}=value.reading;
    const summary=[`${remaining} signal${remaining===1?'':'s'} left`];
    if(tile!==null)summary.push(`cell: ${['floor','wall','signal','exit'][tile]}`);
    if(position!==null)summary.push(`player: row ${Math.floor(position/16)+1}, col ${position%16+1}`);
    return node('p',`${label} (${value.direction}): ${summary.join(' · ')}`);
   };
   output.append(node('h5',source),lane('Recorded',result.baseline),lane('Changed',result.alternate));
   const a=result.baseline.reading,b=result.alternate.reading;
   readout.textContent=(a.tile===b.tile&&a.position===b.position&&a.remaining===b.remaining?'Same measured outcome.':'Different measured outcome.')+' Same program bytes.';
  }catch(error){if(current())readout.textContent=error instanceof Error?error.message:'Replay failed.';}
  finally{if(pending===controller){pending=null;refresh();}}
 });
 pairRun.addEventListener('click',async()=>{
  if(pairRun.disabled||!isAvailable()||pending||pairPending||samplePending)return;
  const input=getInput();if(!input?.route?.length)return;
  const index=pairCell();if(index===null||pairA.value===pairB.value)return;
  const controller=new AbortController(),key=inputKey(),revision=getRevision();
  pairPending=controller;pairKey=key;clearPair();refresh();
  const current=()=>pairPending===controller&&!controller.signal.aborted&&isAvailable()&&getRevision()===revision&&inputKey()===key;
  const name=id=>REPLAY_MACHINES[id];
  try{
   const result=await runWorldReplayPair({...input,attempt:Number(attempt.value),alternate:alternate.value,cell:index},{
    targets:[pairA.value,pairB.value],prediction:pairPrediction.value,run,signal:controller.signal,
    onProgress:({target,index:n,stage})=>{if(current())pairReadout.textContent=`${name(target)} (${n+1} of 2): ${stage==='replay'?'running both routes…':'building…'}`;},
   });
   if(!current())return;
   for(const side of result.sides){
    const box=node('section');box.append(node('h5',name(side.target)));
    if(side.status==='complete'){
     const e=side.evidence;
     box.append(node('p',`Evidence: ${evidenceLabel(e.observation)}`),
      node('p',`Recorded (${e.baseline.direction}): ${e.baseline.reading.remaining} signal${e.baseline.reading.remaining===1?'':'s'} left`),
      node('p',`Changed (${e.alternate.direction}): ${e.alternate.reading.remaining} signal${e.alternate.reading.remaining===1?'':'s'} left`));
    }else box.append(node('p',side.status==='failed'?`Failed: ${side.error}`:'Not completed.'));
    pairOutput.append(box);
   }
   pairReadout.textContent=verdictMessage(result);
  }catch(error){if(current())pairReadout.textContent=error instanceof Error?error.message:'Replay failed.';}
  finally{if(pairPending===controller){pairPending=null;pairKey=null;refresh();}}
 });
 sampleRun.addEventListener('click',async()=>{
  if(sampleRun.disabled||!pairIsAvailable()||pending||pairPending||samplePending||sampleA.value===sampleB.value)return;
  const controller=new AbortController(),revision=getRevision();
  samplePending=controller;clearSample();refresh();
  const current=()=>samplePending===controller&&!controller.signal.aborted&&Boolean(pairIsAvailable())&&getRevision()===revision;
  try{
   const result=await runWorldReplayPair({...createSampleReplayInput(),...(wantCheckpoints?{checkpoints:true}:{})},{
    targets:[sampleA.value,sampleB.value],prediction:samplePrediction.value,run,signal:controller.signal,
    onProgress:({target,index:n,stage})=>{if(current())say(`${REPLAY_MACHINES[target]} (${n+1} of 2): ${stage==='replay'?'running both routes…':'building…'}`);},
   });
   if(!current())return;
   sampleOutput.replaceChildren(...sampleResultNodes(result));
   say(sampleVerdict(result));
   focusSampleResult();
  }catch(error){if(current())say(error instanceof Error?error.message:'Replay failed.');}
  finally{if(samplePending===controller){samplePending=null;refresh();}}
 });
 const shortName=id=>{
  const full=REPLAY_MACHINES[id]||String(id);
  if(/commodore|c-?64/i.test(full))return 'C64';
  if(/spectrum/i.test(full))return 'ZX';
  if(/2600/.test(full))return '2600';
  if(id==='gameboy')return 'GB';
  return full;
 };
 function sampleVerdict(result){
  if(!result.verdict)return 'No verdict: both machines must finish with matching, verified readings.';
  const {score}=result;
  const guess=score.outcome==='correct'?' Your prediction was correct.':score.outcome==='incorrect'?' Your prediction was not correct.':score.outcome==='unsure'?' You were unsure.':'';
  const said={recorded:'Recorded move leaves fewer signals.',changed:'Changed move leaves fewer signals.',same:'Both moves leave the same number of signals.'}[result.verdict.kind];
  return 'Same outcome on both machines. '+said+guess;
 }
 // Two essential readings first, then a compact optional evidence disclosure.
 function sampleResultNodes(result){
  const table=node('table');table.className='world-replay-sample-table';
  table.append(node('caption','Signals left'));
  const rowOf=(label,cells)=>{const tr=node('tr');const th=node('th',label);th.setAttribute('scope','row');tr.append(th);for(const c of cells)tr.append(node('td',c));return tr;};
  const head=node('tr');head.append(node('th','Move'));
  for(const side of result.sides){const th=node('th',shortName(side.target));th.setAttribute('scope','col');th.setAttribute('aria-label',REPLAY_MACHINES[side.target]||side.target);th.title=REPLAY_MACHINES[side.target]||side.target;head.append(th);}
  const cells=pick=>result.sides.map(s=>s.status==='complete'?String(pick(s.evidence)):s.status==='failed'?`Failed: ${s.error}`:'Not completed.');
  const recorded=SAMPLE_REPLAY.route[SAMPLE_REPLAY.attempt-1];
  const cap=w=>w.charAt(0).toUpperCase()+w.slice(1);
  const thead=node('thead'),tbody=node('tbody');thead.append(head);
  tbody.append(
   rowOf(`${cap(recorded)} (recorded)`,cells(e=>e.baseline.reading.remaining)),
   rowOf(`${cap(SAMPLE_REPLAY.alternate)} (changed)`,cells(e=>e.alternate.reading.remaining)));
  table.append(thead,tbody);
  const nodes=[table];
  // One line under the counts, so the verdict and the measured rows keep their place. Only the Game Boy
  // side supplies a position; DOS is named as signal counts only.
  const split=result.verdict&&result.trace?judgeRouteSplit(result.sides):null;
  if(split){
   const dir=p=>`(${cap(p.direction)}) ended at ${where(p.position)}`;
   const line=node('p',`Where the routes split: after input ${split.step} on ${REPLAY_MACHINES[split.machine]}, the recorded move ${dir(split.recorded)}; the changed move ${dir(split.changed)}. ${REPLAY_MACHINES.dos} measured signal count only.`);
   line.className='world-replay-sample-split';
   nodes.push(line);
  }
  const evidence=node('details');evidence.className='world-replay-sample-evidence';
  evidence.append(node('summary','Evidence'));
  for(const s of result.sides)evidence.append(node('p',`${REPLAY_MACHINES[s.target]||s.target}: ${s.status==='complete'?evidenceLabel(s.evidence.observation):'none'}`));
  evidence.append(node('p','Compares observed signal counts only, not program bytes.'));
  nodes.push(evidence);
  if(result.trace)nodes.push(traceNode(result.trace,split));
  return nodes;
 }
 const SVG_NS='http://www.w3.org/2000/svg';
 const MAP_CELL=24,MAP_GUTTER=14;
 let mapCount=0;
 /**
  * Static map of the two Game Boy split endpoints from judgeRouteSplit. The faded tiles are the built-in
  * fixture, drawn for context only. Only the two numbered markers are observed. Returns null when the
  * document cannot create SVG elements or an endpoint is not a board cell.
  * @param {{machine: string, step: number, recorded: {direction: string, position: number}, changed: {direction: string, position: number}}} split
  * @returns {Element | null}
  */
 function splitMapNode(split){
  if(typeof doc.createElementNS!=='function')return null;
  const ends=[split.recorded.position,split.changed.position];
  if(!ends.every(n=>Number.isInteger(n)&&n>=0&&n<192))return null;
  const tiles=createSampleReplayInput().world.tiles;
  const focus=[...ends];
  tiles.forEach((t,i)=>{if(t!==1)focus.push(i);});
  const rowsOf=focus.map(i=>Math.floor(i/16)),colsOf=focus.map(i=>i%16);
  const r0=Math.max(0,Math.min(...rowsOf)-1),r1=Math.min(11,Math.max(...rowsOf)+1);
  const c0=Math.max(0,Math.min(...colsOf)-1),c1=Math.min(15,Math.max(...colsOf)+1);
  const width=MAP_GUTTER+(c1-c0+1)*MAP_CELL,height=MAP_GUTTER+(r1-r0+1)*MAP_CELL;
  const make=(tag,attrs={},text)=>{
   const e=doc.createElementNS(SVG_NS,tag);
   for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
   if(text!==undefined)e.textContent=text;
   return e;
  };
  const x=i=>MAP_GUTTER+(i%16-c0)*MAP_CELL,y=i=>MAP_GUTTER+(Math.floor(i/16)-r0)*MAP_CELL;
  const id=`world-replay-split-map-${++mapCount}`;
  const recorded=`the recorded move (${split.recorded.direction}) ended at ${where(split.recorded.position)}`;
  const changed=`the changed move (${split.changed.direction}) ended at ${where(split.changed.position)}`;
  const svg=make('svg',{viewBox:`0 0 ${width} ${height}`,width:String(width),height:String(height),role:'img',
   'aria-labelledby':`${id}-title ${id}-desc`,focusable:'false',style:`display:block;width:100%;max-width:${width*2}px;height:auto;`});
  svg.append(make('title',{id:`${id}-title`},`Game Boy route split after input ${split.step}`),
   make('desc',{id:`${id}-desc`},`Faded tiles are the built-in fixture map, context only. Observed on Game Boy: marker 1, a circle, is ${recorded}. Marker 2, a square, is ${changed}.`));
  // Fixture layer: shaded walls, outlined floor, hollow circle for a signal, hollow small square for the exit.
  const layer=make('g',{opacity:'0.45','aria-hidden':'true'});
  for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++){
   const i=r*16+c,t=tiles[i];
   layer.append(make('rect',{x:x(i),y:y(i),width:MAP_CELL,height:MAP_CELL,fill:t===1?'currentColor':'none','fill-opacity':'0.35',stroke:'currentColor','stroke-width':'0.5'}));
   if(t===2)layer.append(make('circle',{cx:x(i)+MAP_CELL/2,cy:y(i)+MAP_CELL/2,r:3,fill:'none',stroke:'currentColor','stroke-width':'1.5'}));
   if(t===3)layer.append(make('rect',{x:x(i)+8,y:y(i)+8,width:8,height:8,fill:'none',stroke:'currentColor','stroke-width':'1.5'}));
  }
  const start=SAMPLE_REPLAY.start;
  layer.append(make('rect',{x:x(start)+1,y:y(start)+1,width:MAP_CELL-2,height:MAP_CELL-2,fill:'none',stroke:'currentColor','stroke-width':'1','stroke-dasharray':'3 2'}));
  svg.append(layer);
  for(let c=c0;c<=c1;c++)svg.append(make('text',{x:MAP_GUTTER+(c-c0)*MAP_CELL+MAP_CELL/2,y:9,'text-anchor':'middle','font-size':'8',fill:'currentColor'},String(c+1)));
  for(let r=r0;r<=r1;r++)svg.append(make('text',{x:6,y:MAP_GUTTER+(r-r0)*MAP_CELL+MAP_CELL/2,'text-anchor':'middle','dominant-baseline':'central','font-size':'8',fill:'currentColor'},String(r+1)));
  // Observed markers: shape and number carry the meaning, not colour. Canvas fill with CanvasText stroke and
  // number is a system pair, so the number stays readable even when the page text colour is light.
  const [a,b]=ends,mid=MAP_CELL/2;
  const glyph=(n,cx,cy)=>make('text',{x:cx,y:cy,'text-anchor':'middle','dominant-baseline':'central','font-size':'12','font-weight':'bold',fill:'CanvasText'},String(n));
  svg.append(make('circle',{cx:x(a)+mid,cy:y(a)+mid,r:9,fill:'Canvas',stroke:'CanvasText','stroke-width':'2.5'}),glyph(1,x(a)+mid,y(a)+mid),
   make('rect',{x:x(b)+mid-8,y:y(b)+mid-8,width:16,height:16,fill:'Canvas',stroke:'CanvasText','stroke-width':'2.5'}),glyph(2,x(b)+mid,y(b)+mid));
  const box=node('div');box.className='world-replay-sample-map';
  box.append(svg,
   node('p',`1 (circle) Recorded: ${cap(split.recorded.direction)} ended at ${where(split.recorded.position)}. Observed on ${REPLAY_MACHINES[split.machine]}.`),
   node('p',`2 (square) Changed: ${cap(split.changed.direction)} ended at ${where(split.changed.position)}. Observed on ${REPLAY_MACHINES[split.machine]}.`),
   node('p','Faded tiles are the built-in fixture, shown for context only (shaded wall, small circle signal, small square exit). The dashed outline is the fixture start, not an observed position.'));
  return box;
 }
 const cap=w=>w.charAt(0).toUpperCase()+w.slice(1);
 const where=position=>position===null?'position not measured':`row ${Math.floor(position/16)+1}, column ${position%16+1}`;
 const plural=n=>`${n} signal${n===1?'':'s'} left`;
 const state=p=>p.position===null?`has ${plural(p.remaining)} (position not measured)`:`is at ${where(p.position)} with ${plural(p.remaining)}`;
 // Optional compact stepper. Collapsed by default so counts and focus are untouched.
 function traceNode(trace,split=null){
  const box=node('details');box.className='world-replay-sample-trace';
  box.append(node('summary','Step by step'));
  const names=trace.targets.map(id=>REPLAY_MACHINES[id]||id).join(' and ');
  const d=trace.divergence;
  const basis=trace.positionMeasured===false?'signal counts (position not measured on DOS)':'position and signal count';
  box.append(node('p',d
   ?`First difference: after input ${d.step}. Recorded ${d.recorded.direction} ${state(d.recorded)}. Changed ${d.changed.direction} ${state(d.changed)}. ${names} agree on ${basis} at every step.`
   :`The recorded and changed routes match at every step. ${names} agree on ${basis}.`));
  const map=split?splitMapNode(split):null;
  if(map)box.append(map);
  const table=node('table');table.className='world-replay-sample-table world-replay-sample-steps';
  table.append(node('caption','Observed after boot and after each input'));
  const head=node('tr');
  for(const label of ['Step','Recorded','Changed']){const th=node('th',label);th.setAttribute('scope','col');head.append(th);}
  const thead=node('thead'),tbody=node('tbody');thead.append(head);
  for(const s of trace.steps){
   const tr=node('tr');
   const th=node('th',s.step===0?'Boot':`${s.step}`);th.setAttribute('scope','row');tr.append(th);
   const cellText=p=>`${p.direction?`${p.direction}: `:''}${where(p.position)} · ${plural(p.remaining)}`;
   tr.append(node('td',cellText(s.recorded)),node('td',cellText(s.changed)));
   if(!s.same&&d&&s.step===d.step)tr.setAttribute('data-first-difference','true');
   tbody.append(tr);
  }
  table.append(thead,tbody);box.append(table);
  return box;
 }
 refresh();
 return {refresh,invalidate};
}
