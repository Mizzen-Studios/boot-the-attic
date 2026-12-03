'use strict';
// Chat-surface checks for the Kiro panel: real conversation turns, honest pending/error/empty
// states, text-only rendering, starters and lesson drafts that never share or send.
// Uses the actual controller and pure modules with a minimal DOM double. No browser, Kiro
// account, model, network, clipboard or compiler is exercised.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8');
const strip=s=>s.replace(/^import .*;\n/gm,'').replace(/^export default .*;\n/gm,'').replace(/^export /gm,'');
const SOURCE='; ORIGINAL PRIVATE SOURCE';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function environment({url='https://preview.example/room.html',lesson=null,withLessonDraft=true}={}) {
 const elements=new Map(),doc={location:new URL(url),activeElement:null};
 class Element {
  constructor(id){this.id=id;this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.textContent='';this.open=false;this.className='';this.children=[];this.scrollTop=0;this.handlers=new Map();this.attrs=new Map();this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x)};}
  setAttribute(k,v){this.attrs.set(k,String(v));} removeAttribute(k){this.attrs.delete(k);}
  getAttribute(k){return this.attrs.get(k)??null;}
  addEventListener(type,fn){const list=this.handlers.get(type)||[];list.push(fn);this.handlers.set(type,list);}
  async fire(type,extra={}){for(const fn of this.handlers.get(type)||[])await fn({type,target:this,preventDefault(){},...extra});}
  click(){return this.disabled?Promise.resolve():this.fire('click');}
  focus(){doc.activeElement=this;} select(){this.selected=true;}
  append(...nodes){for(const n of nodes)n.parent=this;this.appends=(this.appends||0)+nodes.length;this.children.push(...nodes);}
  replaceChildren(...nodes){this.replaces=(this.replaces||0)+1;for(const n of nodes)n.parent=this;this.children=[...nodes];}
  remove(){const p=this.parent;if(p){p.removed=(p.removed||0)+1;p.children=p.children.filter(c=>c!==this);}}
  set innerHTML(value){throw Error('Unsafe HTML sink used: '+this.id);}
 }
 doc.createElement=()=>new Element('');
 for(const m of read('room.html').matchAll(/\bid="([^"]+)"/g))if(!elements.has(m[1]))elements.set(m[1],new Element(m[1]));
 doc.getElementById=id=>{assert.ok(elements.has(id),'Actual markup contains '+id);return elements.get(id);};
 const e=Object.fromEntries(elements),requests=[],copies=[],applied=[],builds=[];let idCounter=0;
 const sandbox={TextEncoder,document:doc,fetch(){throw Error('Uninjected fetch');},crypto:{randomUUID(){throw Error('Uninjected random ID');}},setTimeout(){throw Error('Unexpected sign-in timer');},clearTimeout(){}};
 for(const key of ['localStorage','sessionStorage'])Object.defineProperty(sandbox,key,{get(){throw Error('Storage access prohibited');}});
 const api=vm.runInNewContext(`(()=>{
 const P=(()=>{${strip(read('project-state.js'))};return {createProject,parseProject,serializeProject,replaceActiveSource};})();
 const Q=(()=>{const {parseProject,serializeProject,replaceActiveSource}=P;${strip(read('kiro-proposals.mjs'))};return {prepareKiroRequest,requestIsCurrent,parseKiroProposal,approvedProposalSource};})();
 const H=(()=>{const {parseKiroProposal}=Q;${strip(read('kiro-handoff.mjs'))};return {createKiroHandoff,parseKiroHandoffReply};})();
 const C=(()=>{${strip(read('source-line-diff.mjs'))};const {prepareKiroRequest,requestIsCurrent,parseKiroProposal,approvedProposalSource}=Q;const {createKiroHandoff,parseKiroHandoffReply}=H;${strip(read('kiro-transport.mjs'))}\n${strip(read('kiro-workbench.js'))};return {createKiroWorkbench};})();
 return {...P,...C};})()`,sandbox);
 const state={project:api.createProject('nes',SOURCE),revision:7,runtimeBusy:false,diagnostics:'PRIVATE DIAGNOSTIC',contextPath:'main.asm',entryPath:'main.asm'};
 e.kiroMode.value='build';e.kiroInstruction.value='';e.kiroPanel.hidden=true;e.kiroReview.hidden=true;
 const lessonState={ready:lesson!==false};
 const controller=api.createKiroWorkbench({document:doc,snapshot:()=>({...state}),applySource:s=>{applied.push(s);},build:async s=>{builds.push(s);},releaseKeyboard(){},onOpen(){},restoreEditorFocus(){},
  ...(withLessonDraft?{lessonDraft:()=>lessonState.ready?controller.prepareLearningQuestion('Help me learn. I am on step 2 of lesson "Move right". Give a hint only.',()=>true):false}:{}),
  randomId:()=>`chat-request-${String(++idCounter).padStart(4,'0')}`,copyText:async text=>{copies.push(text);},
  fetch:(url,options)=>{const d=deferred();requests.push({url,options,...d});return d.promise;}});
 const vmTurns=controller.turns;controller.turns=()=>[...vmTurns()].map(t=>({...t})); // same-realm copies for strict deep equality
 return {e,doc,state,controller,api,requests,copies,applied,builds,lessonState,
  respond(data,{ok=true}={}){requests.at(-1).resolve({ok,headers:{get:()=> 'application/json'},json:async()=>data});}};
}
const textOf=node=>(node.textContent||'')+node.children.map(textOf).join('');
async function prepareManual(h,instruction,mode='learn'){
 h.e.kiroMode.value=mode;await h.e.kiroMode.fire('change');h.e.kiroInstruction.value=instruction;await h.e.kiroInstruction.fire('input');
 await h.e.kiroPrepareHandoff.click();
 return {id:/"requestId":"([^"]+)"/.exec(h.e.kiroPreview.value)[1],mode};
}
async function approveCopy(h){h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');await h.e.kiroCopyHandoff.click();}
const packet=(b,reply)=>JSON.stringify({format:'second-life-kiro-handoff-v1',requestId:b.id,mode:b.mode,reply});
async function paste(h,text){h.e.kiroHandoffReply.value=text;await h.e.kiroHandoffReply.fire('input');}
async function pair(h){h.e.kiroToken.value='t'.repeat(43);const task=h.e.kiroPair.click();h.respond({state:'ready',freeCredits:10});await task;}

test('markup is a chat: header, scrolling conversation, status strip, then the composer last',()=>{
 const html=read('room.html'),panel=html.slice(html.indexOf('<section id="kiroPanel"'),html.indexOf('<section id="ideCommands"'));
 for(const id of ['kiroConversation','kiroTurns','kiroEmpty','kiroPending','kiroStarters','kiroLessonDraft','kiroInstruction','kiroMode','kiroContextToggle','kiroIncludeSource','kiroIncludeDiagnostics','kiroRequestReview','kiroReview','kiroStatus','kiroAccountSetup','kiroCapability'])assert.equal([...html.matchAll(new RegExp(`id="${id}"`,'g'))].length,1,id);
 const at=s=>panel.indexOf(s);
 assert.ok(at('id="kiroCapability"')<at('id="kiroConversation"'));
 assert.ok(at('id="kiroConversation"')<at('id="kiroTurns"'));
 assert.ok(at('id="kiroRequestReview"')<at('id="kiroReview"'));
 assert.ok(at('id="kiroReview"')<at('id="kiroStatus"'));
 assert.ok(at('id="kiroStatus"')<at('aria-label="Ask Kiro"'));
 assert.ok(at('aria-label="Ask Kiro"')<at('id="kiroInstruction"'));
 assert.ok(at('id="kiroInstruction"')<at('id="kiroPrepareHandoff"'));
 assert.match(panel,/id="kiroTurns"[^>]*role="log"/);
 assert.match(panel,/id="kiroConversation"[^>]*tabindex="0"/);
 assert.match(panel,/<label class="[^"]*" for="kiroInstruction">/);
 assert.match(panel,/id="kiroPending"[^>]*hidden/);
 assert.doesNotMatch(read('kiro-workbench.js'),/\.innerHTML\s*=|insertAdjacentHTML|outerHTML/);
 const css=read('kiro-workbench.css');
 assert.match(css,/\.kiro-chat \.kiro-composer\{[^}]*position:sticky;bottom:0/);
 assert.match(css,/\.kiro-conversation\{[^}]*overflow:auto/);
 assert.match(css,/@media\(forced-colors:active\)\{#kiroPanel \.kiro-turn/);
});

test('unauthenticated hosted page: manual handoff state, empty conversation and no network',async()=>{
 const h=environment();
 assert.equal(h.e.kiroCapability.textContent,'Manual handoff · not connected');
 assert.equal(h.e.kiroEmpty.hidden,false);assert.match(h.e.kiroEmptyText.textContent,/Manual handoff.*Nothing is sent from this page/);
 assert.equal(h.e.kiroPending.hidden,true);assert.equal(h.e.kiroPrepare.hidden,true);assert.equal(h.e.kiroSend.hidden,true);
 assert.deepEqual(h.controller.turns(),[]);
 const b=await prepareManual(h,'Why does my sprite wrap?');
 assert.equal(h.e.kiroEmpty.hidden,true);assert.deepEqual(h.controller.turns(),[],'a prepared request is not a conversation turn until copied');
 await approveCopy(h);
 const [asked]=h.controller.turns();
 assert.equal(asked.role,'user');assert.equal(asked.text,'Why does my sprite wrap?');assert.match(asked.label,/copied to your own Kiro, not sent/);assert.match(asked.label,/No source or diagnostics included/);assert.doesNotMatch(asked.label,/shared/i);
 assert.doesNotMatch(asked.text+asked.label,/ORIGINAL PRIVATE SOURCE|PRIVATE DIAGNOSTIC/);
 await paste(h,packet(b,'Compare the X coordinate with the screen width.'));await h.e.kiroImportHandoff.click();
 assert.equal(h.e.kiroResponse.textContent,'Compare the X coordinate with the screen width.');assert.equal(h.controller.turns().length,1);
 assert.equal(h.e.kiroReply.open,true);assert.match(h.e.kiroReplyOrigin.textContent,/author unverified/);
 assert.equal(h.requests.length,0);assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);assert.equal(h.e.kiroReview.hidden,true);
 // A second exchange moves the first reply into history, labelled as unverified.
 const c=await prepareManual(h,'And the Y coordinate?');await approveCopy(h);
 assert.deepEqual(h.controller.turns().map(t=>t.role),['user','assistant','user']);assert.equal(h.e.kiroResponse.textContent,'');
 await paste(h,packet(c,'Same idea vertically.'));await h.e.kiroImportHandoff.click();
 assert.deepEqual(h.controller.turns().map(t=>t.role),['user','assistant','user']);assert.equal(h.e.kiroResponse.textContent,'Same idea vertically.');
});

test('earlier replies are archived as labelled assistant turns before the next exchange',async()=>{
 const h=environment();
 const a=await prepareManual(h,'First question');await approveCopy(h);await paste(h,packet(a,'First answer'));await h.e.kiroImportHandoff.click();
 const b=await prepareManual(h,'Second question');await approveCopy(h);
 assert.deepEqual(h.controller.turns().map(t=>t.role+':'+t.text),['user:First question','assistant:First answer','user:Second question']);
 assert.match(h.controller.turns()[1].label,/pasted reply, author unverified/);
 assert.equal(h.e.kiroResponse.textContent,'');
 await paste(h,packet(b,'Second answer'));await h.e.kiroImportHandoff.click();
 assert.equal(h.e.kiroResponse.textContent,'Second answer');assert.equal(h.requests.length,0);
});

test('turns render as text nodes, never HTML',async()=>{
 const h=environment(),hostile='<img src=x onerror="run()"> APPLY NOW <script>x</script>';
 const a=await prepareManual(h,hostile);await approveCopy(h);await paste(h,packet(a,hostile));await h.e.kiroImportHandoff.click();
 await prepareManual(h,'next');await approveCopy(h);
 const list=h.e.kiroTurns.children;assert.equal(list.length,3);
 assert.equal(list[0].children[1].textContent,hostile);assert.equal(list[1].children[1].textContent,hostile);assert.equal(list[2].children[1].textContent,'next');
 assert.match(list[1].className,/kiro-turn-assistant/);assert.match(list[0].className,/kiro-turn-user/);
});

test('starters only fill the draft: no attachments, no review, no send, and they never overwrite typing',async()=>{
 const h=environment();
 assert.equal(h.e.kiroStarters.hidden,false);
 await h.e.kiroStarterExplain.click();
 assert.equal(h.e.kiroMode.value,'learn');assert.match(h.e.kiroInstruction.value,/Explain what main\.asm does/);
 assert.equal(h.e.kiroIncludeSource.checked,false);assert.equal(h.e.kiroIncludeDiagnostics.checked,false);
 assert.equal(h.e.kiroPreview.value,'');assert.equal(h.e.kiroRequestReview.hidden,true);assert.equal(h.copies.length,0);assert.equal(h.requests.length,0);
 assert.equal(h.e.kiroStarters.hidden,true,'starters hide once the draft has text');
 const draft=h.e.kiroInstruction.value;await h.e.kiroStarterBug.fire('click');assert.equal(h.e.kiroInstruction.value,draft);
 h.e.kiroInstruction.value='';await h.e.kiroInstruction.fire('input');assert.equal(h.e.kiroStarters.hidden,false);
 await h.e.kiroStarterError.click();assert.equal(h.e.kiroMode.value,'learn');assert.equal(h.e.kiroIncludeDiagnostics.checked,false);assert.match(h.e.kiroStatus.textContent,/tick Build diagnostics/);
 h.e.kiroInstruction.value='';await h.e.kiroInstruction.fire('input');
 await h.e.kiroStarterChange.click();assert.equal(h.e.kiroMode.value,'build');assert.match(h.e.kiroInstruction.value,/Propose a small change to main\.asm/);
 assert.equal(h.e.kiroIncludeSource.checked,false);assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);
});

test('lesson draft on a hosted page takes the current lesson step into a bound manual handoff without sharing source',async()=>{
 const h=environment();
 assert.equal(h.e.kiroLessonDraft.hidden,false);
 await h.e.kiroLessonDraft.click();
 assert.equal(h.e.kiroMode.value,'learn');assert.match(h.e.kiroInstruction.value,/step 2 of lesson "Move right"/);
 assert.equal(h.e.kiroPanel.hidden,false);
 assert.equal(h.e.kiroIncludeSource.checked,false);assert.equal(h.e.kiroIncludeDiagnostics.checked,false);
 assert.equal(h.e.kiroRequestReview.hidden,false);assert.equal(h.e.kiroHandoff.hidden,false);
 assert.match(h.e.kiroPreview.value,/step 2 of lesson/);assert.doesNotMatch(h.e.kiroPreview.value,/ORIGINAL PRIVATE SOURCE|PRIVATE DIAGNOSTIC/);
 assert.equal(h.e.kiroShare.checked,false);assert.equal(h.e.kiroCopyHandoff.disabled,true);
 assert.equal(h.copies.length,0);assert.equal(h.requests.length,0);assert.equal(h.controller.turns().length,0);
 await approveCopy(h);
 assert.equal(h.copies.length,1);assert.equal(h.controller.turns().length,1);assert.equal(h.requests.length,0);
});

test('lesson draft with no lesson step, or without a lesson hook, drafts nothing and says so',async()=>{
 const none=environment({lesson:false});await none.e.kiroLessonDraft.click();
 assert.equal(none.e.kiroInstruction.value,'');assert.equal(none.e.kiroPreview.value,'');assert.match(none.e.kiroStatus.textContent,/No lesson question was drafted/);assert.equal(none.requests.length,0);
 const bare=environment({withLessonDraft:false});assert.equal(bare.e.kiroLessonDraft.hidden,true);await bare.e.kiroLessonDraft.fire('click');assert.equal(bare.e.kiroInstruction.value,'');
});

test('lesson draft does not replace typed text when the learner declines',async()=>{
 const h=environment();h.e.kiroInstruction.value='my own half-written question';await h.e.kiroInstruction.fire('input');
 // The hook is wired with an always-yes confirm above, so drive the real guard directly.
 assert.equal(h.controller.prepareContextRequest({mode:'learn',instruction:'lesson text'},()=>false),false);
 assert.equal(h.e.kiroInstruction.value,'my own half-written question');
});

test('private send shows pending, records one request turn and a reply, and keeps source untouched',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);
 assert.equal(h.e.kiroCapability.textContent,'Local companion · account connected');
 h.e.kiroMode.value='learn';await h.e.kiroMode.fire('change');h.e.kiroInstruction.value='Explain this loop';await h.e.kiroInstruction.fire('input');
 await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const sent=h.e.kiroSend.click();
 assert.equal(h.e.kiroPending.hidden,false);assert.equal(h.e.kiroEmpty.hidden,true);assert.equal(h.e.kiroStop.hidden,false);
 assert.equal(h.requests.at(-1).url,'/api/kiro/prompt');
 assert.deepEqual(h.controller.turns().map(t=>t.role),['user']);assert.match(h.controller.turns()[0].label,/submitted to local companion/);assert.doesNotMatch(h.controller.turns()[0].label,/sent once|shared/i);
 h.respond({text:'<b>Check the loop counter.</b>',status:{state:'ready',freeCredits:9}});await sent;
 assert.equal(h.e.kiroPending.hidden,true);assert.equal(h.e.kiroResponse.textContent,'<b>Check the loop counter.</b>');assert.match(h.e.kiroReplyOrigin.textContent,/Private-service reply/);
 assert.equal(h.requests.filter(r=>r.url==='/api/kiro/prompt').length,1);assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);
 // Next request archives the reply before it is replaced.
 h.e.kiroInstruction.value='Thanks, and the counter?';await h.e.kiroInstruction.fire('input');await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const again=h.e.kiroSend.click();
 assert.deepEqual(h.controller.turns().map(t=>t.role),['user','assistant','user']);assert.match(h.controller.turns()[1].label,/private service/);assert.equal(h.e.kiroResponse.textContent,'');
 h.respond({text:'Counter explained.',status:{state:'ready'}});await again;
 assert.equal(h.state.project.source,SOURCE);
});

