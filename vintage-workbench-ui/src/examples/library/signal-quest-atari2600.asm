; SECOND LIFE WORLD FOUNDRY - original assistant-authored generator.
; Original World Foundry seed 16x12 map and 8x8 player. No Kiro execution or template attribution.
; Arrows/joystick: one tile per new press. Fire/Space: restart.
; 8x8 monochrome player; solid walls, thin signals and an orange locked/green open exit. Tile textures reduce to native TIA shapes.
; Collect every signal, then enter the exit. Walls and locked exit block movement.
; Victory changes the native screen. No save/audio/scrolling.
; All graphics and program code are original, MIT licensed.
; Editable self-contained atari2600 native assembly follows.
; World Foundry / original NTSC 4 KiB cartridge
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
 lda #132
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
 cmp #10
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
 lda #33
 sta pos
 lda #3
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
 cpy #174
 bne NotExit
 lda remaining
 bne Blocked
 inc won
NotExit:
 sty pos
 lda Map,y
 cmp #2
 bne Blocked
 ldx #2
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
InitialPF: .byte $00,$ff,$ff,$f0,$ff,$0f,$00,$c0,$00,$00,$00,$0c,$00,$c0,$c4,$00,$00,$0c,$00,$c0,$c0,$00,$00,$0c,$00,$c0,$c0,$00,$00,$0c,$00,$c0,$c0,$00,$00,$0c,$00,$c0,$00,$00,$00,$0c,$00,$c0,$c0,$00,$00,$0c,$00,$c0,$c0,$00,$00,$0c,$00,$c1,$c0,$00,$01,$0c,$00,$c0,$00,$00,$00,$0c,$00,$ff,$ff,$f0,$ff,$0f
Map: .byte $01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$01,$01,$00,$00,$00,$00,$02,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01,$01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01,$01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01,$01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01,$01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$01,$01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01,$01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01,$01,$00,$00,$02,$00,$00,$00,$01,$00,$00,$00,$00,$00,$02,$00,$01,$01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$03,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01
Offsets: .byte $01,$01,$01,$01,$02,$02,$02,$02,$03,$03,$04,$04,$04,$04,$05,$05,$07,$07,$07,$07,$08,$08,$08,$08,$09,$09,$0a,$0a,$0a,$0a,$0b,$0b,$0d,$0d,$0d,$0d,$0e,$0e,$0e,$0e,$0f,$0f,$10,$10,$10,$10,$11,$11,$13,$13,$13,$13,$14,$14,$14,$14,$15,$15,$16,$16,$16,$16,$17,$17,$19,$19,$19,$19,$1a,$1a,$1a,$1a,$1b,$1b,$1c,$1c,$1c,$1c,$1d,$1d,$1f,$1f,$1f,$1f,$20,$20,$20,$20,$21,$21,$22,$22,$22,$22,$23,$23,$25,$25,$25,$25,$26,$26,$26,$26,$27,$27,$28,$28,$28,$28,$29,$29,$2b,$2b,$2b,$2b,$2c,$2c,$2c,$2c,$2d,$2d,$2e,$2e,$2e,$2e,$2f,$2f,$31,$31,$31,$31,$32,$32,$32,$32,$33,$33,$34,$34,$34,$34,$35,$35,$37,$37,$37,$37,$38,$38,$38,$38,$39,$39,$3a,$3a,$3a,$3a,$3b,$3b,$3d,$3d,$3d,$3d,$3e,$3e,$3e,$3e,$3f,$3f,$40,$40,$40,$40,$41,$41,$43,$43,$43,$43,$44,$44,$44,$44,$45,$45,$46,$46,$46,$46,$47,$47
Bits: .byte $c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c,$c0,$30,$0c,$03,$03,$0c,$30,$c0,$30,$c0,$c0,$30,$0c,$03,$03,$0c
Signals: .byte $25,$93,$9d
SignalBits: .byte 1,2,4,8,16,32,64,128,1,2,4,8,16,32,64,128
.align 256
PlayerSprite: .byte $10,$58,$3c,$ff,$7c,$78,$30,$01,0,0,0,0,0,0,0,0
BlankSprite: .byte 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0
.segment "VECTORS"
.word Reset,Reset,Reset
