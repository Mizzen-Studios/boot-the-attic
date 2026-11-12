; 2048 2600 by Carlos Duarte do Nascimento (Chester), 2014.
; Original 2048 game Copyright (c) 2014 Gabriele Cirulli.
; Adapted for SECOND LIFE's real ca65/ld65 and 6502.ts Atari 2600 path.
; Upstream: https://github.com/chesterbr/2048-2600
; Pinned commit: 35de3c1b3b7bc4c3aadc8cf7fe630050a6984761
; See LICENSING.md for exact transformations and preserved upstream files.
; Try: change ScoreColor = $28 to ScoreColor = $C8, then rebuild.
.setcpu "6502"
VSYNC = $00
VBLANK = $01
WSYNC = $02
NUSIZ0 = $04
NUSIZ1 = $05
COLUP0 = $06
COLUP1 = $07
COLUPF = $08
COLUBK = $09
CTRLPF = $0A
PF0 = $0D
PF1 = $0E
PF2 = $0F
RESP0 = $10
RESP1 = $11
AUDC0 = $15
AUDC1 = $16
AUDF0 = $17
AUDF1 = $18
AUDV0 = $19
AUDV1 = $1A
GRP0 = $1B
GRP1 = $1C
HMP0 = $20
HMP1 = $21
VDELP0 = $25
VDELP1 = $26
HMOVE = $2A
INPT4 = $0C
INPT5 = $0D
SWCHA = $0280
SWCHB = $0282
INTIM = $0284
TIM64T = $0296
.segment "CODE"
.res $800, $FF
Tiles:
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %10000001
    .BYTE %10000001
    .BYTE %10011111
    .BYTE %10011111
    .BYTE %10000001
    .BYTE %10000001
    .BYTE %11111001
    .BYTE %10000001
    .BYTE %10000001
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11111001
    .BYTE %11111001
    .BYTE %11111001
    .BYTE %11111001
    .BYTE %10000001
    .BYTE %10000001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11000011
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %11000011
    .BYTE %11000011
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %11000011
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11010001
    .BYTE %11010101
    .BYTE %11010101
    .BYTE %11010101
    .BYTE %11010001
    .BYTE %11010111
    .BYTE %11010111
    .BYTE %11010111
    .BYTE %11010111
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11001001
    .BYTE %11101011
    .BYTE %11101011
    .BYTE %11101011
    .BYTE %11001001
    .BYTE %11101101
    .BYTE %11101101
    .BYTE %11101101
    .BYTE %11001001
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %10001101
    .BYTE %10101101
    .BYTE %10101101
    .BYTE %10101101
    .BYTE %10001101
    .BYTE %10110001
    .BYTE %10110101
    .BYTE %10110101
    .BYTE %10110101
    .BYTE %11111111
    .BYTE %00010001
    .BYTE %01110101
    .BYTE %00010001
    .BYTE %11010101
    .BYTE %00010001
    .BYTE %11111111
    .BYTE %11111101
    .BYTE %11111101
    .BYTE %11111101
    .BYTE %11111101
    .BYTE %11111101
    .BYTE %00010001
    .BYTE %11010101
    .BYTE %00010001
    .BYTE %01110111
    .BYTE %00010111
    .BYTE %11111111
    .BYTE %11110001
    .BYTE %11110111
    .BYTE %11110001
    .BYTE %11111101
    .BYTE %11110001
    .BYTE %11010001
    .BYTE %11010111
    .BYTE %11010001
    .BYTE %11011101
    .BYTE %11010001
    .BYTE %11111111
    .BYTE %11110001
    .BYTE %11111101
    .BYTE %11110001
    .BYTE %11110111
    .BYTE %11110001
    .BYTE %00011101
    .BYTE %01111101
    .BYTE %00010001
    .BYTE %11010101
    .BYTE %00010101
    .BYTE %11111111
    .BYTE %11010001
    .BYTE %11010101
    .BYTE %11010101
    .BYTE %11010101
    .BYTE %11010001
    .BYTE %11010001
    .BYTE %11010101
    .BYTE %00010001
    .BYTE %01010101
    .BYTE %01010001
    .BYTE %11111111
    .BYTE %00010001
    .BYTE %01110101
    .BYTE %00010101
    .BYTE %11010101
    .BYTE %00010001
    .BYTE %11010001
    .BYTE %11010101
    .BYTE %00010001
    .BYTE %01010111
    .BYTE %00010111
    .BYTE %11111111
    .BYTE %11010001
    .BYTE %11010101
    .BYTE %00010101
    .BYTE %01010101
    .BYTE %01010001
    .BYTE %11010001
    .BYTE %11010111
    .BYTE %00010001
    .BYTE %01011101
    .BYTE %00010001
    .BYTE %11111111
    .BYTE %10001011
    .BYTE %10101011
    .BYTE %10001011
    .BYTE %10101011
    .BYTE %10001011
