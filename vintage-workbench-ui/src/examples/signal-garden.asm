; SIGNAL GARDEN: original SECOND LIFE Atari 2600 homebrew.
; Assistant-authored. No commercial game data or proprietary firmware.
; Single-file ca65, NTSC, 4 KiB unbanked .A26 cartridge.
; Arrows move the lantern. Space toggles the garden color once per press.
; Enter resets. Change START_X or GARDEN_COLOR, rebuild, export the real ROM.
START_X = 64
START_Y = 88
GARDEN_COLOR = $C4
VSYNC = $00
VBLANK = $01
WSYNC = $02
COLUP0 = $06
COLUPF = $08
COLUBK = $09
CTRLPF = $0A
PF0 = $0D
PF1 = $0E
PF2 = $0F
RESP0 = $10
GRP0 = $1B
HMP0 = $20
HMOVE = $2A
INPT4 = $0C
SWCHA = $0280
SWCHB = $0282
INTIM = $0284
TIM64T = $0296
.segment "ZEROPAGE"
xpos: .res 1
ypos: .res 1
color: .res 1
fireHeld: .res 1
.segment "CODE"
Reset:
  sei
  cld
  ldx #$FF
  txs
  lda #0
Clear:
  sta $00,x
  dex
  bne Clear
  sta $00
  lda #START_X
  sta xpos
  lda #START_Y
  sta ypos
  lda #GARDEN_COLOR
  sta color
  lda #$1E
  sta COLUP0
  lda #$06
  sta COLUPF
  lda #1
  sta CTRLPF
  lda #$F0
  sta PF0
  lda #$81
  sta PF1
  lda #$81
  sta PF2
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
  lda SWCHB
  and #1
  bne Inputs
  jmp Reset
Inputs:
  lda SWCHA
  and #$80
  bne Left
  lda xpos
  cmp #142
  bcs Left
  inc xpos
Left:
  lda SWCHA
  and #$40
  bne Down
  lda xpos
  cmp #16
  bcc Down
  dec xpos
Down:
  lda SWCHA
  and #$20
  bne Up
  lda ypos
  cmp #174
  bcs Up
  inc ypos
Up:
  lda SWCHA
  and #$10
  bne Fire
  lda ypos
  cmp #9
  bcc Fire
  dec ypos
Fire:
  lda INPT4
  bmi Released
  lda fireHeld
  bne Position
  inc fireHeld
  lda color
  eor #$20
  sta color
  jmp Position
Released:
  lda #0
  sta fireHeld
Position:
  lda xpos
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
WaitBlank:
  lda INTIM
  bne WaitBlank
  sta WSYNC
  sta VBLANK
  lda color
  sta COLUBK
  ldy #0
Scanline:
  tya
  sec
  sbc ypos
  cmp #8
  bcs Empty
  tax
  lda Lantern,x
  jmp Draw
Empty:
  lda #0
Draw:
  sta WSYNC
  sta GRP0
  iny
  cpy #192
  bne Scanline
  lda #0
  sta GRP0
  lda #2
  sta VBLANK
  ldx #31
Overscan:
  sta WSYNC
  dex
  bne Overscan
  jmp Frame
.segment "RODATA"
Lantern:
.byte %00111100,%01100110,%11111111,%11011011
.byte %11011011,%11111111,%01100110,%00111100
.segment "VECTORS"
.word Reset, Reset, Reset
