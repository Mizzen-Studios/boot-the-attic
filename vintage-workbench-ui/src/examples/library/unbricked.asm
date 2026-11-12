; UNBRICKED: SECOND LIFE EDITION
; Adapted from gbdev/gb-asm-tutorial, unbricked/bcd/main.asm.
; Upstream commit: 444ae578d4c74fa5f1fe94730f6cf4620f1996ba
; https://github.com/gbdev/gb-asm-tutorial/tree/444ae578d4c74fa5f1fe94730f6cf4620f1996ba/unbricked/bcd
; Original game, art, collision code, input and BCD score: upstream authors.
; Second Life changes: self-contained hardware constants, explicit reset,
; three lives, launch/replay, win/loss states, labels and editable settings.
; LEFT/RIGHT move. A (Z) launches. START (Enter) restarts.
; Goal: clear all 33 bricks before losing all three balls.
; This is a modern open-source Game Boy homebrew adaptation, not an original
; commercial cartridge or a recovered historical release.
; SPDX-License-Identifier: MIT
;
; Copyright (c) 2021-2022 Eldred Habert
; Copyright (c) 2022-2023 gb-asm-tutorial contributors
; 
; Permission is hereby granted, free of charge, to any person obtaining a copy
; of this software and associated documentation files (the "Software"), to deal
; in the Software without restriction, including without limitation the rights
; to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
; copies of the Software, and to permit persons to whom the Software is
; furnished to do so, subject to the following conditions:
; 
; The above copyright notice and this permission notice shall be included in
; all copies or substantial portions of the Software.
; 
; THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
; IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
; FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
; AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
; LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
; OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
; THE SOFTWARE.

; --- TRY AN EDIT, THEN BUILD AND PLAY ---
; Invert the whole screen by changing $E4 to $1B.
DEF SCREEN_PALETTE EQU $E4
; Move the starting paddle: valid positions are 16 through 104 (OAM X).
DEF PADDLE_START_X EQU 56
; Give yourself more attempts, from 1 through 9.
DEF STARTING_LIVES EQU 3
ASSERT PADDLE_START_X >= 16 && PADDLE_START_X <= 104
ASSERT STARTING_LIVES >= 1 && STARTING_LIVES <= 9

; Hardware values from hardware.inc 5.3.0 (CC0-1.0), reduced to what we use.
; The authors waived copyright and related rights where possible under law.
; https://creativecommons.org/publicdomain/zero/1.0/
DEF rJOYP EQU $FF00
DEF rLCDC EQU $FF40
DEF rSCY EQU $FF42
DEF rSCX EQU $FF43
DEF rLY EQU $FF44
DEF rBGP EQU $FF47
DEF rOBP0 EQU $FF48
DEF LCDC_ON EQU $80
DEF LCDC_BG_ON EQU $01
DEF LCDC_OBJ_ON EQU $02
DEF JOYP_GET_BUTTONS EQU $10
DEF JOYP_GET_CTRL_PAD EQU $20
DEF JOYP_GET_NONE EQU $30
DEF PAD_LEFT EQU $20
DEF PAD_RIGHT EQU $10
DEF PAD_A EQU $01
DEF PAD_START EQU $08
DEF STATE_READY EQU 0
DEF STATE_PLAY EQU 1
DEF STATE_OVER EQU 2
DEF STATE_CLEAR EQU 3
DEF LIVES_TILE EQU $98B0
DEF STATUS_TILES EQU $98EE

; ANCHOR: digit-offset
DEF BRICK_LEFT EQU $05
DEF BRICK_RIGHT EQU $06
DEF BLANK_TILE EQU $08
DEF DIGIT_OFFSET EQU $1A
; ANCHOR_END: digit-offset
; ANCHOR: score-tile-location
DEF SCORE_TENS   EQU $9870
DEF SCORE_ONES   EQU $9871
; ANCHOR_END: score-tile-location

SECTION "Header", ROM0[$100]

	jp EntryPoint

	ds $150 - @, 0 ; Make room for the header

EntryPoint:
	di
	ld sp, $DFFF
	; Do not turn the LCD off outside of VBlank