TitleScreenTiles:
    .BYTE %11111111
    .BYTE %11000011
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %11000011
    .BYTE %11111111
    .BYTE %11111111
    .BYTE %11000011
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10011001
    .BYTE %10000001
    .BYTE %10000011
    .BYTE %10011111
    .BYTE %10011001
    .BYTE %11000011
    .BYTE %11111111
    .BYTE %01101010
    .BYTE %01001010
    .BYTE %01101100
    .BYTE %01001010
    .BYTE %01101110
    .BYTE %00000000
    .BYTE %11010101
    .BYTE %10010101
    .BYTE %10011101
    .BYTE %10010101
    .BYTE %11010101
    .BYTE %11101010
    .BYTE %10101010
    .BYTE %11001100
    .BYTE %10101010
    .BYTE %11101110
    .BYTE %00000000
    .BYTE %10110010
    .BYTE %00010010
    .BYTE %10110010
    .BYTE %00100010
    .BYTE %10110111
Digits:
    .BYTE %01111110
    .BYTE %01100110
    .BYTE %01100110
    .BYTE %01100110
    .BYTE %01111110
    .BYTE %01111110
    .BYTE %00011000
    .BYTE %00011000
    .BYTE %01111000
    .BYTE %00011000
    .BYTE %01111110
    .BYTE %01100000
    .BYTE %01111110
    .BYTE %00000110
    .BYTE %01111110
    .BYTE %01111110
    .BYTE %00000110
    .BYTE %00011110
    .BYTE %00000110
    .BYTE %01111110
    .BYTE %00000110
    .BYTE %00000110
    .BYTE %01111110
    .BYTE %01100110
    .BYTE %01100110
    .BYTE %01111110
    .BYTE %00000110
    .BYTE %01111110
    .BYTE %01100000
    .BYTE %01111110
    .BYTE %01111110
    .BYTE %01100110
    .BYTE %01111110
    .BYTE %01100000
    .BYTE %01111110
    .BYTE %00000110
    .BYTE %00000110
    .BYTE %00000110
    .BYTE %00000110
    .BYTE %01111110
    .BYTE %01111110
    .BYTE %01100110
    .BYTE %01111110
    .BYTE %01100110
    .BYTE %01111110
    .BYTE %01111110
    .BYTE %00000110
    .BYTE %01111110
    .BYTE %01100110
    .BYTE %01111110
TileValuesBCD:
    .byte $00,$04
    .byte $00,$08
    .byte $00,$16
    .byte $00,$32
    .byte $00,$64
    .byte $01,$28
    .byte $02,$56
    .byte $05,$12
    .byte $10,$24
    .byte $20,$48
    .byte $40,$96
    .byte $81,$92
VBlankTime64T:
    .byte 44,74
OverscanTime64T:
    .byte 35,65
