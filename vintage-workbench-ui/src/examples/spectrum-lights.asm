; SPECTRUM LIGHTS: ROM-free 48K Z80 homebrew.
; Edit INK to 2 for red. Arrows move the bright square. Space changes border.
; This strict assembler uses ; comments, ORG/EQU/DB/DW/DS, and a documented
; instruction subset. No BASIC, ROM calls, macros, includes or IX/IY syntax.
INK EQU 6
ORG $8000
DI
LD SP,$FF00
XOR A
OUT ($FE),A
; Fill bitmap with solid pixels. The ULA attribute map supplies the colors.
LD HL,$4000
LD DE,$4001
LD BC,6143
LD (HL),255
LDIR
; Clear the 32 x 24 attribute cells to black ink and paper.
LD HL,$5800
LD DE,$5801
LD BC,767
LD (HL),0
LDIR
LD HL,$598F
loop:
LD (HL),INK+64
; A busy delay keeps joystick movement visible without a ROM interrupt handler.
LD BC,4000
delay:
DEC BC
LD A,B
OR C
JR NZ,delay
LD (HL),0
IN A,($1F)
BIT 0,A
JR Z,left
INC L
left:
BIT 1,A
JR Z,up
DEC L
up:
BIT 3,A
JR Z,down
LD DE,32
OR A
; Subtract one row using 16-bit addition of -32.
LD DE,$FFE0
ADD HL,DE
down:
BIT 2,A
JR Z,fire
LD DE,32
ADD HL,DE
fire:
AND 16
JR Z,black
LD A,1
black:
OUT ($FE),A
; Keep the square inside attribute RAM, wrapping at top/bottom.
LD A,H
CP $58
JR NC,checkbottom
LD H,$5A
checkbottom:
CP $5B
JR C,loop
LD H,$58
JP loop
