import {createWorldReplayView} from './world-replay-view.mjs';
import {createWorldPlaytest} from './world-playtest.mjs';
import {createWorldNativeProofView} from './world-native-proof-view.mjs';
import {createWorldChallenge} from './world-challenge.mjs';

/** Editor simulation with a separate explicit, isolated native-verification action. */
export function createWorldPlaytestView({document:doc,mount,getWorld,isAvailable,isBusy,getPixels=()=>null,getRevision=()=>0,download=()=>{},runNativeProof,getPlaybackState,chooseMachine,playVerified,onRouteChange=()=>{},onProofChanged=null}){
  const make=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
  const section=make('section',undefined,'world-playtest');
  section.setAttribute('aria-label','Map playtest');
  const title=make('h4','Test your map');
  const help=make('p','Record a route in the editor. Then compare two runs on a vintage machine or verify the full NES route.');
  help.id='worldPlaytestHelp';
  const toolbar=make('div',undefined,'world-playtest-actions');
  const start=make('button','Test map'),restart=make('button','Restart test'),stop=make('button','End test');
  for(const button of [start,restart,stop]){button.type='button';toolbar.append(button);}
  const board=make('div',undefined,'world-playtest-board');
  board.tabIndex=0;board.setAttribute('role','group');board.setAttribute('aria-describedby','worldPlaytestHelp worldPlaytestStatus');
  const cells=[];
  for(let i=0;i<192;i++){const cell=make('span');cell.setAttribute('aria-hidden','true');cells.push(cell);board.append(cell);}
  const pad=make('div',undefined,'world-playtest-pad'),directions=[];
  for(const [direction,label] of [['up','Move up'],['left','Move left'],['down','Move down'],['right','Move right']]){
    const button=make('button',label);button.type='button';button.dataset.direction=direction;
    button.addEventListener('click',()=>move(direction));directions.push(button);pad.append(button);
  }
  const status=make('p','Start a test to try your map without changing the drawing or source.');
  status.id='worldPlaytestStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  for(const node of [title,help,toolbar,board,pad,status])section.append(node);
  mount.append(section);
  let game=null,state=null,route=[];
  const available=()=>isAvailable()&&!isBusy();
  const routeInfo=make('p','Make a move to start recording your route.');section.append(routeInfo);
  const nativeProof=createWorldNativeProofView({document:doc,mount:section,getInput:()=>game?{world:getWorld(),pixels:getPixels(),route:route.slice()}:null,getRevision,isAvailable:()=>Boolean(game)&&available(),isBusy,download,runProof:runNativeProof,getPlaybackState,chooseMachine,playVerified,onProofChanged});
  const replay=createWorldReplayView({document:doc,mount:section,getInput:()=>game?{world:getWorld(),pixels:getPixels(),route:route.slice()}:null,isAvailable:()=>Boolean(game)&&available(),pairIsAvailable:available,getRevision});
  function describe(state){
    const event={ready:'Test ready.',moved:'Moved.',collected:'Signal collected.',wall:'A wall blocks this move.',edge:'The map edge blocks this move.',locked:'The exit is locked. Collect every signal first.',won:'Map complete! All signals collected and exit reached.',finished:'Map complete. Restart to test again.'}[state.event];
    const collected=state.total-state.remaining;
    const signals=state.total===1?'signal':'signals';
    const moves=state.moves===1?'move':'moves';
    return `${event} ${collected} of ${state.total} ${signals} collected, ${state.remaining} remaining. Row ${Math.floor(state.position/16)+1}, column ${state.position%16+1}. ${state.moves} ${moves}.`;
  }
  function render(){
    const active=Boolean(game);
    section.hidden=!isAvailable();start.disabled=!available();start.hidden=active;
    restart.hidden=!active;stop.hidden=!active;restart.disabled=stop.disabled=!available();
    board.hidden=pad.hidden=!active;
    for(const button of directions)button.disabled=!active||!available()||state.won||route.length>=256;
    routeInfo.textContent=active?`${route.length} of 256 recorded attempts. ${route.length>=256?'Route limit reached. Restart the test to record a new route.':route.length>0?'Next: Try another move, use Compare machines to run this route on two vintage machines, or Verify route on NES. Blocked moves count.':'Make a move to start recording.'}`:'Make a move to start recording your route.';
    nativeProof.refresh();replay.refresh();
    if(!active)return;
    cells.forEach((cell,i)=>{const kind=i===state.position?4:state.tiles[i];cell.dataset.tile=String(kind);cell.textContent=['·','#','◆',state.remaining?'E':'◇','P'][kind];});
    board.setAttribute('aria-label',`Editor map playtest. Arrow keys move. Player row ${Math.floor(state.position/16)+1}, column ${state.position%16+1}.`);
    status.textContent=describe(state);
  }
  function move(direction){if(!game||!available()||state.won||route.length>=256)return;replay.invalidate();nativeProof.invalidate();route.push(direction);state=game.move(direction);onRouteChange();render();}
  function invalidate(message='Map changed. Start a fresh test for the edited map.'){
    replay.invalidate();nativeProof.invalidate('Verification cleared because the playtest ended.');if(!game)return;game=null;state=null;route=[];status.textContent=message;onRouteChange();render();
  }
  start.addEventListener('click',()=>{
    if(!available())return;
    try{replay.invalidate();nativeProof.invalidate();game=createWorldPlaytest(getWorld());route=[];state=game.snapshot();onRouteChange();render();board.focus();}
    catch(error){game=null;status.textContent='Test not started: '+error.message;render();}
  });
  restart.addEventListener('click',()=>{if(!game||!available())return;replay.invalidate();nativeProof.invalidate();route=[];state=game.reset();onRouteChange();render();board.focus();});
  stop.addEventListener('click',()=>{if(!available())return;invalidate('Test ended. Your drawing, map and source are unchanged.');start.focus();});
  board.addEventListener('keydown',event=>{
    if(event.target!==board||event.isComposing||event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!game||!available())return;
    const direction={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[event.key];
    if(direction){event.preventDefault();move(direction);}
  });
  function snapshotRoute(){return game?route.slice():null;}
  function restoreRoute(next){
    if(!available())throw Error('Playtest is unavailable.');
    const captured=createWorldChallenge({title:'Restored route',world:getWorld(),pixels:getPixels(),route:next});
    const candidate=createWorldPlaytest(captured.world);let candidateState=candidate.snapshot();
    for(const direction of captured.route)candidateState=candidate.move(direction);
    replay.invalidate();nativeProof.invalidate('Restored challenge has no native proof. Verify this route on NES again.');
    game=candidate;state=candidateState;route=captured.route.slice();onRouteChange();render();
  }
  render();
  return {invalidate,snapshotRoute,restoreRoute,refresh(){if(!available())invalidate('Test ended. Start a new test when you return.');render();}};
}
