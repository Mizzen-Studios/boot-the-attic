import {workspaceFiles, workspaceEntry} from './project-state.js';

// This is a bounded source-language gate, not a replacement assembler or an OS
// sandbox. Literal workspace includes have already disappeared before it runs.
// NASM's token synthesis is deliberately outside the supported workspace lane:
// allowing it could hide an INCBIN / %include from the source-language gate.
export function unsupportedSourceAccess(source, machineId) {
  const lines=String(source).split(/\r?\n/);
  for(let index=0;index<lines.length;index++) {
    const first=index;let line=lines[index];
    // NASM joins escaped physical lines before stripping comments or tokens.
    if(machineId==='dos')while(/\\[\t ]*$/.test(line)&&index+1<lines.length)line=line.replace(/\\[\t ]*$/,'')+lines[++index];
    const quoted=machineId==='dos'?/"[^"]*"|'[^']*'|`(?:\\.|[^`\\])*`|;[^\r\n]*/g:/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|;[^\r\n]*/g;
    const code=line.replace(quoted,' ');
    if(/\b(?:include|incbin)\b|\.(?:macpack)\b|%(?:pathsearch|depend|use)\b/i.test(code))return {line:first+1,message:'External, binary or dynamic includes are unsupported. Use only a standalone literal workspace include with a double-quoted relative path.'};
    if(machineId==='dos' && (/%(?:[+\-\[\{!]|\*?\?)/.test(code) || /%(?:i?deftok|i?defalias)\b/i.test(code) || /%[A-Za-z_][A-Za-z0-9_?]*[\t ]*\(/.test(code) || /[A-Za-z0-9_.$#@~?%]%\d+|%\d+[A-Za-z_.$#@~?%]/.test(code)))return {line:first+1,message:'NASM dynamic token construction is unsupported in this file-only build lane. Ordinary macros and arithmetic repetition are supported; generated tokens could hide external file access.'};
  }
  return null;
}

/** Explicit, bounded literal text includes. The result, not the active tab,
 * goes through the real target assembler. No host filesystem or binary assets. */
export function prepareWorkspaceBuild(project, mainPath='main.asm') {
  const files=workspaceFiles(project,mainPath), entry=workspaceEntry(project,mainPath);
  const byPath=new Map(files.map(file=>[file.path.toLowerCase(),file]));
  const directive=project.machineId==='dos'?'%include':['nes','c64','atari2600','atari'].includes(project.machineId)?'.include':'include';
  const pattern=new RegExp('^\\s*'+directive.replace('.','\\.').replace('%','%')+'\\s+"([^"\\r\\n]+)"\\s*(?:;.*)?$','i');
  const output=[],lineMap=[],used=new Map();let size=0;
  function visit(file, stack=[]) {
    if(stack.includes(file.id))throw new Error(`Workspace include cycle: ${[...stack,file.id].map(id=>files.find(f=>f.id===id)?.path).join(' → ')}`);
    if(stack.length>=24)throw new Error('Workspace include nesting exceeds 24 files.');
    used.set(file.id,file);
    const lines=file.source.split('\n');
    for(let index=0;index<lines.length;index++){
      const line=lines[index], include=pattern.exec(line);
      if(include){
        const name=include[1];
        if(!/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[A-Za-z0-9]{1,8}$/.test(name))throw new Error(`${file.path}:${index+1}: Include paths must be safe relative workspace paths.`);
        const directory=file.path.includes('/')?file.path.slice(0,file.path.lastIndexOf('/')+1):'';
        const target=byPath.get((directory+name).toLowerCase()) || byPath.get(name.toLowerCase());
        if(!target)throw new Error(`${file.path}:${index+1}: Missing workspace include "${name}".`);
        visit(target,[...stack,file.id]);
      }else{
        size+=line.length+1;if(size>32769)throw new Error(`${file.path}:${index+1}: Expanded build exceeds 32768 bytes.`);
        output.push(line);lineMap.push({fileId:file.id,path:file.path,line:index+1});
      }
    }
  }
  visit(entry);
  const source=output.join('\n');if(source.length>32768)throw new Error('Expanded build exceeds 32768 bytes.');
  const unsupported=unsupportedSourceAccess(source,project.machineId);
  if(unsupported){const at=lineMap[unsupported.line-1];throw new Error(`${at.path}:${at.line}: ${unsupported.message}`);}
  const dependencies=[...used.values()].map(({id,path,source})=>({id,path,source}));
  const identity=JSON.stringify({machineId:project.machineId,entryFileId:entry.id,files:dependencies});
  return Object.freeze({source,identity,entry:Object.freeze({id:entry.id,path:entry.path}),dependencies:Object.freeze(dependencies.map(({id,path})=>Object.freeze({id,path}))),lineMap:Object.freeze(lineMap.map(Object.freeze)),directive});
}
export function workspaceBuildCurrent(build, project, mainPath) {
  if(!build || build.source===null)return false;
  try{return build.workspaceIdentity ? build.workspaceIdentity===prepareWorkspaceBuild(project,mainPath).identity : build.source===project.source;}catch{return false;}
}
const assemblerLocationPattern=()=>/(?<![\w.\/\\-])(?:main\.asm|PROGRAM\.ASM)(?::(\d+)|\((\d+)\))/gi;
export function mapWorkspaceDiagnostics(value, lineMap=[]) {
  return String(value).replace(assemblerLocationPattern(),(whole,colon,parenthesis)=>{
    const position=lineMap[Number(colon||parenthesis)-1];return position?`${position.path}:${position.line}`:whole;
  });
}

/** First actionable source location in raw compiler diagnostics. Only the
 * assembler's own virtual name (main.asm or PROGRAM.ASM, as `name:line` or
 * `name(line)`) is recognized, and only a captured lineMap entry can resolve it.
 * Texts are scanned in the order given, matches left to right. The input is not
 * modified. Returns a frozen {fileId, path, line} or null. */
export function firstWorkspaceDiagnosticLocation(values, lineMap=[]) {
  if(!Array.isArray(lineMap)||!lineMap.length)return null;
  const texts=Array.isArray(values)?values:[values];
  const pattern=assemblerLocationPattern();
  for(const text of texts){
    if(typeof text!=='string')continue;
    for(const match of text.matchAll(pattern)){
      const number=Number(match[1]||match[2]);
      if(!Number.isSafeInteger(number)||number<1)continue;
      const position=lineMap[number-1];
      if(position&&typeof position.fileId==='string'&&position.fileId&&typeof position.path==='string'&&position.path&&Number.isSafeInteger(position.line)&&position.line>=1)
        return Object.freeze({fileId:position.fileId,path:position.path,line:position.line});
    }
  }
  return null;
}

export const MAX_BUILD_PROBLEMS=8;
const verifiedPosition=(lineMap,number)=>{
  if(!Number.isSafeInteger(number)||number<1)return null;
  const position=lineMap[number-1];
  return position&&typeof position.fileId==='string'&&position.fileId&&typeof position.path==='string'&&position.path&&Number.isSafeInteger(position.line)&&position.line>=1?position:null;
};
const problemKind=word=>/^(?:warning|note)$/i.test(word)?word.toLowerCase():'error';
const problemText=value=>String(value).trim().replace(/\s+/g,' ').slice(0,160);

/** Ordered, de-duplicated source problems from raw assembler diagnostics.
 * Recognizes `main.asm:6: Error: …` / `PROGRAM.ASM(6): error: …` lines and RGBDS
 * blocks (`error: …` followed by `    at main.asm(6)`). Only a captured lineMap
 * entry can resolve a location. Real errors win over warnings and notes; if
 * there are no errors, whatever was found is returned. At most
 * MAX_BUILD_PROBLEMS frozen {kind, message, fileId, path, line} items. */
export function workspaceDiagnosticProblems(values, lineMap=[]) {
  return workspaceDiagnosticReport(values,lineMap).problems;
}
export const MAX_DIAGNOSTIC_LINES=1000;
/** Same problems as workspaceDiagnosticProblems plus `truncated`: true when the
 * list cap, the 1000-line scan limit, or error-over-warning filtering may have
 * left recognizable problems out. Raw diagnostics stay the full record. */
export function workspaceDiagnosticReport(values, lineMap=[]) {
  if(!Array.isArray(lineMap)||!lineMap.length)return Object.freeze({problems:Object.freeze([]),truncated:false});
  const texts=Array.isArray(values)?values:[values],seen=new Set(),found=[];
  let scanned=0,block=null,scanLimited=false;
  const add=(kind,position,message)=>{
    const key=[kind,position.fileId,position.line,message].join('\0');
    if(seen.has(key))return;
    seen.add(key);found.push({kind,position,message});
  };
  scan:for(const text of texts){
    if(typeof text!=='string')continue;
    for(const full of text.split(/\r?\n/)){
      if(++scanned>MAX_DIAGNOSTIC_LINES){scanLimited=true;break scan;}
      const raw=full.slice(0,500);
      if(!raw.trim()||/^\s*(?:<-|->)/.test(raw))continue;
      const location=assemblerLocationPattern().exec(raw);
      const header=/^\s*(fatal error|error|warning|note)\s*:\s*(.*)$/i.exec(raw);
      if(header){
        const position=location&&verifiedPosition(lineMap,Number(location[1]||location[2]));
        if(position){block=null;add(problemKind(header[1]),position,problemText(header[2]));}
        else block={kind:problemKind(header[1]),message:problemText(header[2])};
        continue;
      }
      if(!location)continue;
      const position=verifiedPosition(lineMap,Number(location[1]||location[2]));
      if(!position)continue;
      const rest=raw.slice(location.index+location[0].length);
      const labeled=/^(?::\d+)?\s*:?\s*(fatal error|error|warning|note)\b\s*:?\s*(.*)$/i.exec(rest);
      if(labeled){block=null;add(problemKind(labeled[1]),position,problemText(labeled[2]));}
      else if(block){add(block.kind,position,block.message);block=null;}
      else if(!/^\s*at\b/i.test(raw))add('error',position,problemText(rest.replace(/^[\s:\-]+/,'')));
    }
  }
  const errors=found.filter(item=>item.kind==='error');
  const shown=errors.length?errors:found;
  const truncated=scanLimited||shown.length>MAX_BUILD_PROBLEMS||shown.length<found.length;
  return Object.freeze({truncated,problems:Object.freeze(shown.slice(0,MAX_BUILD_PROBLEMS).map(({kind,position,message})=>
    Object.freeze({kind,message,fileId:position.fileId,path:position.path,line:position.line})))});
}

const CPU_INSTRUCTIONS={
  dos:new Set(('aaa aad aam aas adc add and call cbw clc cld cli cmc cmp cmpsb cmpsw cwd daa das dec div hlt idiv imul in inc int into iret ja jae jb jbe jc jcxz je jg jge jl jle jmp jna jnae jnb jnbe jnc jne jng jnge jnl jnle jno jnp jns jnz jo jp jpe jpo js jz lahf lds lea les lodsb lodsw loop loope loopne loopnz loopz mov movsb movsw mul neg nop not or out pop popf push pushf rcl rcr rep repe repne ret retf rol ror sahf sal sar sbb scasb scasw shl shr stc std sti stosb stosw sub test wait xchg xlat xor').split(' ')),
  gameboy:new Set(('adc add and bit call ccf cp cpl daa dec di ei halt inc jp jr ld ldh nop or pop push res ret reti rl rla rlc rlca rr rra rrc rrca rst sbc scf set sla sra srl stop sub swap xor').split(' ')),
  spectrum:new Set(('adc add and bit call ccf cp cpd cpdr cpi cpir cpl daa dec di djnz ei ex exx halt im in inc ind indr ini inir jp jr ld ldd lddr ldi ldir neg nop or otdr otir out outd outi pop push res ret reti retn rl rla rlc rlca rld rr rra rrc rrca rrd rst sbc scf set sla sra srl sub xor').split(' ')),
  mos6502:new Set(('adc and asl bcc bcs beq bit bmi bne bpl brk bvc bvs clc cld cli clv cmp cpx cpy dec dex dey eor inc inx iny jmp jsr lda ldx ldy lsr nop ora pha php pla plp rol ror rti rts sbc sec sed sei sta stx sty tax tay tsx txa txs tya').split(' ')),
};
const DIRECTIVES=new Set(('section include incbin def equ set db dw ds dl rb rw org bits cpu segment byte word dword res reserve align global export import if ifdef ifndef else endif endc macro endm rept endr proc endproc text asciiz').split(' '));
const REGISTERS=new Set(('a b c d e h l af bc de hl sp pc ix iy ax bx cx dx al ah bl bh cl ch dl dh si di bp cs ds es ss x y').split(' '));
/** Lexical presentation only. Text is returned as data, never HTML. */
export function sourceTokens(text, machineId) {
  if(machineId==='text')return [{text,kind:'plain'}];
  const instructions=CPU_INSTRUCTIONS[machineId]||CPU_INSTRUCTIONS.mos6502;
  const tokens=[],pattern=/(;[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\$[0-9a-f]+|\b0x[0-9a-f]+\b|\b\d+(?:[hHbB])?\b|[%\.\#]?[A-Za-z_][A-Za-z0-9_\.]*:?|[^A-Za-z_0-9;"'$%\.\#]+|.)/gi;
  for(const match of text.matchAll(pattern)){
    const value=match[0],word=value.replace(/^[%.#]/,'').replace(/:$/,'').toLowerCase();let kind='plain';
    if(value.startsWith(';'))kind='comment';else if(/^['"]/.test(value))kind='string';else if(/^(?:\$|\d)/.test(value))kind='number';else if(value.endsWith(':'))kind='label';else if(DIRECTIVES.has(word)||/^[%.#]/.test(value))kind='directive';else if(instructions.has(word))kind='instruction';else if(REGISTERS.has(word))kind='register';
    tokens.push({text:value,kind});
  }
  return tokens;
}
