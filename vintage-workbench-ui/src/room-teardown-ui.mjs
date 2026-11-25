import { TEARDOWNS } from './room-teardown.mjs';

export function bindRoomTeardown({document:doc,getScene,getMachine,beforeOpen}){
  const $=id=>doc.getElementById(id);
  const panel=$('teardownPanel'), open=$('teardownOpen'), close=$('teardownClose'), zoom=$('teardownZoom'), list=$('teardownParts');
  if(!panel||!open||!close||!zoom||!list)return null;
  let state=null, returnFocus=null;
  const parts=new Map();
  function update(next){
    const was=state,restoreFocus=!next&&was&&panel.contains(doc.activeElement);state=next;
    panel.hidden=!next;
    doc.body.classList.toggle('teardown-active',!!next);
    if(!next){
      if(restoreFocus) (returnFocus?.isConnected?returnFocus:$('roomControlsOpen'))?.focus();
      returnFocus=null;
      return;
    }
    if(!was){
      returnFocus=doc.activeElement===$('viewport')?$('viewport'):$('roomControlsOpen');
    }
    $('teardownTitle').textContent=next.spec.revision;
    zoom.hidden=next.level==='board'||!getScene();
    if(was?.id!==next.id){
      list.replaceChildren();parts.clear();
      for(const [id,label] of next.spec.chips){
        const button=doc.createElement('button');button.type='button';button.textContent=label;
        button.addEventListener('click',()=>select(id));
        parts.set(id,button);list.appendChild(button);
      }
    }
    const item=next.spec.chips.find(([id])=>id===(next.hovered||next.selected));
    $('teardownChipName').textContent=item?item[2]:'';
    $('teardownChipInfo').textContent=item?item[3]:(next.level==='open'?'Click the board for a closer look, or choose a component.':'Hover, tap or choose a component to see what it does.');
    for(const [id,button] of parts){
      button.setAttribute('aria-pressed',String(id===next.selected));
      button.classList.toggle('teardown-hover',id===next.hovered);
    }
    if(!was)close.focus({preventScroll:true});
    if(was?.selected!==next.selected&&next.selected){
      const selected=next.spec.chips.find(([id])=>id===next.selected);
      $('teardownAnnouncement').textContent=selected[1]+'. '+selected[3];
    }else if(!was)$('teardownAnnouncement').textContent=next.spec.revision+' teardown. '+$('teardownChipInfo').textContent;
  }
  function select(id){
    if(!state)return;
    const scene=getScene();
    if(scene)scene.selectTeardownChip(id);
    else update({...state,selected:id,hovered:null});
  }
  function shut(){
    const scene=getScene();
    if(scene)scene.setTeardown(false);
    else update(null);
  }
  open.addEventListener('click',()=>{
    const id=getMachine(),spec=TEARDOWNS[id];if(!spec)return;
    beforeOpen();
    const scene=getScene();
    if(scene)scene.setTeardown(true);
    else update({id,spec,level:'board',selected:null,hovered:null});
  });
  close.addEventListener('click',shut);
  zoom.addEventListener('click',()=>{getScene()?.focusTeardown(); if(zoom.hidden)close.focus({preventScroll:true});});
  doc.addEventListener('keydown',event=>{
    if(!state||event.key!=='Escape'||event.defaultPrevented||doc.querySelector('dialog[open]'))return;
    event.preventDefault();shut();
  });
  return {update,get active(){return !!state;},dismissFlat(){if(state&&!getScene())update(null);}};
}
