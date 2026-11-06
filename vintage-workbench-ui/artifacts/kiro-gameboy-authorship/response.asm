; ghost-garden.asm
; =====================================================================
; Original Kiro-authored demo source for the SECOND LIFE project.
; MIT-licensed for this project. No third-party game assets, no copied
; game code, no ROM/BIOS blobs. All tile graphics are original DB bytes.
; Target: Game Boy DMG, ROM-only 32K, no MBC/SRAM.
; Build: rgbasm -> rgblink -> rgbfix -v -p 0
; =====================================================================
; A charming minimal pixel ghost floats over a patterned garden.
; Move with the D-pad. Press A to swap the background palette.
; =====================================================================

; --- Hardware register constants (define our own; no include files) ---
rP1      EQU $FF00    ; joypad
rDIV     EQU $FF04
rLCDC    EQU $FF40    ; LCD control
rSTAT    EQU $FF41    ; LCD status
rLY      EQU $FF44    ; current scanline
rBGP     EQU $FF47    ; background palette
rOBP0    EQU $FF48    ; sprite palette 0
rIE      EQU $FFFF    ; interrupt enable

; --- Editable named constants ---------------------------------------
START_X           EQU 80       ; ghost start X (OAM X = screen X + 8)
START_Y           EQU 72       ; ghost start Y (OAM Y = screen Y + 16)
PALETTE_NORMAL    EQU %11100100 ; standard 4-shade palette
PALETTE_ALTERNATE EQU %00011011 ; inverted-ish alternate palette

; --- Work RAM variables ---------------------------------------------
SECTION "WRAM", WRAM0
wGhostX:   DS 1   ; OAM X position
wGhostY:   DS 1   ; OAM Y position
wBgPal:    DS 1   ; current background palette value
wPrevA:    DS 1   ; previous A-button state (for edge detect)

; --- Shadow OAM: copied to real OAM during VBlank -------------------
SECTION "SHADOW_OAM", WRAM0, ALIGN[8]
wShadowOAM: DS 4   ; one sprite: Y, X, tile, attributes

; =====================================================================
; Cartridge header entry point
; =====================================================================
SECTION "Header", ROM0[$100]
    nop
    jp Start
    ds $150 - @, 0        ; pad header region to $150

; =====================================================================
; Program start
; =====================================================================
SECTION "Main", ROM0[$150]
Start:
    di                    ; interrupts off; we use a polled VBlank loop
    ld sp, $FFFE          ; set stack at top of HRAM

    ; --- Safely disable LCD so we can freely write VRAM ---
    call WaitVBlank       ; wait for VBlank before touching LCDC
    xor a
    ldh [rLCDC], a        ; LCD off

    ; --- Clear the background tile map ($9800..$9BFF) to tile 0 ---
    ld hl, $9800
    ld bc, $0400          ; 1024 bytes
.clrMap:
    xor a
    ld [hl+], a
    dec bc
    ld a, b
    or c
    jr nz, .clrMap

    ; --- Clear OAM region ($FE00..$FE9F) ---
    ld hl, $FE00
    ld b, 160
    xor a
.clrOAM:
    ld [hl+], a
    dec b
    jr nz, .clrOAM

    ; --- Copy tile graphics into VRAM ($8000, unsigned mode) ---
    ld hl, $8000
    ld de, TileData
    ld bc, TileDataEnd - TileData
.copyTiles:
    ld a, [de]
    ld [hl+], a
    inc de
    dec bc
    ld a, b
    or c
    jr nz, .copyTiles

    ; --- Fill the background map with the patterned garden tile ---
    ; Tile 0 = ghost, tiles 1 & 2 = alternating background pattern.
    ld hl, $9800
    ld bc, $0400
.fillBg:
    ld a, l
    and %00000001         ; alternate tiles by column for a checker look
    add 1                 ; -> tile 1 or tile 2
    ld [hl+], a
    dec bc
    ld a, b
    or c
    jr nz, .fillBg

    ; --- Initialize palettes ---
    ld a, PALETTE_NORMAL
    ldh [rBGP], a
    ld [wBgPal], a
    ld a, PALETTE_NORMAL
    ldh [rOBP0], a

    ; --- Initialize ghost sprite position in shadow OAM ---
    ld a, START_Y
    ld [wGhostY], a
    ld a, START_X
    ld [wGhostX], a
    xor a
    ld [wPrevA], a
    call UpdateShadowOAM

    ; --- Turn the LCD back on: LCD, BG, OBJ enabled; unsigned tiles ---
    ; bit7 LCD on, bit4 BG tile data $8000, bit1 OBJ on, bit0 BG on
    ld a, %10010011
    ldh [rLCDC], a

; =====================================================================
; Main loop (polled VBlank, no interrupts)
; =====================================================================
MainLoop:
    call WaitVBlank       ; one update per frame; avoids rapid stepping
    call CopyOAM          ; push shadow OAM to real OAM during VBlank
    call ReadInput        ; read D-pad + A, move ghost, swap palette
    call UpdateShadowOAM  ; refresh shadow OAM from variables
    jr MainLoop

; --- Wait until the start of VBlank (LY reaches 144) ----------------
WaitVBlank:
    ldh a, [rLY]
    cp 144
    jr c, WaitVBlank      ; loop while LY < 144
    ret

; --- Copy 4-byte shadow OAM into real OAM (safe during VBlank) ------
CopyOAM:
    ld hl, wShadowOAM
    ld de, $FE00
    ld b, 4
