import {SPECTRUM_SCREEN_START,SPECTRUM_SCREEN_BYTES,spectrumBitmapOffset,spectrumAttributeOffset,drawSpectrumScreen,spectrumChangedCells} from './emulators/spectrum-format.mjs';
import {consoleHex,c64TextCell,c64TextChangedCells,drawC64Text,dosTextCell,dosTextChangedCells,consoleDisassemble,consoleByteDeltas,consoleTileDeltas,consoleTilePixel} from './console-inspector-core.mjs';

const memoryWindows={
 nes:[0,0x7f0,'CPU internal RAM'],gameboy:[0xc000,0xdff0,'WRAM'],spectrum:[0x4000,0xfff0,'CPU RAM'],
 atari2600:[0x80,0xf0,'RIOT RAM'],c64:[0x80,0xfff0,'CPU backing RAM'],atari:[0x4000,0xfff0,'CPU backing RAM'],
 dos:[0x100,0xfff0,'COM segment offsets'],
};
const minimum={c64:0,atari:0,dos:0};
const tilesFor=id=>id==='nes'||id==='gameboy';
const words=(data,limit)=>Array.isArray(data)||ArrayBuffer.isView(data)?Array.from(data).slice(0,limit):[];
const bitmaps=['#142235','#456184','#9cbaca','#eef6df'];
const markerColours={change:'#fab85a',selected:'#96dfff'};
const pageTiles=128;
const C64_TEXT_BYTES=4056;
const RAW_PAGE_BYTES=256,RAW_LAST_ADDRESS=0xff00;
// Paused VICE raw physical RAM. The room passes `rawRam:{supported:true,generation,read(page)}` only for the active C64 adapter that
// reports status.ramInspectSupported. Anything else (chips, other machines, a missing callback) keeps the unchanged CPU-view inspector.
// `generation` is the room's explicit invalidation signal. The room changes it whenever the paused machine may have changed under the
// same engine and the same frame count (a Play State restore attempt, a C64 reset). A sample or reply from an older generation is never shown.
const rawRamOf=ctx=>ctx?.id==='c64'&&ctx.rawRam?.supported===true&&typeof ctx.rawRam.read==='function'?ctx.rawRam:null;
const rawGenerationOf=rawRam=>Number.isSafeInteger(rawRam?.generation)?rawRam.generation:0;
const DOS_CELL_W=8,DOS_CELL_H=16;
const dosGlyphs=Array.from({length:256},(_,i)=>i===0||i===32?'':i>32&&i<127?String.fromCharCode(i):'.');
const dosShape=p=>p!==null&&typeof p==='object'&&Number.isInteger(p.rows)&&p.rows>=1&&p.rows<=50&&(p.cols===40||p.cols===80)&&
 p.cells instanceof Uint8Array&&p.cells.length===p.cols*p.rows*2;