CellEmpty    = 0
Cell2        = 1
Cell4        = 2
Cell2048     = 11
CellSentinel = 127
MergedMask      = %10000000
ClearMergedMask = %01111111
ThresholdForTile4 = 230
TitleScreen       = 0
AddingRandomTile  = 1
WaitingJoyRelease = 2
WaitingJoyPress   = 3
Shifting          = 4
ShowingMerged     = 5
GameOverFX        = 6
GameOver          = 7
OnePlayerGame = 0
TwoPlayerGame = 1
FirstDataCellOffset = 5
LastDataCellOffset  = FirstDataCellOffset + (CellTableYOffset * 3) + 3
LastCellOffset      = LastDataCellOffset + CellTableYOffset
CellTableYOffset    = 5
Wall1 = 4
Wall2 = 9
Wall3 = 14
Wall1Repl = 16
Wall2Repl = 17
Wall3Repl = 18
ScoreColor         = $28
InactiveScoreColor = $04
GridColor          = $04
BackgroundColor    = $00
TileHeight = 11
GridBottomHeight = 5
GridPF0 = $00
GridPF1 = $01
GridPF2Tile  = %10011001
GridPF2Space = %11111111
PlayerTwoCopiesWide = $02
PlayerThreeCopies   = $03
VerticalDelay       = $01
AnimationFrames = 11
JoyUp    = %11100000
JoyDown  = %11010000
JoyLeft  = %10110000
JoyRight = %01110000
JoyMask  = %11110000
ColSwitchMask   = %00001000
SelectResetMask = %00000011
GameSelect      = %00000001
GameReset       = %00000010
RightShiftVector = $01
LeftShiftVector  = $FF
DownShiftVector  = $05
UpShiftVector    = $FB
TurnIndicatorFrames = 60
MergeNoise = 4
ShiftNoise = 1
CellTable = $80
CellCursor = $9D
RandomNumber       = $9E
AnimationCounter   = $9F
AnimationDelta     = $A0
ScoreBCD           = $A1
GameMode = $A4
DidMerge = $A5
TempVar1 = $A6
TempVar2 = $A7
LineCounter  = $A6
TempDigitBmp = $A7
DidShift = $A6
GameState = $A8
ShiftVector        = $A9
TilesLoopDirection = $AA
OffsetBeingPushed  = $AB
ShiftEndOffset     = $AC
CurrentValue       = $AD
DigitBmpPtr = $B0
TileBmpPtr  = $B0
RowTileColor = $BC
P0ScoreBCD = $C0
P1ScoreBCD = $C3
ScoreBeingDrawn = $C6
CurrentPlayer = $C7
LastSWCHB = $C8
TurnIndicatorCounter = $C9
GameOverEffectCounter = $CA
CurrentBGColor = $CB
DidMerge2048 = $CC
Party2048Counter = $CD
Initialize:
    sei
    cld
    ldx #0
    txa
    tay
CleanStack:
    dex
    txs
    pha
    bne CleanStack
    lda #%00000001
    sta CTRLPF
    lda #>Tiles
    ldx #11
FillMsbLoop:
    sta TileBmpPtr,x
    dex
    dex
    bpl FillMsbLoop
    ldx #LastCellOffset
    lda #CellSentinel
InitCellTableLoop1:
    sta CellTable,x
    dex
    bpl InitCellTableLoop1
ShowTitleScreen:
    lda #TitleScreen
    sta GameState
    lda #BackgroundColor
    sta COLUPF
    ldx #LastDataCellOffset
TitleScreenLoop:
    lda TitleTiles-FirstDataCellOffset,x
    sta CellTable,x
    dex
    cpx #FirstDataCellOffset-1
    bne TitleScreenLoop
    jmp StartFrame
TitleTiles:
    .byte  1, 14,  2,  3, CellSentinel
    .byte  1, 15, 14, 14, CellSentinel
    .byte  0,  0,  0,  0, CellSentinel
    .byte  0,  0, 16, 17, CellSentinel
StartNewGame:
    lda GridColor
    sta COLUPF
    ldx #LastDataCellOffset
    lda #CellEmpty
InitCellTableLoop2Outer:
    ldy #4
