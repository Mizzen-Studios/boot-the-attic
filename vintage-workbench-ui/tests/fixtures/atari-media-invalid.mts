import {parseAtari800Media,parseAtari800ATR,validateAtari800Media} from '../../src/emulators/atari800-media.mjs';
declare const input:unknown;
parseAtari800Media(input).segments;
const protectedDisk:string=parseAtari800ATR(input).writeProtected;
const parsed=parseAtari800Media(input);if(parsed.format==='xex'){const start:string=parsed.segments[0].start;}
validateAtari800Media(input);
parseAtari800ATR(input).segments;