test('a failed private request becomes an error turn with no retry',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);
 h.e.kiroInstruction.value='Question';await h.e.kiroInstruction.fire('input');await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const sent=h.e.kiroSend.click();h.respond({error:'no_credits',message:'Verified free credits are unavailable.'},{ok:false});await sent;
 const turns=h.controller.turns();assert.deepEqual(turns.map(t=>t.role),['user','error']);
 assert.match(turns[1].text,/Verified free credits are unavailable\..*No automatic retry/);assert.equal(turns[1].label,'Request failed');
 assert.equal(h.e.kiroPending.hidden,true);assert.equal(h.requests.filter(r=>r.url==='/api/kiro/prompt').length,1);
 assert.equal(h.e.kiroSend.disabled,true);assert.notEqual(h.e.kiroCapability.textContent,'Local companion · account connected');
});

test('Stop request leaves a cancelled turn and discards a late reply',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);
 h.e.kiroInstruction.value='Question';await h.e.kiroInstruction.fire('input');await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const sent=h.e.kiroSend.click(),prompt=h.requests.at(-1);
 const stopping=h.e.kiroStop.click();assert.equal(h.requests.at(-1).url,'/api/kiro/disconnect');h.respond({state:'disconnected'});await stopping;
 prompt.resolve({ok:true,headers:{get:()=> 'application/json'},json:async()=>({text:'LATE REPLY',status:{state:'ready'}})});await sent;
 assert.deepEqual(h.controller.turns().map(t=>t.role),['user','error']);assert.equal(h.controller.turns()[1].label,'Cancelled');
 assert.equal(h.e.kiroResponse.textContent,'');assert.equal(h.e.kiroPending.hidden,true);
 assert.ok(!h.controller.turns().some(t=>t.text.includes('LATE REPLY')));
});

