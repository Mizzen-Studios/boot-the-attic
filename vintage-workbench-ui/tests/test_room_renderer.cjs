'use strict';
// Actual configuration/retry function, deterministic renderer and DOM doubles.
// No GPU or physical-browser verification is implied.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/room-scene.js'),'utf8');
const helper=source.slice(source.indexOf('function createCompatibleRenderer'),source.indexOf('/** Local geometry'));
function run(compact,failedAttempts){
 const attempts=[],canvases=[];
 const document={createElement(){const handlers={};const canvas={handlers,removed:false,addEventListener:(k,f)=>handlers[k]=f,removeEventListener:k=>delete handlers[k],remove(){this.removed=true;}};canvases.push(canvas);return canvas;}};
 class Renderer{constructor(options){attempts.push(options);if(attempts.length<=failedAttempts){options.canvas.handlers.webglcontextcreationerror({statusMessage:'GPU context allocation refused'});throw new Error('Error creating WebGL context.');}this.domElement=options.canvas;}}
 const context=vm.createContext({document});vm.runInContext(helper,context);
 let result,error;try{result=context.createCompatibleRenderer(Renderer,compact);}catch(e){error=e;}
 return {attempts,canvases,result,error};
}
let e=run(false,0);assert.equal(e.attempts.length,1);assert.equal(e.attempts[0].antialias,true);assert.equal(e.attempts[0].powerPreference,'default');assert.equal(e.result.reduced,false);
e=run(false,1);assert.equal(e.attempts.length,2);assert.equal(e.attempts[1].antialias,false);assert.equal(e.attempts[1].powerPreference,'low-power');assert.equal(e.result.reduced,true);assert.notEqual(e.canvases[0],e.canvases[1]);assert.equal(e.canvases[0].removed,true);assert.equal(Object.keys(e.canvases[0].handlers).length,0);
e=run(true,0);assert.equal(e.attempts[0].antialias,false);assert.equal(e.result.reduced,true);
e=run(true,2);assert.equal(e.attempts.length,2);assert.equal(e.error.name,'WebGLContextError');assert.match(e.error.message,/Error creating WebGL context/);assert.match(e.error.message,/GPU context allocation refused/);assert.ok(e.canvases.every(c=>c.removed&&Object.keys(c.handlers).length===0));
console.log('Renderer retry: desktop, phone, no-MSAA retry, exact browser cause and bounded failure cleanup passed. Deterministic doubles, not browser/GPU QA.');
