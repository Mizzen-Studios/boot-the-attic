; SECOND LIFE WORLD FOUNDRY - original assistant-authored generator.
; Original World Foundry seed 16x12 map and 8x8 player. No Kiro execution or template attribution.
; Arrows/joystick: one tile per new press. Fire/Space: restart. Allow a few frames for map redraw.
; Four indexed colours in a fixed Atari palette. Authored 8x8 tiles displayed at 2x size by ANTIC.
; Collect every signal, then enter the exit. Walls and locked exit block movement.
; Victory changes the native screen. No save/audio/scrolling.
; All graphics and program code are original, MIT licensed.
; Editable self-contained atari native assembly follows.
; WORLD FOUNDRY / original Atari 800 homebrew
; Arrows/joystick: one tile per fresh direction press. Fire/Space: restart.
; Collect all signals, then enter the exit. Win freezes movement.
; Four-colour ANTIC D pixels retain all authored tile indices.
; Debug RAM: $80 position, $81 remaining, $82 won, $7000 mutable map.
.setcpu "6502"
pos=$80
remaining=$81
won=$82
previous=$83
current=$84
candidate=$85
ptr=$86
glyph=$88
cell=$89
row=$8a
.segment "CODE"
sei
cld
ldx #$ff
txs
lda #0
sta $d40e
sta $d400
sta $d01b
sta $d01d
lda #$38
sta $d302
lda #0
sta $d300
lda #$3c
sta $d302
lda #$02
sta $d01a
lda #$86
sta $d016
lda #$2a
sta $d017
lda #$0e
sta $d018
lda #<display_list
sta $d402
lda #>display_list
sta $d403
jsr restart
lda #$21
sta $d400
main:
lda $d40b
cmp #124
bcc main
wait_top:
lda $d40b
cmp #124
bcs wait_top
lda $d010
bne read_stick
jsr restart
jmp main
read_stick:
lda $d300
eor #$ff
and #15
sta current
lda previous
eor #$ff
and current
tax
lda current
sta previous
lda won
bne main
txa
and #1
bne up
txa
and #2
bne down
txa
and #4
bne left
txa
and #8
bne right
jmp main
up:
lda pos
cmp #16
bcc main
sec
sbc #16
jmp try_move
down:
lda pos
cmp #176
bcs main
clc
adc #16
jmp try_move
left:
lda pos
and #15
beq main
lda pos
sec
sbc #1
jmp try_move
right:
lda pos
and #15
cmp #15
beq main
lda pos
clc
adc #1
try_move:
sta candidate
tax
lda $7000,x
cmp #1
beq blocked
cmp #3
bne signal
lda remaining
bne blocked
lda #1
sta won
lda #$c6
sta $d01a
jmp move
signal:
cmp #2
bne move
dec remaining
lda #0
sta $7000,x
move:
lda candidate
sta pos
jsr draw
blocked:
jmp main
restart:
lda #33
sta pos
lda #3
sta remaining
lda #0
sta won
lda #$02
sta $d01a
lda $d300
eor #$ff
and #15
sta previous
ldx #0
reset_map:
lda initial_map,x
sta $7000,x
inx
cpx #192
bne reset_map
jsr draw
rts
draw:
lda #0
sta cell
draw_cell:
ldx cell
lda address_low,x
sta ptr
lda address_high,x
sta ptr+1
lda $7000,x
cmp #3
bne choose_player
ldy remaining
bne choose_player
lda #4
choose_player:
cpx pos
bne choose_glyph
lda #5
choose_glyph:
asl a
asl a
asl a
asl a
sta glyph
lda #8
sta row
draw_row:
ldx glyph
ldy #0
lda tile_data,x
sta (ptr),y
inx
iny
lda tile_data,x
sta (ptr),y
inx
stx glyph
clc
lda ptr
adc #32
sta ptr
bcc same_page
inc ptr+1
same_page:
dec row
bne draw_row
inc cell
lda cell
cmp #192
bne draw_cell
rts
.segment "RODATA"
display_list:
.byte $70,$70,$70,$4d
.word $6000
.repeat 95
.byte $0d
.endrepeat
.byte $41
.word display_list
initial_map:
.byte 1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,2,0,1,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,1,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,1,0,0,2,0,0,0,1,0,0,0,0,0,2,0,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,3,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1

address_low:
.byte 0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30

address_high:
.byte 96,96,96,96,96,96,96,96,96,96,96,96,96,96,96,96,97,97,97,97,97,97,97,97,97,97,97,97,97,97,97,97,98,98,98,98,98,98,98,98,98,98,98,98,98,98,98,98,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,99,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,100,101,101,101,101,101,101,101,101,101,101,101,101,101,101,101,101,102,102,102,102,102,102,102,102,102,102,102,102,102,102,102,102,103,103,103,103,103,103,103,103,103,103,103,103,103,103,103,103,104,104,104,104,104,104,104,104,104,104,104,104,104,104,104,104,105,105,105,105,105,105,105,105,105,105,105,105,105,105,105,105,106,106,106,106,106,106,106,106,106,106,106,106,106,106,106,106,107,107,107,107,107,107,107,107,107,107,107,107,107,107,107,107

tile_data:
.byte 0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,170,170,150,86,170,170,149,150,170,170,150,86,170,170,255,255,0,0,1,0,6,64,27,144,6,64,1,0,0,0,0,0,63,252,58,172,59,236,63,252,53,92,55,220,63,252,0,0,63,252,48,12,48,12,48,12,48,12,48,12,60,60,0,0,1,0,33,192,9,240,87,253,47,144,45,128,13,0,0,2