test('unpairing clears the conversation',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);
 const a=await prepareManual(h,'Question');await approveCopy(h);assert.equal(h.controller.turns().length,1);
 const forgetting=h.e.kiroForget.click();h.respond({state:'disconnected'});await forgetting;
 assert.deepEqual(h.controller.turns(),[]);assert.equal(h.e.kiroInstruction.value,'');assert.equal(h.e.kiroEmpty.hidden,false);assert.ok(a.id);
});

test('turn history is bounded',async()=>{
 const h=environment();
 for(let i=0;i<45;i++){await prepareManual(h,'Question '+i);await approveCopy(h);}
 const turns=h.controller.turns();assert.equal(turns.length,40);assert.equal(turns.at(-1).text,'Question 44');
 // The rendered log is bounded the same way, by removing the oldest rows rather than rebuilding.
 assert.equal(h.e.kiroTurns.children.length,40);assert.equal(h.e.kiroTurns.removed,5);
 assert.equal(h.e.kiroTurns.children[0].children[1].textContent,'Question 5');assert.equal(h.e.kiroTurns.replaces,undefined);
});

test('the accessible log appends only new rows and never rebuilds earlier ones',async()=>{
 const h=environment();
 const a=await prepareManual(h,'First');await approveCopy(h);
 const firstRow=h.e.kiroTurns.children[0];
 await paste(h,packet(a,'First answer'));await h.e.kiroImportHandoff.click();
 assert.equal(h.e.kiroTurns.children.length,1,'a pending latest reply lives outside the log');
 const b=await prepareManual(h,'Second');await approveCopy(h);
 assert.equal(h.e.kiroTurns.children.length,3);assert.equal(h.e.kiroTurns.children[0],firstRow,'old row is the same node, not re-created');
 assert.equal(h.e.kiroTurns.appends,3);assert.equal(h.e.kiroTurns.replaces,undefined);
 await paste(h,packet(b,'Second answer'));await h.e.kiroImportHandoff.click();
 assert.equal(h.e.kiroTurns.appends,3,'importing a reply adds no rows');
 const html=read('room.html');assert.match(html,/id="kiroTurns"[^>]*aria-relevant="additions"/);
});

