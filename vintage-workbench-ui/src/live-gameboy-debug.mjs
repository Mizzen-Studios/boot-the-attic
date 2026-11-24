import {parseRGBDSSymbols,SYMBOL_FORMAT} from './compilers/rgbds-symbols.mjs';

/** Exact instruction locations for unbanked RGBDS builds only. */
export function createLiveGameBoyLineMap(build) {
  const locations=new Map();
  if(build?.program?.length!==32768||build.program[0x147]!==0||
     build.debugInfo?.format!==SYMBOL_FORMAT||!Array.isArray(build.lineMap))return locations;
  try {
    const {lines}=parseRGBDSSymbols(build.debugInfo.symbols);
    const ambiguous=new Set(),source=typeof build.source==='string'?build.source.split('\n'):[];
    for(const [line,{address,bank}] of Object.entries(lines)){
      const position=build.lineMap[Number(line)-1];
      if(!position||address>=0x8000||bank!==Number(address>=0x4000))continue;
      if(locations.has(address))ambiguous.add(address);
      else locations.set(address,{...position,source:source[Number(line)-1]?.trim()});
    }
    for(const address of ambiguous)locations.delete(address);
  }catch{locations.clear();}
  return locations;
}
