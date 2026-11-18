import {SnapshotHistory} from './snapshot-history.mjs';
import {createWorld,validateWorld,WORLD_TILES,serializeWorldDrawing,parseWorldDrawing} from './world-foundry-core.mjs';
import {createWorldPlaytestView} from './world-playtest-view.mjs';
import {createWorldChallengeView} from './world-challenge-view.mjs';
import {createWorldRepairView} from './world-repair-view.mjs';

/** Map editing and explicitly labelled editor simulation, separate from native gameplay. */
export function createWorldFoundry({document:doc,getPixels,setPixels,getRevision,isOpen,isBusy,onChange,download,getPlaybackState,chooseMachine,playVerified}){
  const $=id=>doc.getElementById(id),cells=[];
  let world=createWorld(),enabled=false,paint=1,cursor=world.start,importIntent=0;
  const history=new SnapshotHistory(world,value=>({tiles:value.tiles.slice(),start:value.start}));
  const note=value=>{$('worldStatus').textContent=value;};
  const clone=value=>({tiles:value.tiles.slice(),start:value.start});
  let challenge=null,playtest=null;
  const repair=createWorldRepairView({document:doc,mount:$('worldEditor'),
    getInput:()=>({world:clone(world),pixels:getPixels(),route:playtest?.snapshotRoute()||[]}),getRevision,
    isAvailable:()=>enabled&&isOpen(),isBusy,focusMap:()=>cells[cursor]?.focus(),replaceMap:next=>{
      if(!enabled||!isOpen()||isBusy())return false;
      challenge?.invalidate();playtest.invalidate();importIntent++;
      changed(next,'Repair challenge map loaded. Source and drawing unchanged.');
      return world.start===next.start&&world.tiles.every((v,i)=>v===next.tiles[i]);
    }});
  playtest=createWorldPlaytestView({document:doc,mount:$('worldEditor'),getWorld:()=>clone(world),isAvailable:()=>enabled&&isOpen(),isBusy,getPixels,getRevision,download,getPlaybackState,chooseMachine,playVerified,onRouteChange:()=>{challenge?.invalidate('The recorded route changed.');repair.refresh();},onProofChanged:event=>repair.acceptNativeProof(event)});
  function restoreChallenge(capsule){
    if(!enabled||!isOpen()||isBusy())return false;
    playtest.invalidate();importIntent++;
    changed(capsule.world,'Challenge map restored. Source unchanged.');
    setPixels(capsule.pixels.slice());
    const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
    if(world.start!==capsule.world.start||!same(world.tiles,capsule.world.tiles)||!same(getPixels(),capsule.pixels))throw Error('The map or drawing did not accept the imported state');
    playtest.restoreRoute(capsule.route);
    if(!same(playtest.snapshotRoute(),capsule.route))throw Error('The recorded route did not accept the imported state');
    note('Challenge restored locally. Map and drawing keep separate undo histories. Verify the restored route on NES again.');
    return true;
  }
  challenge=createWorldChallengeView({document:doc,mount:$('worldEditor'),
    getInput:()=>{const route=playtest.snapshotRoute();return route?.length?{world:clone(world),pixels:getPixels(),route}:null;},
    getRevision,isAvailable:()=>enabled&&isOpen(),isBusy,restore:restoreChallenge,download});
  function changed(next,message){
    if(isBusy())return;
    if(next.start===world.start&&next.tiles.every((v,i)=>v===world.tiles[i]))return;
    challenge?.invalidate();playtest.invalidate();world=clone(next);history.record(world);
    importIntent++;onChange();note(message||'Map edited. Review fresh source to play this version.');render();
  }
  function paintCell(index){
    if(isBusy())return;
    const next=clone(world);
    if(paint===4){next.tiles[index]=0;next.start=index;}
    else {
      if(index===next.start&&paint!==0){note('Move the player before painting this tile.');return;}
      if(paint===3)next.tiles=next.tiles.map(v=>v===3?0:v);
      next.tiles[index]=paint;
    }
    changed(next);
  }
  for(let y=0;y<12;y++){
    const row=doc.createElement('div');row.className='world-grid-row';row.setAttribute('role','row');
    for(let x=0;x<16;x++){
      const i=y*16+x,cell=doc.createElement('button');cell.type='button';cell.setAttribute('role','gridcell');
      cell.addEventListener('focus',()=>{cursor=i;render();});
      cell.addEventListener('click',()=>{cursor=i;paintCell(i);});
      cell.addEventListener('keydown',event=>{
        if(event.isComposing||isBusy()||event.altKey||event.metaKey||(event.ctrlKey&&!['Home','End'].includes(event.key)))return;
        const next={ArrowLeft:y*16+Math.max(0,x-1),ArrowRight:y*16+Math.min(15,x+1),ArrowUp:Math.max(0,y-1)*16+x,ArrowDown:Math.min(11,y+1)*16+x,Home:event.ctrlKey?0:y*16,End:event.ctrlKey?191:y*16+15};
        if(Object.hasOwn(next,event.key)){event.preventDefault();cursor=next[event.key];render();cells[cursor].focus();}
        else if(/^[0-4]$/.test(event.key)){event.preventDefault();paint=Number(event.key);$('worldPaint').value=String(paint);paintCell(i);}
      });
      cells.push(cell);row.append(cell);
    }
    $('worldGrid').append(row);
  }
  function render(){
    $('worldEditor').hidden=!enabled;playtest.refresh();challenge?.refresh();repair.refresh();
    for(const id of ['worldMode','worldPaint','worldReset','worldExport','worldImport'])$(id).disabled=isBusy();
    $('worldUndo').disabled=isBusy()||!history.canUndo;$('worldRedo').disabled=isBusy()||!history.canRedo;
    if(!enabled)return;
    cells.forEach((cell,i)=>{
      const kind=i===world.start?4:world.tiles[i];cell.dataset.tile=String(kind);cell.disabled=isBusy();cell.tabIndex=i===cursor?0:-1;cell.textContent=['·','#','◆','E','P'][kind];
      cell.setAttribute('aria-label',`Row ${Math.floor(i/16)+1}, column ${i%16+1}, ${kind===4?'Player':WORLD_TILES[kind]}`);
    });
    let validation;try{validateWorld(world);validation='Playable layout: every signal and the exit can be reached.';}catch(error){validation=error.message;}
    $('worldValidation').textContent=`${world.tiles.filter(v=>v===2).length}/16 signals · ${validation}`;
  }
  $('worldMode').addEventListener('change',()=>{if(isBusy())return;enabled=$('worldMode').value==='world';challenge?.invalidate();importIntent++;onChange();render();});
  $('worldPaint').addEventListener('change',()=>{const p=Number($('worldPaint').value);if(Number.isInteger(p)&&p>=0&&p<=4)paint=p;});
  $('worldReset').addEventListener('click',()=>changed(createWorld(),'Seed world restored. Undo keeps your map recoverable.'));
  for(const [id,step] of [['worldUndo',-1],['worldRedo',1]])$(id).addEventListener('click',()=>{if(isBusy())return;const previous=history.move(step);if(previous===null)return;challenge?.invalidate();playtest.invalidate();world=previous;importIntent++;onChange();note('Map history restored.');render();});
  $('worldExport').addEventListener('click',()=>{if(isBusy())return;download(new Blob([serializeWorldDrawing(world,getPixels())],{type:'application/json'}),'world-foundry.world.json');note('World and player drawing download started. Source projects and compiled native programs are separate.');});
  $('worldImport').addEventListener('change',async event=>{
    const file=event.target.files?.[0];if(!file||isBusy())return;
    const job=++importIntent,revision=getRevision();
    try{
      if(file.size>8192)throw Error('Choose a World Foundry file under 8 KiB.');
      const result=parseWorldDrawing(await file.text());
      if(job!==importIntent||getRevision()!==revision||!isOpen()||isBusy())return;
      changed(result.world);setPixels(result.pixels);note('World and drawing imported locally. Map and sprite each keep their own undo history.');
    }catch(error){if(job===importIntent)note('World not imported: '+error.message);}
    finally{event.target.value='';}
  });
  note('Edit or test the map here. Verify a recorded route on NES, then explicitly play that verified cartridge. Review and apply source separately to build other native targets.');
  function cancelPendingImport(){repair.invalidate('Panel closed. Verify your repair again when you return.');challenge?.invalidate('The panel closed.');importIntent++;playtest.invalidate('Test ended. Start a new test when you return.');}
  return {render,cancelPendingImport,get enabled(){return enabled;},snapshot:()=>clone(world)};
}
