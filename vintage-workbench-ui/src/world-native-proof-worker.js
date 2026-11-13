// One disposable Worker runs only bundled compilers and the production NES core.
let started=false;
self.onmessage=async({data})=>{
  if(started)return;started=true;
  try{
    const {proveWorldRoute}=await import('./world-native-proof.mjs');
    const {compileInWorker}=await import('./compilers/cc65-core.mjs');
    const result=await proveWorldRoute(data,{compile:compileInWorker,onProgress:progress=>self.postMessage({progress})});
    self.postMessage({ok:true,result},[result.program.buffer,result.frame.buffer]);
  }catch(error){self.postMessage({ok:false,error:String(error.message||'Local NES verification failed.').slice(0,512)});}
};
