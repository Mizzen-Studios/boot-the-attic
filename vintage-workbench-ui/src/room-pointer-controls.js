/** Canvas-only room gestures. Native HTML screens, controls and scrolling are
 * deliberately outside this controller. Browser pinch zoom remains available. */
export function createRoomPointerControls(canvas, {
  hit, canDrag, onLook, onHover = () => {}, canBackgroundTap = () => false, onBackgroundTap = () => {},
  latchTouchAction = () => false, protectTargetPress = () => false, canLookOverTarget = () => false, onWheel = () => false,
  // Persistent inspection. While canOrbit() holds, a drag sends incremental pixel
  // deltas to onOrbit(dx, dy, scale) instead of the springing onLook, and Shift+drag
  // (when canPan() holds) or the two-finger midpoint sends onPan(dx, dy).
  // While canOrbit() holds and onPinchScale is supplied, a pinch is measured against
  // its start instead of event by event: onPinchStart() captures the owner's zoom and
  // onPinchScale(startSpan / currentSpan) applies it, so the zoom depends only on the
  // current finger span. A clamped incremental delta cannot leak into later events.
  canOrbit = () => false, onOrbit = () => {}, canPan = () => false, onPan = () => {}, onPinchStart = () => {}, onPinchScale = null, keyAt = () => null, onKey = () => {}, onAction = () => {}, onActionPress = () => {}, document: ownerDocument = canvas.ownerDocument,
  window: ownerWindow = ownerDocument?.defaultView,
}) {
  const dragThreshold = 6;
  let gesture = null, pendingTap = null, targetPress = null, disposed = false;
  // The opted-in tool action under a primary press, resolved before the room can move.
  // The camera, shelf and tool seats can move before the tap completes
  // (for example while a machine switch returns the view to the desk), and a
  // native click may be retargeted or hit-tested in a different pose. The tap
  // keeps the target the user actually pressed. Only user aborts (Escape, blur,
  // hide, disposal), pointer cancellation or movement past the tap threshold
  // discard it; scene-driven cancel() calls do not.
  let latched = null, pinch = null;
  const touches = new Map();
  const suppressedClicks = new Set(), keyPointers = new Map(), keyCounts = new Map(), actionCounts = new Map(), listeners = [];
  function listen(target, type, handler, options) {
    target?.addEventListener?.(type, handler, options);
    listeners.push(() => target?.removeEventListener?.(type, handler, options));
  }
  const primary = event => event.isPrimary !== false && event.button === 0;
  function releaseCapture(id) {
    if (canvas.hasPointerCapture?.(id)) {
      try { canvas.releasePointerCapture(id); } catch { /* UA already cancelled it. */ }
    }
  }
  function release() {
    const previous = gesture; gesture = null;
    if (previous) releaseCapture(previous.id);
    canvas.style.cursor = canDrag() ? 'grab' : 'default';
    onLook(0, 0, false);
  }
  function cancelBackground() {
    if (gesture) suppressedClicks.add(gesture.id);
    pendingTap = null; release();
  }
  /** @param {Map<string,number>} counts @param {string} code @param {number} delta @param {(code:string,down:boolean)=>void} notify */
  function changeCount(counts,code,delta,notify) {
    const before=counts.get(code)||0,after=before+delta;
    if(after>0)counts.set(code,after);else counts.delete(code);
    if((before>0)!==(after>0))notify(code,after>0);
  }
  function changeKeys(entry,codes) {
    const next=new Set(codes);
    for(const code of entry.codes)if(!next.has(code)) {
      changeCount(keyCounts,code,-1,onKey);
    }
    for(const code of next)if(!entry.codes.has(code)) {
      changeCount(keyCounts,code,1,onKey);
    }
    entry.codes=next;
  }
  function releaseKey(id) {
    const entry = keyPointers.get(id);
    if (!entry) return false;
    keyPointers.delete(id); suppressedClicks.add(id);changeKeys(entry,[]);
    if(entry.activation&&!entry.activation.cancelled)changeCount(actionCounts,entry.activation.code,-1,onActionPress);
    releaseCapture(id); return true;
  }
  function releaseKeys() { for (const id of [...keyPointers.keys()]) releaseKey(id); }
  function cancel() {
    if (targetPress) targetPress.dragged = true;
    cancelBackground(); releaseKeys();
  }
  function discardLatched() {
    if(!latched)return;
    const {id}=latched;latched=null;
    suppressedClicks.add(id);releaseCapture(id);
  }
  function abort() { discardLatched(); cancel(); touches.clear(); pinch = null; }
  // Two-finger scene zoom exists only while the owner reports a teardown
  // (canLookOverTarget). CSS (body.teardown-active canvas) owns touch-action,
  // so browser pinch stays native everywhere else.
  const touchDistance = () => {
    const a = touches.get(pinch.a), b = touches.get(pinch.b);
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const touchMidpoint = () => {
    const a = touches.get(pinch.a), b = touches.get(pinch.b);
    return a && b ? {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2} : null;
  };
  function startPinch() {
    if (pinch || touches.size !== 2 || keyPointers.size || !canLookOverTarget()) return;
    const [a, b] = [...touches.keys()];
    pinch = {a, b, dist: 0, startDist: 0, relative: false, startX: 0, startY: 0, x: 0, y: 0, panning: false};
    pinch.dist = pinch.startDist = touchDistance();
    pinch.relative = typeof onPinchScale === 'function' && pinch.startDist > 0 && canOrbit();
    if (pinch.relative) onPinchStart();
    const mid = touchMidpoint();
    if (mid) { pinch.startX = pinch.x = mid.x; pinch.startY = pinch.y = mid.y; }
    // The two fingers belong to zoom: no orbit, component press or background exit.
    if (targetPress) targetPress.dragged = true;
    suppressedClicks.add(a); suppressedClicks.add(b);
    discardLatched(); cancelBackground(); onHover(null);
  }
  // Ending a pinch drops every tracked touch so a remaining or third finger
  // can never resume zoom or orbit from stale state.
  function endPinch() { pinch = null; touches.clear(); }
  function movePinch(event) {
    if (!canLookOverTarget()) { endPinch(); return; }
    const dist = touchDistance(), delta = Math.max(-240, Math.min(240, (pinch.dist - dist) * 4));
    pinch.dist = dist;
    if (event.cancelable) event.preventDefault();
    // Spreading fingers zoom in: a ratio below 1, or a negative delta like ctrl+wheel.
    if (pinch.relative) {
      // Coincident fingers have no ratio.
      if (dist > 0) onPinchScale(pinch.startDist / dist, event);
    } else if (delta) onWheel(delta, event);
    // The midpoint pans alongside the pinch. Midpoint travel under the tap
    // threshold is finger jitter and never pans. Once it passes, the whole
    // travel since the pinch began is applied, so a symmetric spread that moves
    // one finger at a time nets to zero.
    if (canPan()) {
      const mid = touchMidpoint();
      if (mid) {
        if (!pinch.panning && Math.hypot(mid.x - pinch.startX, mid.y - pinch.startY) >= dragThreshold) pinch.panning = true;
        if (pinch.panning) {
          const dx = mid.x - pinch.x, dy = mid.y - pinch.y;
          pinch.x = mid.x; pinch.y = mid.y;
          if (dx || dy) onPan(dx, dy);
        }
      }
    }
  }
  function endTouch(event) {
    touches.delete(event.pointerId);
    if (pinch && (event.pointerId === pinch.a || event.pointerId === pinch.b)) endPinch();
  }
  function down(event) {
    if (disposed || event.defaultPrevented || event.button !== 0) return;
    // A finger added during a pinch is never a gesture, press or tap of its own.
    if (pinch && event.pointerType === 'touch') return;
    const value = keyAt(event);
    if (value) {
      // Buttons, keyboard chords and joystick directions have independent pointer owners.
      if (keyPointers.has(event.pointerId)) return;
      try { canvas.setPointerCapture?.(event.pointerId); } catch { return; }
      const action=typeof value==='object' ? value.action : null;
      const entry={codes:new Set(),control:typeof value==='object'?value.control:null,
        activation:action?{code:action,x:event.clientX,y:event.clientY,cancelled:false}:null};
      keyPointers.set(event.pointerId,entry);changeKeys(entry,typeof value==='string'?[value]:value.codes||[]);
      if(action)changeCount(actionCounts,action,1,onActionPress);
      event.preventDefault(); event.stopPropagation?.(); return;
    }
    if (keyPointers.size || !primary(event)) return;
    const gestureAllowed=canDrag()||canBackgroundTap();
    const directTouch=(event.pointerType==='touch'||event.pointerType==='pen');
    const pressed = hit(event);
    // With gestures off, only an opted-in mouse action may proceed (to latch).
    if(!gestureAllowed&&!directTouch&&!(pressed&&!protectTargetPress()&&latchTouchAction(pressed)))return;
    let overTarget = false;
    if (pressed) {
      if (protectTargetPress()) {
        targetPress = {id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false, released: false};
      } else if (latchTouchAction(pressed)) {
        latched = {id:event.pointerId,x:event.clientX,y:event.clientY,action:pressed};
        // Preserve the gesture's event delivery even if the room target moves
        // before release. Only opted-in actions latch; other targets keep
        // native click semantics.
        try { canvas.setPointerCapture?.(event.pointerId); } catch { /* UA already owns implicit capture. */ }
      }
      // A drag that starts on the model may still look around. Moving past the
      // threshold marks targetPress dragged, so the part is never activated.
      if (!canLookOverTarget()) return;
      overTarget = true;
    }
    if(!gestureAllowed)return;
    const rect = canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    const look = canDrag(), mode = look && canOrbit() ? (event.shiftKey && canPan() ? 'pan' : 'orbit') : 'look';
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY,
      scale: Math.max(80, Math.min(rect.width, rect.height) * .4), dragged: false, look, mode, target: overTarget };
    // Capture only our background. A gesture starting on native UI is never ours.
    try { canvas.setPointerCapture?.(event.pointerId); } catch {
      // Without capture a model press stays an ordinary click.
      if (overTarget) gesture = null; else cancelBackground();
    }
  }
  function movedPastThreshold(event, press) {
    return Math.hypot(event.clientX - press.x, event.clientY - press.y) >= dragThreshold;
  }
  function move(event) {
    const touch = event.pointerType === 'touch' ? touches.get(event.pointerId) : null;
    if (touch) {
      touch.x = event.clientX; touch.y = event.clientY;
      if (pinch && (event.pointerId === pinch.a || event.pointerId === pinch.b)) { movePinch(event); return; }
    }
    if (targetPress && targetPress.id === event.pointerId && movedPastThreshold(event, targetPress)) targetPress.dragged = true;
    if (latched && latched.id === event.pointerId) {
      // A mouse chord or lost primary button is not the plain press we latched.
      if (movedPastThreshold(event, latched) || (event.pointerType === 'mouse' && event.buttons !== 1)) discardLatched();
    }
    if (keyPointers.has(event.pointerId)) {
      if (event.pointerType === 'mouse' && !(event.buttons & 1)) releaseKey(event.pointerId);
      else {
        const entry=keyPointers.get(event.pointerId);
        const activation=entry.activation;
        if(activation&&!activation.cancelled&&Math.hypot(event.clientX-activation.x,event.clientY-activation.y)>=6) {
          activation.cancelled=true;changeCount(actionCounts,activation.code,-1,onActionPress);
        }
        if(entry.control){const value=keyAt(event,entry.control);changeKeys(entry,value?.codes||[]);}
        if(event.cancelable)event.preventDefault();
      }
      return;
    }
    if (gesture) {
      if (event.pointerId !== gesture.id) return;
      if ((gesture.look && !canDrag()) || (!gesture.look && !canBackgroundTap()) ||
        (event.pointerType === 'mouse' && !(event.buttons & 1))) { cancelBackground(); return; }
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (!gesture.dragged && Math.hypot(dx, dy) < 6) return;
      if (!gesture.dragged && gesture.target) onHover(null);
      gesture.dragged = true;
      if (event.cancelable) event.preventDefault();
      if (gesture.look) {
        canvas.style.cursor = 'grabbing';
        if (gesture.mode === 'look') {
          const clamp = value => Math.max(-1, Math.min(1, value));
          onLook(clamp(dx / gesture.scale), clamp(dy / gesture.scale), true);
        } else if (!canOrbit()) {
          cancelBackground();
        } else {
          // Deltas from the last applied point; the first one covers the whole
          // distance since press, so nothing is lost to the tap threshold.
          const stepX = event.clientX - gesture.lastX, stepY = event.clientY - gesture.lastY;
          gesture.lastX = event.clientX; gesture.lastY = event.clientY;
          if (gesture.mode === 'pan') onPan(stepX, stepY); else onOrbit(stepX, stepY, gesture.scale);
        }
      }
      return;
    }
    if(event.pointerType!=='touch')onHover(event);
    canvas.style.cursor = keyAt(event) || hit(event) ? 'pointer' : canDrag() ? 'grab' : 'default';
  }
  function up(event) {
    endTouch(event);
    if (targetPress && targetPress.id === event.pointerId) {
      if(movedPastThreshold(event,targetPress))targetPress.dragged=true;
      targetPress.released=true;
    }
    if (latched && latched.id === event.pointerId) {
      const press = latched;
      // Mouse capture retargets pointerup to the canvas, so check what is
      // really under the pointer: a release over HTML controls is not ours.
      const under = event.pointerType === 'mouse' ? ownerDocument?.elementFromPoint?.(event.clientX, event.clientY) : null;
      if (movedPastThreshold(event, press) || (event.pointerType === 'mouse' && event.button !== 0) || (under && under !== canvas)) discardLatched();
      else if (!disposed && !keyPointers.has(event.pointerId)) {
        latched = null; pendingTap = null;
        // The browser's follow-up click is redundant, whatever it targets.
        suppressedClicks.add(event.pointerId);
        press.action();
        return;
      }
    }
    const activation=keyPointers.get(event.pointerId)?.activation;
    if (releaseKey(event.pointerId)) {
      if(activation&&!activation.cancelled&&Math.hypot(event.clientX-activation.x,event.clientY-activation.y)<6)
        onAction(activation.code);
      return;
    }
    if (!gesture || event.pointerId !== gesture.id) return;
    // Browsers may coalesce or omit the final move before pointerup.
    if (Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>=6) gesture.dragged=true;
    if (gesture.dragged) suppressedClicks.add(gesture.id);
    else if (!gesture.target && canBackgroundTap()) pendingTap = gesture.id;
    release();
  }
  function consumeClick(event) {
    if (!suppressedClicks.size || !(event.detail > 0) ||
      (event.pointerId > 0 && !suppressedClicks.has(event.pointerId))) return;
    if (event.pointerId > 0) suppressedClicks.delete(event.pointerId); else suppressedClicks.clear();
    event.preventDefault(); event.stopImmediatePropagation();
  }
  listen(ownerDocument, 'pointerdown', event => {
    if (gesture) cancelBackground(); // Second finger yields background to pinch zoom.
    if (latched && event.pointerType === 'mouse' && !primary(event)) discardLatched();
    pendingTap = null; latched = null; // Any new press resolves its own target.
    // Fresh primary input, including native UI, never inherits an old click latch.
    if (primary(event)) {
      suppressedClicks.clear();
      targetPress = null;
    } else if (targetPress && event.pointerId !== targetPress.id) targetPress.dragged = true;
  }, true);
  listen(ownerDocument, 'click', consumeClick, true);
  listen(canvas, 'pointerdown', event => {
    down(event);
    if (disposed || event.pointerType !== 'touch' || pinch || keyPointers.has(event.pointerId)) return;
    touches.set(event.pointerId, {x: event.clientX, y: event.clientY});
    startPinch();
  });
  listen(canvas, 'pointermove', move);
  listen(canvas, 'pointerleave', () => onHover(null));
  listen(canvas, 'pointerup', up);
  // Wheel and trackpad pinch (ctrl+wheel) zoom only while the owner handles it.
  listen(canvas, 'wheel', event => {
    if (disposed || event.defaultPrevented) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? (canvas.clientHeight || 800) : 1;
    const delta = Math.max(-240, Math.min(240, event.deltaY * unit * (event.ctrlKey ? 6 : 1)));
    if (delta && onWheel(delta, event)) event.preventDefault();
  }, {passive: false});
  for (const type of ['pointercancel','lostpointercapture']) listen(canvas,type,event => {
    // Capture release is not a finger lift (starting a pinch releases the first
    // finger's capture), so only cancellation ends touch tracking.
    if (type === 'pointercancel') endTouch(event);
    // Chrome's implicit touch capture naturally ends after pointerup, before
    // click. Only cancellation or *premature* capture loss invalidates a tap.
    if (targetPress && targetPress.id === event.pointerId && (type==='pointercancel'||!targetPress.released)) targetPress.dragged = true;
    if (latched && latched.id === event.pointerId) discardLatched();
    if (!releaseKey(event.pointerId) && gesture && event.pointerId === gesture.id) cancelBackground();
  });
  listen(canvas, 'click', event => {
    consumeClick(event);
    if (event.defaultPrevented || event.button !== 0) return;
    // A teardown part press does not capture the pointer. Cancel its drag
    // here, not at document level, so native UI clicks remain independent.
    if (targetPress && event.detail > 0 && (!(event.pointerId > 0) || event.pointerId === targetPress.id)) {
      const press = targetPress; targetPress = null;
      if (press.dragged || movedPastThreshold(event, press)) { event.preventDefault(); return; }
    }
    latched = null;
    const action = hit(event), tap = pendingTap; pendingTap = null;
    if (action) action();
    else if (tap !== null && event.detail > 0 && (!(event.pointerId > 0) || event.pointerId === tap) && canBackgroundTap()) onBackgroundTap();
  });
  listen(ownerWindow, 'blur', abort);
  listen(ownerWindow, 'pagehide', abort);
  listen(ownerDocument, 'visibilitychange', () => { if (ownerDocument.hidden) abort(); });
  listen(ownerDocument, 'keydown', event => { if (event.key === 'Escape' || event.code === 'Escape') abort(); });
  canvas.style.cursor = canDrag() ? 'grab' : 'default';
  return {
    cancel, releaseKeys,
    dispose() {
      if (disposed) return; disposed = true;
      abort(); suppressedClicks.clear();
      for (const remove of listeners) remove();
    },
  };
}
