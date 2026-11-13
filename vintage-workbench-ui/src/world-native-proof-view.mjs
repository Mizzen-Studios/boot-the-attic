// Explicit native verification, isolated from the open source editor and live game.
export function createWorldNativeProofView({document:doc,mount,getInput,getRevision,isAvailable,isBusy,download,runProof=async(input,options)=>(await import('./world-native-proof-client.mjs')).runWorldNativeProof(input,options)}){
  const make=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
  const section=make('section',undefined,'world-native-proof');section.setAttribute('aria-label','Verify recorded route on NES');
  const heading=make('h4','Does your route match the real NES game?');
  const help=make('p','After testing your map, compile that exact drawing and route locally, then compare real NES CPU state after every recorded attempt. This does not replace your editor or live game.');
  const actions=make('div',undefined,'world-playtest-actions'),start=make('button','Verify route on NES'),cancel=make('button','Cancel verification');
  start.type=cancel.type='button';actions.append(start);actions.append(cancel);
  const status=make('p','Make at least one playtest move to record a route.');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const output=make('div',undefined,'world-native-proof-output');
  for(const node of [heading,help,actions,status,output])section.append(node);mount.append(section);
  let generation=0,abort=null,captured=null,result=null;
  const current=()=>captured&&isAvailable()&&!isBusy()&&getRevision()===captured.revision;
  function clearOutput(){output.replaceChildren();}
  function invalidate(message='Route or drawing changed. Verify the current route again.'){
    generation++;abort?.abort();abort=null;captured=null;result=null;clearOutput();status.textContent=message;refresh();
  }
  function refresh(){
    if(captured&&!current()){
      generation++;abort?.abort();abort=null;captured=null;result=null;clearOutput();status.textContent='Verification cleared because the drawing, map or panel changed.';
    }
    const input=isAvailable()?getInput():null;
    start.disabled=Boolean(abort)||isBusy()||!input||input.route.length<1;
    cancel.hidden=!abort;cancel.disabled=!abort;
  }
  function exportButton(parent,label,fn){
    const evidence=result,node=make('button',label);node.type='button';
    node.addEventListener('click',()=>{if(evidence!==result||!current()||abort)return;fn(evidence);});parent.append(node);
  }
  function show(proof){
    clearOutput();const last=proof.observations.at(-1);
    const summary=make('p');summary.className=proof.status==='matched'?'world-native-match':'world-native-mismatch';
    if(proof.status==='matched')summary.textContent=`${proof.comparedMoves} recorded attempts matched real NES execution. ${last.observed.remaining} signals remain. ${last.observed.won===1?'The exit was reached.':'The exit has not been reached.'} Only this route was checked.`;
    else {const mismatch=proof.mismatch;summary.textContent=`Mismatch ${mismatch.step===0?'at the initial state':`after attempt ${mismatch.step}`}: ${mismatch.field}, editor expected ${mismatch.expected}, native NES observed ${mismatch.observed}. This route did not pass verification.`;}
    output.append(summary);
    const figure=make('figure'),canvas=make('canvas');canvas.width=proof.width;canvas.height=proof.height;
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Actual final frame from this isolated NES route replay.');
    const context=canvas.getContext?.('2d');if(context){const pixels=context.createImageData(proof.width,proof.height);pixels.data.set(proof.frame);context.putImageData(pixels,0,0);}else canvas.hidden=true;
    figure.append(canvas);figure.append(make('figcaption','Actual final NES replay frame. Browser emulation, not a physical-console test.'));output.append(figure);
    const checkpoints=make('details');checkpoints.append(make('summary',`Inspect ${proof.observations.length} native state comparisons`));
    const list=make('ol');
    for(const item of proof.observations){const e=item.expected,n=item.observed;list.append(make('li',`${item.step===0?'Initial state':`${item.step}. ${item.direction}`}: ${item.matched?'match':'mismatch'}. Editor position ${e.position}, signals ${e.remaining}, won ${e.won}; NES position ${n.position}, signals ${n.remaining}, won ${n.won}. Map SHA-256 ${e.mapSha256===n.mapSha256?'matches':'differs'}.`));}
    checkpoints.append(list);output.append(checkpoints);
    const identities=make('details');identities.append(make('summary','Exact source, cartridge and frame identities'));
    identities.append(make('pre',`Input SHA-256: ${proof.inputSha256}\nSource SHA-256: ${proof.sourceSha256}\nCartridge SHA-256: ${proof.binarySha256}\nNative frame SHA-256: ${proof.frameSha256}\n${proof.compilerVersion}\n${proof.runtimeVersion}`));output.append(identities);
    const downloads=make('div',undefined,'world-playtest-actions');
    exportButton(downloads,'Download NES cartridge',p=>download(new Blob([p.program],{type:'application/octet-stream'}),'world-route.nes'));
    exportButton(downloads,'Download exact source',p=>download(new Blob([p.source],{type:'text/plain;charset=utf-8'}),'world-route-nes.asm'));
    exportButton(downloads,'Download verification receipt',p=>{const {program,frame,...receipt}=p;download(new Blob([JSON.stringify(receipt,null,2)+'\n'],{type:'application/json'}),'world-route-proof.json');});output.append(downloads);
    output.append(make('p','Exports contain this captured map, drawing and route. A match is not proof of every possible route, another machine, or physical hardware. The receipt is an unsigned local record.'));
  }
  start.addEventListener('click',async()=>{
    if(abort||!isAvailable()||isBusy())return;
    const raw=getInput();if(!raw||!raw.route.length)return;
    let input;try{input={world:{tiles:raw.world.tiles.slice(),start:raw.world.start},pixels:raw.pixels.slice(),route:raw.route.slice()};}
    catch{status.textContent='Verification unavailable: the current drawing could not be captured.';return;}
    invalidate('Compiling your captured NES cartridge locally…');captured={revision:getRevision()};abort=new AbortController();
    const token=generation,signal=abort.signal;refresh();
    try{
      const proof=await runProof(input,{signal,onProgress:progress=>{
        if(token!==generation||signal.aborted||!current())return;
        status.textContent=progress.stage==='compile'?'Compiling your captured NES cartridge locally…':progress.stage==='replay'?`Replaying real NES input ${progress.step} of ${progress.total}…`:'Comparing exact replay identities…';
      }});
      if(token!==generation||signal.aborted||!current())return;
      result=proof;show(proof);status.textContent=proof.status==='matched'?'Recorded route matched. Inspect the actual frame, state comparisons and exact exports below.':'Native replay differed from the editor. Inspect the first mismatch below.';
    }catch(error){if(token===generation&&!signal.aborted){result=null;clearOutput();status.textContent='Verification unavailable: '+(error.message||'local replay failed')+'. No predicted result is substituted.';}}
    finally{if(token===generation){abort=null;refresh();}}
  });
  cancel.addEventListener('click',()=>{invalidate('Verification cancelled. Your map, drawing, source and live game are unchanged.');start.focus();});
  refresh();return {invalidate,refresh};
}