InitCellTableLoop2Inner:
    sta CellTable,x
    dex
    dey
    bne InitCellTableLoop2Inner
    dex
    cpx #FirstDataCellOffset
    bcs InitCellTableLoop2Outer
    lda #0
    ldx #5
    ldy GameMode
    cpy #TwoPlayerGame
    beq LoopResetScore
    ldx #2
LoopResetScore:
    sta P0ScoreBCD,x
    dex
    bpl LoopResetScore
    sta CurrentPlayer
    sta CurrentBGColor
    sta DidMerge2048
    sta Party2048Counter
    lda #AddingRandomTile
    sta GameState
StartFrame:
    lda #%00000010
    sta VSYNC
    .repeat 3
        sta WSYNC
    .endrepeat
    lda #0
    sta VSYNC
    sta WSYNC
    ldx #$00
    lda #ColSwitchMask
    bit SWCHB
    bne NoVBlankPALAdjust
    inx
NoVBlankPALAdjust:
    lda VBlankTime64T,x
    sta TIM64T
    lda #0
    sta VBLANK
    lda GameState
    cmp #AddingRandomTile
    bne EndRandomTile
    lda RandomNumber
    and #$0F
    cmp #Wall1
    bne NoWall1
    lda #Wall1Repl
NoWall1:
    cmp #Wall2
    bne NoWall2
    lda #Wall2Repl
NoWall2:
    cmp #Wall3
    bne CheckIfCellIsEmpty
    lda #Wall3Repl
CheckIfCellIsEmpty:
    tax
    lda CellTable+FirstDataCellOffset,x
    cmp #CellEmpty
    bne EndRandomTile
PickTileType:
    ldy RandomNumber
    cpy #ThresholdForTile4
    bcc PickTile2
    lda #Cell4
    jmp AddTileToCell
PickTile2:
    lda #Cell2
AddTileToCell:
    sta CellTable+FirstDataCellOffset,x
    lda #WaitingJoyRelease
    sta GameState
EndRandomTile:
    inc RandomNumber
    ldx GameMode
    lda SWCHB
    and #SelectResetMask
    cmp LastSWCHB
    beq NoSwitchChange
    sta LastSWCHB
    cmp #GameSelect
    bne NoSelect
    lda GameMode
    eor #1
    sta GameMode
    jmp StartNewGame
NoSelect:
    cmp #GameReset
    beq Restart
NoSwitchChange:
    lda INPT4
    bpl ButtonPressed
    ldx #1
    lda INPT5
    bmi NoRestart
ButtonPressed:
    lda GameState
    cmp #TitleScreen
    beq Restart
    cmp #GameOver
    bne NoRestart
Restart:
    stx GameMode
    jmp StartNewGame
NoRestart:
    lda GameState
    cmp #ShowingMerged
    bne ResetAnimationCounter
    lda AnimationCounter
    lsr
    lsr
    sta AUDV0
    dec AnimationCounter
    bne DoneCounterManagement
    lda #AddingRandomTile
    sta GameState
    ldx FirstDataCellOffset
    lda #0
    sta DidMerge
    sta DidMerge2048
CountScoreLoop:
    lda CellTable,x
    cmp #MergedMask
    bmi ClearMergedBit
    sta DidMerge
    and #ClearMergedMask
    cmp #Cell2048
    bne CountScore
    sta DidMerge2048
CountScore:
    asl
    tay
    sed
    lda CurrentPlayer
    bne AddScoreToP1
AddScoreToP0:
    clc
    lda TileValuesBCD-3,y
    adc P0ScoreBCD+2
    sta P0ScoreBCD+2
    lda TileValuesBCD-4,y
    adc P0ScoreBCD+1
    sta P0ScoreBCD+1
    lda #0
    adc P0ScoreBCD
    sta P0ScoreBCD
    jmp DoneAddingScore
AddScoreToP1:
    clc
    lda TileValuesBCD-3,y
    adc P1ScoreBCD+2
    sta P1ScoreBCD+2
    lda TileValuesBCD-4,y
    adc P1ScoreBCD+1
    sta P1ScoreBCD+1
    lda #0
    adc P1ScoreBCD
    sta P1ScoreBCD
