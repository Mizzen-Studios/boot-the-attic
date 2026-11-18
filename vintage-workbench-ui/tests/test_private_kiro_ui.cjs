// Deterministic UI lifecycle tests. This is NOT a real browser acceptance test.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../src/kiro-transport.mjs'),'utf8').replace(/^export /gm,'')+'\n'+fs.readFileSync(path.join(__dirname,'../src/kiro.js'),'utf8').replace(/^import .*;\n/gm,'');
class Element{
 constructor(){this.value='';this.textContent='';this.hidden=true;this.disabled=false;this.checked=false;this.events={};this.children=[];this.attrs={};}
 addEventListener(kind,fn){this.events[kind]=fn;}
 append(...children){this.children.push(...children);}
 replaceChildren(){this.children=[];}
 removeAttribute(k){delete this.attrs[k];if(k==='href')delete this.href;}
 async fire(kind){return this.events[kind]({preventDefault(){}});}
}
let assertions=0;
function ok(value,message){assert.ok(value,message);assertions++;}
(async()=>{
 const ids={};const el=id=>ids[id]||(ids[id]=new Element());const pending=[];const calls=[];
 const state=(status='disconnected')=>({state:status,login:{state:'not_started'},promptsThisLaunch:0,promptLimit:20});
 const queue=(data,success=true)=>pending.push(()=>Promise.resolve({ok:success,headers:{get:()=> 'application/json'},json:async()=>data}));
 const context={document:{location:new URL('http://127.0.0.1:8779/kiro.html'),getElementById:el,createElement:()=>new Element()},crypto:{randomUUID:()=> '00000000-0000-0000-0000-000000000000'},fetch:async(url,init)=>{calls.push({url,init});if(!pending.length)throw Error('Unexpected request');return pending.shift()();},setTimeout:()=>1,clearTimeout(){}};
 vm.runInNewContext(source,context);
 el('pairToken').value='not-an-account-password';await el('pairForm').fire('submit');ok(calls.length===0,'malformed token never sent');
 el('pairToken').value='a'.repeat(43);queue({error:'unauthorized'},false);await el('pairForm').fire('submit');ok(el('status').textContent==='unauthorized');
 el('pairToken').value='t'.repeat(43);queue(state());await el('pairForm').fire('submit');ok(el('account').hidden===false);ok(el('pairToken').value==='');ok(el('pairForm').hidden===true);ok(calls.at(-1).init.headers.Authorization==='Bearer '+'t'.repeat(43));
 ok(calls.at(-1).init.redirect==='error','private API must reject redirects before forwarding secrets or source');ok(calls.at(-1).init.mode==='same-origin','private API must stay on its page origin');
 queue({error:'kiro_authentication_required',message:'Disconnect, then use Sign in on the private setup page.'},false);await el('connect').fire('click');
 ok(el('status').textContent.includes('Sign in'),'uses actionable server guidance');ok(el('send').disabled,'failed connection never enables prompts');
 queue({...state(),lastFailure:{message:'Saved failure, no automatic retry.'}});await el('disconnect').fire('click');
 ok(el('status').textContent==='Saved failure, no automatic retry.','status keeps safe failure guidance');
 queue(state('ready'));await el('connect').fire('click');ok(el('send').disabled===false);
 el('prompt').value='Explain a loop';await el('promptForm').fire('submit');ok(calls.length===5,'unchecked consent never sent');
 el('share').checked=true;queue({text:'<script>bad()</script>',status:state('ready')});await el('promptForm').fire('submit');ok(el('messages').children[1].children[1].textContent==='<script>bad()</script>');ok(el('share').checked===false);ok(JSON.parse(calls.at(-1).init.body).consent===true);
 // A cancelled request must not restore ready or append a late response.
 let resolve;pending.push(()=>new Promise(r=>{resolve=r}));el('share').checked=true;const inFlight=el('promptForm').fire('submit');
 await new Promise(r=>setImmediate(r));queue(state());await el('disconnect').fire('click');
 resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>({text:'late answer',status:state('ready')})});await inFlight;
 ok(!el('messages').children.some(a=>a.children[1].textContent==='late answer'));ok(el('status').textContent.startsWith('disconnected'));
 queue({error:'cleanup_unconfirmed_stop_server'},false);await el('disconnect').fire('click');
 ok(el('status').textContent.includes('Stop the private server'),'failed cleanup requires stopping the server');ok(el('send').disabled,'failed cleanup cannot enable another prompt');
 queue(state());await el('forget').fire('click');ok(el('account').hidden);ok(!el('pairForm').hidden);ok(el('messages').children.length===0);ok(el('prompt').value==='');
 ok(!source.includes('localStorage')&&!source.includes('sessionStorage')&&!source.includes('innerHTML'),'no storage or HTML execution');
 console.log(`PASS: ${assertions} deterministic private Kiro UI lifecycle assertions (not browser acceptance).`);
})().catch(e=>{console.error(e);process.exitCode=1;});
