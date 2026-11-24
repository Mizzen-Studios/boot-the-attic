const XMLNS='http://www.w3.org/2000/svg';
const shapes=Object.freeze({
  maximize:'m4 10 4-4 4 4',
  restore:'m4 6 4 4 4-4',
  reset:'M4 5a5 5 0 1 1-1 5m1-8v3H1',
  float:'M7 3h6v6m0-6-6 6M5 3H3v10h10v-2',
  dock:'M3 3h10v10H3zM9 3v10',
  move:'M8 2v12M2 8h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6 2 8l2 2m8-4 2 2-2 2',
  resize:'m3 13 10-10M8 3h5v5m-5 5H3V8',
  adjust:'M2 4h12M2 8h12M2 12h12M6 2v4m4 0v4m-5 0v4',
  close:'m4 4 8 8m0-8-8 8',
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
  for(const [name,value] of Object.entries({viewBox:'0 0 16 16','aria-hidden':'true',focusable:'false',fill:'none',stroke:'currentColor','stroke-width':'1.25','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(name,value);
  path.setAttribute('d',shapes[icon]);svg.append(path);button.replaceChildren(svg);
}
