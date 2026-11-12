import { createNativeClickGuard } from './native-tap.mjs';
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
export function createRoomSurfaces({scene,releaseKeyboard,isKeyboardCaptured,onControlKey=()=>false,onControlTap=()=>false,onControlTapCancel=()=>{}}) {
  const $=id=>document.getElementById(id), body=document.body;
  const laptop=$('workbenchScreen'),machine=$('screenPanel'),room=document.querySelector('.room');
  room.append(laptop);
  const surfaces={laptop,machine};
  const opener={laptop:$('editorOpen'),machine:$('playOpen')};
  let focused=null,returnFocus=null,lastLayout=null,forwarding=false,zoomGesture=null,readable=false,physicalView=false,fullWindow=false,lastTextFocus=null;
  let backgroundInert=[];
  const fullWindowButton=$('ideFullscreen');
  function canFocusControl(target,container) {
    if(!target?.isConnected||target.disabled||!container.contains(target))return false;
    for(let node=target;node;node=node.parentElement){if(node.hidden||node.inert||(node.tagName==='DIALOG'&&!node.open))return false;}
    const style=typeof window.getComputedStyle==='function'?window.getComputedStyle(target):{};
    return style.display!=='none'&&style.visibility!=='hidden'&&(!target.getClientRects||target.getClientRects().length>0);
  }
  // Remember a native field when the toolbar takes focus. Toggling layout must
  // not switch the active file or move a Search/Replace/Run caret into source.
  laptop.addEventListener('focusin',event=>{if(['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName))lastTextFocus=event.target;});
  function syncFullWindow(value) {
    // These room targets are siblings of the editor, not part of either
    // surface. Hiding them visually is insufficient to remove their Tab stops.
    if(value&&!fullWindow){
      backgroundInert=['viewport','machineSelector','webglFallback'].map($).filter(Boolean).map(element=>({element,inert:element.inert}));
      for(const {element} of backgroundInert)element.inert=true;
    }else if(!value&&fullWindow){
      for(const {element,inert} of backgroundInert)element.inert=inert;
      backgroundInert=[];
    }
    fullWindow=value;body.classList.toggle('ide-full-window',fullWindow);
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
  function focusEditor(preserveField=false) {
    const compact=laptop.classList.contains('ide-compact'),filesPeek=laptop.classList.contains('files-peek'),sidebarVisible=!compact||filesPeek;
    let editorTarget;
    if(preserveField&&canFocusControl(lastTextFocus,laptop))editorTarget=lastTextFocus;
    else if(laptop.classList.contains('kiro-open'))editorTarget=$('kiroInstruction');
    else if(compact&&laptop.classList.contains('creation-guide-open'))editorTarget=$('creationAction');
    else if(compact&&laptop.classList.contains('foundry-open'))editorTarget=$('foundryPaint');
    else if(compact&&laptop.classList.contains('learning-open'))editorTarget=$('learningAction')?.disabled?$('learningSelect'):$('learningAction');
    else if(sidebarVisible&&laptop.classList.contains('search-open'))editorTarget=$('ideFindText');
    else if(sidebarVisible&&laptop.classList.contains('run-open'))editorTarget=$('ideEntryFile');
    else if(filesPeek)editorTarget=$('projectName');
    else if($('ideNoEditors')&&!$('ideNoEditors').hidden)editorTarget=$('ideReopenFile');
    else editorTarget=laptop.classList.contains('secondary-active')?$('ideSecondarySource'):$('source');
    (editorTarget||$('source')).focus({preventScroll:true});
  }
  function setFullWindow(value) {
    value=!!value;if(value===fullWindow)return;
    syncFullWindow(value);releaseControls();zoomGesture=null;
    if(fullWindow)focus('laptop',false,true);
    else{
      releaseKeyboard();if(lastLayout)layout(lastLayout);
      if(focused==='laptop')focusEditor(true);
    }
  }
  fullWindowButton?.addEventListener('click',()=>setFullWindow(!fullWindow));
  syncFullWindow(false);
  // The modern workbench owns its real Output panel. Retain the legacy control
  // only for other surface fixtures that do not include that workbench.
  if(!document.getElementById('ideOutputToggle')){
    const detailsButton=document.createElement('button');detailsButton.textContent='Build details';detailsButton.setAttribute('aria-expanded','false');laptop.querySelector('.surface-chrome').append(detailsButton);
    detailsButton.addEventListener('click',()=>{const open=laptop.classList.toggle('show-details');detailsButton.setAttribute('aria-expanded',String(open));});
  }
  const framebuffer=$('flatScreen'),frameWindow=document.createElement('div');frameWindow.className='frame-window';machine.append(frameWindow);frameWindow.append(framebuffer);
  function frameAspect(){const parts=String(framebuffer.style.aspectRatio||'').split('/').map(Number);const ratio=parts.length===2?parts[0]/parts[1]:parts[0];return ratio>0&&Number.isFinite(ratio)?ratio:((framebuffer.width||640)/(framebuffer.height||400));}
  function fitFramebuffer(contentRect=null){
    const style=typeof window.getComputedStyle==='function'?window.getComputedStyle(frameWindow):{};
    const box=contentRect||contentBoxSize(frameWindow.clientWidth,frameWindow.clientHeight,style);
    const size=fitAspectBox(box.width,box.height,frameAspect());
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
  const code=document.createElement('button');code.textContent='Edit code ↗';code.addEventListener('click',()=>focus('laptop'));actions.append(code);controlDeck.append(actions);
  const hint=document.createElement('p');hint.className='screen-state';controlDeck.append(hint);
  const status=document.createElement('p');status.className='screen-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');controlDeck.append(status);
  // Native equivalents are real buttons, reachable with Tab and screen readers.
  // They share ownership with canvas/desktop input, so releasing one never
  // releases another owner's hold. Keep these available in Readable view.
  const keyDetails=document.createElement('details'),keySummary=document.createElement('summary'),keyGrid=document.createElement('div');
  keyDetails.className='physical-key-details';keyDetails.hidden=true;keySummary.textContent='All physical keys';keyGrid.className='physical-key-grid';keyDetails.append(keySummary,keyGrid);controlDeck.append(keyDetails);
  let keySignature='',nativeKeys=[];
  function releaseControls(){for(const key of nativeKeys)key.release();}
  function syncPhysicalKeys(points) {
    if(!points?.length)return;
    const keys=[...new Map(points.map(key=>[key.code,key])).values()],signature=body.dataset.activeMachine+':'+keys.map(k=>k.code).join(',');
    if(signature===keySignature)return;
    releaseControls();keySignature=signature;keyDetails.hidden=false;keyGrid.replaceChildren();nativeKeys=[];
    for(const {code,label} of keys){
      const button=document.createElement('button');button.type='button';button.textContent=label||code.replace(/^(Key|Digit|C64)/,'');button.setAttribute('aria-label','Hold '+button.textContent);button.setAttribute('aria-pressed','false');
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
  controlDeck.addEventListener('focusin',()=>gameboyTools?.setAttribute('aria-expanded','true'));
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
    const physicalGameboy=!!scene&&!readable&&focused==='machine'&&body.dataset.activeMachine==='gameboy';
    const physicalHardware=!!scene&&!readable&&focused==='machine'&&(physicalView||physicalGameboy||['c64','atari','atari2600'].includes(body.dataset.activeMachine));
    body.classList.toggle('physical-gameboy',physicalGameboy);body.classList.toggle('physical-hardware',physicalHardware);
    if(physicalOpen){physicalOpen.hidden=!scene||readable;physicalOpen.setAttribute('aria-pressed',String(physicalHardware));}
    if(gameboyTools)gameboyTools.textContent=physicalGameboy?'Game Boy tools':'Machine tools';
    if(gameboyTools)gameboyTools.hidden=!physicalHardware;
    if(!physicalHardware){controlDeck.classList.remove('show-gameboy-tools');gameboyTools?.setAttribute('aria-expanded','false');}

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
  // A deliberate click on the actual focused glass captures the emulator.
  // The initial distant-screen click is still consumed by the zoom latch below.
  framebuffer.addEventListener('click',()=>{if(focused==='machine'&&!isKeyboardCaptured())$('focusBtn').click();});
  function focus(which,controls=false,preserveField=false) {
    if(!surfaces[which])return;
    if(which!=='laptop'&&fullWindow)syncFullWindow(false);
    releaseKeyboard();
    if(!focused)returnFocus=opener[which];
    focused=which;physicalView=which==='machine'&&controls; body.dataset.screen=which;
    for(const [name,surface] of Object.entries(surfaces)){
      surface.classList.toggle('surface-focused',name===which);
      surface.inert=name!==which;
    }
    syncControls();if(lastLayout)layout(lastLayout);
    $('deskReturn').hidden=false;scene?.focusScreen?.(physicalView?'controls':which);
    if(which==='laptop')focusEditor(preserveField);else $('flatScreen').focus({preventScroll:true});fitFramebuffer();refresh();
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
  function back() {
    releaseKeyboard();syncFullWindow(false);focused=null;physicalView=false;delete body.dataset.screen;setReadable(false);
    for(const surface of Object.values(surfaces)){surface.classList.remove('surface-focused');surface.inert=false;}
    // There is no room to return to after WebGL failure. Keep a usable editor
    // behind the Room menu/selector, including after Escape or closing play.
    if(!scene)focus('laptop',false,true);
    $('deskReturn').hidden=true;scene?.focusScreen?.(null);refresh();
    roomReturnTarget().focus({preventScroll:true});returnFocus=null;
  }
  // A pointer focuses its target during mousedown, before click. Latch the
  // distant gesture at pointerdown so that focusin cannot turn it into Build/Save.
  // Consume at document capture: moving the camera may retarget the final click.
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
  for(const [name,surface] of Object.entries(surfaces)){
    opener[name].addEventListener('click',()=>focus(name));
    surface.addEventListener('pointerdown',event=>{
      if(event.button!==0 || event.isPrimary===false || focused===name)return;
      zoomGesture={pointerId:event.pointerId};
      event.preventDefault();event.stopPropagation();focus(name);
    },true);
    // Keyboard/assistive activation with no pointer sequence still focuses a
    // distant screen safely; focused controls and forwarded actions stay native.
    surface.addEventListener('click',event=>{if(!forwarding && focused!==name){event.preventDefault();event.stopPropagation();focus(name);}},true);
    surface.addEventListener('focusin',()=>{if(focused!==name)focus(name);});
  }
  $('deskReturn').addEventListener('click',back);$('closeEditor').addEventListener('click',back);
  $('closeScreen').addEventListener('click',back);
  $('skipEditor').addEventListener('click',event=>{event.preventDefault();focus('laptop');});
  // This labelled invitation explicitly chooses the spacious existing editor.
  // Opening the local lessons never replaces source, starts a build or sends.
  $('roomStartLearning')?.addEventListener('click',()=>{
    setFullWindow(true);returnFocus=$('roomStartLearning');
    if($('learningPanel')?.hidden)$('learningToggle')?.click();
    else $('learningTitle')?.focus();
  });
  // Editor overlays consume Escape first. Then leave full window; a subsequent
  // Escape returns to the room. Captured emulator keys retain their release step.
  document.addEventListener('keydown',event=>{if(event.code==='Escape' && focused && !event.defaultPrevented && !isKeyboardCaptured() && !document.querySelector('dialog[open]')){event.preventDefault();if(fullWindow)setFullWindow(false);else back();}});
  document.addEventListener('keydown',event=>{
    if(!event.isComposing && laptop.contains(event.target) && !event.ctrlKey && !event.metaKey && !event.altKey)scene?.setKey?.(event.code,true,'laptop');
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
      const width=name==='laptop'?editorSurfaceWidth(focused==='laptop'&&!readable,room.clientWidth,room.clientHeight,aspect):800;
      const size=surfaceDimensions(width,aspect);
      surface.classList.toggle('compact-screen',name==='laptop'&&width<720);
      if(surface.style.width!==size.width+'px')surface.style.width=size.width+'px';
      if(surface.style.height!==size.height+'px')surface.style.height=size.height+'px';
      const transform=screenTransform(next?.[name],size.width,size.height);
      surface.style.transform=transform||'scale(0)';surface.classList.add('is-projected');
      surface.classList.toggle('projection-missing',!transform);
    }
  }
  function refresh() {
    syncControls();
    if($('focusBtn').disabled)releaseControls();for(const {button} of nativeKeys)button.disabled=$('focusBtn').disabled;
    for(const button of actions.querySelectorAll('[data-action]')){
      const original=$(button.dataset.action);button.disabled=original.disabled;button.hidden=original.hidden;button.textContent=original.textContent;
    }
    hint.textContent=$('liveNote').textContent;
    const physicalHint=$('physicalHint');if(physicalHint){const id=body.dataset.activeMachine;physicalHint.hidden=!scene||readable||focused!=='machine'||!(physicalView||['gameboy','c64','atari','atari2600'].includes(id));physicalHint.textContent=id==='atari'?'Drag the joystick while watching the screen. Choose Joystick in Atari options to play, or Keyboard to type. OPTION, SELECT and START work in both modes. SYSTEM RESET is not connected.':id==='atari2600'?'Drag the joystick here while watching the screen; release to center. Hold fire with another finger. GAME SELECT and GAME RESET operate the console.':id==='c64'?'Drag the joystick here while watching the screen; release to center. Hold fire with another finger, or keys to type. SHIFT LOCK is not supported.':id==='nes'||id==='gameboy'?'Hold the D-pad and A/B together. Machine tools has keyboard and touch alternatives.':'Hold physical keys to type. Use Machine tools or Readable view for larger keyboard controls.';}status.textContent=$('status').textContent;fitFramebuffer();
  }
  function disableScene() {
    scene = null; lastLayout = null;setReadable(false);
    body.classList.remove('scene-ready');
    body.classList.add('flat-room');
    focus(focused || 'laptop');
  }
  if (scene) body.classList.add('scene-ready');
  else disableScene();
  window.addEventListener('resize',()=>{releaseControls();if(lastLayout)layout(lastLayout);fitFramebuffer();});
  syncControls();refresh();
  return {focus,back,layout,refresh,disableScene,releaseControls,setFullWindow,refitFrame:fitFramebuffer,get focused(){return focused;},get fullWindow(){return fullWindow;}};
}
