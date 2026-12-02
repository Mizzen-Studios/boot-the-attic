; SPECTRUM BOUNDARY: ROM-free 48K Z80 homebrew.
; Edit WALL_X from 24 to 18. Kempston Left/Right move the yellow square along row 12.
; The square starts at column 12, stops beside the red wall and does not wrap on the left.
; The wall is drawn at WALL_X+1, so the square can reach column WALL_X and no further.
; Strict assembler subset only: ; comments, ORG/EQU, and supported instructions.
WALL_X EQU 24
START_COL EQU 12
ROW_BASE EQU $5980
BG_ATTR EQU 1
PLAYER_ATTR EQU 70
WALL_ATTR EQU 66
ORG $8000
DI
LD SP,$FF00
XOR A
OUT ($FE),A
; Fill the bitmap with solid pixels. The attribute map supplies every colour.
LD HL,$4000
LD DE,$4001
LD BC,6143
LD (HL),255
LDIR
; Blue ink background in all 32 x 24 attribute cells.
LD HL,$5800
LD DE,$5801
LD BC,767
LD (HL),BG_ATTR
LDIR
; Wall: one attribute column at WALL_X+1, all 24 rows, in a distinct colour.
LD HL,$5800+WALL_X+1
LD DE,32
LD B,24
drawwall:
LD (HL),WALL_ATTR
ADD HL,DE
DJNZ drawwall
; Player: fixed row 12, start column 12. HL always holds the player's cell.
LD HL,ROW_BASE+START_COL
LD (HL),PLAYER_ATTR
loop:
; A busy delay paces movement without a ROM interrupt handler.
LD BC,4000
delay:
DEC BC
LD A,B
OR C
JR NZ,delay
IN A,($1F)
LD D,A
BIT 0,A
JR Z,tryleft
; Right: row 12 starts at a 32-byte boundary, so L AND 31 is the column.
LD A,L
AND 31
CP WALL_X
JR NC,loop
INC HL
LD (HL),PLAYER_ATTR
DEC HL
LD (HL),BG_ATTR
INC HL
JR loop
tryleft:
LD A,D
BIT 1,A
JR Z,loop
; Left: column 0 is the limit. No wrap into the previous row.
LD A,L
AND 31
JR Z,loop
DEC HL
LD (HL),PLAYER_ATTR
INC HL
LD (HL),BG_ATTR
DEC HL
JR loop
