// Read-only debugger presentation. Decode only byte sequences whose length is
// known. Unknown/prefixed instructions end the listing rather than inventing
// boundaries, and the editor source is never substituted for live bytes.
const rows6502=[
 'BRK/i ORA/ix - - - ORA/z ASL/z - PHP/i ORA/m ASL/a - - ORA/b ASL/b -',
 'BPL/r ORA/iy - - - ORA/zx ASL/zx - CLC/i ORA/by - - - ORA/bx ASL/bx -',
 'JSR/b AND/ix - - BIT/z AND/z ROL/z - PLP/i AND/m ROL/a - BIT/b AND/b ROL/b -',
 'BMI/r AND/iy - - - AND/zx ROL/zx - SEC/i AND/by - - - AND/bx ROL/bx -',
 'RTI/i EOR/ix - - - EOR/z LSR/z - PHA/i EOR/m LSR/a - JMP/b EOR/b LSR/b -',
 'BVC/r EOR/iy - - - EOR/zx LSR/zx - CLI/i EOR/by - - - EOR/bx LSR/bx -',
 'RTS/i ADC/ix - - - ADC/z ROR/z - PLA/i ADC/m ROR/a - JMP/bi ADC/b ROR/b -',
 'BVS/r ADC/iy - - - ADC/zx ROR/zx - SEI/i ADC/by - - - ADC/bx ROR/bx -',
 '- STA/ix - - STY/z STA/z STX/z - DEY/i - TXA/i - STY/b STA/b STX/b -',
 'BCC/r STA/iy - - STY/zx STA/zx STX/zy - TYA/i STA/by TXS/i - - STA/bx - -',
 'LDY/m LDA/ix LDX/m - LDY/z LDA/z LDX/z - TAY/i LDA/m TAX/i - LDY/b LDA/b LDX/b -',
 'BCS/r LDA/iy - - LDY/zx LDA/zx LDX/zy - CLV/i LDA/by TSX/i - LDY/bx LDA/bx LDX/by -',
 'CPY/m CMP/ix - - CPY/z CMP/z DEC/z - INY/i CMP/m DEX/i - CPY/b CMP/b DEC/b -',
 'BNE/r CMP/iy - - - CMP/zx DEC/zx - CLD/i CMP/by - - - CMP/bx DEC/bx -',
 'CPX/m SBC/ix - - CPX/z SBC/z INC/z - INX/i SBC/m NOP/i - CPX/b SBC/b INC/b -',
 'BEQ/r SBC/iy - - - SBC/zx INC/zx - SED/i SBC/by - - - SBC/bx INC/bx -',
].flatMap(row=>row.split(' '));
const cpu6502=new Set(['nes','atari2600','c64','atari']);
const byte=x=>Number.isInteger(x)&&x>=0&&x<=255;
export const consoleHex=(number,width=2)=>number.toString(16).toUpperCase().padStart(width,'0');
const dollar=(value,width)=>'$'+consoleHex(value,width);
const signedByte=value=>value>127?value-256:value;
const relative=(pc,byte,width=2)=>dollar((pc+width+signedByte(byte))&65535,4);
function mos(bytes,pc){
 const [name,mode]=rows6502[bytes[0]].split('/');
 if(!mode)return null;
 const count='i a'.split(' ').includes(mode)?1:mode.startsWith('b')?3:2;
 if(bytes.length<count)return null;
 const b=dollar(bytes[1]??0,2), w=dollar((bytes[1]??0)|(bytes[2]??0)<<8,4);
 const use={i:'',a:'A',z:b,zx:b+',X',zy:b+',Y',ix:'('+b+',X)',iy:'('+b+'),Y',m:'#'+b,b:w,bx:w+',X',by:w+',Y',bi:'('+w+')',r:relative(pc,bytes[1]??0)};
 return [count,name+(use[mode]?' '+use[mode]:'')];
}
const alu=['ADD A,','ADC A,','SUB ','SBC A,','AND ','XOR ','OR ','CP '];
const rotations=['RLC','RRC','RL','RR','SLA','SRA','SWAP','SRL'];
// Documented Z80 DD/FD (IX/IY) forms. Undocumented IXH/IXL halves, duplicate
// prefixes and indexed CB forms that copy into a register return null, so the
// caller stops the listing instead of guessing a length.
const z80Regs=['B','C','D','E','H','L','(HL)','A'];
const z80Pairs=['BC','DE','HL','SP'];
function z80Indexed(bytes,ix){
 const [,op,d,n]=bytes;
 if(bytes.length<2)return null;
 const disp=value=>'('+ix+(signedByte(value)<0?'-'+-signedByte(value):'+'+value)+')';
 const word=(fn)=>bytes.length>3?[4,fn(dollar(d|n<<8,4))]:null;
 const y=op>>3&7, z=op&7;
 const mem=fn=>bytes.length>2?[3,fn(disp(d))]:null;
 switch(op){
  case 0x09:case 0x19:case 0x39:return [2,'ADD '+ix+','+z80Pairs[op>>4]];
  case 0x29:return [2,'ADD '+ix+','+ix];
  case 0x21:return word(w=>'LD '+ix+','+w);
  case 0x22:return word(w=>'LD ('+w+'),'+ix);
  case 0x2a:return word(w=>'LD '+ix+',('+w+')');
  case 0x23:return [2,'INC '+ix];
  case 0x2b:return [2,'DEC '+ix];
  case 0x34:return mem(m=>'INC '+m);
  case 0x35:return mem(m=>'DEC '+m);
  case 0x36:return bytes.length>3?[4,'LD '+disp(d)+','+dollar(n,2)]:null;
  case 0xe1:return [2,'POP '+ix];
  case 0xe3:return [2,'EX (SP),'+ix];
  case 0xe5:return [2,'PUSH '+ix];
  case 0xe9:return [2,'JP ('+ix+')'];
  case 0xf9:return [2,'LD SP,'+ix];
  case 0xcb:{
   if(bytes.length<4)return null;
   const xx=n>>6, yy=n>>3&7;
   if((n&7)!==6)return null;
   if(xx===0){return yy===6?null:[4,['RLC','RRC','RL','RR','SLA','SRA','','SRL'][yy]+' '+disp(d)];}
   return [4,['','BIT ','RES ','SET '][xx]+yy+','+disp(d)];
  }
 }
 if(op>=0x40&&op<=0x7f&&op!==0x76){
  if(z===6&&y!==6)return mem(m=>'LD '+z80Regs[y]+','+m);
  if(y===6&&z!==6)return mem(m=>'LD '+m+','+z80Regs[z]);
  return null;
 }
 if(op>=0x80&&op<=0xbf&&z===6)return mem(m=>alu[y]+m);
 return null;
}
// Documented Z80 ED forms only. Undocumented mirrors (e.g. NEG at 0x4C) and
// ED opcodes outside these tables are rejected.
const edBlock={0xa0:'LDI',0xa1:'CPI',0xa2:'INI',0xa3:'OUTI',0xa8:'LDD',0xa9:'CPD',0xaa:'IND',0xab:'OUTD',
 0xb0:'LDIR',0xb1:'CPIR',0xb2:'INIR',0xb3:'OTIR',0xb8:'LDDR',0xb9:'CPDR',0xba:'INDR',0xbb:'OTDR'};
