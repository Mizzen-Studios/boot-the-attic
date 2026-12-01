import { createNativeClickGuard } from './native-tap.mjs';
import { fitGameFrame } from './game-fit-layout.mjs';

/** Real DOM controls projected onto the two physical display planes. No screenshots of UI. */
export function screenTransform(corners, width, height) {
  // CSS performs native pointer hit testing through this same matrix. Reject
  // clipped, back-facing and degenerate planes rather than letting a bogus
  // transform leave invisible controls over the rest of the room.
  if(!Array.isArray(corners) || corners.length!==4 || !(width>0&&height>0) ||
    !Number.isFinite(width+height) || corners.some(p=>!p || !Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.z)||p.z>=1||p.z<=-1))return null;
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4],c=corners[(i+2)%4];
    if((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)<=1e-8)return null;
  }
  const [p0,p1,p2,p3]=corners;
  const dx1=p1.x-p2.x,dx2=p3.x-p2.x,dx3=p0.x-p1.x+p2.x-p3.x;
  const dy1=p1.y-p2.y,dy2=p3.y-p2.y,dy3=p0.y-p1.y+p2.y-p3.y;
  const denominator=dx1*dy2-dx2*dy1;
  if(Math.abs(denominator)<1e-8)return null;
  const g=(dx3*dy2-dx2*dy3)/denominator,h=(dx1*dy3-dx3*dy1)/denominator;
  const a=p1.x-p0.x+g*p1.x,b=p3.x-p0.x+h*p3.x;
  const d=p1.y-p0.y+g*p1.y,e=p3.y-p0.y+h*p3.y;
  return `matrix3d(${a/width},${d/width},0,${g/width},${b/height},${e/height},0,${h/height},0,0,1,0,${p0.x},${p0.y},0,1)`;
}

/** Fit displayed pixels without assuming that native pixel aspect is square. */
export function fitAspectBox(width,height,aspect) {
  if(!(width>0 && height>0 && aspect>0 && Number.isFinite(aspect)))return {width:0,height:0};
  const fittedWidth=Math.min(width,height*aspect);
  return {width:fittedWidth,height:fittedWidth/aspect};
}

/** clientWidth/clientHeight include padding; CSS max-size constraints do not. */
export function contentBoxSize(clientWidth,clientHeight,style={}) {
  const px=value=>Number.parseFloat(value)||0;
  function dimension(axis,client,before,after) {
    const padding=px(style['padding'+before])+px(style['padding'+after]);
    const resolved=Number.parseFloat(style[axis]);
    if(Number.isFinite(resolved)){
      const inset=style.boxSizing==='border-box'?padding+px(style['border'+before+'Width'])+px(style['border'+after+'Width']):0;
      return Math.max(0,resolved-inset);
    }
    return Math.max(0,(client||0)-padding);
  }
  return {width:dimension('width',clientWidth,'Left','Right'),height:dimension('height',clientHeight,'Top','Bottom')};
}

export function surfaceDimensions(width,aspect) {
  return {width,height:width/aspect};
}

/** Reflow focused editor content inside the glass, never detach the plane. */
export function editorSurfaceWidth(focused,viewportWidth,viewportHeight,aspect) {
  if(!focused || !(viewportWidth>0&&viewportHeight>0))return 1100;
  return Math.round(Math.min(1100,Math.max(320,Math.min(viewportWidth*.88,Math.max(160,viewportHeight-120)*aspect*.88))));
}

/** Portrait compacts the IDE only while a screen is focused. The unfocused desk uses the full 1100px plane, like landscape. */
export function laptopSurfaceWidth(focused,readable,viewportWidth,viewportHeight,aspect) {
  const compactPortrait=!!focused&&viewportWidth<=760&&viewportWidth<viewportHeight*.9;
  return editorSurfaceWidth((focused==='laptop'&&!readable)||compactPortrait,viewportWidth,viewportHeight,aspect);
}

