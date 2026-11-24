'use strict';
// Static copy regression only, not a browser, account or model test.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,'../src',n),'utf8');
test('Learning guidance routes unconnected users to the usable manual handoff',()=>{
 const source=read('learning-workbench.mjs');
 assert.match(source,/Lessons run locally\. For hints, copy a reviewed question to your own Kiro, then import its reply\./);
 assert.doesNotMatch(source,/Optional help needs the private service|approve Send once/);
 const html=read('room.html'),learning=html.slice(html.indexOf('<details><summary>Optional help from Kiro'),html.indexOf('</details>',html.indexOf('<details><summary>Optional help from Kiro')));
 assert.match(learning,/Kiro offers hints, not grades/);assert.doesNotMatch(learning,/Send once|needs the private/);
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
