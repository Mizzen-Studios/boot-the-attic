'use strict';
// Independent minimal DOM harness running the actual controller and pure modules.
// Programmatic fire() deliberately bypasses disabled UI to exercise action guards.
// No native browser, Kiro account, model, network, clipboard or compiler is used.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8');
const strip=s=>s.replace(/^import .*;\n/gm,'').replace(/^export default .*;\n/gm,'').replace(/^export /gm,'');
const SOURCE='; ORIGINAL PRIVATE SOURCE',NEXT='; REVIEWED REPLACEMENT';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function environment({url='https://preview.example/room.html',copy=null}={}) {
 const elements=new Map(),doc={location:new URL(url),activeElement:null};
 class Element {
  constructor(id){this.id=id;this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.textContent='';this.open=false;this.handlers=new Map();this.attrs=new Map();this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x)};}
  setAttribute(k,v){this.attrs.set(k,String(v));} removeAttribute(k){this.attrs.delete(k);}
  getAttribute(k){return this.attrs.get(k)??null;}
  addEventListener(type,fn){const list=this.handlers.get(type)||[];list.push(fn);this.handlers.set(type,list);}
  async fire(type){for(const fn of this.handlers.get(type)||[])await fn({type,target:this,preventDefault(){}});}
  click(){return this.disabled?Promise.resolve():this.fire('click');}
  focus(){doc.activeElement=this;} select(){this.selected=true;}
  set innerHTML(value){throw Error('Unsafe HTML sink used: '+this.id);}
 }
 for(const m of read('room.html').matchAll(/\bid="([^"]+)"/g))if(!elements.has(m[1]))elements.set(m[1],new Element(m[1]));
 doc.getElementById=id=>{assert.ok(elements.has(id),'Actual markup contains '+id);return elements.get(id);};
 const e=Object.fromEntries(elements),requests=[],copies=[],applied=[],builds=[];let idCounter=0,releases=0,opens=0;
 const sandbox={TextEncoder,document:doc,fetch(){throw Error('Uninjected fetch');},crypto:{randomUUID(){throw Error('Uninjected random ID');}},setTimeout(){throw Error('Unexpected sign-in timer');},clearTimeout(){}};
 for(const key of ['localStorage','sessionStorage'])Object.defineProperty(sandbox,key,{get(){throw Error('Storage access prohibited');}});
 const api=vm.runInNewContext(`(()=>{
 const P=(()=>{${strip(read('project-state.js'))};return {createProject,parseProject,serializeProject,replaceActiveSource};})();
 const Q=(()=>{const {parseProject,serializeProject,replaceActiveSource}=P;${strip(read('kiro-proposals.mjs'))};return {prepareKiroRequest,requestIsCurrent,parseKiroProposal,approvedProposalSource};})();
 const H=(()=>{const {parseKiroProposal}=Q;${strip(read('kiro-handoff.mjs'))};return {createKiroHandoff,parseKiroHandoffReply};})();
 const C=(()=>{${strip(read('source-line-diff.mjs'))};const {prepareKiroRequest,requestIsCurrent,parseKiroProposal,approvedProposalSource}=Q;const {createKiroHandoff,parseKiroHandoffReply}=H;${strip(read('kiro-transport.mjs'))}\n${strip(read('kiro-workbench.js'))};return {createKiroWorkbench};})();
 return {...P,...C};})()`,sandbox);
 const state={project:api.createProject('nes',SOURCE),revision:7,runtimeBusy:false,diagnostics:'PRIVATE DIAGNOSTIC',contextPath:'main.asm',entryPath:'main.asm'};
 e.source.value=SOURCE;e.kiroMode.value='build';e.kiroInstruction.value='Adjust the sprite';e.kiroPanel.hidden=true;e.kiroReview.hidden=true;
 const controller=api.createKiroWorkbench({document:doc,snapshot:()=>({...state}),applySource:s=>{applied.push(s);state.project=api.replaceActiveSource(state.project,s);state.revision++;e.source.value=s;controller.changed();},build:async s=>{builds.push(s);},releaseKeyboard(){releases++;},onOpen(){opens++;},restoreEditorFocus(){e.source.focus();},randomId:()=>`independent-request-${String(++idCounter).padStart(4,'0')}`,copyText:async text=>{copies.push(text);if(copy)return copy(text);},fetch:(url,options)=>{const d=deferred();requests.push({url,options,...d});return d.promise;}});
 const result={e,doc,state,controller,api,requests,copies,applied,builds,source:()=>state.project.source,
  edit(source,{notify=true}={}){state.project=api.replaceActiveSource(state.project,source);state.revision++;e.source.value=source;if(notify)controller.changed();},
  replace(project,{revision=state.revision,notify=true}={}){state.project=project;state.revision=revision;e.source.value=project.source;if(notify)controller.changed();},
  respond(data,{ok=true}={}){requests.at(-1).resolve({ok,headers:{get:()=> 'application/json'},json:async()=>data});},
  counters:()=>({releases,opens})};
 return result;
}
async function prepare(h,mode='build') {
 h.e.kiroMode.value=mode;await h.e.kiroMode.fire('change');
 await h.e.kiroPrepareHandoff.click();assert.equal(h.e.kiroHandoff.hidden,false);
 const id=/"requestId":"([^"]+)"/.exec(h.e.kiroPreview.value)[1];
 return {id,mode,text:h.e.kiroPreview.value};
}
async function approveCopy(h){h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');await h.e.kiroCopyHandoff.click();}
const packet=(binding,reply=binding.mode==='learn'?'Try tracing the next instruction.':{format:'second-life-source-v1',machineId:'nes',summary:'Fixture proposal',source:NEXT})=>JSON.stringify({format:'second-life-kiro-handoff-v1',requestId:binding.id,mode:binding.mode,reply});
async function paste(h,text){h.e.kiroHandoffReply.value=text;await h.e.kiroHandoffReply.fire('input');}
async function stage(h){const b=await prepare(h);await approveCopy(h);await paste(h,packet(b));await h.e.kiroImportHandoff.click();return b;}
async function pair(h,data={state:'ready',freeCredits:10},url='/api/kiro/status'){h.e.kiroToken.value='t'.repeat(43);const task=h.e.kiroPair.click();assert.equal(h.requests.at(-1).url,url);h.respond(data);await task;}

test('manual controls have actual labels, no file import and explicit unverified provenance',()=>{
 const html=read('room.html');for(const id of ['kiroPrepareHandoff','kiroHandoff','kiroCopyHandoff','kiroHandoffReply','kiroImportHandoff','kiroDiscardHandoff','kiroReplyOrigin'])assert.equal([...html.matchAll(new RegExp('id="'+id+'"','g'))].length,1,id);
 assert.match(html,/<label for="kiroHandoffReply">/);assert.match(html,/id="kiroHandoffReply"[^>]*maxlength="120000"/);assert.match(html,/id="kiroReplyOrigin" tabindex="-1"/);
 assert.match(html,/Imported replies are unverified/);
 assert.doesNotMatch(read('kiro-workbench.js'),/\.readText\(|\.innerHTML\s*=/);
});
test('hosted preparation has no effects and shares source/diagnostics only after existing opt-ins',async()=>{
 const h=environment();await prepare(h);assert.equal(h.requests.length,0);assert.equal(h.copies.length,0);assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);
 assert.doesNotMatch(h.e.kiroPreview.value,/ORIGINAL PRIVATE SOURCE|PRIVATE DIAGNOSTIC/);assert.equal(h.e.kiroShare.checked,false);assert.equal(h.e.kiroSend.disabled,true);assert.equal(h.e.kiroCopyHandoff.disabled,true);
 h.e.kiroIncludeSource.checked=true;await h.e.kiroIncludeSource.fire('change');h.e.kiroIncludeDiagnostics.checked=true;await h.e.kiroIncludeDiagnostics.fire('change');await h.e.kiroPrepareHandoff.click();
 assert.match(h.e.kiroPreview.value,/ORIGINAL PRIVATE SOURCE/);assert.match(h.e.kiroPreview.value,/PRIVATE DIAGNOSTIC/);assert.equal(h.requests.length,0);
});
test('forced Copy/Import before consent cannot bypass UI approval',async()=>{
 const h=environment(),b=await prepare(h);await h.e.kiroCopyHandoff.fire('click');await paste(h,packet(b));await h.e.kiroImportHandoff.fire('click');
 assert.equal(h.copies.length,0);assert.equal(h.e.kiroReview.hidden,true);assert.equal(h.e.kiroResponse.textContent,'');assert.equal(h.source(),SOURCE);
});
test('approved copy uses exact reviewed text once and consumes checkbox',async()=>{
 const h=environment(),b=await prepare(h);await approveCopy(h);assert.deepEqual(h.copies,[b.text]);assert.equal(h.e.kiroShare.checked,false);assert.equal(h.e.kiroHandoffReply.disabled,false);assert.equal(h.doc.activeElement,h.e.kiroHandoffReply);
 await h.e.kiroCopyHandoff.fire('click');assert.equal(h.copies.length,1);assert.match(h.e.kiroStatus.textContent,/copied, not sent/);assert.equal(h.requests.length,0);
});
test('clipboard failure selects reviewed text for manual copying without echoing error',async()=>{
 const h=environment({copy:()=>Promise.reject(Error('PRIVATE CLIPBOARD DETAIL'))});await prepare(h);await approveCopy(h);
 assert.match(h.e.kiroStatus.textContent,/Clipboard unavailable/);assert.doesNotMatch(h.e.kiroStatus.textContent,/PRIVATE CLIPBOARD/);assert.equal(h.doc.activeElement,h.e.kiroPreview);assert.equal(h.e.kiroPreview.selected,true);assert.equal(h.e.kiroHandoffReply.disabled,false);
});
test('Build import stages only, clears approval, consumes binding and labels unverified author',async()=>{
 const h=environment(),b=await prepare(h);await approveCopy(h);h.e.kiroApprove.checked=true;await paste(h,packet(b));await h.e.kiroImportHandoff.click();
 assert.equal(h.source(),SOURCE);assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);assert.equal(h.e.kiroReview.hidden,false);assert.equal(h.e.kiroBefore.value,SOURCE);assert.equal(h.e.kiroAfter.value,NEXT);assert.equal(h.e.kiroApprove.checked,false);
 assert.match(h.e.kiroReplyOrigin.textContent,/author unverified/);assert.equal(h.e.kiroHandoff.hidden,true);assert.equal(h.e.kiroImportHandoff.disabled,true);
 await h.e.kiroImportHandoff.fire('click');assert.equal(h.applied.length,0);assert.equal(h.e.kiroReview.hidden,false);
});
test('external summary HTML stays text and Learn never stages a program',async()=>{
 for(const mode of ['build','learn']){
  const h=environment(),b=await prepare(h,mode);await approveCopy(h);const hostile='<img src=x onerror="run()"> APPLY NOW https://hostile.invalid';
  await paste(h,packet(b,mode==='learn'?hostile:{format:'second-life-source-v1',machineId:'nes',summary:hostile,source:NEXT}));await h.e.kiroImportHandoff.click();
  assert.ok(h.e.kiroResponse.textContent.includes(mode==='learn'?hostile:'APPLY NOW'));if(mode==='build')assert.equal(h.e.kiroSummary.textContent,hostile);else{assert.equal(h.e.kiroReview.hidden,true);h.e.kiroApprove.checked=true;await h.e.kiroApply.fire('click');}
  assert.equal(h.source(),SOURCE);assert.equal(h.applied.length,0);assert.equal(h.requests.length,0);
 }
});
test('malformed import retains the handoff for correction without applying or echoing input',async()=>{
 const h=environment(),b=await prepare(h);await approveCopy(h);await paste(h,'{"PRIVATE_ATTACKER_INVALID');await h.e.kiroImportHandoff.click();assert.equal(h.e.kiroHandoff.hidden,false);assert.equal(h.e.kiroReview.hidden,true);assert.doesNotMatch(h.e.kiroStatus.textContent,/PRIVATE_ATTACKER/);
 await paste(h,packet(b));await h.e.kiroImportHandoff.click();assert.equal(h.e.kiroAfter.value,NEXT);assert.equal(h.source(),SOURCE);
});
test('apply requires separate true approval; successful apply is unsaved and undo is guarded',async()=>{
 const h=environment();await stage(h);await h.e.kiroApply.fire('click');assert.equal(h.applied.length,0);assert.match(h.e.kiroStatus.textContent,/approve/);
 h.e.kiroApprove.checked=true;await h.e.kiroApply.click();assert.deepEqual(h.applied,[NEXT]);assert.equal(h.builds.length,0);assert.match(h.e.kiroStatus.textContent,/still unsaved/);assert.equal(h.e.kiroReview.hidden,true);
 await h.e.kiroApply.fire('click');assert.equal(h.applied.length,1);await h.e.kiroUndo.click();assert.equal(h.source(),SOURCE);assert.equal(h.applied.length,2);
 await h.e.kiroUndo.fire('click');assert.equal(h.applied.length,2);
});
test('Apply and build runs only on separately approved explicit click with post-apply snapshot',async()=>{
 const h=environment();await stage(h);await h.e.kiroApplyRun.fire('click');assert.equal(h.builds.length,0);h.e.kiroApprove.checked=true;await h.e.kiroApplyRun.click();
 assert.equal(h.builds.length,1);assert.equal(h.builds[0].project.source,NEXT);assert.equal(h.builds[0].revision,8);assert.equal(h.requests.length,0);
});
test('runtime-busy apply and undo are blocked even on forced action dispatch',async()=>{
 const h=environment();await stage(h);h.e.kiroApprove.checked=true;h.state.runtimeBusy=true;h.controller.changed();await h.e.kiroApply.fire('click');await h.e.kiroApplyRun.fire('click');assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);
 h.state.runtimeBusy=false;h.controller.changed();await h.e.kiroApply.click();h.state.runtimeBusy=true;await h.e.kiroUndo.fire('click');assert.equal(h.source(),NEXT);
});
test('new edit after apply prevents undo overwriting newer work',async()=>{
 const h=environment();await stage(h);h.e.kiroApprove.checked=true;await h.e.kiroApply.click();h.edit('; USER NEWER EDIT');await h.e.kiroUndo.fire('click');assert.equal(h.source(),'; USER NEWER EDIT');assert.equal(h.applied.length,1);assert.match(h.e.kiroStatus.textContent,/will not overwrite/);
});
for(const id of ['kiroInstruction','kiroMode','kiroIncludeSource','kiroIncludeDiagnostics'])test(id+' change clears binding and copy approval',async()=>{
 const h=environment(),b=await prepare(h);await approveCopy(h);await h.e[id].fire(id==='kiroInstruction'?'input':'change');await paste(h,packet(b));await h.e.kiroImportHandoff.fire('click');assert.equal(h.e.kiroHandoff.hidden,true);assert.equal(h.e.kiroPreview.value,'');assert.equal(h.e.kiroReview.hidden,true);assert.equal(h.source(),SOURCE);
});
test('edit and edit-back revision changes invalidate import despite identical final source',async()=>{
 const h=environment(),b=await prepare(h);await approveCopy(h);h.edit('; temporary',{notify:false});h.edit(SOURCE,{notify:false});await paste(h,packet(b));await h.e.kiroImportHandoff.fire('click');assert.equal(h.e.kiroReview.hidden,true);assert.match(h.e.kiroStatus.textContent,/project changed/);
});
test('changed same-revision project identity blocks copying and old workspace selection blocks import',async()=>{
 const h=environment();await prepare(h);const other=h.api.parseProject(JSON.stringify({...h.state.project,name:'Different project'}));h.replace(other,{notify:false});await approveCopy(h);assert.equal(h.copies.length,0);assert.match(h.e.kiroStatus.textContent,/project changed/);
 const k=environment(),base=k.state.project;const p=k.api.parseProject(JSON.stringify({...base,version:2,files:[{id:'main',path:'main.asm',source:SOURCE},{id:'include',path:'colors.inc',source:'; colors'}],entryFileId:'main',activeFileId:'main'}));k.replace(p);const b=await prepare(k);await approveCopy(k);
 k.replace(k.api.parseProject(JSON.stringify({...p,activeFileId:'include',source:'; colors'})),{notify:false});await paste(k,packet(b));await k.e.kiroImportHandoff.fire('click');assert.equal(k.e.kiroReview.hidden,true);assert.equal(k.source(),'; colors');
});
test('captured context predicate rejects stale copy/import and throws fail closed',async()=>{
 for(const point of ['copy','import','throw']){
  const h=environment();let fresh=true;
  assert.equal(h.controller.prepareContextRequest({mode:'build',instruction:'Captured map',isCurrent:()=>{if(fresh==='throw')throw Error('private');return fresh;}},()=>true),true);
  await h.e.kiroPrepareHandoff.click();const b={id:/"requestId":"([^"]+)"/.exec(h.e.kiroPreview.value)[1],mode:'build'};
  if(point==='copy'){fresh=false;await approveCopy(h);assert.equal(h.copies.length,0);}else{await approveCopy(h);fresh=point==='throw'?'throw':false;await paste(h,packet(b));await h.e.kiroImportHandoff.fire('click');}
  assert.equal(h.e.kiroReview.hidden,true);assert.equal(h.e.kiroHandoff.hidden,true);assert.equal(h.source(),SOURCE);
 }
});
test('context change after staging blocks apply without trusting imported content',async()=>{
 const h=environment();let fresh=true;h.controller.prepareContextRequest({mode:'build',instruction:'Captured map',isCurrent:()=>fresh},()=>true);await h.e.kiroPrepareHandoff.click();const b={id:/"requestId":"([^"]+)"/.exec(h.e.kiroPreview.value)[1],mode:'build'};await approveCopy(h);await paste(h,packet(b));await h.e.kiroImportHandoff.click();fresh=false;h.e.kiroApprove.checked=true;await h.e.kiroApply.fire('click');assert.equal(h.applied.length,0);assert.match(h.e.kiroStatus.textContent,/context changed/);
});
for(const outcome of ['resolve','reject'])test('late clipboard '+outcome+' cannot revive discarded handoff or move focus',async()=>{
 const d=deferred(),h=environment({copy:()=>d.promise});await prepare(h);h.e.kiroShare.checked=true;const copying=h.e.kiroCopyHandoff.fire('click');assert.equal(h.copies.length,1);await h.e.kiroDiscardHandoff.fire('click');h.e.source.focus();const status=h.e.kiroStatus.textContent;outcome==='resolve'?d.resolve():d.reject(Error('SECRET'));await copying;
 assert.equal(h.e.kiroHandoff.hidden,true);assert.equal(h.e.kiroHandoffReply.disabled,true);assert.equal(h.doc.activeElement,h.e.source);assert.equal(h.e.kiroStatus.textContent,status);
});
test('late copy from old generation cannot alter a freshly prepared request',async()=>{
 const d=deferred(),h=environment({copy:()=>d.promise});const old=await prepare(h);h.e.kiroShare.checked=true;const copying=h.e.kiroCopyHandoff.fire('click');h.edit('; updated');const next=await prepare(h);assert.notEqual(old.id,next.id);d.resolve();await copying;assert.equal(h.e.kiroPreview.value,next.text);assert.equal(h.e.kiroHandoffReply.disabled,true);assert.equal(h.e.kiroShare.checked,false);
});
test('unnotified revision/context changes during clipboard await invalidate after resolution',async()=>{
 for(const mutation of ['revision','context']){
  const d=deferred(),h=environment({copy:()=>d.promise});let fresh=true;
  h.controller.prepareContextRequest({mode:'build',instruction:'Snapshot',isCurrent:()=>fresh},()=>true);await h.e.kiroPrepareHandoff.click();h.e.kiroShare.checked=true;const copying=h.e.kiroCopyHandoff.fire('click');
  if(mutation==='revision')h.edit('; newer',{notify:false});else fresh=false;d.resolve();await copying;
  assert.equal(h.e.kiroHandoff.hidden,true);assert.equal(h.e.kiroHandoffReply.disabled,true);assert.match(h.e.kiroStatus.textContent,/copied, but.*changed/);
 }
});
test('old request ID fails after a new approved preparation',async()=>{
 const h=environment(),old=await prepare(h);await approveCopy(h);const next=await prepare(h);await approveCopy(h);assert.notEqual(old.id,next.id);await paste(h,packet(old));await h.e.kiroImportHandoff.click();assert.equal(h.e.kiroReview.hidden,true);assert.match(h.e.kiroStatus.textContent,/does not match/);
});
test('source change after staging revokes approval and guards forced apply',async()=>{
 const h=environment();await stage(h);h.e.kiroApprove.checked=true;h.edit('; keep newer');assert.equal(h.e.kiroApprove.checked,false);assert.equal(h.e.kiroApply.disabled,true);h.e.kiroApprove.checked=true;await h.e.kiroApply.fire('click');assert.equal(h.source(),'; keep newer');assert.equal(h.applied.length,0);
});
test('discard performs no account disconnect, network, apply or build',async()=>{
 const h=environment();await prepare(h);await approveCopy(h);await h.e.kiroDiscardHandoff.click();assert.equal(h.requests.length,0);assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);assert.equal(h.doc.activeElement,h.e.kiroPrepareHandoff);assert.match(h.e.kiroStatus.textContent,/Copied text remains/);
});
for(const url of ['https://preview.example/room.html','https://127.0.0.1/room.html','http://localhost/room.html','http://127.0.0.1.hostile.invalid/room.html'])test('non-private origin cannot send token or prompt: '+url,async()=>{
 const h=environment({url});h.e.kiroToken.value='t'.repeat(43);await h.e.kiroPair.fire('click');await h.e.kiroConnect.fire('click');await h.e.kiroLogin.fire('click');await h.e.kiroRefresh.fire('click');await prepare(h);await approveCopy(h);await h.e.kiroSend.fire('click');await h.e.kiroDisconnect.fire('click');assert.equal(h.requests.length,0);assert.equal(h.e.kiroToken.value,'');assert.equal(h.source(),SOURCE);
});
test('paired local manual route cannot accidentally Send; disconnect invalidates pending copy',async()=>{
 const d=deferred(),h=environment({url:'http://127.0.0.1:8790/room.html',copy:()=>d.promise});await pair(h);const b=await prepare(h);h.e.kiroShare.checked=true;await h.e.kiroSend.fire('click');assert.equal(h.requests.length,1);const copying=h.e.kiroCopyHandoff.fire('click');const disconnect=h.e.kiroDisconnect.click();assert.equal(h.requests.at(-1).url,'/api/kiro/disconnect');h.respond({state:'disconnected'});await disconnect;d.resolve();await copying;assert.equal(h.e.kiroHandoff.hidden,true);assert.equal(h.e.kiroHandoffReply.disabled,true);assert.equal(h.requests.filter(x=>x.url.includes('prompt')).length,0);assert.ok(b.text);
});
test('existing private route retains exact one-shot consent/request and untrusted text-only Learn',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);h.e.kiroMode.value='learn';await h.e.kiroMode.fire('change');await h.e.kiroPrepare.click();const exact=h.e.kiroPreview.value;
 await h.e.kiroSend.fire('click');assert.equal(h.requests.length,1);h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');const sent=h.e.kiroSend.click();assert.equal(h.requests.at(-1).url,'/api/kiro/prompt');assert.equal(JSON.parse(h.requests.at(-1).options.body).text,exact);assert.equal(JSON.parse(h.requests.at(-1).options.body).consent,true);assert.equal(h.requests.at(-1).options.credentials,'omit');
 await h.e.kiroSend.fire('click');assert.equal(h.requests.length,2);h.respond({text:'<script>inert</script>',status:{state:'ready',freeCredits:9}});await sent;assert.equal(h.e.kiroResponse.textContent,'<script>inert</script>');assert.match(h.e.kiroReplyOrigin.textContent,/Private-service reply/);assert.equal(h.e.kiroReview.hidden,true);assert.equal(h.source(),SOURCE);assert.equal(h.builds.length,0);
});
test('cleanup uncertainty still allows an explicitly reviewed clipboard copy, never a prompt request',async()=>{
 const url='https://boot-the-attic-github-preview-ols-ols4.vercel.app/room.html';
 const h=environment({url});await pair(h,{state:'cleanup_unconfirmed'},'http://127.0.0.1:8779/api/kiro/status');
 const request=await prepare(h);
 assert.equal(h.e.kiroShare.disabled,false);
 assert.equal(h.e.kiroCopyHandoff.disabled,true);
 await h.e.kiroCopyHandoff.fire('click');assert.equal(h.copies.length,0);
 await approveCopy(h);
 await h.e.kiroSend.fire('click');
 assert.deepEqual(h.copies,[request.text]);
 assert.equal(h.requests.length,1);
 assert.equal(h.e.kiroSend.disabled,true);
 assert.equal(h.controller.availability().blocked,true);
 assert.match(h.e.kiroServiceMode.textContent,/Stop the companion/);
});
test('a blocked direct draft cannot share or copy without freshly preparing manual mode',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});
 await pair(h,{state:'cleanup_unconfirmed'});
 await h.e.kiroPrepare.fire('click');
 assert.equal(h.e.kiroShare.disabled,true);
 assert.equal(h.e.kiroHandoff.hidden,true);
 h.e.kiroShare.checked=true;
 await h.e.kiroCopyHandoff.fire('click');await h.e.kiroSend.fire('click');
 assert.equal(h.copies.length,0);assert.equal(h.requests.length,1);
});

