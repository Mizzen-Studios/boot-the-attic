/** Numeric location and mask of a tile's two native TIA playfield bits. */
export function worldPlayfieldBits(cell) {
  if (!Number.isInteger(cell) || cell < 0 || cell >= 192) throw new RangeError('Invalid playfield cell.');
  const x=cell%16, row=Math.floor(cell/16)*6;
  if(x<4)return {offset:row+1,mask:0xc0>>(x*2)};
  if(x<8)return {offset:row+2,mask:3<<((x-4)*2)};
  if(x<10)return {offset:row+3,mask:0x30<<((x-8)*2)};
  if(x<14)return {offset:row+4,mask:0xc0>>((x-10)*2)};
  return {offset:row+5,mask:3<<((x-14)*2)};
}
/** Original NTSC 4 KiB World Foundry kernel. TIA adaptation: solid walls,
 * half-cell signals, a colored exit marker and monochrome user sprite; tile textures are not used. */
export function generateVCSWorld({world,pixels,signalCount,exit,tilePixels}) {
  if(!world||!Array.isArray(world.tiles))throw new Error('VCS requires world.tiles');
  const cells=Array.from(world.tiles);
  if(cells.length!==192||cells.some(v=>!Number.isInteger(v)||v<0||v>3))throw new Error('VCS requires 192 tiles (0–3)');
  const start=world.start;
  if(!Number.isInteger(exit)||!Number.isInteger(start))throw new Error('Invalid start/exit');
  const signals=cells.map((v,i)=>v===2?i:-1).filter(i=>i>=0);
  if(signals.length<1||signals.length>16||exit<0||exit>191||start<0||start>191)throw new Error('VCS needs 1–16 signals and valid start/exit');
  if(!Array.isArray(tilePixels)||tilePixels.length!==6||tilePixels.some(a=>!Array.isArray(a)||a.length!==64||a.some(v=>!Number.isInteger(v)||v<0||v>3)))throw new Error('VCS requires six 64-pixel tiles');
  if(signalCount!==signals.length)throw new Error('Signal count mismatch');
  const art=tilePixels[5];
  if(!Array.isArray(pixels)||pixels.length!==64||pixels.some((v,i)=>v!==art[i]))throw new Error('VCS pixels must match player tile');
  if(cells[start]===1||cells[start]===2||cells[start]===3||cells[exit]!==3||cells.filter(v=>v===3).length!==1)throw new Error('VCS start must be floor and exit unique');
  const sprite=Array.from({length:8},(_,y)=>Array.from({length:8},(_,x)=>art[y*8+x]?128>>x:0).reduce((a,b)=>a|b,0));
  const masks=new Array(72).fill(0),offsets=[],bits=[];
  for(let i=0;i<192;i++){
    const {offset,mask}=worldPlayfieldBits(i);
    offsets.push(offset);bits.push(mask);
    if(cells[i]===1)masks[offset]|=mask;
    else if(cells[i]===2)masks[offset]|=mask&-mask;
  }
  const bytes=a=>a.map(n=>'$'+n.toString(16).padStart(2,'0')).join(',');
  return `; World Foundry / original NTSC 4 KiB cartridge
; Arrows: one tile per fresh press. Fire: restart. Collect thin signals then exit.
; Native adaptation: solid walls, thin signals, orange/green exit missile,
; and monochrome 8x8 user sprite. Other five authored tile textures are not rendered.
VSYNC=$00
VBLANK=$01
WSYNC=$02
COLUP1=$07
NUSIZ1=$05
RESM1=$13
HMM1=$23
ENAM1=$1e
COLUP0=$06
COLUPF=$08
COLUBK=$09
PF0=$0d
PF1=$0e
PF2=$0f
RESP0=$10
GRP0=$1b
HMP0=$20
HMOVE=$2a
INPT4=$0c
SWCHA=$0280
INTIM=$0284
TIM64T=$0296
.segment "ZEROPAGE"
pos: .res 1
remaining: .res 1
won: .res 1
held: .res 1
candidate: .res 1
seen: .res 2
row: .res 1
playerRow: .res 1
ptr: .res 2
scratch: .res 1
fireHeld: .res 1
playfield: .res 72
.segment "CODE"
Reset:
 sei
 cld
 ldx #$ff
 txs
 lda #0
Clear:
 sta $00,x
 dex
 bne Clear
 sta $00
 jsr Restart
Frame:
 lda #2
 sta VBLANK
 sta VSYNC
 sta WSYNC
 sta WSYNC
 sta WSYNC
 lda #0
 sta VSYNC
 lda #43
 sta TIM64T
 lda INPT4
 bmi FireReleased
 lda fireHeld
 bne Input
 inc fireHeld
 jsr Restart
 jmp Input
FireReleased:
 lda #0
 sta fireHeld
Input:
 lda SWCHA
 and #$f0
 tax
 eor #$f0
 and held
 stx held
 eor #$f0
 tax
 cmp #$f0
 beq Position
 lda won
 bne Position
 lda pos
 sta candidate
 txa
 and #$80
 bne Left
 lda pos
 and #15
 cmp #15
 beq Position
 inc candidate
 jmp Move
Left:
 txa
 and #$40
 bne Down
 lda pos
 and #15
 beq Position
 dec candidate
 jmp Move
Down:
 txa
 and #$20
 bne Up
 lda pos
 cmp #176
 bcs Position
 clc
 adc #16
 sta candidate
 jmp Move
Up:
 txa
 and #$10
 bne Position
 lda pos
 cmp #16
 bcc Position
 sec
 sbc #16
 sta candidate
Move:
 jsr TryMove
Position:
 lda pos
 lsr
 lsr
 lsr
 lsr
 sta playerRow
 lda pos
 and #15
 asl
 asl
 asl
 clc
 adc #16
 sta WSYNC
 sec
Coarse:
 sbc #15
 bcs Coarse
 eor #7
 asl
 asl
 asl
 asl
 sta HMP0
 sta RESP0
 sta WSYNC
 sta HMOVE
 lda #0
 sta HMP0
 lda #${20+(exit%16)*8}
 sta WSYNC
 sec
ExitCoarse:
 sbc #15
 bcs ExitCoarse
 eor #7
 asl
 asl
 asl
 asl
 sta HMM1
 sta RESM1
 sta WSYNC
 sta HMOVE
 lda #$30
 sta NUSIZ1
 lda #$46
 ldx remaining
 bne LockedColor
 lda #$c8
LockedColor:
 sta COLUP1
 lda #$1e
 sta COLUP0
 lda #$86
 sta COLUPF
 lda won
 beq Dark
 lda #$c4
Dark:
 sta COLUBK
WaitBlank:
 lda INTIM
 bne WaitBlank
 sta WSYNC
 sta VBLANK
 lda #0
 sta row
 ldx #0
 jmp SetupRow
NextRow:
 sta WSYNC
 lda #0
 sta GRP0
 sta PF0
 sta PF1
 sta PF2
 sta ENAM1
 inc row
 txa
 clc
 adc #6
 tax
 lda row
 cmp #12
 bne SetupRow
 jmp VisibleEnd
SetupRow:
 sta WSYNC
 lda row
 cmp #${Math.floor(exit/16)}
 beq ExitPresent
 lda #0
 jmp ExitAbsent
ExitPresent:
 lda #2
ExitAbsent:
 sta ENAM1
 lda #<BlankSprite
 sta ptr
 lda #>BlankSprite
 sta ptr+1
 lda row
 cmp playerRow
 bne NoPlayer
 lda #<PlayerSprite
 sta ptr
 lda #>PlayerSprite
 sta ptr+1
NoPlayer:
 ldy #0
 lda (ptr),y
 jmp Scanline
 ; 14 picture lines plus two row-setup separators = 16 scanlines/cell.
 ; Each taken kernel iteration uses <=72 CPU cycles, including WSYNC.
 .align 256
Scanline:
 sta WSYNC
 sta GRP0
 lda playfield,x
 sta PF0
 lda playfield+1,x
 sta PF1
 lda playfield+2,x
 sta PF2
 .repeat 6
 nop
 .endrepeat
 lda playfield+3,x
 sta PF0
 lda playfield+4,x
 sta PF1
 lda playfield+5,x
 sta PF2
 iny
 lda (ptr),y
 cpy #14
 bne Scanline
 jmp NextRow
VisibleEnd:
 lda #2
 sta VBLANK
 ldx #31
Overscan:
 sta WSYNC
 dex
 bne Overscan
 jmp Frame
Restart:
 lda #${start}
 sta pos
 lda #${signals.length}
 sta remaining
 lda #0
 sta won
 sta seen
 sta seen+1
 lda #$f0
 sta held
 ldx #71
Copy:
 lda InitialPF,x
 sta playfield,x
 dex
 bpl Copy
 rts
TryMove:
 ldy candidate
 lda Map,y
 cmp #1
 beq Blocked
 cpy #${exit}
 bne NotExit
 lda remaining
 bne Blocked
 inc won
NotExit:
 sty pos
 lda Map,y
 cmp #2
 bne Blocked
 ldx #${signals.length-1}
FindSignal:
 tya
 cmp Signals,x
 beq FoundSignal
 dex
 bpl FindSignal
 rts
FoundSignal:
 lda SignalBits,x
 sta scratch
 txa
 lsr
 lsr
 lsr
 tax
 lda seen,x
 and scratch
 bne Blocked
 lda seen,x
 ora scratch
 sta seen,x
 dec remaining
 ldx Offsets,y
 lda Bits,y
 eor #$ff
 and playfield,x
 sta playfield,x
Blocked:
 rts
.segment "RODATA"
InitialPF: .byte ${bytes(masks)}
Map: .byte ${bytes(cells)}
Offsets: .byte ${bytes(offsets)}
Bits: .byte ${bytes(bits)}
Signals: .byte ${bytes(signals)}
SignalBits: .byte 1,2,4,8,16,32,64,128,1,2,4,8,16,32,64,128
.align 256
PlayerSprite: .byte ${bytes(sprite)},0,0,0,0,0,0,0,0
BlankSprite: .byte 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
.segment "VECTORS"
.word Reset,Reset,Reset
`;
}