WaitVBlank:
	ld a, [rLY]
	cp 144
	jp c, WaitVBlank

	; Turn the LCD off
	ld a, 0
	ld [rLCDC], a
	ld [rSCX], a
	ld [rSCY], a

	; Copy the tile data
	ld de, Tiles
	ld hl, $9000
	ld bc, TilesEnd - Tiles
	call MemCopy

	; Copy the tilemap
	ld de, Tilemap
	ld hl, $9800
	ld bc, TilemapEnd - Tilemap
	call MemCopy

	; Copy the paddle tile
	ld de, Paddle
	ld hl, $8000
	ld bc, PaddleEnd - Paddle
	call MemCopy

	; Copy the ball tile
	ld de, Ball
	ld hl, $8010
	ld bc, BallEnd - Ball
	call MemCopy

	xor a, a
	ld b, 160
	ld hl, $FE00
ClearOam:
	ld [hli], a
	dec b
	jp nz, ClearOam

	; Initialize the paddle sprite in OAM
	ld hl, $FE00
	ld a, 128 + 16
	ld [hli], a
	ld a, PADDLE_START_X
	ld [hli], a
	ld a, 0
	ld [hli], a
	ld [hli], a
	; Now initialize the ball sprite
	ld a, 120 + 16
	ld [hli], a
	ld a, PADDLE_START_X + 1
	ld [hli], a
	ld a, 1
	ld [hli], a
	ld a, 0
	ld [hli], a

	; The ball starts out going up and to the right
	ld a, 1
	ld [wBallMomentumX], a
	ld a, -1
	ld [wBallMomentumY], a

	; Turn the LCD on
	ld a, LCDC_ON | LCDC_BG_ON | LCDC_OBJ_ON
	ld [rLCDC], a

	; During the first (blank) frame, initialize display registers
	ld a, SCREEN_PALETTE
	ld [rBGP], a
	ld a, SCREEN_PALETTE
	ld [rOBP0], a
    ; ANCHOR: init-variables
	; Initialize global variables
	ld a, 0
	ld [wFrameCounter], a
	ld [wCurKeys], a
	ld [wNewKeys], a
	ld [wScore], a
	ld [wState], a
	ld a, STARTING_LIVES
	ld [wLives], a
	ld a, 33
	ld [wBricksLeft], a
	; ANCHOR_END: init-variables

Main:
	ld a, [rLY]
	cp 144
	jp nc, Main
WaitVBlank2:
	ld a, [rLY]
	cp 144
	jp c, WaitVBlank2

	call Input
	ld a, [wNewKeys]
	and PAD_START
	jp nz, EntryPoint
	call UpdateStatus
	ld a, [wState]
	cp STATE_OVER
	jp nc, Main
	cp STATE_READY
	jr nz, .playing
	ld a, [wNewKeys]
	and PAD_A
	jp z, CheckLeft
	ld a, STATE_PLAY
	ld [wState], a
.playing:
	; Add the ball's momentum to its position in OAM.
	ld a, [wBallMomentumX]
	ld b, a
	ld a, [$FE00 + 5]
	add a, b
	ld [$FE00 + 5], a

	ld a, [wBallMomentumY]
	ld b, a
	ld a, [$FE00 + 4]
	add a, b
	ld [$FE00 + 4], a

BounceOnTop:
	; Remember to offset the OAM position!
	; (8, 16) in OAM coordinates is (0, 0) on the screen.
	ld a, [$FE00 + 4]
	sub a, 16 + 1
	ld c, a
	ld a, [$FE00 + 5]
	sub a, 8
	ld b, a
	call GetTileByPixel ; Returns tile address in hl
	ld a, [hl]
	call IsWallTile
	jp nz, BounceOnRight
	call CheckAndHandleBrick
	ld a, 1
	ld [wBallMomentumY], a

BounceOnRight:
	ld a, [$FE00 + 4]
	sub a, 16
	ld c, a
	ld a, [$FE00 + 5]
	sub a, 8 - 1
	ld b, a
	call GetTileByPixel
	ld a, [hl]
	call IsWallTile
	jp nz, BounceOnLeft
	call CheckAndHandleBrick
	ld a, -1
	ld [wBallMomentumX], a

