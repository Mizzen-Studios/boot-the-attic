// One opt-in disposable Worker. No editor, runtime or storage mutation.
let started=false;
self.onmessage=async({data})=>{
  if(started)return;started=true;
  try{
    const {traceWorldCell}=await import('./world-cell-trace.mjs');
    const result=await traceWorldCell(data,{onProgress:progress=>self.postMessage({progress})});
    self.postMessage({ok:true,result},[result.proof.program.buffer,result.proof.frame.buffer,...result.mapSnapshots.map(bytes=>bytes.buffer)]);
  }catch(error){self.postMessage({ok:false,error:String(error?.message||'Local cell trace failed.').slice(0,512)});}
};