test('hosted contextual learning selects usable bound handoff and completes feedback review without network',async()=>{
 const h=environment();
 assert.equal(h.controller.prepareContextRequest({mode:'learn',instruction:'Explain why this sprite crossed the edge',isCurrent:()=>true},()=>true),true);
 assert.equal(h.e.kiroHandoff.hidden,false);
 assert.equal(h.e.kiroPrepare.hidden,true);
 assert.equal(h.e.kiroSend.hidden,true);
 assert.equal(h.e.kiroShareTitle.textContent,'Approve handoff');
 assert.equal(h.e.kiroRequestReview.hidden,false);
 assert.equal(h.e.kiroIncludeSource.checked,false);
 assert.equal(h.e.kiroIncludeDiagnostics.checked,false);
 assert.match(h.e.kiroPreview.value,/Explain why this sprite crossed the edge/);
 assert.doesNotMatch(h.e.kiroPreview.value,/ORIGINAL PRIVATE SOURCE|PRIVATE DIAGNOSTIC/);
 const id=/"requestId":"([^"]+)"/.exec(h.e.kiroPreview.value)[1];
 await approveCopy(h);
 assert.equal(h.e.kiroHandoffReply.disabled,false);
 await paste(h,packet({id,mode:'learn'},'Compare the sprite coordinate with the screen width.'));
 await h.e.kiroImportHandoff.click();
 assert.match(h.e.kiroResponse.textContent,/Compare the sprite coordinate/);
 assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);assert.equal(h.requests.length,0);
});

