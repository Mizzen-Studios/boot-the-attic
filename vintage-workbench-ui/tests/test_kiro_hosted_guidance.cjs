'use strict';
// Static copy regression only, not a browser, account or model test.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8');
test('Learning guidance routes unconnected users to the usable manual handoff',()=>{
 const source=read('learning-workbench.mjs');
 assert.match(source,/Lessons run locally\. For hints, copy a reviewed question to your own Kiro, then import its reply\./);
 assert.doesNotMatch(source,/Optional help needs the private service|approve Send once/);
 const html=read('room.html'),anchor=html.indexOf('id="learningDrawerKiro"');
 assert.notEqual(anchor,-1,'learningDrawerKiro block exists');
 const start=html.lastIndexOf('<div',anchor);
 assert.ok(start!==-1&&/^<div\b[^>]*id="learningDrawerKiro"/.test(html.slice(start,anchor+24)),'learningDrawerKiro is a div');
 let depth=0,end=-1;const tags=/<(\/?)div\b[^>]*>/g;tags.lastIndex=start;
 for(let m;(m=tags.exec(html));){depth+=m[1]?-1:1;if(depth===0){end=tags.lastIndex;break}}
 assert.notEqual(end,-1,'learningDrawerKiro div is closed');
 const learning=html.slice(start,end);
 assert.match(learning,/review/);assert.doesNotMatch(learning,/Send once|needs the private/);
 assert.match(learning,/nothing is sent automatically\./);assert.doesNotMatch(learning,/no grades/);
});
test('room fallback and limitations describe manual route without requiring private service',()=>{
 const html=read('room.html');
 assert.match(html,/<p id="kiroServiceMode">Manual handoff/);
 assert.match(html,/Copy the reviewed request into Kiro and paste back the reply/);
 assert.match(html,/learning feedback through manual copy\/paste with your own Kiro app/);
 assert.doesNotMatch(html,/Kiro needs the private Linux service/);
 // Advanced private-service controls remain explicit and unchanged.
 assert.match(html,/Private setup details/);assert.match(html,/Pair the optional local companion/);
});
