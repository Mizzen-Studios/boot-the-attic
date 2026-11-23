import {createBrowserDosAdapter} from './emulators/browser-dos.js';
const keys={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

/** VGA status observer for generated DOS maps, not a generic DOS memory probe. */
export function readDosSignals(frame,width,height){
 if(width!==320||height!==200||frame?.length!==256000)return null;
 let signals=0,ended=false,white=0;
 for(let i=0;i<16;i++){
  const p=(192*320+32+i*16)*4;
  const r=frame[p],g=frame[p+1],b=frame[p+2];
  if(r===255&&g===255&&b===255){white++;continue;}
  if(r===87&&g===255&&b===87&&!ended){signals++;continue;}
  if(!r&&!g&&!b){ended=true;continue;}
  return null;
 }
 return white===16?0:white?null:signals;
}

export function createDosReplayAdapter(world,{dependencies={}}={}){
 const initial=world.tiles.filter(tile=>tile===2).length;
 return {async boot(media,signal){
  let frame=null,count=0;
  const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
   putImageData:image=>{frame=image.data;count++;}})};
  const core=createBrowserDosAdapter({...dependencies,createCanvas:()=>canvas});
  const read=()=>readDosSignals(frame,canvas.width,canvas.height);
  async function until(predicate,ms){
   const deadline=performance.now()+ms;
   do{
    signal?.throwIfAborted();
    if(core.status.state==='error')throw Error(core.status.error);
    if(predicate())return;
    await delay(20);
   }while(performance.now()<deadline);
   throw Error('DOS replay did not produce a stable VGA status strip.');
  }
  const abort=()=>{void core.dispose();};
  signal?.addEventListener('abort',abort,{once:true});
  const dispose=async()=>{signal?.removeEventListener('abort',abort);await core.dispose();};
  try{signal?.throwIfAborted();await core.start({program:media});await until(()=>read()===initial,15000);}
  catch(error){await dispose();throw error;}
  return {
   async move(direction){
    const before=count;const key=keys[direction];
    if(!core.key(key,true))throw Error('DOS keyboard is not ready.');
    try{await delay(65);}finally{core.key(key,false);}
    await delay(160);await until(()=>count>before&&read()!==null,1000);
   },
   read(){return {tile:null,position:null,remaining:read()};},dispose,
  };
 }};
}
