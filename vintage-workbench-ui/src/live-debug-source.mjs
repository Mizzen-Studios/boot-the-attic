export function createDebugSourceMap(build, {format,min,max}){
 const locations=new Map();
 if(build?.debugInfo?.format!==format||!Array.isArray(build.debugInfo.locations)||
    !Array.isArray(build.lineMap)||typeof build.source!=='string')return locations;
 const source=build.source.split('\n');
 for(const pair of build.debugInfo.locations){
  if(!Array.isArray(pair))continue;
  const [address,line,size]=pair,position=build.lineMap[line-1];
  if(Number.isInteger(address)&&address>=min&&address<=max&&Number.isInteger(line)&&position)
    locations.set(address,{...position,...(Number.isInteger(size)&&size>=1&&size<=15?{size}:{}),source:source[line-1]?.trim()||''});
 }
 return locations;
}

/** Fail the whole set before applying any new breakpoint. */
export function resolveDebugBreakpoints(text, locations, {min,max}){
 const fields=text.trim().split(/\s*,\s*/).filter(Boolean);
 const addresses=new Set();
 for(const field of fields){
  if(/^(?:\$|0x)?[0-9a-f]{4}$/i.test(field)){
   const address=Number.parseInt(field.replace(/^\$/,''),16);
   if(address<min||address>max)throw new Error('Address is outside the available breakpoint range.');
   addresses.add(address);
  }else{
   const match=/^(.+):([1-9][0-9]*)$/.exec(field);
   const pcs=match?[...locations].filter(([,p])=>p.path.toLowerCase()===match[1].toLowerCase()&&p.line===Number(match[2])).map(([pc])=>pc):[];
   if(!pcs.length)throw new Error(match?'No instruction maps to that file and line in the running build.':'Use comma-separated four-digit hex addresses or file:line.');
   for(const pc of pcs)addresses.add(pc);
  }
  if(addresses.size>32)throw new Error('Up to 32 executable addresses can be armed.');
 }
 return [...addresses];
}
