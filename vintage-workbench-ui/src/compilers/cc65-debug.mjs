// Read ld65's relocated spans, not ca65's pre-link listing offsets.
export const NES_DEBUG_FORMAT='ld65-prg-lines-v1';
const mnemonic=/^(?:[A-Za-z_@.][\w@.]*\s*:\s*|:\s*)?(?:adc|and|asl|bcc|bcs|beq|bit|bmi|bne|bpl|brk|bvc|bvs|clc|cld|cli|clv|cmp|cpx|cpy|dec|dex|dey|eor|inc|inx|iny|jmp|jsr|lda|ldx|ldy|lsr|nop|ora|pha|php|pla|plp|rol|ror|rti|rts|sbc|sec|sed|sei|sta|stx|sty|tax|tay|tsx|txa|txs|tya)(?=\s|;|$)/i;
const enc=new TextEncoder();
export function parseNesDebugLines(text,source){
 if(typeof text!=='string'||text.length>4_000_000)return [];
 const lines=source.split('\n'), files=new Set(), spans=new Map(), segments=new Map(), entries=[];
 for(const row of text.split('\n')){
  const [type,raw]=row.split('\t');
  if(!raw||!['file','line','seg','span'].includes(type))continue;
  const fields=Object.fromEntries(raw.split(',').map(part=>part.split('=')));
  if(!/^\d+$/.test(fields.id||''))continue;
  if(type==='file'&&fields.name==='"main.asm"'&&Number(fields.size)===enc.encode(source).length)files.add(fields.id);
  else if(type==='seg'&&fields.name==='"CODE"'&&Number(fields.start)>=0x8000&&Number(fields.ooffs)===16+Number(fields.start)-0x8000)segments.set(fields.id,{start:Number(fields.start),size:Number(fields.size)});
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
  if(!Number.isInteger(start)||start<0||!Number.isInteger(size)||size<1||size>3||start+size>segment.size||pc>=0xfffa)continue;
  if(pcs.has(pc)&&pcs.get(pc)!==line)ambiguous.add(pc);
  pcs.set(pc,line);
 }
 return [...pcs].filter(([pc])=>!ambiguous.has(pc)).sort(([a],[b])=>a-b);
}
