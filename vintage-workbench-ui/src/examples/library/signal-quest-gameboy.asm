; SECOND LIFE WORLD FOUNDRY - original assistant-authored generator.
; Original World Foundry seed 16x12 map and 8x8 player. No Kiro execution or template attribution.
; D-pad: one tile per press. A (keyboard Z): restart.
; Four-index 8x8 player with transparent index 0; native Game Boy palette.
; Collect every signal, then enter the exit. Walls and locked exit block movement.
; Victory changes the native screen. No save/audio/scrolling.
; All graphics and program code are original, MIT licensed.
; Editable self-contained RGBDS SM83 assembly follows.

DEF START EQU 33
DEF SIGNALS EQU 3
DEF EXIT_POS EQU 174
SECTION "State", WRAM0[$C000]
wPosition: DS 1
wPrevious: DS 1
wButtons: DS 1
wRemaining: DS 1
wWon: DS 1
wCandidate: DS 1
SECTION "World RAM", WRAM0[$C100]
wWorld: DS 192
SECTION "Header", ROM0[$100]
    nop
    jp Start
    ds $150 - @, 0
SECTION "Main", ROM0[$150]
Start:
    di
    ld sp, $FFFE
    xor a
    ld [wButtons], a
    call WaitVBlank
    xor a
    ldh [$FF40], a
ResetWorld:
    xor a
    ld [wWon], a
    ld [wPrevious], a
    ld a, SIGNALS
    ld [wRemaining], a
    ld a, START
    ld [wPosition], a
    ld hl, WorldData
    ld de, wWorld
    ld b, 192
.copyWorld:
    ld a, [hl+]
    ld [de], a
    inc de
    dec b
    jr nz, .copyWorld
    ld hl, $9800
    ld bc, $0400
.clearMap:
    xor a
    ld [hl+], a
    dec bc
    ld a, b
    or c
    jr nz, .clearMap
    ld hl, $FE00
    ld b, 160
    xor a
.clearOAM:
    ld [hl+], a
    dec b
    jr nz, .clearOAM
    ld hl, TileData
    ld de, $8000
    ld b, 96
.copyTiles:
    ld a, [hl+]
    ld [de], a
    inc de
    dec b
    jr nz, .copyTiles
    ld de, wWorld
    ld hl, $9862
    ld c, 12
.mapRow:
    ld b, 16
.mapColumn:
    ld a, [de]
    ld [hl+], a
    inc de
    dec b
    jr nz, .mapColumn
    ld a, l
    add 16
    ld l, a
    jr nc, .noCarry
    inc h
.noCarry:
    dec c
    jr nz, .mapRow
    ld a, $E4
    ldh [$FF47], a
    ldh [$FF48], a
    call DrawPlayer
    ld a, $93
    ldh [$FF40], a
MainLoop:
    call WaitVBlank
    call ReadInput
    call DrawPlayer
    jr MainLoop
WaitVBlank:
    ldh a, [$FF40]
    bit 7, a
    ret z
.visible:
    ldh a, [$FF44]
    cp 144
    jr nc, .visible
.blank:
    ldh a, [$FF44]
    cp 144
    jr c, .blank
    ret
DrawPlayer:
    ld a, [wPosition]
    and $F0
    srl a
    add 40
    ld [$FE00], a
    ld a, [wPosition]
    and 15
    add a
    add a
    add a
    add 24
    ld [$FE01], a
    ld a, 5
    ld [$FE02], a
    ret
ReadInput:
    ld a, $10
    ldh [$FF00], a
    ldh a, [$FF00]
    ldh a, [$FF00]
    cpl
    and 1
    ld b, a
    ld a, [wButtons]
    ld c, a
    ld a, b
    ld [wButtons], a
    and a
    jr z, .directions
    ld a, c
    and a
    jr nz, .directions
    xor a
    ldh [$FF40], a
    ; ResetWorld returns to MainLoop, so discard ReadInput return address.
    pop hl
    jp ResetWorld
.directions:
    ld a, $20
    ldh [$FF00], a
    ldh a, [$FF00]
    ldh a, [$FF00]
    cpl
    and 15
    ld b, a
    ld a, [wPrevious]
    cpl
    and b
    ld c, a
    ld a, b
    ld [wPrevious], a
    ld a, $30
    ldh [$FF00], a
    ld a, [wWon]
    and a
    ret nz
    ld a, [wPosition]
    ld b, a
    bit 0, c
    jr z, .left
    and 15
    cp 15
    ret z
    ld a, b
    inc a
    jr TryMove
.left:
    bit 1, c
    jr z, .up
    and 15
    ret z
    ld a, b
    dec a
    jr TryMove
.up:
    bit 2, c
    jr z, .down
    cp 16
    ret c
    sub 16
    jr TryMove
.down:
    bit 3, c
    ret z
    cp 176
    ret nc
    add 16
TryMove:
    ld [wCandidate], a
    ld l, a
    ld h, HIGH(wWorld)
    ld a, [hl]
    cp 1
    ret z
    cp 3
    jr nz, .pickup
    ld a, [wRemaining]
    and a
    ret nz
    ld a, 1
    ld [wWon], a
    ld a, $1B
    ldh [$FF47], a
    jr .move
.pickup:
    cp 2
    jr nz, .move
    xor a
    ld [hl], a
    ld a, [wCandidate]
    call MapAddress
    xor a
    ld [hl], a
    ld hl, wRemaining
    dec [hl]
    jr nz, .move
    ld a, EXIT_POS
    call MapAddress
    ld a, 4
    ld [hl], a
.move:
    ld a, [wCandidate]
    ld [wPosition], a
    ret
; A = world index; HL = background address. Preserves world state.
MapAddress:
    ld b, a
    and $F0
    ld l, a
    ld h, 0
    add hl, hl
    ld de, $9862
    add hl, de
    ld a, b
    and 15
    ld e, a
    ld d, 0
    add hl, de
    ret
WorldData:
    DB $01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01
    DB $01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$01
    DB $01,$00,$00,$00,$00,$02,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
    DB $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
    DB $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
    DB $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
    DB $01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$01
    DB $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
    DB $01,$00,$00,$00,$00,$00,$00,$01,$00,$00,$00,$00,$00,$00,$00,$01
    DB $01,$00,$00,$02,$00,$00,$00,$01,$00,$00,$00,$00,$00,$02,$00,$01
    DB $01,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$03,$01
    DB $01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01,$01
TileData:
    DB $00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00,$00
    DB $00,$FF,$6E,$91,$00,$FF,$76,$89,$00,$FF,$6E,$91,$00,$FF,$FF,$FF
    DB $00,$00,$10,$00,$28,$10,$54,$38,$28,$10,$10,$00,$00,$00,$00,$00
    DB $7E,$7E,$42,$7E,$5A,$7E,$7E,$7E,$7E,$42,$7E,$5A,$7E,$7E,$00,$00
    DB $7E,$7E,$42,$42,$42,$42,$42,$42,$42,$42,$42,$42,$66,$66,$00,$00
    DB $10,$00,$18,$48,$1C,$2C,$FF,$1E,$34,$78,$30,$68,$30,$20,$00,$01