const edSingle={0x44:'NEG',0x45:'RETN',0x4d:'RETI',0x46:'IM 0',0x56:'IM 1',0x5e:'IM 2',
 0x47:'LD I,A',0x4f:'LD R,A',0x57:'LD A,I',0x5f:'LD A,R',0x67:'RRD',0x6f:'RLD'};
function z80Extended(bytes){
 if(bytes.length<2)return null;
 const [,op,lo,hi]=bytes, x=op>>6, y=op>>3&7, z=op&7, p=y>>1, q=y&1;
 if(edSingle[op])return [2,edSingle[op]];
 if(edBlock[op])return [2,edBlock[op]];
 if(x!==1)return null;
 if(z===0)return y===6?null:[2,'IN '+z80Regs[y]+',(C)'];
 if(z===1)return y===6?null:[2,'OUT (C),'+z80Regs[y]];
 if(z===2)return [2,(q?'ADC':'SBC')+' HL,'+z80Pairs[p]];
 if(z===3){
  if(bytes.length<4)return null;
  const w=dollar(lo|hi<<8,4);
  return [4,q?'LD '+z80Pairs[p]+',('+w+')':'LD ('+w+'),'+z80Pairs[p]];
 }
 return null;
}
function eighty(bytes,pc,gb){
 const [o,v,h]=bytes, x=o>>6,y=o>>3&7,z=o&7,p=y>>1,q=y&1;
 if(!gb&&(o===0xdd||o===0xfd))return z80Indexed(bytes,o===0xdd?'IX':'IY');
 if(!gb&&o===0xed)return z80Extended(bytes);
 const r=['B','C','D','E','H','L','(HL)','A'];
 const pair=['BC','DE','HL','SP'], stk=['BC','DE','HL','AF'];
 const cc=gb?['NZ','Z','NC','C']:['NZ','Z','NC','C','PO','PE','P','M'];
 const one=name=>[1,name], imm=(fn)=>bytes.length>1?[2,fn(dollar(v,2))]:null;
 const word=(fn)=>bytes.length>2?[3,fn(dollar(v|h<<8,4))]:null;
 const jump=()=>bytes.length>1?relative(pc,v):null;
 if(o===0xcb){
  if(bytes.length<2)return null;
  const xx=v>>6, yy=v>>3&7, zz=v&7;
  return [2,xx===0?(gb?rotations[yy]:yy===6?'SLL':rotations[yy])+' '+r[zz]:['','BIT ','RES ','SET '][xx]+yy+','+r[zz]];
 }
 if(x===1)return one(o===0x76?'HALT':'LD '+r[y]+','+r[z]);
 if(x===2)return one(alu[y]+r[z]);
 if(x===0){
  if(z===0){
   if(y===0)return one('NOP');
   if(y===1)return gb?word(w=>'LD ('+w+'),SP'):one("EX AF,AF′");
   if(y===2)return gb?(bytes.length>1&&v===0?[2,'STOP']:null):jump()?[2,'DJNZ '+jump()]:null;
   return jump()?[2,'JR '+(y===3?'':cc[y-4]+',')+jump()]:null;
  }
  if(z===1)return q?one('ADD HL,'+pair[p]):word(w=>'LD '+pair[p]+','+w);
  if(z===2){
   const addr=p===0?'(BC)':p===1?'(DE)':p===2?'(HL+)':'(HL-)';
   if(gb||p<2)return one(q?'LD A,'+addr:'LD '+addr+',A');
   return word(w=>p===2?q?'LD HL,('+w+')':'LD ('+w+'),HL':q?'LD A,('+w+')':'LD ('+w+'),A');
  }
  if(z===3)return one((q?'DEC ':'INC ')+pair[p]);
  if(z===4||z===5)return one((z===4?'INC ':'DEC ')+r[y]);
  if(z===6)return imm(v=>'LD '+r[y]+','+v);
  return one(['RLCA','RRCA','RLA','RRA','DAA','CPL','SCF','CCF'][y]);
 }
 if(z===0){
  if(!gb||y<4)return one('RET '+cc[y]);
  switch(y){case 4:return imm(v=>'LDH ('+v+'),A');case 5:return bytes.length>1?[2,'ADD SP,'+signedByte(v)]:null;case 6:return imm(v=>'LDH A,('+v+')');case 7:return bytes.length>1?[2,'LD HL,SP'+(v<128?'+':'')+signedByte(v)]:null;}
 }
 if(z===1)return !q?one('POP '+stk[p]):one(['RET',gb?'RETI':'EXX','JP (HL)','LD SP,HL'][p]);
 if(z===2){
  if(!gb||y<4)return word(w=>'JP '+cc[y]+','+w);
  if(y===4||y===6)return one(y===4?'LD ($FF00+C),A':'LD A,($FF00+C)');
  return word(w=>y===5?'LD ('+w+'),A':'LD A,('+w+')');
 }
 if(z===3){
  if(y===0)return word(w=>'JP '+w);
  if(y===6||y===7)return one(y===6?'DI':'EI');
  if(!gb&&y===2)return imm(v=>'OUT ('+v+'),A');
  if(!gb&&y===3)return imm(v=>'IN A,('+v+')');
  if(!gb&&y===4)return one('EX (SP),HL');
  if(!gb&&y===5)return one('EX DE,HL');
  return null;
 }
 if(z===4)return !gb||y<4?word(w=>'CALL '+cc[y]+','+w):null;
 if(z===5)return !q?one('PUSH '+stk[p]):p===0?word(w=>'CALL '+w):null;
 if(z===6)return imm(v=>alu[y]+v);
 return one('RST '+dollar(y*8,2));
}
const registers16=['AX','CX','DX','BX','SP','BP','SI','DI'], registers8=['AL','CL','DL','BL','AH','CH','DH','BH'];
const jcc=['JO','JNO','JB','JAE','JE','JNE','JBE','JA','JS','JNS','JP','JNP','JL','JGE','JLE','JG'];
const x86one={0x06:'PUSH ES',0x07:'POP ES',0x0e:'PUSH CS',0x16:'PUSH SS',0x17:'POP SS',0x1e:'PUSH DS',0x1f:'POP DS',
 0x90:'NOP',0x98:'CBW',0x99:'CWD',0x9c:'PUSHF',0x9d:'POPF',0xa4:'MOVSB',0xa5:'MOVSW',0xaa:'STOSB',0xab:'STOSW',0xc3:'RET',
 0xcc:'INT 3',0xcf:'IRET',0xf4:'HLT',0xf8:'CLC',0xf9:'STC',0xfa:'CLI',0xfb:'STI',0xfc:'CLD',0xfd:'STD'};
