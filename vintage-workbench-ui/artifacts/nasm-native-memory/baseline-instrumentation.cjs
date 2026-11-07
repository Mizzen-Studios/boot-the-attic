const wt=require('node:worker_threads');
const started=Date.now();let live=0,n=0;
const report=(event,extra={})=>console.error('RESOURCE '+JSON.stringify({event,pid:process.pid,thread:wt.threadId,ms:Date.now()-started,live,...process.memoryUsage(),...extra}));
if(wt.isMainThread){
 const Original=wt.Worker;
 wt.Worker=class extends Original {
  constructor(...args){super(...args);this.sequence=++n;live++;report('create',{worker:this.sequence});this.once('exit',code=>{live--;report('exit',{worker:this.sequence,code});});}
  terminate(){report('terminate-request',{worker:this.sequence});return super.terminate();}
 };
 setInterval(()=>report('sample'),200).unref();
} else report('worker-start');
