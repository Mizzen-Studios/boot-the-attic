; Original Second Life test program, SPDX-License-Identifier: MIT.
; Runs on an Atari 400/800, 48 KiB RAM. No external firmware or game data.
; $3000: DLI count, $3001: NMIST from real DLI, $3002: P0PL,
; $3003: P1PL, $3004: P0PF, $3005: RANDOM.
; Joystick right separates player 1; fire clears collision latches every loop.
.segment "CODE"
sei
cld
lda #0
sta $d40e
sta $d400
sta $3000
sta $3001
sta $d01b
ldx #0
clear:
sta $4000,x
sta $4100,x
sta $4200,x
sta $4300,x
sta $4400,x
sta $4500,x
sta $4600,x
sta $4700,x
inx
bne clear
ldx #80
lda #$ff
players:
sta $4400,x
sta $4500,x
inx
cpx #112
bne players
; A solid playfield using ANTIC mode E, color 1.
ldx #0
lda #$55
screen:
sta $5000,x
sta $5100,x
sta $5200,x
sta $5300,x
sta $5400,x
sta $5500,x
sta $5600,x
sta $5700,x
sta $5800,x
sta $5900,x
sta $5a00,x
sta $5b00,x
sta $5c00,x
sta $5d00,x
sta $5e00,x
sta $5f00,x
inx
bne screen
lda #88
sta $d000
sta $d001
lda #0
sta $d008
sta $d009
lda #$2e
sta $d012
lda #$8e
sta $d013
lda #$46
sta $d016
lda #$02
sta $d01a
lda #$40
sta $d407
lda #3
sta $d01d
lda #3
sta $d20f
; Configure PIA joystick port input.
lda #$38
sta $d302
lda #0
sta $d300
lda #$3c
sta $d302
lda #<dli
sta $0200
lda #>dli
sta $0201
lda #<display_list
sta $d402
lda #>display_list
sta $d403
lda #$3e
sta $d400
lda #$80
sta $d40e
loop:
lda $d300
and #8
beq separate
lda #88
bne position
separate:
lda #152
position:
sta $d001
lda $d010
bne sample
sta $d01e
sample:
lda $d00c
sta $3002
lda $d00d
sta $3003
lda $d004
sta $3004
lda $d20a
sta $3005
jmp loop

dli:
pha
inc $3000
lda $d40f
sta $3001
lda #$26
sta $d01a
pla
rti

.segment "RODATA"
display_list:
.byte $70,$70,$70
.byte $ce
.word $5000
.repeat 95
.byte $0e
.endrepeat
.byte $41
.word display_list
