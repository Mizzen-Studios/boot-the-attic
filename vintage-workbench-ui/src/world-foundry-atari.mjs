// SPDX-License-Identifier: MIT
// Original World Foundry Atari 800 generator. Direct ANTIC/GTIA/PIA hardware.
// ANTIC D narrow playfield: 128x96 colour pixels, displayed as 256x192.
export function generateAtariWorld({target,world,pixels,signalCount,exit,tilePixels}) {
  if (target !== 'atari800') throw new Error('World Foundry Atari generator supports atari800 only.');
  if (!world || !Array.isArray(world.tiles) || world.tiles.length !== 192 ||
      world.tiles.some(t=>!Number.isInteger(t)||t<0||t>3) ||
      !Number.isInteger(world.start)||world.start<0||world.start>=192||world.tiles[world.start]!==0)
    throw new Error('Invalid Atari world map or start.');
  const count=world.tiles.filter(t=>t===2).length;
  if(count<1||count>16||world.tiles.filter(t=>t===3).length!==1)throw new Error('World requires one exit and 1–16 signals.');
  if(signalCount!==undefined&&signalCount!==count)throw new Error('Signal count mismatch.');
  if(exit!==undefined&&exit!==world.tiles.indexOf(3))throw new Error('Exit mismatch.');
  if(!Array.isArray(tilePixels)||tilePixels.length!==6||tilePixels.some(t=>t.length!==64||Array.from(t).some(p=>!Number.isInteger(p)||p<0||p>3)))
    throw new Error('Six 8×8 indexed tiles are required.');
  const bytes=a=>'.byte '+a.join(',')+'\n';
  const glyphs=tilePixels.flatMap(tile=>Array.from({length:16},(_,i)=>[0,1,2,3].reduce((v,j)=>(v<<2)|tile[Math.floor(i/2)*8+(i%2)*4+j],0)));
  const addresses=Array.from({length:192},(_,i)=>0x6000+Math.floor(i/16)*256+(i%16)*2);
  return `; WORLD FOUNDRY / original Atari 800 homebrew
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
lda #${world.start}
sta pos
lda #${count}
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
${bytes(world.tiles)}
address_low:
${bytes(addresses.map(a=>a&255))}
address_high:
${bytes(addresses.map(a=>a>>8))}
tile_data:
${bytes(glyphs)}
`;
}
