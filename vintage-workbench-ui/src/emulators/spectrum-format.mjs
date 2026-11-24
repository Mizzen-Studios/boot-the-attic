export const SPECTRUM_WIDTH = 320, SPECTRUM_HEIGHT = 240, SPECTRUM_FRAMERATE = 3500000 / 69888;
export const SPECTRUM_FRAME_TSTATES = 69888, SPECTRUM_MAX_SNAPSHOT_BYTES = 200000;
export const SPECTRUM_SNA_BYTES = 49179;
export const SPECTRUM_KEYS = Object.freeze(Object.fromEntries([
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Enter','ShiftLeft','ShiftRight',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(x=>'Key'+x), ...'0123456789'.split('').map(x=>'Digit'+x),
].map(x=>[x,true])));
export function validateSpectrumSNA(input, {allowROM = false} = {}) {
  if (!(input instanceof Uint8Array) || input.length !== SPECTRUM_SNA_BYTES) throw new Error('Spectrum requires an exact 49,179-byte 48K .SNA snapshot.');
  if ((input[19] & ~4) || input[25] > 2 || input[26] > 7) throw new Error('Invalid Spectrum snapshot register header.');
  const sp = input[23] | input[24] << 8;
  if (sp < 0x4000 || sp > 0xfffe) throw new Error('Spectrum .SNA stack must contain a RAM entry address.');
  const offset = 27 + sp - 0x4000, pc = input[offset] | input[offset + 1] << 8;
  if (pc < 0x4000 && !allowROM) throw new Error('ROM-dependent snapshots are not supported. Use ROM-free 48K homebrew.');
  return input;
}
export function makeSpectrumSNA(code, origin = 0x8000) {
  if (!(code instanceof Uint8Array) || !code.length || origin < 0x6000 || origin + code.length > 0xff00) throw new Error('Spectrum code must fit in RAM at $6000–$FEFF, leaving stack space.');
  const sna = new Uint8Array(SPECTRUM_SNA_BYTES);
  sna[23] = 0xfe; sna[24] = 0xff; // SP = $FFFE; RETN pops initial PC.
  sna[25] = 1; // IM 1, interrupts disabled. Programs must not call missing ROM.
  sna.set(code, 27 + origin - 0x4000);
  sna[27 + 0xbffe] = origin & 255; sna[27 + 0xbfff] = origin >> 8;
  return validateSpectrumSNA(sna);
}


// The file remains caller-owned. Firmware is deliberately never downloaded,
// persisted, exported with a project, or bundled by the workbench.
export function validateSpectrumROM(input) {
  if (!(input instanceof Uint8Array) || input.length !== 16384) throw new Error('Spectrum firmware must be an exact 16,384-byte 48K ROM you are entitled to use.');
  return input;
}
const flags = byte => Object.fromEntries(['C','N','P','X','H','Y','Z','S'].map((name,i)=>[name,(byte>>i)&1]));
const word = (bytes, offset) => bytes[offset] | bytes[offset + 1] << 8;

