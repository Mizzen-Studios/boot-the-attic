'use strict';
// Deterministic DOM-double tests of the actual UI script, not browser/layout tests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'legacy/index.html'), 'utf8');
const code = fs.readFileSync(path.join(root, 'legacy/app.js'), 'utf8');
const source = fs.readFileSync(path.join(root, '../vintage-dos-proof/src/PROOF.S'), 'utf8');
let assertions = 0;
function check(value, message) { assertions++; assert.ok(value, message); }
class Element {
  constructor(id, attrs = '') {
    this.id=id; this.listeners={}; this.attrs={}; this.children=[]; this.textContent='';
    this.hidden=/\bhidden\b/.test(attrs); this.disabled=/\bdisabled\b/.test(attrs);
    this.value=(attrs.match(/value="([^"]*)"/)||[])[1]||''; this.className=''; this.scrollTop=0;
    this.classList={add:(...xs)=>{const s=new Set(this.className.split(/\s+/));xs.forEach(x=>s.add(x));this.className=[...s].join(' ');},
      remove:(...xs)=>{this.className=this.className.split(/\s+/).filter(x=>!xs.includes(x)).join(' ');},
      contains:(x)=>this.className.split(/\s+/).includes(x)};
  }
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  fire(type){(this.listeners[type]||[]).forEach(fn=>fn({preventDefault(){},key:''}));}
  setAttribute(k,v){this.attrs[k]=v;}
  appendChild(n){this.children.push(n);return n;}
  removeChild(n){this.children=this.children.filter(x=>x!==n);}
  focus(){this.owner.activeElement=this;}
  click(){this.fire('click');}
}
function environment(){
 const elements={};
 for(const match of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) elements[match[1]]=new Element(match[1],match[0]);
 const document={getElementById:(id)=>{assert.ok(elements[id],id);return elements[id];},
   createElement:(tag)=>{const e=new Element(tag);e.owner=document;return e;},createTextNode:(text)=>({textContent:text}),body:new Element('body')};
 Object.values(elements).forEach(e=>e.owner=document);
 const requests=[]; let confirm=true,downloads=0;
 const ctx={document,window:{confirm:()=>confirm},fetch:(url,options)=>new Promise((resolve,reject)=>requests.push({url,options,resolve,reject})),
   URL:{createObjectURL:()=>{downloads++;return 'blob:test';},revokeObjectURL(){}},console};
 vm.runInNewContext(code,ctx,{filename:'legacy/app.js'});
 return {e:elements,requests,setConfirm:(v)=>confirm=v,downloads:()=>downloads};
}
const settle=async()=>{for(let i=0;i<10;i++) await Promise.resolve();};
function respond(request,data,status=200){request.resolve({ok:status>=200&&status<300,status,text:()=>Promise.resolve(JSON.stringify(data)),blob:()=>Promise.resolve({})});}
async function connect(env, data={source,status:{runtime:'DOSBox 0.74-3',target:'8086 DOS .COM',liveKiro:false},receipt:{}}){
 env.e.tokenInput.value='test-only-token';env.e.connectForm.fire('submit'); const r=env.requests.at(-1);respond(r,data);await settle();return r;
}
function successful(id='build-1',output='REAL DOS OUTPUT 0x41'){return {ok:true,output,buildId:id,sourceSha256:'test-source-hash',binary:{sha256:'test-binary-hash',bytes:242},elapsedMs:50,engine:'DOSBox 0.74-3'};}
async function main(){
 const a=environment();check(a.e.workbench.hidden,'workbench initially hidden');await connect(a);
 check(!a.e.workbench.hidden,'connect reveals editor');check(a.e.tokenInput.value==='','token field cleared');check(a.e.editor.value===source,'real bootstrap source loaded');
 check(a.requests[0].options.headers.Authorization==='Bearer test-only-token','auth header attached');
 a.e.tabLearn.fire('click');a.e.hintBtn.fire('click');a.e.explainBtn.fire('click');a.e.checkBtn.fire('click');
 check(a.e.editor.value===source,'mode and lessons never mutate source');check(a.requests.length===1,'lessons make no model/build requests');check(!a.e.lessonCard.hidden,'local guidance visible');
 a.e.tabBuild.fire('click');a.e.buildBtn.fire('click');a.e.buildBtn.fire('click');check(a.requests.length===2,'duplicate build suppressed');
 check(JSON.parse(a.requests[1].options.body).source===source,'source sent exactly');respond(a.requests[1],successful());await settle();
 check(a.e.terminal.textContent==='REAL DOS OUTPUT 0x41','actual response displayed');check(a.e.mBytes.textContent==='242','binary size displayed');check(!a.e.downloadBtn.disabled,'artifact download enabled');
 a.e.inputChar.value='z';a.e.inputChar.fire('input');check(a.e.sourceState.textContent.includes('changed'),'input makes prior output stale');check(a.e.downloadBtn.disabled,'stale download disabled');
 a.e.inputChar.value='A';a.e.inputChar.fire('input');a.e.editor.value=source+'\n# edit';a.e.editor.fire('input');check(a.e.terminal.classList.contains('stale'),'source makes output stale');
 a.e.buildBtn.fire('click');respond(a.requests.at(-1),{ok:false,diagnostics:'assembler: bad instruction'});await settle();
 check(a.e.terminal.textContent==='REAL DOS OUTPUT 0x41','failure preserves successful DOS output');check(a.e.mBinHash.textContent==='test-binary-hash','failure preserves corresponding metrics');check(a.e.buildDiagnostics.textContent.includes('bad instruction'),'diagnostics shown separately');
 a.setConfirm(false);a.e.restoreBtn.fire('click');check(a.e.editor.value.endsWith('# edit'),'cancel restore preserves edits');
 a.setConfirm(true);a.e.restoreBtn.fire('click');check(a.e.editor.value===source,'confirmed restore resets source');check(a.e.terminal.textContent==='REAL DOS OUTPUT 0x41','restore preserves output');
 a.e.editor.value=source+'\n# preserved on reconnect';a.e.editor.fire('input');a.e.disconnectBtn.fire('click');
 check(a.e.terminal.textContent==='','disconnect clears output');check(a.e.buildBtn.disabled,'disconnect disables build');await connect(a);
 check(a.e.editor.value.endsWith('# preserved on reconnect'),'reconnect preserves edits');
 a.e.buildBtn.fire('click');const late=a.requests.at(-1);a.e.disconnectBtn.fire('click');respond(late,successful('late','LATE RESPONSE'));await settle();
 check(a.e.terminal.textContent==='','late build cannot restore output after disconnect');check(a.e.buildBtn.disabled,'late build cannot restore connected controls');
 await connect(a);a.e.buildBtn.fire('click');respond(a.requests.at(-1),successful());await settle();a.e.downloadBtn.fire('click');const download=a.requests.at(-1);
 a.e.disconnectBtn.fire('click');respond(download,{});await settle();check(a.downloads()===0,'late download ignored after disconnect');
 const b=environment();b.e.tokenInput.value='wrong';b.e.connectForm.fire('submit');respond(b.requests[0],{error:'bad'},401);await settle();
 check(!b.e.connectError.hidden,'auth error shown');check(b.e.workbench.hidden,'auth error does not reveal connected workbench');
 const c=environment();c.e.tokenInput.value='test';c.e.connectForm.fire('submit');respond(c.requests[0],{source},500);await settle();check(c.e.workbench.hidden,'500 body cannot masquerade as successful bootstrap');
 await connect(c);c.e.buildBtn.fire('click');c.requests.at(-1).resolve({ok:false,status:502,text:()=>Promise.resolve('<html>Gateway</html>')});await settle();
 check(c.e.buildDiagnostics.textContent.includes('non-JSON'),'non-JSON failure surfaced');check(c.e.editor.value===source,'network errors preserve source');
 const css=fs.readFileSync(path.join(root,'legacy/style.css'),'utf8');check(/\[hidden\]\{display:none!important;\}/.test(css),'author CSS honors hidden state');
 check(!/innerHTML|localStorage|sessionStorage/.test(code),'no unsafe HTML or browser persistence');
 console.log(`PASS: ${assertions} deterministic frontend assertions. DOM doubles only; browser rendering not verified.`);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