test('manual copy archives the prior reply before adding the next user turn, in order',async()=>{
 const h=environment();
 const a=await prepareManual(h,'Q1');await approveCopy(h);await paste(h,packet(a,'A1'));await h.e.kiroImportHandoff.click();
 assert.equal(h.e.kiroResponse.textContent,'A1');
 await prepareManual(h,'Q2');
 assert.equal(h.e.kiroResponse.textContent,'A1','preparing alone does not move the reply');
 await approveCopy(h);
 assert.deepEqual(h.controller.turns().map(t=>t.role+':'+t.text),['user:Q1','assistant:A1','user:Q2']);
 assert.deepEqual(h.e.kiroTurns.children.map(n=>n.children[1].textContent),['Q1','A1','Q2']);
 assert.equal(h.e.kiroResponse.textContent,'');
});

test('manual import keeps the prompt in its user turn and leaves a blank draft without invalidating the reply',async()=>{
 const h=environment();
 const b=await prepareManual(h,'Change the colour','build');
 assert.equal(h.e.kiroInstruction.value,'Change the colour','the draft stays until a reply is accepted');
 await approveCopy(h);assert.equal(h.e.kiroInstruction.value,'Change the colour');
 const next='; REVIEWED REPLACEMENT';
 await paste(h,JSON.stringify({format:'second-life-kiro-handoff-v1',requestId:b.id,mode:'build',reply:{format:'second-life-source-v1',machineId:'nes',summary:'Swaps the palette byte.',source:next}}));
 await h.e.kiroImportHandoff.click();
 assert.equal(h.e.kiroInstruction.value,'');assert.equal(h.e.kiroStarters.hidden,true,'starters stay out of the compact composer after a turn');
 assert.equal(h.controller.turns()[0].text,'Change the colour');
 // Clearing the draft did not invalidate the staged proposal or its approval gate.
 assert.equal(h.e.kiroReview.hidden,false);assert.equal(h.e.kiroAfter.value,next);
 await h.e.kiroApply.click();assert.equal(h.applied.length,0,'apply still needs its own approval');
 h.e.kiroApprove.checked=true;await h.e.kiroApply.click();assert.deepEqual(h.applied,[next]);
});