DoneAddingScore:
    cld
    lda CellTable,x
ClearMergedBit:
    and #ClearMergedMask
    sta CellTable,x
    inx
    cpx #LastDataCellOffset+1
    bne CountScoreLoop
    lda GameMode
    cmp #TwoPlayerGame
    bne DoneCounterManagement
    lda DidMerge
    bne DoneCounterManagement
    lda CurrentPlayer
    eor #1
    sta CurrentPlayer
    lda #TurnIndicatorFrames
    sta TurnIndicatorCounter
ResetAnimationCounter:
    lda #AnimationFrames
    sta AnimationCounter
DoneCounterManagement:
    lda DidMerge2048
    beq NoParty
    lda Party2048Counter
    bne NoParty
    inc Party2048Counter
NoParty:
    lda GameState
    cmp #WaitingJoyRelease
    bne EndGameOverDetection
    ldx #FirstDataCellOffset
FindAMoveLoop:
    lda CellTable,x
    cmp #CellEmpty
    beq FoundAMove
    inx
    cmp #CellSentinel
    beq FindAMoveLoopEnd
    cmp CellTable,x
    beq FoundAMove
    inx
    inx
    inx
    inx
    cmp CellTable,x
    beq FoundAMove
    dex
    dex
    dex
    dex
FindAMoveLoopEnd:
    cpx #LastDataCellOffset+1
    bne FindAMoveLoop
    lda #GameOverFX
    sta GameState
    lda #127
    sta AUDF0
    lda #8
    sta AUDC0
    lda #15
    sta AUDV0
    ldx #0
    stx GameOverEffectCounter
    ldy GameMode
FindHigherScoreLoop:
    lda P0ScoreBCD,x
    cmp P1ScoreBCD,x
    beq ContinueFindHigherScore
    bcc P1Higher
P0Higher:
    lda #0
    cpy #TwoPlayerGame
    beq SetTurnToWinner
    ldx P0ScoreBCD
    stx P1ScoreBCD
    ldx P0ScoreBCD+1
    stx P1ScoreBCD+1
    ldx P0ScoreBCD+2
    stx P1ScoreBCD+2
    jmp EndGameOverDetection
P1Higher:
    cpy #OnePlayerGame
    beq EndGameOverEffects
    lda #1
    jmp SetTurnToWinner
ContinueFindHigherScore:
    inx
    cpx #3
    bne FindHigherScoreLoop
BothAreLosers:
    lda #99
SetTurnToWinner:
    sta CurrentPlayer
FoundAMove:
EndGameOverDetection:
    lda GameState
    cmp #GameOverFX
    bne EndGameOverEffects
    lda RandomNumber
    sta COLUBK
    sta CurrentBGColor
    inc GameOverEffectCounter
    bpl EndGameOverEffects
    lda #BackgroundColor
    sta COLUBK
    sta CurrentBGColor
    lda #0
    sta AUDV0
    lda #GameOver
    sta GameState
EndGameOverEffects:
    lda Party2048Counter
    beq DonePartyCheck
    bmi DonePartyCheck
    lda #04
    sta AUDC1
    lda Party2048Counter
    sta AUDF1
    sta COLUPF
    lda #10
    sta AUDV1
    inc Party2048Counter
    bpl DonePartyCheck
    lda #0
    sta AUDV1
    lda GridColor
    sta COLUPF
DonePartyCheck:
    lda #0
    sta ScoreBeingDrawn
WaitForVBlankEndLoop:
    lda INTIM
    bne WaitForVBlankEndLoop
    sta WSYNC
    ldx #36
SpaceAboveLoop:
    sta WSYNC
    dex
    bne SpaceAboveLoop
    sta WSYNC
ScoreSetup:
    lda GameState
    cmp #TitleScreen
    bne YesScore
NoScore:
    ldx #13
ScoreSpaceLoop:
    sta WSYNC
    dex
    bne ScoreSpaceLoop
    jmp ScoreCleanup
