import { BOARD_PHOTOS, BOARD_REFERENCES } from './room-board-photos.mjs';
import { TEARDOWNS } from './room-teardown.mjs';

export function bindRoomTeardown({document:doc,getScene,getMachine,beforeOpen}){
  const $=id=>doc.getElementById(id);
  const panel=$('teardownPanel'), open=$('teardownOpen'), close=$('teardownClose'), zoom=$('teardownZoom'), list=$('teardownParts');
  if(!panel||!open||!close||!zoom||!list)return null;
  let state=null, returnFocus=null;
  const parts=new Map(),viewButtons=new Map();
  const views=$('teardownViews'),credit=$('teardownCredit');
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
    const flat=!getScene();
    const catalog=flat?BOARD_PHOTOS[next.id].filter(item=>item.asset):BOARD_PHOTOS[next.id],reference=catalog.find(p=>p.key===next.view)||catalog[0];
    $('teardownTitle').textContent=reference.heading||(reference.key==='nes-sw-02'?'NES-SW-02 · Power/reset PCB':next.spec.revision);
    const rebuild=was?.id!==next.id,switched=rebuild||was.view!==next.view;
    if(rebuild){
      const manual=$('teardownManual'),reference=BOARD_REFERENCES[next.id];
      manual.href=reference.url;manual.textContent=reference.label;
      views.replaceChildren();viewButtons.clear();views.hidden=catalog.length<2;
      for(const item of catalog){
        if(catalog.length<2)break;
        const button=doc.createElement('button');button.type='button';button.textContent=item.title;
        button.addEventListener('click',()=>{
          const scene=getScene();
          if(scene)scene.selectTeardownView(item.key);
          else update({...state,view:item.key,selected:null,hovered:null});
        });
        viewButtons.set(item.key,button);views.appendChild(button);
      }
    }
    if(switched){
      credit.href=reference.source;credit.textContent=reference.author+' · '+reference.license;
      for(const [id,button] of viewButtons)button.setAttribute('aria-pressed',String(id===reference.key));
    }
    $('teardownPhotoStatus').textContent=flat
      ?'3D is unavailable here. Browse components or open the credited reference.'
      :reference.note||'3D study model. Unverified copper routing is omitted.';
    zoom.hidden=flat;
    zoom.textContent=next.level==='board'?'Back to assembly':'Focus circuit board';
    const inspectable=id=>Object.hasOwn(reference.regions,id);
    if(switched){
      list.replaceChildren();parts.clear();
      for(const [id,label] of next.spec.chips){
        if(!inspectable(id))continue;
        const button=doc.createElement('button');button.type='button';button.textContent=label;
        button.addEventListener('click',()=>select(id));
        parts.set(id,button);list.appendChild(button);
      }
    }
    const item=next.spec.chips.find(([id])=>inspectable(id)&&id===(next.hovered||next.selected));
    $('teardownChipName').textContent=item?item[2]:'';
    $('teardownChipInfo').textContent=item?item[3]:(reference.traceSummary&&!flat?reference.traceSummary:flat?'Choose a component to see what it does.':next.level==='open'?'Click the board for a closer look, or choose a component.':'Hover, tap or choose a component to see what it does.');
    for(const [id,button] of parts){
      button.setAttribute('aria-pressed',String(id===next.selected));
      button.classList.toggle('teardown-hover',id===next.hovered);
    }
    if(!was)close.focus({preventScroll:true});
    if(was?.selected!==next.selected&&next.selected){
      const selected=next.spec.chips.find(([id])=>id===next.selected);
      if(selected&&inspectable(next.selected))$('teardownAnnouncement').textContent=selected[1]+'. '+selected[3];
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
  zoom.addEventListener('click',()=>{
    const scene=getScene();
    if(state?.level==='board')scene?.showTeardownAssembly();
    else scene?.focusTeardown();
  });
  doc.addEventListener('keydown',event=>{
    if(!state||event.key!=='Escape'||event.defaultPrevented||doc.querySelector('dialog[open]'))return;
    event.preventDefault();shut();
  });
  return {update,useFlatPhoto(){if(state)update({...state,level:'board',hovered:null});},get active(){return !!state;},dismissFlat(){if(state&&!getScene())update(null);}};
}
