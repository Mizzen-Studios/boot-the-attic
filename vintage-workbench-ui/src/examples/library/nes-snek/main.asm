; SNEK, by Zorchenhimer. MIT-licensed existing homebrew game.
; Upstream: https://github.com/zorchenhimer/nes-snek
; Pinned commit: cb18007c9194b7ff579353115c26091f319806ef
; Second Life adaptation: single-file iNES NROM-256; original code/art.
; Enter: start/pause/restart. Arrow keys: turn. Eat food, avoid walls/self.
; Experiment: change FIELD_COLOR from $09 to $0C; rebuild.
; SPEED is frames per movement. Larger values mean a slower snake.
; Bitmap assets are inlined below; no external files or runtime library.
; Adaptation and reset/counter fixes are assistant-authored, MIT.
;
; Copyright (C) 2023 Zorchenhimer
; 
; Permission is hereby granted, free of charge, to any person obtaining a copy
; of this software and associated documentation files (the "Software"), to deal
; in the Software without restriction, including without limitation the rights to
; use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
; of the Software, and to permit persons to whom the Software is furnished to do
; so, subject to the following conditions:
; 
; The above copyright notice and this permission notice shall be included in all
; copies or substantial portions of the Software.
; 
; THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
; IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
; FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
; AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
; LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
; FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
; DEALINGS IN THE SOFTWARE.

