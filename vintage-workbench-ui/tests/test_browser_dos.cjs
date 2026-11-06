'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
let assertions=0;function equal(a,b,label){assertions++;assert.deepEqual(a,b,label);}function ok(value,label){assertions++;assert.ok(value,label);}
(async()=>{
 const {createBrowserDosAdapter,DOS_KEY_CODES,DOS_RUNTIME_BUILD,createDosConfig}=await import(require('node:url').pathToFileURL(path.join(root,'src/emulators/browser-dos.js')));
 const deferred=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return{promise,resolve,reject};};
 function env(options={}){
  const workers=[],keys=[],events={},states=[],outputs=[],frames=[];let config,transport,dimensions=[2,1],paused=0,resumed=0;
  const canvas={width:0,height:0,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(i){canvas.pixels=Array.from(i.data);}})};
  const ci={mute(){},events:()=>({onFrame:f=>events.frame=f,onStdout:f=>events.stdout=f,onMessage:f=>events.message=f}),width:()=>dimensions[0],height:()=>dimensions[1],screenshot:async()=>({data:Uint8Array.from([1,2,3,0,4,5,6,0])}),sendKeyEvent:(...a)=>keys.push(a),pause(){paused++;},resume(){resumed++;}};
  const emulators={version:DOS_RUNTIME_BUILD,backend(init,t){config=init;transport=t;t.initMessageHandler(()=>{});return options.ready?.promise||Promise.resolve(ci);}};
  const adapter=createBrowserDosAdapter({loadEmulators:()=>options.load?.promise||Promise.resolve(emulators),createWorker(url){const w={url,messages:[],terminated:0,postMessage(m){this.messages.push(m);},terminate(){this.terminated++;}};workers.push(w);return w;},createCanvas:()=>canvas,workerUrl:'verified-worker.js',startupTimeoutMs:options.timeout||1000,onFrame:c=>frames.push(c),onStatus:s=>states.push(s.state),onOutput:s=>outputs.push(s)});
  return{adapter,ci,emulators,workers,keys,events,states,outputs,frames,canvas,get config(){return config;},get transport(){return transport;},resize(w,h){dimensions=[w,h];},get paused(){return paused;},get resumed(){return resumed;}};
 }
 equal(DOS_KEY_CODES.KeyA,65,'Letters use js-dos constants');equal(DOS_KEY_CODES.Enter,257,'Enter is not DOM keyCode 13');equal(DOS_KEY_CODES.ArrowUp,265,'Arrows use js-dos constants');equal(DOS_KEY_CODES.F12,301,'F12 mapping');equal(DOS_KEY_CODES.ShiftLeft,340,'Shift mapping');
 ok(createDosConfig('HELLO.COM').includes('HELLO.COM\n'),'Validated native program launch');assert.throws(()=>createDosConfig('A.COM\nexit'));
 const e=env(),bytes=Uint8Array.from([1,2,3]);const boot=e.adapter.start({program:bytes});bytes[0]=99;await boot;
 equal(e.config[0].contents[0],1,'Snapshots input bytes before await');equal(e.adapter.status.state,'running','Runs after backend ready');equal(e.workers.length,1,'One owned worker');equal(e.workers[0].messages[0].name,'wc-install','Real worker install handshake');
 equal(e.canvas.pixels,[1,2,3,255,4,5,6,255],'Initial frame is opaque');equal(e.frames.length,1,'Static initial screen delivered');
 e.events.frame(Uint8Array.from([9,8,7,6,5,4]),null);equal(e.canvas.pixels,[9,8,7,255,6,5,4,255],'RGB conversion');e.events.frame(null,Uint8Array.from([9,8,7,0,6,5,4,0]));equal(e.canvas.pixels[3],255,'RGBA alpha repaired');
 e.events.stdout('actual output');equal(e.outputs,['actual output'],'Only actual runtime output forwarded');
 equal(e.adapter.key('madeup',true),false,'Unknown key rejected');e.adapter.key('KeyA',true);e.adapter.key('KeyA',true);equal(e.keys,[[65,true]],'Repeat keydown deduplicated');
 e.adapter.pause(true);equal(e.keys.at(-1),[65,false],'Pause releases held keys');equal(e.adapter.status.state,'paused','Paused state');equal(e.adapter.key('KeyB',true),false,'Input blocked when paused');e.adapter.pause(false);equal([e.paused,e.resumed],[1,1],'Pause and resume reach native API');
 await assert.rejects(e.adapter.start({program:bytes}),/Stop/);e.adapter.key('KeyB',true);await e.adapter.stop();equal(e.keys.at(-1),[66,false],'Stop releases held keys');equal(e.workers[0].terminated,1,'Stop terminates worker');
 const oldFrames=e.frames.length;e.events.frame(Uint8Array.from([1,1,1,1,1,1]),null);equal(e.frames.length,oldFrames,'Late frames ignored');await e.adapter.stop();equal(e.workers[0].terminated,1,'Stop idempotent');
 await e.adapter.start({program:bytes});equal(e.workers.length,2,'Restart creates fresh worker');await e.adapter.dispose();await e.adapter.dispose();equal(e.workers[1].terminated,1,'Dispose idempotent');await assert.rejects(e.adapter.start({program:bytes}),/disposed/);
 for(const program of [null,[],new Uint8Array(),new Uint8Array(65281)]){const bad=env();await assert.rejects(bad.adapter.start({program}),/1–65,280/);equal(bad.workers.length,0,'Invalid byte input does not boot');}
 const load=deferred(),c=env({load});const pending=c.adapter.start({program:bytes});await c.adapter.stop();await assert.rejects(pending,{name:'AbortError'});load.resolve(c.emulators);await wait(0);equal(c.workers.length,0,'Stop during lazy load prevents later worker creation');
 const ready=deferred(),d=env({ready});const pending2=d.adapter.start({program:bytes});await wait(0);await d.adapter.stop();await assert.rejects(pending2,{name:'AbortError'});ready.resolve(d.ci);await wait(0);equal(d.adapter.status.state,'idle','Late backend cannot resurrect cancelled run');ok(d.workers[0].terminated>=1,'Cancelled loading worker terminated');
 const slow=deferred(),t=env({load:slow,timeout:5});await assert.rejects(t.adapter.start({program:bytes}),/timed out/);slow.resolve(t.emulators);await wait(0);equal(t.workers.length,0,'Timeout before load prevents late worker');equal(t.adapter.status.state,'error','Timeout visible');
 const unknown=env();unknown.emulators.version='latest';await assert.rejects(unknown.adapter.start({program:bytes}),/wrong version/);equal(unknown.workers.length,0,'Unpinned runtime rejected');
 const w=env({ready:deferred()});const p=w.adapter.start({program:bytes});await wait(0);w.workers[0].onerror({message:'network blocked'});await assert.rejects(p,/network blocked/);equal(w.adapter.status.state,'error','Worker loading failure visible');equal(w.workers[0].terminated,1,'Worker error cleanup');
 const m=env();await m.adapter.start({program:bytes});m.events.message('error','[LOG_BIOS]diagnostic');equal(m.adapter.status.state,'running','Nonfatal DOS diagnostic is not fatal');m.events.message('error','[panic]broken');equal(m.adapter.status.state,'error','Panic is fatal');equal(m.workers[0].terminated,1,'Panic cleans up');
 const f=env();await f.adapter.start({program:bytes});f.resize(9999,1);f.events.frame(new Uint8Array(1),null);equal(f.adapter.status.state,'error','Unbounded framebuffer rejected');equal(f.workers[0].terminated,1,'Bad frame cleans up');
 const n=env();await n.adapter.start({program:bytes});n.events.frame(new Uint8Array(1),null);equal(n.adapter.status.state,'error','Truncated frame rejected');
 const source=fs.readFileSync(path.join(root,'src/emulators/browser-dos.js'),'utf8');ok(!/\/api\/live|dosboxNode|dosboxDirect|WebSocket/.test(source),'Product has no server emulation or Node/direct runtime path');
 console.log(`Browser DOS adapter: ${assertions} assertions plus rejection checks passed. Unit test doubles; not browser rendering QA.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
