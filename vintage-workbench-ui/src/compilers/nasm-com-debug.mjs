// Initial DOS debugger source contract: one flat 8086 COM section, ORG 100h.
// A NASM listing is evidence only after each row matches the linked bytes.
export const DOS_DEBUG_FORMAT='nasm-com-lines-v1';
const label=/^\s*(?:[A-Za-z_.$?@][\w.$?@]*\s*:\s*)?/;
const directive=/^(?:absolute|segment|section|align|alignb|struc|endstruc|istruc|iend|at|incbin|macro|group|use16|use32|use64|bits|org|cpu|res[bwdqtopyz]|times)(?:\s|$)/i;
const opcode=/^(?:adc|add|and|call|cbw|clc|cld|cli|cmc|cmp|cmpsb|cmpsw|cwd|daa|das|dec|div|hlt|idiv|imul|in|inc|int|int3|into|iret|j[a-z]{1,4}|lahf|lds|lea|les|lock|lodsb|lodsw|loop(?:e|ne|z|nz)?|mov|movsb|movsw|mul|neg|nop|not|or|out|pop|popf|push|pushf|rcl|rcr|rep(?:e|ne|z|nz)?|ret|retf|retn|rol|ror|sahf|sal|sar|sbb|scasb|scasw|shl|shr|stc|std|sti|stosb|stosw|sub|test|wait|xchg|xlat|xor)(?:\s|$)/i;
const origin=/^org\s+(?:0x0*100|\$0*100|0*100h|0*256)\s*$/i;
/** @returns {{format:string,locations:[number,number,number][]}|null} */
export function parseDosComDebug(listing,source,program){
  if(typeof listing!=='string'||listing.length>262144||typeof source!=='string'||
     !(program instanceof Uint8Array)||program.length<1||program.length>0xff00)return null;
  const lines=source.replace(/\r\n/g,'\n').split('\n');
  let origins=0;
  for(const line of lines){
    const trimmed=line.replace(label,'').split(';',1)[0].trim();
    if(trimmed.startsWith('%')||trimmed.startsWith('['))return null;
    if(origin.test(trimmed)){if(++origins!==1)return null;continue;}
    if(/^(?:bits\s+16|cpu\s+8086)$/i.test(trimmed))continue;
    if(directive.test(trimmed))return null;
  }
  if(origins!==1)return null;
  /** @type {[number,number,number][]} */
  const locations=[];
  let end=0,lastLine=0,lastWasInstruction=false;
  for(const row of listing.split(/\r?\n/)){
    if(!row.trim())continue;
    const lineNo=Number(row.slice(0,6).trim());
    if(!Number.isInteger(lineNo)||lineNo<1||lineNo<lastLine||lineNo>lines.length)return null;
    if(lineNo===lastLine){if(lastWasInstruction||row.slice(40).trim())return null;continue;}
    lastLine=lineNo;
    const original=lines[lineNo-1].trim();
    if(row.slice(40).trim()!==original)return null;
    const content=original.replace(label,'').split(';',1)[0].trim();
    lastWasInstruction=opcode.test(content);if(!lastWasInstruction)continue;
    const info=/^\s+(\d+) ([0-9A-F]{8}) ((?:[0-9A-F]{2}|\[[0-9A-F]{4}\])+)\s*$/i.exec(row.slice(0,40));
    if(!info||Number(info[1])!==lineNo)return null;
    const offset=Number.parseInt(info[2],16),bytes=[];
    for(const match of info[3].matchAll(/[0-9A-F]{2}|\[([0-9A-F]{2})([0-9A-F]{2})\]/gi)){
      if(match[1]){
        // NASM lists a section-relative 16-bit relocation in brackets, while
        // the final flat COM contains ORG + that little-endian value.
        const word=Number.parseInt(match[1],16)+(Number.parseInt(match[2],16)<<8)+0x100;
        bytes.push(word&255,(word>>8)&255);
      }else bytes.push(Number.parseInt(match[0],16));
    }
    const width=bytes.length;
    if(width<1||width>15||offset<end||offset+width>program.length||
       bytes.some((byte,i)=>program[offset+i]!==byte))return null;
    locations.push([0x100+offset,lineNo,width]);end=offset+width;
  }
  return locations.length&&locations[0][0]===0x100?{format:DOS_DEBUG_FORMAT,locations}:null;
}