YesScore:
    lda #0
    sta GRP0
    sta GRP1
    lda ScoreBeingDrawn
    bne ReadScoreP1
ReadScoreP0:
    lda P0ScoreBCD
    ldx P0ScoreBCD+1
    ldy P0ScoreBCD+2
    jmp WriteScore
ReadScoreP1:
    lda P1ScoreBCD
    ldx P1ScoreBCD+1
    ldy P1ScoreBCD+2
WriteScore:
    sta ScoreBCD
    stx ScoreBCD+1
    sty ScoreBCD+2
    sta WSYNC
    lda #PlayerThreeCopies
    sta NUSIZ0
    sta NUSIZ1
    lda #VerticalDelay
    sta VDELP0
    sta VDELP1
    .repeat 10
        nop
    .endrepeat
    sta RESP0
    sta RESP1
    sta WSYNC
    lda #$E0
    sta HMP0
    lda #$F0
    sta HMP1
    sta WSYNC
    sta HMOVE
    ldx #ScoreColor
    lda TurnIndicatorCounter
    beq NoTurnAnimation
    adc #ScoreColor
    tax
    dec TurnIndicatorCounter
NoTurnAnimation:
    lda ScoreBeingDrawn
    cmp CurrentPlayer
    beq SetScoreColor
    lda GameState
    cmp #GameOver
    beq ShowAsInactive
    ldx CurrentBGColor
    lda GameMode
    cmp #OnePlayerGame
    beq SetScoreColor
ShowAsInactive:
    ldx #InactiveScoreColor
SetScoreColor:
    stx COLUP0
    stx COLUP1
    ldy #2
    ldx #10
    clc
ScorePtrLoop:
    lda ScoreBCD,y
    and #$0F
    sta TempVar1
    asl
    asl
    adc TempVar1
    adc #<Digits
    sta DigitBmpPtr,x
    dex
    dex
    lda ScoreBCD,y
    and #$F0
    lsr
    lsr
    lsr
    lsr
    sta TempVar1
    asl
    asl
    adc TempVar1
    adc #<Digits
    sta DigitBmpPtr,x
    dex
    dex
    dey
    bpl ScorePtrLoop
    sta WSYNC
    lda #0
    sta PF0
    sta PF1
    sta PF2
    ldy #4
    sty LineCounter
DrawScoreLoop:
    ldy LineCounter
    lda (DigitBmpPtr),y
    sta GRP0
    sta WSYNC
    lda (DigitBmpPtr+2),y
    sta GRP1
    lda (DigitBmpPtr+4),y
    sta GRP0
    lda (DigitBmpPtr+6),y
    sta TempDigitBmp
    lda (DigitBmpPtr+8),y
    tax
    lda (DigitBmpPtr+10),y
    tay
    lda TempDigitBmp
    sta GRP1
    stx GRP0
    sty GRP1
    sta GRP0
    dec LineCounter
    bpl DrawScoreLoop
ScoreCleanup:
    lda #0
    sta VDELP0
    sta VDELP1
    sta GRP0
    sta GRP1
    sta WSYNC
    lda ScoreBeingDrawn
    beq GridSetup
    jmp FrameBottomSpace
GridSetup:
    lda #GridPF0
    sta PF0
    lda #GridPF1
    sta PF1
    lda #GridPF2Space
    sta PF2
    lda #FirstDataCellOffset
    sta CellCursor
    sta WSYNC
    lda #PlayerTwoCopiesWide
    sta NUSIZ0
    sta NUSIZ1
    .repeat 9
        bit $80
    .endrepeat
    sta RESP0
    bit $80
    sta RESP1
    sta WSYNC
    lda #$F0
    sta HMP0
    lda #$10
    sta HMP1
    sta WSYNC
    sta HMOVE
    sta WSYNC
GridRowPreparation:
    lda #0
    ldy #0
UpdateTileBitmapAddressLoop:
    ldx CellCursor
    lda CellTable,x
    ldx #0
    cmp #MergedMask
    bcc MultiplyBy11
    and #ClearMergedMask
    ldx AnimationCounter