function dos(bytes,pc){
 const [o,b,c]=bytes;
 if(x86one[o])return [1,x86one[o]];
 if(o>=0x40&&o<0x60)return [1,['INC ','DEC ','PUSH ','POP '][(o-0x40)>>3]+registers16[o&7]];
 if(bytes.length<2)return null;
 if(o>=0x70&&o<=0x7f)return [2,jcc[o&15]+' '+relative(pc,b)];
 if(o>=0xb0&&o<=0xb7)return [2,'MOV '+registers8[o&7]+','+dollar(b,2)];
 if(o>=0xb8&&o<=0xbf)return bytes.length>2?[3,'MOV '+registers16[o&7]+','+dollar(b|c<<8,4)]:null;
 if(o===0xcd)return [2,'INT '+dollar(b,2)];
 if(o===0xeb||o>=0xe0&&o<=0xe3)return [2,(o===0xeb?'JMP':['LOOPNZ','LOOPZ','LOOP','JCXZ'][o&3])+' '+relative(pc,b)];
 if(o===0xe8||o===0xe9)return bytes.length>2?[3,(o===0xe8?'CALL ':'JMP ')+dollar((pc+3+(b|c<<8))&65535,4)]:null;
 const op=o>=0x88&&o<=0x8b?'MOV':o<=0x03?'ADD':o>=0x38&&o<=0x3b?'CMP':null;
 return op?modrm(bytes,op):null;
}
const rmBase=['BX+SI','BX+DI','BP+SI','BP+DI','SI','DI','BP','BX'];
// 8086 ModRM forms for opcodes xx0..xx3: bit 0 selects word, bit 1 selects
// register destination. Unsupported prefixes never reach here.
function modrm(bytes,op){
 const [o,m]=bytes, mod=m>>6, rm=m&7, rs=o&1?registers16:registers8, reg=rs[m>>3&7];
 let length=2, operand;
 if(mod===3)operand=rs[rm];
 else{
  const size=mod===1?1:mod===2||rm===6?2:0;
  if(bytes.length<2+size)return null;
  length+=size;
  const raw=size===1?bytes[2]:size===2?bytes[2]|bytes[3]<<8:0;
  if(mod===0&&rm===6)operand='['+dollar(raw,4)+']';
  else{
   const disp=size===1?signedByte(raw):size===2?(raw>32767?raw-65536:raw):0;
   operand='['+rmBase[rm]+(size?(disp<0?'-':'+')+dollar(Math.abs(disp),size*2):'')+']';
  }
 }
 return [length,op+' '+(o&2?reg+','+operand:operand+','+reg)];
}
/** @returns {{address:number,bytes:number[],text:string,unknown:boolean}[]} */
export function consoleDisassemble(machine,pc,data){
 if(!Number.isInteger(pc)||pc<0||pc>65535||!data)return [];
 const rows=[], input=Array.from(data).slice(0,Math.min(24,65536-pc));
 for(let i=0;i<input.length&&rows.length<8;){
  const bytes=input.slice(i);if(!byte(bytes[0]))break;
  const invalid=bytes.findIndex(value=>!byte(value));
  const clean=invalid<0?bytes:bytes.slice(0,invalid);
  const match=cpu6502.has(machine)?mos(clean,pc+i):['gameboy','spectrum'].includes(machine)?eighty(clean,pc+i,machine==='gameboy'):machine==='dos'?dos(clean,pc+i):null;
  if(!match){rows.push({address:pc+i,bytes:clean.slice(0,1),text:'.DB '+dollar(clean[0],2)+' · undecoded',unknown:true});break;}
  const [count,text]=match;
  rows.push({address:pc+i,bytes:clean.slice(0,count),text,unknown:false});
  i+=count;
 }
 return rows;
}
/** Exact delta only when the previous pause captured the same address. */
export function consoleByteDeltas(previous,current){
 return new Set(current.flatMap((value,i)=>byte(value)&&byte(previous?.[i])&&value!==previous[i]?[i]:[]));
}
export function consoleTileDeltas(previous,current){
 return new Set([...consoleByteDeltas(previous,current)].map(byte=>byte>>4));
}
export function consoleTilePixel(data,index,y,x,gameboy){
 const base=index*16,bit=7-x, lo=data[base+(gameboy?y*2:y)],hi=data[base+(gameboy?y*2+1:y+8)];
 return (lo>>bit&1)|((hi>>bit&1)<<1);
}

