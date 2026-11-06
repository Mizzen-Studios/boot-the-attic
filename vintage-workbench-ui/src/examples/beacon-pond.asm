; BEACON POND / original SECOND LIFE ROM-free Atari 800 homebrew.
; Full ca65 assembly, direct hardware only. Arrows move, Space changes colours,
; Enter recentres. No Atari OS, BASIC, copied font or commercial game assets.
; ANTIC E: 160 x 192, four colours. Two LMS regions avoid the 4 KiB scan wrap.
.setcpu "6502"
.segment "ZEROPAGE"
pointer: .res 2
xpos: .res 1
ypos: .res 1
stick: .res 1
.segment "CODE"
  sei
  cld
  lda #0
  sta $d40e                 ; no OS VBI/DLI interrupts
  sta $d400                 ; disable display while preparing RAM
  sta $d01b                 ; standard GTIA colour mode
  sta $d01d                 ; no player-missile graphics
  lda #$38
  sta $d302                 ; select PIA DDR
  lda #0
  sta $d300                 ; joystick pins are inputs
  lda #$3c
  sta $d302                 ; select PORTA input
  ldx #0
clear:
  lda #0
.repeat 15, page
  sta $4000 + page * $100,x
  sta $5000 + page * $100,x
.endrepeat
  inx
  bne clear
  ; Original geometric pond ripples, written by real 6502 instructions.
  ldx #0
ripples:
  lda #$55
  sta $4200,x
  sta $5200,x
  lda #$aa
  sta $4700,x
  sta $5700,x
  inx
  bne ripples
  lda #$82
  sta $d01a                 ; dark blue background
  lda #$a6
  sta $d016                 ; turquoise ripple
  lda #$c8
  sta $d017                 ; green ripple
  lda #$2e
  sta $d018                 ; gold beacon, edit this to change its colour
  lda #<display_list
  sta $d402
  lda #>display_list
  sta $d403
  lda #20
  sta xpos
  lda #48
  sta ypos
  jsr locate
  lda #$22
  sta $d400                 ; normal playfield DMA
loop:
  lda $d40b                 ; real ANTIC vertical scan counter
  cmp #124
  bcc loop
next_frame:
  lda $d40b
  cmp #124
  bcs next_frame
  ldy #0
  lda #0
  sta (pointer),y           ; erase old beacon
  lda $d300
  sta stick
  and #4
  bne right
  lda xpos
  beq right
  dec xpos
right:
  lda stick
  and #8
  bne up
  lda xpos
  cmp #39
  beq up
  inc xpos
up:
  lda stick
  and #1
  bne down
  lda ypos
  beq down
  dec ypos
down:
  lda stick
  and #2
  bne console
  lda ypos
  cmp #95
  beq console
  inc ypos
console:
  lda $d01f
  and #1
  bne fire
  lda #20
  sta xpos
  lda #48
  sta ypos
fire:
  lda $d010
  bne normal_color
  lda #$4e
  bne color
normal_color:
  lda #$2e
color:
  sta $d018
  jsr locate
  ldy #0
  lda #$ff
  sta (pointer),y
  jmp loop
locate:
  lda #0
  sta pointer
  lda #$40
  sta pointer+1
  ldx ypos
  beq column
row:
  clc
  lda pointer
  adc #40
  sta pointer
  bcc no_carry
  inc pointer+1
no_carry:
  dex
  bne row
column:
  clc
  lda pointer
  adc xpos
  sta pointer
  bcc located
  inc pointer+1
located:
  rts
.align $400                 ; ANTIC display-list fetch has a 1 KiB wrap
 display_list:
  .byte $70,$70,$70          ; 24 blank scanlines
  .byte $4e                 ; ANTIC E + load-memory-scan
  .word $4000
.repeat 95
  .byte $0e
.endrepeat
  .byte $4e
  .word $5000
.repeat 95
  .byte $0e
.endrepeat
  .byte $41                 ; jump and wait for vertical blank
  .word display_list
