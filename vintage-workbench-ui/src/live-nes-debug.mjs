import {NES_DEBUG_FORMAT} from './compilers/cc65-debug.mjs';
import {createDebugSourceMap,resolveDebugBreakpoints} from './live-debug-source.mjs';

export const createNesDebugSourceMap = build => createDebugSourceMap(build,{format:NES_DEBUG_FORMAT,min:0x8000,max:0xfff9});
export const resolveNesBreakpoints = (text,locations) => resolveDebugBreakpoints(text,locations,{min:0x8000,max:0xffff});
