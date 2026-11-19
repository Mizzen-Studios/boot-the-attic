import {parseAtari800Media,parseAtari800ATR,validateAtari800Media} from '../../src/emulators/atari800-media.mjs';
declare const input:unknown;
declare const format:unknown;
const parsed=parseAtari800Media(input,{format});
const bytes:Uint8Array=parsed.bytes;
if(parsed.format==='xex') {
 const start:number=parsed.segments[0].start;
 const offset:number=parsed.segments[0].offset;
 void start;void offset;
}else{
 const sectorSize:128|256=parsed.sectorSize;
 const protectedDisk:boolean=parsed.writeProtected;
 const layout:'128-byte'|'logical-128-byte'|'padded-or-physical-256-byte'=parsed.bootSectorLayout;
 void sectorSize;void protectedDisk;void layout;
}
const atr=parseAtari800ATR(input);
const sectors:number=atr.sectors;
const original:Uint8Array=validateAtari800Media(bytes,{format:'ATR'});
void sectors;void original;
class TaggedBytes extends Uint8Array { tag='caller-owned'; }
const tagged:TaggedBytes=validateAtari800Media(new TaggedBytes(16));
void tagged;