/**
 * Optional DOS debugger logical text packet. This is raw emulator memory, not a
 * rendering: no cursor, blink state, font or page selection is implied.
 * @typedef {Object} DosTextPacket
 * @property {40|80} cols Columns.
 * @property {number} rows Rows, 1..50.
 * @property {number} start Even VGA memory byte offset of row 0 (0..0x1fffe),
 *   used for rows below `split`. It is an address in the 128 KiB VGA backing
 *   memory, not an index into `cells`.
 * @property {number} stride Even VGA memory bytes between display rows,
 *   at least cols*2 and at most 1020.
 * @property {number} split First row that wraps to VGA offset 0, 0..rows.
 * @property {Uint8Array} cells Packed display rows in row-major order, exactly
 *   cols*rows*2 bytes: raw character, raw attribute. It is not VGA memory, so
 *   mapped VGA offsets commonly exceed `cells.length`.
 */

/**
 * @typedef {Object} DosTextCell
 * @property {number} index Row-major logical cell index.
 * @property {number} offset Mapped physical VGA memory byte offset of the character byte
 *   (0..0x1fffe). Not an index into `cells`; may exceed `cells.length`.
 * @property {number} packedOffset Index of the character byte in `cells` (index*2).
 * @property {number} code Raw character byte 0..255.
 * @property {number} attribute Raw attribute byte 0..255.
 * @property {string} character One printable ASCII character, a space, or a middle dot.
 */