const screenGeometry=(id,packet)=>{
 if(id==='c64')return {cols:40,rows:25,width:320,height:200,label:'C64 text screen, 40 by 25 cells'};
 if(id==='dos'){
  const cols=packet?.cols??80,rows=packet?.rows??25;
  return {cols,rows,width:cols*DOS_CELL_W,height:rows*DOS_CELL_H,label:'Logical VGA text screen, '+cols+' by '+rows+' cells'};
 }
 return {cols:32,rows:24,width:256,height:192,label:null};
};
/** Show actual paused CPU/PPU snapshots, never assembled output or host memory. */
export function bindConsoleInspector({document:doc,context}){
 const $=id=>doc.getElementById(id),box=$('ideOutputInspectorBody'),address=$('inspectorAddress'),note=$('inspectorStatus');
 const canvas=$('inspectorTilesCanvas'),tileInput=$('inspectorTileIndex'),follow=$('inspectorFollowTile');
 const screenCanvas=$('inspectorScreenCanvas'),screenCol=$('inspectorScreenCol'),screenRow=$('inspectorScreenRow');
 const screenFollow=$('inspectorFollowScreen'),screenAddress=$('inspectorScreenAddress');
 const views=['Memory','Code','Tiles','Screen'];let selected='Memory',session=null,machine=null,seen=null,tiles=[],tileChanges=new Set(),tile=0;
 let ramPages=new Map(),memory=[],memoryChanges=new Set(),rows=[],finishedAt=null,sample=null,memoryBase=null,wasPaused=false;
 let screen=null,screenFlash=false,screenCell=0,screenChanges=new Set(),screenAddressCell=null;
 let c64TextNull=false,c64Reveal=false,dosTextNull=false,dosReveal=false;
 // Raw RAM: one measured page at most, tied to rawEpoch. Any session, pause, view or tab change bumps the epoch, so a late reply is ignored.
 // rawSeen is the room generation last observed in VICE raw mode (null outside it).
 let raw=null,rawEpoch=0,rawPending=false,rawNote='',rawVersion=0,rawWas=false,codeHidden=false,rawSeen=null;
 const readLabel=$('inspectorRead').textContent,codeButton=$('inspectorCodeBtn');
 let antic=null,anticChanges=new Set(),anticBox=null,anticSeen=false,anticNull=false;
 const spectrumCanvasLabel=screenCanvas.getAttribute?.('aria-label')??null;
 const screenButton=$('inspectorScreenBtn'),screenButtonLabel=screenButton.textContent;
 const wrapOf=control=>control.closest?.('label')||control;
 const atariWraps=[screenCol,screenRow,screenFollow].map(control=>{const wrap=wrapOf(control);return [wrap,wrap.hidden];});
 const anticAddress=(cursor,i)=>(cursor&0xfc00)|((cursor+i)&0x3ff);
 const anticShape=a=>a!==null&&typeof a==='object'&&Number.isInteger(a.cursor)&&a.cursor>=0&&a.cursor<=0xffff&&
  Number.isInteger(a.dmactl)&&a.dmactl>=0&&a.dmactl<=255&&Number.isInteger(a.chbase)&&a.chbase>=0&&a.chbase<=255&&
  a.bytes instanceof Uint8Array&&a.bytes.length===96;
 function content(node,value){if(node.textContent!==value)node.textContent=value;}
 function visible(){return !box.hidden&&!$('ideOutput').hidden;}
 function dropRaw(){
  if(!raw&&!rawPending&&!rawNote)return;
  // Clear the shown rows now, even if the Inspector is hidden and render() returns early.
  if(raw)$('inspectorMemoryTable').replaceChildren();
  rawEpoch++;raw=null;rawPending=false;rawNote='';rawVersion++;
 }
 function changeView(view){
  if(view!==selected)dropRaw();
  selected=view;
  for(const v of views){$('inspector'+v).hidden=v!==view;$('inspector'+v+'Btn').setAttribute('aria-pressed',String(v===view));}
  render();
 }
 function initScreenControls(id){
  const geo=screenGeometry(id,null);
  screenCanvas.width=geo.width;screenCanvas.height=geo.height;
  const label=geo.label??spectrumCanvasLabel;
  if(label!==null)screenCanvas.setAttribute?.('aria-label',label);
  screenCol.min=screenRow.min='0';screenCol.max=String(geo.cols-1);screenRow.max=String(geo.rows-1);
  screenCol.value=screenRow.value='0';
  screenCol.disabled=screenRow.disabled=screenAddress.disabled=true;
  screenCanvas.hidden=true;
  screenAddress.replaceChildren();
  screenFollow.checked=true;
 }
 function reset(id,engine){
  dropRaw();
  if(rawWas){rawWas=false;content($('inspectorRead'),readLabel);}
  if(codeHidden){codeHidden=false;codeButton.hidden=false;}
  machine=id;session=engine;seen=null;tiles=[];tileChanges=new Set();tile=0;sample=null;rows=[];finishedAt=null;memoryBase=null;wasPaused=false;
  ramPages=new Map();memory=[];memoryChanges=new Set();
  screen=null;screenFlash=false;screenCell=0;screenChanges=new Set();screenAddressCell=null;
  antic=null;anticChanges=new Set();anticSeen=false;anticNull=false;
  if(anticBox){anticBox.replaceChildren();anticBox.hidden=true;}
  c64TextNull=false;c64Reveal=false;dosTextNull=false;dosReveal=false;
  initScreenControls(id);
  address.value=consoleHex(memoryWindows[id]?.[0]??0,4);
  address.setCustomValidity?.('');
  if((!tilesFor(id)&&selected==='Tiles')||(id!=='spectrum'&&id!=='c64'&&id!=='dos'&&id!=='atari'&&selected==='Screen'))changeView('Memory');
 }
 function table(root,head,values){
  const table=doc.createElement('table'),thead=doc.createElement('thead'),header=doc.createElement('tr'),body=doc.createElement('tbody');
  for(const label of head){const cell=doc.createElement('th');cell.setAttribute('scope','col');cell.textContent=label;header.append(cell);}
  thead.append(header);table.append(thead,body);
  for(const {cells,current,changed,marked,titles} of values){
   const row=doc.createElement('tr');if(current)row.setAttribute('aria-current','step');
   cells.forEach((value,index)=>{
    const cell=doc.createElement(index===0?'th':'td');
    if(index===0)cell.setAttribute('scope','row');
    cell.textContent=value;if(changed?.has(index)){cell.dataset.delta='true';cell.title='Changed since the previous sample';}
    if(marked?.has(index)){
     cell.dataset.cursor='true';cell.style.outline='2px solid '+markerColours.selected;
     cell.title=(cell.title?cell.title+'. ':'')+'ANTIC fetch cursor byte';
    }
    if(titles?.[index])cell.title=titles[index]+(cell.title?'. '+cell.title:'');
    row.append(cell);
   });body.append(row);
  }
  root.replaceChildren(table);
 }
 function capture(current){
  seen=current;sample=current;
  if(!current)return;
  const base=current.address;
  const mem=words(current.ram??current.bytes??current.memory,16);
  if(Number.isInteger(base)&&mem.length){
   const old=ramPages.get(base);
   const identical=base===memoryBase&&mem.every((b,i)=>b===memory[i]);
   if(!identical||!['inspect','paused'].includes(current.reason))memoryChanges=consoleByteDeltas(old,mem);
   ramPages.delete(base);ramPages.set(base,mem);
   if(ramPages.size>32)ramPages.delete(ramPages.keys().next().value);
   memoryBase=base;memory=mem;
   if(doc.activeElement!==address)address.value=consoleHex(base,4);
  }
  const bytes=current.fetchBytes??(machine==='dos'&&current.code?current.instruction:null);
  rows=current.atInstruction===false||['unavailable','halted'].includes(current.reason)?[]:consoleDisassemble(machine,current.pc,bytes);
  if(machine==='spectrum'&&current.screenBytes?.length===SPECTRUM_SCREEN_BYTES){
   const nextScreen=current.screenBytes,changes=spectrumChangedCells(screen,nextScreen);
   if(changes.size||!['paused','inspect'].includes(current.reason)||!screen)screenChanges=changes;
   screen=nextScreen;screenFlash=current.screenFlash===true;
   if(screenFollow.checked&&changes.size)screenCell=changes.values().next().value;
  }
  if(machine==='atari'){
   const a=current.antic;
   // undefined: field absent (legacy worker). null: capability known, mode unsupported. Either way drop stale bytes.
   if(a!==undefined)anticSeen=true;
   anticNull=a===null;
   if(anticShape(a)){
    const old=antic,old_at=new Map(old?Array.from(old.bytes,(b,i)=>[anticAddress(old.cursor,i),b]):[]);
    const changes=new Set();
    a.bytes.forEach((b,i)=>{const was=old_at.get(anticAddress(a.cursor,i));if(was!==undefined&&was!==b)changes.add(i);});
    if(changes.size||!['paused','inspect'].includes(current.reason)||!old)anticChanges=changes;
    antic={cursor:a.cursor,dmactl:a.dmactl,chbase:a.chbase,bytes:a.bytes.slice()};
   }else{antic=null;anticChanges=new Set();}
  }
  if(machine==='c64'){
   const text=current.vicText;
   if(text instanceof Uint8Array&&text.length===C64_TEXT_BYTES){
    const changes=screen?c64TextChangedCells(screen,text):new Set();
    if(changes.size||!['paused','inspect'].includes(current.reason)||!screen)screenChanges=changes;
    screen=text;c64TextNull=false;
    if(screenFollow.checked&&changes.size)screenCell=changes.values().next().value;
   }else{
    screen=null;screenChanges=new Set();screenCell=0;screenAddressCell=null;
    c64TextNull=text===null;
    if(c64TextNull)c64Reveal=true;
   }
  }
  if(machine==='dos'){
   const packet=current.vgaText;
   if(packet===undefined){
    // Absent (for example on halted): no capture. Keep dosReveal as earned by an earlier packet or null.
    screen=null;screenChanges=new Set();screenCell=0;screenAddressCell=null;
    dosTextNull=false;
   }else if(dosShape(packet)){
    const same=screen&&screen.cols===packet.cols&&screen.rows===packet.rows;
    const changes=same?dosTextChangedCells(screen,packet):new Set();
    if(!same){screenCell=0;screenAddressCell=null;}
    if(changes.size||!['paused','inspect'].includes(current.reason)||!same)screenChanges=changes;
    screen={cols:packet.cols,rows:packet.rows,start:packet.start,stride:packet.stride,split:packet.split,cells:packet.cells.slice()};
    dosTextNull=false;dosReveal=true;
    if(screenCell>=packet.cols*packet.rows)screenCell=0;
    if(screenFollow.checked&&changes.size)screenCell=changes.values().next().value;
   }else{
    screen=null;screenChanges=new Set();screenCell=0;screenAddressCell=null;
    dosTextNull=true;dosReveal=true;
   }
  }
  const next=words(current.patternBytes,machine==='nes'?8192:6144);
  if(tilesFor(machine)&&next.length===(machine==='nes'?8192:6144)){
   const changes=consoleTileDeltas(tiles,next);
   if(changes.size||!['paused','inspect'].includes(current.reason)||!tiles.length)tileChanges=changes;
   tiles=next;
   if(follow.checked&&changes.size)tile=changes.values().next().value;
  }
 }
 function drawTiles(){
  const count=tiles.length/16,page=Math.floor(tile/pageTiles),first=page*pageTiles;
  $('inspectorTilesBack').disabled=page===0;$('inspectorTilesNext').disabled=first+pageTiles>=count;
  tileInput.disabled=!count;tileInput.max=String(Math.max(0,count-1));
  canvas.hidden=!count;
  if(!count){content($('inspectorTilesHint'),'Pause a supported NES or Game Boy session to capture live pattern data.');return;}
  if(doc.activeElement!==tileInput)tileInput.value=String(tile);
  const pattern=machine==='nes'?'NES PPU pattern memory':'Game Boy VRAM';
  const offset=tile*16+(machine==='gameboy'?0x8000:0);
  content($('inspectorTilesHint'),pattern+' · tile '+tile+' ($'+consoleHex(offset,4)+') · '+tileChanges.size+' changed'+(tileChanges.has(tile)?' · selected tile changed':'')+'. Amber: changed. Blue: selected. Preview uses neutral colours.');
  const g=canvas.getContext?.('2d');
  if(!g?.fillRect)return;
  g.fillStyle='#111820';g.fillRect(0,0,256,128);
  for(let i=first;i<Math.min(first+pageTiles,count);i++){
   const local=i-first,left=(local%16)*16,top=(local>>4)*16;
   for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    g.fillStyle=bitmaps[consoleTilePixel(tiles,i,y,x,machine==='gameboy')];
    g.fillRect(left+x*2,top+y*2,2,2);
   }
   if(tileChanges.has(i)||tile===i){
    g.strokeStyle=tile===i?markerColours.selected:markerColours.change;
    g.lineWidth=1;g.strokeRect(left+.5,top+.5,15,15);
    if(tile===i&&tileChanges.has(i)){g.fillStyle=markerColours.change;g.fillRect(left+1,top+1,4,4);}
   }
  }
 }
 function renderAntic(){
  const hint=$('inspectorScreenHint');
  screenCanvas.hidden=true;
  if(!antic){
   if(anticBox){anticBox.replaceChildren();anticBox.hidden=true;}
   content(hint,anticNull?'ANTIC capture is unsupported for the current mode.':'No ANTIC data in this sample. Pause the Atari to capture it.');
   return;
  }
  if(!anticBox){anticBox=doc.createElement('div');$('inspectorScreen').append(anticBox);}
  anticBox.hidden=false;
  content(hint,'Live fetch cursor $'+consoleHex(antic.cursor,4)+'. First byte may be an operand. Addresses wrap within 1 KiB. DMACTL $'+
   consoleHex(antic.dmactl)+' · CHBASE $'+consoleHex(antic.chbase)+' · '+anticChanges.size+' changed.');
  table(anticBox,['Addr',...Array.from({length:8},(_,i)=>'+'+i)],Array.from({length:12},(_,r)=>({
   cells:[consoleHex(anticAddress(antic.cursor,r*8),4),...Array.from(antic.bytes.slice(r*8,r*8+8),b=>consoleHex(b))],
   titles:[null,...Array.from({length:8},(_,j)=>'Address $'+consoleHex(anticAddress(antic.cursor,r*8+j),4))],
   changed:new Set(Array.from({length:8},(_,j)=>j).filter(j=>anticChanges.has(r*8+j)).map(j=>j+1)),
   marked:r===0?new Set([1]):undefined})));
 }
 function renderScreen(){
  if(anticBox&&machine!=='atari')anticBox.hidden=true;
  if(machine==='atari'){renderAntic();return;}
  const geo=screenGeometry(machine,screen),c64=machine==='c64',dos=machine==='dos';
  if(screenCanvas.width!==geo.width)screenCanvas.width=geo.width;
  if(screenCanvas.height!==geo.height)screenCanvas.height=geo.height;
  const label=geo.label??spectrumCanvasLabel;
  if(label!==null)screenCanvas.setAttribute?.('aria-label',label);
  screenCol.min=screenRow.min='0';screenCol.max=String(geo.cols-1);screenRow.max=String(geo.rows-1);
  const col=screenCell%geo.cols,row=Math.floor(screenCell/geo.cols);
  if(doc.activeElement!==screenCol)screenCol.value=String(col);
  if(doc.activeElement!==screenRow)screenRow.value=String(row);
  screenCol.disabled=screenRow.disabled=!screen;
  screenAddress.disabled=!screen||c64||dos;
  screenCanvas.hidden=!screen;
  if(!screen){
   if(screenAddressCell!==null){screenAddress.replaceChildren();screenAddressCell=null;}
   content($('inspectorScreenHint'),dos?(dosTextNull?'Unsupported VGA mode. Only 40 or 80 column text shows.':
    'No VGA text in this sample. Pause the DOS program to capture it.'):c64?(c64TextNull?'Standard VIC-II text mode only.':
    'This C64 sample has no aligned screen capture.'):'Pause the Spectrum to capture its screen memory.');
   return;
  }
  if(dos){
   const cell=dosTextCell(screen,screenCell);
   let detail='';
   if(cell){
    const printable=cell.code>32&&cell.code<127;
    detail=' · VGA byte offset $'+consoleHex(cell.offset,4)+' · code $'+consoleHex(cell.code)+(printable?' ('+dosGlyphs[cell.code]+')':
     cell.code>126?' (shown as .)':'')+' · raw attribute $'+consoleHex(cell.attribute);
   }
   content($('inspectorScreenHint'),'Logical VGA text, not raster, cursor or blink; offsets are not COM memory'+detail+' · '+screenChanges.size+' changed cells · Amber: changed. Blue: selected.');
   if(screenAddressCell!==null){screenAddress.replaceChildren();screenAddressCell=null;}
   const g=screenCanvas.getContext?.('2d');
   if(!g?.fillRect)return;
   g.fillStyle='#111820';g.fillRect(0,0,geo.width,geo.height);
   if(g.fillText){
    g.font='13px monospace';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#d7dee8';
    for(let i=0,n=geo.cols*geo.rows;i<n;i++){
     const glyph=dosGlyphs[screen.cells[i*2]];
     if(glyph)g.fillText(glyph,(i%geo.cols)*DOS_CELL_W+DOS_CELL_W/2,Math.floor(i/geo.cols)*DOS_CELL_H+DOS_CELL_H/2);
    }
   }
   g.lineWidth=1;g.strokeStyle=markerColours.change;
   for(const i of screenChanges)g.strokeRect((i%geo.cols)*DOS_CELL_W+.5,Math.floor(i/geo.cols)*DOS_CELL_H+.5,DOS_CELL_W-1,DOS_CELL_H-1);
   g.strokeStyle=markerColours.selected;
   g.strokeRect(col*DOS_CELL_W+.5,row*DOS_CELL_H+.5,DOS_CELL_W-1,DOS_CELL_H-1);
   g.strokeRect(col*DOS_CELL_W+1.5,row*DOS_CELL_H+1.5,DOS_CELL_W-3,DOS_CELL_H-3);
   if(screenChanges.has(screenCell)){g.fillStyle=markerColours.change;g.fillRect(col*DOS_CELL_W+1,row*DOS_CELL_H+1,3,3);}
   return;
  }
  if(c64){
   const cell=c64TextCell(screen,screenCell);
   content($('inspectorScreenHint'),'Logical VIC-II memory, not raster or sprites'+(cell?' · bank '+cell.bank+' · screen $'+consoleHex(cell.screenAddress,4)+
    ' · glyph $'+consoleHex(cell.glyphAddress,4)+' · colour '+cell.color:'')+' · '+screenChanges.size+' changed cells · Amber: changed. Blue: selected.');
   if(screenAddressCell!==null){screenAddress.replaceChildren();screenAddressCell=null;}
  }else{
  content($('inspectorScreenHint'),screenChanges.size+' changed cells · Amber: changed. Blue: selected.');
  if(screenAddressCell!==screenCell){
   const option=(offset,label)=>{
    const entry=doc.createElement('option'),at=consoleHex(SPECTRUM_SCREEN_START+offset,4);
    entry.value=at;entry.textContent=label+' · $'+at;return entry;
   };
   const attribute=option(spectrumAttributeOffset(row,col),'Colour attribute');
   screenAddress.replaceChildren(attribute,...Array.from({length:8},(_,i)=>option(spectrumBitmapOffset(row*8+i,col),'Bitmap line '+(i+1))));
   screenAddress.value=attribute.value;
   screenAddressCell=screenCell;
  }
  }
  const g=screenCanvas.getContext?.('2d');if(!g?.createImageData||!g.putImageData)return;
  const image=g.createImageData(geo.width,geo.height);
  if(c64)drawC64Text(screen,image.data);else drawSpectrumScreen(screen,screenFlash,image.data);
  g.putImageData(image,0,0);
  for(const cell of screenChanges){
   g.strokeStyle=markerColours.change;g.lineWidth=1;g.strokeRect((cell%geo.cols)*8+.5,Math.floor(cell/geo.cols)*8+.5,7,7);
  }
  g.strokeStyle=markerColours.selected;g.lineWidth=1;
  g.strokeRect(col*8+.5,row*8+.5,7,7);
  if(screenChanges.has(screenCell)){g.fillStyle=markerColours.change;g.fillRect(col*8+1,row*8+1,2,2);}
 }
 let renderKey='';
 function render(){
  const ctx=context(),{id,name,engine,state,current,source,busy}=ctx,rawRam=rawRamOf(ctx),rawMode=rawRam!==null;
  if(machine!==id||session!==engine){renderKey='';reset(id,engine);}
  if(rawMode!==rawWas){
   rawWas=rawMode;renderKey='';dropRaw();
   address.value=consoleHex(rawMode?0:(memoryWindows[id]?.[0]??0),4);address.setCustomValidity?.('');
   content($('inspectorRead'),rawMode?'Read page':readLabel);
   codeHidden=rawMode;codeButton.hidden=rawMode;
  }
  // A changed room generation means the paused machine may differ at the same engine and frame. Discard the sample and any pending read.
  const generation=rawMode?rawGenerationOf(rawRam):null;
  if(rawMode&&rawSeen!==null&&generation!==rawSeen)dropRaw();
  rawSeen=generation;
  $('ideEditorDebugInspector').setAttribute('aria-expanded',String(visible()));
  // A sample belongs to one paused VICE session in the visible Memory view. Leaving any of those discards it.
  if(!rawMode||state!=='paused'||!visible())dropRaw();
  if(!visible())return;
  const config=memoryWindows[id];
  $('inspectorTilesBtn').hidden=id==='spectrum';
  $('inspectorTilesBtn').disabled=!tilesFor(id);
  $('inspectorTilesBtn').title=tilesFor(id)?'Read live pattern memory':'This runtime has no tile inspector';
  // Raw VICE RAM needs no debugger sample. Chips and every other machine keep the sample-gated read.
  const readOff=rawMode?state!=='paused'||busy||rawPending:state!=='paused'||!current||busy||!config;
  $('inspectorRead').disabled=readOff;
  address.disabled=rawMode?false:!config;
  if(rawMode){
   $('inspectorRamBack').disabled=readOff||!raw||raw.address<=0;
   $('inspectorRamNext').disabled=readOff||!raw||raw.address>=RAW_LAST_ADDRESS;
  }else{
   $('inspectorRamBack').disabled=$('inspectorRead').disabled||memoryBase===null||memoryBase<=(minimum[id]??config?.[0]);
   $('inspectorRamNext').disabled=$('inspectorRead').disabled||memoryBase===null||memoryBase>=config?.[1];
  }
  if(state==='paused'&&current&&seen!==current&&!rawMode){
   capture(current);renderKey='';
  }
  content(screenButton,id==='atari'?'ANTIC':screenButtonLabel);
  for(const [wrap,was] of atariWraps)wrap.hidden=id==='atari'||was;
  $('inspectorScreenBtn').hidden=!(id==='spectrum'||(id==='atari'&&(antic||anticSeen))||(id==='c64'&&(screen||c64Reveal))||(id==='dos'&&(screen||dosReveal)));
  if((id==='c64'||id==='dos'||id==='atari')&&selected==='Screen'&&$('inspectorScreenBtn').hidden){changeView('Memory');return;}
  // VICE raw RAM has no CPU sample, so no code, tile or screen view exists for it.
  if(rawMode&&selected!=='Memory'){changeView('Memory');return;}
  const addressWrap=screenAddress.closest?.('label')||screenAddress.parentElement;
  if(addressWrap)addressWrap.hidden=id==='c64'||id==='dos'||id==='atari';
  $('inspectorScreenRead').hidden=id==='c64'||id==='dos'||id==='atari';
  $('inspectorScreenRead').disabled=$('inspectorRead').disabled||!screen||id!=='spectrum';
  if(state==='paused'&&finishedAt!==(source??null)){finishedAt=source??null;renderKey='';}
  if(state!=='paused'&&wasPaused)renderKey='';
  wasPaused=state==='paused';
  const msg=rawMode?(busy?'Waiting for the console…':rawPending?'Reading raw RAM…':rawNote||(state==='paused'?name+' · VICE paused. Raw RAM only, no registers or code.':
    state==='running'?'Running. Pause the VICE session to read raw RAM.':'Start a VICE session, then pause it to read raw RAM.')):
   busy?'Waiting for the console…':state==='running'?(sample?'Running. Showing the last paused snapshot.':'Running. Pause to capture the live machine.') :
   state==='paused'&&sample ? name+' · '+(sample.atInstruction===false?'CPU not at an instruction':(id==='dos'?consoleHex(sample.cs,4)+':':'PC $')+consoleHex(sample.pc,4)) :
   'Start a supported '+name+' debug session, then pause or step.';
  content(note,msg);
  const key=[selected,memoryBase,tile,screenCell,state].join(':')+(rawMode?':raw'+rawVersion:'');if(key===renderKey)return;renderKey=key;
  const range=config?'$'+consoleHex(minimum[id]??config[0],4)+'–$'+consoleHex(config[1],4):'';
  content($('inspectorMemoryHint'),rawMode?(raw?'Raw RAM page $'+consoleHex(raw.address,4)+' · frame '+raw.frames+' · not the CPU ROM/I/O view.':
    'Raw RAM, not the CPU ROM/I/O view. Pause, then Read page. Address rounds down to 256 bytes.'):
   config?config[2]+' · '+range+' · '+(memory.length?memoryChanges.size+' changed since the previous sample at this address.':'No RAM snapshot yet.'):'No read-only memory view for this runtime.');
  content($('inspectorCodeHint'),rows.length?
   'Live bytes from the current PC. Amber marks the next instruction.'+
     (finishedAt?' Source: '+finishedAt.path+':'+finishedAt.line+'.':'')+
     (rows.some(r=>r.unknown)?' Listing stops at an undecoded instruction.':''):
    'No trustworthy instruction bytes at this stop. Pause inside supported program code.');
  if(selected==='Memory'){
   const root=$('inspectorMemoryTable');
   if(rawMode){
    if(!raw)root.replaceChildren();
    else table(root,['Addr',...Array.from({length:8},(_,i)=>'+'+i)],Array.from({length:RAW_PAGE_BYTES/8},(_,r)=>({
     cells:[consoleHex(raw.address+r*8,4),...raw.bytes.slice(r*8,r*8+8).map(b=>consoleHex(b))]})));
   }else if(!memory.length)root.replaceChildren();
   else{
    const values=[];
    for(let i=0;i<memory.length;i+=8)values.push({cells:[consoleHex(memoryBase+i,4),...memory.slice(i,i+8).map(b=>b<0?'--':consoleHex(b))],
       changed:new Set([...memoryChanges].filter(x=>x>=i&&x<i+8).map(x=>1+x-i))});
    table(root,['Addr',...Array.from({length:8},(_,i)=>'+'+i)],values);
   }
  }else if(selected==='Code'){
   if(!rows.length)$('inspectorCodeTable').replaceChildren();
   else table($('inspectorCodeTable'),['Address','Bytes','Instruction'],rows.map((r,i)=>({
    current:i===0,cells:[(machine==='dos'?consoleHex(sample.cs,4)+':':'')+consoleHex(r.address,4),r.bytes.map(x=>consoleHex(x)).join(' '),r.text]})));
  }else if(selected==='Screen')renderScreen();
  else drawTiles();
 }
 function readRaw(ctx,rawRam){
  if(machine!==ctx.id||session!==ctx.engine)render();
  // The room may have changed the generation since the last render. Drop the old sample first so this read is not dropped by the next render.
  const generation=rawGenerationOf(rawRam);
  if(rawSeen!==null&&generation!==rawSeen)dropRaw();
  rawSeen=generation;
  if(ctx.state!=='paused'||ctx.busy||rawPending||!visible())return;
  const normalized=address.value.trim().replace(/^(?:0x|\$)/i,'');
  const value=/^[a-f\d]{1,4}$/i.test(normalized)?parseInt(normalized,16):-1;
  if(value<0){address.setCustomValidity?.('Enter a hex address from 0000 to FFFF.');address.reportValidity?.();return;}
  address.setCustomValidity?.('');
  // Page-aligned: the 256-byte page that contains the typed address. The field shows the aligned address.
  const page=value>>8,epoch=++rawEpoch,runtime=ctx.engine;
  address.value=consoleHex(page<<8,4);
  raw=null;rawNote='';rawPending=true;rawVersion++;
  let request;
  try{request=Promise.resolve(rawRam.read(page));}catch(error){request=Promise.reject(error);}
  request.then(result=>settleRaw(epoch,page,runtime,generation,result,null),error=>settleRaw(epoch,page,runtime,generation,null,error));
  render();
 }
 // Accept a reply only if the same paused VICE runtime, in the same room generation, is still showing the Memory view. Otherwise drop it unseen.
 function settleRaw(epoch,page,runtime,generation,result,error){
  if(epoch!==rawEpoch)return;
  let now=null;try{now=context();}catch{/* A failing context is a changed session. */}
  if(!rawRamOf(now)||now.engine!==runtime||now.id!==machine||now.state!=='paused'||rawGenerationOf(now.rawRam)!==generation||!visible()||selected!=='Memory'){dropRaw();render();return;}
  const bytes=result?.bytes;
  rawPending=false;rawVersion++;
  if(error)rawNote='RAM read failed: '+String(error?.message||error).slice(0,200);
  else if(result?.page!==page||result.address!==page*RAW_PAGE_BYTES||!Number.isSafeInteger(result.frames)||result.frames<0||
    !(bytes instanceof Uint8Array)||bytes.length!==RAW_PAGE_BYTES)rawNote='RAM read returned an invalid page.';
  else raw={address:page*RAW_PAGE_BYTES,frames:result.frames,bytes:Array.from(bytes)};
  render();
 }
 function read(){
  const ctx=context(),rawRam=rawRamOf(ctx);
  if(rawRam){readRaw(ctx,rawRam);return;}
  const {id,engine,state}=ctx,config=memoryWindows[id];if(!config||state!=='paused'||$('inspectorRead').disabled)return;
  const normalized=address.value.trim().replace(/^(?:0x|\$)/i,'');
  const value=/^[a-f\d]{1,4}$/i.test(normalized)?parseInt(normalized,16):-1;
  if(value<(minimum[id]??config[0])||value>config[1]){address.setCustomValidity?.('Enter a hex address in the displayed range.');address.reportValidity?.();return;}
  address.setCustomValidity?.('');
  if(!engine?.debugCommand?.('inspect',value))content(note,'This runtime rejected the read. Pause at a debugger stop and retry.');
 }
 function pickTile(value){
  if(!Number.isInteger(value)||value<0||value>=tiles.length/16)return;
  follow.checked=false;tile=value;renderKey='';render();
 }
 function pickScreen(col,row){
  const geo=screenGeometry(machine,screen);
  if(!screen||!Number.isInteger(col)||!Number.isInteger(row)||col<0||col>=geo.cols||row<0||row>=geo.rows)return;
  screenFollow.checked=false;screenCell=row*geo.cols+col;screenCol.value=String(col);screenRow.value=String(row);render();
 }
 for(const control of [screenCol,screenRow])control.addEventListener('change',()=>{
  if(!screenCol.value||!screenRow.value)return;
  pickScreen(Number(screenCol.value),Number(screenRow.value));
 });
 screenCanvas.addEventListener('click',event=>{
  const bounds=screenCanvas.getBoundingClientRect(),geo=screenGeometry(machine,screen);
  if(bounds.width>0&&bounds.height>0)pickScreen(Math.floor((event.clientX-bounds.left)/bounds.width*geo.cols),Math.floor((event.clientY-bounds.top)/bounds.height*geo.rows));
 });
 $('inspectorScreenRead').addEventListener('click',()=>{
  if(machine!=='spectrum'||$('inspectorScreenRead').disabled||!screenAddress.value)return;
  const chosen=screenAddress.value;changeView('Memory');address.value=chosen;address.focus();read();
 });
 for(const view of views)$('inspector'+view+'Btn').addEventListener('click',()=>changeView(view));
 $('inspectorRead').addEventListener('click',read);address.addEventListener('input',()=>address.setCustomValidity?.(''));
 address.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();read();}});
 for(const [id,delta] of [['inspectorRamBack',-16],['inspectorRamNext',16]])$(id).addEventListener('click',()=>{
  const ctx=context(),rawRam=rawRamOf(ctx);
  if(rawRam){
   if(!raw||$(id).disabled)return;
   address.value=consoleHex(Math.max(0,Math.min(RAW_LAST_ADDRESS,raw.address+(delta<0?-RAW_PAGE_BYTES:RAW_PAGE_BYTES))),4);readRaw(ctx,rawRam);return;
  }
  const config=memoryWindows[machine];if(!config||memoryBase===null||$(id).disabled)return;
  address.value=consoleHex(Math.max(minimum[machine]??config[0],Math.min(config[1],memoryBase+delta)),4);read();
 });
 for(const [id,delta] of [['inspectorTilesBack',-1],['inspectorTilesNext',1]])$(id).addEventListener('click',()=>pickTile((Math.floor(tile/pageTiles)+delta)*pageTiles));
 tileInput.addEventListener('change',()=>pickTile(Number(tileInput.value)));
 canvas.addEventListener('click',event=>{
  const bounds=canvas.getBoundingClientRect(),x=Math.floor((event.clientX-bounds.left)/bounds.width*16),
    y=Math.floor((event.clientY-bounds.top)/bounds.height*8);
  if(x>=0&&x<16&&y>=0&&y<8)pickTile(Math.floor(tile/pageTiles)*pageTiles+y*16+x);
 });
 // Optional wiring for existing Output tabs and panel buttons. Leaving or reopening the Inspector discards a raw RAM sample or reply.
 const later=typeof queueMicrotask==='function'?queueMicrotask:callback=>Promise.resolve().then(callback);
 for(const id of ['ideOutputLogTab','ideOutputDebugTab','ideOutputInspectorTab','ideOutputClose','ideOutputToggle']){
  let node=null;try{node=doc.getElementById(id);}catch{node=null;}
  node?.addEventListener?.('click',()=>{if(rawWas||raw||rawPending||rawNote){dropRaw();later(render);}});
 }
 return {render};
}
