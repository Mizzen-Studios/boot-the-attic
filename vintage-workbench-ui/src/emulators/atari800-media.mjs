// Structural limits for native files handled by the mature Atari800 loader.
// This is separate from the stricter original source compiler's XEX contract.
export const ATARI800_MAX_MEDIA_BYTES = 2 * 1024 * 1024;
export const ATARI800_MAX_ATR_BYTES = 16 * 1024 * 1024;
export const ATARI800_MACHINE_KEYS = Object.freeze(Object.fromEntries([
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Enter',
  'ShiftLeft','ShiftRight','ControlLeft','ControlRight','Backspace','Tab',
  'Backquote','Minus','Equal','BracketLeft','BracketRight','Backslash',
  'Semicolon','Quote','Comma','Period','Slash','CapsLock','Insert','Delete',
  'F2','F3','F4','F7',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(x=>'Key'+x),
  ...'0123456789'.split('').map(x=>'Digit'+x),
].map(code=>[code,true])));

/** @typedef {{start:number,end:number,length:number,offset:number}} Atari800XexSegment */
/** @typedef {{format:'xex',bytes:Uint8Array,segments:Atari800XexSegment[]}} Atari800Xex */
/** @typedef {'128-byte'|'logical-128-byte'|'padded-or-physical-256-byte'} Atari800BootSectorLayout */
/** @typedef {{format:'atr',bytes:Uint8Array,sectorSize:128|256,sectors:number,bootSectorLayout:Atari800BootSectorLayout,payloadBytes:number,writeProtected:boolean}} Atari800Atr */
/** @typedef {{format?:unknown}} Atari800MediaOptions */

/** Validate unknown native-file input and return owned bytes with format-specific metadata.
 * @param {unknown} input
 * @param {Atari800MediaOptions} [options]
 * @returns {Atari800Xex|Atari800Atr}
 */
export function parseAtari800Media(input, {format='xex'} = {}) {
  if (!(input instanceof Uint8Array)) throw new TypeError('Atari800 native media must be a Uint8Array.');
  if (typeof format !== 'string') throw new Error('Atari800 media format must be xex or atr.');
  if (format.toLowerCase() === 'atr') return parseAtari800ATR(input);
  if (input.length < 7 || input.length > ATARI800_MAX_MEDIA_BYTES) throw new Error('Atari800 native file must be 7 bytes to 2 MiB.');
  if (format.toLowerCase() !== 'xex') throw new Error('This Atari800 import supports native .XEX and .ATR files only.');
  const bytes=new Uint8Array(input),word=(/** @type {number} */ i)=>bytes[i]|bytes[i+1]<<8;
  if(word(0)!==0xffff)throw new Error('Atari800 .XEX must begin with $FFFF.');
  /** @type {Atari800XexSegment[]} */
  const segments=[];
  for(let offset=2;offset<bytes.length;) {
    while(offset+2<=bytes.length && word(offset)===0xffff)offset+=2;
    if(offset+4>bytes.length)throw new Error('Truncated Atari800 .XEX segment header.');
    const start=word(offset),end=word(offset+2);offset+=4;
    if(end<start)throw new Error('Reversed Atari800 .XEX segment range.');
    const length=end-start+1;
    if(offset+length>bytes.length)throw new Error('Truncated Atari800 .XEX segment payload.');
    if(segments.length>=8192)throw new Error('Atari800 .XEX has too many segments.');
    segments.push({start,end,length,offset});offset+=length;
  }
  if(!segments.length)throw new Error('Atari800 .XEX needs at least one segment.');
  // Native files may intentionally overlap, load INITAD, omit RUNAD (defaulting
  // to the first segment), and use ROM services. Upstream BINLOAD owns semantics.
  return {format:'xex',bytes,segments};
}
/** Validate a known byte container without replacing the caller's object.
 * Unknown ingress should use parseAtari800Media for narrowing and owned output.
 * @template {Uint8Array} T
 * @param {T} input
 * @param {Atari800MediaOptions} [options]
 * @returns {T}
 */
export function validateAtari800Media(input, options) { parseAtari800Media(input,options);return input; }

// ATR geometry matches the unmodified Atari800 SIO reader. Preserve all metadata,
// including write protection; never silently convert padded boot-sector layouts.
/** @param {unknown} input @returns {Atari800Atr} */
export function parseAtari800ATR(input) {
  if (!(input instanceof Uint8Array)) throw new TypeError('Atari800 ATR must be a Uint8Array.');
  if (input.length < 400 || input.length > ATARI800_MAX_ATR_BYTES) throw new Error('Atari800 ATR must be 400 bytes to 16 MiB including its header.');
  const bytes=new Uint8Array(input),word=(/** @type {number} */ i)=>bytes[i]|bytes[i+1]<<8;
  if(word(0)!==0x0296)throw new Error('Invalid Atari800 ATR magic.');
  const payloadBytes=bytes.length-16,sectorSize=word(4);
  const paragraphs=bytes[2]+bytes[3]*256+bytes[6]*65536+bytes[7]*16777216;
  if(payloadBytes%16 || paragraphs*16!==payloadBytes)throw new Error('Atari800 ATR header length does not match its exact payload.');
  /** @type {number} */ let sectors;
  /** @type {Atari800BootSectorLayout} */ let bootSectorLayout;
  if(sectorSize===128) {
    if(payloadBytes%128)throw new Error('Atari800 ATR has a partial 128-byte sector.');
    sectors=payloadBytes/128;bootSectorLayout='128-byte';
  }else if(sectorSize===256) {
    if(payloadBytes>=384 && (payloadBytes-384)%256===0) {
      sectors=3+(payloadBytes-384)/256;bootSectorLayout='logical-128-byte';
    }else if(payloadBytes>=768 && payloadBytes%256===0) {
      sectors=payloadBytes/256;bootSectorLayout='padded-or-physical-256-byte';
    }else throw new Error('Unsupported Atari800 ATR 256-byte boot-sector geometry.');
  }else throw new Error('Atari800 ATR supports 128-byte and 256-byte sectors only.');
  if(sectors<3 || sectors>65535)throw new Error('Atari800 ATR must contain 3 to 65,535 sectors.');
  return {format:'atr',bytes,sectorSize,sectors,bootSectorLayout,payloadBytes,writeProtected:bytes[15]!==0};
}
