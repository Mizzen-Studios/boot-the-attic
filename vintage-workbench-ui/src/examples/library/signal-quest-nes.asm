; SECOND LIFE WORLD FOUNDRY - original assistant-authored generator.
; Original World Foundry seed 16x12 map and 8x8 player. No Kiro execution or template attribution.
; D-pad: one tile per press. A (keyboard Z): restart.
; Four-index 8x8 player with transparent index 0; native NES palette.
; Collect every signal, then enter the exit. Walls and locked exit block movement.
; Victory changes the native screen. No save/audio/scrolling.
; All graphics and program code are original, MIT licensed.
; Editable self-contained ca65 6502 assembly follows.

START = 33
SIGNALS = 3
EXIT_POS = 174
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
.byte $28,$48,$68,$88,$A8,$C8,$E8,$08,$28,$48,$68,$88
RowHigh:
.byte $21,$21,$21,$21,$21,$21,$21,$22,$22,$22,$22,$22
WorldData:
.byte $01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01
.byte $01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$01
.byte $01,$00,$00,$00,$00,$02,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
.byte $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
.byte $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
.byte $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
.byte $01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$01
.byte $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
.byte $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
.byte $01,$00,$00,$02,$00,$00,$00,$01,$00,$00,$00,$00,$00,$02,$00,$01
.byte $01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$03,$01
.byte $01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01
.segment "VECTORS"
.word Reset,Reset,Reset
.segment "CHARS"
.byte $00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00
.byte $00,$6E,$00,$76,$00,$6E,$00,$FF,$FF,$91,$FF,$89,$FF,$91,$FF,$FF
.byte $00,$10,$28,$54,$28,$10,$00,$00,$00,$00,$10,$38,$10,$00,$00,$00
.byte $7E,$42,$5A,$7E,$7E,$7E,$7E,$00,$7E,$7E,$7E,$7E,$42,$5A,$7E,$00
.byte $7E,$42,$42,$42,$42,$42,$66,$00,$7E,$42,$42,$42,$42,$42,$66,$00
.byte $10,$18,$1C,$FF,$34,$30,$30,$00,$00,$48,$2C,$1E,$78,$68,$20,$01
.res 8192-96,0
