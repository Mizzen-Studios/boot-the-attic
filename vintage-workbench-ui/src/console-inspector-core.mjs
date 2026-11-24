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
function eighty(bytes,pc,gb){
 const [o,v,h]=bytes, x=o>>6,y=o>>3&7,z=o&7,p=y>>1,q=y&1;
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
 if(o>=0x88&&o<=0x8b&&(b>>6)===3){
  const rs=o&1?registers16:registers8, reg=rs[b>>3&7], rm=rs[b&7];
  return [2,'MOV '+(o&2?reg+','+rm:rm+','+reg)];
 }
 return null;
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
