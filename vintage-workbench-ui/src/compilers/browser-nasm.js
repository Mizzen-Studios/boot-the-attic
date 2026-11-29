import {abortError} from '../emulators/v86-dos-session.js';
import {createNasmWasiCompiler} from './nasm-wasi-client.mjs';
export {createNasmWasiCompiler};
export const NASM_VERSION='2.16.03';
export const MAX_DOS_SOURCE_BYTES=32768,MAX_DOS_COM_BYTES=65280;
export { DEFAULT_DOS_ASM } from './dos-default-source.mjs';
export async function compileDos(source,options={}){const compiler=createNasmWasiCompiler({onStatus:options.onStatus,createWorker:options.createWorker,abortError});try{return await compiler.compile(source,options);}finally{compiler.dispose();}}
