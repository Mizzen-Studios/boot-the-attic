; Firefly Field / SECOND LIFE
; Original assistant-authored ca65 source and pixel art. MIT-licensed for this project.
; Genuine PAL C64 machine-code demo. No Commodore ROM, copied game or external library.
; The compiler links a separate $0801 BASIC SYS2061 loader. CODE starts at $080D.
; Arrows control joystick port 2. Space (fire) changes the garden glow once per press.
START_X = 160
START_Y = 140
BACKGROUND_NORMAL = 0
BACKGROUND_GLOW = 6

.segment "ZEROPAGE"
joy_bits: .res 1
previous_fire: .res 1
palette_on: .res 1

.segment "CODE"
Start:
    sei
    cld
    ldx #$ff
    txs
    ; We own the machine until Stop. Do not call firmware with these mappings.
    lda #$2f
    sta $00
    lda #$35             ; RAM under BASIC/KERNAL, I/O visible.
    sta $01
    lda #$7f
    sta $dc0d
    sta $dd0d            ; Disable and acknowledge CIA interrupts.
    lda $dc0d
    lda $dd0d
    lda #0
    sta $d01a
    sta $d015
    sta previous_fire
    sta palette_on
    sta $dc02            ; CIA1 port A inputs: joystick 2 is active-low.
    lda #<NMI
    sta $fffa
    lda #>NMI
    sta $fffb
    lda $dd02
    ora #3
    sta $dd02
    lda $dd00
    ora #3
    sta $dd00            ; VIC bank 0 ($0000-$3FFF).
    lda #$1b
    sta $d011
    lda #8
    sta $d016
    lda #$18
    sta $d018            ; Screen $0400, original character set $2000.
    lda #6
    sta $d020
    lda #BACKGROUND_NORMAL
    sta $d021
    ldx #0
ClearCharacters:
    lda #0
    sta $2000,x
    sta $2100,x
    sta $2200,x
    sta $2300,x
    sta $2400,x
    sta $2500,x
    sta $2600,x
    sta $2700,x
    inx
    bne ClearCharacters
    ldx #0
CopyCharacters:
    lda Characters,x
    sta $2000,x
    inx
    cpx #(CharactersEnd-Characters)
    bne CopyCharacters
    ldx #0
FillGarden:
    lda #9
    sta $0400,x
    sta $0500,x
    sta $0600,x
    sta $0700,x
    lda #11
    sta $d800,x
    sta $d900,x
    sta $da00,x
    sta $db00,x
    inx
    bne FillGarden
    ldx #0
WriteTitle:
    lda Title,x
    sta $045d,x
    lda #1
    sta $d85d,x
    inx
    cpx #(TitleEnd-Title)
    bne WriteTitle
    ldx #0
CopyFirefly:
    lda Firefly,x
    sta $3000,x
    inx
    cpx #64
    bne CopyFirefly
    lda #$c0
    sta $07f8            ; Sprite 0 points to $3000 / 64.
    lda #START_X
    sta $d000
    lda #START_Y
    sta $d001
    lda #0
    sta $d010
    sta $d017
    sta $d01b
    sta $d01c
    sta $d01d
    lda #7
    sta $d027
    lda #1
    sta $d015
Main:
    ; One update per real PAL video frame, no host-side animation.
WaitBottom:
    lda $d012
    cmp #250
    bcc WaitBottom
WaitWrap:
    lda $d012
    cmp #250
    bcs WaitWrap
    lda $dc00
    sta joy_bits
    and #1
    bne NotUp
    lda $d001
    cmp #61
    bcc NotUp
    dec $d001
NotUp:
    lda joy_bits
    and #2
    bne NotDown
    lda $d001
    cmp #228
    bcs NotDown
    inc $d001
NotDown:
    lda joy_bits
    and #4
    bne NotLeft
    lda $d000
    cmp #49
    bcc NotLeft
    dec $d000
NotLeft:
    lda joy_bits
    and #8
    bne NotRight
    lda $d000
    cmp #232
    bcs NotRight
    inc $d000
NotRight:
    lda joy_bits
    and #16
    bne FireReleased
    lda previous_fire
    bne MainAgain
    lda #1
    sta previous_fire
    lda palette_on
    eor #1
    sta palette_on
    beq NormalPalette
    lda #BACKGROUND_GLOW
    jmp ApplyPalette
NormalPalette:
    lda #BACKGROUND_NORMAL
ApplyPalette:
    sta $d021
    jmp MainAgain
FireReleased:
    lda #0
    sta previous_fire
MainAgain:
    jmp Main
NMI:
    rti

.segment "RODATA"
; Original, simple 5x7 letter shapes and a sparse star tile.
Characters:
.byte 0,0,0,0,0,0,0,0
.byte $7c,$40,$40,$78,$40,$40,$40,0 ; F
.byte $7c,$10,$10,$10,$10,$10,$7c,0 ; I
.byte $78,$44,$44,$78,$50,$48,$44,0 ; R
.byte $7c,$40,$40,$78,$40,$40,$7c,0 ; E
.byte $40,$40,$40,$40,$40,$40,$7c,0 ; L
.byte $44,$44,$28,$10,$10,$10,$10,0 ; Y
.byte $78,$44,$44,$44,$44,$44,$78,0 ; D
.byte 0,0,0,0,0,0,0,0
.byte 0,$10,0,0,0,0,$02,0         ; Star field
CharactersEnd:
Title: .byte 1,2,3,4,1,5,6,0,1,2,4,5,7
TitleEnd:
Firefly:
.byte $00,$00,$00, $00,$18,$00, $00,$3c,$00
.byte $00,$7e,$00, $01,$ff,$80, $03,$ff,$c0
.byte $07,$3e,$e0, $0e,$18,$70, $1c,$18,$38
.byte $18,$18,$18, $18,$18,$18, $1c,$3c,$38
.byte $0e,$7e,$70, $07,$ff,$e0, $03,$ff,$c0
.byte $01,$ff,$80, $00,$7e,$00, $00,$3c,$00
.byte $00,$18,$00, $00,$00,$00, $00,$00,$00
.byte 0
ProgramEnd:
.assert ProgramEnd <= $2000, lderror, "Demo program overlaps its custom character RAM"