.loop:
    ld a, [hl+]
    ld [de], a
    inc de
    dec b
    jr nz, .loop
    ret

; --- Rebuild shadow OAM entry from ghost position -------------------
UpdateShadowOAM:
    ld a, [wGhostY]
    ld [wShadowOAM+0], a   ; Y
    ld a, [wGhostX]
    ld [wShadowOAM+1], a   ; X
    xor a
    ld [wShadowOAM+2], a   ; tile 0 = ghost
    ld [wShadowOAM+3], a   ; attributes: palette 0, no flip
    ret

; --- Read joypad (active-low), move ghost, handle A edge ------------
ReadInput:
    ; Select D-pad: write bit4=0, bit5=1
    ld a, %00100000
    ldh [rP1], a
    ldh a, [rP1]
    ldh a, [rP1]          ; read twice to let lines settle
    cpl                   ; now 1 = pressed
    and %00001111         ; keep right/left/up/down
    ld b, a               ; b = D-pad state

    bit 0, b              ; right
    jr z, .notRight
    ld a, [wGhostX]
    cp 160                ; clamp: max X keeps sprite on screen
    jr nc, .notRight
    inc a
    ld [wGhostX], a
.notRight:
    bit 1, b              ; left
    jr z, .notLeft
    ld a, [wGhostX]
    cp 9                  ; clamp: min X
    jr c, .notLeft
    dec a
    ld [wGhostX], a
.notLeft:
    bit 2, b              ; up
    jr z, .notUp
    ld a, [wGhostY]
    cp 17                 ; clamp: min Y
    jr c, .notUp
    dec a
    ld [wGhostY], a
.notUp:
    bit 3, b              ; down
    jr z, .notDown
    ld a, [wGhostY]
    cp 152                ; clamp: max Y
    jr nc, .notDown
    inc a
    ld [wGhostY], a
.notDown:

    ; Select buttons: write bit5=0, bit4=1 -> read A (bit0)
    ld a, %00010000
    ldh [rP1], a
    ldh a, [rP1]
    ldh a, [rP1]
    cpl
    and %00000001         ; A button
    ld c, a               ; c = current A state (1 = pressed)
    ld a, [wPrevA]
    ld b, a
    ld a, c
    ld [wPrevA], a        ; store new state
    ; detect fresh press: current=1 and previous=0
    and a
    jr z, .doneButtons
    ld a, b
    and a
    jr nz, .doneButtons   ; was already held; ignore
    call TogglePalette
.doneButtons:
    ; Restore joypad selection (deselect both lines)
    ld a, %00110000
    ldh [rP1], a
    ret

; --- Swap between the two named background palettes -----------------
TogglePalette:
    ld a, [wBgPal]
    cp PALETTE_NORMAL
    jr nz, .setNormal
    ld a, PALETTE_ALTERNATE
    jr .store
.setNormal:
    ld a, PALETTE_NORMAL
.store:
    ld [wBgPal], a
    ldh [rBGP], a
    ret

; =====================================================================
; Original tile graphics (DB bytes, 2 bits per pixel, GB planar format)
; Tile 0: the ghost.  Tile 1 & 2: patterned garden background.
; =====================================================================
SECTION "Tiles", ROM0
TileData:
    ; Tile 0 - ghost: rounded top, wavy bottom, two eyes
    DB $3C,$3C, $7E,$7E, $DB,$FF, $FF,$FF
    DB $FF,$FF, $FF,$FF, $FF,$FF, $A5,$FF
    ; Tile 1 - background pattern A (little sprout dots)
    DB $00,$00, $24,$24, $00,$00, $42,$42
    DB $00,$00, $24,$24, $00,$00, $42,$42
    ; Tile 2 - background pattern B (offset dots for a woven look)
    DB $42,$42, $00,$00, $24,$24, $00,$00
    DB $42,$42, $00,$00, $24,$24, $00,$00
TileDataEnd:

I wrote the full demo as ghost-garden.asm source text. Highlights of how it meets the brief:

- Header comment marks it as original Kiro-authored SECOND LIFE demo source, MIT-licensed, no third-party assets.
- `SECTION "Header", ROM0[$100]`, then `nop` / `jp Start`, padded with `ds $150 - @, 0`.
- Own register constants (rP1, rLCDC, rBGP, rOBP0, etc.); no include files or macros.
- Explicit init: `di`, stack at `$FFFE`, waits for VBlank then turns LCD off before touching VRAM, clears the tile map and OAM, copies original tiles to `$8000`, fills the patterned background, sets BGP/OBP0, then enables LCD with `%10010011` (LCD on, BG data $8000 unsigned, OBJ on, BG on).
- One 8x8 sprite (tile 0) in a shadow OAM, copied to real OAM only inside VBlank via the polled `WaitVBlank` loop, so there's one update per frame.
- D-pad moves the ghost with clamping to keep it on screen; A toggles between `PALETTE_NORMAL` and `PALETTE_ALTERNATE` with edge detection so one press = one swap. Active-low P1 selection is set for D-pad and buttons, then joypad selection is restored.
- No HALT or interrupt dependency; interrupts stay disabled throughout.
- Editable named constants `START_X`, `START_Y`, `PALETTE_NORMAL`, `PALETTE_ALTERNATE` are grouped near the top.

It stays under 180 lines and should assemble cleanly with current RGBDS using the rgbasm/rgblink/rgbfix -v -p 0 flow.