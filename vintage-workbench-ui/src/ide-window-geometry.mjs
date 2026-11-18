/** @typedef {{x:number,y:number,width:number,height:number}} WindowRect */
/** Seven floating panes stay above workspace details (6), below controls (14), commands (18) and dialogs (20). */
export const MAX_FLOATING_WINDOWS = 7;
export const FLOATING_Z_BASE = 7;

/** Clamp preferred placement when the workspace changes, without mutating it.
 * @param {WindowRect} rect @param {WindowRect} area @returns {WindowRect}
 */
export function fitWindow(rect, area) {
  const width=Math.min(area.width,Math.max(Math.min(280,area.width),rect.width));
  const height=Math.min(area.height,Math.max(Math.min(200,area.height),rect.height));
  return {x:Math.max(area.x,Math.min(area.x+area.width-width,rect.x)),y:Math.max(area.y,Math.min(area.y+area.height-height,rect.y)),width,height};
}

/** Resize from the bottom/right edges, preserving the fitted top-left anchor.
 * @param {WindowRect} rect @param {WindowRect} area
 * @param {number} dx @param {number} dy @returns {WindowRect}
 */
export function resizeWindow(rect, area, dx, dy) {
  const current=fitWindow(rect,area);
  return {...current,
    width:Math.min(area.x+area.width-current.x,Math.max(Math.min(280,area.width),current.width+dx)),
    height:Math.min(area.y+area.height-current.y,Math.max(Math.min(200,area.height),current.height+dy))};
}

/** Visible least-to-most recently used order, with a distinct bounded layer.
 * @param {readonly string[]} order @param {readonly string[]} visible
 * @returns {{id:string,zIndex:number}[]}
 */
export function rankWindows(order, visible) {
  const allowed=new Set(visible);
  if(allowed.size>MAX_FLOATING_WINDOWS)throw new RangeError('Floating window count exceeds the reserved stacking band.');
  const ids=[...new Set([...order.filter(id=>allowed.has(id)),...visible])];
  return ids.map((id,index)=>({id,zIndex:FLOATING_Z_BASE+index}));
}