test('manual import does not discard text typed after the copy',async()=>{
 const h=environment();const b=await prepareManual(h,'Original question');await approveCopy(h);
 h.e.kiroInstruction.value='Something I typed since';
 await paste(h,packet(b,'Answer'));await h.e.kiroImportHandoff.click();
 assert.equal(h.e.kiroInstruction.value,'Something I typed since');
});

test('Build reply shows its human summary as plain text while raw output, staged source and approval stay intact',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);
 const hostile='<img src=x onerror="run()"> Makes the sprite red.',next='; PRIVATE REPLACEMENT',raw=JSON.stringify({format:'second-life-source-v1',machineId:'nes',summary:hostile,source:next});
 h.e.kiroInstruction.value='Make it red';await h.e.kiroInstruction.fire('input');await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const sent=h.e.kiroSend.click();
 assert.equal(h.e.kiroInstruction.value,'Make it red','the draft stays while the request is pending');assert.equal(h.e.kiroReplySummaryTurn.hidden,true);
 h.respond({text:raw,status:{state:'ready',freeCredits:9}});await sent;
 assert.equal(h.e.kiroReplySummaryTurn.hidden,false);assert.equal(h.e.kiroReplySummary.textContent,hostile);
 assert.equal(h.e.kiroResponse.textContent,raw,'exact raw output stays in the existing disclosure');assert.equal(h.e.kiroReply.open,true);
 assert.equal(h.e.kiroSummary.textContent,hostile);assert.equal(h.e.kiroReview.hidden,false);assert.equal(h.e.kiroAfter.value,next);
 assert.equal(h.e.kiroInstruction.value,'');assert.equal(h.controller.turns()[0].text,'Make it red');
 assert.equal(h.applied.length,0);assert.equal(h.builds.length,0);
 await h.e.kiroApply.click();assert.equal(h.applied.length,0,'apply still needs its own approval');
 h.e.kiroApprove.checked=true;await h.e.kiroApply.click();assert.deepEqual(h.applied,[next]);
 // The next exchange archives the human summary, not the raw JSON.
 h.e.kiroInstruction.value='Now blue';await h.e.kiroInstruction.fire('input');await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const again=h.e.kiroSend.click();
 const archived=h.controller.turns()[1];assert.equal(archived.role,'assistant');assert.equal(archived.text,hostile);assert.match(archived.label,/summary, source not applied/);
 assert.equal(h.e.kiroReplySummaryTurn.hidden,true);assert.equal(h.e.kiroReplySummary.textContent,'');
 h.respond({text:'not json',status:{state:'ready'}});await again;
 assert.equal(h.e.kiroReplySummaryTurn.hidden,true,'an unparseable reply has no summary row');assert.equal(h.e.kiroResponse.textContent,'not json');
});

