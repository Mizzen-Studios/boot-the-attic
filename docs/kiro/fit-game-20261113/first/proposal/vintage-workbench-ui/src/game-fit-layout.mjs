/**
 * game-fit-layout.mjs
 * Pure numerical helpers and state machine for the Fit Game layout toggle.
 * No DOM references; all layout decisions are expressed as plain numbers so
 * they can be tested in Node without a browser.
 */

/**
 * Compute the largest integer scale factor N such that
 *   N * nativeW <= availW  AND  N * nativeH <= availH
 * Returns at least 1 if the native size is nonzero and fits at 1x;
 * returns 0 for any degenerate input.
 *
 * @param {number} nativeW  Intrinsic canvas width in pixels
 * @param {number} nativeH  Intrinsic canvas height in pixels
 * @param {number} availW   Available CSS pixels (content-box width)
 * @param {number} availH   Available CSS pixels (content-box height)
 * @returns {number} integer >= 0
 */
export function integerScale(nativeW, nativeH, availW, availH) {
  if (
    !(nativeW > 0) || !(nativeH > 0) ||
    !(availW > 0) || !(availH > 0) ||
    !Number.isFinite(nativeW + nativeH + availW + availH)
  ) return 0;
  return Math.max(1, Math.floor(Math.min(availW / nativeW, availH / nativeH)));
}

/**
 * Compute the CSS pixel size for displaying a native framebuffer inside a
 * container, honouring the display aspect ratio (which may differ from the
 * intrinsic pixel ratio for non-square-pixel systems like NTSC NES).
 *
 * Preference order:
 *   1. Largest integer scale where both axes fit (square-pixel only possible
 *      when displayAspect equals nativeW/nativeH within 0.5%).
 *   2. Aspect-preserving downscale to fit container (non-integer, honest).
 *   3. 1x if content is larger than container on one axis but fits on the other.
 *
 * Always returns {width, height} >= {0, 0}; never returns nonfinite values.
 *
 * @param {number} nativeW        Canvas intrinsic width  (e.g. 256)
 * @param {number} nativeH        Canvas intrinsic height (e.g. 240)
 * @param {number} displayAspect  Corrected display W/H   (e.g. 256/240 for GB,
 *                                                          4/3 for NTSC NES)
 * @param {number} availW         Container content-box width  (CSS px)
 * @param {number} availH         Container content-box height (CSS px)
 * @returns {{ width: number, height: number, scale: number, integer: boolean }}
 */
export function fitFramebufferInBox(nativeW, nativeH, displayAspect, availW, availH) {
  const bad = { width: 0, height: 0, scale: 0, integer: false };
  if (
    !(nativeW > 0) || !(nativeH > 0) ||
    !(displayAspect > 0) || !(availW > 0) || !(availH > 0) ||
    !Number.isFinite(nativeW + nativeH + displayAspect + availW + availH)
  ) return bad;

  // Native display size at 1x (may already be non-integer for non-square pixels)
  const display1xW = nativeW;
  const display1xH = nativeW / displayAspect;

  // Check whether integer scaling is geometrically honest:
  // the display aspect must match intrinsic aspect within 0.5%.
  const intrinsicAspect = nativeW / nativeH;
  const aspectMismatch = Math.abs(displayAspect - intrinsicAspect) / intrinsicAspect;
  const squarePixels = aspectMismatch < 0.005;

  if (squarePixels) {
    const n = integerScale(nativeW, nativeH, availW, availH);
    if (n >= 1) {
      const w = nativeW * n, h = nativeH * n;
      if (w <= availW && h <= availH) {
        return { width: w, height: h, scale: n, integer: true };
      }
    }
  }

  // Aspect-preserving continuous scale to fill the box
  const scaleW = availW / display1xW;
  const scaleH = availH / display1xH;
  const scale = Math.min(scaleW, scaleH);

  if (!(scale > 0)) return bad;

  const w = display1xW * scale;
  const h = display1xH * scale;
  return {
    width: Math.round(w),
    height: Math.round(h),
    scale,
    integer: false,
  };
}

/**
 * Given a viewport size, compute recommended sizes for the fit-game panel.
 * Returns the frame area and control strip height estimate so CSS can be
 * validated against real ResizeObserver measurements.
 *
 * Reserved heights (approximate, may be overridden by CSS):
 *   topChrome  = 154px  (fallback notice + screen chrome top bar)
 *   controlMin = 90px   (one row of transport buttons, tight)
 *   controlNom = 146px  (two rows, comfortable)
 *   safeBottom = 12px
 *
 * @param {number} vpW  Viewport CSS width
 * @param {number} vpH  Viewport CSS height
 * @returns {{ frameW: number, frameH: number, controlH: number }}
 */
export function fitGamePanelSizes(vpW, vpH) {
  if (!(vpW > 0) || !(vpH > 0) || !Number.isFinite(vpW + vpH)) {
    return { frameW: 0, frameH: 0, controlH: 0 };
  }
  const TOP_CHROME = 154;
  const CONTROL_NOM = 146;
  const SAFE_BOTTOM = 12;
  const usable = Math.max(0, vpH - TOP_CHROME - SAFE_BOTTOM);
  const controlH = Math.min(CONTROL_NOM, Math.max(90, usable * 0.22));
  const frameH = Math.max(0, usable - controlH);
  const frameW = vpW;
  return { frameW, frameH, controlH: Math.round(controlH) };
}

/**
 * State machine for the Fit Game toggle.
 *
 * States:
 *   'off'    — normal flat-room layout, no Fit active
 *   'fit'    — machine panel expanded to fill usable viewport
 *
 * Legal transitions:
 *   off  → fit   : enter()  — only when flat-room + machine focused + no scene
 *   fit  → off   : exit()   — always; called on Edit, Close, back(), machine change
 *
 * The machine object returns state without exposing internal mutation so callers
 * can test transitions without a DOM fixture.
 */
export function createFitGameState() {
  let _state = 'off';
  // Track the activeMachine value at fit entry to detect machine changes
  let _machineAtEntry = null;

  return {
    get state() { return _state; },
    get machineAtEntry() { return _machineAtEntry; },

    /** Attempt to enter Fit. Returns true if transition occurred. */
    enter(activeMachine) {
      if (_state === 'fit') return false;
      _state = 'fit';
      _machineAtEntry = activeMachine ?? null;
      return true;
    },

    /** Exit Fit. Returns true if transition occurred. */
    exit() {
      if (_state === 'off') return false;
      _state = 'off';
      _machineAtEntry = null;
      return true;
    },

    /**
     * Check whether the active machine has changed since Fit was entered.
     * Returns false when not in Fit state.
     */
    machineChanged(currentMachine) {
      if (_state !== 'fit') return false;
      return _machineAtEntry !== null && currentMachine !== _machineAtEntry;
    },
  };
}