BounceOnLeft:
	ld a, [$FE00 + 4]
	sub a, 16
	ld c, a
	ld a, [$FE00 + 5]
	sub a, 8 + 1
	ld b, a
	call GetTileByPixel
	ld a, [hl]
	call IsWallTile
	jp nz, BounceOnBottom
	call CheckAndHandleBrick
	ld a, 1
	ld [wBallMomentumX], a

BounceOnBottom:
	ld a, [$FE00 + 4]
	sub a, 16 - 1
	ld c, a
	ld a, [$FE00 + 5]
	sub a, 8
	ld b, a
	call GetTileByPixel
	ld a, [hl]
	call IsWallTile
	jp nz, BounceDone
	call CheckAndHandleBrick
	ld a, -1
	ld [wBallMomentumY], a
BounceDone:
	ld a, [wBricksLeft]
	and a
	jr nz, .notWon
	ld a, STATE_CLEAR
	ld [wState], a
	jp Main
.notWon:

	; First, check if the ball is low enough to bounce off the paddle.
	ld a, [$FE00]
	ld b, a
	ld a, [$FE00 + 4]
	cp a, b
	jp nz, PaddleBounceDone
	; Now let's compare the X positions of the objects to see if they're touching.
	ld a, [$FE00 + 1]
	ld b, a
	ld a, [$FE00 + 5]
	add a, 16
	cp a, b
	jp c, PaddleBounceDone
	sub a, 16 + 8
	cp a, b
	jp nc, PaddleBounceDone

	ld a, -1
	ld [wBallMomentumY], a

PaddleBounceDone:
	; A missed ball costs a life. Never let it wander into offscreen VRAM.
	ld a, [$FE00 + 4]
	cp 152
	jr c, CheckLeft
	ld hl, wLives
	dec [hl]
	jr nz, .newBall
	ld a, STATE_OVER
	ld [wState], a
	jp Main
.newBall:
	xor a
	ld [wState], a
	ld a, -1
	ld [wBallMomentumY], a
	ld a, 1
	ld [wBallMomentumX], a

	; First, check if the left button is pressed.
CheckLeft:
	ld a, [wCurKeys]
	and PAD_LEFT
	jr z, CheckRight
	ld a, [$FE00 + 1]
	cp 16
	jr z, AfterPaddle
	dec a
	ld [$FE00 + 1], a
	jr AfterPaddle
CheckRight:
	ld a, [wCurKeys]
	and PAD_RIGHT
	jr z, AfterPaddle
	ld a, [$FE00 + 1]
	cp 104
	jr z, AfterPaddle
	inc a
	ld [$FE00 + 1], a
AfterPaddle:
	ld a, [wState]
	cp STATE_READY
	jp nz, Main
	; Keep the next ball attached to the paddle until A is pressed.
	ld a, [$FE00 + 1]
	inc a
	ld [$FE00 + 5], a
	ld a, 136
	ld [$FE00 + 4], a
	jp Main

; Labels in the right-hand panel identify score, lives and current state.
UpdateStatus:
	ld a, [wLives]
	add DIGIT_OFFSET
	ld [LIVES_TILE], a
	ld a, [wState]
	ld hl, StatusText
	add a
	add a
	ld c, a
	ld b, 0
	add hl, bc
	ld de, STATUS_TILES
	ld b, 4
.loop:
	ld a, [hli]
	ld [de], a
	inc de
	dec b
	jr nz, .loop
	ret
StatusText:
	db TILE_A, TILE_BANG, $03, $03 ; A! means ready to launch.
	db TILE_P, TILE_L, TILE_A, TILE_Y
	db TILE_O, TILE_V, TILE_E, TILE_R
	db TILE_W, TILE_I, TILE_N, TILE_BANG

; Convert a pixel position to a tilemap address
; hl = $9800 + X + Y * 32
; @param b: X
; @param c: Y
; @return hl: tile address
GetTileByPixel:
	; First, we need to divide by 8 to convert a pixel position to a tile position.
	; After this we want to multiply the Y position by 32.
	; These operations effectively cancel out so we only need to mask the Y value.
	ld a, c
	and a, %11111000
	ld l, a
	ld h, 0
	; Now we have the position * 8 in hl
	add hl, hl ; position * 16
	add hl, hl ; position * 32
	; Just add the X position and offset to the tilemap, and we're done.
	ld a, b
	srl a ; a / 2
	srl a ; a / 4
	srl a ; a / 8
	add a, l
	ld l, a
	adc a, h
	sub a, l
	ld h, a
	ld bc, $9800
	add hl, bc
	ret

