import {GAME_LIBRARY} from './game-library-catalog.mjs';
import {libraryItem,searchLibrary,verifyLibrarySource,createLibraryProject} from './game-library-core.mjs';

export function createGameLibrary({document,fetchSource=async path=>{const response=await fetch(path,{credentials:'same-origin'});if(!response.ok)throw Error(`Source unavailable (${response.status}).`);return response.text();}}){
  const $=id=>document.getElementById(id),dialog=$('gameLibraryDialog');
  let intent=0,selected=null,source=null,busy=false,opener=null,closeFocus=null;
  const text=(id,value)=>{$(id).textContent=value;};
  function cancel(){intent++;busy=false;$('libraryCopy').disabled=true;$('libraryRemixCopy').disabled=true;}
  function close(){cancel();dialog.close();}
  function restoreFocus(){if(dialog.open)return;cancel();(closeFocus||opener)?.focus();closeFocus=null;}
  function render(){
    const items=searchLibrary({query:$('librarySearch').value,machineId:$('libraryMachine').value,kind:$('libraryKind').value,origin:$('libraryOriginFilter').value});
    text('libraryCount',`${items.length} of ${GAME_LIBRARY.length} entries`);$('libraryEmpty').hidden=items.length>0;
    const list=$('libraryList');list.replaceChildren();
    for(const item of items){
      const button=document.createElement('button');button.type='button';button.className='library-card';button.dataset.item=item.id;button.setAttribute('aria-pressed',String(selected===item.id));
      const title=document.createElement('strong');title.textContent=item.title;
      const meta=document.createElement('span');meta.textContent=`${item.machine} · ${item.rightsStatus==='project-original'?(item.kind==='game'?'Original quest version':'Original example'):'Existing licensed game'}`;
      const description=document.createElement('span');description.textContent=item.description;
      button.append(title,meta,description);button.addEventListener('click',()=>select(item.id));list.append(button);
    }
    if(selected&&!items.some(item=>item.id===selected)){cancel();selected=null;source=null;$('libraryDetails').hidden=true;text('libraryStatus','');}
  }
  async function select(id){
    cancel();const current=++intent;selected=id;source=null;const item=libraryItem(id);render();
    $('libraryDetails').hidden=false;$('libraryRemixCopy').hidden=id!=='nes-snek';text('libraryTitle',item.title);$('libraryTitle').focus();
    for(const [key,value] of Object.entries({libraryTarget:`${item.machine} · ${item.language}`,libraryDescription:item.description,libraryControls:item.controls,libraryRecipe:item.recipe,libraryVerification:item.verification,libraryLimits:item.limits,libraryRights:`Source: ${item.sourceLicense}. Assets: ${item.assetLicense}.`,libraryOrigin:`${item.origin}. ${item.author}${item.upstreamURL?`\nUpstream: ${item.upstreamURL}\nRevision: ${item.upstreamRevision}`:''}`,libraryChange:`${item.change.explanation}\n\nFrom:\n${item.change.fromText}\n\nTo:\n${item.change.toText}`,libraryHash:`Catalog revision ${item.revision} · SHA-256 ${item.sourceSha256}`}))text(key,value);
    $('librarySource').value='';text('libraryStatus','Loading and checking the pinned local source…');
    try{const loaded=await fetchSource(item.sourcePath);await verifyLibrarySource(id,loaded);if(current!==intent||!dialog.open)return;source=loaded;$('librarySource').value=source;$('libraryCopy').disabled=false;$('libraryRemixCopy').disabled=id!=='nes-snek';text('libraryStatus','Source ready. Read it or open your own editable copy.');}
    catch(error){if(current===intent&&dialog.open)text('libraryStatus',error.message);}
  }
  function open(){if(dialog.open)return;opener=document.activeElement;closeFocus=null;document.dispatchEvent(new CustomEvent('second-life:library-open'));render();dialog.showModal();$('librarySearch').focus();if(selected)select(selected);}
  async function copy(guided=false){
    if(busy||source===null||!selected||(guided&&selected!=='nes-snek'))return;busy=true;const current=++intent;$('libraryCopy').disabled=true;$('libraryRemixCopy').disabled=true;text('libraryStatus','Preparing your separate copy…');
    try{
      const item=libraryItem(selected),verifiedSource=source,project=createLibraryProject(selected,source);
      const result=await new Promise((resolve,reject)=>{const detail={project,stillCurrent:()=>current===intent&&dialog.open,handled:false,complete:resolve,fail:reject};document.dispatchEvent(new CustomEvent('second-life:library-copy',{detail}));if(!detail.handled)reject(Error('The workbench is not ready. Close the library and try again.'));});
      if(current!==intent||!dialog.open)return;
      if(result===true){closeFocus=$(guided?'remixAction':'source');dialog.close();if(guided)document.dispatchEvent(new CustomEvent('second-life:library-remix-start',{detail:{item,source:verifiedSource}}));}else text('libraryStatus','Nothing changed. Your current work is still open.');
    }catch(error){if(current===intent&&dialog.open)text('libraryStatus',error.message);}
    finally{if(current===intent){busy=false;$('libraryCopy').disabled=source===null;$('libraryRemixCopy').disabled=source===null||selected!=='nes-snek';}}
  }
  const seen=new Set();for(const item of GAME_LIBRARY)if(!seen.has(item.machineId)){seen.add(item.machineId);const option=document.createElement('option');option.value=item.machineId;option.textContent=item.machine;$('libraryMachine').append(option);}
  const existing=GAME_LIBRARY.filter(x=>x.rightsStatus!=='project-original'),systems=new Set(existing.map(x=>x.machine));
  text('libraryCoverage',`${existing.length} existing licensed games across ${systems.size} devices${systems.size?': '+[...systems].join(', '):''}. Seven original examples and seven native versions of one original Signal Quest game cover all seven devices. More existing titles need their own rights and build checks.`);
  for(const id of ['librarySearch','libraryMachine','libraryKind','libraryOriginFilter'])$(id).addEventListener(id==='librarySearch'?'input':'change',render);
  $('libraryOpen').addEventListener('click',open);$('libraryClose').addEventListener('click',close);$('libraryCopy').addEventListener('click',()=>copy());$('libraryRemixCopy').addEventListener('click',()=>copy(true));$('libraryRemixStart').addEventListener('click',()=>{for(const id of ['libraryMachine','libraryKind','libraryOriginFilter'])$(id).value='all';$('librarySearch').value='';select('nes-snek');});dialog.addEventListener('close',restoreFocus);dialog.addEventListener('cancel',cancel);
  return Object.freeze({open,close,select});
}
if(typeof document!=='undefined'&&document.getElementById('gameLibraryDialog'))createGameLibrary({document});