// Strict bounded RLE: each block must produce exactly the specified RAM size.
// ED ED 00 xx is invalid; v1's 00 ED ED 00 terminator is handled separately.
function unpackZ80(bytes, expected) {
  const output = new Uint8Array(expected);
  let cursor = 0;
  for (let i = 0; i < bytes.length;) {
    if (bytes[i] === 0xed && bytes[i + 1] === 0xed) {
      if (i + 3 >= bytes.length || bytes[i + 2] === 0) throw new Error('Invalid Spectrum .Z80 compressed run.');
      const count = bytes[i + 2];
      if (cursor + count > expected) throw new Error('Spectrum .Z80 decompression exceeds its RAM page.');
      output.fill(bytes[i + 3], cursor, cursor + count); cursor += count; i += 4;
    } else {
      if (cursor >= expected) throw new Error('Spectrum .Z80 RAM block is too long.');
      output[cursor++] = bytes[i++];
    }
  }
  if (cursor !== expected) throw new Error('Spectrum .Z80 RAM block is truncated.');
  return output;
}
export function parseSpectrumSnapshot(input, {format, allowROM = false} = {}) {
  if (!(input instanceof Uint8Array) || input.length > SPECTRUM_MAX_SNAPSHOT_BYTES) throw new Error('Invalid or oversized Spectrum snapshot.');
  format = (format || (input.length === SPECTRUM_SNA_BYTES ? 'sna' : 'z80')).toLowerCase();
  if (format === 'sna') {
    const sna = validateSpectrumSNA(input, {allowROM}), memory = sna.slice(27);
    const sp = word(sna, 23), state = {
      i:sna[0],l_prime:sna[1],h_prime:sna[2],e_prime:sna[3],d_prime:sna[4],c_prime:sna[5],b_prime:sna[6],flags_prime:flags(sna[7]),a_prime:sna[8],
      l:sna[9],h:sna[10],e:sna[11],d:sna[12],c:sna[13],b:sna[14],iy:word(sna,15),ix:word(sna,17),
      iff1:(sna[19]>>2)&1,iff2:(sna[19]>>2)&1,r:sna[20],flags:flags(sna[21]),a:sna[22],sp:(sp+2)&0xffff,pc:word(memory,sp-0x4000),imode:sna[25],
    };
    return {format, version:1, memory, state, border:sna[26], tstates:0};
  }
  if (format !== 'z80' || input.length < 30) throw new Error('Spectrum requires a 48K .SNA or .Z80 snapshot.');
  const mode = input[29] & 3, status = input[12] === 255 ? 1 : input[12];
  if (mode > 2) throw new Error('Invalid Spectrum .Z80 interrupt mode.');
  let pc = word(input, 6), version = 1, tstates = 0, memory;
  if (pc) {
    if (status & 16) throw new Error('SamRam Spectrum .Z80 snapshots are not supported.');
    let payload = input.subarray(30);
    if (status & 32) {
      if (payload.length < 4 || payload.at(-4) !== 0 || payload.at(-3) !== 0xed || payload.at(-2) !== 0xed || payload.at(-1) !== 0) throw new Error('Missing Spectrum .Z80 v1 end marker.');
      memory = unpackZ80(payload.subarray(0, -4), 49152);
    } else {
      if (payload.length !== 49152) throw new Error('Spectrum .Z80 v1 requires exactly 48 KiB RAM.');
      memory = payload.slice();
    }
  } else {
    if (input.length < 32) throw new Error('Truncated Spectrum .Z80 extended header.');
    const length = word(input, 30), end = 32 + length;
    if (![23,54,55].includes(length) || input.length < end) throw new Error('Invalid Spectrum .Z80 extended header length.');
    version = length === 23 ? 2 : 3; pc = word(input,32);
    // Only plain 48K is modelled. Do not silently reinterpret peripheral,
    // 16K, 128K, Timex, SAM, Multiface, or AY-dependent machine states.
    if (input[34] !== 0 || (input[37] & 0x84) || input[36] || (version === 3 && (input[59] || input[60] || input[61] !== 255 || input[62] !== 255))) throw new Error('Only plain 48K Spectrum .Z80 snapshots without extra hardware are supported.');
    if (version === 3) {
      const low = word(input,55), high = input[57];
      if (low >= 17472 || high > 3) throw new Error('Invalid Spectrum .Z80 frame timing.');
      tstates = (((high + 1) & 3) * 17472 + (17471 - low)) % SPECTRUM_FRAME_TSTATES;
    }
    memory = new Uint8Array(49152); const seen = new Set(), addresses = {8:0,4:16384,5:32768};
    for (let offset = end; offset < input.length;) {
      if (offset + 3 > input.length) throw new Error('Truncated Spectrum .Z80 page header.');
      const encodedLength = word(input,offset), page = input[offset+2]; offset += 3;
      if (!Object.hasOwn(addresses,page) || seen.has(page)) throw new Error('Unsupported or duplicate Spectrum .Z80 RAM page.');
      seen.add(page);
      const count = encodedLength === 65535 ? 16384 : encodedLength;
      if (!count || offset + count > input.length) throw new Error('Truncated Spectrum .Z80 RAM page.');
      const data = input.subarray(offset,offset+count); offset += count;
      memory.set(encodedLength === 65535 ? data : unpackZ80(data,16384),addresses[page]);
    }
    if (seen.size !== 3) throw new Error('Spectrum .Z80 must contain all three 48K RAM pages.');
  }
  if (pc < 0x4000 && !allowROM) throw new Error('This Spectrum snapshot starts in ROM. Select your own 48K firmware first.');
  return {format, version, memory, border:(status>>1)&7, tstates, state:{
    a:input[0],flags:flags(input[1]),c:input[2],b:input[3],l:input[4],h:input[5],pc,sp:word(input,8),i:input[10],r:(input[11]&127)|((status&1)<<7),
    e:input[13],d:input[14],c_prime:input[15],b_prime:input[16],e_prime:input[17],d_prime:input[18],l_prime:input[19],h_prime:input[20],a_prime:input[21],flags_prime:flags(input[22]),
    iy:word(input,23),ix:word(input,25),iff1:input[27]?1:0,iff2:input[28]?1:0,imode:mode,
  }};
}
export function validateSpectrumSnapshot(input, options) { parseSpectrumSnapshot(input, options); return input; }

// Screen file offsets relative to $4000: interleaved scanlines, then one
// attribute byte per 8×8 cell. Shared by the ULA and the debugger.
export const SPECTRUM_SCREEN_START=0x4000,SPECTRUM_SCREEN_BYTES=6912;
export const spectrumBitmapOffset=(y,col)=>((y&0xc0)<<5)|((y&7)<<8)|((y&0x38)<<2)|col;
export const spectrumAttributeOffset=(row,col)=>6144+row*32+col;
export const SPECTRUM_PALETTE=Object.freeze(Array.from({length:16},(_,i)=>{
  const v=i&8?255:205;
  return Object.freeze([i&2?v:0,i&4?v:0,i&1?v:0,255]);
}));
export function drawSpectrumScreen(screen,flash,rgba,width=256,left=0,top=0){
  for(let y=0;y<192;y++)for(let col=0;col<32;col++){
    const bits=screen[spectrumBitmapOffset(y,col)],attr=screen[spectrumAttributeOffset(y>>3,col)],bright=(attr&64)?8:0;
    let ink=SPECTRUM_PALETTE[bright+(attr&7)],paper=SPECTRUM_PALETTE[bright+((attr>>3)&7)];
    if((attr&128)&&flash)[ink,paper]=[paper,ink];
    const base=((y+top)*width+left+col*8)*4;
    for(let bit=0;bit<8;bit++)rgba.set(bits&(128>>bit)?ink:paper,base+bit*4);
  }
}
export function spectrumChangedCells(before,after){
  const changes=new Set();
  if(before?.length!==SPECTRUM_SCREEN_BYTES||after?.length!==SPECTRUM_SCREEN_BYTES)return changes;
  for(let row=0;row<24;row++)for(let col=0;col<32;col++){
    const attr=spectrumAttributeOffset(row,col);
    let changed=before[attr]!==after[attr];
    for(let line=0;line<8&&!changed;line++){
      const offset=spectrumBitmapOffset(row*8+line,col);
      changed=before[offset]!==after[offset];
    }
    if(changed)changes.add(row*32+col);
  }
  return changes;
}
