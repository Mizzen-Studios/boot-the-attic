import {createWorldPlaytest} from './world-playtest.mjs';

/** Local editor-only interaction. No native runtime, source, storage or network work. */
export function createWorldPlaytestView({document:doc,mount,getWorld,isAvailable,isBusy}){
  const make=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
  const section=make('section',undefined,'world-playtest');
  section.setAttribute('aria-label','Map playtest');
  const title=make('h4','Test your map');
  const help=make('p','Editor simulation only. Check the map rules here, then Build & run to test your actual native game.');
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
  let game=null,state=null;
  const available=()=>isAvailable()&&!isBusy();
  function describe(state){
    const event={ready:'Test ready.',moved:'Moved.',collected:'Signal collected.',wall:'A wall blocks this move.',edge:'The map edge blocks this move.',locked:'The exit is locked. Collect every signal first.',won:'Map complete! All signals collected and exit reached.',finished:'Map complete. Restart to test again.'}[state.event];
    return `${event} Player row ${Math.floor(state.position/16)+1}, column ${state.position%16+1}. ${state.remaining} of ${state.total} signals remaining. ${state.moves} moves.`;
  }
  function render(){
    const active=Boolean(game);
    section.hidden=!isAvailable();start.disabled=!available();start.hidden=active;
    restart.hidden=!active;stop.hidden=!active;restart.disabled=stop.disabled=!available();
    board.hidden=pad.hidden=!active;
    for(const button of directions)button.disabled=!active||!available()||state.won;
    if(!active)return;
    cells.forEach((cell,i)=>{const kind=i===state.position?4:state.tiles[i];cell.dataset.tile=String(kind);cell.textContent=['·','#','◆',state.remaining?'E':'◇','P'][kind];});
    board.setAttribute('aria-label',`Editor map playtest. Arrow keys move. Player row ${Math.floor(state.position/16)+1}, column ${state.position%16+1}.`);
    status.textContent=describe(state);
  }
  function move(direction){if(!game||!available())return;state=game.move(direction);render();}
  function invalidate(message='Map changed. Start a fresh test for the edited map.'){
    if(!game)return;game=null;state=null;status.textContent=message;render();
  }
  start.addEventListener('click',()=>{
    if(!available())return;
    try{game=createWorldPlaytest(getWorld());state=game.snapshot();render();board.focus();}
    catch(error){game=null;status.textContent='Test not started: '+error.message;render();}
  });
  restart.addEventListener('click',()=>{if(!game||!available())return;state=game.reset();render();board.focus();});
  stop.addEventListener('click',()=>{if(!available())return;invalidate('Test ended. Your drawing, map and source are unchanged.');start.focus();});
  board.addEventListener('keydown',event=>{
    if(event.target!==board||event.isComposing||event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||!game||!available())return;
    const direction={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[event.key];
    if(direction){event.preventDefault();move(direction);}
  });
  render();
  return {invalidate,refresh(){if(!available())invalidate('Test ended. Start a new test when you return.');render();}};
}