test('Learn replies stay plain text with no summary row and still clear the draft',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);
 h.e.kiroMode.value='learn';await h.e.kiroMode.fire('change');h.e.kiroInstruction.value='Why?';await h.e.kiroInstruction.fire('input');await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const sent=h.e.kiroSend.click();h.respond({text:'<b>Because.</b>',status:{state:'ready'}});await sent;
 assert.equal(h.e.kiroReplySummaryTurn.hidden,true);assert.equal(h.e.kiroResponse.textContent,'<b>Because.</b>');assert.equal(h.e.kiroReview.hidden,true);
 assert.equal(h.e.kiroInstruction.value,'');
});

test('a failed private request keeps the draft so the user can retry deliberately',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);
 h.e.kiroInstruction.value='Keep me';await h.e.kiroInstruction.fire('input');await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const sent=h.e.kiroSend.click();h.respond({error:'no_credits',message:'No credits.'},{ok:false});await sent;
 assert.equal(h.e.kiroInstruction.value,'Keep me');
});

test('request labels never claim delivery before the companion accepts, and say Included not Shared',async()=>{
 const h=environment({url:'http://127.0.0.1/room.html'});await pair(h);
 h.e.kiroIncludeSource.checked=true;await h.e.kiroIncludeSource.fire('change');
 h.e.kiroInstruction.value='Q';await h.e.kiroInstruction.fire('input');await h.e.kiroPrepare.click();h.e.kiroShare.checked=true;await h.e.kiroShare.fire('change');
 const sent=h.e.kiroSend.click();
 const label=h.controller.turns()[0].label;
 assert.match(label,/submitted to local companion/);assert.match(label,/Included: current source file/);assert.doesNotMatch(label,/sent once|shared/i);
 assert.doesNotMatch(read('kiro-workbench.js'),/sent once to your Kiro|'Shared: '/);
 h.respond({text:'ok',status:{state:'ready'}});await sent;
});