; @param a: tile ID
; @return z: set if a is a wall.
IsWallTile:
	cp a, $00
	ret z
	cp a, $01
	ret z
	cp a, $02
	ret z
	cp a, $04
	ret z
	cp a, $05
	ret z
	cp a, $06
	ret z
	cp a, $07
	ret

; ANCHOR: increase-score
; Increase score by 1 and store it as a 1 byte packed BCD number
; changes A and HL
IncreaseScorePackedBCD:
    ld hl, wScore       ; load score address for faster access
    ld a, [hl]          ; load score to accumulator
    add 1
    daa                 ; make sure it's a BCD
    ld [hl], a          ; store score
    call UpdateScoreBoard
    ld hl, wBricksLeft
    dec [hl]
    ret
; ANCHOR_END: increase-score

; ANCHOR: update-score-board
; Read the packed BCD score from wScore and updates the score display
UpdateScoreBoard:
    ld a, [wScore]      ; Get the Packed score
    and %11110000       ; Mask the lower nibble
    swap a              ; Move the upper nibble to the lower nibble (divide by 16)
    add a, DIGIT_OFFSET ; Offset + add to get the digit tile
    ld [SCORE_TENS], a  ; Show the digit on screen

    ld a, [wScore]      ; Get the packed score again
    and %00001111       ; Mask the upper nibble
    add a, DIGIT_OFFSET ; Offset + add to get the digit tile again
    ld [SCORE_ONES], a  ; Show the digit on screen
    ret
; ANCHOR_END: update-score-board

; ANCHOR: check-for-brick
; Checks if a brick was collided with and breaks it if possible.
; @param hl: address of tile.
CheckAndHandleBrick:
	ld a, [hl]
	cp a, BRICK_LEFT
	jr nz, CheckAndHandleBrickRight
	; Break a brick from the left side.
	ld [hl], BLANK_TILE
	inc hl
	ld [hl], BLANK_TILE
	call IncreaseScorePackedBCD
	ret
CheckAndHandleBrickRight:
	cp a, BRICK_RIGHT
	ret nz
	; Break a brick from the right side.
	ld [hl], BLANK_TILE
	dec hl
	ld [hl], BLANK_TILE
	call IncreaseScorePackedBCD
	ret
; ANCHOR_END: check-for-brick

Input:
  ; Poll half the controller
  ld a, JOYP_GET_BUTTONS
  call .onenibble
  ld b, a ; B7-4 = 1; B3-0 = unpressed buttons

  ; Poll the other half
  ld a, JOYP_GET_CTRL_PAD
  call .onenibble
  swap a ; A3-0 = unpressed directions; A7-4 = 1
  xor a, b ; A = pressed buttons + directions
  ld b, a ; B = pressed buttons + directions

  ; And release the controller
  ld a, JOYP_GET_NONE
  ldh [rJOYP], a

  ; Combine with previous wCurKeys to make wNewKeys
  ld a, [wCurKeys]
  xor a, b ; A = keys that changed state
  and a, b ; A = keys that changed to pressed
  ld [wNewKeys], a
  ld a, b
  ld [wCurKeys], a
  ret

.onenibble
  ldh [rJOYP], a ; switch the key matrix
  call .knownret ; burn 10 cycles calling a known ret
  ldh a, [rJOYP] ; ignore value while waiting for the key matrix to settle
  ldh a, [rJOYP]
  ldh a, [rJOYP] ; this read counts
  or a, $F0 ; A7-4 = 1; A3-0 = unpressed keys
.knownret
  ret

; Copy bytes from one area to another.
; @param de: Source
; @param hl: Destination
; @param bc: Length
MemCopy:
	ld a, [de]
	ld [hli], a
	inc de
	dec bc
	ld a, b
	or a, c
	jp nz, MemCopy
	ret

