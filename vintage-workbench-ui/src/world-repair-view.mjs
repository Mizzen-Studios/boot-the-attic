import {createWorldRepairChallenge,assessWorldRepair} from './world-repair-challenge.mjs';

// An optional generated design task. Native completion arrives only from the
// existing fresh Worker/replay callback; files and editor simulation cannot award it.
export function createWorldRepairView({document:doc,mount,getInput,getRevision,isAvailable,isBusy,replaceMap,focusMap=()=>{},nextSeed=()=>globalThis.crypto.getRandomValues(new Uint32Array(1))[0]}){
  const make=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const details=make('details',undefined,'world-repair');
  const summary=make('summary','Try a repair challenge');
  const help=make('p','Remove one wall. Keep the start, signals and exit, then find your own winning route. No route is supplied.');
  const fresh=make('button','New repair challenge');fresh.type='button';
  const review=make('section',undefined,'world-repair-review');review.hidden=true;review.setAttribute('aria-label','Review new repair challenge');
  const heading=make('h5','Review this map');heading.tabIndex=-1;
  const identity=make('p'),legend=make('p','P = player · # = wall · ◆ = signal · E = exit · · = floor');
  const board=make('div',undefined,'world-playtest-board world-repair-board');board.setAttribute('aria-hidden','true');
  const mapText=make('pre',undefined,'world-repair-map-text');mapText.setAttribute('aria-label','Challenge map, one row per line');
  const cells=[];for(let i=0;i<192;i++){const c=make('span');cells.push(c);board.append(c);}
  const warning=make('p','Use replaces your map and clears the recorded route and native verification. Your drawing, source and live game stay unchanged. Map Undo can restore the previous map.');
  const use=make('button','Use this challenge map'),cancel=make('button','Cancel');use.type=cancel.type='button';
  const actions=make('div',undefined,'world-playtest-actions');actions.append(use,cancel);
  review.append(heading,identity,legend,board,mapText,warning,actions);
  const goal=make('p'),status=make('p','Generate a map to preview it before replacing anything.');
  status.id='worldRepairStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  details.append(summary,help,fresh,review,goal,status);mount.append(details);
  let staged=null,stageRevision=null,active=null,accepted=null,lastSeed=null;
  const available=()=>isAvailable()&&!isBusy();
  const sameArray=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
  const sameWorld=(a,b)=>a&&b&&a.start===b.start&&sameArray(a.tiles,b.tiles);
  const sameInput=(a,b)=>a&&b&&sameWorld(a.world,b.world)&&sameArray(a.pixels,b.pixels)&&sameArray(a.route,b.route);
  function clearReview(){
    let focused=doc.activeElement,inside=false;
    while(focused){if(focused===review){inside=true;break;}focused=focused.parentNode;}
    staged=null;stageRevision=null;review.hidden=true;use.disabled=true;
    if(inside&&available())fresh.focus();
  }
  function assessment(){try{return active?assessWorldRepair(active,getInput().world):null;}catch{return null;}}
  function refresh(){
    const usable=available();fresh.disabled=!usable;use.disabled=!usable||!staged;cancel.disabled=!staged;
    if(staged&&(!usable||stageRevision!==getRevision())){clearReview();status.textContent='Preview cleared because the map, drawing or panel changed. Generate another challenge when ready.';}
    if(accepted&&(!usable||accepted.revision!==getRevision()||!sameInput(accepted.input,getInput()))){accepted=null;}
    const a=assessment();
    goal.textContent=active?`Challenge ${active.seed}. ${a?.message||'Restore a valid map to continue this challenge.'}`:'';
    if(accepted&&a?.status==='ready')status.textContent='Repair verified. This browser run matched real NES execution for your route: all signals collected and the exit reached.';
    else if(active&&!staged&&/^Repair verified\./.test(status.textContent))status.textContent='Completion cleared. Test your current map and verify the route on NES again.';
  }
  function invalidate(message='Completion cleared. Verify the current route on NES again.'){
    clearReview();accepted=null;if(active)status.textContent=message;refresh();
  }
  fresh.addEventListener('click',()=>{
    if(!available())return;clearReview();accepted=null;
    try{
      let seed=nextSeed();if(seed===lastSeed)seed=(seed+1)>>>0;
      const candidate=createWorldRepairChallenge(seed);lastSeed=seed;staged=candidate;stageRevision=getRevision();
      identity.textContent=`Challenge ${seed}. Generated locally; the seed makes this layout reproducible. This is practice, not a hidden assessment.`;
      const chars=[];cells.forEach((c,i)=>{const k=i===candidate.world.start?4:candidate.world.tiles[i];c.dataset.tile=String(k);c.textContent=['·','#','◆','E','P'][k];chars.push(c.textContent);});
      mapText.textContent=Array.from({length:12},(_,y)=>chars.slice(y*16,y*16+16).join(' ')).join('\n');
      review.hidden=false;status.textContent='New challenge ready to review. Nothing has been replaced.';refresh();heading.focus();
    }catch(error){clearReview();status.textContent='Challenge unavailable: '+(error?.message||'local generation failed');refresh();}
  });
  cancel.addEventListener('click',()=>{if(!staged)return;clearReview();accepted=null;status.textContent='Preview cancelled. Your map, drawing, route and source are unchanged.';refresh();fresh.focus();});
  use.addEventListener('click',()=>{
    if(!staged||!available()||stageRevision!==getRevision()){refresh();return;}
    const candidate=staged;clearReview();accepted=null;
    // Consume before calling the host: synchronous invalidation/re-entry cannot apply twice.
    try{
      if(replaceMap({tiles:candidate.world.tiles.slice(),start:candidate.world.start})!==true)throw Error('the map was not accepted');
      if(!available()||!sameWorld(candidate.world,getInput().world))throw Error('the map did not match the requested challenge');
      active=candidate;status.textContent='Challenge loaded. Paint one wall as Floor, then use Test map and Verify route on NES. Editor reachability alone does not complete it.';
      refresh();focusMap();
    }catch(error){active=null;status.textContent='Challenge not loaded: '+(error?.message||'map replacement failed')+'. Inspect the current map before continuing.';refresh();fresh.focus();}
  });
  function acceptNativeProof(event){
    accepted=null;
    if(event&&active&&available()){
      try{
        const {proof:p,input,revision}=event,now=getInput(),a=assessment(),count=input.route.length;
        if(revision===getRevision()&&sameInput(input,now)&&a?.status==='ready'&&count>0&&count<=256&&
          p.format==='second-life-world-native-proof'&&p.version===1&&p.target==='nes'&&p.status==='matched'&&p.mismatch===null&&
          sameWorld(p.world,input.world)&&sameArray(p.pixels,input.pixels)&&sameArray(p.route,input.route)&&
          p.comparedMoves===count&&p.totalMoves===count&&Array.isArray(p.observations)&&p.observations.length===count+1&&
          p.observations.every((o,i)=>o.matched===true&&o.step===i)&&p.observations.at(-1).observed.remaining===0&&p.observations.at(-1).observed.won===1){
          accepted={revision,input:{world:{start:input.world.start,tiles:input.world.tiles.slice()},pixels:input.pixels.slice(),route:input.route.slice()}};
        }else if(event)status.textContent='Repair not completed. Keep one-wall repair rules, collect every signal, reach the exit, then verify the full route on NES.';
      }catch{status.textContent='Repair not completed. Fresh native verification is required.';}
    }
    refresh();
  }
  refresh();return {refresh,invalidate,acceptNativeProof};
}