export function createRoomSurfaces({scene,releaseKeyboard,isKeyboardCaptured,onMachineFocus=()=>{},onViewChanged=()=>{},onControlKey=()=>false,onControlTap=()=>false,onControlTapCancel=()=>{},onControlAction=()=>{},controlActionPressed=()=>false}) {
  const $=id=>document.getElementById(id), body=document.body;
  const laptop=$('workbenchScreen'),machine=$('screenPanel'),room=document.querySelector('.room');
  room.append(laptop);
  const surfaces={laptop,machine};
  const opener={laptop:$('editorOpen'),machine:$('playOpen')};
  let focused=null,returnFocus=null,lastLayout=null,forwarding=false,zoomGesture=null,readable=false,physicalView=false,fullWindow=false,lastTextFocus=null;
  let backgroundInert=[],fullWindowFromDesk=false;
  // Two-machine lab readiness polling. Leaving the full workspace cancels it (see cancelLab).
  let labToken=0,labTimer=null,labPending=false;

  // --- Fit mode state ---
  let fitActive=false;
  // Elements hidden/inerted during Fit; restored exactly on exit.
  let fitHidden=[];   // [{element, hiddenBefore, inertBefore}]
  let screenCloseup=false;
  /** @type {{id:number,x:number,y:number,complete:boolean}|null} */
  let screenTap=null;
  let fitEntryMachine=null; // body.dataset.activeMachine at enterFit time

  const fullWindowButton=$('ideFullscreen');

  function canFocusControl(target,container) {
    if(!target?.isConnected||target.disabled||!container.contains(target))return false;
    for(let node=target;node;node=node.parentElement){if(node.hidden||node.inert||(node.tagName==='DIALOG'&&!node.open))return false;}
    const style=typeof window.getComputedStyle==='function'?window.getComputedStyle(target):{};
    return style.display!=='none'&&style.visibility!=='hidden'&&(!target.getClientRects||target.getClientRects().length>0);
  }

  laptop.addEventListener('focusin',event=>{if(['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))lastTextFocus=event.target;});

  /** Drops a pending lab poll: no later focus, DOM change or timeout message. Safe before the lab is wired. */
  function cancelLab() {
    labToken++;
    if(labTimer!==null){clearTimeout(labTimer);labTimer=null;}
    if(!labPending)return;
    labPending=false;labSay('');
  }

  function syncFullWindow(value) {
    // These room targets are siblings of the editor, not part of either
    // surface. Hiding them visually is insufficient to remove their Tab stops.
    if(!value&&fullWindow)cancelLab();
    if(value&&!fullWindow){
      backgroundInert=['viewport','machineSelector','webglFallback'].map($).filter(Boolean).map(element=>({element,inert:element.inert}));
      for(const {element} of backgroundInert)element.inert=true;
    }else if(!value&&fullWindow){
      for(const {element,inert} of backgroundInert)element.inert=inert;
      backgroundInert=[];
    }
    fullWindow=value;body.classList.toggle('ide-full-window',fullWindow);
    // The opaque full-window workspace completely covers the room canvas.
    scene?.setPresentationEnabled?.(!fullWindow);
    const label=fullWindow?'Restore monitor':'Full workspace';
    fullWindowButton?.setAttribute('aria-pressed',String(fullWindow));
    fullWindowButton?.setAttribute('aria-label',label);fullWindowButton?.setAttribute('title',label);
    const text=$('ideFullscreenLabel');if(text)text.textContent=label;
    // Full window is the same native editor, sized by viewport CSS rather than
    // the physical glass. Do not leave a stale, possibly clipped homography.
    if(fullWindow||!lastLayout){
      laptop.style.width='';laptop.style.height='';laptop.style.transform=fullWindow?'none':'';
      laptop.classList.remove('is-projected','projection-missing','compact-screen');
    }
  }

  // The flat miniature monitor can be shorter than its own IDE chrome at high
  // zoom. Reuse the existing full-workspace mode for Library, never a modal.
  function libraryNeedsSpace() {
    return body.classList.contains('flat-room') && !$('gameLibraryPanel')?.hidden &&
      !!$('gameLibraryPanel') && laptop.clientHeight > 0 && laptop.clientHeight < 320;
  }

  function focusEditor(preserveField=false,requestedTarget=null) {
    const compact=laptop.classList.contains('ide-compact'),filesPeek=laptop.classList.contains('files-peek'),sidebarVisible=!compact||filesPeek;
    let editorTarget;
    // An explicit owned target is a caller-managed focus handoff. Library may
    // still be moving Search out of its CSS-hidden narrow filter grid. Activate
    // the surface now without promoting another pane; the caller focuses its
    // prepared control synchronously afterward. Never focus a hidden/inert field.
    if(requestedTarget?.isConnected&&laptop.contains(requestedTarget)){
      if(!canFocusControl(requestedTarget,laptop))return;
      editorTarget=requestedTarget;
    }
    else if(preserveField&&canFocusControl(lastTextFocus,laptop))editorTarget=lastTextFocus;
    else if(laptop.classList.contains('kiro-open'))editorTarget=$('kiroInstruction');
    else if(compact&&laptop.classList.contains('creation-guide-open'))editorTarget=$('creationAction');
    else if(compact&&laptop.classList.contains('foundry-open'))editorTarget=$('foundryPaint');
    else if(compact&&laptop.classList.contains('learning-open'))editorTarget=$('learningAction')?.disabled?$('learningSelect'):$('learningAction');
    else if($('gameLibraryPanel')&&!$('gameLibraryPanel').hidden)editorTarget=$('librarySearch');
    else if(sidebarVisible&&laptop.classList.contains('search-open'))editorTarget=$('ideFindText');
    else if(sidebarVisible&&laptop.classList.contains('run-open'))editorTarget=$('ideEntryFile');
    else if(filesPeek)editorTarget=$('projectName');
    else if($('ideNoEditors')&&!$('ideNoEditors').hidden)editorTarget=$('ideReopenFile');
    else editorTarget=laptop.classList.contains('secondary-active')?$('ideSecondarySource'):$('source');
    const target=editorTarget||$('source');
    target.focus({preventScroll:true});
    if($('gameLibraryPanel')?.contains(target))target.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'auto'});
  }

  function setFullWindow(value,{returnToDesk=false}={}) {
    value=!!value;if(value===fullWindow)return;
    // Exit Fit before entering full-window to avoid inert snapshot overlap.
    if(value && fitActive)exitFit(false);
    if(value)fullWindowFromDesk=returnToDesk&&!!scene&&!focused;
    const restoreDesk=!value&&fullWindowFromDesk;fullWindowFromDesk=value&&fullWindowFromDesk;
    syncFullWindow(value);releaseControls();zoomGesture=null;
    if(restoreDesk){back();return;}
    if(fullWindow)focus('laptop',false,true);
    else{
      releaseKeyboard();if(lastLayout)layout(lastLayout);
      if(focused==='laptop') {
        if(libraryNeedsSpace()) {
          $('libraryClose')?.click();
          const target=$('libraryOpen');target?.focus({preventScroll:true});
          target?.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'auto'});
        } else focusEditor(true);
      }
    }
  }

  fullWindowButton?.addEventListener('click',()=>setFullWindow(!fullWindow,{returnToDesk:true}));
  syncFullWindow(false);

  if(!document.getElementById('ideOutputToggle')){
    const detailsButton=document.createElement('button');detailsButton.textContent='Build details';detailsButton.setAttribute('aria-expanded','false');laptop.querySelector('.surface-chrome').append(detailsButton);
    detailsButton.addEventListener('click',()=>{const open=laptop.classList.toggle('show-details');detailsButton.setAttribute('aria-expanded',String(open));});
  }

  const framebuffer=$('flatScreen'),frameWindow=document.createElement('div');frameWindow.className='frame-window';machine.append(frameWindow);frameWindow.append(framebuffer);

  function frameAspect(){
    const parts=String(framebuffer.style.aspectRatio||'').split('/').map(Number);
    const ratio=parts.length===2?parts[0]/parts[1]:parts[0];
    return ratio>0&&Number.isFinite(ratio)?ratio:((framebuffer.width||640)/(framebuffer.height||400));
  }

  function fitFramebuffer(contentRect=null){
    const style=typeof window.getComputedStyle==='function'?window.getComputedStyle(frameWindow):{};
    const box=contentRect||contentBoxSize(frameWindow.clientWidth,frameWindow.clientHeight,style);
    const size=fitActive
      ?fitGameFrame(box.width,box.height,framebuffer.width||640,framebuffer.height||400,frameAspect())
      :fitAspectBox(box.width,box.height,frameAspect());
    if(size.width){framebuffer.style.width=size.width+'px';framebuffer.style.height=size.height+'px';}
  }

  if(typeof ResizeObserver==='function')new ResizeObserver(entries=>fitFramebuffer(entries.find(entry=>entry.target===frameWindow)?.contentRect)).observe(frameWindow);

  const keyboardActions=document.querySelector('.keyboard-actions'),touch=document.querySelector('.touch-keys');
  // Transport/touch controls belong beside the physical computer. They must
  // never resize the framebuffer when the camera moves closer to its glass.
  const controlDeck=document.createElement('div');controlDeck.id='machineControls';controlDeck.className='machine-control-deck';
  controlDeck.setAttribute('role','region');controlDeck.setAttribute('aria-label','Vintage computer controls');room.append(controlDeck);
  controlDeck.append(keyboardActions,touch);

  const controlsToggle=document.createElement('button');controlsToggle.className='controls-toggle';controlsToggle.textContent='Tools';controlsToggle.setAttribute('aria-expanded','false');controlsToggle.setAttribute('aria-label','Show build and project controls');
  controlsToggle.addEventListener('click',()=>{const open=controlDeck.classList.toggle('show-transport');controlsToggle.setAttribute('aria-expanded',String(open));});controlDeck.append(controlsToggle);

  const actions=document.createElement('div');actions.id='machineTransportActions';actions.className='screen-actions surface-chrome';controlsToggle.setAttribute('aria-controls',actions.id);
  for(const [target,label] of [['availableMachineBtn','Use a working machine'],['startBtn','Build & run'],['pauseBtn','Pause'],['stopBtn','Stop'],['saveBtn','Save project']]) {
    const button=document.createElement('button');button.dataset.action=target;button.textContent=label;
    button.addEventListener('click',()=>{forwarding=true;try{$(target).click();}finally{forwarding=false;}});actions.append(button);
  }
  const closeupButton=document.createElement('button');closeupButton.type='button';closeupButton.hidden=!scene;actions.append(closeupButton);
  closeupButton.addEventListener('click',()=>setScreenCloseup(!screenCloseup));
  const code=document.createElement('button');code.textContent='Edit code ↗';code.addEventListener('click',()=>focus('laptop'));actions.append(code);
  controlDeck.append(actions);

  const hint=document.createElement('p');hint.className='screen-state';controlDeck.append(hint);
  const status=document.createElement('p');status.className='screen-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');controlDeck.append(status);

  // --- Fit Game button ---
  const fitBtn=document.createElement('button');
  fitBtn.id='fitGameBtn';
  fitBtn.className='fit-game-btn';
  fitBtn.type='button';
  fitBtn.textContent='Fit game';
  fitBtn.setAttribute('aria-label','Fit game to screen');
  fitBtn.setAttribute('aria-pressed','false');
  fitBtn.setAttribute('title','Fit game to screen');
  // Insert into the screen-panel surface-chrome so it appears with other panel controls.
  const machineSurfaceChrome=machine.querySelector('.surface-chrome');
  if(machineSurfaceChrome)machineSurfaceChrome.append(fitBtn);

  function isFitAvailable(){
    // Only available: no scene (flat-room), focused===machine, not in editor full-window.
    return !scene && body.classList.contains('flat-room') && focused==='machine' && !fullWindow;
  }

  function syncFitButton(){
    fitBtn.hidden=!isFitAvailable();
    fitBtn.setAttribute('aria-pressed',String(fitActive));
    const label=fitActive?'Restore screen':'Fit game';
    fitBtn.textContent=label;fitBtn.setAttribute('aria-label',label);
    fitBtn.setAttribute('title',fitActive?'Restore screen. Escape first releases the keyboard, then restores this view.':'Fit the whole native screen to this window');
    fitBtn.disabled=!isFitAvailable();
  }

  function enterFit(){
    // Guard: only enter when available.
    if(!isFitAvailable())return;
    if(fitActive)return;
    // Release any held inputs before layout transition.
    releaseKeyboard();
    releaseControls();
    fitActive=true;
    fitEntryMachine=body.dataset.activeMachine;
    // Hide/inert room chrome while Fit is active. Record exact prior state.
    fitHidden=[];
    const chrome=[...document.querySelectorAll('.masthead,.view-tools,.skip'),$('webglFallback'),$('machineSelector'),$('viewport'),$('roomControlsOpen')].filter(Boolean);
    for(const el of new Set(chrome)){
      fitHidden.push({element:el,hiddenBefore:el.hidden,inertBefore:el.inert});el.hidden=true;el.inert=true;
    }
    body.classList.add('fit-game-active');
    syncFitButton();
    fitFramebuffer();
    // Prefer toggle focus on the fit button itself; it stays visible and labelled.
    if(canFocusControl(fitBtn,machine))fitBtn.focus({preventScroll:true});
  }

  function exitFit(restoreFocus=true){
    if(!fitActive)return;
    // releaseKeyboard renders runtime and can re-enter refresh. Latch off first.
    fitActive=false;
    fitEntryMachine=null;
    releaseKeyboard();
    releaseControls();
    // Restore exact prior state of hidden elements.
    for(const {element,hiddenBefore,inertBefore} of fitHidden){
      element.hidden=hiddenBefore;
      element.inert=inertBefore;
    }
    fitHidden=[];
    body.classList.remove('fit-game-active');
    fitBtn.setAttribute('aria-pressed','false');
    fitFramebuffer();
    syncFitButton();
    if(restoreFocus&&canFocusControl(fitBtn,machine))fitBtn.focus({preventScroll:true});
  }

  fitBtn.addEventListener('click',()=>{
    if(!isFitAvailable()&&!fitActive)return;
    if(fitActive)exitFit(true);
    else enterFit();
  });

  const keyDetails=document.createElement('details'),keySummary=document.createElement('summary'),keyGrid=document.createElement('div');
  keyDetails.className='physical-key-details';keyDetails.hidden=true;keySummary.textContent='All physical keys';keyGrid.className='physical-key-grid';keyDetails.append(keySummary,keyGrid);controlDeck.append(keyDetails);

  let keySignature='',nativeKeys=[];
  function releaseControls(){for(const key of nativeKeys)key.release();}

  function syncPhysicalKeys(points) {
    if(!points?.length)return;
    const keys=[...new Map(points.map(key=>[key.code,key])).values()],signature=body.dataset.activeMachine+':'+keys.map(k=>k.code).join(',');
    if(signature===keySignature)return;
    releaseControls();keySignature=signature;keyDetails.hidden=false;keyGrid.replaceChildren();nativeKeys=[];
    for(const {code,label,kind} of keys){
      const button=document.createElement('button');button.type='button';button.textContent=label||code.replace(/^(Key|Digit|C64)/,'');button.setAttribute('aria-label','Hold '+button.textContent);button.setAttribute('aria-pressed','false');
      if(kind==='action'||kind==='toggle'){
        button.setAttribute('aria-label',button.textContent);
        if(kind==='action')button.removeAttribute('aria-pressed');
        const sync=()=>{if(kind==='toggle')button.setAttribute('aria-pressed',String(controlActionPressed(code)));};
        button.addEventListener('click',()=>{if(!button.disabled){onControlAction(code);sync();}});
        sync();button.disabled=$('focusBtn').disabled;keyGrid.append(button);
        nativeKeys.push({button,release:sync,sync});
        continue;
      }
      const owners=new Map(),clickGuard=createNativeClickGuard();let tapping=false;
      const pressed=()=>button.setAttribute('aria-pressed',String(tapping||owners.size>0));
      const press=id=>{if(owners.has(id)||button.disabled)return;const owner={button,id};if(onControlKey(code,true,owner)){owners.set(id,owner);pressed();}};
      const release=id=>{const owner=owners.get(id);if(!owner)return;owners.delete(id);onControlKey(code,false,owner);pressed();if(typeof id==='number'&&button.hasPointerCapture?.(id)){try{button.releasePointerCapture(id);}catch{}}};
      const releaseAll=()=>{for(const id of [...owners.keys()])release(id);onControlTapCancel(button);tapping=false;clickGuard.clear();pressed();};
      button.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();try{button.setPointerCapture?.(event.pointerId);}catch{return;}press(event.pointerId);});
      for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,event=>release(event.pointerId));
      button.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();clickGuard.down();if(!event.repeat)press('keyboard');}});
      button.addEventListener('keyup',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();release('keyboard');clickGuard.up();}});
      button.addEventListener('click',event=>{if(!button.disabled&&clickGuard.accepts(event))onControlTap(code,button,active=>{tapping=active;pressed();});});
      button.addEventListener('blur',releaseAll);button.disabled=$('focusBtn').disabled;keyGrid.append(button);nativeKeys.push({button,release:releaseAll});
    }
  }

  const gameboyTools=$('gameboyTools'),physicalOpen=$('physicalOpen');
  physicalOpen?.addEventListener('click',()=>focus('machine',true));
  controlDeck.addEventListener('focusin',event=>{
    gameboyTools?.setAttribute('aria-expanded','true');
    // Native Tab may reveal only a sliver inside the nested horizontal strip.
    // Reveal the complete target through both scroll containers, only in Fit.
    const target=event.target;
    if(fitActive&&target?.tagName==='BUTTON'&&canFocusControl(target,controlDeck)){
      target.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'});
    }
  });
  controlDeck.addEventListener('focusout',event=>{
    if(!controlDeck.contains(event.relatedTarget))gameboyTools?.setAttribute('aria-expanded',String(controlDeck.classList.contains('show-gameboy-tools')));
  });
  gameboyTools?.addEventListener('click',()=>{
    const open=controlDeck.classList.toggle('show-gameboy-tools');
    gameboyTools.setAttribute('aria-expanded',String(open));
    if(open){
      const target=[...controlDeck.querySelectorAll('button')].find(button=>canFocusControl(button,controlDeck));
      (target||$('roomControlsOpen')||gameboyTools).focus({preventScroll:true});
    }else ($('roomControlsOpen')||gameboyTools).focus({preventScroll:true});
  });

  function syncControls(){
    $('readableView').disabled=!scene;
    const destination=readable||!scene?machine:room;
    if(controlDeck.parentElement!==destination)destination.append(controlDeck);
    controlDeck.hidden=focused!=='machine';controlDeck.inert=focused!=='machine';
    // Every projected console now uses the physical play view by default.
    // Keep the native deck available without covering its 3D targets.
    const physicalHardware=!!scene&&!readable&&focused==='machine';
    const physicalGameboy=physicalHardware&&body.dataset.activeMachine==='gameboy';
    body.classList.toggle('physical-gameboy',physicalGameboy);body.classList.toggle('physical-hardware',physicalHardware);
    if(physicalOpen){physicalOpen.hidden=!scene||readable;physicalOpen.setAttribute('aria-pressed',String(physicalHardware));}
    if(gameboyTools)gameboyTools.textContent=physicalGameboy?'Game Boy tools':'Machine tools';
    if(gameboyTools)gameboyTools.hidden=!physicalHardware;
    if(!physicalHardware){controlDeck.classList.remove('show-gameboy-tools');gameboyTools?.setAttribute('aria-expanded','false');}
    syncFitButton();
  }

  function setReadable(value){
    readable=!!value;body.classList.toggle('readable-screens',readable);scene?.setPhysicalControlsEnabled?.(!readable);
    $('readableView').setAttribute('aria-pressed',String(readable));
    $('readableView').textContent=readable?'Use 3D screen':'Readable view';
    syncControls();if(lastLayout)layout(lastLayout);fitFramebuffer();refresh();
  }

  $('readableView').addEventListener('click',()=>{
    if(!scene)return;
    releaseKeyboard();setReadable(!readable);
    if(readable&&!focused)focus('laptop');
  });

  /** @param {boolean} value */
  function setScreenCloseup(value) {
    screenCloseup=!!scene&&focused==='machine'&&value;
    closeupButton.textContent=screenCloseup?'Show screen and controls':'Screen close-up';
    if(focused==='machine')scene?.focusScreen?.(screenCloseup?'screen':physicalView?'controls':'machine');
  }
  closeupButton.textContent='Screen close-up';
  framebuffer.addEventListener('pointerdown',event=>{
    screenTap=event.isPrimary!==false&&event.button===0&&focused==='machine'
      ?{id:event.pointerId,x:event.clientX,y:event.clientY,complete:false}:null;
  });
  framebuffer.addEventListener('pointermove',event=>{
    if(screenTap?.id===event.pointerId&&Math.hypot(event.clientX-screenTap.x,event.clientY-screenTap.y)>8)screenTap=null;
  });
  framebuffer.addEventListener('pointerup',event=>{
    if(screenTap?.id===event.pointerId)screenTap.complete=Math.hypot(event.clientX-screenTap.x,event.clientY-screenTap.y)<=8;
  });
  framebuffer.addEventListener('pointercancel',()=>{screenTap=null;});
  framebuffer.addEventListener('click',event=>{
    const tap=screenTap;screenTap=null;
    if(focused!=='machine')return;
    if(!isKeyboardCaptured())$('focusBtn').click();
    if(scene&&tap?.complete&&event.detail>0&&
       (typeof event.pointerId!=='number'||event.pointerId<=0||event.pointerId===tap.id))
      setScreenCloseup(!screenCloseup);
  });

  function focus(which,controls=false,preserveField=false,requestedTarget=null) {
    if(!surfaces[which])return;
    if(which!=='laptop'&&fullWindow)syncFullWindow(false);
    // Exit Fit if moving to editor.
    if(which==='laptop'&&fitActive)exitFit(false);
    if(which==='laptop'&&!fullWindow&&libraryNeedsSpace())syncFullWindow(true);
    releaseKeyboard();
    if(!focused)returnFocus=opener[which];
    focused=which;physicalView=which==='machine'&&controls; body.dataset.screen=which;
    for(const [name,surface] of Object.entries(surfaces)){
      surface.classList.toggle('surface-focused',name===which);
      surface.inert=name!==which;
    }
    syncControls();if(lastLayout)layout(lastLayout);
    $('deskReturn').hidden=false;screenTap=null;setScreenCloseup(false);
    if(which!=='machine')scene?.focusScreen?.(which);
    if(which==='laptop')focusEditor(preserveField,requestedTarget);
    else {
      $('flatScreen').focus({preventScroll:true});
      onMachineFocus();
    }
    fitFramebuffer();refresh();onViewChanged();
  }

  function roomReturnTarget() {
    const target=returnFocus?.isConnected?returnFocus:$('editorOpen');
    // Openers may now live inside the Room controls dialog. A connected button
    // in a closed dialog cannot receive focus, so return to its visible trigger.
    for(let node=target;node;node=node.parentElement){
      if(node.hidden||node.inert||(node.tagName==='DIALOG'&&!node.open))return $('roomControlsOpen')||$('editorOpen');
    }
    return target;
  }

  function back({focusRoom=false}={}) {
    releaseKeyboard();
    // Exit Fit before syncFullWindow to avoid inert snapshot overlap.
    if(fitActive)exitFit(false);
    fullWindowFromDesk=false;syncFullWindow(false);focused=null;physicalView=false;screenTap=null;setScreenCloseup(false);delete body.dataset.screen;setReadable(false);
    for(const surface of Object.values(surfaces)){surface.classList.remove('surface-focused');surface.inert=false;}
    // There is no room to return to after WebGL failure. Keep a usable editor
    // behind the Room menu/selector, including after Escape or closing play.
    if(!scene)focus('laptop',false,true);
    // Focused editor width is narrow in portrait; resize to the overview plane now.
    if(lastLayout)layout(lastLayout);
    $('deskReturn').hidden=true;scene?.focusScreen?.(null);refresh();
    (focusRoom&&scene?$('viewport'):roomReturnTarget()).focus({preventScroll:true});returnFocus=null;onViewChanged();
  }

  document.addEventListener('pointerdown',event=>{
    if(event.isPrimary!==false && event.button===0)zoomGesture=null;
  },true);
  document.addEventListener('pointercancel',event=>{
    if(zoomGesture?.pointerId===event.pointerId)zoomGesture=null;
  },true);
  document.addEventListener('click',event=>{
    if(!forwarding && zoomGesture && event.detail>0 &&
      (typeof event.pointerId!=='number' || event.pointerId<=0 || zoomGesture.pointerId===event.pointerId)){
      zoomGesture=null;event.preventDefault();event.stopPropagation();
    }
  },true);

  const deskButton = target => !!scene && !focused && !fullWindow && !!target?.closest?.('button');
  for(const [name,surface] of Object.entries(surfaces)){
    opener[name].addEventListener('click',()=>focus(name));
    surface.addEventListener('pointerdown',event=>{
      if(event.button!==0 || event.isPrimary===false || focused===name || deskButton(event.target))return;
      zoomGesture={pointerId:event.pointerId};
      event.preventDefault();event.stopPropagation();focus(name);
    },true);
    // Keyboard/assistive activation with no pointer sequence still focuses a
    // distant screen safely; focused controls and forwarded actions stay native.
    surface.addEventListener('click',event=>{if(!forwarding && focused!==name && !deskButton(event.target)){event.preventDefault();event.stopPropagation();focus(name);}},true);
    surface.addEventListener('focusin',event=>{if(focused!==name && !deskButton(event.target))focus(name);});
  }

  const returnToDesk=event=>back({focusRoom:event.detail>0});
  $('deskReturn').addEventListener('click',returnToDesk);$('closeEditor').addEventListener('click',returnToDesk);
  $('closeScreen').addEventListener('click',back);
  $('skipEditor').addEventListener('click',event=>{event.preventDefault();focus('laptop');});

  $('roomStartLearning')?.addEventListener('click',()=>{
    setFullWindow(true);returnFocus=$('roomStartLearning');
    if($('learningPanel')?.hidden)$('learningToggle')?.click();
    else $('learningTitle')?.focus();
  });

  // Two-machine lab: reveal the existing immutable Foundry -> World DOS / Game Boy sample.
  // It only opens panels and sets sample selectors. It never presses Run, and never reads or writes source or project data.
  const labButton=$('twoMachineLab'),labStatus=$('twoMachineLabStatus');
  let labLine='';
  const labSay=(text,{replaceOnly=false}={})=>{
    if(labStatus){labStatus.textContent=text;labStatus.hidden=!text;}
    // The IDE status line is shared. A later build or emulator status replaces our text and is never overwritten by it.
    const line=$('status');
    if(line&&text&&(!replaceOnly||line.textContent===labLine)){line.textContent=text;labLine=text;}
  };
  const emit=(node,type)=>{if(typeof node.dispatchEvent==='function'&&typeof Event==='function')node.dispatchEvent(new Event(type,{bubbles:true}));};
  function openTwoMachineLab(){
    if(!labButton)return;
    cancelLab();
    const token=++labToken;
    labPending=true;
    setFullWindow(true);returnFocus=labButton;
    labSay('Opening the two-machine lab.');
    let toggled=false,tries=0,keep=null;
    const wait=()=>{labTimer=setTimeout(step,100);};
    const step=()=>{
      labTimer=null;
      if(token!==labToken)return;
      // The workspace was closed or replaced by another view while waiting.
      if(!fullWindow){cancelLab();return;}
      if(!toggled){toggled=true;const panel=$('foundryPanel');if(!panel||panel.hidden)$('foundryToggle')?.click();}
      const sample=laptop.querySelector('.world-replay-sample'),mode=$('worldMode');
      // Decide once, before any change, whether the visitor already has their own sample state.
      // Only a fresh sample gets the explicit DOS and Game Boy defaults, set before the view reports ready.
      if(sample&&mode&&keep===null){
        const current=laptop.querySelector('.world-route-comparison'),shown=sample.querySelector('.world-replay-sample-result');
        const running=[...sample.querySelectorAll('button')].some(button=>!button.classList.contains('world-replay-sample-run')&&!button.hidden);
        keep=mode.value==='world'||running||!!(shown&&!shown.hidden)||!!(current&&current.open&&!current.hidden);
        if(!keep){
          const [first,second]=sample.querySelectorAll('select');
          for(const [select,value] of [[first,'dos'],[second,'gameboy']])if(select&&select.value!==value){select.value=value;emit(select,'input');emit(select,'change');}
        }
      }
      if(sample&&mode&&mode.value!=='world'&&!mode.disabled){mode.value='world';emit(mode,'change');}
      const section=laptop.querySelector('.world-route-comparison');
      if(!sample||!mode||mode.value!=='world'||!section||section.hidden){
        if(++tries<50){wait();return;}
        labPending=false;
        labSay('The two-machine lab is not ready yet. Open Create, choose World, then use Try the sample.');
        return;
      }
      section.open=true;
      const [first]=sample.querySelectorAll('select');
      const target=[first,section.querySelector('summary')].find(node=>node&&!node.disabled&&!node.hidden);
      target?.focus({preventScroll:true});target?.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'auto'});
      labPending=false;
      labSay(keep
        ?'Two-machine lab open. Your chosen machines and any sample result are kept. Your workspace stays unchanged.'
        :'Choose a prediction, then run the sample. Your workspace stays unchanged.',{replaceOnly:true});
      refresh();
    };
    step();
  }
  labButton?.addEventListener('click',openTwoMachineLab);
  try{if(new URLSearchParams(window.location?.search||'').get('lesson')==='compare')setTimeout(openTwoMachineLab,0);}catch{}

  // Escape handling: room.js captures keyboard Escape first (releases capture).
  // Surface handler: honors defaultPrevented and dialog/capture guards.
  // First uncaptured Escape exits Fit if active; next uses existing back().
  document.addEventListener('keydown',event=>{
    if(event.code==='Escape' && focused && !event.defaultPrevented && !isKeyboardCaptured() && !document.querySelector('dialog[open]')){
      event.preventDefault();
      if(fitActive){exitFit(true);return;}
      if(fullWindow){setFullWindow(false);return;}
      back();
    }
  });

  document.addEventListener('keydown',event=>{
    if(!event.defaultPrevented && !event.isComposing && laptop.contains(event.target) && !event.ctrlKey && !event.metaKey && !event.altKey)scene?.setKey?.(event.code,true,'laptop');
  });
  document.addEventListener('keyup',event=>scene?.setKey?.(event.code,false,'laptop'));
  window.addEventListener('blur',()=>{releaseControls();zoomGesture=null;scene?.releaseKeys?.();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseControls();zoomGesture=null;scene?.releaseKeys?.();}});

  $('viewBtn').addEventListener('click',()=>{if(focused){back();scene?.setOverview?.(true);}});

  function layout(next) {
    lastLayout=next;syncPhysicalKeys(next?.nativeControls||next?.physicalControls);
    for(const [name,surface] of Object.entries(surfaces)) {
      if(name==='laptop'&&fullWindow)continue;
      const fallbackAspect = name === 'laptop' ? .94 / .56 : frameAspect();
      const suppliedAspect=next?.[name+'Aspect'];
      const aspect=suppliedAspect>0&&Number.isFinite(suppliedAspect)?suppliedAspect:fallbackAspect;
      const width=name==='laptop'?laptopSurfaceWidth(focused,readable,room.clientWidth,room.clientHeight,aspect):800;
      const size=surfaceDimensions(width,aspect);
      surface.classList.toggle('compact-screen',name==='laptop'&&width<720);
      if(surface.style.width!==size.width+'px')surface.style.width=size.width+'px';
      if(surface.style.height!==size.height+'px')surface.style.height=size.height+'px';
      // The homography maps the element's border box onto the quad. If any
      // stylesheet makes the rendered box differ from the inline size (e.g. a
      // compact pane collapsing to its content), the IDE would fill only part
      // of the quad. Map the box that is actually rendered instead.
      let mapped=size;
      if(name==='laptop'){
        const width=surface.offsetWidth,height=surface.offsetHeight;
        if(width>0&&height>0&&(Math.abs(width-size.width)>1||Math.abs(height-size.height)>1))mapped={width,height};
      }
      const transform=screenTransform(next?.[name],mapped.width,mapped.height);
      surface.style.transform=transform||'scale(0)';surface.classList.add('is-projected');
      surface.classList.toggle('projection-missing',!transform);
    }
  }

  function refresh() {
    // Exit Fit if the active machine changed since entering.
    if(fitActive && (!isFitAvailable() || body.dataset.activeMachine !== fitEntryMachine)){
      exitFit(false);
    }
    syncControls();
    if($('focusBtn').disabled)releaseControls();for(const key of nativeKeys){key.button.disabled=$('focusBtn').disabled;key.sync?.();}
    for(const button of actions.querySelectorAll('[data-action]')){
      const original=$(button.dataset.action);button.disabled=original.disabled;button.hidden=original.hidden;button.textContent=original.textContent;
    }
    hint.textContent=$('liveNote').textContent;
    const physicalHint=$('physicalHint');if(physicalHint){const id=body.dataset.activeMachine;physicalHint.hidden=!body.classList.contains('physical-hardware');physicalHint.textContent=id==='atari'?'Drag the joystick while watching the screen. Choose Joystick in Atari options to play, or Keyboard to type. OPTION, SELECT and START work in both modes. SYSTEM RESET warm-starts without ejecting the disk.':id==='atari2600'?'Drag the joystick here while watching the screen; release to center. Hold fire with another finger. GAME SELECT and GAME RESET operate the console.':id==='c64'?'Drag the joystick here while watching the screen; release to center. Hold fire with another finger, or keys to type. Tap SHIFT LOCK to latch Shift; tap again to release.':id==='nes'||id==='gameboy'?'Hold the D-pad and A/B together. Machine tools has keyboard and touch alternatives.':'Hold physical keys to type. Use Machine tools or Readable view for larger keyboard controls.';}status.textContent=$('status').textContent;fitFramebuffer();
  }

  function disableScene() {
    closeupButton.hidden=true;screenTap=null;screenCloseup=false;
    scene = null; lastLayout = null;setReadable(false);
    body.classList.remove('scene-ready');
    body.classList.add('flat-room');
    focus(focused || 'laptop');
  }

  if (scene) body.classList.add('scene-ready');
  else disableScene();

  window.addEventListener('resize',()=>{releaseControls();if(lastLayout)layout(lastLayout);if(focused==='laptop'&&!fullWindow&&libraryNeedsSpace())setFullWindow(true);fitFramebuffer();});
  syncControls();refresh();

  return {focus,back,layout,refresh,disableScene,releaseControls,setFullWindow,refitFrame:fitFramebuffer,get focused(){return focused;},get atDesk(){return !!scene&&!focused&&!readable&&!fullWindow;},get fullWindow(){return fullWindow;}};
}