.segment "HEADER"
.byte $4E,$45,$53,$1A,2,1,1,0
.res 8,0
.feature underline_in_numbers
.segment "ZEROPAGE"
Sleeping: .res 1
Pointer: .res 2
Pointer2: .res 2
Pointer3: .res 2
TmpA: .res 1
TmpX: .res 1
TmpY: .res 1
TmpZ: .res 1
BinOutput: .res 3
NextHead: .res 1
PrevHead: .res 1
NextTail: .res 1
PrevTail: .res 1
Direction: .res 1
NextDirection: .res 1
TailDirection: .res 1
Controller: .res 1
Controller_Old: .res 1
SPEED = 10
FIELD_COLOR = $09
FAST = 7
Count: .res 1
Elongate: .res 1
Collided: .res 1
SpriteAddrPointer: .res 2
SpriteCoordPointer: .res 2
Countdown: .res 2
Survive: .res 1
IsPaused: .res 1
PPUBuffer: .res 10*3
BufferIdx: .res 1
SnekHeadX: .res 1
SnekHeadY: .res 1
SnekTailX: .res 1
SnekTailY: .res 1
PrevX: .res 1
PrevY: .res 1
.enum Dir
Up = 0
Right
Down
Left
.endenum
.segment "BSS"
OamStart:
SpriteZero: .res 4
LogoSprites: .res (8*3*4)
LogoXOffset = 96
LogoYOffset = 63
OtherSpriteCount = 35
OtherSprites: .res OtherSpriteCount*4
CountSprites: .res 3*4
FoodSprite: .res 4
.segment "BSS"
.res $200-(*-OamStart)
Playfield: .res 20*28
.segment "VECTORS"
.word NMI
.word RESET
.word IRQ
SpriteId = $1E
.enum Corner
Right_UP   = 0
Up_Right   = 1
Right_Down = 2
Down_Right = 3
Down_Left = 0
Left_Up   = 1
Up_Left   = 2
Left_Down = 3
.endenum
.enum SNEK
Corner_BR = 0
Corner_BL
Corner_TR
Corner_TL
Butt_Up
Butt_Right
Butt_Down
Butt_Left
Head_Up
Head_Right
Head_Down
Head_Left
Vertical
Horizontal
.endenum
PlayfieldA = $86
PlayfieldB = $87
Playfield_Width = 28
Playfield_Height = 20
.segment "CODE"
BUTTON_A        = 1 << 7
BUTTON_B        = 1 << 6
BUTTON_SELECT   = 1 << 5
BUTTON_START    = 1 << 4
BUTTON_UP       = 1 << 3
BUTTON_DOWN     = 1 << 2
BUTTON_LEFT     = 1 << 1
BUTTON_RIGHT    = 1 << 0
IRQ:
rti
NMI:
pha
txa
pha
tya
pha
lda #$FF
sta Sleeping
lda #$00
sta $2003
lda #$02
sta $4014
lda IsPaused
beq @notPaused
jsr WritePausedPal
jmp @pauseDone
@notPaused:
jsr WriteGamePal
@pauseDone:
lda BufferIdx
bmi @bufferDone
ldx #0
@loop:
lda PPUBuffer, x
sta TmpX
inx
ldy PPUBuffer, x
inx
clc
lda PlayfieldAddrLo, y
adc TmpX
sta Pointer3+0
lda PlayfieldAddrHi, y
adc #0
sta Pointer3+1
sta $2006
lda Pointer3+0
sta $2006
tya
eor TmpX
lsr a
and #$01
sta TmpX
lda PPUBuffer, x
bne :+
lda TmpX
ora #PlayfieldA
sta $2007
jmp :++
:
and #$0F
sta TmpY
lda TmpX
eor #$01
asl a
asl a
asl a
asl a
ora TmpY
sta $2007
:
inx
cpx BufferIdx
beq @bufferDone
cpx #(10*3)
beq @bufferDone
jmp @loop
@bufferDone:
lda #0
sta $2005
sta $2005
lda #%1000_0000
sta $2000
lda #$FF
ldx #0
:
sta PPUBuffer, x
inx
sta PPUBuffer, x
inx
sta PPUBuffer, x
inx
cpx #(10*3)
bne :-
sta BufferIdx
pla
tay
pla
tax
pla
rti
RESET:
sei
cld
ldx #$40
stx $4017
ldx #$FF
txs
inx
stx $2000
stx $2001
stx $4010
:
bit $2002
bpl :-
:
lda #$00
sta $0000, x
sta $0100, x
sta $0200, x
sta $0300, x
sta $0400, x
sta $0500, x
sta $0600, x
sta $0700, x
inx
bne :-
:
bit $2002
bpl :-
GameReset:
lda #0
sta Survive
sta Elongate
sta Collided
ldx #0
lda #$FF
:
sta $200, x
inx
bne :-
lda #$00
sta $2003
lda #$02
sta $4014
lda #$23
sta $2006
lda #$C0
sta $2006
ldy #64
lda #$FF
:
sta $2007
dey
bne :-
jsr DrawScreen
TotalFood = (28*20)-3+1
lda #.lobyte(TotalFood)
sta Countdown+0
lda #.hibyte(TotalFood)
sta Countdown+1
lda #Dir::Right
sta TailDirection
lda #Dir::Right
sta Direction
sta NextDirection
jsr ResetPlayfield
jsr RedrawPlayfield
jsr SetLogo
WordsYOffset = 8*6
WordsXOffset = 8*1
ldy #1
.repeat 5, i
lda #LogoXOffset+(i*8)+WordsXOffset
sta OtherSprites+(i*4)+3
lda #LogoYOffset+WordsYOffset
sta OtherSprites+(i*4)+0
lda MenuA+i
sta OtherSprites+(i*4)+1
sty OtherSprites+(i*4)+2
.endrepeat
.repeat 5, i
lda #LogoXOffset+(i*8)+WordsXOffset+8
sta OtherSprites+(i*4)+(5*4)+3
lda #LogoYOffset+WordsYOffset+8
sta OtherSprites+(i*4)+(5*4)+0
lda MenuB+i
sta OtherSprites+(i*4)+(5*4)+1
sty OtherSprites+(i*4)+(5*4)+2
.endrepeat
jsr WritePausedPal
lda #$FF
sta BufferIdx
lda #0
sta $2005
sta $2005
lda #%1000_0000
sta $2000
lda #%0001_1110
sta $2001
lda #1
sta IsPaused
jsr WaitForNMI
jsr WaitForNMI
lda #SPEED
sta Count
StartFrame:
jsr ReadControllers
lda #BUTTON_START
jsr ButtonPressed
bne :+
jsr WaitForNMI
jmp StartFrame
:   jsr ClearSprites
.repeat 3, i
lda #208
sta CountSprites+(4*i)+0
lda BinOutput+i
ora #$F0
sta CountSprites+(4*i)+1
lda #1
sta CountSprites+(4*i)+2
lda #(24 + (8*i))
sta CountSprites+(4*i)+3
.endrepeat
lda #0
sta IsPaused
jsr WaitForNMI
jsr WriteGamePal
lda #0
sta $2005
sta $2005
lda #%1000_0000
sta $2000
Frame:
lda Survive
beq :+
sec
lda Countdown+0
sbc #1
sta Countdown+0
lda Countdown+1
sbc #0
sta Countdown+1
bne :+
lda Countdown+0
bne :+
jmp Collide
:
.repeat 3, i
lda BinOutput+i
ora #$30
sta CountSprites+(4*i)+1
.endrepeat
jsr ReadControllers
lda #BUTTON_START
jsr ButtonPressed
beq :+
lda #1
sta IsPaused
jsr WaitForNMI
jmp FramePaused
:
lda #BUTTON_UP
jsr ButtonPressed
beq :+
lda Direction
cmp #Dir::Down
beq :+
lda #Dir::Up
sta NextDirection
:
lda #BUTTON_RIGHT
jsr ButtonPressed
beq :+
lda Direction
cmp #Dir::Left
beq :+
lda #Dir::Right
sta NextDirection
:
lda #BUTTON_DOWN
jsr ButtonPressed
beq :+
lda Direction
cmp #Dir::Up
beq :+
lda #Dir::Down
sta NextDirection
:
lda #BUTTON_LEFT
jsr ButtonPressed
beq :+
lda Direction
cmp #Dir::Right
beq :+
lda #Dir::Left
sta NextDirection
:
dec Count
beq :+
jsr WaitForNMI
jmp Frame
:
lda Survive
bne :+
lda #SPEED
jmp :++
:   lda #FAST
:   sta Count
lda NextDirection
sta Direction
lda Survive
beq :+
cmp #1
bne @notLonger
lda #2
sta Survive
jmp @tailDone
:
lda Elongate
beq @notLonger
lda #0
sta Elongate
jmp @tailDone
@notLonger:
ldx SnekTailY
lda PlayfieldMemLo, x
sta Pointer+0
lda PlayfieldMemHi, x
sta Pointer+1
ldy SnekTailX
lda (Pointer), y
and #$0F
sta PrevTail
lda #0
sta (Pointer), y
ldy BufferIdx
bpl :+
iny
:
lda SnekTailX
sta PPUBuffer, y
iny
lda SnekTailY
sta PPUBuffer, y
iny
lda #0
sta PPUBuffer, y
iny
sty BufferIdx
lda PrevTail
and #$03
bne :+
dec SnekTailY
jmp @tailMathDone
:   cmp #1
bne :+
inc SnekTailX
jmp @tailMathDone
:   cmp #2
bne :+
inc SnekTailY
jmp @tailMathDone
:
dec SnekTailX
@tailMathDone:
ldx SnekTailY
lda PlayfieldMemLo, x
sta Pointer+0
lda PlayfieldMemHi, x
sta Pointer+1
ldy SnekTailX
lda (Pointer), y
and #$0F
sta NextTail
cmp #SNEK::Vertical
beq :+
cmp #SNEK::Horizontal
bne @tailCorners
:
lda PrevTail
ora #$10
sta (Pointer), y
pha
ldy BufferIdx
lda SnekTailX
sta PPUBuffer, y
iny
lda SnekTailY
sta PPUBuffer, y
iny
pla
sta PPUBuffer, y
iny
sty BufferIdx
jmp @tailDone
@tailCorners:
pha
lda PrevTail
and #$03
sta PrevTail
pla
cmp #SNEK::Corner_TR
bne :++
lda PrevTail
cmp #Dir::Right
bne :+
ldx #SNEK::Butt_Down
jmp @tailWrite
:   ldx #SNEK::Butt_Left
jmp @tailWrite
:   cmp #SNEK::Corner_TL
bne :++
lda PrevTail
cmp #Dir::Left
bne :+
ldx #SNEK::Butt_Down
jmp @tailWrite
:   ldx #SNEK::Butt_Right
jmp @tailWrite
:   cmp #SNEK::Corner_BR
bne :++
lda PrevTail
cmp #Dir::Right
bne :+
ldx #SNEK::Butt_Up
jmp @tailWrite
:
ldx #SNEK::Butt_Left
jmp @tailWrite
:
lda PrevTail
cmp #Dir::Left
bne :+
ldx #SNEK::Butt_Up
jmp @tailWrite
:
ldx #SNEK::Butt_Right
@tailWrite:
txa
pha
ldx SnekTailY
lda PlayfieldMemLo, x
sta Pointer+0
lda PlayfieldMemHi, x
sta Pointer+1
ldy SnekTailX
pla
pha
ora #$10
sta (Pointer), y
ldy BufferIdx
lda SnekTailX
sta PPUBuffer, y
iny
lda SnekTailY
sta PPUBuffer, y
iny
pla
sta PPUBuffer, y
iny
sty BufferIdx
@tailDone:
ldx SnekHeadY
lda PlayfieldMemLo, x
sta Pointer+0
lda PlayfieldMemHi, x
sta Pointer+1
ldy SnekHeadX
lda (Pointer), y
and #$0F
sta PrevHead
lda SnekHeadX
sta PrevX
lda SnekHeadY
sta PrevY
lda Direction
and #$03
cmp #Dir::Up
bne :+
lda #SNEK::Head_Up
sta NextHead
dec SnekHeadY
bpl @dirDone
jmp Collide
:   cmp #Dir::Right
bne :+
lda #SNEK::Head_Right
sta NextHead
inc SnekHeadX
lda SnekHeadX
cmp #Playfield_Width
bmi @dirDone
jmp Collide
:   cmp #Dir::Down
bne :+
lda #SNEK::Head_Down
sta NextHead
inc SnekHeadY
lda SnekHeadY
cmp #Playfield_Height
bmi @dirDone
jmp Collide
:   lda #SNEK::Head_Left
sta NextHead
dec SnekHeadX
bpl @dirDone
jmp Collide
@dirDone:
ldx SnekHeadY
lda PlayfieldMemLo, x
sta Pointer+0
lda PlayfieldMemHi, x
sta Pointer+1
ldy SnekHeadX
lda (Pointer), y
bpl :+
inc Elongate
jmp @update
:
beq @update
jmp Collide
@update:
lda NextHead
ora #$10
pha
sta (Pointer), y
ldy BufferIdx
bpl :+
iny
:
lda SnekHeadX
sta PPUBuffer, y
iny
lda SnekHeadY
sta PPUBuffer, y
iny
pla
sta PPUBuffer, y
iny
sty BufferIdx
lda PrevHead
and #$03
cmp Direction
beq @straight
cmp #Dir::Up
bne @checkRight
lda Direction
cmp #Dir::Right
bne :+
lda #SNEK::Corner_TL
jmp @cornerCheckDone
:
lda #SNEK::Corner_TR
jmp @cornerCheckDone
@checkRight:
cmp #Dir::Right
bne @checkDown
lda Direction
cmp #Dir::Up
bne :+
lda #SNEK::Corner_BR
jmp @cornerCheckDone
:
lda #SNEK::Corner_TR
jmp @cornerCheckDone
@checkDown:
cmp #Dir::Down
bne @checkLeft
lda Direction
cmp #Dir::Right
bne :+
lda #SNEK::Corner_BL
jmp @cornerCheckDone
:
lda #SNEK::Corner_BR
jmp @cornerCheckDone
@checkLeft:
lda Direction
cmp #Dir::Up
bne :+
lda #SNEK::Corner_BL
jmp @cornerCheckDone
:
lda #SNEK::Corner_TL
@cornerCheckDone:
pha
ldx PrevY
lda PlayfieldMemLo, x
sta Pointer+0
lda PlayfieldMemHi, x
sta Pointer+1
pla
pha
ldy PrevX
ora #$10
sta (Pointer), y
jmp @headDone
@straight:
and #1
ora #SNEK::Vertical
pha
ldx PrevY
lda PlayfieldMemLo, x
sta Pointer+0
lda PlayfieldMemHi, x
sta Pointer+1
pla
pha
ldy PrevX
ora #$10
sta (Pointer), y
@headDone:
ldy BufferIdx
lda PrevX
sta PPUBuffer, y
iny
lda PrevY
sta PPUBuffer, y
iny
pla
ora #$10
sta PPUBuffer, y
iny
sty BufferIdx
lda Elongate
beq :+
jsr NextSprite
:
jsr WaitForNMI
jmp Frame
FramePaused:
jsr ReadControllers
lda #BUTTON_START
jsr ButtonPressed
beq :+
lda #0
sta IsPaused
jsr WaitForNMI
jmp Frame
:
jsr WaitForNMI
jmp FramePaused
Collide:
jsr SetLogo
ldy #1
.repeat 4, i
lda #LogoXOffset+(i*8)+WordsXOffset
sta OtherSprites+(i*4)+3
lda #LogoYOffset+WordsYOffset
sta OtherSprites+(i*4)+0
lda DedA+i
sta OtherSprites+(i*4)+1
sty OtherSprites+(i*4)+2
.endrepeat
.repeat 4, i
lda #LogoXOffset+(i*8)+WordsXOffset+16
sta OtherSprites+(i*4)+(5*4)+3
lda #LogoYOffset+WordsYOffset+8
sta OtherSprites+(i*4)+(5*4)+0
lda DedB+i
sta OtherSprites+(i*4)+(5*4)+1
sty OtherSprites+(i*4)+(5*4)+2
.endrepeat
jsr WaitForNMI
DedFrame:
jsr ReadControllers
lda #BUTTON_START
jsr ButtonPressed
bne :+
jsr WaitForNMI
jmp DedFrame
:   jsr WaitForNMI
lda #0
sta $2000
sta $2001
jmp GameReset
WaitForNMI:
:   bit Sleeping
bpl :-
lda #0
sta Sleeping
rts
DrawScreen:
lda #.hibyte(PlayfieldData)
sta Pointer+1
lda #.lobyte(PlayfieldData)
sta Pointer+0
bit $2002
lda #$20
sta $2006
lda #$00
sta $2006
lda #0
sta TmpX
@metaRows:
ldy #0
sty TmpY
@firstRow:
lda (Pointer), y
asl a
tax
lda MetatileData+0, x
sta Pointer2+0
lda MetatileData+1, x
sta Pointer2+1
ldy #4
lda (Pointer2), y
sta $2007
iny
lda (Pointer2), y
sta $2007
inc TmpY
ldy TmpY
cpy #16
bne @firstRow
ldy #0
sty TmpY
@secondRow:
lda (Pointer), y
asl a
tax
lda MetatileData+0, x
sta Pointer2+0
lda MetatileData+1, x
sta Pointer2+1
ldy #6
lda (Pointer2), y
sta $2007
iny
lda (Pointer2), y
sta $2007
inc TmpY
ldy TmpY
cpy #16
bne @secondRow
lda #16
clc
adc Pointer+0
sta Pointer+0
lda #0
adc Pointer+1
sta Pointer+1
inc TmpX
lda TmpX
cmp #15
bne @metaRows
lda #.hibyte(PlayfieldData)
sta Pointer+1
lda #.lobyte(PlayfieldData)
sta Pointer+0
lda #$23
sta $2006
lda #$C0
sta $2006
ldy #0
sty TmpX
@loopAttr:
lda #0
sta TmpY
lda (Pointer), y
jsr GetMetaPalette
sta TmpY
iny
lda (Pointer), y
jsr GetMetaPalette
asl a
asl a
ora TmpY
sta TmpY
dey
tya
clc
adc #16
tay
lda (Pointer), y
jsr GetMetaPalette
asl a
asl a
asl a
asl a
ora TmpY
sta TmpY
iny
lda (Pointer), y
jsr GetMetaPalette
asl a
asl a
asl a
asl a
asl a
asl a
ora TmpY
sta $2007
tya
sec
sbc #15
tay
cpy #16
bne @loopAttr
clc
lda #32
adc Pointer+0
sta Pointer+0
lda #0
adc Pointer+1
sta Pointer+1
ldy #0
inc TmpX
lda TmpX
cmp #8
bne @loopAttr
rts
ResetPlayfield:
lda #0
ldx #0
ldy #140
@clearLoop:
sta Playfield, x
sta Playfield+140, x
sta Playfield+280, x
sta Playfield+420, x
inx
dey
bne @clearLoop
lda #SNEK::Butt_Right
sta Playfield+(1*28)+1
lda #SNEK::Horizontal
sta Playfield+(1*28)+2
lda #SNEK::Head_Right
sta Playfield+(1*28)+3
lda #1
sta SnekHeadY
sta SnekTailX
sta SnekTailY
lda #3
sta SnekHeadX
jsr ResetSpritePointers
jsr NextSprite
rts
RedrawPlayfield:
bit $2002
lda #0
sta TmpY
@rowLoop:
lda #0
sta TmpX
ldx TmpY
lda PlayfieldMemLo, x
sta Pointer+0
lda PlayfieldMemHi, x
sta Pointer+1
ldy #0
@colLoop:
lda (Pointer), y
beq @nextCol
bmi @nextCol
sta TmpA
clc
lda PlayfieldAddrLo, x
adc TmpX
sta Pointer2+0
lda PlayfieldAddrHi, x
adc #0
sta Pointer2+1
lda TmpX
lsr a
and #$01
sta TmpZ
lda TmpY
lsr a
and #$01
eor TmpZ
beq @dark
lda #$00
jmp :+
@dark:
lda #$10
:
ora TmpA
sta TmpZ
lda Pointer2+1
sta $2006
lda Pointer2+0
sta $2006
lda TmpZ
sta $2007
@nextCol:
inc Pointer+0
bne :+
inc Pointer+1
:
inc TmpX
lda TmpX
cmp #28
bne @colLoop
inc TmpY
lda TmpY
cmp #20
bne @rowLoop
rts
clc
ldy SnekHeadY
lda PlayfieldMemLo, y
adc SnekHeadX
sta Pointer+0
lda PlayfieldMemHi, y
adc #0
sta Pointer+1
GetMetaPalette:
asl a
tax
lda MetatileData+0, x
sta Pointer2+0
lda MetatileData+1, x
sta Pointer2+1
sty TmpZ
ldy #2
lda (Pointer2), y
ldy TmpZ
rts
ResetSpritePointers:
lda #.lobyte(SpriteLookup)
sta SpriteAddrPointer+0
lda #.hibyte(SpriteLookup)
sta SpriteAddrPointer+1
lda #.lobyte(SpriteCoords)
sta SpriteCoordPointer+0
lda #.hibyte(SpriteCoords)
sta SpriteCoordPointer+1
rts
IncSpritePointers:
clc
lda SpriteAddrPointer+0
adc #2
sta SpriteAddrPointer+0
lda SpriteAddrPointer+1
adc #0
sta SpriteAddrPointer+1
ldy #1
lda (SpriteAddrPointer), y
bne :+
jmp ResetSpritePointers
:   clc
lda SpriteCoordPointer+0
adc #2
sta SpriteCoordPointer+0
lda SpriteCoordPointer+1
adc #0
sta SpriteCoordPointer+1
rts
NextSprite:
lda Survive
beq @next
rts
@next:
ldy #0
lda (SpriteAddrPointer), y
sta Pointer+0
iny
lda (SpriteAddrPointer), y
sta Pointer+1
dey
ldy #0
lda (Pointer), y
beq :+
jsr IncSpritePointers
jmp @next
:
lda #SpriteId
sta FoodSprite+1
lda #2
sta FoodSprite+2
lda #$80
sta (Pointer), y
lda (SpriteCoordPointer), y
sta FoodSprite+0
iny
lda (SpriteCoordPointer), y
sta FoodSprite+3
lda Countdown+0
sec
sbc #1
sta Countdown+0
lda Countdown+1
sbc #0
sta Countdown+1
lda Countdown+1
bne :+
lda Countdown+0
bne :+
jmp SetSurvive
:   jsr IncSpritePointers
lda Countdown+0
sta TmpX
lda Countdown+1
sta TmpY
jmp BinToDec
WritePausedPal:
lda #$3F
sta $2006
lda #$00
sta $2006
ldx #0
:
lda PausedPalette_BG, x
sta $2007
inx
cpx #32
bne :-
rts
WriteGamePal:
lda #$3F
sta $2006
lda #$00
sta $2006
ldx #0
:
lda GamePalette_BG, x
sta $2007
inx
cpx #32
bne :-
rts
ClearSprites:
lda #$FF
ldx #0
:
sta LogoSprites+0, x
inx
sta LogoSprites+0, x
inx
sta LogoSprites+0, x
inx
sta LogoSprites+0, x
inx
cpx #(OtherSpriteCount*4)-4
bne :-
rts
SetLogo:
ldx #0
ldy #0
:
lda LogoIds, y
sta LogoSprites+1, x
clc
lda LogoX, y
adc #LogoXOffset
sta LogoSprites+3, x
lda LogoY, y
adc #LogoYOffset
sta LogoSprites+0, x
lda #0
sta LogoSprites+2, x
inx
inx
inx
inx
iny
cpy #(8*3)
bne :-
rts
BinToDec:
lda #0
sta BinOutput+0
sta BinOutput+1
sta BinOutput+2
@high:
lda TmpY
beq @hundo
sec
lda TmpX
sbc #100
sta TmpX
inc BinOutput+0
bcs @high
dec TmpY
jmp @high
@hundo:
lda TmpX
cmp #100
bcs @addhundo
jmp @tens
@addhundo:
inc BinOutput+0
sec
sbc #100
sta TmpX
jmp @hundo
@tens:
lda TmpX
cmp #10
bcs @addtens
jmp @done
@addtens:
inc BinOutput+1
sec
sbc #10
sta TmpX
jmp @tens
@done:
lda TmpX
sta BinOutput+2
rts
SetSurvive:
lda #1
sta Survive
lda #60
sta Countdown+0
lda #0
sta Countdown+1
lda #FAST
sta Count
lda #$FE
sta FoodSprite+0
rts
GamePalette_BG:
.byte $19, $21, $11, $01
.byte $19, FIELD_COLOR, $17, $27
.byte $19, $19, $0C, $1C
.byte $19, $0F, $0F, $31
GamePalette_SP:
.byte $19, $20, $17, $27
.byte $19, $20, $10, $35
.byte $19, $20, $10, $35
.byte $19, $15, $25, $35
PausedPalette_BG:
.byte $10, $00, $00, $2D
.byte $10, $00, $0F, $10
.byte $10, $0F, $0F, $0F
.byte $10, $0F, $0F, $0F
PausedPalette_SP:
.byte $10, $10, $17, $27
.byte $10, $17, $10, $0F
.byte $10, $00, $0F, $0F
.byte $10, $0F, $0F, $0F
PlayfieldAddrHi:
.repeat 20, i
.byte .hibyte($2082+(i*32))
.endrepeat
PlayfieldAddrLo:
.repeat 20, i
.byte .lobyte($2082+(i*32))
.endrepeat
PlayfieldMemHi:
.repeat 20, i
.byte .hibyte($0400+(i*28))
.endrepeat
PlayfieldMemLo:
.repeat 20, i
.byte .lobyte($0400+(i*28))
.endrepeat
PlayfieldData:
.res 16,$08
.byte 6
.res 14,$01
.byte 7,0,9,10,9,10,9,10,9,10,9,10,9,10,9,10,3,0,10,9,10,9,10,9,10,9,10,9,10,9,10,9
.byte 3,0,9,10,9,10,9,10,9,10,9,10,9,10,9,10,3,0,10,9,10,9,10,9,10,9,10,9,10,9,10,9
.byte 3,0,9,10,9,10,9,10,9,10,9,10,9,10,9,10,3,0,10,9,10,9,10,9,10,9,10,9,10,9,10,9
.byte 3,0,9,10,9,10,9,10,9,10,9,10,9,10,9,10,3,0,10,9,10,9,10,9,10,9,10,9,10,9,10,9
.byte 3,0,9,10,9,10,9,10,9,10,9,10,9,10,9,10,3,0,10,9,10,9,10,9,10,9,10,9,10,9,10,9
.byte 3,5
.res 14,$02
.byte 4
.res 32,$08
MetatileData:
.word Meta0,Meta1,Meta2,Meta3,Meta4,Meta5,Meta6,Meta7,Meta8,Meta9,Meta10
Meta0: .byte 2,2,0,4,128,129,128,129
Meta1: .byte 2,2,0,4,128,128,136,136
Meta2: .byte 2,2,0,4,130,130,128,128
Meta3: .byte 2,2,0,4,131,128,131,128
Meta4: .byte 2,2,0,4,132,128,128,128
Meta5: .byte 2,2,0,4,128,133,128,128
Meta6: .byte 2,2,0,4,128,128,128,137
Meta7: .byte 2,2,0,4,128,128,138,128
Meta8: .byte 2,2,0,4,128,128,128,128
Meta9: .byte 2,2,1,4,134,134,134,134
Meta10: .byte 2,2,1,4,135,135,135,135
ReadControllers:
lda Controller
sta Controller_Old
lda #1
sta $4016
lda #0
sta $4016
LDX #$08
@player1:
lda $4016
lsr A
rol Controller
dex
bne @player1
rts
ButtonPressed:
sta TmpX
and Controller
sta TmpY
lda Controller_Old
and TmpX
cmp TmpY
bne btnPress_stb
rts
btnPress_stb:
lda TmpY
bne btnPress_stc
rts
btnPress_stc:
lda #1
rts
.repeat (5*8)
.word 0
.endrepeat
SpriteLookup:
.word 1394,1571,1318,1491,1348,1095,1406,1440,1563,1529,1082,1106,1492,1487,1335,1468,1049,1089,1093,1293,1345,1515,1107,1181,1102,1562,1350,1270,1574,1167,1026,1057
.word 1465,1104,1438,1308,1422,1445,1527,1418,1510,1281,1053,1108,1424,1211,1338,1078,1546,1420,1159,1233,1154,1275,1055,1288,1522,1454,1342,1561,1060,1309,1197,1127
.word 1366,1152,1219,1271,1114,1388,1137,1387,1552,1417,1076,1123,1228,1380,1074,1551,1157,1390,1235,1579,1024,1357,1125,1512,1195,1230,1397,1205,1257,1250,1321,1525
.word 1459,1497,1396,1090,1403,1456,1482,1086,1149,1549,1484,1289,1267,1583,1442,1210,1200,1581,1161,1115,1088,1352,1112,1486,1339,1245,1256,1280,1460,1466,1173,1385
.word 1295,1317,1265,1509,1243,1119,1415,1326,1109,1312,1329,1212,1180,1151,1461,1283,1513,1501,1223,1299,1401,1311,1052,1449,1542,1410,1156,1244,1163,1061,1116,1039
.word 1355,1260,1099,1560,1278,1239,1572,1252,1395,1071,1343,1145,1393,1399,1261,1384,1458,1499,1218,1369,1436,1548,1051,1554,1368,1040,1287,1207,1168,1375,1328,1092
.word 1141,1539,1236,1493,1457,1382,1117,1478,1485,1443,1155,1316,1383,1532,1336,1423,1346,1301,1036,1373,1421,1353,1111,1541,1097,1171,1322,1349,1160,1503,1220,1433
.word 1448,1389,1543,1132,1569,1068,1402,1073,1136,1540,1224,1520,1188,1126,1105,1251,1172,1535,1365,1441,1556,1386,1505,1555,1462,1451,1229,1164,1199,1032,1292,1374
.word 1268,1471,1315,1169,1081,1538,1178,1531,1364,1413,1358,1148,1332,1536,1474,1050,1341,1453,1435,1425,1150,1215,1246,1183,1202,1475,1182,1083,1489,1153,1046,1323
.word 1324,1070,1496,1534,1319,1262,1165,1359,1518,1494,1553,1025,1333,1476,1059,1221,1143,1483,1303,1198,1064,1226,1034,1103,1206,1217,1033,1498,1404,1568,1066,1196
.word 1186,1500,1085,1214,1232,1069,1047,1557,1279,1170,1360,1361,1391,1110,1545,1431,1344,1286,1189,1310,1411,1203,1058,1166,1452,1490,1495,1264,1185,1147,1084,1567
.word 1429,1098,1227,1139,1504,1190,1028,1291,1041,1570,1379,1516,1507,1269,1209,1378,1284,1045,1544,1118,1193,1306,1477,1330,1392,1575,1241,1470,1133,1550,1027,1080
.word 1447,1506,1305,1138,1096,1290,1434,1564,1300,1042,1067,1488,1122,1580,1128,1091,1216,1351,1576,1327,1204,1430,1467,1356,1455,1519,1294,1530,1347,1439,1237,1325
.word 1514,1140,1249,1314,1331,1400,1254,1266,1307,1566,1296,1511,1225,1419,1135,1077,1035,1320,1409,1242,1065,1144,1087,1377,1029,1367,1481,1372,1146,1130,1523,1416
.word 1521,1450,1075,1044,1582,1297,1101,1502,1263,1100,1162,1526,1437,1179,1037,1124,1177,1517,1158,1120,1313,1354,1565,1174,1464,1208,1063,1472,1054,1334,1247,1376
.word 1337,1142,1302,1129,1408,1533,1480,1079,1255,1201,1272,1121,1463,1222,1194,1094,1282,1547,1175,1184,1038,1072,1428,1444,1273,1030,1043,1412,1381,1446,1578,1405
.word 1238,1479,1537,1176,1285,1508,1259,1062,1187,1340,1213,1113,1363,1426,1248,1231,1432,1473,1407,1240,1398,1371,1277,1573,1234,1056,1134,1192,1427,1258,1304,1524
.word 1298,1253,1577,1276,1191,1558,1414,1274,1031,1469,1362,1528,1131,1048,1559,1370
.word 0
SpriteCoords:
.byte 135,64,183,136,111,128,159,168,119,144,47,136,135,160,143,208,183,72,175,24,47,32,47,224,159,176,159,136,119,40,151,208
.byte 31,216,47,88,47,120,103,152,119,120,167,136,47,232,71,152,47,192,183,64,119,160,95,192,183,160,71,40,31,32,39,56
.byte 151,184,47,208,143,192,111,48,143,64,151,24,167,232,143,32,167,96,103,56,39,24,55,16,143,80,79,168,119,64,39,224
.byte 175,160,143,48,63,200,87,120,63,160,95,232,39,40,103,112,167,192,151,96,119,96,183,56,39,80,111,56,79,56,55,168
.byte 127,64,63,144,79,232,95,200,55,64,135,16,63,24,127,232,175,208,143,24,39,208,55,136,87,80,127,176,39,192,175,200
.byte 63,184,135,32,87,136,183,200,31,16,119,216,55,152,167,112,79,40,87,96,135,88,79,120,95,88,95,32,111,152,167,216
.byte 151,136,159,216,135,80,47,96,135,136,151,112,159,96,47,64,63,120,175,184,159,112,103,120,95,168,183,232,143,224,79,160
.byte 79,80,183,216,63,216,55,72,47,80,119,176,55,48,159,128,119,72,87,216,95,80,103,48,151,144,151,192,71,88,127,216
.byte 103,168,111,120,95,152,167,88,87,200,55,104,135,232,111,192,55,24,111,80,111,216,79,176,71,144,63,136,151,152,103,72
.byte 167,120,167,24,87,40,103,200,135,120,111,72,39,16,151,56,175,128,135,192,63,176,87,208,63,232,39,88,55,80,31,136
.byte 119,200,95,112,47,168,183,48,103,32,87,168,183,144,95,48,135,72,39,168,119,104,63,88,135,56,135,104,95,120,127,208
.byte 151,128,159,232,79,224,127,88,143,176,175,176,31,232,175,224,127,80,31,144,103,104,79,136,71,48,127,136,111,208,47,112
.byte 63,56,175,104,87,144,159,184,151,120,127,192,55,88,159,64,159,120,143,232,63,168,111,112,127,200,175,48,119,48,143,72
.byte 119,128,103,216,31,112,127,120,143,56,119,184,55,40,175,120,47,152,71,72,111,160,119,152,63,208,167,40,87,16,143,152
.byte 151,48,135,24,175,136,55,208,183,120,39,144,135,128,39,184,63,16,175,112,87,48,167,176,71,208,55,160,47,216,95,40
.byte 71,80,175,72,127,56,143,216,183,16,127,224,167,56,175,232,151,160,151,72,87,88,71,16,79,72,31,80,103,144,127,128
.byte 95,176,151,232,111,104,71,56,47,24,175,96,71,128,175,40,127,48,135,216,119,224,63,112,119,16,175,80,159,32,31,224
.byte 119,88,151,88,143,168,143,88,63,128,79,200,87,224,71,168,79,96,159,40,71,160,47,40,159,152,63,152,31,192,111,168
.byte 111,176,39,160,159,208,175,64,111,136,95,128,71,24,119,232,167,160,159,192,175,216,31,24,119,24,159,48,39,72,87,24
.byte 63,72,159,104,103,232,79,64,39,112,87,64,31,96,47,200,79,128,79,216,31,88,159,224,135,144,183,112,39,128,79,48
.byte 71,192,167,16,47,56,79,192,87,112,39,152,31,200,183,24,103,40,71,64,127,16,127,24,135,40,55,32,175,152,143,136
.byte 119,112,103,96,71,216,111,64,135,200,79,104,39,64,71,32,151,80,159,160,159,200,95,144,71,184,63,104,47,48,183,104
.byte 143,120,47,160,87,72,63,40,167,48,71,224,31,48,103,136,31,152,183,128,127,168,167,144,167,72,95,184,79,152,127,160
.byte 103,80,31,184,175,144,55,96,79,24,111,32,159,56,111,224,135,48,183,168,87,184,151,224,55,216,175,192,31,40,47,16
.byte 151,40,167,64,111,24,63,32,47,144,103,128,143,160,183,80,103,208,31,160,39,136,159,144,55,128,183,208,55,176,47,104
.byte 79,208,119,168,183,176,111,200,79,112,143,128,151,200,119,208,151,104,167,168,103,160,175,32,119,136,143,200,87,152,111,184
.byte 167,128,63,48,95,24,111,96,111,232,135,112,95,64,95,160,111,40,183,96,103,176,167,104,87,56,143,40,55,232,39,216
.byte 31,104,111,144,135,184,87,192,39,120,63,80,47,72,127,152,31,56,127,72,159,88,127,112,63,96,55,192,167,200,143,16
.byte 167,184,151,64,39,200,31,176,183,224,103,184,47,184,167,32,95,136,47,176,63,224,167,224,143,184,71,136,31,120,55,144
.byte 71,120,167,152,63,192,55,112,111,88,119,192,183,88,71,96,151,176,79,144,39,104,159,16,39,32,119,32,87,232,127,144
.byte 119,56,63,64,103,224,55,184,135,176,175,56,159,80,39,232,95,72,79,88,95,208,55,120,151,168,87,32,79,32,47,128
.byte 103,64,175,168,71,104,71,176,31,128,39,176,143,112,151,16,95,216,31,64,31,168,135,208,127,184,151,32,183,192,135,152
.byte 87,160,159,72,175,88,71,112,103,88,167,80,95,104,39,96,71,200,119,80,79,184,55,56,127,40,143,96,95,16,87,104
.byte 143,144,159,24,135,168,87,176,135,96,127,104,103,24,183,152,87,128,39,48,55,224,79,16,143,104,95,96,111,16,167,208
.byte 103,192,95,56,183,184,103,16,71,232,183,32,135,224,95,224,31,72,151,216,127,32,175,16,55,200,31,208,183,40,127,96
.word 0
LogoIds:
.byte $03, $09, $03, $02, $03, $07, $06, $08
.byte $01, $02, $0C, $0C, $0C, $07, $0C, $0E
.byte $05, $00, $04, $0A, $01, $09, $0A, $04
LogoX:
.repeat 3
.repeat 8, i
.byte i*8
.endrepeat
.endrepeat
LogoY:
.repeat 3, i
.repeat 8
.byte i*8
.endrepeat
.endrepeat
MenuA: .byte "Press"
MenuB: .byte "Start"
DedA: .byte "Game"
DedB: .byte "Over"
.segment "CHARS"
.res 6,$FE
.byte 252,0
.res 6,$FF
.byte 254,252
.res 6,$7F
.byte 63,0
.res 6,$FF
.byte 127,63,0,252
.res 6,$FE
.byte 252,254
.res 6,$FF
.byte 0,63
.res 6,$7F
.byte 63,127
.res 6,$FF
.res 6,$7E
.byte 60,0
.res 6,$FF
.byte 126,60,0,63
.res 4,$7F
.byte 63,0,63,127
.res 4,$FF
.byte 127,63,0,60
.res 6,$7E
.byte 60,126
.res 6,$FF
.byte 0,252
.res 4,$FE
.byte 252,0,252,254
.res 4,$FF
.byte 254,252,0,60,60,126,90,90,126,126,60,126,126
.res 5,$FF
.byte 0,248,206,254,254,206,248,0,248,254
.res 4,$FF
.byte 254,248,126,126,90,90,126,60,60,0
.res 5,$FF
.byte 126,126,60,0,31,115,127,127,115,31,0,31,127
.res 4,$FF
.byte 127,31
.res 8,$7E
.res 8,$FF
.byte 0
.res 6,$FF
.byte 0
.res 8,$FF
.res 6,$FE
.byte 252,2
.res 24,$FF
.res 6,$FE
.byte 253,3
.res 6,$FF
.byte 254,252
.res 6,$7F
.byte 191,192
.res 6,$FF
.byte 127,63,3,253
.res 6,$FE
.byte 252,254
.res 6,$FF
.byte 192,191
.res 6,$7F
.byte 63,127
.res 6,$FF
.res 6,$7E
.byte 189,195
.res 6,$FF
.byte 126,60,192,191
.res 4,$7F
.byte 191,192,63,127
.res 4,$FF
.byte 127,63,195,189
.res 6,$7E
.byte 60,126
.res 6,$FF
.byte 3,253
.res 4,$FE
.byte 253,3,252,254
.res 4,$FF
.byte 254,252,195,189,189,126,90,90,126,126,60,126,126
.res 5,$FF
.byte 7,249,206,254,254,206,249,7,248,254
.res 4,$FF
.byte 254,248,126,126,90,90,126,189,189,195
.res 5,$FF
.byte 126,126,60,224,159,115,127,127,115,159,224,31,127
.res 4,$FF
.byte 127,31
.res 8,$7E
.res 8,$FF
.byte 0
.res 6,$FF
.byte 0
.res 8,$FF
.byte 60,126,255,255,254,254,60
.res 5,$00
.byte 1,1,66,60
.res 32,$00
.res 4,$C0
.byte 0,192,192
.res 41,$00
.byte 124,214,208,124,22,214,124,16
.res 8,$00
.byte 98,166,204,24,51,101,6
.res 25,$00
.byte 64,192,128
.res 13,$00
.byte 96
.res 5,$C0
.byte 96
.res 9,$00
.byte 192
.res 5,$60
.byte 192
.res 27,$00
.byte 32,112,32
.res 16,$00
.byte 32,96,192
.res 12,$00
.byte 248
.res 16,$00
.byte 192,192
.res 9,$00
.byte 48,48
.res 3,$60
.byte 192,192
.res 9,$00
.byte 124,198
.res 3,$D6
.byte 198,124
.res 9,$00
.byte 48,112,240
.res 3,$30
.byte 252
.res 9,$00
.byte 120,204,12,56,224,192,252
.res 9,$00
.byte 120,204,12,56,12,204,120
.res 9,$00
.res 3,$CC
.byte 124
.res 3,$0C
.res 9,$00
.byte 252,192,248,12,12,204,248
.res 9,$00
.byte 124,198,192,252,198,198,124
.res 9,$00
.byte 252,12,24,48
.res 3,$60
.res 9,$00
.byte 124,198,198,124,198,198,124
.res 9,$00
.byte 124,198,198,126,6,6,124
.res 10,$00
.byte 192,192,0,192,192
.res 74,$00
.byte 124,198,6,28,24,0,24
.res 9,$00
.byte 96,144,176,208,176,144,96
.res 9,$00
.byte 120,204,204,252
.res 3,$CC
.res 9,$00
.byte 252,198,198,252,198,198,252
.res 9,$00
.byte 124,230
.res 3,$C0
.byte 230,124
.res 9,$00
.byte 248,204
.res 4,$C6
.byte 252
.res 9,$00
.byte 252,192,192,248,192,192,252
.res 9,$00
.byte 252,192,192,248
.res 3,$C0
.res 9,$00
.byte 124,198,192,220,198,198,124
.res 9,$00
.res 3,$C6
.byte 254
.res 3,$C6
.res 9,$00
.byte 252
.res 5,$30
.byte 252
.res 9,$00
.byte 126
.res 4,$0C
.byte 204,120
.res 9,$00
.byte 198,204,216,240,216,204,198
.res 9,$00
.res 6,$C0
.byte 252
.res 9,$00
.byte 198,238,254,214
.res 3,$C6
.res 9,$00
.byte 198,230,246,214,222,206,198
.res 9,$00
.byte 124
.res 5,$C6
.byte 124
.res 9,$00
.byte 252,198,198,252
.res 3,$C0
.res 9,$00
.byte 124
.res 3,$C6
.byte 222,206,124,6
.res 8,$00
.byte 252,198,198,252,204,198,198
.res 9,$00
.byte 124,198,192,124,6,198,124
.res 9,$00
.byte 252
.res 6,$30
.res 9,$00
.res 6,$C6
.byte 124
.res 9,$00
.res 4,$C6
.byte 108,56,16
.res 9,$00
.byte 198,198
.res 3,$D6
.byte 254,108
.res 9,$00
.byte 198,198,108,56,108,198,198
.res 9,$00
.res 3,$CC
.byte 120
.res 3,$30
.res 9,$00
.byte 252,12,24,48,96,192,252
.res 79,$00
.byte 124
.res 27,$00
.byte 120,12,124,204,120
.res 10,$00
.byte 192,192,248,204,204,248
.res 11,$00
.byte 120,204,192,204,120
.res 10,$00
.byte 12,12,124,204,204,124
.res 11,$00
.byte 120,204,252,192,124
.res 10,$00
.byte 120,204,192,240,192,192
.res 11,$00
.byte 120,204,204,124,12,120
.res 9,$00
.byte 192,192,248
.res 3,$CC
.res 10,$00
.byte 192,0
.res 4,$C0
.res 10,$00
.byte 24,0
.res 3,$18
.byte 216,112
.res 9,$00
.byte 192,204,216,240,216,204
.res 10,$00
.res 6,$C0
.res 11,$00
.byte 108,254,214,198,198
.res 11,$00
.byte 216,236
.res 3,$CC
.res 11,$00
.byte 120
.res 3,$CC
.byte 120
.res 11,$00
.byte 120,204,204,248,192,192
.res 10,$00
.byte 120,204,204,124,12,12
.res 10,$00
.byte 216,240
.res 3,$C0
.res 11,$00
.byte 124,192,120,12,248
.res 10,$00
.byte 96,248
.res 3,$60
.byte 56
.res 11,$00
.res 4,$CC
.byte 120
.res 11,$00
.byte 204,204,216,240,96
.res 11,$00
.byte 198,198,214,254,108
.res 11,$00
.byte 204,204,120,204,204
.res 11,$00
.res 3,$D8
.byte 112,48,96
.res 10,$00
.byte 252,12,120,192,252
.res 89,$00
.res 16,$FF
.res 8,$FD
.res 8,$FE
.byte 255,0
.res 6,$FF
.byte 0
.res 7,$FF
.res 8,$BF
.res 8,$7F
.byte 191,63
.res 6,$FF
.byte 127
.res 7,$FF
.byte 253,252
.res 6,$FF
.byte 254
.res 15,$FF
.res 24,$00
.res 6,$FF
.byte 0
.res 8,$FF
.byte 0
.res 6,$FF
.byte 252,253
.res 7,$FF
.byte 254
.res 6,$FF
.byte 63,191
.res 7,$FF
.byte 127
.res 80,$00
.res 1536,$CC
.byte 124,198
.res 3,$D6
.byte 198,124
.res 9,$00
.byte 48,112,240
.res 3,$30
.byte 252
.res 9,$00
.byte 120,204,12,56,224,192,252
.res 9,$00
.byte 120,204,12,56,12,204,120
.res 9,$00
.res 3,$CC
.byte 124
.res 3,$0C
.res 9,$00
.byte 252,192,248,12,12,204,248
.res 9,$00
.byte 124,198,192,252,198,198,124
.res 9,$00
.byte 252,12,24,48
.res 3,$60
.res 9,$00
.byte 124,198,198,124,198,198,124
.res 9,$00
.byte 124,198,198,126,6,6,124
.res 9,$00
.byte 120,204,204,252
.res 3,$CC
.res 9,$00
.byte 252,198,198,252,198,198,252
.res 9,$00
.byte 124,230
.res 3,$C0
.byte 230,124
.res 9,$00
.byte 248,204
.res 4,$C6
.byte 252
.res 9,$00
.byte 252,192,192,248,192,192,252
.res 9,$00
.byte 252,192,192,248
.res 3,$C0
.res 9,$00
.res 4096,$CC
