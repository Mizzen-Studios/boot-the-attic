; ANTIC FIELD GUIDE / original assistant-authored ROM-free Atari 800 program.
; Six character modes and eight bitmap modes in one native display list.
; Custom geometric font in RAM, not the Atari OS font. No OS/POKEY/sprites.
; Normal width. Change DMACTL $22 to $21 for the narrower playfield.
.setcpu "6502"
.segment "CODE"
  sei
  cld
  lda #0
  sta $d400
  sta $d40e
  sta $d01b
  sta $d01d
  ldx #0
prepare:
  txa
  sta $5000,x
  lda glyph_page,x
  sta $6000,x
  sta $6100,x
  sta $6200,x
  sta $6300,x
  inx
  bne prepare
  lda #$82
  sta $d01a
  lda #$26
  sta $d016
  lda #$4e
  sta $d017
  lda #$86
  sta $d018
  lda #$ce
  sta $d019
  lda #$60
  sta $d409
  lda #2
  sta $d401
  lda #<display_list
  sta $d402
  lda #>display_list
  sta $d403
  lda #$22
  sta $d400
forever:
  jmp forever
.segment "RODATA"
display_list:
  .byte $70,$70,$70
  ; Each text mode uses the same RAM names and the same original RAM font.
.repeat 6, index
  .byte $42+index
  .word $5000
  .byte $30
.endrepeat
  ; Four mode lines each make short bitmap modes visible beside taller ones.
.repeat 8, index
  .byte $48+index
  .word $5000
  .byte $08+index,$08+index,$08+index
.endrepeat
  .byte $41
  .word display_list
glyph_page:
.repeat 32
  .byte $81,$42,$24,$18,$18,$24,$42,$81
.endrepeat