test('review action is route-aware: one primary call to action per route',async()=>{
 const manual=environment();
 assert.equal(manual.e.kiroPrepare.hidden,true);assert.equal(manual.e.kiroPrepareHandoff.getAttribute('data-cta'),'primary');
 assert.equal(manual.e.kiroPrepareHandoff.textContent,'Review request');
 const live=environment({url:'http://127.0.0.1/room.html'});await pair(live);
 assert.equal(live.e.kiroPrepare.hidden,false);assert.equal(live.e.kiroPrepare.getAttribute('data-cta'),'primary');
 assert.equal(live.e.kiroPrepareHandoff.getAttribute('data-cta'),'secondary');assert.equal(live.e.kiroPrepareHandoff.hidden,false);
 assert.equal(live.e.kiroPrepare.textContent,'Review to send');
 // Reviewing still sends and copies nothing.
 live.e.kiroInstruction.value='Q';await live.e.kiroInstruction.fire('input');await live.e.kiroPrepareHandoff.click();
 assert.equal(live.copies.length,0);assert.equal(live.requests.filter(r=>r.url==='/api/kiro/prompt').length,0);assert.equal(live.e.kiroSend.hidden,true);
});

test('compact composer: two-row draft, hints and mode help disclosed, conversation owns remaining height',()=>{
 const html=read('room.html'),panel=html.slice(html.indexOf('<section id="kiroPanel"'),html.indexOf('<section id="ideCommands"'));
 assert.match(panel,/<textarea id="kiroInstruction" rows="2"/);
 const help=/<details id="kiroComposerHelp"[^>]*>[^]*?<\/details>/.exec(panel);assert.ok(help,'help disclosure exists');
 for(const id of ['kiroComposerHint','kiroModeHint','kiroHandoffHelp'])assert.match(help[0],new RegExp(`id="${id}"`),id+' is inside the disclosure');
 assert.doesNotMatch(help[0],/id="kiro(?:Preview|Share|Send|PrepareHandoff|Prepare)"/);
 assert.match(panel,/id="kiroContextOptions"[^>]*hidden/);
 for(const id of ['kiroPrepareHandoff','kiroPrepare','kiroContextToggle','kiroMode','kiroInstruction','kiroSend','kiroCopyHandoff','kiroImportHandoff','kiroApply','kiroApplyRun','kiroUndo','kiroStop'])assert.equal([...html.matchAll(new RegExp(`id="${id}"`,'g'))].length,1,id);
 assert.equal([...html.matchAll(/id="kiroReplySummary"/g)].length,1);
 const css=read('kiro-workbench.css');
 assert.match(css,/\.kiro-chat \.kiro-conversation\{flex:1 1 0;min-height:6rem\}/);
 const cap=/\.kiro-chat \.kiro-composer\{max-height:min\((\d+(?:\.\d+)?)rem,(\d+)vh\)/.exec(css);assert.ok(cap,'compact composer cap');
 assert.ok(Number(cap[1])<=13&&Number(cap[2])<=40,'composer is capped near 2-3 rows plus actions');
 assert.match(css,/@media\(pointer:coarse\)\{[^}]*kiro-composer button[^}]*min-height:44px/);
});