const dosVgaSize=0x20000;

/**
 * Validate packet shape and geometry in O(1). Rows are monotonic in stride, so
 * only the last row of each region (before and after the split) needs a check.
 * @param {unknown} packet
 * @returns {DosTextPacket|null}
 */
function validDosText(packet){
 const p=/** @type {Partial<DosTextPacket>|null} */(packet);
 if(!p||typeof p!=='object'||!(p.cells instanceof Uint8Array))return null;
 const {cols,rows,start,stride,split,cells}=p;
 if((cols!==40&&cols!==80)||!Number.isInteger(rows)||rows<1||rows>50)return null;
 if(cells.length!==cols*rows*2)return null;
 if(!Number.isInteger(start)||start<0||start>0x1fffe||start%2!==0)return null;
 if(!Number.isInteger(stride)||stride%2!==0||stride<cols*2||stride>1020)return null;
 if(!Number.isInteger(split)||split<0||split>rows)return null;
 const width=cols*2;
 if(split>0&&start+(split-1)*stride+width>dosVgaSize)return null;
 if(split<rows&&(rows-split-1)*stride+width>dosVgaSize)return null;
 return /** @type {DosTextPacket} */(p);
}

/**
 * Mapped physical VGA offset of a validated packet's cell. No bounds checks.
 * @param {DosTextPacket} p
 * @param {number} index
 * @returns {number}
 */
