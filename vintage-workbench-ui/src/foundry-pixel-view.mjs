import {createProject,serializeProject} from './project-state.js';
import {pixelExplanationQuestion} from './kiro-grounding.mjs';

// A fresh, bounded experiment from captured art, never a verdict on the open
// editor or live game. The proof worker is loaded only after the explicit click.
export function createFoundryPixelView({document:doc,getDrawing,selectPixel,download,prepareKiro,getPlaybackState=()=>({}),chooseMachine,playMeasured,runProof=async (pixels,options)=>(await import('./foundry-pixel-client.mjs')).runFoundryPixelProof(pixels,options)}) {
  const $=id=>doc.getElementById(id);
  let abort=null,generation=0,captured=null,result=null,rows=[],playing=null;
  const text=(id,value)=>{$(id).textContent=value;};
  const hex=(n,width=2)=>'$'+n.toString(16).toUpperCase().padStart(width,'0');
  function element(parent,tag,value){const node=doc.createElement(tag);if(value!==undefined)node.textContent=value;parent.append(node);return node;}
  function clear(message=''){
    generation++;abort?.abort();abort=null;const pending=playing;playing=null;pending?.abort.abort();captured=null;result=null;rows=[];
    $('foundryProofOutput').replaceChildren();$('foundryProofCancel').hidden=true;
    $('foundryProofReceipt').disabled=true;$('foundryProofPicker').hidden=true;$('foundryProofPixel').disabled=true;text('foundryProofStatus',message);
  }
  const current=()=>captured&&getDrawing().opened&&captured.revision===getDrawing().revision;
  function updateSelection(){
    if(!result||!current())return;
    const index=getDrawing().cursor;$('foundryProofPixel').value=String(index);
    const y=Math.floor(index/8),x=index%8,ink=result.pixels[index],bit=7-x;
    for(const row of rows){
      const t=row.target,low=t.target==='gameboy'?2*y:y,high=t.target==='gameboy'?2*y+1:y+8;
      const offset=((t.y+y)*t.width+t.x+x)*4;
      const rgba=Array.from(t.frame.subarray(offset,offset+4)).join(', ');
      row.selection.textContent=`Row ${y+1}, column ${x+1}: index ${ink}. Low bit ${ink&1}, high bit ${ink>>1}, mask ${hex(1<<bit)}. Actual cartridge offsets ${hex(t.tileOffset+low,4)} = ${hex(t.tileBytes[low])}, ${hex(t.tileOffset+high,4)} = ${hex(t.tileBytes[high])}. Observed screen pixel (${t.x+x}, ${t.y+y}) RGBA (${rgba}). ${ink===0?'Transparent: this pixel comes from the real background.':'Opaque: this pixel uses the native sprite palette.'}`;
      row.line=t.sourceStartLine+Math.floor(low/8);row.endLine=t.sourceStartLine+Math.floor(high/8);
      row.reveal.textContent=row.line===row.endLine?`Reveal source row ${row.line}`:`Reveal source rows ${row.line}–${row.endLine}`;
    }
  }
  function refresh(){
    const drawing=getDrawing();
    if(captured&&!current())clear('Experiment cleared because the drawing or panel changed. Build both again to measure the current drawing.');
    if(playing&&getPlaybackState().machineId!==playing.target&&!playing.abort.signal.aborted){
      playing.abort.abort();text('foundryProofStatus','Playback cancelled because the selected machine changed. The measurement is kept; choose its target and press Play again.');
    }
    $('foundryProofStart').disabled=!!abort||!!playing||!!drawing.busy||!drawing.opened;
    for(const row of rows){
      if(!row.play)continue;
      const state=getPlaybackState(),wrong=state.machineId!==row.target.target;
      row.play.disabled=!!playing||!!drawing.busy||!!state.busy||wrong;
      row.choose.hidden=!wrong;row.choose.disabled=!!playing||!!drawing.busy||!!state.busy;
    }
    updateSelection();
  }
  function image(parent,t){
    const figure=element(parent,'figure');figure.className='foundry-proof-frame';
    const canvas=element(figure,'canvas');canvas.width=t.width;canvas.height=t.height;
    canvas.setAttribute('role','img');canvas.setAttribute('aria-label',`${t.name}: actual no-input replay frame with your 8 by 8 drawing at x ${t.x}, y ${t.y}.`);
    const context=canvas.getContext?.('2d');
    if(context){const data=context.createImageData(t.width,t.height);data.data.set(t.frame);context.putImageData(data,0,0);}
    else {canvas.hidden=true;element(figure,'p','Frame canvas unavailable. Text measurements and exports remain available.');}
    element(figure,'figcaption',`${t.width} × ${t.height} native replay frame. No live machine was changed.`);
    const crop=element(figure,'canvas');crop.width=8;crop.height=8;crop.className='foundry-proof-crop';
    crop.setAttribute('role','img');crop.setAttribute('aria-label',`${t.name}: enlarged actual sprite-area pixels, including the background through transparent cells.`);
    const cropContext=crop.getContext?.('2d');
    if(cropContext&&context){cropContext.imageSmoothingEnabled=false;cropContext.drawImage(canvas,t.x,t.y,8,8,0,0,8,8);}else crop.hidden=true;
  }
  function button(parent,label,fn){const evidence=result;const node=element(parent,'button',label);node.type='button';node.addEventListener('click',()=>{if(current()&&result===evidence)return fn();});return node;}
  async function play(t,proof){
    const state=getPlaybackState();
    if(playing||abort||!current()||result!==proof||getDrawing().busy||state.busy||state.machineId!==t.target)return;
    const job={abort:new AbortController(),target:t.target},token=generation;playing=job;
    const isCurrent=()=>token===generation&&current()&&result===proof;
    text('foundryProofStatus',`Checking the exact ${t.name} cartridge and source snapshot before replacing the live run…`);refresh();
    try{
      const outcome=await playMeasured({target:t.target,program:t.program.slice(),source:t.source,sourceHash:t.sourceHash,nativeHash:t.nativeHash,frameHash:t.frameHash,drawingHash:proof.drawingHash,pixels:proof.pixels.slice(),recipe:proof.version},{signal:job.abort.signal,isCurrent});
      if(!isCurrent()||job.abort.signal.aborted)return;
      text('foundryProofStatus',outcome?.status==='started'
        ? `${t.name} measured cartridge loaded; runtime ${outcome.runtime==='paused'?'paused':'ready'} (${t.nativeHash.slice(0,12)}). Source snapshot ${t.sourceHash.slice(0,12)}; drawing ${proof.drawingHash.slice(0,12)}. This is not the open editor. Live play can differ from the no-input measured frame.`
        : 'Playback cancelled or superseded. The measurement is kept; choose this target and try again when ready.');
    }catch(error){if(isCurrent()&&!job.abort.signal.aborted)text('foundryProofStatus','Measured cartridge not started: '+(error.message||'runtime failed')+'. The measurement and downloads are kept.');}
    finally{if(playing===job){playing=null;refresh();}}
  }
  function show(proof){
    const output=$('foundryProofOutput');output.replaceChildren();rows=[];
    const picker=$('foundryProofPixel');picker.replaceChildren();
    proof.pixels.forEach((ink,index)=>{const option=element(picker,'option',`Row ${Math.floor(index/8)+1}, column ${index%8+1} · index ${ink}${ink===0?' (transparent)':''}`);option.value=String(index);});
    $('foundryProofPicker').hidden=false;picker.disabled=false;
    for(const t of proof.targets){
      const section=element(output,'section');section.className='foundry-proof-target';section.setAttribute('aria-label',`${t.name} measured pixel experiment`);
      element(section,'h4',t.name);image(section,t);
      element(section,'p',`${t.verifiedCellCount} indexed cells checked against real native output. ${t.changedPixels} screen pixels differ from the blank-sprite control; every surrounding pixel is unchanged. Palette colors are measured with an independently encoded control cartridge.`);
      const selection=element(section,'p');selection.className='foundry-proof-selection';
      const details=element(section,'details');element(details,'summary','Read the exact compiled source');
      const label=element(details,'label',`${t.name} experiment source (read only)`);
      const source=element(label,'textarea');source.readOnly=true;source.spellcheck=false;source.rows=10;source.value=t.source;
      const row={target:t,selection,source,details,line:t.sourceStartLine,endLine:t.sourceStartLine,reveal:null};
      row.reveal=button(section,'Reveal selected pixel source',()=>{
        details.open=true;const lines=t.source.split('\n'),start=lines.slice(0,row.line-1).reduce((n,line)=>n+line.length+1,0);
        const end=lines.slice(0,row.endLine-1).reduce((n,line)=>n+line.length+1,0)+lines[row.endLine-1].length;
        source.setSelectionRange(start,end);source.focus();
        const style=doc.defaultView?.getComputedStyle?.(source),height=Number.parseFloat(style?.lineHeight)||19.2;
        source.scrollTop=Math.max(0,(row.line-1)*height-(source.clientHeight||150)/2);source.scrollLeft=0;
      });rows.push(row);
      const actions=element(section,'div');actions.className='foundry-actions';
      if(playMeasured&&chooseMachine){
        row.choose=button(actions,`Choose ${t.name} to play`,()=>{
          if(playing||getDrawing().busy||getPlaybackState().busy)return;
          text('foundryProofStatus',`Choose ${t.name} through the normal source/media checks, then press Play this measured cartridge. The measurement is kept; switching alone never starts it.`);
          chooseMachine(t.target);refresh();
        });
        row.play=button(actions,'Play this measured cartridge',()=>play(t,proof));
        row.play.setAttribute('aria-label',`Play this measured ${t.name} cartridge`);
        element(section,'p',`Plays cartridge ${t.nativeHash.slice(0,12)} from source snapshot ${t.sourceHash.slice(0,12)}. Your editor source is not replaced or built.`);
      }
      if(prepareKiro){
        const explain=button(actions,'Explain this pixel with Kiro',()=>{
          try{const instruction=pixelExplanationQuestion(proof,t.target,getDrawing().cursor);prepareKiro(instruction);}
          catch(error){text('foundryProofStatus',error.message);}
        });
        explain.setAttribute('title','Prepare a local Learn draft containing the selected measured bytes and pixel. Review and approve before sending.');
      }
      button(actions,`Download ${t.name} cartridge`,()=>{
        download(new Blob([t.program],{type:'application/octet-stream'}),`foundry-verified.${t.target==='gameboy'?'gb':'nes'}`);
        text('foundryProofStatus',`${t.name} cartridge download started with the measured bytes. A started download does not prove a saved file. Source and drawing are separate.`);
      });
      button(actions,`Download ${t.name} source project`,()=>{
        download(new Blob([serializeProject({...createProject(t.target,t.source),name:'Measured Sprite Foundry'})],{type:'application/json'}),`foundry-verified-${t.target}.second-life.json`);
        text('foundryProofStatus',`${t.name} source-project download started. Export drawing separately to resume pixel editing. Your open project is unchanged.`);
      });
      const identities=element(section,'details');element(identities,'summary','Measurement identities and limits');
      element(identities,'pre',`Source SHA-256: ${t.sourceHash}\nCartridge SHA-256: ${t.nativeHash}\nFrame SHA-256: ${t.frameHash}\nBlank control frame SHA-256: ${t.blankFrameHash}\nCalibration frame SHA-256: ${t.calibrationFrameHash}\n${t.compilerVersion}\n${t.runtimeVersion}${t.runtimeSha256?'\nRuntime WASM SHA-256: '+t.runtimeSha256:''}`);
    }
    element(output,'p','These are fresh no-input replays of source generated from the captured drawing, not your current editor or live game. Only the two pinned homebrew templates are supported. This is not an arbitrary-code debugger, physical-hardware test, or Kiro contribution.');
    updateSelection();$('foundryProofReceipt').disabled=false;
  }
  $('foundryProofStart').addEventListener('click',async()=>{
    const drawing=getDrawing();if(abort||playing||drawing.busy||!drawing.opened)return;
    clear();captured={revision:drawing.revision};abort=new AbortController();
    const token=generation,signal=abort.signal,pixels=drawing.pixels.slice();
    $('foundryProofCancel').hidden=false;text('foundryProofStatus','Building your captured drawing for both consoles, then measuring isolated native replays. No account, upload, or change to the live game.');refresh();
    try{
      const proof=await runProof(pixels,{signal,onProgress:progress=>{
        if(token===generation&&!signal.aborted&&current())text('foundryProofStatus',`${progress.target==='gameboy'?'Game Boy':'NES'}: ${progress.stage==='compile'?'compiling drawing and independent controls':progress.stage==='replay'?'measuring real CPU/video output':'all pixels verified'}.`);
      }});
      if(token!==generation||signal.aborted||!current())return;
      result=proof;show(proof);text('foundryProofStatus','Both consoles measured. Use Inspect pixel, or arrow keys in the drawing grid, to follow actual cartridge bytes and screen pixels without painting. Play an exact measured cartridge below, download it, or keep editing.');
    }catch(error){if(token===generation&&!signal.aborted){result=null;$('foundryProofOutput').replaceChildren();$('foundryProofPicker').hidden=true;$('foundryProofPixel').disabled=true;rows=[];text('foundryProofStatus','Experiment unavailable: '+(error.message||'measurement failed')+'. No predicted result is substituted.');}}
    finally{if(token===generation){abort=null;$('foundryProofCancel').hidden=true;refresh();}}
  });
  $('foundryProofCancel').addEventListener('click',()=>{clear('Experiment cancelled. Your drawing, source and live game are unchanged.');refresh();$('foundryProofStart').focus();});
  $('foundryProofPixel').addEventListener('change',()=>{
    if(!result||!current())return;const index=Number($('foundryProofPixel').value);
    if(!Number.isInteger(index)||index<0||index>63)return;
    selectPixel(index);updateSelection();
  });
  $('foundryProofReceipt').addEventListener('click',()=>{
    if(!result||!current())return;
    const receipt={format:'second-life-pixel-experiment',version:1,recipe:result.version,drawing:{format:'second-life-sprite',version:1,pixels:result.pixels},drawingHash:result.drawingHash,
      scope:'Locally measured supported-template experiment. Not a signature, current-workspace verdict or physical-hardware certification.',
      targets:result.targets.map(({program,frame,tileBytes,...metadata})=>({...metadata,tileBytes:Array.from(tileBytes)}))};
    download(new Blob([JSON.stringify(receipt,null,2)],{type:'application/json'}),'foundry-pixel-experiment.json');
    text('foundryProofStatus','Experiment receipt download started. It contains the drawing, both exact sources and measured hashes. Keep cartridge and editable drawing downloads separately; the receipt is not a signed certificate.');
  });
  clear();refresh();return {refresh,clear};
}