MultiplyBy11:
    stx AnimationDelta
    sta TempVar1
    asl
    asl
    asl
    sta TempVar2
    clc
    lda TempVar1
    adc TempVar1
    adc TempVar1
    adc TempVar2
    sec
    sbc AnimationDelta
MultiplicationDone:
    sta TileBmpPtr,y
    iny
    iny
    inc CellCursor
    sta WSYNC
    cpy #8
    bne UpdateTileBitmapAddressLoop
    ldx CellCursor
    lda GameState
    cmp #TitleScreen
    bne ColorsFromValues
    cpx #FirstDataCellOffset+19
    bpl FixedColors
    cpx #FirstDataCellOffset+12
    bpl ColorsFromValues
ColorsFromRainbow:
    lda RandomNumber
    sta RowTileColor
    adc #10
    adc CellCursor
    sta RowTileColor+1
    adc #10
    adc CellCursor
    sta RowTileColor+2
    adc #10
    adc CellCursor
    sta RowTileColor+3
    sta WSYNC
    jmp DoneWithColors
FixedColors:
    sta WSYNC
    lda #BackgroundColor
    sta RowTileColor
    sta RowTileColor+1
    lda #ScoreColor
    sta RowTileColor+2
    sta RowTileColor+3
    ldx #3
PositionChesterTilesLoop:
    nop
    dex
    bne PositionChesterTilesLoop
    sta RESP0
    jmp DoneWithColors
ColorsFromValues:
    ldy #3
SetColorLoop:
    dex
    lda CellTable,x
    asl
    asl
    asl
    asl
    beq StoreColor
    adc #8
StoreColor:
    sta RowTileColor,y
    dey
    bpl SetColorLoop
DoneWithColors:
    sta WSYNC
    ldx RowTileColor+3
    txs
    ldy #9
LastSeparatorLineLoop:
    dey
    bne LastSeparatorLineLoop
    ldy #TileHeight-1
    lda #GridPF2Tile
    sta PF2
RowScanline:
    ldx RowTileColor+2
    lda RowTileColor
    sta COLUP0
    sta WSYNC
    lda RowTileColor+1
    sta COLUP1
    lda (TileBmpPtr+6),y
    sta TempVar1
    nop
    nop
    lda (TileBmpPtr),y
    sta GRP0
    lda (TileBmpPtr+2),y
    sta GRP1
    lda (TileBmpPtr+4),y
    sta GRP0
    lda TempVar1
    stx COLUP0
    sta GRP1
    tsx
    stx COLUP1
    dey
    bpl RowScanline
    sta WSYNC
    lda #0
    sta GRP0
    sta GRP1
    lda #GridPF2Space
    sta PF2
    inc CellCursor
    ldx CellCursor
    lda CellTable,x
    cmp #CellSentinel
    beq FinishGrid
    sta WSYNC
    sta WSYNC
    sta WSYNC
    jmp GridRowPreparation
FinishGrid:
    ldx #GridBottomHeight
DrawBottomSeparatorLoop:
    sta WSYNC
    dex
    bne DrawBottomSeparatorLoop
    inc ScoreBeingDrawn
    jmp ScoreSetup
FrameBottomSpace:
    ldx #36
SpaceBelowGridLoop:
    sta WSYNC
    dex
    bne SpaceBelowGridLoop
    lda #%01000010
    sta VBLANK
    ldx #$00
    lda #ColSwitchMask
    bit SWCHB
    bne NoOverscanPALAdjust
    inx
NoOverscanPALAdjust:
    lda OverscanTime64T,x
    sta TIM64T
    lda SWCHA
    ldx CurrentPlayer
    beq VerifyGameStateForJoyCheck
    asl
    asl
    asl
    asl
VerifyGameStateForJoyCheck:
    and #JoyMask
    ldx GameState
    cpx #WaitingJoyRelease
    beq CheckJoyRelease
    cpx #WaitingJoyPress
    bne EndJoyCheck
CheckJoyUp:
    cmp #JoyUp
    bne CheckJoyDown
    lda #UpShiftVector
    jmp TriggerShift
