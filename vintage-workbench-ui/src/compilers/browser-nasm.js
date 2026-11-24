import {parseDosComDebug} from './nasm-com-debug.mjs';
import {createDosSession,sha256,fetchDosAsset,abortError} from '../emulators/v86-dos-session.js';
import {DOS_CONFIG} from '../emulators/browser-dos.js';
import {unsupportedSourceAccess} from '../workspace-source.mjs';
export const NASM_VERSION='2.16.03';
export const MAX_DOS_SOURCE_BYTES=32768,MAX_DOS_COM_BYTES=65280;
const ASSETS=[['NASM.EXE','7ab5f83057586051a6184d0a0f65cb1bca5db49cdac7727d6946d6891928ac2a'],['CWSDPMI.EXE','2de899fecaa90632b8b9bdfc0305cb0375e59ae252c37e32d06c1ed3f98a8f44']];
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
    db "Full NASM compiler. Real v86 CPU. Your source.",13,10
    db "Type a key to calculate its ASCII code.",13,10,13,10,"> $"
result: db "  ASCII = 0x$"
newline: db 13,10,"> $"
`;
const BATCH='@echo off\r\nCWSDPMI.EXE -p -s-\r\nNASM.EXE -v >VERSION.TXT\r\nNASM.EXE --reproducible --limit-passes 100 --limit-lines 100000 -f bin -o PROGRAM.COM -Z ERRORS.TXT PROGRAM.ASM\r\nif errorlevel 1 goto failed\r\necho OK>BUILD.OK\r\ngoto done\r\n:failed\r\necho FAIL>BUILD.ERR\r\n:done\r\necho DONE>DONE.TXT\r\n';
const errorWithDiagnostics=(message,diagnostics=[message])=>Object.assign(Error(message),{diagnostics});
const textFile=(name,text)=>({name,contents:new TextEncoder().encode(text)});
export function createBrowserNasmCompiler({onStatus=()=>{},fetchFile=(name,signal)=>fetchDosAsset('nasm/'+name,signal),...dependencies}={}){
 let operation=null,disposed=false;const emit=(state,detail)=>{try{onStatus({state,detail});}catch{}};
 function cancel(){operation?.finish(abortError());}
 async function compile(source,{signal,timeoutMs=20000,debug=false}={}){
  if(disposed)throw errorWithDiagnostics('The DOS compiler has been disposed.');if(operation)throw errorWithDiagnostics('A DOS build is already in progress.');if(typeof source!=='string')throw errorWithDiagnostics('NASM source must be text.');
  const sourceBytes=new TextEncoder().encode(source);if(sourceBytes.length<1||sourceBytes.length>MAX_DOS_SOURCE_BYTES)throw errorWithDiagnostics('NASM source must contain 1–32,768 UTF-8 bytes.');if(signal?.aborted)throw abortError();if(!Number.isFinite(timeoutMs)||timeoutMs<1||timeoutMs>60000)throw errorWithDiagnostics('Build timeout must be 1–60,000 ms.');
  const unsupported=unsupportedSourceAccess(source,'dos');if(unsupported)throw errorWithDiagnostics(`PROGRAM.ASM:${unsupported.line}: ${unsupported.message}`);
  const controller=new AbortController();let resolve,reject;const result=new Promise((a,b)=>{resolve=a;reject=b;});
  const op={active:true,session:null,timer:null,poll:null,checking:false,finish(error,value){if(!op.active)return;op.active=false;clearTimeout(op.timer);clearInterval(op.poll);controller.abort();signal?.removeEventListener('abort',onAbort);op.session?.terminate();if(operation===op)operation=null;emit(error?(error.name==='AbortError'?'cancelled':'error'):'complete',error?.message);error?reject(error):resolve(value);}};
  const onAbort=()=>op.finish(abortError()),current=()=>{if(!op.active)throw abortError();};operation=op;signal?.addEventListener('abort',onAbort,{once:true});op.timer=setTimeout(()=>op.finish(errorWithDiagnostics('NASM build timed out. Its browser worker was terminated.')),timeoutMs);emit('loading','Loading verified local NASM, v86 and FreeDOS files.');
  (async()=>{const [assets,sourceSha256]=await Promise.all([Promise.all(ASSETS.map(async([name,hash])=>{const bytes=await fetchFile(name,controller.signal);current();if(await sha256(bytes)!==hash)throw errorWithDiagnostics('Integrity check failed for '+name+'.');return{name,contents:bytes.slice()};})),sha256(sourceBytes)]);current();
   const session=op.session=createDosSession({...dependencies,onError:e=>op.finish(e)});await session.boot([...assets,textFile('FDCONFIG.SYS',DOS_CONFIG),textFile('AUTOEXEC.BAT',debug?BATCH.replace('-o PROGRAM.COM','-l PROGRAM.LST -o PROGRAM.COM'):BATCH),{name:'PROGRAM.ASM',contents:sourceBytes}],{render:false});current();emit('assembling','Running official NASM in the browser FreeDOS guest.');
   op.poll=setInterval(async()=>{if(!op.active||op.checking)return;op.checking=true;try{const files=new Map((await session.files()).map(f=>[f.name,f]));current();
    if((files.get('PROGRAM.COM')?.size||0)>MAX_DOS_COM_BYTES)throw errorWithDiagnostics('Compiled output exceeds the 65,280-byte DOS .COM limit.');if((files.get('ERRORS.TXT')?.size||0)>131072)throw errorWithDiagnostics('NASM diagnostics exceeded the build limit.');if((files.get('CWSDPMI.SWP')?.size||0)>0)throw errorWithDiagnostics('The build attempted unsupported swap storage.');if(!files.has('DONE.TXT'))return;
    const raw=files.has('ERRORS.TXT')?await session.read('ERRORS.TXT',131072):new Uint8Array();current();const diagnostics=new TextDecoder().decode(raw).replace(/\r\n/g,'\n').split('\n').filter(Boolean);
    const version=files.has('VERSION.TXT')?new TextDecoder().decode(await session.read('VERSION.TXT',4096)):'';current();if(!version.includes('NASM version '+NASM_VERSION+' '))throw errorWithDiagnostics('The expected NASM version did not run.',diagnostics);
    if(!files.has('BUILD.OK')||files.has('BUILD.ERR'))throw errorWithDiagnostics('NASM could not assemble this source.',diagnostics.length?diagnostics:['NASM returned an error without diagnostics.']);if(!files.get('PROGRAM.COM')?.size)throw errorWithDiagnostics('NASM did not produce a non-empty DOS .COM file.',diagnostics);
    const program=await session.read('PROGRAM.COM',MAX_DOS_COM_BYTES);current();const listing=debug&&files.get('PROGRAM.LST')?.size<=262144?new TextDecoder().decode(await session.read('PROGRAM.LST',262144)):null;const binarySha256=await sha256(program);current();op.finish(null,{program,debugInfo:debug?parseDosComDebug(listing,source,program):null,diagnostics,sourceSha256,binarySha256,compilerVersion:'NASM '+NASM_VERSION+' (official DOS build in browser v86 + FreeDOS)',syntax:'nasm',filename:'PROGRAM.COM'});
   }catch(e){op.finish(e);}finally{op.checking=false;}},80);
  })().catch(e=>op.finish(e));return result;
 }
 function dispose(){cancel();disposed=true;}return{compile,cancel,dispose,get busy(){return operation!==null;}};
}
export async function compileDos(source,options={}){const compiler=createBrowserNasmCompiler();try{return await compiler.compile(source,options);}finally{compiler.dispose();}}
