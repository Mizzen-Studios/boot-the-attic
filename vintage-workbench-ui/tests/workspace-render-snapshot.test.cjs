'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {ready}=require('./test_room_ui.cjs');
function countSnapshots(e){e.value(`globalThis.snapshotReads=0;const originalProjectGetter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(controller),'project').get;Object.defineProperty(controller,'project',{get(){snapshotReads++;return originalProjectGetter.call(this);}});`);}
test('a maximum valid workspace refresh shares one snapshot across tabs, split editors and search',async()=>{
 const e=await ready(false),files=Array.from({length:24},(_,i)=>({id:'f'+i,path:i===0?'main.asm':`lib/f${i}.inc`,source:'; source\n'.repeat(400).slice(0,i===0?2746:2730)}));
 assert.equal(files.reduce((n,f)=>n+f.source.length,0),65536);
 e.value(`controller.updateWorkspace(${JSON.stringify(files)},{entryFileId:'f0',activeFileId:'f0'})`);
 for(let i=0;i<24;i++)e.value(`workspaceWorkbench.openFile('f${i}',{focus:false})`);
 e.value("workspaceWorkbench.openFile('f0',{secondary:true,focus:false})");
 e.e.ideFindScope.value='workspace';e.e.ideFindText.value='source';e.e.ideFindText.fire('input');
 countSnapshots(e);
 for(let i=0;i<3;i++){
  // Count the workbench independently from a real, synchronously notified debugger.
  const measured=e.value(`(() => {
   const render=ideDebug.render;
   let debuggerReads=0,debuggerRenders=0;
   snapshotReads=0;
   ideDebug.render=function(...args){
    const before=snapshotReads;
    debuggerRenders++;
    try{return Reflect.apply(render,this,args);}
    finally{debuggerReads+=snapshotReads-before;}
   };
   try {
    workspaceWorkbench.sync();
    return {reads:snapshotReads-debuggerReads,debuggerRenders};
   } finally {
    ideDebug.render=render;
   }
  })()`);
  assert.equal(measured.debuggerRenders,1,'refresh still notifies the real debugger once');
  assert.equal(measured.reads,1,'workbench rendering reads one current snapshot, independent of file/tab count');
 }
 assert.equal(e.e.ideFileTabs.children.length,24);assert.equal(e.e.ideWorkspaceFiles.querySelectorAll('.ide-file-open').length,24);assert.equal(e.e.ideSecondarySource.value,files[0].source);
 assert.match(e.e.ideWorkspaceSearchStatus.textContent,/workspace/);
});
test('render snapshots never outlive a refresh or leak into later search and tab handlers',async()=>{
 const e=await ready(false);
 e.value(`controller.updateWorkspace([{id:'a',path:'main.asm',source:'old needle'},{id:'b',path:'other.inc',source:'other'}],{entryFileId:'a',activeFileId:'a'});workspaceWorkbench.openFile('a')`);
 e.e.ideFindScope.value='workspace';e.e.ideFindText.value='needle';e.e.ideFindText.fire('input');const captured=e.e.ideWorkspaceResults.children[0];
 e.value("controller.editFile('a','new text','main.asm');workspaceWorkbench.sync()");
 assert.equal(e.value("workspaceWorkbench.getFile('a').source"),'new text');assert.equal(e.e.source.value,'new text');assert.equal(e.e.ideWorkspaceResults.children.length,0);
 captured.click();assert.equal(e.e.source.value,'new text');assert.match(e.e.ideWorkspaceSearchStatus.textContent,/0 matches/);
 e.e.ideWorkspaceFiles.querySelector('[data-file-action="open:b"]').click();assert.equal(e.value('controller.project.activeFileId'),'b');assert.equal(e.e.source.value,'other');
 e.value("controller.editFile('b','new needle','main.asm')");e.e.ideFindText.fire('input');assert.equal(e.e.ideWorkspaceResults.children.length,1);e.e.ideWorkspaceResults.children[0].click();assert.equal(e.value('controller.project.activeFileId'),'b');assert.equal(e.e.source.value,'new needle');assert.equal(e.e.source.selectionStart,4);
});
