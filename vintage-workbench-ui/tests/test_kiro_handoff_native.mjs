// Real native Kiro reply fixture -> unchanged proposal gates -> genuine NASM/v86.
// Node Worker/file shims, not browser rendering or automated companion acceptance.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {Worker} from 'node:worker_threads';
import {createHash} from 'node:crypto';
import {prepareKiroRequest, approvedProposalSource} from '../src/kiro-proposals.mjs';
import {createKiroHandoff, parseKiroHandoffReply} from '../src/kiro-handoff.mjs';
import {createBrowserNasmCompiler} from './fixtures/legacy-dos-nasm.mjs';
import {createBrowserDosAdapter} from '../src/emulators/browser-dos.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const input=JSON.parse(fs.readFileSync(path.join(root,'artifacts/kiro-native-handoff/native-request-input.json'),'utf8'));
const raw=fs.readFileSync(path.join(root,'artifacts/kiro-native-handoff/native-reply.json'),'utf8');
const handoff=createKiroHandoff(prepareKiroRequest(input),'acceptance-native-20261116-01');
const reply=parseKiroHandoffReply(raw,handoff);
assert.equal(reply.kind,'build');
assert.throws(()=>approvedProposalSource(reply.proposal,input.project,input.revision,false),/approve/);
assert.throws(()=>approvedProposalSource(reply.proposal,input.project,input.revision+1,true),/changed/);
const source=approvedProposalSource(reply.proposal,input.project,input.revision,true);
const sha=x=>createHash('sha256').update(x).digest('hex');
let workers=0,terminated=0;const exits=[],jitConfigurations=[];
const settle=async()=>{await Promise.all(exits.splice(0));assert.equal(workers,terminated);};
const createWorker=script=>{
 assert.equal(workers,terminated);workers++;
 const thread=new Worker(new URL('./fixtures/v86-node-worker.mjs',import.meta.url),{workerData:{script:script.href,verifyJitPageLimit:1}});
 const wrapper={terminated:false,postMessage:(...a)=>thread.postMessage(...a),terminate(){if(!this.terminated){this.terminated=true;exits.push(thread.terminate().then(()=>terminated++));}}};
 thread.on('message',data=>{if(data.testJitConfiguration)jitConfigurations.push(data.testJitConfiguration);else wrapper.onmessage?.({data});});thread.on('error',e=>wrapper.onerror?.(e));return wrapper;
};
const common={createWorker,fetchAsset:async name=>new Uint8Array(fs.readFileSync(path.join(root,'src/vendor',name)))};
const compiler=createBrowserNasmCompiler({...common,fetchFile:async name=>new Uint8Array(fs.readFileSync(path.join(root,'tests/fixtures/private-legacy-nasm',name)))});
let adapter;
try {
 const compiled=await compiler.compile(source);await settle();
 assert.equal(compiled.sourceSha256,sha(source));assert.equal(compiled.binarySha256,sha(compiled.program));
 let output='';
 adapter=createBrowserDosAdapter({...common,onOutput:text=>output+=text,createCanvas:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}})})});
 await adapter.start({program:compiled.program});
 const deadline=performance.now()+10000;
 while(!output.includes('SECOND LIFE')&&performance.now()<deadline)await new Promise(r=>setTimeout(r,20));
 assert.ok(output.includes('SECOND LIFE'),'Real FreeDOS output must contain the generated banner');
 await adapter.dispose();adapter=null;await settle();assert.equal(jitConfigurations.length,2);
 console.log('KIRO_HANDOFF_NATIVE '+JSON.stringify({passed:true,environment:'Node Worker shims; actual NASM, v86 and FreeDOS',replySha256:sha(raw),requestSha256:sha(handoff.text),sourceSha256:compiled.sourceSha256,binarySha256:compiled.binarySha256,programBytes:compiled.program.length,observedOutput:'SECOND LIFE',workers,terminated,jitConfigurations,scope:'Manual native reply fixture; no live companion or browser claim'}));
} finally {compiler.dispose();if(adapter)await adapter.dispose();await settle();}
