// Original, MIT-licensed native World Foundry backends. No runtime simulation.
// Spectrum/C64 use one-bit 8x8 character artwork: every nonzero index is ink.
import {generateVCSWorld} from './world-foundry-vcs.mjs';
import {generateDOSWorld} from './world-foundry-dos.mjs';
import {generateAtariWorld} from './world-foundry-atari.mjs';
export const WORLD_NATIVE_TARGETS=Object.freeze(['spectrum','c64','dos','atari','atari2600']);
export const WORLD_NATIVE_DETAILS=Object.freeze({
 atari2600:Object.freeze({controls:'Arrows/joystick: one tile per new press. Fire/Space: restart.',artwork:'8×8 monochrome player; solid walls, thin signals and an orange locked/green open exit. Tile textures reduce to native TIA shapes.'}),
 atari:Object.freeze({controls:'Arrows/joystick: one tile per new press. Fire/Space: restart. Allow a few frames for map redraw.',artwork:'Four indexed colours in a fixed Atari palette. Authored 8×8 tiles displayed at 2× size by ANTIC.'}),
 dos:Object.freeze({controls:'Arrow keys move; BIOS key-repeat steps while held. Z: restart. Escape: return to DOS.',artwork:'Four indexed colours in a fixed VGA palette. Each authored pixel is doubled to a 16×16 tile.'}),
 spectrum:Object.freeze({controls:'Arrows/Kempston: one tile per new press. Space/fire: restart.',artwork:'One-bit 8×8 silhouettes with native tile ink. Every nonzero drawing index becomes ink.'}),
 c64:Object.freeze({controls:'Arrows/joystick port 2: one tile per new press. Space/fire: restart.',artwork:'One-bit 8×8 silhouettes with native tile colour. Every nonzero drawing index becomes ink.'}),
});
const hex=v=>'$'+v.toString(16).padStart(2,'0').toUpperCase();
const rows=(values,directive)=>Array.from({length:Math.ceil(values.length/16)},(_,i)=>directive+' '+values.slice(i*16,i*16+16).map(hex).join(',')).join('\n');
const monochrome=tiles=>tiles.flatMap(p=>Array.from({length:8},(_,y)=>p.slice(y*8,y*8+8).reduce((v,n)=>v*2+(n?1:0),0)));
export function generateTargetWorld(args){
 if(args.target==='spectrum')return spectrum(args);
 if(args.target==='c64')return c64(args);
 if(args.target==='dos')return generateDOSWorld(args);
 if(args.target==='atari2600')return generateVCSWorld(args);
 if(args.target==='atari')return generateAtariWorld({...args,target:'atari800'});
 throw Error('Unsupported native world target.');
}
function c64({world,signalCount,exit,tilePixels}){
 const address=Array.from({length:192},(_,i)=>0x0400+(Math.floor(i/16)+6)*40+i%16+12);
 return `; SECOND LIFE WORLD FOUNDRY - original MIT-licensed ca65 6510 source.
; 16x12 native character world. Indexed artwork becomes one-bit silhouettes.
; Arrows/joystick 2: one step per new press. Space/fire: restart.
; All collision, collection, victory and rendering run on the 6510.
POSITION = $C000
PREVIOUS = $C001
REMAINING = $C002
WON = $C003
CANDIDATE = $C004
BUTTONS = $C005
WORLD = $C100
PTR = $FB
.segment "CODE"
Start:
 sei
 cld
 ldx #$FF
 txs
 lda #$2F
 sta $00
 lda #$35
 sta $01
 lda #$7F
 sta $DC0D
 sta $DD0D
 lda $DC0D
 lda $DD0D
 lda #0
 sta $D01A
 sta $D015
 sta $DC02
 sta PREVIOUS
 lda #<NMI
 sta $FFFA
 lda #>NMI
 sta $FFFB
 lda $DD02
 ora #3
 sta $DD02
 lda $DD00
 ora #3
 sta $DD00
 lda #$1B
 sta $D011
 lda #8
 sta $D016
 lda #$18
 sta $D018
 ldx #0
 lda #0
ClearScreen:
 sta $0400,x
 sta $0500,x
 sta $0600,x
 sta $0700,x
 sta $2000,x
 inx
 bne ClearScreen
 ldx #0
CopyTiles:
 lda TileData,x
 sta $2000,x
 inx
 cpx #48
 bne CopyTiles
ResetWorld:
 lda #0
 sta WON
 sta $D021
 lda #6
 sta $D020
 lda #${world.start}
 sta POSITION
 lda #${signalCount}
 sta REMAINING
 ldx #0
CopyWorld:
 lda WorldData,x
 sta WORLD,x
 inx
 cpx #192
 bne CopyWorld
 ldx #0
DrawBoard:
 jsr DrawCell
 inx
 cpx #192
 bne DrawBoard
Main:
 lda $D012
 cmp #250
 bcc Main
WaitWrap:
 lda $D012
 cmp #250
 bcs WaitWrap
 lda $DC00
 eor #$FF
 and #31
 tax
 eor PREVIOUS
 and #31
 sta BUTTONS
 txa
 and BUTTONS
 sta BUTTONS
 stx PREVIOUS
 and #16
 beq Directions
 jmp ResetWorld
Directions:
 lda WON
 bne Main
 lda POSITION
 sta CANDIDATE
 lda BUTTONS
 and #8
 beq Left
 lda POSITION
 and #15
 cmp #15
 beq Main
 inc CANDIDATE
 jmp TryMove
Left:
 lda BUTTONS
 and #4
 beq Down
 lda POSITION
 and #15
 beq Main
 dec CANDIDATE
 jmp TryMove
Down:
 lda BUTTONS
 and #2
 beq Up
 lda POSITION
 cmp #176
 bcs Main
 clc
 adc #16
 sta CANDIDATE
 jmp TryMove
Up:
 lda BUTTONS
 and #1
 beq NoMove
 lda POSITION
 cmp #16
 bcc NoMove
 sec
 sbc #16
 sta CANDIDATE
 jmp TryMove
NoMove:
 jmp Main
TryMove:
 ldx CANDIDATE
 lda WORLD,x
 cmp #1
 beq NoMove
 cmp #3
 bne Pickup
 lda REMAINING
 bne NoMove
 lda #1
 sta WON
 lda #7
 sta $D020
 jmp Move
Pickup:
 cmp #2
 bne Move
 lda #0
 sta WORLD,x
 dec REMAINING
 bne Move
 ldx #${exit}
 jsr DrawCell
Move:
 ldx POSITION
 lda CANDIDATE
 sta POSITION
 jsr DrawCell
 ldx POSITION
 jsr DrawCell
 jmp Main
; X = world cell. X is preserved; Y, A, and $FB/$FC are scratch.
DrawCell:
 lda AddressLow,x
 sta PTR
 lda AddressHigh,x
 sta PTR+1
 lda WORLD,x
 cmp #3
 bne DrawNotExit
 ldy REMAINING
 bne DrawNotExit
 lda #4
DrawNotExit:
 cpx POSITION
 bne DrawNotPlayer
 lda #5
DrawNotPlayer:
 ldy #0
 sta (PTR),y
 tay
 lda Colours,y
 pha
 lda PTR+1
 clc
 adc #$D4
 sta PTR+1
 pla
 ldy #0
 sta (PTR),y
 rts
NMI:
 rti
.segment "RODATA"
Colours: .byte 0,12,7,2,5,1
AddressLow:
${rows(address.map(a=>a&255),'.byte')}
AddressHigh:
${rows(address.map(a=>a>>8),'.byte')}
WorldData:
${rows(world.tiles,'.byte')}
TileData:
${rows(monochrome(tilePixels),'.byte')}
ProgramEnd:
.assert ProgramEnd <= $2000, lderror, "World source overlaps character RAM"
`;
}
function spectrum({world,signalCount,exit,tilePixels}){
 const bitmap=Array.from({length:192},(_,i)=>{const y=Math.floor(i/16)+6;return 0x4000+((y&24)<<8)+((y&7)<<5)+i%16+8;});
 const attr=Array.from({length:192},(_,i)=>0x5800+(Math.floor(i/16)+6)*32+i%16+8);
 return `; SECOND LIFE WORLD FOUNDRY - original MIT-licensed strict Z80 assembly.
; ROM-free 48K SNA. 16x12 world, native ULA pixels and attributes.
; Indexed artwork becomes one-bit silhouettes; per-tile ink stays native.
; Arrows/Kempston: fresh press steps. Space/fire: restart.
POSITION EQU $F000
PREVIOUS EQU $F001
REMAINING EQU $F002
WON EQU $F003
CANDIDATE EQU $F004
BUTTONS EQU $F005
DRAWINDEX EQU $F006
DRAWTILE EQU $F007
WORLD EQU $F100
ORG $8000
DI
LD SP,$FF00
XOR A
LD (PREVIOUS),A
LD HL,$4000
LD DE,$4001
LD BC,6143
LD (HL),A
LDIR
LD HL,$5800
LD DE,$5801
LD BC,767
LD (HL),A
LDIR
RESETWORLD:
XOR A
LD (WON),A
OUT ($FE),A
LD A,${world.start}
LD (POSITION),A
LD A,${signalCount}
LD (REMAINING),A
LD HL,WORLDDATA
LD DE,WORLD
LD BC,192
LDIR
XOR A
DRAWBOARD:
LD (DRAWINDEX),A
CALL DRAWCELL
LD A,(DRAWINDEX)
INC A
CP 192
JR NZ,DRAWBOARD
MAIN:
LD BC,1000
WAITINPUT:
DEC BC
LD A,B
OR C
JR NZ,WAITINPUT
IN A,($1F)
AND 31
LD B,A
LD A,(PREVIOUS)
CPL
AND B
LD C,A
LD A,B
LD (PREVIOUS),A
LD A,C
LD (BUTTONS),A
AND 16
JP NZ,RESETWORLD
LD A,(WON)
OR A
JP NZ,MAIN
LD A,(POSITION)
LD B,A
LD A,(BUTTONS)
BIT 0,A
JR Z,LEFT
LD A,B
AND 15
CP 15
JP Z,MAIN
LD A,B
INC A
JP TRYMOVE
LEFT:
BIT 1,A
JR Z,DOWN
LD A,B
AND 15
JP Z,MAIN
LD A,B
DEC A
JP TRYMOVE
DOWN:
BIT 2,A
JR Z,UP
LD A,B
CP 176
JP NC,MAIN
ADD A,16
JP TRYMOVE
UP:
BIT 3,A
JP Z,MAIN
LD A,B
CP 16
JP C,MAIN
SUB 16
TRYMOVE:
LD (CANDIDATE),A
LD L,A
LD H,$F1
LD A,(HL)
CP 1
JP Z,MAIN
CP 3
JR NZ,PICKUP
LD A,(REMAINING)
OR A
JP NZ,MAIN
LD A,1
LD (WON),A
LD A,6
OUT ($FE),A
JR MOVE
PICKUP:
CP 2
JR NZ,MOVE
LD (HL),0
LD HL,REMAINING
DEC (HL)
JR NZ,MOVE
LD A,${exit}
LD (DRAWINDEX),A
CALL DRAWCELL
MOVE:
LD A,(POSITION)
LD (DRAWINDEX),A
LD A,(CANDIDATE)
LD (POSITION),A
CALL DRAWCELL
LD A,(POSITION)
LD (DRAWINDEX),A
CALL DRAWCELL
JP MAIN
; Draw the complete native 8x8 character, including its background.
DRAWCELL:
LD A,(DRAWINDEX)
LD L,A
LD H,$F1
LD A,(HL)
CP 3
JR NZ,NOTEXIT
LD A,(REMAINING)
OR A
LD A,3
JR NZ,NOTEXIT
LD A,4
NOTEXIT:
LD C,A
LD A,(POSITION)
LD B,A
LD A,(DRAWINDEX)
CP B
LD A,C
JR NZ,NOTPLAYER
LD A,5
NOTPLAYER:
LD (DRAWTILE),A
LD A,(DRAWINDEX)
LD C,A
LD B,0
LD HL,BITMAPLOW
ADD HL,BC
LD E,(HL)
LD HL,BITMAPHIGH
ADD HL,BC
LD D,(HL)
LD A,(DRAWTILE)
SLA A
SLA A
SLA A
LD C,A
LD HL,TILEDATA
ADD HL,BC
LD B,8
COPYPIXELS:
LD A,(HL)
LD (DE),A
INC HL
INC D
DJNZ COPYPIXELS
LD A,(DRAWINDEX)
LD C,A
LD B,0
LD HL,ATTRLOW
ADD HL,BC
LD E,(HL)
LD HL,ATTRHIGH
ADD HL,BC
LD D,(HL)
LD A,(DRAWTILE)
LD C,A
LD HL,COLOURS
ADD HL,BC
LD A,(HL)
LD (DE),A
RET
COLOURS:
DB 0,71,70,66,68,69
BITMAPLOW:
${rows(bitmap.map(a=>a&255),'DB')}
BITMAPHIGH:
${rows(bitmap.map(a=>a>>8),'DB')}
ATTRLOW:
${rows(attr.map(a=>a&255),'DB')}
ATTRHIGH:
${rows(attr.map(a=>a>>8),'DB')}
WORLDDATA:
${rows(world.tiles,'DB')}
TILEDATA:
${rows(monochrome(tilePixels),'DB')}
`;
}