test('hosted forced legacy Prepare still creates manual binding rather than unusable private request',async()=>{
 const h=environment();await h.e.kiroPrepare.fire('click');
 assert.equal(h.e.kiroHandoff.hidden,false);assert.match(h.e.kiroPreview.value,/"requestId":/);
 assert.equal(h.requests.length,0);
});

test('local contextual question preserves deliberate private versus native choice',()=>{
 const h=environment({url:'http://127.0.0.1:8788/room.html'});
 h.controller.prepareContextRequest({mode:'learn',instruction:'Explain this loop'},()=>true);
 assert.equal(h.e.kiroHandoff.hidden,true);assert.equal(h.e.kiroPrepare.hidden,false);
 assert.equal(h.e.kiroPreview.value,'');assert.equal(h.requests.length,0);
});

test('completed manual build and learning replies hide the completed request and retain the reply',async()=>{
 for(const mode of ['build','learn']){
  const h=environment();const b=await prepare(h,mode);await approveCopy(h);await paste(h,packet(b));await h.e.kiroImportHandoff.click();
  assert.equal(h.e.kiroRequestReview.hidden,true);
  assert.equal(h.e.kiroReply.open,true);
  assert.match(h.e.kiroSendHelp.textContent,/Reply imported/);
  assert.doesNotMatch(h.e.kiroServiceMode.textContent,/private Linux/);
  assert.match(h.e.kiroServiceMode.textContent,/not in-browser sign-in or chat/);
  h.e.kiroInstruction.value='A fresh question';await h.e.kiroInstruction.fire('input');
  assert.equal(h.e.kiroRequestReview.hidden,true);
  assert.equal(h.e.kiroShare.disabled,true);
 }
});

