import {validateFoundryPixels, encodeFoundryTile} from './sprite-foundry-core.mjs';
import {WORLD_NATIVE_TARGETS,WORLD_NATIVE_DETAILS,generateTargetWorld} from './world-foundry-platforms.mjs';
export const WORLD_TARGETS=Object.freeze(['gameboy','nes',...WORLD_NATIVE_TARGETS]);
export const WORLD_DETAILS=Object.freeze({
  gameboy:Object.freeze({controls:'D-pad: one tile per press. A (keyboard Z): restart.',artwork:'Four-index 8×8 player with transparent index 0; native Game Boy palette.'}),
  nes:Object.freeze({controls:'D-pad: one tile per press. A (keyboard Z): restart.',artwork:'Four-index 8×8 player with transparent index 0; native NES palette.'}),
  ...WORLD_NATIVE_DETAILS,
});

/** Original assistant-authored bounded game, not a modified Kiro template.
 * The editor and validation run locally. Gameplay exists in cartridge code. */
export const WORLD_WIDTH=16, WORLD_HEIGHT=12, WORLD_SIZE=192;
export const WORLD_TILES=Object.freeze(['Floor','Wall','Signal','Exit']);
const own=(value,keys)=>value&&Object.getPrototypeOf(value)===Object.prototype&&Reflect.ownKeys(value).length===keys.length&&keys.every(k=>Object.getOwnPropertyDescriptor(value,k)?.value!==undefined);
export function createWorld(){
  const tiles=Array(WORLD_SIZE).fill(0);
  for(let y=0;y<12;y++)for(let x=0;x<16;x++)if(!x||!y||x===15||y===11)tiles[y*16+x]=1;
  for(let y=2;y<10;y++)if(y!==6)tiles[y*16+7]=1;
  for(const i of [37,147,157])tiles[i]=2;
  tiles[174]=3;
  return {tiles,start:33};
}
export function validateWorld(world,{playable=true}={}){
  if(!own(world,['tiles','start']))throw Error('World must contain only tiles and start.');
  const {tiles,start}=world;
  if(!Array.isArray(tiles)||Object.getPrototypeOf(tiles)!==Array.prototype||tiles.length!==192||Reflect.ownKeys(tiles).length!==193)throw Error('World needs exactly 192 tiles.');
  const copy=[];
  for(let i=0;i<192;i++){
    const d=Object.getOwnPropertyDescriptor(tiles,String(i));
    if(!d?.enumerable||!Object.hasOwn(d,'value')||!Number.isInteger(d.value)||d.value<0||d.value>3)throw Error('World tiles must be integers 0 to 3.');
    copy.push(d.value);
  }
  if(!Number.isInteger(start)||start<0||start>=192||copy[start]!==0)throw Error('Place the player on a floor tile.');
  const exits=copy.flatMap((v,i)=>v===3?[i]:[]), signals=copy.filter(v=>v===2).length;
  if(playable){
    if(exits.length!==1)throw Error('Place exactly one exit.');
    if(signals<1||signals>16)throw Error('Place between 1 and 16 signals to collect.');
    const seen=new Set([start]),queue=[start];
    for(let n=0;n<queue.length;n++){
      const i=queue[n], x=i%16,y=Math.floor(i/16);
      for(const next of [x?i-1:-1,x<15?i+1:-1,y?i-16:-1,y<11?i+16:-1])if(next>=0&&!seen.has(next)&&copy[next]!==1&&copy[next]!==3){seen.add(next);queue.push(next);}
    }
    if(copy.some((v,i)=>v===2&&!seen.has(i)))throw Error('Every signal must be reachable without crossing the locked exit.');
    const e=exits[0],x=e%16,y=Math.floor(e/16);
    if(![x?e-1:-1,x<15?e+1:-1,y?e-16:-1,y<11?e+16:-1].some(i=>seen.has(i)))throw Error('The exit must be reachable after collecting all signals.');
  }
  return {tiles:copy,start};
}
export function serializeWorldDrawing(world,pixels){return JSON.stringify({format:'second-life-world',version:1,world:validateWorld(world,{playable:false}),pixels:validateFoundryPixels(pixels)});}
export function parseWorldDrawing(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>8192)throw Error('World files must be text no larger than 8 KiB.');
  let value;try{value=JSON.parse(text);}catch{throw Error('World file is not valid JSON.');}
  if(!own(value,['format','version','world','pixels'])||value.format!=='second-life-world'||value.version!==1)throw Error('Unsupported world file. Expected second-life-world version 1.');
  return {world:validateWorld(value.world,{playable:false}),pixels:validateFoundryPixels(value.pixels)};
}
const sourceComment=value=>String(value).replace(/[^\x20-\x7E]/g,char=>({'×':'x','–':'-','—':'-','’':"'"}[char]||' '));
const hex=v=>'$'+v.toString(16).padStart(2,'0').toUpperCase();
const rows=(values,directive)=>Array.from({length:Math.ceil(values.length/16)},(_,i)=>directive+' '+values.slice(i*16,i*16+16).map(hex).join(',')).join('\n');
const art=[
 ['00000000','00000000','00000000','00000000','00000000','00000000','00000000','00000000'],
 ['22222222','21121112','22222222','21112112','22222222','21121112','22222222','33333333'],
 ['00000000','00010000','00121000','01232100','00121000','00010000','00000000','00000000'],
 ['03333330','03222230','03233230','03333330','03111130','03133130','03333330','00000000'],
 ['03333330','03000030','03000030','03000030','03000030','03000030','03300330','00000000'],
];
export function createWorldTilePixels(pixels){return [...art.map(r=>r.join('').split('').map(Number)),validateFoundryPixels(pixels)];}
function tilesFor(pixels,target){return createWorldTilePixels(pixels).flatMap(p=>Array.from(encodeFoundryTile(p,target)));}
export function generateWorldSource(target,pixels,world){
  const drawing=validateFoundryPixels(pixels),captured=validateWorld(world);
  if(!drawing.some(v=>v))throw Error('Draw at least one visible player pixel.');
  if(!WORLD_TARGETS.includes(target))throw Error('This native world target is not implemented.');
  const count=captured.tiles.filter(v=>v===2).length,exit=captured.tiles.indexOf(3);
  const header=`; SECOND LIFE WORLD FOUNDRY - original assistant-authored generator.\n; User-authored 16x12 map and 8x8 player. No Kiro execution or template attribution.\n; ${sourceComment(WORLD_DETAILS[target].controls)}\n; ${sourceComment(WORLD_DETAILS[target].artwork)}\n; Collect every signal, then enter the exit. Walls and locked exit block movement.\n; Victory changes the native screen. No save/audio/scrolling.\n; All graphics and program code are original, MIT licensed.\n; Editable self-contained ${target==='gameboy'?'RGBDS SM83':target==='nes'?'ca65 6502':target+' native'} assembly follows.\n`;
  const program=target==='gameboy'?gameBoy(captured,drawing,count,exit):target==='nes'?nes(captured,drawing,count,exit):generateTargetWorld({target,world:captured,pixels:drawing,signalCount:count,exit,tilePixels:createWorldTilePixels(drawing)});
  return {source:header+program,templateName:'Original World Foundry game',world:captured,signalCount:count};
}
function gameBoy(world,pixels,count,exit){return `
DEF START EQU ${world.start}
DEF SIGNALS EQU ${count}
DEF EXIT_POS EQU ${exit}
SECTION "State", WRAM0[$C000]
wPosition: DS 1
wPrevious: DS 1
wButtons: DS 1
wRemaining: DS 1
wWon: DS 1
wCandidate: DS 1
SECTION "World RAM", WRAM0[$C100]
wWorld: DS 192
SECTION "Header", ROM0[$100]
    nop
    jp Start
    ds $150 - @, 0
SECTION "Main", ROM0[$150]
Start:
    di
    ld sp, $FFFE
    xor a
    ld [wButtons], a
    call WaitVBlank
    xor a
    ldh [$FF40], a
ResetWorld:
    xor a
    ld [wWon], a
    ld [wPrevious], a
    ld a, SIGNALS
    ld [wRemaining], a
    ld a, START
    ld [wPosition], a
    ld hl, WorldData
    ld de, wWorld
    ld b, 192
.copyWorld:
    ld a, [hl+]
    ld [de], a
    inc de
    dec b
    jr nz, .copyWorld
    ld hl, $9800
    ld bc, $0400
.clearMap:
    xor a
    ld [hl+], a
    dec bc
    ld a, b
    or c
    jr nz, .clearMap
    ld hl, $FE00
    ld b, 160
    xor a
.clearOAM:
    ld [hl+], a
    dec b
    jr nz, .clearOAM
    ld hl, TileData
    ld de, $8000
    ld b, 96
.copyTiles:
    ld a, [hl+]
    ld [de], a
    inc de
    dec b
    jr nz, .copyTiles
    ld de, wWorld
    ld hl, $9862
    ld c, 12
.mapRow:
    ld b, 16
.mapColumn:
    ld a, [de]
    ld [hl+], a
    inc de
    dec b
    jr nz, .mapColumn
    ld a, l
    add 16
    ld l, a
    jr nc, .noCarry
    inc h
.noCarry:
    dec c
    jr nz, .mapRow
    ld a, $E4
    ldh [$FF47], a
    ldh [$FF48], a
    call DrawPlayer
    ld a, $93
    ldh [$FF40], a
MainLoop:
    call WaitVBlank
    call ReadInput
    call DrawPlayer
    jr MainLoop
WaitVBlank:
    ldh a, [$FF40]
    bit 7, a
    ret z
.visible:
    ldh a, [$FF44]
    cp 144
    jr nc, .visible
.blank:
    ldh a, [$FF44]
    cp 144
    jr c, .blank
    ret
DrawPlayer:
    ld a, [wPosition]
    and $F0
    srl a
    add 40
    ld [$FE00], a
    ld a, [wPosition]
    and 15
    add a
    add a
    add a
    add 24
    ld [$FE01], a
    ld a, 5
    ld [$FE02], a
    ret
ReadInput:
    ld a, $10
    ldh [$FF00], a
    ldh a, [$FF00]
    ldh a, [$FF00]
    cpl
    and 1
    ld b, a
    ld a, [wButtons]
    ld c, a
    ld a, b
    ld [wButtons], a
    and a
    jr z, .directions
    ld a, c
    and a
    jr nz, .directions
    xor a
    ldh [$FF40], a
    ; ResetWorld returns to MainLoop, so discard ReadInput return address.
    pop hl
    jp ResetWorld
.directions:
    ld a, $20
    ldh [$FF00], a
    ldh a, [$FF00]
    ldh a, [$FF00]
    cpl
    and 15
    ld b, a
    ld a, [wPrevious]
    cpl
    and b
    ld c, a
    ld a, b
    ld [wPrevious], a
    ld a, $30
    ldh [$FF00], a
    ld a, [wWon]
    and a
    ret nz
    ld a, [wPosition]
    ld b, a
    bit 0, c
    jr z, .left
    and 15
    cp 15
    ret z
    ld a, b
    inc a
    jr TryMove
.left:
    bit 1, c
    jr z, .up
    and 15
    ret z
    ld a, b
    dec a
    jr TryMove
.up:
    bit 2, c
    jr z, .down
    cp 16
    ret c
    sub 16
    jr TryMove
.down:
    bit 3, c
    ret z
    cp 176
    ret nc
    add 16
TryMove:
    ld [wCandidate], a
    ld l, a
    ld h, HIGH(wWorld)
    ld a, [hl]
    cp 1
    ret z
    cp 3
    jr nz, .pickup
    ld a, [wRemaining]
    and a
    ret nz
    ld a, 1
    ld [wWon], a
    ld a, $1B
    ldh [$FF47], a
    jr .move
.pickup:
    cp 2
    jr nz, .move
    xor a
    ld [hl], a
    ld a, [wCandidate]
    call MapAddress
    xor a
    ld [hl], a
    ld hl, wRemaining
    dec [hl]
    jr nz, .move
    ld a, EXIT_POS
    call MapAddress
    ld a, 4
    ld [hl], a
.move:
    ld a, [wCandidate]
    ld [wPosition], a
    ret
; A = world index; HL = background address. Preserves world state.
MapAddress:
    ld b, a
    and $F0
    ld l, a
    ld h, 0
    add hl, hl
    ld de, $9862
    add hl, de
    ld a, b
    and 15
    ld e, a
    ld d, 0
    add hl, de
    ret
WorldData:
${rows(world.tiles,'    DB')}
TileData:
${rows(tilesFor(pixels,'gameboy'),'    DB')}
`;}
function nes(world,pixels,count,exit){
  const addresses=Array.from({length:12},(_,y)=>0x2128+y*32);
  return `
START = ${world.start}
SIGNALS = ${count}
EXIT_POS = ${exit}
.segment "HEADER"
.byte $4E,$45,$53,$1A,2,1,0,0,0,0,0,0,0,0,0,0
.segment "ZEROPAGE"
position: .res 1
previous: .res 1
buttons: .res 1
remaining: .res 1
won: .res 1
candidate: .res 1
pad: .res 1
scratch: .res 1
.segment "BSS"
oam: .res 256
world: .res 192
.segment "CODE"
Reset:
    sei
    cld
    ldx #$FF
    txs
    inx
    stx $2000
    stx $2001
    stx $4010
    stx buttons
    stx previous
    lda #$40
    sta $4017
    jsr WaitVBlank
    jsr WaitVBlank
ResetWorld:
    lda #0
    sta $2001
    sta won
    lda #START
    sta position
    lda #SIGNALS
    sta remaining
    ldx #0
CopyWorld:
    lda WorldData,x
    sta world,x
    inx
    cpx #192
    bne CopyWorld
    ldx #0
    lda #$FF
ClearOAM:
    sta oam,x
    inx
    bne ClearOAM
    bit $2002
    lda #$20
    sta $2006
    lda #0
    sta $2006
    ldy #4
    ldx #0
ClearMap:
    sta $2007
    inx
    bne ClearMap
    dey
    bne ClearMap
    bit $2002
    lda #$3F
    sta $2006
    lda #0
    sta $2006
    ldx #0
CopyPalette:
    lda Palette,x
    sta $2007
    inx
    cpx #32
    bne CopyPalette
    ldx #0
    ldy #0
MapRow:
    bit $2002
    lda RowHigh,y
    sta $2006
    lda RowLow,y
    sta $2006
    lda #16
    sta scratch
MapColumn:
    lda world,x
    sta $2007
    inx
    dec scratch
    bne MapColumn
    iny
    cpy #12
    bne MapRow
    jsr DrawPlayer
    jsr ScrollReset
    lda #$1E
    sta $2001
MainLoop:
    jsr WaitVBlank
    jsr ReadInput
    jsr DrawPlayer
    jsr ScrollReset
    jmp MainLoop
WaitVBlank:
    bit $2002
    bpl WaitVBlank
    rts
ScrollReset:
    bit $2002
    lda #0
    sta $2000
    sta $2005
    sta $2005
    rts
DrawPlayer:
    lda position
    and #$F0
    lsr a
    clc
    adc #71
    sta oam
    lda #5
    sta oam+1
    lda #0
    sta oam+2
    lda position
    and #15
    asl a
    asl a
    asl a
    clc
    adc #64
    sta oam+3
    lda #0
    sta $2003
    lda #>oam
    sta $4014
    rts
ReadInput:
    lda #1
    sta $4016
    lda #0
    sta $4016
    sta pad
    ldx #8
ReadPad:
    lda $4016
    lsr a
    rol pad
    dex
    bne ReadPad
    lda previous
    eor #$FF
    and pad
    sta buttons
    lda pad
    sta previous
    lda buttons
    and #$80
    beq Directions
    ; Discard ReadInput return address before restarting the whole map.
    pla
    pla
    jmp ResetWorld
Directions:
    lda won
    bne InputDone
    lda position
    sta candidate
    lda buttons
    and #1
    beq Left
    lda position
    and #15
    cmp #15
    beq InputDone
    inc candidate
    jmp TryMove
Left:
    lda buttons
    and #2
    beq Down
    lda position
    and #15
    beq InputDone
    dec candidate
    jmp TryMove
Down:
    lda buttons
    and #4
    beq Up
    lda position
    cmp #176
    bcs InputDone
    clc
    adc #16
    sta candidate
    jmp TryMove
Up:
    lda buttons
    and #8
    beq InputDone
    lda position
    cmp #16
    bcc InputDone
    sec
    sbc #16
    sta candidate
    jmp TryMove
InputDone:
    rts
TryMove:
    ldx candidate
    lda world,x
    cmp #1
    beq InputDone
    cmp #3
    bne Pickup
    lda remaining
    bne InputDone
    lda #1
    sta won
    bit $2002
    lda #$3F
    sta $2006
    lda #0
    sta $2006
    lda #$28
    sta $2007
    jmp Move
Pickup:
    cmp #2
    bne Move
    lda #0
    sta world,x
    lda candidate
    jsr MapAddress
    lda #0
    sta $2007
    dec remaining
    bne Move
    lda #EXIT_POS
    jsr MapAddress
    lda #4
    sta $2007
Move:
    lda candidate
    sta position
    rts
; A = map index. Set PPU address for a single tile update during VBlank.
MapAddress:
    pha
    lsr a
    lsr a
    lsr a
    lsr a
    tax
    bit $2002
    lda RowHigh,x
    sta $2006
    pla
    and #15
    clc
    adc RowLow,x
    sta $2006
    rts
.segment "RODATA"
Palette:
.byte $0F,$21,$11,$30,$0F,$21,$11,$30,$0F,$21,$11,$30,$0F,$21,$11,$30
.byte $0F,$30,$28,$16,$0F,$30,$28,$16,$0F,$30,$28,$16,$0F,$30,$28,$16
RowLow:
${rows(addresses.map(a=>a&255),'.byte')}
RowHigh:
${rows(addresses.map(a=>a>>8),'.byte')}
WorldData:
${rows(world.tiles,'.byte')}
.segment "VECTORS"
.word Reset,Reset,Reset
.segment "CHARS"
${rows(tilesFor(pixels,'nes'),'.byte')}
.res 8192-96,0
`;}
