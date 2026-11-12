; SECOND LIFE WORLD FOUNDRY - original assistant-authored generator.
; Original World Foundry seed 16x12 map and 8x8 player. No Kiro execution or template attribution.
; Arrows/joystick port 2: one tile per new press. Space/fire: restart.
; One-bit 8x8 silhouettes with native tile colour. Every nonzero drawing index becomes ink.
; Collect every signal, then enter the exit. Walls and locked exit block movement.
; Victory changes the native screen. No save/audio/scrolling.
; All graphics and program code are original, MIT licensed.
; Editable self-contained c64 native assembly follows.
; SECOND LIFE WORLD FOUNDRY - original MIT-licensed ca65 6510 source.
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
 lda #33
 sta POSITION
 lda #3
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
 ldx #174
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
.byte $FC,$FD,$FE,$FF,$00,$01,$02,$03,$04,$05,$06,$07,$08,$09,$0A,$0B
.byte $24,$25,$26,$27,$28,$29,$2A,$2B,$2C,$2D,$2E,$2F,$30,$31,$32,$33
.byte $4C,$4D,$4E,$4F,$50,$51,$52,$53,$54,$55,$56,$57,$58,$59,$5A,$5B
.byte $74,$75,$76,$77,$78,$79,$7A,$7B,$7C,$7D,$7E,$7F,$80,$81,$82,$83
.byte $9C,$9D,$9E,$9F,$A0,$A1,$A2,$A3,$A4,$A5,$A6,$A7,$A8,$A9,$AA,$AB
.byte $C4,$C5,$C6,$C7,$C8,$C9,$CA,$CB,$CC,$CD,$CE,$CF,$D0,$D1,$D2,$D3
.byte $EC,$ED,$EE,$EF,$F0,$F1,$F2,$F3,$F4,$F5,$F6,$F7,$F8,$F9,$FA,$FB
.byte $14,$15,$16,$17,$18,$19,$1A,$1B,$1C,$1D,$1E,$1F,$20,$21,$22,$23
.byte $3C,$3D,$3E,$3F,$40,$41,$42,$43,$44,$45,$46,$47,$48,$49,$4A,$4B
.byte $64,$65,$66,$67,$68,$69,$6A,$6B,$6C,$6D,$6E,$6F,$70,$71,$72,$73
.byte $8C,$8D,$8E,$8F,$90,$91,$92,$93,$94,$95,$96,$97,$98,$99,$9A,$9B
.byte $B4,$B5,$B6,$B7,$B8,$B9,$BA,$BB,$BC,$BD,$BE,$BF,$C0,$C1,$C2,$C3
AddressHigh:
.byte $04,$04,$04,$04,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05
.byte $05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05
.byte $05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05
.byte $05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05
.byte $05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05
.byte $05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05
.byte $05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05,$05
.byte $06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06
.byte $06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06
.byte $06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06
.byte $06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06
.byte $06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06,$06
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
TileData:
.byte $00,$00,$00,$00,$00,$00,$00,$00,$FF,$FF,$FF,$FF,$FF,$FF,$FF,$FF
.byte $00,$10,$38,$7C,$38,$10,$00,$00,$7E,$7E,$7E,$7E,$7E,$7E,$7E,$00
.byte $7E,$42,$42,$42,$42,$42,$66,$00,$10,$58,$3C,$FF,$7C,$78,$30,$01
ProgramEnd:
.assert ProgramEnd <= $2000, lderror, "World source overlaps character RAM"