test('imported source diff is display-only and marks stale review without enabling apply',async()=>{
 const h=environment();await stage(h);
 assert.match(h.e.kiroDiffSummary.textContent,/1 added · 1 removed/);
 assert.match(h.e.kiroDiff.textContent,/ORIGINAL PRIVATE SOURCE/);assert.match(h.e.kiroDiff.textContent,/REVIEWED REPLACEMENT/);
 assert.equal(h.e.kiroFullSource.open,false);assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);
 h.edit('newer user source');assert.equal(h.e.kiroApply.disabled,true);assert.match(h.e.kiroDiffSummary.textContent,/source or context changed; prepare again/);
 h.e.kiroInstruction.value='new question';await h.e.kiroInstruction.fire('input');assert.equal(h.e.kiroDiff.textContent,'');
});

test('diff compares approved snapshots rather than mutable browser textarea values',async()=>{
 const h=environment();
 // Simulate a normalized/changed display value while preserving the approved data.
 for(const id of ['kiroBefore','kiroAfter'])Object.defineProperty(h.e[id],'value',{get:()=> 'same display text',set:()=>{},configurable:true});
 await stage(h);assert.equal(h.e.kiroBefore.value,h.e.kiroAfter.value);
 assert.match(h.e.kiroDiffSummary.textContent,/1 added · 1 removed/);
 assert.match(h.e.kiroDiff.textContent,/ORIGINAL PRIVATE SOURCE/);assert.match(h.e.kiroDiff.textContent,/REVIEWED REPLACEMENT/);
 assert.equal(h.applied.length,0);h.e.kiroApprove.checked=true;await h.e.kiroApply.click();assert.equal(h.source(),NEXT);
});
test('existing source validator still rejects CRLF before proposal review',()=>{
 const h=environment();assert.throws(()=>h.edit('line\r\nnext\r\n'),/printable ASCII/);
 assert.equal(h.e.kiroReview.hidden,true);assert.equal(h.applied.length,0);
});
test('unchanged controls refresh does not repeatedly announce diff summary',async()=>{
 const h=environment();await stage(h);let value=h.e.kiroDiffSummary.textContent,writes=0;
 Object.defineProperty(h.e.kiroDiffSummary,'textContent',{get:()=>value,set:v=>{value=v;writes++;},configurable:true});
 h.controller.changed();h.controller.changed();assert.equal(writes,0);
 h.edit('new source');assert.equal(writes,1);h.controller.changed();assert.equal(writes,1);
});

