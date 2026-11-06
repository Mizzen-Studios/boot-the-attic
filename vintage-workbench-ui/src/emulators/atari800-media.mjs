// Structural limits for native files handled by the mature Atari800 loader.
// This is separate from the stricter original source compiler's XEX contract.
export const ATARI800_MAX_MEDIA_BYTES = 2 * 1024 * 1024;
export const ATARI800_MACHINE_KEYS = Object.freeze(Object.fromEntries([
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Enter',
  'ShiftLeft','ShiftRight','ControlLeft','ControlRight','Backspace','Tab',
  'Backquote','Minus','Equal','BracketLeft','BracketRight','Backslash',
  'Semicolon','Quote','Comma','Period','Slash','CapsLock','Insert','Delete',
  'F2','F3','F4','F7',
  ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(x=>'Key'+x),
  ...'0123456789'.split('').map(x=>'Digit'+x),
].map(code=>[code,true])));

export function parseAtari800Media(input, {format='xex'} = {}) {
  if (!(input instanceof Uint8Array)) throw new TypeError('Atari800 native media must be a Uint8Array.');
  if (input.length < 7 || input.length > ATARI800_MAX_MEDIA_BYTES) throw new Error('Atari800 native file must be 7 bytes to 2 MiB.');
  if (typeof format !== 'string' || format.toLowerCase() !== 'xex') throw new Error('This Atari800 import supports native .XEX files only.');
  const bytes=new Uint8Array(input),word=i=>bytes[i]|bytes[i+1]<<8;
  if(word(0)!==0xffff)throw new Error('Atari800 .XEX must begin with $FFFF.');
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
export function validateAtari800Media(input, options) { parseAtari800Media(input,options);return input; }
