// Actual current Room wiring with deterministic DOM/media doubles. Not a browser test.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const file=path.join(root,'tests/test_room_ui.cjs');let code=fs.readFileSync(file,'utf8');
if(!code.includes("${strip(read('game-library-bridge.mjs'))}"))throw Error('Current official harness must already load bridge');
const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(code+'\nmodule.exports={tests,bootAtariDisk,until,deferred,flush,edit,ready};',file);
const {bootAtariDisk,until,deferred,flush,edit,ready}=m.exports;
function copy(e,current=()=>true){let result,error;const project=e.value('JSON.parse('+JSON.stringify(JSON.stringify({format:'second-life-project',version:1,machineId:'gameboy',source:'; library',name:'Library copy',input:'A',savedAt:null}))+')');const detail={project,stillCurrent:current,complete:x=>result=x,fail:x=>error=x};e.document.fire('second-life:library-copy',{detail});return {get result(){return result},get error(){return error}};}
(async()=>{
 let count=0;
 for(const mode of ['clean close','dirty close','failed close','edit','paused close']){
  const {e,a}=await bootAtariDisk();if(mode!=='clean close')a.disk.bytes[160]=77;const before=e.e.source.value;if(mode==='paused close')a.pause(true);
  const gate=deferred();e.setDiskCaptureGate(gate);let current=true;const r=copy(e,()=>current);await until(()=>e.value('diskBusy'));
  if(mode==='edit')edit(e,'; newer source');else current=false;
  if(mode==='failed close')gate.reject(Error('Snapshot failed'));else gate.resolve();await until(()=>r.result!==undefined||r.error);
  assert.equal(e.e.atariDiscardDialog.open,false);assert.equal(a.status.state,mode==='paused close'?'paused':'running');assert.equal(e.e.source.value,mode==='edit'?'; newer source':before);assert.equal(a.disk.bytes[160],mode==='clean close'?0:77);assert.equal(a.stops,0);assert.equal(e.diskSaves.length,0);
  console.log('PASS',mode,'after deferred Room media capture');count++;
 }
 for(const action of ['cancel','discard','save','source changes before discard']){
  const {e,a}=await bootAtariDisk();a.disk.bytes[160]=77;const before=e.e.source.value,r=copy(e);await until(()=>e.e.atariDiscardDialog.open);assert.equal(a.status.state,'paused');
  if(action==='source changes before discard')edit(e,'; keep newer source');
  e.e[action==='cancel'?'atariDiscardCancel':action==='save'?'atariDiscardSave':'atariDiscardContinue'].click();await until(()=>r.result!==undefined||r.error);await flush();
  if(action==='cancel'||action==='source changes before discard'){assert.notEqual(r.result,true);assert.equal(a.status.state,'running');assert.equal(a.stops,0);assert.equal(a.disk.bytes[160],77);assert.equal(e.e.source.value,action==='cancel'?before:'; keep newer source');}
  else{assert.equal(r.result,true);assert.equal(e.value('controller.current'),'gameboy');assert.equal(e.e.source.value,'; library');assert.equal(a.stops,1);}
  assert.equal(e.diskSaves.length,action==='save'?1:0);if(action==='save')assert.equal(e.diskSaves[0].bytes[160],77);
  console.log('PASS','normal dirty Room guard:',action);count++;
 }
 {
  const {e,a}=await bootAtariDisk();a.disk.bytes[160]=77;const r=copy(e);await until(()=>e.e.atariDiscardDialog.open);
  const remote={format:'second-life-project',version:1,machineId:'gameboy',source:'; another tab source',name:'Library copy',input:'A',savedAt:'2026-11-11T00:00:00.000Z'};
  await e.value('actualProjectStorage().save('+JSON.stringify(remote)+')');
  e.e.atariDiscardContinue.click();await until(()=>r.result===true);assert.equal(e.value('controller.project.name'),'Library copy');
  const saved=await e.value('controller.save()');await flush();assert.equal((await e.value('projectStorage.read()'))[0].source,remote.source);assert.equal(saved.status,'failed');assert.match(saved.error.message,/changed in another tab|name already belongs/);
  console.log('PASS saved-name collision during disk wait is rejected by explicit save CAS; remote source preserved');count++;
 }
 console.log('TOTAL additional real-Room media cases:',count);
})().catch(e=>{console.error(e);process.exit(1)});
