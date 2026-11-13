/**
 * game-fit-layout.mjs
 * Pure layout helper for Fit mode. No DOM side-effects, no state machine.
 * Called only from fitFramebuffer when Fit is active.
 */

/**
 * Compute CSS display size for a framebuffer inside a content box.
 *
 * Rules:
 * - Non-finite or non-positive inputs always produce {width:0,height:0}.
 * - displayAspect is preserved exactly; never round both axes independently.
 * - Integer CSS scaling only when it both fits AND the integer scale preserves
 *   the declared displayAspect within 0.1% tolerance.
 * - Otherwise derive one axis from the other with no rounding; never exceed box.
 *
 * @param {number} boxW   - available content-box width  (px, CSS)
 * @param {number} boxH   - available content-box height (px, CSS)
 * @param {number} nativeW - framebuffer backing width   (px, logical)
 * @param {number} nativeH - framebuffer backing height  (px, logical)
 * @param {number} displayAspect - declared W/H display aspect ratio
 * @returns {{width:number, height:number}}
 */
export function fitGameFrame(boxW, boxH, nativeW, nativeH, displayAspect) {
  if (
    !(boxW > 0) || !(boxH > 0) ||
    !(nativeW > 0) || !(nativeH > 0) ||
    !(displayAspect > 0) ||
    !Number.isFinite(boxW + boxH + nativeW + nativeH + displayAspect)
  ) {
    return { width: 0, height: 0 };
  }

  // Try integer scales: largest integer k where k*nativeW <= boxW && k*nativeH <= boxH
  // but only accept it if the resulting aspect matches displayAspect within 0.1%.
  const maxK = Math.floor(Math.min(boxW / nativeW, boxH / nativeH));
  if (maxK >= 1) {
    const iw = maxK * nativeW;
    const ih = maxK * nativeH;
    const intAspect = iw / ih;
    if (Math.abs(intAspect - displayAspect) / displayAspect < 0.001) {
      return { width: iw, height: ih };
    }
  }

  // Precise aspect-preserving fit: constrain by width, derive height; cap by boxH.
  let w = Math.min(boxW, boxH * displayAspect);
  let h = w / displayAspect;

  // Guard against floating-point overshoot
  if (w > boxW) { w = boxW; h = w / displayAspect; }
  if (h > boxH) { h = boxH; w = h * displayAspect; }

  return { width: w, height: h };
}

/**
 * Measure the available content box inside an element, excluding padding.
 * Uses getComputedStyle when available.
 * @param {Element} el
 * @returns {{width:number, height:number}}
 */
export function elementContentBox(el) {
  const style = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
    ? window.getComputedStyle(el) : {};
  const px = v => Number.parseFloat(v) || 0;
  const w = el.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
  const h = el.clientHeight - px(style.paddingTop) - px(style.paddingBottom);
  return { width: Math.max(0, w), height: Math.max(0, h) };
}
