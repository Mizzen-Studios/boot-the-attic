import { hasTeardown } from './room-teardown-catalog.mjs';

// Heavy builders load on the first teardown request, never at scene construction.
const defaultLoadTeardowns=()=>import('./room-teardown.mjs');
const loadBoardReferences=()=>import('./room-board-photos.mjs');

const EDGE=8, POINTER_GAP=14, TOUCH_GAP=56;

// One short sentence for the tooltip. The full text stays in announcements and the flat dialog.
function brief(text,max=110){
  const s=String(text||'').replace(/\s+/g,' ').trim();
  const first=s.match(/^.*?[.!?](?=\s|$)/)?.[0]||s;
  return first.length>max?first.slice(0,max-1).replace(/\s+\S*$/,'')+'…':first;
}
const finite=a=>!!a&&Number.isFinite(a.x)&&Number.isFinite(a.y);

export function bindRoomTeardown({document:doc,getScene,getMachine,beforeOpen,loadTeardowns=defaultLoadTeardowns,initialCatalog=null}){
  const $=id=>doc.getElementById(id);
  const panel=$('teardownPanel'), open=$('teardownOpen'), close=$('teardownClose'), zoom=$('teardownZoom'), list=$('teardownParts');
  if(!panel||!open||!close||!zoom||!list)return null;
  const views=$('teardownViews'),credit=$('teardownCredit'),note=$('teardownAnnouncement');
  const tip=$('teardownTooltip'),tipName=$('teardownTipName'),tipInfo=$('teardownTipInfo');
  const browse=$('teardownBrowse'), win=doc.defaultView;
  let state=null, returnFocus=null, tipAnchor=null, browsing=false, builtViews='',builtParts='';
  const viewButtons=new Map(), partButtons=new Map();

  function showDialog(){
    panel.hidden=false;
    if(panel.open)return false;
    if(typeof panel.showModal==='function'){try{panel.showModal();}catch{panel.setAttribute('open','');}}
    else panel.setAttribute('open','');
    return true;
  }
  function hideDialog(){
    if(panel.open){if(typeof panel.close==='function')panel.close();else panel.removeAttribute('open');}
    panel.hidden=true;
  }

  function hideTip(){
    tipAnchor=null;
    if(tip)tip.hidden=true;
  }
  function placeTip(anchor){
    if(!tip)return;
    const root=doc.documentElement;
    const vw=root?.clientWidth||win?.innerWidth||0, vh=root?.clientHeight||win?.innerHeight||0;
    const w=tip.offsetWidth,h=tip.offsetHeight;
    const clampX=x=>Math.min(Math.max(x,EDGE),Math.max(EDGE,vw-w-EDGE));
    const clampY=y=>Math.min(Math.max(y,EDGE),Math.max(EDGE,vh-h-EDGE));
    let x,y;
    if(!finite(anchor)){x=clampX((vw-w)/2);y=clampY(EDGE+16);}
    else{
      const coarse=!!win?.matchMedia?.('(pointer: coarse)')?.matches;
      const gap=coarse?TOUCH_GAP:POINTER_GAP, pad=6;
      const spots=[
        [anchor.x-w/2,anchor.y-gap-h],                  // above, preferred
        [anchor.x-w/2,anchor.y+(coarse?gap/2:gap+10)],  // below (cursor tail / finger)
        [anchor.x+gap,anchor.y-h/2],                    // right
        [anchor.x-gap-w,anchor.y-h/2],                  // left
      ].map(([sx,sy])=>[clampX(sx),clampY(sy)]);
      const covers=([sx,sy])=>anchor.x>=sx-pad&&anchor.x<=sx+w+pad&&anchor.y>=sy-pad&&anchor.y<=sy+h+pad;
      [x,y]=spots.find(s=>!covers(s))||spots[0];
    }
    tip.style.left=Math.round(x)+'px';tip.style.top=Math.round(y)+'px';
  }
  function showTip(data,anchor){
    if(!tip)return;
    if(tipName.textContent!==data.name)tipName.textContent=data.name;
    if(tipInfo.textContent!==data.info)tipInfo.textContent=data.info;
    tip.hidden=false;
    tipAnchor=anchor;
    placeTip(anchor);
  }
  win?.addEventListener?.('resize',()=>{if(state&&tip&&!tip.hidden)placeTip(tipAnchor);});

  function makeButton(label,handler){
    const button=doc.createElement('button');button.type='button';button.textContent=label;
    button.addEventListener('click',handler);
    return button;
  }
  function renderCatalog(next,flat,catalog,reference){
    $('teardownTitle').textContent=reference.heading||next.spec.revision;
    $('teardownPhotoStatus').textContent=flat
      ?'3D is unavailable here. Browse components or open the credited reference.'
      :reference.note||'3D study model. Unverified copper routing is omitted.';
    const source=boardReferences.BOARD_REFERENCES[next.id],manual=$('teardownManual');
    manual.href=source.url;manual.textContent=source.label;
    credit.href=reference.source;credit.textContent=reference.author+' · '+reference.license;
    zoom.hidden=true; // zoom and focus belong to the 3D scene, not this reference index
    const catalogKey=next.id+':'+flat;
    if(builtViews!==catalogKey){
      builtViews=catalogKey;
      views.replaceChildren();viewButtons.clear();views.hidden=catalog.length<2;
      const available=getScene();
      if(!views.hidden)for(const item of catalog){
        const button=makeButton(item.title,()=>{
          if(available)available.selectTeardownView(item.key);
          else update({...state,view:item.key,selected:null,hovered:null});
        });
        views.appendChild(button);viewButtons.set(item.key,button);
      }
    }
    for(const [id,button] of viewButtons)button.setAttribute('aria-pressed',String(id===reference.key));
    const partKey=catalogKey+':'+reference.key;
    if(builtParts!==partKey){
      builtParts=partKey;list.replaceChildren();partButtons.clear();
      for(const [id,label] of next.spec.chips)if(Object.hasOwn(reference.regions,id)){
        const button=makeButton(label,()=>{
          const scene=getScene();
          if(scene)scene.selectTeardownChip(id);
          else update({...state,selected:id,hovered:null});
        });
        list.appendChild(button);partButtons.set(id,button);
      }
    }
    for(const [id,button] of partButtons)button.setAttribute('aria-pressed',String(id===next.selected));
    const selected=partFor(next,reference,next.selected,next.selectedPart);
    $('teardownChipName').textContent=selected?.[2]||'';
    $('teardownChipInfo').textContent=selected?.[3]||reference.traceSummary||'Choose a component to see what it does.';
    if(showDialog())close.focus({preventScroll:true});
  }

  function findPart(next,reference,id){
    return id&&reference&&Object.hasOwn(reference.regions,id)?next.spec.chips.find(([key])=>key===id):null;
  }
  // A catalog tuple wins. A part without a reference region falls back to the
  // label and info its own chip entry supplied, and only for the id it was sent for.
  function partFor(next,reference,id,extra){
    const found=findPart(next,reference,id);
    if(found)return found;
    if(!id||extra?.id!==id||typeof extra.label!=='string'||typeof extra.info!=='string')return null;
    const label=extra.label.trim(),info=extra.info.trim();
    return label&&info?[id,label,label,info]:null;
  }
  function update(next){
    const render=++renderSeq;
    if(next&&!boardReferences){
      loadBoardReferences().then(data=>{boardReferences=data;}).then(()=>{if(render===renderSeq)update(next);},error=>{
        if(render===renderSeq)showError(error);
      });
      return;
    }
    const was=state;state=next;
    doc.body.classList.toggle('teardown-active',!!next);
    if(!next){
      delete doc.body.dataset.teardownMachine;
      hideTip();hideDialog();browsing=false;builtViews=builtParts='';
      if(was)(returnFocus?.isConnected?returnFocus:$('roomControlsOpen'))?.focus({preventScroll:true});
      returnFocus=null;
      return;
    }
    doc.body.dataset.teardownMachine=next.id;
    if(!was){
      returnFocus=doc.activeElement===$('viewport')?$('viewport'):$('roomControlsOpen');
      if(getScene()&&!browsing)$('viewport')?.focus({preventScroll:true});
    }
    const flat=!getScene(),catalog=boardReferences.BOARD_PHOTOS[next.id];
    const reference=catalog.find(p=>p.key===next.view)||catalog[0];
    const hoverView=catalog.find(p=>p.key===next.hoveredView)||reference;
    const picked=partFor(next,reference,next.selected,next.selectedPart);
    if(flat||browsing){
      hideTip();
      renderCatalog(next,flat,catalog,reference);
    }else{
      const hovered=partFor(next,hoverView,next.hovered,next.hoveredPart);
      if(hovered)showTip({name:hovered[2],info:brief(hovered[3])},next.anchor);
      else if(next.boardAction)showTip({name:hoverView.title,info:next.boardAction},next.anchor);
      else if(picked)showTip({name:picked[2],info:brief(picked[3])},next.selectedAnchor);
      else hideTip();
    }
    if(!was)note.textContent=next.spec.revision+' teardown. Tap a board or component to inspect it.';
    else if(was.selected!==next.selected&&picked)note.textContent=picked[1]+'. '+picked[3];
    else if(was.view!==next.view)note.textContent=reference.heading||reference.title;
  }
  let catalogData=initialCatalog, boardReferences=initialCatalog, specsPromise=null, requestSeq=0, renderSeq=0, lastAsCatalog=false;
  function loadSpecs(){
    if(catalogData)return Promise.resolve(catalogData);
    if(!specsPromise)specsPromise=Promise.resolve().then(loadTeardowns).then(loaded=>{
      if(!loaded?.TEARDOWNS||!loaded.BOARD_PHOTOS||!loaded.BOARD_REFERENCES)throw new Error('empty teardown catalog');
      catalogData=loaded;boardReferences=loaded;return loaded;
    }).catch(error=>{specsPromise=null;throw error;}); // a failed load is retried on the next request
    return specsPromise;
  }
  function setBusy(on){
    for(const button of [open,browse])if(button){
      if(on)button.setAttribute('aria-busy','true');else button.removeAttribute('aria-busy');
    }
  }
  function showError(error){
    const reason=String(error?.message||error||'').replace(/\s+/g,' ').trim().slice(0,120);
    const message='The teardown view could not be loaded'+(reason?' ('+reason+')':'')+'. Check your connection, then try again.';
    builtViews=builtParts='';
    $('teardownTitle').textContent='Teardown unavailable';
    $('teardownPhotoStatus').textContent=message;
    views.replaceChildren();viewButtons.clear();views.hidden=true;
    list.replaceChildren();partButtons.clear();
    list.appendChild(makeButton('Try again',()=>start(lastAsCatalog)));
    $('teardownChipName').textContent='';$('teardownChipInfo').textContent='';
    zoom.hidden=true;hideTip();
    note.textContent=message;
    if(showDialog())(list.firstElementChild||close).focus({preventScroll:true});
  }
  function begin(id,seq){
    const scene=getScene();
    if(scene){
      browsing=lastAsCatalog;
      if(state)update(state);
      else Promise.resolve(scene.setTeardown(true)).catch(error=>{if(seq===requestSeq)showError(error);});
      return;
    }
    browsing=false;
    const spec=catalogData?.TEARDOWNS[id];
    if(spec)update({id,spec,level:'board',selected:null,hovered:null});
  }
  function start(asCatalog){
    const id=getMachine();if(!hasTeardown(id))return;
    beforeOpen();
    lastAsCatalog=asCatalog;
    const seq=++requestSeq;
    // The 3D scene supplies its own spec; only the flat reference needs the full catalog.
    if(getScene()||catalogData){begin(id,seq);return;}
    setBusy(true);note.textContent='Loading teardown…';
    loadSpecs().then(()=>{
      if(seq!==requestSeq)return; // superseded by a newer click
      setBusy(false);
      if(getMachine()===id)begin(id,seq);
    },error=>{
      if(seq!==requestSeq)return;
      setBusy(false);showError(error);
    });
  }
  function shut(){
    requestSeq++;setBusy(false);
    if(getScene())getScene().setTeardown(false);else update(null);
  }
  function closeCatalog(){
    requestSeq++;setBusy(false);
    if(!getScene()){shut();return;}
    hideDialog();browsing=false;
    $('viewport')?.focus({preventScroll:true});
    if(state)update({...state,anchor:null,hovered:null,boardAction:null});
  }
  open.addEventListener('click',()=>start(false));
  browse?.addEventListener('click',()=>start(true));
  close.addEventListener('click',closeCatalog);
  panel.addEventListener('cancel',event=>{event.preventDefault();closeCatalog();});
  doc.addEventListener('keydown',event=>{
    const pending=$('viewport')?.getAttribute?.('aria-busy')==='true';
    if((!state&&!pending)||event.key!=='Escape'||event.defaultPrevented||doc.querySelector('dialog[open]'))return;
    event.preventDefault();shut();
  });
  return {update,reportError:showError,useFlatPhoto(){if(state)update({...state,level:'board',hovered:null,hoveredView:null,anchor:null});},
    get active(){return !!state;},dismissFlat(){if(state&&!getScene())update(null);}};
}
