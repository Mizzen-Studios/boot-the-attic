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
  const selected=make('p');details.append(selected);
  const miniMap=make('div',undefined,'world-cell-trace-map');miniMap.setAttribute('role','img');
  const cells=[];
  if(validMap)for(const value of proof.world.tiles){const cell=make('span',['·','■','◆','E'][value]??'?');cell.className='world-cell-tile world-cell-tile-'+value;cell.setAttribute('aria-hidden','true');cells.push(cell);miniMap.append(cell);}
  details.append(miniMap);
  const status=make('p','Nothing runs until you press Trace this cell.');status.setAttribute('role','status');status.setAttribute('aria-live','polite');details.append(status);
  const output=make('div',undefined,'world-cell-trace-output');details.append(output);mount.append(details);
  let generation=0,controller=null,result=null,disposed=false;
  const selection=()=>{
    if(!validMap)return null;
    if(!/^(?:[1-9]|1[0-2])$/.test(row.value)||!/^(?:[1-9]|1[0-6])$/.test(column.value))return null;
    return (Number(row.value)-1)*16+Number(column.value)-1;
  };
  const current=()=>!disposed&&validMap&&isCurrent();
  function selectionText(){
    const index=selection();
    selected.textContent=index===null?'Choose a whole-number row from 1–12 and column from 1–16.':`Row ${Math.floor(index/16)+1}, column ${index%16+1}: ${tileName(proof.world.tiles[index])}. Zero-based data index ${index} = ${Math.floor(index/16)} × 16 + ${index%16}.`;
    miniMap.setAttribute('aria-label',index===null?'Captured 16 by 12 map. No valid cell selected.':`Captured 16 by 12 map. Selected row ${Math.floor(index/16)+1}, column ${index%16+1}, ${tileName(proof.world.tiles[index])}.`);
    cells.forEach((cell,i)=>{cell.className='world-cell-tile world-cell-tile-'+proof.world.tiles[i]+(i===index?' world-cell-selected':'');});
  }
  function invalidate(message='Cell trace cleared. Trace the current selection again.'){
    generation++;controller?.abort();controller=null;result=null;output.replaceChildren();status.textContent=message;refresh();
  }
  function refresh(){
    if((controller||result)&&(!current()||isBusy())){invalidate('Cell trace cleared because the captured proof or workbench changed.');return;}
    selectionText();start.disabled=!current()||isBusy()||!!controller||selection()===null;
    cancel.hidden=!controller;cancel.disabled=!controller;
  }
  function show(trace){
    const card=(title,text)=>{const box=make('section');box.append(make('h5',title));box.append(make('p',text));output.append(box);return box;};
    const source=card('1. Generated source',`WorldData, line ${trace.sourceLineNumber}, character ${trace.tokenColumn}: ${trace.sourceToken} (${tileName(trace.tileValue)}). This is map data, not a CPU instruction.`);
    source.append(make('pre',trace.sourceLine));
    card('2. Compiled cartridge',`${hex(trace.romValue)} read from ROM file offset ${hex(trace.romOffset,4)}. The linker maps this data byte to NES CPU ROM address ${hex(trace.cpuAddress,4)}. File offsets and CPU addresses are different.`);
    const ram=card('3. Native RAM observation',`The generated CopyWorld routine copies the map into RAM. This cell is at RAM address ${hex(trace.ramAddress,4)}. Values below were read from the replayed NES core, not inferred from the source or a whole-map hash.`);
    const label=make('label','Replay checkpoint'),checkpoint=make('select');checkpoint.setAttribute('aria-label','Replay checkpoint');
    for(const point of trace.checkpoints){const option=make('option',point.step===0?'Initial state':`Attempt ${point.step}: ${point.direction}`);option.value=String(point.step);checkpoint.append(option);}
    checkpoint.value='0';label.append(checkpoint);ram.append(label);
    const reading=make('p');reading.setAttribute('role','status');reading.setAttribute('aria-live','polite');ram.append(reading);
    const explain=make('p');ram.append(explain);
    const update=()=>{
      if(result!==trace||!current())return;
      if(!/^(?:0|[1-9][0-9]{0,2})$/.test(checkpoint.value))return;
      const point=trace.checkpoints[Number(checkpoint.value)];if(!point)return;
      reading.textContent=`${point.step===0?'Initial state':`After attempt ${point.step} (${point.direction})`}, NES frame ${point.frame}: measured RAM ${hex(point.observedValue)}; editor model expected ${hex(point.expectedValue)}. Player cell ${point.position}; ${point.remaining} signals remain; ${point.won===1?'exit reached':'exit not reached'}.`;
      explain.textContent=trace.romValue===2&&point.observedValue===0?'This signal was collected: its RAM cell is now floor ($00), while its initial cartridge data remains signal ($02).':`The cartridge keeps its initial ${tileName(trace.romValue)} byte ${hex(trace.romValue)}. This checkpoint's RAM cell is ${tileName(point.observedValue)} ${hex(point.observedValue)}.`;
    };
    checkpoint.addEventListener('change',update);update();
    const identities=make('details');identities.append(make('summary','Source, ROM and replay identity checks'));
    identities.append(make('p','The fresh replay matches the existing verified input, source, cartridge and final-frame SHA-256 identities. Every complete 192-byte RAM snapshot matches its native checkpoint hash; the selected byte is read from that copied snapshot. Linker metadata supplies the addresses and source span.'));
    identities.append(make('pre',Object.entries(trace.identities).map(([key,value])=>`${key}: ${value}`).join('\n')));output.append(identities);
    output.append(make('p','Only this captured generated program and route were checked. Browser emulation, not physical hardware. The debugger metadata is produced by the local compiler Worker; this is not a signed attestation, imported proof or learning grade. Live play starts separately at reset.'));
    if(typeof download==='function'){
      const save=make('button','Download cell trace');save.type='button';save.addEventListener('click',()=>{if(result!==trace||!current()||isBusy()||controller)return;download(new Blob([JSON.stringify(trace,null,2)+'\n'],{type:'application/json'}),'world-cell-trace.json');});output.append(save);
    }
  }
  start.addEventListener('click',async()=>{
    const index=selection();if(!current()||isBusy()||controller||index===null)return;
    invalidate('Compiling the same captured source with linker metadata…');controller=new AbortController();const signal=controller.signal,token=generation;refresh();
    const active=()=>token===generation&&!signal.aborted&&current()&&!isBusy()&&selection()===index;
    try{
      const trace=await runTrace(proof,index,{signal,onProgress:progress=>{if(active())status.textContent=progress.stage==='compile'?'Compiling the same captured source with linker metadata…':progress.stage==='replay'?`Reading real NES RAM after attempt ${progress.step} of ${progress.total}…`:'Checking source, cartridge and RAM identities…';}});
      if(!active())return;
      result=trace;show(trace);status.textContent=`Cell trace measured ${trace.checkpoints.length} native RAM checkpoints. Inspect source, cartridge and RAM below.`;
    }catch(error){if(active())status.textContent='Cell trace unavailable: '+(error?.message||'local replay failed')+'. No predicted reading is substituted.';}
    finally{if(token===generation){controller=null;refresh();}}
  });
  cancel.addEventListener('click',()=>{if(!controller)return;invalidate('Cell trace cancelled. Your verified route and exports are unchanged.');start.focus();});
  for(const input of [row,column])input.addEventListener('input',()=>invalidate('Selection changed. Trace this cell to measure it.'));
  details.addEventListener('toggle',()=>{if(!details.open&&(controller||result))invalidate('Cell trace closed. Trace again when you reopen it.');});
  refresh();return {invalidate,refresh,dispose(){disposed=true;invalidate('Cell trace closed.');}};
}