function dosVgaOffset(p,index){
 const row=Math.floor(index/p.cols), col=index%p.cols;
 return (row<p.split?p.start+row*p.stride:(row-p.split)*p.stride)+col*2;
}

/**
 * Describe one cell of a DOS text packet. Printable ASCII (0x21..0x7E) and
 * space (0x20) show as themselves; every other code shows as a middle dot.
 * The exact value is always available from `code` and `attribute`.
 * Bytes are read from `cells` at index*2; `offset` is the separate VGA mapping.
 * @param {DosTextPacket|null|undefined} packet
 * @param {number} index Row-major cell index 0..cols*rows-1.
 * @returns {DosTextCell|null} Null for an invalid packet or index.
 */
export function dosTextCell(packet,index){
 const p=validDosText(packet);
 if(!p||!Number.isInteger(index)||index<0||index>=p.cols*p.rows)return null;
 const packedOffset=index*2;
 const code=p.cells[packedOffset], attribute=p.cells[packedOffset+1];
 return {index,offset:dosVgaOffset(p,index),packedOffset,code,attribute,
  character:code>=0x20&&code<=0x7e?String.fromCharCode(code):'·'};
}

/**
 * Cell indices whose raw character or attribute byte changed, or whose mapped
 * physical VGA offset changed (a remap). Packed bytes are compared at index*2 in
 * each packet. Nothing is marked when either packet is invalid or missing
 * (first sample), or when cols or rows differ (geometry rebase).
 * @param {DosTextPacket|null|undefined} previous
 * @param {DosTextPacket|null|undefined} current
 * @returns {Set<number>} Changed row-major cell indices of `current`.
 */
export function dosTextChangedCells(previous,current){
 const changed=new Set();
 const a=validDosText(previous), b=validDosText(current);
 if(!a||!b||a.cols!==b.cols||a.rows!==b.rows)return changed;
 for(let i=0;i<b.cols*b.rows;i++){
  const at=i*2;
  if(a.cells[at]!==b.cells[at]||a.cells[at+1]!==b.cells[at+1]||dosVgaOffset(a,i)!==dosVgaOffset(b,i))changed.add(i);
 }
 return changed;
}

// C64 standard-text logical VIC snapshot (4056 bytes):
// 0..1 screen base LE16, 2..3 glyph base LE16, 4 background, 5 border,
// 6..7 zero, 8 screen codes[1000], 1008 color nibbles[1000], 2008 glyphs[2048].
const c64SnapshotLength=4056, c64Cells=1000, c64CodesAt=8, c64ColorsAt=1008, c64GlyphsAt=2008;
// Same first sixteen entries as the vendored m6569.h palette, as 0xRRGGBB.
const c64Palette=[0x000000,0xffffff,0x813338,0x75cec8,0x8e3c97,0x56ac4d,0x2e2c9b,0xedf171,
 0x8e5029,0x553800,0xc46c71,0x4a4a4a,0x7b7b7b,0xa9ff9f,0x706deb,0xb2b2b2];

