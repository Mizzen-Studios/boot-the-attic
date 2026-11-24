import {NES_DEBUG_FORMAT} from './compilers/cc65-debug.mjs';

export function createNesDebugSourceMap(build){
 const locations=new Map();
 if(build?.debugInfo?.format!==NES_DEBUG_FORMAT||!Array.isArray(build.debugInfo.locations)||
    !Array.isArray(build.lineMap)||typeof build.source!=='string')return locations;
 const source=build.source.split('\n');
 for(const pair of build.debugInfo.locations){
  if(!Array.isArray(pair))continue;
  const [address,line]=pair,position=build.lineMap[line-1];
  if(Number.isInteger(address)&&address>=0x8000&&address<0xfffa&&Number.isInteger(line)&&position)
    locations.set(address,{...position,source:source[line-1]?.trim()||''});
 }
 return locations;
}

/** Fail the whole set before applying any new breakpoint. */
export function resolveNesBreakpoints(text,locations){
 const fields=text.trim().split(/\s*,\s*/).filter(Boolean);
 const addresses=new Set();
 for(const field of fields){
  if(/^(?:\$|0x)?[89a-f][0-9a-f]{3}$/i.test(field)){
   addresses.add(Number.parseInt(field.replace(/^\$/,''),16));
  }else{
   const match=/^(.+):([1-9][0-9]*)$/.exec(field);
   const pcs=match?[...locations].filter(([,p])=>p.path.toLowerCase()===match[1].toLowerCase()&&p.line===Number(match[2])).map(([pc])=>pc):[];
   if(!pcs.length)throw new Error(match?'No instruction maps to that file and line in the running build.':'Use comma-separated PRG hex addresses or file:line.');
   for(const pc of pcs)addresses.add(pc);
  }
  if(addresses.size>32)throw new Error('Up to 32 executable addresses can be armed.');
 }
 return [...addresses];
}
