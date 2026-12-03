// Read ld65's relocated spans, not ca65's pre-link listing offsets.
export const NES_DEBUG_FORMAT='ld65-prg-lines-v1';
export const ATARI2600_DEBUG_FORMAT='ld65-a26-lines-v1';
export const C64_DEBUG_FORMAT='ld65-prg-c64-lines-v1';
export const ATARI800_DEBUG_FORMAT='ld65-a8-xex-lines-v1';
export function parseAtari800DebugLines(text,source){
 return parseCa65CodeLines(text,source,{origin:0x2000,headerBytes:0,end:0xc000,includeSize:true});
}
export function parseC64DebugLines(text,source){
 return parseCa65CodeLines(text,source,{origin:0x080d,headerBytes:14,end:0xa000,includeSize:true});
}
export function parseNesDebugLines(text,source){
 return parseCa65CodeLines(text,source,{origin:0x8000,headerBytes:16,end:0xfffa});
}
export function parseAtari2600DebugLines(text,source){
 return parseCa65CodeLines(text,source,{origin:0xf000,headerBytes:0,end:0xfffa});
}
const mnemonic=/^(?:[A-Za-z_@.][\w@.]*\s*:\s*|:\s*)?(?:adc|and|asl|bcc|bcs|beq|bit|bmi|bne|bpl|brk|bvc|bvs|clc|cld|cli|clv|cmp|cpx|cpy|dec|dex|dey|eor|inc|inx|iny|jmp|jsr|lda|ldx|ldy|lsr|nop|ora|pha|php|pla|plp|rol|ror|rti|rts|sbc|sec|sed|sei|sta|stx|sty|tax|tay|tsx|txa|txs|tya)(?=\s|;|$)/i;
const enc=new TextEncoder();
/** @param {string|undefined} text @param {string} source @param {{origin:number,headerBytes:number,end:number,includeSize?:boolean}} layout */
function parseCa65CodeLines(text,source,{origin,headerBytes,end,includeSize=false}){
 if(typeof text!=='string'||text.length>4_000_000)return [];
 const lines=source.split('\n'), files=new Set(), spans=new Map(), segments=new Map(), entries=[];
 for(const row of text.split('\n')){
  const [type,raw]=row.split('\t');
  if(!raw||!['file','line','seg','span'].includes(type))continue;
  const fields=Object.fromEntries(raw.split(',').map(part=>part.split('=')));
  if(!/^\d+$/.test(fields.id||''))continue;
  if(type==='file'&&fields.name==='"main.asm"'&&Number(fields.size)===enc.encode(source).length)files.add(fields.id);
  else if(type==='seg'&&fields.name==='"CODE"'&&Number(fields.start)>=origin&&Number(fields.ooffs)===headerBytes+Number(fields.start)-origin)segments.set(fields.id,{start:Number(fields.start),size:Number(fields.size)});
  else if(type==='span')spans.set(fields.id,fields);
  else if(type==='line')entries.push(fields);
 }
 const pcs=new Map(), ambiguous=new Set();
 for(const record of entries){
  const line=Number(record.line);
  if(!files.has(record.file)||!Number.isInteger(line)||line<1||!mnemonic.test(lines[line-1]?.trim()||''))continue;
  const span=spans.get(record.span), segment=segments.get(span?.seg);
  if(!segment)continue;
  const start=Number(span.start),size=Number(span.size),pc=segment.start+start;
  if(!Number.isInteger(start)||start<0||!Number.isInteger(size)||size<1||size>3||start+size>segment.size||pc>=end)continue;
  const prior=pcs.get(pc);
  if(prior&&(prior.line!==line||prior.size!==size))ambiguous.add(pc);
  pcs.set(pc,{line,size});
 }
 return [...pcs].filter(([pc])=>!ambiguous.has(pc)).sort(([a],[b])=>a-b).map(([pc,{line,size}])=>includeSize?[pc,line,size]:[pc,line]);
}
