const XMLNS='http://www.w3.org/2000/svg';
// Original 16 px filled glyphs. Full-pixel edges stay sharp at native 1×;
// diagonals use normal SVG antialiasing, not a raster or a scaled font.
const shapes=Object.freeze({
  maximize:'M2 2h12v12H2zm1 1v10h10V3z',
  restore:'M5 2h9v9h-2v-1h1V3H6v1H5zM2 5h9v9H2zm1 1v7h7V6z',
  reset:'M4 4a5 5 0 1 1-1 6l1-.4a4 4 0 1 0 .9-4.5L7 5v1H2V1h1v3.5z',
  float:'M8 2h6v6h-1V3.7L7.4 9.3l-.7-.7L12.3 3H8zM2 4h4v1H3v8h8v-3h1v4H2z',
  dock:'M2 2h12v12H2zm1 1v10h7V3zm8 0v10h2V3z',
  move:'M8 1l3 3-.7.7L8.5 3v4.5H13l-1.7-1.8.7-.7 3 3-3 3-.7-.7L13 8.5H8.5V13l1.8-1.7.7.7-3 3-3-3 .7-.7L7.5 13V8.5H3l1.7 1.8-.7.7-3-3 3-3 .7.7L3 7.5h4.5V3L5.7 4.7 5 4z',
  resize:'M9 2h5v5h-1V3.7L3.7 13H7v1H2V9h1v3.3L12.3 3H9z',
  adjust:'M2 3h4V2h1v3H6V4H2zm6 0h6v1H8zM2 7h7V6h1v3H9V8H2zm9 0h3v1h-3zM2 11h3v-1h1v3H5v-1H2zm5 0h7v1H7z',
  close:'M3.2 2.5 8 7.3l4.8-4.8.7.7L8.7 8l4.8 4.8-.7.7L8 8.7l-4.8 4.8-.7-.7L7.3 8 2.5 3.2z',
});
/** Set one decorative glyph without replacing the focusable button.
 * @param {Document} doc
 * @param {HTMLButtonElement} button
 * @param {keyof typeof shapes} icon
 * @param {string} label
 * @param {string} [tooltip]
 */
export function setWindowIcon(doc,button,icon,label,tooltip=label){
  if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
  if(button.title!==tooltip)button.title=tooltip;
  if(button.dataset.windowIcon===icon)return;
  button.dataset.windowIcon=icon;button.classList.add('ide-window-icon');
  const svg=doc.createElementNS(XMLNS,'svg'),path=doc.createElementNS(XMLNS,'path');
  for(const [name,value] of Object.entries({viewBox:'0 0 16 16',width:'16',height:'16','aria-hidden':'true',focusable:'false',fill:'currentColor','fill-rule':'evenodd'}))svg.setAttribute(name,value);
  path.setAttribute('d',shapes[icon]);svg.append(path);button.replaceChildren(svg);
}
