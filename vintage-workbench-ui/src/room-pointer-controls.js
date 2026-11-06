/** Canvas-only room gestures. Native HTML screens, controls and scrolling are
 * deliberately outside this controller. Browser pinch zoom remains available. */
export function createRoomPointerControls(canvas, {
  hit, canDrag, onLook, document: ownerDocument = canvas.ownerDocument,
  window: ownerWindow = ownerDocument?.defaultView,
}) {
  let gesture = null, suppressedClick = null, disposed = false;
  const listeners = [];
  function listen(target, type, handler, options) {
    target?.addEventListener?.(type, handler, options);
    listeners.push(() => target?.removeEventListener?.(type, handler, options));
  }
  const primary = event => event.isPrimary !== false && event.button === 0;
  function release() {
    const previous = gesture; gesture = null;
    if (previous && canvas.hasPointerCapture?.(previous.id)) {
      try { canvas.releasePointerCapture(previous.id); } catch { /* UA already cancelled it. */ }
    }
    canvas.style.cursor = canDrag() ? 'grab' : 'default';
    onLook(0, 0, false);
  }
  function cancel() {
    if (gesture) suppressedClick = { id: gesture.id };
    release();
  }
  function down(event) {
    if (disposed || event.defaultPrevented || !primary(event) || !canDrag() || hit(event)) return;
    const rect = canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY,
      scale: Math.max(80, Math.min(rect.width, rect.height) * .4), dragged: false };
    // Capture only our background. A gesture starting on native UI is never ours.
    try { canvas.setPointerCapture?.(event.pointerId); } catch { cancel(); return; }
  }
  function move(event) {
    if (gesture) {
      if (event.pointerId !== gesture.id) return;
      if (!canDrag() || (event.pointerType === 'mouse' && !(event.buttons & 1))) { cancel(); return; }
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (!gesture.dragged && Math.hypot(dx, dy) < 6) return;
      gesture.dragged = true;
      if (event.cancelable) event.preventDefault();
      canvas.style.cursor = 'grabbing';
      const clamp = value => Math.max(-1, Math.min(1, value));
      onLook(clamp(dx / gesture.scale), clamp(dy / gesture.scale), true);
      return;
    }
    canvas.style.cursor = hit(event) ? 'pointer' : canDrag() ? 'grab' : 'default';
  }
  function up(event) {
    if (event.pointerId !== gesture?.id) return;
    if (gesture.dragged) suppressedClick = { id: gesture.id };
    release();
  }
  function consumeClick(event) {
    if (!suppressedClick || !(event.detail > 0) ||
      (event.pointerId > 0 && event.pointerId !== suppressedClick.id)) return;
    suppressedClick = null;
    event.preventDefault(); event.stopImmediatePropagation();
  }
  // A fresh physical input must never inherit suppression from a cancelled drag.
  listen(ownerDocument, 'pointerdown', event => {
    if (gesture) cancel(); // Includes a second finger: yield to browser pinch zoom.
    // A second finger can still produce a ghost click from the first pointer.
    // A fresh primary input (including native UI) must never inherit that latch.
    if (primary(event)) suppressedClick = null;
  }, true);
  listen(ownerDocument, 'click', consumeClick, true);
  listen(canvas, 'pointerdown', down);
  listen(canvas, 'pointermove', move);
  listen(canvas, 'pointerup', up);
  listen(canvas, 'pointercancel', event => { if (event.pointerId === gesture?.id) cancel(); });
  listen(canvas, 'lostpointercapture', event => { if (event.pointerId === gesture?.id) cancel(); });
  listen(canvas, 'click', event => {
    // Also works when no owner document is supplied by an offline renderer.
    consumeClick(event);
    if (!event.defaultPrevented && event.button === 0) hit(event)?.();
  });
  listen(ownerWindow, 'blur', cancel);
  listen(ownerWindow, 'pagehide', cancel);
  listen(ownerDocument, 'visibilitychange', () => { if (ownerDocument.hidden) cancel(); });
  listen(ownerDocument, 'keydown', event => { if (event.key === 'Escape' || event.code === 'Escape') cancel(); });
  canvas.style.cursor = canDrag() ? 'grab' : 'default';
  return {
    cancel,
    dispose() {
      if (disposed) return; disposed = true;
      cancel(); suppressedClick = null;
      for (const remove of listeners) remove();
    },
  };
}
