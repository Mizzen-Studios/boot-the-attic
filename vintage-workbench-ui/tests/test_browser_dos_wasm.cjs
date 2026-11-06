'use strict';
// Uses the EXACT vendored browser DOSBox WASM under Node for CPU/ABI testing.
// This is test infrastructure, never the product runtime. Not a browser/GPU test.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
require(path.join(root,'src/vendor/js-dos/emulators.js'));
(async()=>{
 const {createDosConfig}=await import(require('node:url').pathToFileURL(path.join(root,'src/emulators/browser-dos.js')));
 const emulators=global.emulators;
 emulators.pathPrefix=path.join(root,'src/vendor/js-dos/');
 const ci=await emulators.dosboxNode([{path:'KEYPROOF.COM',contents:new Uint8Array(fs.readFileSync(path.join(root,'src/programs/dos/KEYPROOF.COM')))},createDosConfig('KEYPROOF.COM')]);
 let stdout='',frames=0,hashes=new Set();
 ci.events().onStdout(line=>{stdout+=line;});
 ci.events().onFrame((rgb,rgba)=>{frames++;hashes.add(crypto.createHash('sha256').update(rgb||rgba).digest('hex'));});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async fn=>{for(let i=0;i<200;i++){if(fn())return;await wait(25);}throw new Error('Timeout waiting for DOS output: '+stdout);};
 await until(()=>stdout.includes('SECOND LIFE'));
 ci.sendKeyEvent(65,true);await wait(40);ci.sendKeyEvent(65,false);
 await until(()=>stdout.includes('0x61'));
 ci.sendKeyEvent(340,true);ci.sendKeyEvent(66,true);await wait(40);ci.sendKeyEvent(66,false);ci.sendKeyEvent(340,false);
 await until(()=>stdout.includes('0x42'));
 ci.sendKeyEvent(257,true);await wait(40);ci.sendKeyEvent(257,false);
 await until(()=>stdout.includes('0x0D'));
 await wait(100);
 assert(frames>0);assert(hashes.size>1);assert.equal(ci.width(),640);assert.equal(ci.height(),400);
 ci.pause();await wait(50);ci.resume();
 await ci.exit();
 const result={passed:true,testEnvironment:'Node, actual vendored WASM, direct backend',notVerified:['browser Worker transport','WebGL texture presentation','Android device'],version:emulators.version,frames,distinctFrameHashes:hashes.size,width:640,height:400,stdout,keysTested:['KeyA => 0x61','ShiftLeft + KeyB => 0x42','Enter => 0x0D'],timestamp:new Date().toISOString()};
 fs.mkdirSync(path.join(root,'artifacts/browser-dos'),{recursive:true});fs.writeFileSync(path.join(root,'artifacts/browser-dos/wasm-test.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result,null,2));
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
setTimeout(()=>{console.error('WASM test timed out');process.exit(1);},15000).unref();
