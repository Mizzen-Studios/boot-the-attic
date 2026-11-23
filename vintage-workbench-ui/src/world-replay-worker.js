// Classic worker so binjgb can load its existing local build with importScripts.
let started=false;
self.onmessage=async({data})=>{
 if(started)return;started=true;
 try{
  const {runWorldReplay}=await import('./world-replay-native.mjs');
  const result=await runWorldReplay(data,{onProgress:progress=>self.postMessage({progress})});
  self.postMessage({ok:true,result});
 }catch(error){self.postMessage({ok:false,error:String(error?.message||'Replay failed.').slice(0,512)});}
};