/** @param {unknown} data @returns {boolean} True for an exact, well-formed snapshot. */
function validC64Text(data){
 return data instanceof Uint8Array&&data.length===c64SnapshotLength&&data[6]===0&&data[7]===0
  &&data[4]<16&&data[5]<16;
}

/**
 * Describe one text cell of a snapshot.
 * @param {Uint8Array|null} data Validated 4056-byte snapshot.
 * @param {number} index Cell index 0..999.
 * @returns {{screenAddress:number,glyphAddress:number,code:number,color:number,background:number,bank:number}|null}
 */
export function c64TextCell(data,index){
 if(!validC64Text(data)||!Number.isInteger(index)||index<0||index>=c64Cells)return null;
 const screenAddress=(data[0]|data[1]<<8)+index&65535;
 const code=data[c64CodesAt+index];
 return {
  screenAddress,
  glyphAddress:((data[2]|data[3]<<8)+code*8)&65535,
  code,
  color:data[c64ColorsAt+index]&15,
  background:data[4]&15,
  bank:screenAddress>>14,
 };
}

/**
 * Cells whose visible content differs between two comparable snapshots.
 * A changed base address marks every cell; a missing or invalid previous
 * sample marks none.
 * @param {Uint8Array|null} previous
 * @param {Uint8Array|null} current
 * @returns {Set<number>} Changed cell indices.
 */
export function c64TextChangedCells(previous,current){
 const changed=new Set();
 if(!validC64Text(previous)||!validC64Text(current))return changed;
 const remapped=previous[0]!==current[0]||previous[1]!==current[1]||previous[2]!==current[2]||previous[3]!==current[3];
 const background=(previous[4]&15)!==(current[4]&15);
 for(let i=0;i<c64Cells;i++){
  let diff=remapped||background||previous[c64CodesAt+i]!==current[c64CodesAt+i]
   ||(previous[c64ColorsAt+i]&15)!==(current[c64ColorsAt+i]&15);
  if(!diff){
   const glyph=c64GlyphsAt+current[c64CodesAt+i]*8;
   for(let row=0;row<8;row++)if(previous[glyph+row]!==current[glyph+row]){diff=true;break;}
  }
  if(diff)changed.add(i);
 }
 return changed;
}

/**
 * Draw the 40x25 text screen at 320x200 RGBA. No border, raster, scroll or sprites.
 * @param {Uint8Array|null} data Validated 4056-byte snapshot.
 * @param {Uint8ClampedArray} [rgba] Reused when exactly 320*200*4 bytes long.
 * @returns {Uint8ClampedArray|null} Pixels, or null for an invalid snapshot.
 */
export function drawC64Text(data,rgba){
 if(!validC64Text(data))return null;
 const out=rgba instanceof Uint8ClampedArray&&rgba.length===320*200*4?rgba:new Uint8ClampedArray(320*200*4);
 const background=c64Palette[data[4]&15];
 for(let cell=0;cell<c64Cells;cell++){
  const foreground=c64Palette[data[c64ColorsAt+cell]&15];
  const glyph=c64GlyphsAt+data[c64CodesAt+cell]*8;
  const left=(cell%40)*8, top=Math.floor(cell/40)*8;
  for(let row=0;row<8;row++){
   const bits=data[glyph+row];
   for(let col=0;col<8;col++){
    const rgb=bits>>(7-col)&1?foreground:background;
    const at=((top+row)*320+left+col)*4;
    out[at]=rgb>>16&255;out[at+1]=rgb>>8&255;out[at+2]=rgb&255;out[at+3]=255;
   }
  }
 }
 return out;
}
