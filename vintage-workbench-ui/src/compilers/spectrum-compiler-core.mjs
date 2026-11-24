// Original strict, documented Z80 assembler subset. No eval, external includes,
// native binary, or canned output. Two passes produce real Z80 machine code.
import {makeSpectrumSNA} from '../emulators/spectrum-format.mjs';
export const SPECTRUM_DEBUG_FORMAT = 'strict-z80-v1';
const REG = {B:0,C:1,D:2,E:3,H:4,L:5,'(HL)':6,A:7};
const PAIR = {BC:0,DE:1,HL:2,SP:3};
const COND = {NZ:0,Z:1,NC:2,C:3,PO:4,PE:5,P:6,M:7};
const SIMPLE = {NOP:[0],HALT:[0x76],DI:[0xf3],EI:[0xfb],RET:[0xc9],EXX:[0xd9],RLCA:[7],RRCA:[15],RLA:[23],RRA:[31],DAA:[0x27],CPL:[0x2f],SCF:[0x37],CCF:[0x3f],NEG:[0xed,0x44],RETN:[0xed,0x45],RETI:[0xed,0x4d],LDI:[0xed,0xa0],LDIR:[0xed,0xb0],LDD:[0xed,0xa8],LDDR:[0xed,0xb8],CPI:[0xed,0xa1],CPIR:[0xed,0xb1]};
const has = (o,k) => Object.hasOwn(o,k);
export function compileSpectrumInWorker(source) {
  const fail = message => {throw Object.assign(new Error(message),{diagnostics:[message]});};
  if (typeof source !== 'string' || !source.trim()) fail('Enter Z80 assembly source.');
  if (new TextEncoder().encode(source).length > 32768 || /[^\x20-\x7e\t\r\n]/.test(source)) fail('Source must be ASCII and at most 32 KiB.');
  const lines = source.replace(/\r\n?/g,'\n').split('\n').map((raw,i)=>({text:raw.split(';')[0].trim().toUpperCase(),line:i+1}));
  const symbols = new Map(); let origin = 0x8000, pc = origin, pass = 0, emitted = [], current = 1, started = false, originSeen = false, labelSeen = false;
  const err = message => fail(`main.asm:${current}: ${message}`);
  const expression = raw => {
    const text = raw.replace(/\s+/g,'');
    if (!/^(?:[+-]?(?:\$[\dA-F]+|0X[\dA-F]+|%[01]+|\d+|[A-Z_][A-Z_0-9]*))(?:[+-](?:\$[\dA-F]+|0X[\dA-F]+|%[01]+|\d+|[A-Z_][A-Z_0-9]*))*$/.test(text)) err(`Unsupported expression: ${raw}. Use integer/label plus or minus integer/label.`);
    let result = 0;
    for (const part of text.match(/[+-]?[^+-]+/g)) {
      const sign = part[0]==='-'?-1:1, token = part.replace(/^[+-]/,'');
      let value;
      if (/^\$/.test(token)) value = parseInt(token.slice(1),16);
      else if (/^0X/.test(token)) value = parseInt(token.slice(2),16);
      else if (/^%/.test(token)) value = parseInt(token.slice(1),2);
      else if (/^\d+$/.test(token)) value = Number(token);
      else if (symbols.has(token)) value = symbols.get(token);
      else if (!pass) value = 0;
      else err(`Unknown symbol ${token}.`);
      result += sign * value;
    }
    if (!Number.isSafeInteger(result)) err('Expression is outside the safe integer range.');
    return result;
  };
  const byte = s => {const v=expression(s);if(pass && (v < -128 || v > 255))err('Byte is outside -128–255.');return v&255;};
  const word = s => {const v=expression(s);if(pass && (v<0 || v>65535))err('Address/word is outside 0–65535.');return [v&255,v>>8&255];};
  const relative = s => {const v=expression(s)-(pc+2);if(pass&&(v< -128||v>127))err('Relative branch is out of range.');return v&255;};
  const absolute = s => /^\(.+\)$/.test(s) && !['(BC)','(DE)','(HL)','(SP)','(C)','(IX)','(IY)'].includes(s);
  const instruction = (op,a) => {
    const [x,y] = a;
    if (!a.length && has(SIMPLE,op)) return SIMPLE[op];
    if (op==='LD' && a.length===2) {
      if (has(REG,x) && has(REG,y) && !(x==='(HL)'&&y==='(HL)')) return [0x40+REG[x]*8+REG[y]];
      if (has(REG,x) && !/^\(/.test(y)) return [6+REG[x]*8,byte(y)];
      if (has(PAIR,x) && !/^\(/.test(y)) return [1+PAIR[x]*16,...word(y)];
      if (x==='A' && ['(BC)','(DE)'].includes(y)) return [y==='(BC)'?0x0a:0x1a];
      if (y==='A' && ['(BC)','(DE)'].includes(x)) return [x==='(BC)'?2:0x12];
      if (x==='A' && absolute(y)) return [0x3a,...word(y.slice(1,-1))];
      if (y==='A' && absolute(x)) return [0x32,...word(x.slice(1,-1))];
      if (x==='HL' && absolute(y)) return [0x2a,...word(y.slice(1,-1))];
      if (y==='HL' && absolute(x)) return [0x22,...word(x.slice(1,-1))];
    }
    if (['INC','DEC'].includes(op) && a.length===1) {
      if(has(REG,x))return [(op==='INC'?4:5)+REG[x]*8];
      if(has(PAIR,x))return [(op==='INC'?3:11)+PAIR[x]*16];
    }
    if(['ADD','ADC','SUB','SBC','AND','XOR','OR','CP'].includes(op)) {
      if(op==='ADD'&&a.length===2&&x==='HL'&&has(PAIR,y))return [9+PAIR[y]*16];
      const value=a.length===1?x:a.length===2&&x==='A'?y:null;
      if(value!==null){const i=['ADD','ADC','SUB','SBC','AND','XOR','OR','CP'].indexOf(op);return has(REG,value)?[0x80+i*8+REG[value]]:[0xc6+i*8,byte(value)];}
    }
    if(['JP','CALL'].includes(op)) {
      if(op==='JP'&&a.length===1&&x==='(HL)')return [0xe9];
      if(a.length===1)return [op==='JP'?0xc3:0xcd,...word(x)];
      if(a.length===2&&has(COND,x))return [(op==='JP'?0xc2:0xc4)+COND[x]*8,...word(y)];
    }
    if(op==='JR'&&a.length===1)return [0x18,relative(x)];
    if(op==='JR'&&a.length===2&&has(COND,x)&&COND[x]<4)return [0x20+COND[x]*8,relative(y)];
    if(op==='DJNZ'&&a.length===1)return [0x10,relative(x)];
    if(op==='RET'&&a.length===1&&has(COND,x))return [0xc0+COND[x]*8];
    if(['PUSH','POP'].includes(op)&&a.length===1&&['BC','DE','HL','AF'].includes(x))return [(op==='PUSH'?0xc5:0xc1)+['BC','DE','HL','AF'].indexOf(x)*16];
    if(op==='IN'&&a.length===2&&x==='A'&&absolute(y))return [0xdb,byte(y.slice(1,-1))];
    if(op==='OUT'&&a.length===2&&y==='A'&&absolute(x))return [0xd3,byte(x.slice(1,-1))];
    if(op==='IN'&&a.length===2&&y==='(C)'&&has(REG,x)&&x!=='(HL)')return [0xed,0x40+REG[x]*8];
    if(op==='OUT'&&a.length===2&&x==='(C)'&&has(REG,y)&&y!=='(HL)')return [0xed,0x41+REG[y]*8];
    if(op==='EX'&&a.join(',')==='DE,HL')return [0xeb];
    if(['BIT','RES','SET'].includes(op)&&a.length===2&&has(REG,y)){const bit=expression(x);if(pass&&(bit<0||bit>7))err('Bit must be 0–7.');return [0xcb,0x40+['BIT','RES','SET'].indexOf(op)*0x40+(bit&7)*8+REG[y]];}
    if(['RLC','RRC','RL','RR','SLA','SRA','SRL'].includes(op)&&a.length===1&&has(REG,x))return [0xcb,({RLC:0,RRC:1,RL:2,RR:3,SLA:4,SRA:5,SRL:7})[op]*8+REG[x]];
    err(`Unsupported instruction or operands: ${op} ${a.join(',')}. See BROWSER-SPECTRUM.md for the supported subset.`);
  };
  /** @type {[number, number, number][]} */
  const locations=[];
  for(pass=0;pass<2;pass++) {
    pc=0x8000;origin=pc;emitted=[];started=false;originSeen=false;labelSeen=false;
    for(const {text,line} of lines) {
      current=line;let s=text;if(!s)continue;
      const label=s.match(/^([A-Z_][A-Z_0-9]*):/);
      if(label){labelSeen=true;if(!pass){if(symbols.has(label[1]))err('Duplicate label.');symbols.set(label[1],pc);}s=s.slice(label[0].length).trim();if(!s)continue;}
      const eq=s.match(/^([A-Z_][A-Z_0-9]*)\s+EQU\s+(.+)$/);
      if(eq){if(!pass){if(symbols.has(eq[1]))err('Duplicate symbol.');if(/[A-Z_]/.test(eq[2].replace(/0X[\dA-F]+|\$[\dA-F]+/g,'')))err('EQU requires a numeric expression, not forward symbols.');symbols.set(eq[1],expression(eq[2]));}continue;}
      const match=s.match(/^([A-Z]+)(?:\s+(.*))?$/);if(!match)err('Invalid assembly syntax.');
      const op=match[1], operands=match[2]?match[2].split(',').map(x=>x.trim()):[];
      if(operands.some(x=>!x))err('Missing operand.');
      if(op==='ORG'){if(started||originSeen||labelSeen||operands.length!==1)err('Use one ORG before labels and emitted code.');originSeen=true;const n=expression(operands[0]);if(n<0x6000||n>=0xff00)err('ORG must be $6000–$FEFF.');origin=pc=n;continue;}
      let bytes;
      if(op==='DB'||op==='DW'){if(!operands.length)err('Data directive needs values.');bytes=operands.flatMap(op==='DB'?x=>[byte(x)]:word);}
      else if(op==='DS'){if(operands.length<1||operands.length>2)err('DS takes a numeric count and optional fill byte.');if(!/^\d+$/.test(operands[0]))err('DS count must be a decimal literal.');const n=Number(operands[0]);if(n<1||n>32768)err('DS count must be 1–32768.');bytes=Array(n).fill(operands[1]?byte(operands[1]):0);}
      else {bytes=instruction(op,operands);if(pass)locations.push([pc,line,bytes.length]);}
      started=true;if(pc+bytes.length>0xff00)err('Program overlaps reserved stack at $FF00.');emitted.push(...bytes);pc+=bytes.length;
    }
    if(!started)err('No executable bytes were assembled.');
  }
  const program=makeSpectrumSNA(Uint8Array.from(emitted),origin);
  return {program,diagnostics:[],compilerVersion:'Second Life strict Z80 subset assembler 1',origin,codeBytes:emitted.length,debugInfo:{format:SPECTRUM_DEBUG_FORMAT,locations}};
}
