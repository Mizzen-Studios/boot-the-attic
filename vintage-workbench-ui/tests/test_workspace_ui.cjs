'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ready,edit,flush}=require('./test_room_ui.cjs');
const GAMEBOY_PROJECT='Explore Game Boy source';
// Project lessons live in Learning's existing chooser. Open Learning if closed, wait for the lazy module, open the picker,
// then choose the rendered learningProjectCards child whose <strong> holds the title.
async function chooseProject(e,title){
 if(e.e.learningPanel.hidden){e.e.learningToggle.click();await flush();}
 assert.equal(e.e.learningPanel.hidden,false);
 if(e.e.learningBrowse.hidden)e.e.learningPicker.click();
 assert.equal(e.e.learningBrowse.hidden,false);
 const card=e.e.learningProjectCards.children.find(child=>child.children.some(part=>part.tagName==='STRONG'&&part.textContent===title));
 assert.ok(card,'rendered project card '+title);card.click();
 assert.equal(e.e.learningProjectView.hidden,false);
}
async function workspace(){const e=await ready(false);e.value(String.raw`controller.updateWorkspace([{id:'a',path:'main.asm',source:'; first\nstart:\n  nop\n'},{id:'b',path:'lib/other.inc',source:'; other\nvalue EQU 1\n'},{id:'notes',path:'notes.txt',source:'notes only'}],{entryFileId:'a',activeFileId:'a'});workspaceWorkbench.openFile('a')`);return e;}
const file=(e,id)=>JSON.parse(e.value(`JSON.stringify(controller.project.files.find(file=>file.id===${JSON.stringify(id)}))`));
const fileRow=(e,id)=>{const row=e.e.ideWorkspaceFiles.querySelector('[data-file-action="open:'+id+'"]');assert.ok(row,'file row exists for '+id);return row;};
const rename=(e,id)=>fileRow(e,id).fire('keydown',{key:'F2',preventDefault(){},stopPropagation(){}});
const remove=(e,id)=>fileRow(e,id).fire('keydown',{key:'Delete',preventDefault(){},stopPropagation(){}});
const open=(e,id,secondary=false)=>e.value(`workspaceWorkbench.openFile(${JSON.stringify(id)},{secondary:${secondary}})`);
const key=(e,key,extra={})=>e.e.workbenchScreen.fire('keydown',{target:e.document.activeElement,key,ctrlKey:true,stopPropagation(){},...extra});
function type(e,text,secondary=false){const editor=secondary?e.e.ideSecondarySource:e.e.source;editor.focus();editor.fire('beforeinput',{inputType:'insertText'});editor.value=text;editor.fire('input');editor.setSelectionRange(text.length,text.length);editor.fire('select');}
test('real file list and tabs open independently; closing and reopening never deletes source',async()=>{
 const e=await workspace();assert.equal(e.e.ideWorkspaceFiles.children.length,3);open(e,'b');assert.equal(e.e.source.value,file(e,'b').source);assert.equal(e.e.ideFileTabs.children.length,2);
 const tab=e.e.ideFileTabs.children.find(row=>row.children[0].dataset.tabFile==='b');tab.children[1].click();assert.equal(e.value('controller.project.files.length'),3);assert.equal(e.value('controller.project.activeFileId'),'a');open(e,'b');assert.equal(e.e.source.value,'; other\nvalue EQU 1\n');
});
test('per-file cursor, scroll and undo/redo survive tab switching',async()=>{
 const e=await workspace();type(e,'A edited');e.e.source.setSelectionRange(2,5);e.e.source.fire('select');e.e.source.scrollTop=45;e.e.source.scrollLeft=20;e.e.source.fire('scroll');open(e,'b');type(e,'B edited');open(e,'a');
 assert.equal(e.e.source.selectionStart,2);assert.equal(e.e.source.selectionEnd,5);assert.equal(e.e.source.scrollTop,45);assert.equal(e.e.source.scrollLeft,20);e.e.ideUndo.click();assert.equal(e.e.source.value,'; first\nstart:\n  nop\n');assert.equal(file(e,'b').source,'B edited');e.e.ideRedo.click();assert.equal(e.e.source.value,'A edited');open(e,'b');e.e.ideUndo.click();assert.equal(e.e.source.value,'; other\nvalue EQU 1\n');
});
test('last tab closes to a real empty editor state and reopen preserves the project',async()=>{
 const e=await workspace();e.e.ideFileTabs.children[0].children[1].click();assert.equal(e.e.ideNoEditors.hidden,false);assert.equal(e.e.ideEditorGroups.hidden,true);assert.equal(e.value('controller.project.files.length'),3);e.e.ideReopenFile.click();assert.equal(e.e.ideNoEditors.hidden,true);assert.equal(e.document.activeElement,e.e.source);
});
test('tab keyboard navigation supports arrows, Home, End, and close without deletion',async()=>{
 const e=await workspace();open(e,'b');let button=e.e.ideFileTabs.children[1].children[0];assert.equal(button.attrs.role,'tab');assert.equal(button.attrs['aria-selected'],'true');button.fire('keydown',{key:'Home'});assert.equal(e.value('controller.project.activeFileId'),'a');button=e.e.ideFileTabs.children[0].children[0];button.fire('keydown',{key:'End'});assert.equal(e.value('controller.project.activeFileId'),'b');e.e.ideFileTabs.children[1].children[0].fire('keydown',{key:'Delete'});assert.equal(e.value('controller.project.files.length'),3);
});
test('split editors edit separate files, share models when same file, and keep primary entry independent',async()=>{
 const e=await workspace();open(e,'b',true);assert.equal(e.e.ideSecondaryGroup.hidden,false);assert.equal(e.value('controller.project.activeFileId'),'a');type(e,'SECOND',true);assert.equal(file(e,'b').source,'SECOND');assert.equal(e.e.source.value,file(e,'a').source);assert.equal(e.value('workspaceWorkbench.contextFileId()'),'b');
 open(e,'a',true);e.e.source.setSelectionRange(3,3);e.e.source.fire('select');e.e.source.scrollTop=35;e.e.source.fire('scroll');type(e,'SHARED SOURCE',true);assert.equal(e.e.source.value,'SHARED SOURCE');assert.equal(e.e.source.selectionStart,3);assert.equal(e.e.source.scrollTop,35);assert.equal(e.value('controller.project.entryFileId'),'a');e.e.ideCloseSplit.click();assert.equal(e.e.ideSecondaryGroup.hidden,true);assert.equal(e.document.activeElement,e.e.source);
});
test('editing tools and undo target the focused secondary document only',async()=>{
 const e=await workspace();open(e,'b',true);type(e,'one\ntwo',true);e.e.ideSecondarySource.setSelectionRange(0,7);e.e.ideSecondarySource.fire('select');e.e.ideIndent.click();assert.equal(file(e,'b').source,'  one\n  two');assert.equal(file(e,'a').source,'; first\nstart:\n  nop\n');e.e.ideUndo.click();assert.equal(file(e,'b').source,'one\ntwo');key(e,'z');assert.equal(file(e,'b').source,'; other\nvalue EQU 1\n');
});
test('compact stacked editor groups allow direct focus on both documents without a Focus button',async()=>{
 const e=await workspace();open(e,'b',true);e.value('modernWorkbench.setCompact(true)');assert.equal(e.e.workbenchScreen.classList.contains('secondary-active'),true);e.e.source.focus();assert.equal(e.e.idePrimaryGroup.hidden,false);assert.equal(e.e.ideSecondaryGroup.hidden,false);assert.equal(e.e.workbenchScreen.classList.contains('secondary-active'),false);assert.equal(e.document.activeElement,e.e.source);e.e.ideSecondarySource.focus();assert.equal(e.document.activeElement,e.e.ideSecondarySource);assert.equal(e.e.workbenchScreen.classList.contains('secondary-active'),true);e.e.ideCloseSplit.click();assert.equal(e.value('controller.project.files.length'),3);
});
test('new, rename and delete are real workspace mutations; duplicates/traversal fail atomically',async()=>{
 const e=await workspace();e.e.ideNewFile.click();e.e.ideFilePath.value='../escape.inc';e.e.ideFileConfirm.click();assert.equal(e.e.ideFileDialog.open,true);assert.match(e.e.ideFileError.textContent,/^Choose supported source file names and portable folder paths\.$/);assert.equal(e.value('controller.project.files.length'),3);
 e.e.ideFilePath.value='MAIN.ASM';e.e.ideFileConfirm.click();assert.match(e.e.ideFileError.textContent,/case collision between main\.asm and MAIN\.ASM/i);assert.equal(e.value('controller.project.files.length'),3);e.e.ideFilePath.value='lib/new.inc';e.e.ideFileConfirm.click();assert.equal(e.e.ideFileDialog.open,false);assert.equal(e.value('controller.project.files.length'),4);const id=e.value('controller.project.activeFileId');assert.equal(file(e,id).path,'lib/new.inc');assert.equal(e.value('controller.project.entryFileId'),'a');
 type(e,'kept');rename(e,id);e.e.ideFilePath.value='lib/renamed.inc';e.e.ideFileConfirm.click();assert.equal(file(e,id).source,'kept');assert.equal(file(e,id).path,'lib/renamed.inc');remove(e,id);e.e.ideFileConfirm.click();assert.equal(e.value('controller.project.files.length'),3);assert.equal(e.value('controller.project.entryFileId'),'a');
});
test('deleting the entry explicitly names a replacement; stale dialog cannot mutate newer work',async()=>{
 const e=await workspace();remove(e,'a');assert.equal(e.e.ideDeleteEntryLabel.hidden,false);e.e.ideDeleteEntry.value='b';e.e.ideFileConfirm.click();assert.equal(e.value('controller.project.entryFileId'),'b');assert.equal(e.value("controller.project.files.some(file=>file.id==='a')"),false);
 rename(e,'b');e.e.ideFilePath.value='later.inc';e.value("controller.editFile('b','newer')");e.e.ideFileConfirm.click();assert.match(e.e.ideFileError.textContent,/changed/);assert.equal(file(e,'b').path,'lib/other.inc');
});
test('workspace Search opens exact file and range and refuses a stale captured result',async()=>{
 const e=await workspace();e.e.ideFindToggle.click();e.e.ideFindScope.value='workspace';e.e.ideFindText.value='other';e.e.ideFindText.fire('input');assert.match(e.e.ideWorkspaceSearchStatus.textContent,/1 match/);const result=e.e.ideWorkspaceResults.children[0];result.click();assert.equal(e.value('controller.project.activeFileId'),'b');assert.equal(e.e.source.value.slice(e.e.source.selectionStart,e.e.source.selectionEnd),'other');assert.equal(e.e.ideFind.hidden,true);
 e.e.ideFindToggle.click();e.e.ideFindText.value='value';e.e.ideFindText.fire('input');const stale=e.e.ideWorkspaceResults.children[0];e.value("controller.editFile('b','changed')");stale.click();assert.match(e.e.status.textContent,/Search results changed/);assert.equal(e.e.source.value,'changed');
});
test('workspace Replace All is atomic, undoable across files, and guarded against intervening edits',async()=>{
 const e=await workspace();e.e.ideFindScope.value='workspace';e.e.ideFindText.value='first';e.e.ideReplaceText.value='replaced';e.e.ideFindText.fire('input');e.e.ideWorkspaceReplace.click();assert.match(file(e,'a').source,/replaced/);e.e.ideUndoWorkspaceReplace.click();assert.match(file(e,'a').source,/first/);
 e.e.ideFindText.value='other';e.e.ideReplaceText.value='NEW';e.e.ideFindText.fire('input');e.e.ideWorkspaceReplace.click();assert.match(file(e,'b').source,/NEW/);e.value("controller.editFile('notes','later edit')");assert.equal(e.e.ideUndoWorkspaceReplace.disabled,true);e.e.ideUndoWorkspaceReplace.click();assert.match(file(e,'b').source,/NEW/);
});
test('workspace replacement bounds reject oversized result without changing any file',async()=>{
 const e=await workspace(),before=e.value('JSON.stringify(controller.project)');e.e.ideFindScope.value='workspace';e.e.ideFindText.value=' ';e.e.ideReplaceText.value='x'.repeat(32768);e.e.ideFindText.fire('input');e.e.ideWorkspaceReplace.click();assert.equal(e.value('JSON.stringify(controller.project)'),before);assert.match(e.e.status.textContent,/limit/);
});
test('syntax mirror is inert text, follows scroll, and can be disabled without changing source',async()=>{
 const e=await workspace();type(e,'; <script>alert("x")</script>\nld a, $ff\n\tDB "<>&"\n');const text=e.e.ideHighlight.children.map(node=>node.textContent).join('');assert.equal(text,e.e.source.value+' ');assert.ok(e.e.ideHighlight.children.every(node=>!('innerHTML' in node)));assert.ok(e.e.ideHighlight.children.some(node=>node.className==='syntax-comment'));e.e.source.scrollTop=22;e.e.source.scrollLeft=12;e.e.source.fire('scroll');assert.equal(e.e.ideHighlight.style.transform,'translate(-12px, -22px)');const original=e.e.source.value;e.e.ideSyntaxToggle.click();assert.equal(e.e.workbenchScreen.classList.contains('syntax-enabled'),false);assert.equal(e.e.source.value,original);e.e.ideSyntaxToggle.click();assert.equal(e.e.workbenchScreen.classList.contains('syntax-enabled'),true);
});
test('lexical syntax uses target instruction sets and plain text files stay plain',async()=>{
 const e=await workspace();const gb=e.value("sourceTokens('mov ld sta','gameboy')");assert.equal(gb.find(t=>t.text==='ld').kind,'instruction');assert.equal(gb.find(t=>t.text==='mov').kind,'plain');const dos=e.value("sourceTokens('mov ld sta','dos')");assert.equal(dos.find(t=>t.text==='mov').kind,'instruction');assert.equal(dos.find(t=>t.text==='ld').kind,'plain');open(e,'notes');assert.equal(e.e.ideHighlight.children[0].className,'syntax-plain');
});
test('Search and Run are actual sidebar panes; one visible room-return button and centered command layout are specified',async()=>{
 const e=await workspace();e.e.ideRunToggle.click();assert.equal(e.e.ideRunPanel.hidden,false);assert.equal(e.e.workbenchScreen.classList.contains('run-open'),true);e.e.ideFindToggle.click();assert.equal(e.e.ideRunPanel.hidden,true);assert.equal(e.e.workbenchScreen.classList.contains('search-open'),true);e.e.ideFilesToggle.click();assert.equal(e.e.ideFind.hidden,true);assert.equal(e.e.workbenchScreen.classList.contains('search-open'),false);
 const css=fs.readFileSync(path.join(__dirname,'../src/workspace-workbench.css'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8');assert.match(html,/<button id="closeEditor" hidden tabindex="-1"/);assert.match(css,/grid-template-columns:minmax\(0,1fr\) minmax\(180px,400px\) minmax\(0,1fr\)/);assert.match(css,/scrollbar-color:#596d8b #17202b/);assert.match(css,/forced-colors:active/);assert.ok(!/position:fixed/.test(css));
});
test('compact Run navigation dismisses Kiro and guide before exposing real entry controls',async()=>{
 const e=await workspace();e.value('modernWorkbench.setCompact(true)');e.e.kiroToggle.click();assert.equal(e.e.kiroPanel.hidden,false);e.e.ideRunToggle.click();assert.equal(e.e.kiroPanel.hidden,true);assert.equal(e.e.ideRunPanel.hidden,false);assert.equal(e.e.workbenchScreen.classList.contains('files-peek'),true);
 // The Game Boy guide is a project in Learning's existing chooser: open Learning, open the picker, choose its rendered card.
 await chooseProject(e,GAMEBOY_PROJECT);assert.equal(e.e.learningPanel.hidden,false);assert.equal(e.e.creationGuide.hidden,false);
 e.e.ideRunToggle.click();assert.equal(e.e.creationGuide.hidden,true);assert.equal(e.e.learningPanel.hidden,true);assert.equal(e.document.activeElement,e.e.ideEntryFile);
});
test('Rename and Delete target the focused secondary file and name it explicitly',async()=>{
 const e=await workspace();open(e,'b',true);assert.equal(e.value('workspaceWorkbench.contextFileId()'),'b');rename(e,'b');assert.equal(e.e.ideFilePath.value,'lib/other.inc');e.e.ideFilePath.value='lib/renamed.inc';e.e.ideFileConfirm.click();assert.equal(file(e,'a').path,'main.asm');assert.equal(file(e,'b').path,'lib/renamed.inc');assert.equal(e.value('workspaceWorkbench.contextFileId()'),'b');remove(e,'b');assert.match(e.e.ideFileDialogTitle.textContent,/lib\/renamed.inc/);assert.equal(e.e.ideDeleteEntryLabel.hidden,true);e.e.ideFileConfirm.click();assert.equal(e.value("controller.project.files.some(f=>f.id==='b')"),false);assert.equal(e.value('controller.project.entryFileId'),'a');
});
test('closing all primary tabs leaves only the live secondary group and offers reversible group reopen',async()=>{
 const e=await workspace();open(e,'b',true);e.e.ideFileTabs.children[0].children[1].click();assert.equal(e.e.idePrimaryGroup.hidden,true);assert.equal(e.e.ideSecondaryGroup.hidden,false);assert.equal(e.e.ideEditorGroups.hidden,false);assert.equal(e.document.activeElement,e.e.ideSecondarySource);fileRow(e,'a').click();assert.equal(e.e.idePrimaryGroup.hidden,false);assert.equal(e.document.activeElement,e.e.source);assert.equal(e.e.ideFileTabs.children.length,1);
});
test('active file labels and current-file Search follow focused groups and selection-prefilled queries',async()=>{
 const e=await workspace();type(e,'aaa');open(e,'b',true);type(e,'bbbb',true);e.e.source.focus();assert.equal(e.e.ideActiveFile.textContent,'main.asm');e.e.ideFindScope.value='current';e.e.ideFindText.value='aaa';e.e.ideFindText.fire('input');assert.equal(e.e.ideWorkspaceResults.children.length,1);e.e.ideSecondarySource.focus();assert.equal(e.e.ideActiveFile.textContent,'lib/other.inc');assert.equal(e.e.ideWorkspaceResults.children.length,0);e.e.source.focus();e.e.ideFindText.value='unmatched';e.e.ideFindText.fire('input');e.e.source.setSelectionRange(0,3);e.e.ideFindToggle.click();assert.equal(e.e.ideFindText.value,'aaa');assert.equal(e.e.ideWorkspaceResults.children.length,1);
});
test('tab close and dirty-list updates never leave keyboard focus on removed controls',async()=>{
 const e=await workspace();open(e,'b');const close=e.e.ideFileTabs.children[0].children[1];close.focus();close.click();assert.equal(e.document.activeElement,e.e.source);e.e.saveBtn.click();await flush();const row=fileRow(e,'a');row.focus();e.value("controller.editFile('a','changed externally')");assert.notEqual(e.document.activeElement,row);assert.equal(e.document.activeElement.dataset.fileAction,'open:a');assert.notEqual(e.document.activeElement.dataset.fileAction,'side:a');
});
test('editor labels, tabpanel relationships, readable typography and entry commands are truthful',async()=>{
 const e=await workspace();open(e,'b',true);assert.equal(e.e.source.attrs['aria-label'],'main.asm source, first editor');assert.equal(e.e.ideSecondarySource.attrs['aria-label'],'lib/other.inc source, second editor');assert.equal(e.e.idePrimaryGroup.attrs['aria-labelledby'],'ide-tab-a');const html=fs.readFileSync(path.join(__dirname,'../src/room.html'),'utf8'),css=fs.readFileSync(path.join(__dirname,'../src/workspace-workbench.css'),'utf8'),js=fs.readFileSync(path.join(__dirname,'../src/modern-workbench.mjs'),'utf8');assert.match(html,/id="idePrimaryGroup" role="tabpanel"/);assert.match(css,/body\.flat-room \.modern-workbench \.ide-code>pre\{font-size:16px;line-height:1.6\}/);assert.ok(js.includes('Build & run entry file'));assert.ok(!js.includes('Build & run current source'));
});
test('workspace Search Enter opens a real result and refresh preserves a focused result control',async()=>{
 const e=await workspace();e.e.ideFindScope.value='workspace';e.e.ideFindText.value='other';e.e.ideFindText.fire('input');let result=e.e.ideWorkspaceResults.children[0];result.focus();e.value('workspaceWorkbench.sync()');assert.equal(e.document.activeElement,e.e.ideWorkspaceResults.children[0]);assert.equal(e.document.activeElement,result);e.e.ideFindText.fire('keydown',{key:'Enter'});assert.equal(e.value('controller.project.activeFileId'),'b');assert.equal(e.e.source.value.slice(e.e.source.selectionStart,e.e.source.selectionEnd),'other');
});
test('source tools reopen an empty editor before Find, Go, Indent or Undo can focus or mutate it',async()=>{
 const e=await workspace();const close=()=>e.e.ideFileTabs.children[0].children[1].click();close();e.e.ideFindToggle.click();assert.equal(e.e.idePrimaryGroup.hidden,false);assert.equal(e.e.ideNoEditors.hidden,true);e.e.ideFindClose.click();assert.equal(e.document.activeElement,e.e.source);
 close();e.e.ideGoToggle.click();assert.equal(e.e.idePrimaryGroup.hidden,false);e.e.ideGoClose.click();assert.equal(e.document.activeElement,e.e.source);
 close();e.e.ideRunToggle.click();e.e.ideIndent.click();assert.equal(e.e.idePrimaryGroup.hidden,false);assert.equal(e.document.activeElement,e.e.source);assert.ok(file(e,'a').source.startsWith('  ; first'));close();e.e.ideUndo.click();assert.equal(e.e.idePrimaryGroup.hidden,false);assert.equal(e.document.activeElement,e.e.source);assert.ok(file(e,'a').source.startsWith('; first'));
});

// Brief copy keeps a single blank-query prompt without hiding actual results.
test('blank active-file Search hides its duplicate helper and workspace search retains status',async()=>{
 const e=await workspace();e.e.ideFindToggle.click();
 assert.equal(e.e.ideFindStatus.hidden,false);assert.equal(e.e.ideWorkspaceSearchStatus.hidden,true);
 e.e.ideFindText.value='nop';e.e.ideFindText.fire('input');assert.equal(e.e.ideWorkspaceSearchStatus.hidden,false);assert.match(e.e.ideWorkspaceSearchStatus.textContent,/1 match/);
 e.e.ideFindText.value='';e.e.ideFindScope.value='workspace';e.e.ideFindScope.fire('change');assert.equal(e.e.ideFindStatus.hidden,true);assert.equal(e.e.ideWorkspaceSearchStatus.hidden,false);
});

test('workspace replace includes unchanged suffix in limit before committing any file',async()=>{
 const e=await workspace();
 e.value("controller.editFile('a','X'+'a'.repeat(32766));controller.editFile('b','X')");
 const before=e.value('JSON.stringify(controller.project)');
 e.e.ideFindScope.value='workspace';e.e.ideFindText.value='X';e.e.ideFindCase.checked=true;e.e.ideReplaceText.value='XXX';
 e.e.ideFindText.fire('input');e.e.ideWorkspaceReplace.click();
 assert.equal(e.value('JSON.stringify(controller.project)'),before);
 assert.match(e.e.status.textContent,/32768-byte file limit/);
});
test('workspace literal replacement agrees with single-file matching semantics',async()=>{
 const e=await workspace();e.value("controller.editFile('a','AaAAa')");
 e.e.ideFindScope.value='workspace';e.e.ideFindText.value='aa';e.e.ideReplaceText.value='$&';e.e.ideFindText.fire('input');
 assert.equal(e.value("sourceMatches(controller.project.files[0].source,'aa').length"),2);
 e.e.ideWorkspaceReplace.click();assert.equal(file(e,'a').source,'$&$&a');
});


test('disabled syntax avoids token DOM work while both gutters and scroll remain live',async()=>{
 const e=await workspace();open(e,'b',true);
 const primaryNodes=[...e.e.ideHighlight.children],secondaryNodes=[...e.e.ideSecondaryHighlight.children];
 const created=[];const create=e.document.createElement.bind(e.document);
 e.document.createElement=tag=>{const node=create(tag);if(tag==='span')created.push(node);return node;};
 const syntaxCount=()=>created.filter(n=>String(n.className).startsWith('syntax-')).length;
 e.e.ideSyntaxToggle.click();
 type(e,'nop\nnop\nnop\n');type(e,'db 2\ndb 3',true);
 assert.equal(syntaxCount(),0,'disabled edits must not allocate syntax spans');
 assert.deepEqual(e.e.ideHighlight.children,primaryNodes);
 assert.deepEqual(e.e.ideSecondaryHighlight.children,secondaryNodes);
 assert.equal(e.e.ideLineNumbers.textContent,'1\n2\n3\n4');
 assert.equal(e.e.ideSecondaryLines.textContent,'1\n2');
 for(const [editor,gutter,highlight] of [[e.e.source,e.e.ideLineNumbers,e.e.ideHighlight],[e.e.ideSecondarySource,e.e.ideSecondaryLines,e.e.ideSecondaryHighlight]]){
  editor.scrollTop=35;editor.scrollLeft=12;editor.fire('scroll');
  assert.equal(gutter.scrollTop,35);assert.equal(highlight.style.transform,'translate(-12px, -35px)');
 }
 e.e.ideSyntaxToggle.click();assert.ok(syntaxCount()>0);
 assert.equal(e.e.ideHighlight.children.map(n=>n.textContent).join(''),'nop\nnop\nnop\n ');
 assert.equal(e.e.ideSecondaryHighlight.children.map(n=>n.textContent).join(''),'db 2\ndb 3');
 assert.equal(e.e.source.scrollTop,35);assert.equal(e.e.ideSecondarySource.scrollTop,35);
 const count=syntaxCount();e.value('workspaceWorkbench.sync()');assert.equal(syntaxCount(),count,'unchanged sync keeps cached syntax');
});
test('syntax re-enable paints files opened and edited while disabled',async()=>{
 const e=await workspace();e.e.ideSyntaxToggle.click();open(e,'notes');open(e,'b',true);
 type(e,'plain <tag>\n');type(e,'ld a, 3\n',true);
 e.e.ideSyntaxToggle.click();
 assert.equal(e.e.ideHighlight.children.map(n=>n.textContent).join(''),'plain <tag>\n ');
 assert.equal(e.e.ideSecondaryHighlight.children.map(n=>n.textContent).join(''),'ld a, 3\n ');
 assert.equal(e.e.ideSyntaxToggle.attrs['aria-pressed'],'true');
});


test('unchanged search skips matching and DOM replacement across sync, save and workspace focus',async()=>{
 const e=await workspace();e.e.ideFindScope.value='workspace';e.e.ideFindText.value='other';e.e.ideFindText.fire('input');
 const result=e.e.ideWorkspaceResults.children[0];result.focus();
 e.value('globalThis.searchScans=0;globalThis.originalMatches=iterateSourceMatches;iterateSourceMatches=function*(...args){searchScans++;yield* originalMatches(...args)}');
 let replacements=0;const replace=e.e.ideWorkspaceResults.replaceChildren.bind(e.e.ideWorkspaceResults);
 e.e.ideWorkspaceResults.replaceChildren=(...nodes)=>{replacements++;return replace(...nodes);};
 e.value('workspaceWorkbench.sync();workspaceWorkbench.refreshSearch()');e.e.saveBtn.click();await flush();
 assert.equal(e.value('searchScans'),0);assert.equal(replacements,0);assert.equal(e.e.ideWorkspaceResults.children[0],result);
 open(e,'b',true);assert.equal(replacements,0);assert.equal(e.e.ideWorkspaceResults.children[0],result);
 e.e.ideFindText.value='value';e.e.ideFindText.fire('input');assert.ok(e.value('searchScans')>0);assert.equal(replacements,1);
});
test('search invalidates for source, path, case, scope, active file and removed files',async()=>{
 const e=await workspace();e.e.ideFindScope.value='workspace';e.e.ideFindText.value='OTHER';e.e.ideFindText.fire('input');
 assert.equal(e.e.ideWorkspaceResults.children.length,1);let previous=e.e.ideWorkspaceResults.children[0];
 e.e.ideFindCase.checked=true;e.e.ideFindCase.fire('change');assert.equal(e.e.ideWorkspaceResults.children.length,0);
 e.e.ideFindCase.checked=false;e.e.ideFindCase.fire('change');assert.equal(e.e.ideWorkspaceResults.children.length,1);
 e.value("controller.editFile('b','other changed')");assert.notEqual(e.e.ideWorkspaceResults.children[0],previous);assert.match(e.e.ideWorkspaceResults.children[0].textContent,/other changed/);
 open(e,'b');rename(e,'b');e.e.ideFilePath.value='renamed.inc';e.e.ideFileConfirm.click();assert.match(e.e.ideWorkspaceResults.children[0].textContent,/renamed.inc/);
 e.e.ideFindScope.value='current';e.e.ideFindScope.fire('change');assert.equal(e.e.ideWorkspaceResults.children.length,1);
 open(e,'a');assert.equal(e.e.ideWorkspaceResults.children.length,0);open(e,'b',true);assert.equal(e.e.ideWorkspaceResults.children.length,1);
 e.e.ideFindScope.value='workspace';e.e.ideFindScope.fire('change');remove(e,'b');e.e.ideFileConfirm.click();assert.equal(e.e.ideWorkspaceResults.children.length,0);
});
test('unchanged search still refreshes workspace undo eligibility after replace and undo',async()=>{
 const e=await workspace();e.e.ideFindScope.value='workspace';e.e.ideFindText.value='other';e.e.ideReplaceText.value='other';e.e.ideFindText.fire('input');
 const result=e.e.ideWorkspaceResults.children[0];e.e.ideWorkspaceReplace.click();
 assert.equal(e.e.ideWorkspaceResults.children[0],result);assert.equal(e.e.ideUndoWorkspaceReplace.disabled,false);
 e.e.ideUndoWorkspaceReplace.click();assert.equal(e.e.ideUndoWorkspaceReplace.disabled,true);assert.equal(e.e.ideWorkspaceResults.children[0],result);
});

test('closing Find after changing documents preserves the current document selection',async()=>{
 const e=await workspace();e.e.source.setSelectionRange(2,4);e.e.ideFindToggle.click();
 open(e,'b');e.e.source.setSelectionRange(8,12);e.e.ideFindClose.click();
 assert.equal(e.e.source.selectionStart,8);assert.equal(e.e.source.selectionEnd,12);
 assert.equal(e.document.activeElement,e.e.source);assert.equal(e.value('controller.project.activeFileId'),'b');
});
test('Find restoration distinguishes split editors displaying the same document',async()=>{
 const e=await workspace();e.e.source.setSelectionRange(2,4);e.e.ideFindToggle.click();
 open(e,'a',true);e.e.ideSecondarySource.setSelectionRange(8,12);
 key(e,'Escape',{ctrlKey:false});
 assert.equal(e.e.ideSecondarySource.selectionStart,8);assert.equal(e.e.ideSecondarySource.selectionEnd,12);
 assert.equal(e.document.activeElement,e.e.ideSecondarySource);assert.equal(e.e.ideFind.hidden,true);
});
test('Find Escape restores the original selection in the same editor and document',async()=>{
 const e=await workspace();open(e,'b',true);e.e.ideSecondarySource.setSelectionRange(2,4);
 e.e.ideFindToggle.click();e.e.ideSecondarySource.setSelectionRange(8,12);
 key(e,'Escape',{ctrlKey:false});
 assert.equal(e.e.ideSecondarySource.selectionStart,2);assert.equal(e.e.ideSecondarySource.selectionEnd,4);
 assert.equal(e.document.activeElement,e.e.ideSecondarySource);assert.equal(e.e.ideFind.hidden,true);
});