Tiles:
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33322222
	dw `33322222
	dw `33322222
	dw `33322211
	dw `33322211
	dw `33333333
	dw `33333333
	dw `33333333
	dw `22222222
	dw `22222222
	dw `22222222
	dw `11111111
	dw `11111111
	dw `33333333
	dw `33333333
	dw `33333333
	dw `22222333
	dw `22222333
	dw `22222333
	dw `11222333
	dw `11222333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33322211
	dw `33322211
	dw `33322211
	dw `33322211
	dw `33322211
	dw `33322211
	dw `33322211
	dw `33322211
	dw `22222222
	dw `20000000
	dw `20111111
	dw `20111111
	dw `20111111
	dw `20111111
	dw `22222222
	dw `33333333
	dw `22222223
	dw `00000023
	dw `11111123
	dw `11111123
	dw `11111123
	dw `11111123
	dw `22222223
	dw `33333333
	dw `11222333
	dw `11222333
	dw `11222333
	dw `11222333
	dw `11222333
	dw `11222333
	dw `11222333
	dw `11222333
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `11001100
	dw `11111111
	dw `11111111
	dw `21212121
	dw `22222222
	dw `22322232
	dw `23232323
	dw `33333333
	; My custom logo (tail)
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33302333
	dw `33333133
	dw `33300313
	dw `33300303
	dw `33013330
	dw `30333333
	dw `03333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `03333333
	dw `30333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333330
	dw `33333320
	dw `33333013
	dw `33330333
	dw `33100333
	dw `31001333
	dw `20001333
	dw `00000333
	dw `00000033
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33330333
	dw `33300333
	dw `33333333
	dw `33033333
	dw `33133333
	dw `33303333
	dw `33303333
	dw `33303333
	dw `33332333
	dw `33332333
	dw `33333330
	dw `33333300
	dw `33333300
	dw `33333100
	dw `33333000
	dw `33333000
	dw `33333100
	dw `33333300
	dw `00000001
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `10000333
	dw `00000033
	dw `00000003
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `33332333
	dw `33302333
	dw `32003333
	dw `00003333
	dw `00003333
	dw `00013333
	dw `00033333
	dw `00033333
	dw `33333300
	dw `33333310
	dw `33333330
	dw `33333332
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `30000000
	dw `33000000
	dw `33333000
	dw `33333333
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000003
	dw `00000033
	dw `00003333
	dw `02333333
	dw `33333333
	dw `00333333
	dw `03333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333
	dw `33333333

	; digits
        ; 0
        dw `33333333
        dw `33000033
        dw `30033003
        dw `30033003
        dw `30033003
        dw `30033003
        dw `33000033
        dw `33333333
        ; 1
        dw `33333333
        dw `33300333
        dw `33000333
        dw `33300333
        dw `33300333
        dw `33300333
        dw `33000033
        dw `33333333
        ; 2
        dw `33333333
        dw `33000033
        dw `30330003
        dw `33330003
        dw `33000333
        dw `30003333
        dw `30000003
        dw `33333333
        ; 3
        dw `33333333
        dw `30000033
        dw `33330003
        dw `33000033
        dw `33330003
        dw `33330003
        dw `30000033
        dw `33333333
        ; 4
        dw `33333333
        dw `33000033
        dw `30030033
        dw `30330033
        dw `30330033
        dw `30000003
        dw `33330033
        dw `33333333
        ; 5
        dw `33333333
        dw `30000033
        dw `30033333
        dw `30000033
        dw `33330003
        dw `30330003
        dw `33000033
        dw `33333333
        ; 6
        dw `33333333
        dw `33000033
        dw `30033333
        dw `30000033
        dw `30033003
        dw `30033003
        dw `33000033
        dw `33333333
        ; 7
        dw `33333333
        dw `30000003
        dw `33333003
        dw `33330033
        dw `33300333
        dw `33000333
        dw `33000333
        dw `33333333
        ; 8
        dw `33333333
        dw `33000033
        dw `30333003
        dw `33000033
        dw `30333003
        dw `30333003
        dw `33000033
        dw `33333333
        ; 9
        dw `33333333
        dw `33000033
        dw `30330003
        dw `30330003
        dw `33000003
        dw `33330003
        dw `33000033
        dw `33333333

; Second Life status label tiles, added to the upstream graphics.
DEF TILE_A EQU 36
	dw `33333333
	dw `33000333
	dw `30333033
	dw `30333033
	dw `30000033
	dw `30333033
	dw `30333033
	dw `30333033
DEF TILE_P EQU 37
	dw `33333333
	dw `30000333
	dw `30333033
	dw `30333033
	dw `30000333
	dw `30333333
	dw `30333333
	dw `30333333
DEF TILE_L EQU 38
	dw `33333333
	dw `30333333
	dw `30333333
	dw `30333333
	dw `30333333
	dw `30333333
	dw `30333333
	dw `30000033
DEF TILE_Y EQU 39
	dw `33333333
	dw `30333033
	dw `30333033
	dw `33030333
	dw `33303333
	dw `33303333
	dw `33303333
	dw `33303333
DEF TILE_O EQU 40
	dw `33333333
	dw `33000333
	dw `30333033
	dw `30333033
	dw `30333033
	dw `30333033
	dw `30333033
	dw `33000333
DEF TILE_V EQU 41
	dw `33333333
	dw `30333033
	dw `30333033
	dw `30333033
	dw `30333033
	dw `33030333
	dw `33030333
	dw `33303333
DEF TILE_E EQU 42
	dw `33333333
	dw `30000033
	dw `30333333
	dw `30333333
	dw `30000333
	dw `30333333
	dw `30333333
	dw `30000033
DEF TILE_R EQU 43
	dw `33333333
	dw `30000333
	dw `30333033
	dw `30333033
	dw `30000333
	dw `30303333
	dw `30330333
	dw `30333033
DEF TILE_W EQU 44
	dw `33333333
	dw `30333033
	dw `30333033
	dw `30333033
	dw `30303033
	dw `30303033
	dw `30030033
	dw `30333033
DEF TILE_I EQU 45
	dw `33333333
	dw `30000033
	dw `33303333
	dw `33303333
	dw `33303333
	dw `33303333
	dw `33303333
	dw `30000033
DEF TILE_N EQU 46
	dw `33333333
	dw `30333033
	dw `30033033
	dw `30033033
	dw `30303033
	dw `30330033
	dw `30330033
	dw `30333033
DEF TILE_BANG EQU 47
	dw `33333333
	dw `33303333
	dw `33303333
	dw `33303333
	dw `33303333
	dw `33303333
	dw `33333333
	dw `33303333
DEF TILE_S EQU 48
	dw `33333333
	dw `33000033
	dw `30333333
	dw `30333333
	dw `33000333
	dw `33333033
	dw `33333033
	dw `30000333
DEF TILE_C EQU 49
	dw `33333333
	dw `33000033
	dw `30333333
	dw `30333333
	dw `30333333
	dw `30333333
	dw `30333333
	dw `33000033
TilesEnd:

Tilemap:
    db $00, $01, $01, $01, $01, $01, $01, $01, $01, $01, $01, $01, $01, $02, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $08, $07, TILE_S, TILE_C, TILE_O, TILE_R, TILE_E, $03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
    db $04, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $07, $03, $03, $1A, $1A, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $08, $07, TILE_L, TILE_I, TILE_V, TILE_E, TILE_S, $03, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
    db $04, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $05, $06, $05, $06, $05, $06, $05, $06, $05, $06, $08, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $0A, $0B, $0C, $0D, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $0E, $0F, $10, $11, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $12, $13, $14, $15, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $08, $07, $03, $16, $17, $18, $19, $03, 0,0,0,0,0,0,0,0,0,0,0,0
    db $04, $09, $09, $09, $09, $09, $09, $09, $09, $09, $09, $09, $09, $07, $03, $03, $03, $03, $03, $03, 0,0,0,0,0,0,0,0,0,0,0,0
TilemapEnd:

Paddle:
	dw `33333333
	dw `32222223
	dw `33333333
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
	dw `00000000
PaddleEnd:

Ball:
	dw `00330000
	dw `03223000
	dw `32222300
	dw `32222300
	dw `03223000
	dw `00330000
	dw `00000000
	dw `00000000
BallEnd:

SECTION "Counter", WRAM0
wFrameCounter: db

SECTION "Input Variables", WRAM0
wCurKeys: db
wNewKeys: db

SECTION "Ball Data", WRAM0
wBallMomentumX: db
wBallMomentumY: db

; ANCHOR: score-variable
SECTION "Score", WRAM0
wScore: db
; ANCHOR_END: score-variable

SECTION "Second Life State", WRAM0
wState: db
wLives: db
wBricksLeft: db
