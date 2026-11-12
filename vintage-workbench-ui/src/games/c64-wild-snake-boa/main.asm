; Wild Snake Boa by Tobiasz Stamborski (2021). SPDX-License-Identifier: MIT
; ca65 adaptation for Second Life. Retain LICENSE.txt and LICENSING.md.
; FIRST EDIT: change TITLE_COLOR=1 to TITLE_COLOR=7, rebuild, watch the snake.
; Space starts. Arrow keys steer on joystick port 2. Avoid walls and your tail.
TITLE_COLOR=1
scraddr=$0002
coladdr=$0004
lvladdr=$0006
snakebegin=$0008
snakeend=$000a
tongueaddr=$000c
level0=$3000
maxlevel=7
headup=64
headdown=65
headleft=66
headright=67
bodyvert=68
bodyhoriz=69
turnleftup=70
turnupright=71
turnleftdown=72
turndownright=73
tailup=74
taildown=75
tailleft=76
tailright=77
tongueup=78
tonguedown=79
tongueleft=80
tongueright=81
wallupleft=82
wallupright=83
walldownleft=84
walldownright=85
candy=86
cherry=87
lemon=88
apple=89
.segment "CODE"
.org $080d
jmp init
init:
lda #0
sta $d021
sta $d020
jsr initcharset
jsr initsnd
reset:
jsr clrscr
jsr titlescreen
lda #$00
sta score
sta score+1
sta score+2
lda #$00
sta curlvl
jsr loadlvl
jsr drawscore
mainloop:
jsr chklvlpts
lda pauseflag
cmp #0
beq *+10
jsr waitjoydir
lda #0
sta pauseflag
lda #$10
jsr wait
jsr readjoy
lda #$10
jsr wait
jsr readjoy
lda #$10
jsr wait
jsr readjoy
lda #$10
jsr wait
jsr readjoy
jsr advsnake
lda #$10
jsr wait
jsr readjoy
lda #$10
jsr wait
jsr readjoy
jsr silent
jmp mainloop
rts
titlescreen:
.scope
lda #titleupleft/64
sta 2040
lda #titleupright/64
sta 2041
lda #titledownleft/64
sta 2042
lda #titledownright/64
sta 2043
lda #titletongue0/64
sta 2044
lda #8
sta $d025
lda #9
sta $d026
lda #TITLE_COLOR
sta $d027
sta $d028
sta $d029
sta $d02a
lda #2
sta $d02b
ldx #136
ldy #70
stx $d000
sty $d001
ldx #184
stx $d002
sty $d003
ldx #136
ldy #112
stx $d004
sty $d005
ldx #184
stx $d006
sty $d007
ldx #98
ldy #133
stx $d008
sty $d009
lda #$1f
sta $d017
sta $d01d
lda #$1f
sta $d01c
sta $d015
jsr drawscore
ldx #0
str1loop:
lda gamenamestr,x
sta 1024+(13*40)+13,x
inx
cpx #14
bne str1loop
ldx #0
str3loop:
lda authorstr,x
sta 2024-34,x
inx
cpx #28
bne str3loop
titleloop:
lda 2044
cmp #titletongue3/64
bne *+10
lda #titletongue0/64
sta 2044
jmp sprend
inc 2044
sprend:
lda blinkflag
cmp #0
bne drawstr2
ldx #0
lda #0
nostr2loop:
sta 1024+(16*40)+10,x
inx
cpx #20
bne nostr2loop
jmp str2end
drawstr2:
ldx #0
str2loop:
lda pressfirestr,x
sta 1024+(16*40)+10,x
inx
cpx #20
bne str2loop
str2end:
lda blinkflag
eor #$01
sta blinkflag
lda #$80
jsr wait
lda $dc00
and #16
bne titleloop
jsr gamestartsnd
lda #$00
sta $d015
rts
.endscope
initsnd:
lda #$0f
sta $d418
rts
silent:
lda #$00
sta $d404
rts
ptssnd:
lda #$ac
sta $d400
lda #$39
sta $d401
lda #$00
sta $d405
lda #$f0
sta $d406
lda #$21
sta $d404
rts
gameoversnd:
.scope
ldx #2
begin:
txa
pha
lda #$00
sta $d405
lda #$f0
sta $d406
lda #$10
sta $d400
lda #$06
sta $d401
lda #$21
sta $d404
lda #$20
jsr wait
lda #$b9
sta $d400
lda #$05
sta $d401
lda #$20
jsr wait
jsr silent
lda #$20
jsr wait
lda #$d0
sta $d400
lda #$04
sta $d401
lda #$21
sta $d404
lda #$40
jsr wait
jsr silent
lda #$20
jsr wait
pla
tax
dex
bne begin
rts
.endscope
advsnd:
.scope
lda #$00
sta $d405
lda #$f0
sta $d406
lda #$61
sta $d400
lda #$33
sta $d401
lda #$21
sta $d404
lda #$20
jsr wait
lda #$6f
sta $d400
lda #$36
sta $d401
lda #$20
jsr wait
jsr silent
lda #$20
jsr wait
lda #$bc
sta $d400
lda #$40
sta $d401
lda #$21
sta $d404
lda #$20
jsr wait
lda #$95
sta $d400
lda #$44
sta $d401
lda #$21
sta $d404
lda #$20
jsr wait
lda #$bc
sta $d400
lda #$40
sta $d401
lda #$21
sta $d404
lda #$20
jsr wait
lda #$95
sta $d400
lda #$44
sta $d401
lda #$21
sta $d404
lda #$20
jsr wait
jsr silent
rts
.endscope
gamestartsnd:
.scope
ldx #2
loop:
txa
pha
lda #$93
sta $d400
lda #$08
sta $d401
lda #$44
sta $d405
lda #$f0
sta $d406
lda #$11
sta $d404
lda #$80
jsr wait
jsr silent
lda #40
jsr wait
pla
tax
dex
bne loop
rts
.endscope
chklvlpts:
.scope
sec
lda maxlvlscore+1
cmp lvlscore+1
bcc *+5
beq *+3
rts
inc curlvl
sec
lda curlvl
cmp #maxlevel
bcc *+9
beq *+7
lda #0
sta curlvl
jsr loadlvl
jsr drawscore
jsr advsnd
rts
.endscope
drawscore:
.scope
ldx #0
loop:
lda scorestr,x
sta 1024,x
inx
cpx #24
bne loop
clc
lda score
and #$0f
adc #48
sta 1035
lda score
and #$f0
lsr
lsr
lsr
lsr
adc #48
sta 1034
lda score+1
and #$0f
adc #48
sta 1033
lda score+1
and #$f0
lsr
lsr
lsr
lsr
adc #48
sta 1032
lda score+2
and #$0f
adc #48
sta 1031
lda score+2
and #$f0
lsr
lsr
lsr
lsr
adc #48
sta 1030
lda hiscore
and #$0f
adc #48
sta 1047
lda hiscore
and #$f0
lsr
lsr
lsr
lsr
adc #48
sta 1046
lda hiscore+1
and #$0f
adc #48
sta 1045
lda hiscore+1
and #$f0
lsr
lsr
lsr
lsr
adc #48
sta 1044
lda hiscore+2
and #$0f
adc #48
sta 1043
lda hiscore+2
and #$f0
lsr
lsr
lsr
lsr
adc #48
sta 1042
rts
.endscope
readjoy:
.scope
lda $dc00
and #1
bne *+7
lda #1
sta curdir
lda $dc00
and #2
bne *+7
lda #2
sta curdir
lda $dc00
and #4
bne *+7
lda #4
sta curdir
lda $dc00
and #8
bne *+7
lda #8
sta curdir
rts
.endscope
waitjoyfire:
.scope
loop:
lda $dc00
and #16
bne loop
loop2:
lda $dc00
and #16
beq loop2
rts
.endscope
waitjoydir:
.scope
loop:
lda $dc00
and #1
bne *+8
lda #1
sta curdir
rts
lda $dc00
and #2
bne *+8
lda #2
sta curdir
rts
lda $dc00
and #4
bne *+8
lda #4
sta curdir
rts
lda $dc00
and #8
bne *+8
lda #8
sta curdir
rts
jmp loop
.endscope
advsnake:
.scope
lda curdir
cmp #1
bne *+12
lda prevdir
cmp #2
bne *+5
sta curdir
lda curdir
cmp #2
bne *+12
lda prevdir
cmp #1
bne *+5
sta curdir
lda curdir
cmp #4
bne *+12
lda prevdir
cmp #8
bne *+5
sta curdir
lda curdir
cmp #8
bne *+12
lda prevdir
cmp #4
bne *+5
sta curdir
ldy #0
lda (tongueaddr),y
sec
cmp #tongueup
bcc notongue
cmp #tongueright+1
bcs notongue
lda #0
sta (tongueaddr),y
notongue:
lda snakebegin
sta scraddr
lda snakebegin+1
sta scraddr+1
clc
lda snakebegin+1
adc #$d4
sta coladdr+1
lda snakebegin
sta coladdr
lda curdir
cmp #1
beq tngup
cmp #2
beq tngdown
cmp #4
beq tngleft
cmp #8
beq tngright
tngup:
sec
lda scraddr
sbc #80
sta scraddr
bcs *+4
dec scraddr+1
sec
lda coladdr
sbc #80
sta coladdr
bcs *+4
dec coladdr+1
jmp check
tngdown:
clc
lda scraddr
adc #80
sta scraddr
bcc *+4
inc scraddr+1
clc
lda coladdr
adc #80
sta coladdr
bcc *+4
inc coladdr+1
jmp check
tngleft:
sec
lda scraddr
sbc #2
sta scraddr
bcs *+4
dec scraddr+1
sec
lda coladdr
sbc #2
sta coladdr
bcs *+4
dec coladdr+1
jmp check
tngright:
clc
lda scraddr
adc #2
sta scraddr
bcc *+4
inc scraddr+1
clc
lda coladdr
adc #2
sta coladdr
bcc *+4
inc coladdr+1
jmp check
check:
ldy #0
lda (scraddr),y
cmp #0
bne notongue2
lda tongueflag
cmp #0
beq notongue2
ldy #0
lda curdir
cmp #1
bne *+6
lda #tongueup
sta (scraddr),y
cmp #2
bne *+6
lda #tonguedown
sta (scraddr),y
cmp #4
bne *+6
lda #tongueleft
sta (scraddr),y
cmp #8
bne *+6
lda #tongueright
sta (scraddr),y
lda #2
sta (coladdr),y
notongue2:
lda scraddr
sta tongueaddr
lda scraddr+1
sta tongueaddr+1
lda tongueflag
eor #$01
sta tongueflag
lda snakebegin
sta scraddr
lda snakebegin+1
sta scraddr+1
clc
lda snakebegin+1
adc #$d4
sta coladdr+1
lda snakebegin
sta coladdr
lda curdir
cmp #1
beq up
cmp #2
beq down
cmp #4
beq left
cmp #8
beq right
up:
sec
lda scraddr
sbc #40
sta scraddr
bcs *+4
dec scraddr+1
sec
lda coladdr
sbc #40
sta coladdr
bcs *+4
dec coladdr+1
jmp next
down:
clc
lda scraddr
adc #40
sta scraddr
bcc *+4
inc scraddr+1
clc
lda coladdr
adc #40
sta coladdr
bcc *+4
inc coladdr+1
jmp next
left:
sec
lda scraddr
sbc #1
sta scraddr
bcs *+4
dec scraddr+1
sec
lda coladdr
sbc #1
sta coladdr
bcs *+4
dec coladdr+1
jmp next
right:
clc
lda scraddr
adc #1
sta scraddr
bcc *+4
inc scraddr+1
clc
lda coladdr
adc #1
sta coladdr
bcc *+4
inc coladdr+1
jmp next
next:
ldy #0
lda (scraddr),y
sec
cmp #headup
bcc next2
cmp #walldownright+1
bcs next2
jmp gameover
next2:
ldy #0
lda (scraddr),y
sec
cmp #candy
bcc next3
cmp #apple+1
bcs next3
lda #1
sta scoreflag
jsr advscore
jmp next4
next3:
lda #0
sta scoreflag
next4:
ldy #0
lda curdir
cmp #1
bne *+6
lda #headup
sta (scraddr),y
cmp #2
bne *+6
lda #headdown
sta (scraddr),y
cmp #4
bne *+6
lda #headleft
sta (scraddr),y
cmp #8
bne *+6
lda #headright
sta (scraddr),y
lda #9
sta (coladdr),y
lda curdir
cmp prevdir
bne sturn
cmp #1
beq svert
cmp #2
beq svert
cmp #4
beq shoriz
cmp #8
beq shoriz
svert:
ldy #0
lda #bodyvert
sta (snakebegin),y
jmp next5
shoriz:
ldy #0
lda #bodyhoriz
sta (snakebegin),y
jmp next5
sturn:
lda prevdir
cmp #8
bne *+12
lda curdir
cmp #2
bne *+5
jmp sturnleftdown
lda prevdir
cmp #1
bne *+12
lda curdir
cmp #4
bne *+5
jmp sturnleftdown
lda prevdir
cmp #1
bne *+12
lda curdir
cmp #8
bne *+5
jmp sturndownright
lda prevdir
cmp #4
bne *+12
lda curdir
cmp #2
bne *+5
jmp sturndownright
lda prevdir
cmp #8
bne *+12
lda curdir
cmp #1
bne *+5
jmp sturnleftup
lda prevdir
cmp #2
bne *+12
lda curdir
cmp #4
bne *+5
jmp sturnleftup
lda prevdir
cmp #2
bne *+12
lda curdir
cmp #8
bne *+5
jmp sturnupright
lda prevdir
cmp #4
bne *+12
lda curdir
cmp #1
bne *+5
jmp sturnupright
sturnleftdown:
ldy #0
lda #turnleftdown
sta (snakebegin),y
jmp next5
sturndownright:
ldy #0
lda #turndownright
sta (snakebegin),y
jmp next5
sturnleftup:
ldy #0
lda #turnleftup
sta (snakebegin),y
jmp next5
sturnupright:
ldy #0
lda #turnupright
sta (snakebegin),y
jmp next5
next5:
lda scraddr
sta snakebegin
lda scraddr+1
sta snakebegin+1
lda scoreflag
cmp #0
beq *+5
jmp funcend
lda snakeend
sta scraddr
lda snakeend+1
sta scraddr+1
ldy #0
lda (snakeend),y
cmp #tailup
beq tup
cmp #taildown
beq tdown
cmp #tailleft
beq tleft
cmp #tailright
beq tright
tup:
sec
lda scraddr
sbc #40
bcs *+4
dec scraddr+1
jmp next6
tdown:
clc
lda scraddr
adc #40
bcc *+4
inc scraddr+1
jmp next6
tleft:
sec
lda scraddr
sbc #1
bcs *+4
dec scraddr+1
jmp next6
tright:
clc
lda scraddr
adc #1
bcc *+4
inc scraddr+1
jmp next6
next6:
sta scraddr
ldy #0
lda (scraddr),y
cmp #bodyvert
bne *+12
lda (snakeend),y
cmp #tailup
beq tup2
cmp #taildown
beq tdown2
lda (scraddr),y
cmp #bodyhoriz
bne *+12
lda (snakeend),y
cmp #tailleft
beq tleft2
cmp #tailright
beq tright2
lda (scraddr),y
cmp #turnleftdown
bne *+12
lda (snakeend),y
cmp #tailright
beq tdown2
cmp #tailup
beq tleft2
lda (scraddr),y
cmp #turndownright
bne *+12
lda (snakeend),y
cmp #tailup
beq tright2
cmp #tailleft
beq tdown2
lda (scraddr),y
cmp #turnleftup
bne *+12
lda (snakeend),y
cmp #tailright
beq tup2
cmp #taildown
beq tleft2
lda (scraddr),y
cmp #turnupright
bne *+12
lda (snakeend),y
cmp #taildown
beq tright2
cmp #tailleft
beq tup2
tup2:
lda #tailup
sta (scraddr),y
jmp next7
tdown2:
lda #taildown
sta (scraddr),y
jmp next7
tleft2:
lda #tailleft
sta (scraddr),y
jmp next7
tright2:
lda #tailright
sta (scraddr),y
jmp next7
next7:
ldy #0
lda #0
sta (snakeend),y
lda scraddr
sta snakeend
lda scraddr+1
sta snakeend+1
funcend:
lda curdir
sta prevdir
rts
.endscope
advscore:
.scope
jsr ptssnd
ldy #0
lda (scraddr),y
cmp #candy
beq ptscandy
cmp #cherry
beq ptscherry
cmp #lemon
beq ptslemon
cmp #apple
beq ptsapple
ptscandy:
lda #$25
jmp next
ptscherry:
lda #$15
jmp next
ptslemon:
lda #$10
jmp next
ptsapple:
lda #$05
jmp next
next:
sta index
clc
sed
lda score
adc index
sta score
lda score+1
adc #0
sta score+1
lda score+2
adc #0
sta score+2
clc
lda lvlscore
adc index
sta lvlscore
lda lvlscore+1
adc #0
sta lvlscore+1
lda lvlscore+2
adc #0
sta lvlscore+2
sec
lda hiscore+2
cmp score+2
bcc advhi
bne funcend
lda hiscore+1
cmp score+1
bcc advhi
bne funcend
lda hiscore
cmp score
bcc advhi
bne funcend
advhi:
lda score
sta hiscore
lda score+1
sta hiscore+1
lda score+2
sta hiscore+2
funcend:
jsr drawscore
cld
rts
.endscope
gameover:
.scope
ldx #0
loop:
lda gameoverstr,x
sta 1024+(12*40)+15,x
inx
cpx #9
bne loop
ldx #0
lda #1
loop2:
sta $d800+(12*40)+15,x
inx
cpx #9
bne loop2
jsr gameoversnd
jsr waitjoyfire
jmp reset
.endscope
loadlvl:
.scope
ldx #0
lda #<level0
sta lvladdr
lda #>level0
sta lvladdr+1
addrloop:
cpx curlvl
beq *+9
inx
clc
adc #04
jmp addrloop
sta lvladdr+1
lda #$04
sta scraddr+1
lda #$00
sta scraddr
lda #$d8
sta coladdr+1
lda #$00
sta coladdr
ldx #5
majorloop:
ldy #0
minorloop:
lda (lvladdr),y
sta (scraddr),y
pha
jsr loadlvlcolor
pla
jsr snakeinit
iny
cpy #200
bne minorloop
clc
lda lvladdr
adc #200
bcc *+4
inc lvladdr+1
sta lvladdr
clc
lda scraddr
adc #200
bcc *+4
inc scraddr+1
sta scraddr
clc
lda coladdr
adc #200
bcc *+4
inc coladdr+1
sta coladdr
dex
bne majorloop
lda #8
sta prevdir
sta curdir
lda #$01
sta pauseflag
lda #$00
sta lvlscore
sta lvlscore+1
sta lvlscore+2
ldx #$00
lda #$00
sta maxlvlscore
sta maxlvlscore+1
sta maxlvlscore+2
lda #$01
scoreloop:
cpx curlvl
beq *+11
clc
sed
adc #01
cld
inx
jmp scoreloop
sta maxlvlscore+1
rts
.endscope
loadlvlcolor:
.scope
sec
cmp #64
bcc *+9
cmp #78
bcs *+5
jmp colorbrown
sec
cmp #82
bcc *+9
cmp #86
bcs *+5
jmp colorlgray
cmp #86
beq colorblue
cmp #87
beq colorred
cmp #88
beq coloryellow
cmp #89
beq colorgreen
jmp colorend
colorblue:
lda #6
sta (coladdr),y
jmp colorend
colorred:
lda #2
sta (coladdr),y
jmp colorend
coloryellow:
lda #7
sta (coladdr),y
jmp colorend
colorgreen:
lda #5
sta (coladdr),y
jmp colorend
colorlgray:
lda #15
sta (coladdr),y
jmp colorend
colorbrown:
lda #9
sta (coladdr),y
jmp colorend
colorend:
rts
.endscope
snakeinit:
.scope
sty index
clc
cmp #64
bcc *+9
cmp #68
bcs *+5
jmp inithead
clc
cmp #74
bcc *+9
cmp #78
bcs *+5
jmp inittail
jmp initend
inithead:
lda scraddr+1
sta snakebegin+1
clc
lda scraddr
adc index
sta snakebegin
bcc initend
inc snakebegin+1
inittail:
lda scraddr+1
sta snakeend+1
clc
lda scraddr
adc index
sta snakeend
bcc initend
inc snakeend+1
initend:
rts
.endscope
initcharset:
lda $dc0e
and #$fe
sta $dc0e
lda $01
and #$fb
sta $01
ldx #$00
loop1:
lda $d000,x
sta $2000,x
inx
bne loop1
ldx #$00
loop2:
lda $d100,x
sta $2100,x
inx
bne loop2
lda $01
ora #$04
sta $01
lda $dc0e
ora #$01
sta $dc0e
lda #$00
sta $2000
sta $2001
sta $2002
sta $2003
sta $2004
sta $2005
sta $2006
sta $2007
lda #$18
sta $d018
rts
wait:
.scope
tay
majorloop:
ldx #$ff
minorloop:
nop
nop
nop
dex
bne minorloop
dey
bne majorloop
rts
.endscope
clrscr:
.scope
lda #32
ldx #0
clrloop:
sta 1024,x
sta 1224,x
sta 1424,x
sta 1624,x
sta 1824,x
inx
cpx #200
bne clrloop
lda #1
ldx #0
colloop:
sta 55296,x
sta 55496,x
sta 55696,x
sta 55896,x
sta 56096,x
inx
cpx #200
bne colloop
rts
.endscope
score:
.byte 0,0,0
hiscore:
.byte 16,20,0
pauseflag:
.byte 1
curdir:
.byte 8
prevdir:
.byte 8
scoreflag:
.byte 0
curlvl:
.byte 0
lvlscore:
.byte 0,0,0
maxlvlscore:
.byte 0,1,0
tongueflag:
.byte 0
index:
.byte 0
scorestr:
.byte 19,3,15,18,5,58
.res 6,48
.byte 32,32,32,8,9,58
.res 6,48
gameoverstr:
.byte 7,1,13,5,32,15,22,5,18
gamenamestr:
.byte 23,9,12,4,32,19,14,1,11,5,32,2,15,1
pressfirestr:
.byte 16,18,5,19,19,32,6,9,18,5,32,20,15,32,19,20,1,18,20,33
authorstr:
.byte 1,32,7,1,13,5,32,2,25,32,20,15,2,9,1,19,26,32,19,20,1,13,2,15,18,19,11,9
blinkflag:
.byte 1
.res $2200-*,0
.byte 24,60,126,153,189,255,126,60
.byte 60,126,255,189,153,126,60,24
.byte 28,38,111,255,255,111,38,28
.byte 56,100,246,255,255,246,100,56
.res 8,60
.byte 0,0,255,255,255,255,0,0
.byte 60,60,252,252,248,240,0,0
.byte 60,60,63,63,31,15,0,0
.byte 0,0,240,248,252,252,60,60
.byte 0,0,15,31,63,63,60,60
.byte 60,28,28,24,24,8,8,0
.byte 0,8,8,24,24,28,28,60
.byte 0,0,224,254,248,128,0,0
.byte 0,0,1,31,127,7,0,0
.res 5,0
.byte 40,16,16
.byte 8,8,20
.res 5,0
.byte 0,0,0,4,3,4,0,0
.byte 0,0,0,32,192,32,0,0
.byte 254,254,254,0,223,223,223,0
.byte 254,254,254,0,223,223,223,0
.byte 251,251,251,0,223,223,223,0
.byte 251,251,251,0,223,223,223,0
.byte 0,0,189,255,189,0,0,0
.byte 2,6,10,18,102,239,239,102
.byte 0,0,60,126,255,126,60,0
.byte 2,60,126,255,255,255,126,60
.res $2400-*,0
titleupleft:
.byte 85,21,80,20,5,64,52,5
.byte 80,61,21,85,255,58,149,255
.byte 170,175,62,149,106,11,85,86
.byte 45,84,21,45,80,5,53,84
.byte 21,53,85,85,49,109,106,48
.byte 123,255,52,30,149,60,7,197
.byte 13,69,65,15,85,81,15,213
.byte 83,3,255,207,0,214,170,0
titleupright:
.byte 85,128,0,21,232,0,21,126
.byte 128,85,87,224,85,85,127,85
.byte 5,87,212,1,81,189,5,64
.byte 107,213,80,86,245,80,69,175
.byte 212,65,250,191,64,127,239,81
.byte 85,127,149,85,87,37,69,81
.byte 37,69,80,37,1,64,165,1
.byte 64,181,69,81,189,69,81,0
titledownleft:
.byte 0,85,106,0,85,90,1,21
.byte 90,1,20,89,1,84,84,1
.byte 85,84,1,85,84,5,85,84
.byte 53,85,112,53,87,192,13,124
.byte 0,3,192
.res 5,0
.res 8,0
.res 8,0
.res 8,0
titledownright:
.byte 205,85,85,207,213,85,195,245
.byte 85,0,255,213,0,15,255,0
.byte 0,255,0,0,15,0,0,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
titletongue0:
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
titletongue1:
.byte 0,0,2,0,0,40,0,0
.byte 8
.res 7,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
titletongue2:
.byte 0,0,2,0,0,8,0,2
.byte 160,0,0,32,0,0,32,0
.byte 0,32
.res 6,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
titletongue3:
.byte 0,0,2,0,0,40,0,0
.byte 8
.res 7,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res 8,0
.res $3000-*,0
.res 40,0
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85,0,77,69,69,69,69,67
.res 27,0
.byte 86,0,84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 89
.res 22,0
.byte 89
.res 6,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 14,0
.byte 87
.res 21,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83
.res 21,0
.byte 87
.res 14,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 89
.res 22,0
.byte 89
.res 6,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83,86
.res 35,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.res $3400-*,0
.res 40,0
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85,0,77
.res 6,69
.byte 67
.res 9,0
.byte 86
.res 17,0
.byte 84,85
.byte 82,83
.res 17,0
.byte 83,82
.res 17,0
.byte 82,83
.byte 84,85
.res 17,0
.byte 85,84
.res 17,0
.byte 84,85
.byte 82,83
.res 17,0
.byte 83,82
.res 14,0
.byte 89,0,0,82,83
.byte 84,85
.res 17,0
.byte 85,84
.res 17,0
.byte 84,85
.byte 82,83
.res 14,0
.byte 88,0,88,83,82
.res 12,0
.byte 89,0,0,0,0,82,83
.byte 84,85
.res 17,0
.byte 85,84
.res 17,0
.byte 84,85
.byte 82,83
.res 14,0
.byte 88,0,88,83,82
.res 17,0
.byte 82,83
.byte 84,85
.res 9,0
.byte 85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84
.res 9,0
.byte 84,85
.byte 82,83
.res 9,0
.byte 86
.res 7,0
.byte 83,82,88,0,88,0,0,0,0,86
.res 9,0
.byte 82,83
.byte 84,85
.res 17,0
.byte 85,84
.res 17,0
.byte 84,85
.byte 82,83
.res 17,0
.byte 83,82,88,0,88
.res 14,0
.byte 82,83
.byte 84,85
.res 17,0
.byte 85,84
.res 17,0
.byte 84,85
.byte 82,83
.res 17,0
.byte 83,82
.res 17,0
.byte 82,83
.byte 84,85,0,89
.res 15,0
.byte 85,84
.res 17,0
.byte 84,85
.byte 82,83,0,0,89
.res 14,0
.byte 83,82
.res 17,0
.byte 82,83
.byte 84,85
.res 17,0
.byte 86
.res 18,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.res $3800-*,0
.res 40,0
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.byte 82,83
.res 32,0
.byte 89,0,0,0,82,83
.byte 84,85,0,77
.res 7,69
.byte 67
.res 21,0
.byte 89,0,0,0,0,84,85
.byte 82,83
.res 6,0
.byte 82,83,82,83,82,83,82,83,82,83,82,0,82,83,82,83,82,0,82,83,82,83
.res 8,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 84,85
.res 17,0
.byte 86,84,85
.res 8,0
.byte 84,85
.byte 82,83
.res 6,0
.byte 82,83
.res 17,0
.byte 86,82,83,88
.res 7,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 84,85
.res 18,0
.byte 84,85,89
.res 7,0
.byte 84,85
.byte 82,83
.res 6,0
.byte 82,83,87
.res 17,0
.byte 82,83,89
.res 7,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 84,85,87
.res 17,0
.byte 84,85
.res 8,0
.byte 84,85
.byte 82,83,0,88,0,0,0,0,82,83
.res 9,0
.byte 88,0,88
.res 6,0
.byte 82,83
.res 8,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 84,85
.res 17,0
.byte 88,84,85,0,89,89
.res 5,0
.byte 84,85
.byte 82,83
.res 6,0
.byte 82,83
.res 9,0
.byte 88,0,88
.res 5,0
.byte 88,82,83
.res 8,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 84,85
.res 18,0
.byte 84,85
.res 8,0
.byte 84,85
.byte 82,83
.res 6,0
.byte 82,83
.res 18,0
.byte 82,83
.res 8,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 84,85
.res 18,0
.byte 84,85,89
.res 7,0
.byte 84,85
.byte 82,83
.res 6,0
.byte 82,83,86
.res 17,0
.byte 82,83,89
.res 7,0
.byte 82,83
.byte 84,85,0,0,0,87,0,0,84,85,86
.res 17,0
.byte 84,85,88
.res 7,0
.byte 84,85
.byte 82,83,0,0,0,0,87,0,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.res 8,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83
.res 14,0
.byte 89,0,0,0,89
.res 17,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.res $3c00-*,0
.res 40,0
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.byte 82,83
.res 32,0
.byte 89,0,0,0,82,83
.byte 84,85,0,77
.res 9,69
.byte 67
.res 19,0
.byte 89,0,0,0,0,84,85
.byte 82,83
.res 6,0
.byte 82,83,82,83,82,83,82,83,82,83,82,0,82,83,82,83,82,83,82,83,82,83
.res 8,0
.byte 82,83
.byte 84,85,0,0,0,87,0,0,84,85
.res 17,0
.byte 86,84,85
.res 8,0
.byte 84,85
.byte 82,83,0,0,0,88,0,0,82,83
.res 17,0
.byte 86,82,83,88
.res 7,0
.byte 82,83
.byte 84,85,0,0,0,88,0,0,84,85
.res 18,0
.byte 84,85,89
.res 7,0
.byte 84,85
.byte 82,83,0,0,0,88,0,0,82,83,87
.res 17,0
.byte 82,83,89
.res 7,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 84,85,87
.res 17,0
.byte 84,85,84,85,84,0,84,85,84,85,84,85
.byte 82,83,0,88,0,0,0,0,82,83
.res 9,0
.byte 88,0,88
.res 6,0
.byte 82,83,82,83,82,0,82,83,82,83,82,83
.byte 84,85
.res 6,0
.byte 84,85
.res 17,0
.byte 88,84,85,0,89,89
.res 5,0
.byte 84,85
.byte 82,83,82,83,82,0,82,83,82,83
.res 9,0
.byte 88,0,88
.res 5,0
.byte 88,82,83
.res 8,0
.byte 82,83
.byte 84,85,84,85,84,0,84,85,84,85
.res 18,0
.byte 84,85
.res 8,0
.byte 84,85
.byte 82,83
.res 6,0
.byte 82,83
.res 18,0
.byte 82,83
.res 8,0
.byte 82,83
.byte 84,85
.res 6,0
.byte 84,85
.res 18,0
.byte 84,85,89
.res 7,0
.byte 84,85
.byte 82,83
.res 6,0
.byte 82,83,86
.res 17,0
.byte 82,83,89
.res 5,0
.byte 88,0,82,83
.byte 84,85,0,0,0,87,0,0,84,85,86
.res 17,0
.byte 84,85,88,0,0,0,0,87,0,0,84,85
.byte 82,83,0,0,0,0,87,0,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.res 5,0
.byte 87,0,0,82,83
.byte 84,85
.res 33,0
.byte 87,0,0,84,85
.byte 82,83
.res 14,0
.byte 89,0,0,0,89
.res 17,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.res $4000-*,0
.res 40,0
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85,0,77
.res 6,69
.byte 67
.res 27,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 10,0
.byte 87,82,83
.res 10,0
.byte 82,83,87
.res 10,0
.byte 84,85
.byte 82,83
.res 10,0
.byte 87,84,85
.res 10,0
.byte 84,85,87
.res 10,0
.byte 82,83
.byte 84,85,0,0,0,89
.res 8,0
.byte 86,82,83
.res 6,0
.byte 82,83,86
.res 12,0
.byte 84,85
.byte 82,83,0,0,0,89
.res 9,0
.byte 84,85
.res 6,0
.byte 84,85
.res 13,0
.byte 82,83
.byte 84,85,88
.res 14,0
.byte 82,83,0,0,82,83
.res 14,0
.byte 88,84,85
.byte 82,83
.res 15,0
.byte 84,85,0,0,84,85
.res 15,0
.byte 82,83
.byte 84,85,88
.res 14,0
.byte 86,86,82,83,86,86
.res 14,0
.byte 88,84,85
.byte 82,83
.res 15,0
.byte 86,86,84,85,86,86
.res 15,0
.byte 82,83
.byte 84,85,88
.res 14,0
.byte 82,83,0,0,82,83
.res 14,0
.byte 88,84,85
.byte 82,83
.res 15,0
.byte 84,85,0,0,84,85
.res 15,0
.byte 82,83
.byte 84,85
.res 13,0
.byte 82,83
.res 6,0
.byte 82,83
.res 13,0
.byte 84,85
.byte 82,83
.res 12,0
.byte 86,84,85
.res 6,0
.byte 84,85,86
.res 12,0
.byte 82,83
.byte 84,85
.res 10,0
.byte 87,82,83
.res 10,0
.byte 82,83,87
.res 5,0
.byte 89,89,0,0,0,84,85
.byte 82,83
.res 10,0
.byte 87,84,85
.res 10,0
.byte 84,85,87
.res 10,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.res $4400-*,0
.res 40,0
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.byte 82,83
.res 36,0
.byte 82,83
.byte 84,85,0,77
.res 8,69
.byte 67
.res 18,0
.byte 86
.res 6,0
.byte 84,85
.byte 82,83,0,0,86
.res 33,0
.byte 82,83
.byte 84,85,85,84,85,84,85,84,85,0,85,84,85,84,85
.res 10,0
.byte 84,85,84,85,84,85,0,85,84,85,84,85,84,84,85
.byte 82,83
.res 9,0
.byte 87,87,82,83
.res 10,0
.byte 82,83,87,87
.res 9,0
.byte 82,83
.byte 84,85,0,0,0,89
.res 8,0
.byte 86,82,83
.res 6,0
.byte 82,83,86
.res 12,0
.byte 84,85
.byte 82,83,0,0,0,89
.res 9,0
.byte 84,85
.res 6,0
.byte 84,85
.res 13,0
.byte 82,83
.byte 84,85,88
.res 14,0
.byte 82,83,0,0,82,83
.res 14,0
.byte 88,84,85
.byte 82,83
.res 15,0
.byte 84,85,0,0,84,85
.res 15,0
.byte 82,83
.byte 84,85,88
.res 14,0
.byte 86,86,82,83,86,86
.res 14,0
.byte 88,84,85
.byte 82,83
.res 15,0
.byte 86,86,84,85,86,86
.res 15,0
.byte 82,83
.byte 84,85,88
.res 14,0
.byte 82,83,0,0,82,83
.res 14,0
.byte 88,84,85
.byte 82,83
.res 15,0
.byte 84,85,0,0,84,85
.res 15,0
.byte 82,83
.byte 84,85
.res 13,0
.byte 82,83
.res 6,0
.byte 82,83
.res 13,0
.byte 84,85
.byte 82,83
.res 12,0
.byte 86,84,85
.res 6,0
.byte 84,85,86
.res 12,0
.byte 82,83
.byte 84,85
.res 9,0
.byte 87,87,84,85
.res 10,0
.byte 84,85,87,87,0,0,0,0,89,89,0,0,0,84,85
.byte 82,83,83,82,0,82,83,82,83,82,83,82,83,82,83
.res 10,0
.byte 82,83,82,83,82,83,82,83,82,83,82,0,82,82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83
.res 10,0
.byte 86
.res 18,0
.byte 86
.res 6,0
.byte 82,83
.byte 84,85
.res 36,0
.byte 84,85
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.res $4800-*,0
.res 40,0
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.byte 82,83
.res 34,0
.byte 88,88,82,83
.byte 84,85,0,77
.res 6,69
.byte 67
.res 27,0
.byte 84,85
.byte 82,83,0,0,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,0,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,0,0,82,83
.byte 84,85,0,0,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,0,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,0,0,84,85
.byte 82,83,0,0,82,83,87
.res 25,0
.byte 87,0,82,83,0,0,82,83
.byte 84,85,0,0,84,85
.res 5,0
.byte 88
.res 11,0
.byte 88
.res 10,0
.byte 84,85,0,0,84,85
.byte 82,83,0,0,82,83,0,87,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,0,87,82,83,0,0,82,83
.byte 84,85,0,0,84,85,0,0,84,85,0,86
.res 18,0
.byte 84,85,0,0,84,85,0,0,84,85
.byte 82,83,0,0,82,83,87,0,82,83
.res 17,0
.byte 86,0,0,82,83,87,0,82,83,0,0,82,83
.byte 84,85,87,0,84,85,0,0,84,85
.res 9,0
.byte 86
.res 10,0
.byte 84,85,0,0,84,85,0,0,84,85
.byte 82,83,87,0,82,83,0,87
.res 11,0
.byte 86,86
.res 12,0
.byte 87,82,83,0,0,82,83
.byte 84,85,87,0,84,85,0,0,84,85,0,86
.res 8,0
.byte 86
.res 9,0
.byte 84,85,0,0,84,85,0,0,84,85
.byte 82,83,0,87,82,83,87,0,82,83
.res 17,0
.byte 86,0,0,82,83,87,0,82,83,0,0,82,83
.byte 84,85,0,87,84,85,0,0,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,0,0,84,85,0,87,84,85
.byte 82,83,0,87,82,83,0,87
.res 25,0
.byte 87,82,83,0,87,82,83
.byte 84,85,0,0,84,85
.res 28,0
.byte 84,85,0,87,84,85
.byte 82,83,0,0,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,0,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,87,0,82,83
.byte 84,85,0,0,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,0,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,87,0,84,85
.byte 82,83,86,86
.res 32,0
.byte 87,0,82,83
.byte 84,85,86,86
.res 34,0
.byte 84,85
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.res $4c00-*,0
.res 40,0
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
.byte 82,83
.res 34,0
.byte 88,88,82,83
.byte 84,85,0,77
.res 9,69
.byte 67
.res 24,0
.byte 84,85
.byte 82,83,0,0,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,0,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,0,0,82,83
.byte 84,85,0,0,84,85,84,85,84,85,84,85,89,89,89,89,84,85,84,0,84,85,84,89,89,89,89,85,84,85,84,85,84,85,84,85,0,0,84,85
.byte 82,83,0,0,82,83,87
.res 25,0
.byte 87,0,82,83,0,0,82,83
.byte 84,85,0,0,84,85
.res 5,0
.byte 88
.res 11,0
.byte 88
.res 10,0
.byte 84,85,0,0,84,85
.byte 82,83,0,0,82,83,0,87,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,0,87,82,83,0,0,82,83
.byte 84,85,0,0,84,85,0,0,84,85,0,86
.res 18,0
.byte 84,85,0,0,84,85,0,0,84,85
.byte 82,83,0,0,82,83,87,0,82,83
.res 17,0
.byte 86,0,0,82,83,87,0,82,83,0,0,82,83
.byte 84,85,87,0,84,85,0,0,84,85
.res 9,0
.byte 86
.res 10,0
.byte 84,85,0,0,84,85,0,0,84,85
.byte 82,83,87,0,82,83,0,87
.res 11,0
.byte 86,86
.res 12,0
.byte 87,82,83,0,0,82,83
.byte 84,85,87,0,84,85,0,0,84,85,0,86
.res 8,0
.byte 86
.res 9,0
.byte 84,85,0,0,84,85,0,0,84,85
.byte 82,83,0,87,82,83,87,0,82,83
.res 17,0
.byte 86,0,0,82,83,87,0,82,83,0,0,82,83
.byte 84,85,0,87,84,85,0,0,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,0,0,84,85,0,87,84,85
.byte 82,83,0,87,82,83,0,87
.res 25,0
.byte 87,82,83,0,87,82,83
.byte 84,85,0,0,84,85
.res 28,0
.byte 84,85,0,87,84,85
.byte 82,83,0,0,82,83,82,83,82,83,82,88,88,88,82,83,82,83,82,0,82,88,88,88,82,83,82,83,82,83,82,83,82,83,82,83,87,0,82,83
.byte 84,85,0,0,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,0,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,87,0,84,85
.byte 82,83,86,86
.res 32,0
.byte 87,0,82,83
.byte 84,85,86,86
.res 34,0
.byte 84,85
.byte 82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83,82,83
.byte 84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85,84,85
