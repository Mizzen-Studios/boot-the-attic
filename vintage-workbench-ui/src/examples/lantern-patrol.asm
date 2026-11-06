; Lantern Patrol / SECOND LIFE
; Original assistant-authored ca65 source and pixel art, MIT-licensed for this project.
; This is not Kiro-authored: the new Kiro request was blocked before a response.
; NROM-256, NTSC: 32 KiB PRG, 8 KiB CHR. No firmware, game assets or libraries.
; Edit these constants, build, and see your actual cartridge change.
START_X = 112
START_Y = 112
PALETTE_NORMAL = $21
PALETTE_ALTERNATE = $16

.segment "HEADER"
.byte $4e,$45,$53,$1a, 2,1,1,0, 0,0,0,0,0,0,0,0

.segment "ZEROPAGE"
frame_counter: .res 1
last_frame: .res 1
buttons: .res 1
previous_buttons: .res 1
palette_value: .res 1
palette_dirty: .res 1

.segment "BSS"
; The built-in linker starts BSS at $0200, required by OAM DMA.
oam: .res 256

.segment "CODE"
Reset:
    sei
    cld
    ldx #$40
    stx $4017           ; APU frame IRQ off.
    ldx #$ff
    txs
    inx
    stx $2000
    stx $2001
    stx $4010           ; DMC IRQ off.
    bit $2002
WaitFirstVBlank:
    bit $2002
    bpl WaitFirstVBlank
    ; No JSR has run: clearing the stack page cannot overwrite a return address.
    lda #0
    ldx #0
ClearRAM:
    sta $0000,x
    sta $0100,x
    sta $0300,x
    sta $0400,x
    sta $0500,x
    sta $0600,x
    sta $0700,x
    lda #$ff
    sta $0200,x         ; Hide every unused sprite.
    lda #0
    inx
    bne ClearRAM
WaitSecondVBlank:
    bit $2002
    bpl WaitSecondVBlank
    jsr InitializePPU
    lda #START_Y
    sta oam
    lda #2
    sta oam+1
    lda #0
    sta oam+2
    lda #START_X
    sta oam+3
    lda #64
    sta oam+4
    lda #3
    sta oam+5
    lda #0
    sta oam+6
    lda #184
    sta oam+7
    lda #PALETTE_NORMAL
    sta palette_value
    lda #1
    sta palette_dirty
    bit $2002
    lda #0
    sta $2005
    sta $2005
    lda #$80           ; NMI on, both pattern tables at $0000.
    sta $2000
    lda #$1e           ; Background and sprites, including leftmost eight pixels.
    sta $2001
Main:
    lda frame_counter
    cmp last_frame
    beq Main
    sta last_frame
    jsr ReadController
    lda buttons
    and #$02           ; Left.
    beq NotLeft
    lda oam+3
    cmp #9
    bcc NotLeft
    dec oam+3
NotLeft:
    lda buttons
    and #$01           ; Right.
    beq NotRight
    lda oam+3
    cmp #240
    bcs NotRight
    inc oam+3
NotRight:
    lda buttons
    and #$08           ; Up.
    beq NotUp
    lda oam
    cmp #17
    bcc NotUp
    dec oam
NotUp:
    lda buttons
    and #$04           ; Down.
    beq NotDown
    lda oam
    cmp #216
    bcs NotDown
    inc oam
NotDown:
    lda buttons
    and #$80           ; A changes the night only on a new press.
    beq RememberButtons
    lda previous_buttons
    and #$80
    bne RememberButtons
    lda palette_value
    cmp #PALETTE_NORMAL
    beq AlternatePalette
    lda #PALETTE_NORMAL
    jmp SetPalette
AlternatePalette:
    lda #PALETTE_ALTERNATE
SetPalette:
    sta palette_value
    lda #1
    sta palette_dirty
RememberButtons:
    lda buttons
    sta previous_buttons
    jmp Main

ReadController:
    lda #1
    sta $4016
    lda #0
    sta $4016
    sta buttons
    ldx #8
ReadButton:
    lda $4016
    lsr a
    rol buttons        ; A ends in bit 7, Right in bit 0.
    dex
    bne ReadButton
    rts

InitializePPU:
    bit $2002
    lda #$3f
    sta $2006
    lda #0
    sta $2006
    ldx #0
CopyPalette:
    lda Colors,x
    sta $2007
    inx
    cpx #32
    bne CopyPalette
    bit $2002
    lda #$20
    sta $2006
    lda #0
    sta $2006
    lda #1             ; Original sparse star/garden tile.
    ldx #0
    ldy #3
FullNamePages:
    sta $2007
    inx
    bne FullNamePages
    dey
    bne FullNamePages
    ldx #192
LastNamePage:
    sta $2007
    dex
    bne LastNamePage
    lda #0
    ldx #64
ClearAttributes:
    sta $2007
    dex
    bne ClearAttributes
    rts

NMI:
    pha
    txa
    pha
    tya
    pha
    lda #0
    sta $2003
    lda #>oam
    sta $4014          ; Copy all 64 sprites during VBlank.
    lda palette_dirty
    beq FinishNMI
    bit $2002
    lda #$3f
    sta $2006
    lda #1
    sta $2006
    lda palette_value
    sta $2007
    lda #0
    sta palette_dirty
FinishNMI:
    bit $2002
    lda #0
    sta $2005
    sta $2005
    lda #$80
    sta $2000
    inc frame_counter
    pla
    tay
    pla
    tax
    pla
    rti
IRQ:
    rti

.segment "RODATA"
Colors:
.byte $0f,PALETTE_NORMAL,$11,$31, $0f,$21,$11,$31
.byte $0f,$21,$11,$31, $0f,$21,$11,$31
.byte $0f,$30,$27,$18, $0f,$30,$27,$18
.byte $0f,$30,$27,$18, $0f,$30,$27,$18

.segment "VECTORS"
.word NMI,Reset,IRQ

.segment "CHARS"
TileStart:
; Tile 0: empty.
.res 16,0
; Tile 1: small stars/grass, color 1.
.byte $00,$10,$00,$00,$00,$00,$02,$00
.byte $00,$00,$00,$00,$00,$00,$00,$00
; Tile 2: a little lantern with light in the middle. Two bitplanes.
.byte $18,$3c,$7e,$42,$42,$7e,$3c,$18
.byte $00,$00,$00,$3c,$3c,$00,$00,$00
; Tile 3: an original four-point sparkle.
.byte $10,$10,$38,$fe,$38,$10,$10,$00
.byte $00,$00,$00,$00,$00,$00,$00,$00
.res 8192-(*-TileStart),0
