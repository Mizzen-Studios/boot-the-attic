import { DOS_RUNTIME_BUILD } from '../emulators/browser-dos.js';

// Full, official NASM executable in a disposable browser DOSBox WASM Worker.
// This is not a JavaScript opcode subset, a WASM port of NASM, or a build server.
export const NASM_VERSION = '2.16.03';
export const MAX_DOS_SOURCE_BYTES = 32768;
export const MAX_DOS_COM_BYTES = 65280;
const ASSETS = Object.freeze([
  {name:'NASM.EXE',sha256:'7ab5f83057586051a6184d0a0f65cb1bca5db49cdac7727d6946d6891928ac2a'},
  {name:'CWSDPMI.EXE',sha256:'2de899fecaa90632b8b9bdfc0305cb0375e59ae252c37e32d06c1ed3f98a8f44'},
]);
export const DEFAULT_DOS_ASM = `; Genuine NASM syntax, compiled entirely in this browser.
; Edit the banner, Build & run, then type into the live DOS machine.
bits 16
cpu 8086
org 0x100

start:
    push cs
    pop ds
    mov ax, 3
    int 0x10
    mov dx, banner
    mov ah, 9
    int 0x21
again:
    mov ah, 1
    int 0x21
    mov bl, al
    mov dx, result
    mov ah, 9
    int 0x21
    mov al, bl
    mov cl, 4
    shr al, cl
    call nibble
    mov al, bl
    call nibble
    mov dx, newline
    mov ah, 9
    int 0x21
    jmp again
nibble:
    and al, 15
    cmp al, 9
    jbe digit
    add al, 7
digit:
    add al, '0'
    mov dl, al
    mov ah, 2
    int 0x21
    ret
banner:
    db "SECOND LIFE / BROWSER-BUILT DOS",13,10
    db "Full NASM compiler. Real DOSBox CPU. Your source.",13,10
    db "Type a key to calculate its ASCII code.",13,10,13,10,"> $"
result: db "  ASCII = 0x$"
newline: db 13,10,"> $"
`;
const BATCH = `@echo off\r\nCWSDPMI.EXE -p -s-\r\nNASM.EXE -v\r\nNASM.EXE --reproducible --limit-passes 100 --limit-lines 100000 -f bin -o PROGRAM.COM -Z ERRORS.TXT PROGRAM.ASM\r\nif errorlevel 1 goto failed\r\necho OK>BUILD.OK\r\ngoto done\r\n:failed\r\necho FAIL>BUILD.ERR\r\n:done\r\necho __SECOND_LIFE_BUILD_DONE__\r\n`;
const CONFIG = `[dosbox]\nmemsize=16\n[cpu]\ncore=normal\ncputype=auto\ncycles=100000\n[mixer]\nnosound=true\n[sblaster]\nsbtype=none\n[dos]\nkeyboardlayout=none\n[ipx]\nipx=false\n[autoexec]\n@echo off\nmount c .\nc:\nBUILD.BAT\n`;
const abortError = () => Object.assign(new Error('DOS compilation cancelled.'), {name:'AbortError', diagnostics:['Compilation cancelled.']});
const errorWithDiagnostics = (message, diagnostics=[message]) => Object.assign(new Error(message), {diagnostics});
const hex = buffer => Array.from(new Uint8Array(buffer),b=>b.toString(16).padStart(2,'0')).join('');
const digest = async bytes => {
  if(!globalThis.crypto?.subtle)throw errorWithDiagnostics('Compilation needs HTTPS or localhost for source/binary hash verification.');
  return hex(await crypto.subtle.digest('SHA-256',bytes));
};
const loadRuntime = async () => {await import('../vendor/js-dos/emulators.js');return globalThis.emulators;};
const fetchAsset = async (name,signal) => {
  const response=await fetch(new URL('../vendor/nasm/'+name,import.meta.url),{signal,cache:'force-cache'});
  if(!response.ok)throw errorWithDiagnostics(`Could not load local ${name} (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
};

export function createBrowserNasmCompiler({onStatus=()=>{},loadEmulators=loadRuntime,
  fetchFile=fetchAsset,createWorker=url=>new Worker(url),
  workerUrl=new URL('../vendor/js-dos/wdosbox.js',import.meta.url)}={}) {
  let operation=null,disposed=false;
  function emit(state,detail){try{onStatus({state,detail});}catch{/* Consumer errors cannot strand the Worker. */}}
  function cancel(){operation?.finish(abortError());}
  async function compile(source,{signal,timeoutMs=15000}={}) {
    if(disposed)throw errorWithDiagnostics('The DOS compiler has been disposed.');
    if(operation)throw errorWithDiagnostics('A DOS build is already in progress.');
    if(typeof source!=='string')throw errorWithDiagnostics('NASM source must be text.');
    const sourceBytes=new TextEncoder().encode(source);
    if(sourceBytes.length<1||sourceBytes.length>MAX_DOS_SOURCE_BYTES)throw errorWithDiagnostics('NASM source must contain 1–32,768 UTF-8 bytes.');
    if(signal?.aborted)throw abortError();
    if(!Number.isFinite(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw errorWithDiagnostics('Build timeout must be 1–60,000 ms.');
    const controller=new AbortController();
    let resolve,reject;
    const outcome=new Promise((r,j)=>{resolve=r;reject=j;});
    const op={worker:null,ci:null,active:true,finishing:false,timer:null,interval:null,checking:null,stdout:'',sourceSha256:null,
      finish(error,result){
        if(!op.active)return;
        op.active=false;clearTimeout(op.timer);clearInterval(op.interval);controller.abort();
        signal?.removeEventListener('abort',onAbort);op.worker?.terminate();op.worker=null;op.ci=null;
        if(operation===op)operation=null;
        emit(error?(error.name==='AbortError'?'cancelled':'error'):'complete',error?.message);
        if(error)reject(error);else resolve(result);
      }
    };
    const onAbort=()=>op.finish(abortError());
    operation=op;signal?.addEventListener('abort',onAbort,{once:true});
    op.timer=setTimeout(()=>op.finish(errorWithDiagnostics('NASM build timed out. Its browser worker was terminated.')),timeoutMs);
    const current=()=>{if(!op.active)throw abortError();};
    emit('loading','Loading verified NASM and browser DOSBox files.');
    async function inspectFiles(){
      if(op.checking)return op.checking;
      op.checking=(async()=>{
        current();const tree=await op.ci.fsTree();current();
        const files=new Map((tree.nodes||[]).map(f=>[f.name.toUpperCase(),f]));
        if((files.get('PROGRAM.COM')?.size||0)>MAX_DOS_COM_BYTES)throw errorWithDiagnostics('Compiled output exceeds the 65,280-byte DOS .COM limit.');
        if((files.get('ERRORS.TXT')?.size||0)>131072)throw errorWithDiagnostics('NASM diagnostics exceeded the build limit.');
        if((files.get('CWSDPMI.SWP')?.size||0)>0)throw errorWithDiagnostics('The build attempted to use unsupported swap storage.');
        return files;
      })();
      try{return await op.checking;}finally{op.checking=null;}
    }
    async function collect(){
      if(!op.active||op.finishing)return;
      op.finishing=true;clearInterval(op.interval);
      try{
        const files=await inspectFiles();current();
        const raw=files.has('ERRORS.TXT')?await op.ci.fsReadFile('ERRORS.TXT'):new Uint8Array();current();
        const diagnostics=new TextDecoder().decode(raw).replace(/\r\n/g,'\n').split('\n').filter(Boolean);
        if(!op.stdout.includes('NASM version '+NASM_VERSION+' '))throw errorWithDiagnostics('The expected NASM version did not run.',diagnostics);
        if(!files.has('BUILD.OK')||files.has('BUILD.ERR'))throw errorWithDiagnostics('NASM could not assemble this source.',diagnostics.length?diagnostics:['NASM returned an error without diagnostics.']);
        if(!files.has('PROGRAM.COM')||!files.get('PROGRAM.COM').size)throw errorWithDiagnostics('NASM did not produce a non-empty DOS .COM file.',diagnostics);
        const program=new Uint8Array(await op.ci.fsReadFile('PROGRAM.COM'));current();
        if(program.length>MAX_DOS_COM_BYTES)throw errorWithDiagnostics('Compiled output exceeds the 65,280-byte DOS .COM limit.');
        const binarySha256=await digest(program);current();
        op.finish(null,{program,diagnostics,sourceSha256:op.sourceSha256,binarySha256,
          compilerVersion:'NASM '+NASM_VERSION+' (official DOS build in browser DOSBox WASM)',syntax:'nasm',filename:'PROGRAM.COM'});
      }catch(error){op.finish(error);}
    }
    (async()=>{
      const [emulators,assets,sourceSha256]=await Promise.all([loadEmulators(),Promise.all(ASSETS.map(async asset=>{
        const contents=await fetchFile(asset.name,controller.signal);current();
        if(await digest(contents)!==asset.sha256)throw errorWithDiagnostics(`Integrity check failed for ${asset.name}.`);
        return {path:asset.name,contents:contents.slice()};
      })),digest(sourceBytes)]);
      current();op.sourceSha256=sourceSha256;
      if(emulators?.version!==DOS_RUNTIME_BUILD||typeof emulators.backend!=='function')throw errorWithDiagnostics('The pinned DOSBox build is missing or mismatched.');
      const sessionId='second-life-nasm-'+Date.now()+'-'+Math.random().toString(16).slice(2);
      const worker=createWorker(workerUrl);op.worker=worker;
      let handler=null;const queue=[];
      const transport={sessionId,
        sendMessageToServer(name,props,transfer){if(op.active)worker.postMessage({name,props},transfer||[]);},
        initMessageHandler(next){handler=next;for(const msg of queue)handler(msg.name,msg.props);queue.length=0;},
        exit(){if(op.active)op.finish(errorWithDiagnostics('The compiler runtime exited before completing the build.'));}
      };
      worker.onmessage=({data})=>{if(!op.active||!data?.name)return;try{if(handler)handler(data.name,data.props);else queue.push(data);}catch(error){op.finish(error);}};
      worker.onerror=event=>{event.preventDefault?.();op.finish(errorWithDiagnostics(event.message||'The compiler worker failed.'));};
      worker.onmessageerror=()=>op.finish(errorWithDiagnostics('The compiler worker returned an unreadable message.'));
      const init=[...assets,{path:'PROGRAM.ASM',contents:sourceBytes},{path:'BUILD.BAT',contents:new TextEncoder().encode(BATCH)},CONFIG];
      const ready=emulators.backend(init,transport);worker.postMessage({name:'wc-install',props:{sessionId}});
      const ci=await ready;current();op.ci=ci;ci.mute();emit('assembling','Running the full NASM compiler in your browser.');
      const events=ci.events();
      events.onMessage((type,...args)=>{if(type==='error'&&args.join(' ').startsWith('[panic]'))op.finish(errorWithDiagnostics(args.join(' ')));});
      current();
      op.interval=setInterval(()=>{if(op.active&&!op.finishing)inspectFiles().catch(error=>op.finish(error));},80);
      events.onStdout(text=>{if(!op.active)return;op.stdout=(op.stdout+String(text)).slice(-32768);if(op.stdout.includes('__SECOND_LIFE_BUILD_DONE__'))collect();});
    })().catch(error=>op.finish(error));
    return outcome;
  }
  function dispose(){cancel();disposed=true;}
  return {compile,cancel,dispose,get busy(){return operation!==null;}};
}
export async function compileDos(source,options={}) {
  const compiler=createBrowserNasmCompiler();
  try{return await compiler.compile(source,options);}finally{compiler.dispose();}
}