CheckJoyDown:
    cmp #JoyDown
    bne CheckJoyLeft
    lda #DownShiftVector
    jmp TriggerShift
CheckJoyLeft:
    cmp #JoyLeft
    bne CheckJoyRight
    lda #LeftShiftVector
    jmp TriggerShift
CheckJoyRight:
    cmp #JoyRight
    bne EndJoyCheck
    lda #RightShiftVector
TriggerShift:
    sta ShiftVector
    lda #Shifting
    sta GameState
    jmp EndJoyCheck
CheckJoyRelease:
    cmp #JoyMask
    bne EndJoyCheck
    lda #WaitingJoyPress
    sta GameState
EndJoyCheck:
    lda GameState
    cmp #Shifting
    beq StartShift
    jmp EndShift
StartShift:
    lda #0
    sta DidMerge
SetDirection:
    lda ShiftVector
    bmi NegativeVector
PositiveVector:
    ldx #LastDataCellOffset
    ldy #FirstDataCellOffset-1
    lda #$FF
    jmp SetShiftParams
NegativeVector:
    ldx #FirstDataCellOffset
    ldy #LastDataCellOffset+1
    lda #$01
SetShiftParams:
    sty ShiftEndOffset
    sta TilesLoopDirection
    lda #WaitingJoyRelease
    sta GameState
CheckIfXIsPushable:
    lda CellTable,x
    cmp #CellSentinel
    beq AdvanceToNext
    cmp #CellEmpty
    beq AdvanceToNext
    stx OffsetBeingPushed
    jmp StartPush
AdvanceToNext:
    txa
    clc
    adc TilesLoopDirection
    tax
    cpx ShiftEndOffset
    beq TurnNoiseSetup
    jmp CheckIfXIsPushable
TurnNoiseSetup:
    lda GameState
    cmp #WaitingJoyRelease
    beq EndShift
    ldx #ShiftNoise
    lda DidMerge
    beq StartNoise
    ldx #MergeNoise
StartNoise:
    stx AUDC0
    lda #90
    sta AUDF0
    jmp EndShift
StartPush:
    lda CellTable,x
    sta CurrentValue
    stx OffsetBeingPushed
PushCurrentTile:
    clc
    lda OffsetBeingPushed
    adc ShiftVector
    tay
    lda CellTable,y
    cmp #CellEmpty
    bne NotEmpty
MoveCurrentToNext:
    lda #ShowingMerged
    sta GameState
    lda CurrentValue
    sta CellTable,y
    lda #CellEmpty
    ldy OffsetBeingPushed
    sta CellTable,y
    clc
    lda OffsetBeingPushed
    adc ShiftVector
    sta OffsetBeingPushed
    jmp PushCurrentTile
NotEmpty:
    cmp #MergedMask
    bcs AdvanceToNext
    cmp CurrentValue
    bne AdvanceToNext
Merge:
    inc CurrentValue
    lda #MergedMask
    ora CurrentValue
    sta CurrentValue
    sta DidMerge
    jmp MoveCurrentToNext
EndShift:
WaitForOverscanEndLoop:
    lda INTIM
    bne WaitForOverscanEndLoop
    sta WSYNC
    jmp StartFrame
.segment "VECTORS"
    .WORD Initialize
    .WORD Initialize
    .WORD Initialize

; The MIT License (MIT)

; Copyright (c) 2014 Carlos Duarte do Nascimento (Chester)
;
; Original 2048 game Copyright (c) 2014 Gabriele Cirulli

; Permission is hereby granted, free of charge, to any person obtaining a copy
; of this software and associated documentation files (the "Software"), to deal
; in the Software without restriction, including without limitation the rights
; to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
; copies of the Software, and to permit persons to whom the Software is
; furnished to do so, subject to the following conditions:

; The above copyright notice and this permission notice shall be included in all
; copies or substantial portions of the Software.

; THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
; IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
; FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
; AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
; LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
; OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
; SOFTWARE.
