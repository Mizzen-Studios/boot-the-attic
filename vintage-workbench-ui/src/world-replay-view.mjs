import {REPLAY_MACHINES} from './world-replay-contract.mjs';

export function createWorldReplayView({document:doc,mount,getInput,isAvailable,getRevision=()=>0,run=async(request,options)=>(await import('./world-replay-client.mjs')).runWorldReplayClient(request,options)}){
 const node=(tag,label='')=>{const n=doc.createElement(tag);n.textContent=label;return n;};
 const section=node('details');section.className='world-cell-trace world-route-comparison';
 section.append(node('summary','Try another move'),node('p','Change one recorded move. Compare two fresh runs of the same build.'));
 const toolbar=node('div');toolbar.className='world-cell-trace-controls';section.append(toolbar);
 const field=(label,element)=>{const wrap=node('label',label+' ');wrap.append(element);toolbar.append(wrap);return element;};
 const machine=field('Machine',node('select'));
 const option=(select,value,label)=>{const o=node('option',label);o.value=value;select.append(o);};
 for(const [id,label] of Object.entries(REPLAY_MACHINES))option(machine,id,label);
 const attempt=field('Attempt',node('select')),alternate=field('Try',node('select'));
 const number=(label,max)=>{const control=field(label,node('input'));control.type='number';control.min='1';control.max=String(max);control.step='1';return control;};
 const row=number('Row',12),column=number('Column',16);
 const compare=node('button','Compare runs'),cancel=node('button','Cancel');
 compare.type=cancel.type='button';
 const readout=node('p');readout.setAttribute('role','status');
 toolbar.append(compare,cancel);
 const output=node('div');
 section.append(readout,output);mount.append(section);
 const fields=[machine,attempt,alternate,row,column];
 let pending=null,lastRoute=null,lastRevision;
 const cell=()=>{const r=Number(row.value),c=Number(column.value);return Number.isInteger(r)&&r>=1&&r<=12&&Number.isInteger(c)&&c>=1&&c<=16?(r-1)*16+c-1:null;};
 function directions(route){
  const current=route[Number(attempt.value)-1];
  const previous=alternate.value;
  alternate.replaceChildren();
  for(const move of ['up','down','left','right'])if(move!==current)option(alternate,move,move);
  if(previous!==current&&['up','down','left','right'].includes(previous))alternate.value=previous;
 }
 function refresh(){
  const revision=getRevision();
  if(lastRevision!==undefined&&lastRevision!==revision)invalidate();
  lastRevision=revision;
  const input=isAvailable()?getInput():null;
  const route=input?.route||[];
  if(!route.length&&(pending||lastRoute))invalidate();
  section.hidden=!route.length;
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
  for(const f of fields)f.disabled=Boolean(pending)||!route.length;
  row.parentNode.style.display=column.parentNode.style.display=machine.value==='dos'?'none':'';
  compare.disabled=Boolean(pending)||!route.length||(machine.value!=='dos'&&cell()===null);
  cancel.hidden=!pending;
 }
 function clear(){output.replaceChildren();readout.textContent='';}
 function invalidate(){
  pending?.abort();pending=null;lastRoute=null;clear();
 }
 for(const f of fields)f.addEventListener('input',()=>{
  clear();if(f===attempt)directions(getInput()?.route||[]);refresh();
 });
 cancel.addEventListener('click',()=>{pending?.abort();pending=null;clear();readout.textContent='Replay cancelled.';refresh();compare.focus();});
 section.addEventListener('toggle',()=>{if(!section.open&&pending){invalidate();refresh();}});
 compare.addEventListener('click',async()=>{
  if(compare.disabled||!isAvailable()||pending)return;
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
   const source=result.observation==='vga-status'?'DOS VGA signal counter':result.observation==='packed-ram'?'Atari RAM playfield':'Emulator RAM';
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
 refresh();
 return {refresh,invalidate};
}
