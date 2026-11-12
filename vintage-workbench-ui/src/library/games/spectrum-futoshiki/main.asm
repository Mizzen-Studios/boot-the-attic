; ZX FUTOSHIKI - ROM-free Second Life adaptation
; Original game Copyright (c) 2018 Jan Kmet. MIT licence, see LICENSE.txt.
; Upstream jankmet/zx-futoshiki @ cda52ce03b8558605836e3df84b3791339f5c51f
; Original integration code and replacement glyphs Copyright (c) 2026
; Second Life contributors, MIT. No Spectrum firmware or external font bundled.
;
; Fill each row and column with 1,2,3,4. Inequality tips point to smaller numbers.
; QAOP or arrows move. 1-4 enter, 0 clears, SPACE cycles, R restarts.
; Black clue numbers are locked. Green border means the puzzle is solved.
; Try changing SELECTION_INK from 2 (red) to 4 (green), then Build & Run.
SELECTION_INK EQU 2
NUMBER_INK EQU 1
PAPER_ATTR EQU 56
ATTRS_START EQU $5800
LAST_KEY EQU $5B00
box_x EQU $5B01
box_y EQU $5B02
selection_x EQU $5B03
selection_y EQU $5B04
selection_index EQU $5B05
selection_attr EQU $5B06
user_enabled EQU $5B07
user_selection EQU $5B10
previous_key EQU $5B20
game_won EQU $5B21
ORG 40000
  DI
  LD SP,$FF00
restart:
  LD HL,$5B00
  LD DE,$5B01
  LD BC,63
  LD (HL),0
  LDIR
  CALL cls
  CALL draw_grid
  CALL draw_panel
  CALL load_level
  CALL reset_selection_position
  LD A,1
  LD (user_enabled),A
  LD A,PAPER_ATTR+SELECTION_INK
  LD (selection_attr),A
  CALL draw_selection

game_loop:
  CALL read_key
  LD B,A
  LD A,(previous_key)
  CP B
  JP Z,game_loop
  LD A,B
  LD (previous_key),A
  OR A
  JP Z,game_loop
  LD (LAST_KEY),A
  CP 114
  JP Z,restart
  LD A,(game_won)
  OR A
  JP NZ,game_loop
  LD A,(LAST_KEY)
  CALL dispatch_key
  CALL check_level
  JP NZ,game_loop
  LD A,1
  LD (game_won),A
  CALL sound_effect2
  LD HL,panel_label_7
  LD B,15
  LD C,24
  CALL print_panel_text
  LD A,4
  OUT ($FE),A
  JP game_loop

dispatch_key:
  CP 112
  JP Z,move_right
  CP 111
  JP Z,move_left
  CP 113
  JP Z,move_up
  CP 97
  JP Z,move_down
  CP 49
  JP Z,draw_1
  CP 50
  JP Z,draw_2
  CP 51
  JP Z,draw_3
  CP 52
  JP Z,draw_4
  CP 48
  JP Z,draw_empty
  CP 32
  JP Z,switch_number
  RET

; Read the physical Spectrum matrix and Kempston joystick without ROM scanning.
; Only fresh press edges are accepted, including SPACE, so holding does not cycle.
read_key:
  IN A,(31)
  BIT 0,A
  JR NZ,key_right
  BIT 1,A
  JR NZ,key_left
  BIT 2,A
  JR NZ,key_down
  BIT 3,A
  JR NZ,key_up
  BIT 4,A
  JR NZ,key_space
  LD BC,$FBFE
  IN A,(C)
  BIT 0,A
  JR Z,key_up
  BIT 3,A
  JR Z,key_restart
  LD BC,$FDFE
  IN A,(C)
  BIT 0,A
  JR Z,key_down
  LD BC,$DFFE
  IN A,(C)
  BIT 0,A
  JR Z,key_right
  BIT 1,A
  JR Z,key_left
  LD BC,$F7FE
  IN A,(C)
  BIT 0,A
  JR Z,key_one
  BIT 1,A
  JR Z,key_two
  BIT 2,A
  JR Z,key_three
  BIT 3,A
  JR Z,key_four
  LD BC,$EFFE
  IN A,(C)
  BIT 0,A
  JR Z,key_zero
  LD BC,$7FFE
  IN A,(C)
  BIT 0,A
  JR Z,key_space
  XOR A
  RET
key_right: LD A,112
  RET
key_left: LD A,111
  RET
key_down: LD A,97
  RET
key_up: LD A,113
  RET
key_space: LD A,32
  RET
key_restart: LD A,114
  RET
key_one: LD A,49
  RET
key_two: LD A,50
  RET
key_three: LD A,51
  RET
key_four: LD A,52
  RET
key_zero: LD A,48
  RET

; Original ROM-free beeper routines. Initialization is silent.
sound_effect1:
  LD A,(user_enabled)
  OR A
  RET Z
  PUSH BC
  PUSH DE
  LD B,8
sound_pulse:
  LD A,16
  OUT ($FE),A
  LD E,40
sound_on: DEC E
  JR NZ,sound_on
  XOR A
  OUT ($FE),A
  LD E,40
sound_off: DEC E
  JR NZ,sound_off
  DJNZ sound_pulse
  POP DE
  POP BC
  RET
sound_effect2:
  PUSH BC
  LD B,8
sound_win:
  PUSH BC
  CALL sound_effect1
  POP BC
  DJNZ sound_win
  POP BC
  RET

; Adapted upstream drawing, selection, board and solution logic follows.

; Original ROM-free panel lettering and control legend.
print_panel_text:
  LD A,(HL)
  CP 255
  RET Z
  PUSH HL
  PUSH BC
  ADD A,A
  ADD A,A
  ADD A,A
  LD D,0
  LD E,A
  LD HL,panel_font
  ADD HL,DE
  CALL draw_sprite
  POP BC
  POP HL
  INC HL
  INC C
  JP print_panel_text
draw_panel:
  LD HL,panel_label_0
  LD B,0
  LD C,24
  CALL print_panel_text
  LD HL,panel_label_1
  LD B,1
  LD C,24
  CALL print_panel_text
  LD HL,panel_label_2
  LD B,4
  LD C,24
  CALL print_panel_text
  LD HL,panel_label_3
  LD B,6
  LD C,24
  CALL print_panel_text
  LD HL,panel_label_4
  LD B,8
  LD C,24
  CALL print_panel_text
  LD HL,panel_label_5
  LD B,10
  LD C,24
  CALL print_panel_text
  LD HL,panel_label_6
  LD B,12
  LD C,24
  CALL print_panel_text
  RET
panel_label_0: DB 1,2,3,4,255
panel_label_1: DB 5,6,7,8,7,255
panel_label_2: DB 9,10,4,11,255
panel_label_3: DB 12,13,14,255
panel_label_4: DB 5,11,10,15,16,255
panel_label_5: DB 21,0,15,22,16,10,17,255
panel_label_6: DB 17,0,17,16,5,16,3,255
panel_label_7: DB 18,7,19,20,255
panel_font:
  ; Original panel glyph:
  DB 0,0,0,0,0,0,0,0
  ; Original panel glyph: F
  DB 124,64,64,120,64,64,64,0
  ; Original panel glyph: U
  DB 68,68,68,68,68,68,56,0
  ; Original panel glyph: T
  DB 124,16,16,16,16,16,16,0
  ; Original panel glyph: O
  DB 56,68,68,68,68,68,56,0
  ; Original panel glyph: S
  DB 60,64,64,56,4,4,120,0
  ; Original panel glyph: H
  DB 68,68,68,124,68,68,68,0
  ; Original panel glyph: I
  DB 124,16,16,16,16,16,124,0
  ; Original panel glyph: K
  DB 68,72,80,96,80,72,68,0
  ; Original panel glyph: Q
  DB 56,68,68,68,84,72,52,0
  ; Original panel glyph: A
  DB 56,68,68,124,68,68,68,0
  ; Original panel glyph: P
  DB 120,68,68,120,64,64,64,0
  ; Original panel glyph: 1
  DB 16,48,16,16,16,16,56,0
  ; Original panel glyph: -
  DB 0,0,0,124,0,0,0,0
  ; Original panel glyph: 4
  DB 8,24,40,72,124,8,8,0
  ; Original panel glyph: C
  DB 60,64,64,64,64,64,60,0
  ; Original panel glyph: E
  DB 124,64,64,120,64,64,124,0
  ; Original panel glyph: R
  DB 120,68,68,120,80,72,68,0
  ; Original panel glyph: W
  DB 68,68,68,84,84,84,40,0
  ; Original panel glyph: N
  DB 68,100,100,84,76,76,68,0
  ; Original panel glyph: !
  DB 16,16,16,16,16,0,16,0
  ; Original panel glyph: 0
  DB 56,68,76,84,100,68,56,0
  ; Original panel glyph: L
  DB 64,64,64,64,64,64,124,0

reset_selection_position:
  ld a, 0
  ld (selection_x), a
  ld (selection_y), a
  ld (selection_index), a
  ret

draw_arrow_down:
  ld hl, arrow_down
  ld a, (selection_x)
  add a, 1
  ld c, a; set number column as selection_x + 1
  ld a, (selection_y)
  add a, 4
  ld b, a; set number row as selection_y + 4
  call draw_4x4_sprite
  ret

draw_arrow_up:
  ld hl, arrow_up
  ld a, (selection_x)
  add a, 1
  ld c, a; set number column as selection_x + 1
  ld a, (selection_y)
  add a, 4
  ld b, a; set number row as selection_y + 4
  call draw_4x4_sprite
  ret

draw_arrow_right:
  ld hl, arrow_right
  ld a, (selection_x)
  add a, 4
  ld c, a; set number column as selection_x + 4
  ld a, (selection_y)
  add a, 1
  ld b, a; set number row as selection_y + 1
  call draw_4x4_sprite
  ret

draw_arrow_left:
  ld hl, arrow_left
  ld a, (selection_x)
  add a, 4
  ld c, a; set number column as selection_x + 4
  ld a, (selection_y)
  add a, 1
  ld b, a; set number row as selection_y + 1
  call draw_4x4_sprite
  ret

switch_number: ; reads selected numer from user_selection, inreases selection or reset back to 0
  call current_user_selection ; get current user selection

  cp 0
  push af
  call z, draw_1
  pop af
  cp 1
  push af
  call z, draw_2
  pop af
  cp 2
  push af
  call z, draw_3
  pop af
  cp 3
  push af
  call z, draw_4
  pop af
  cp 4
  call z, draw_empty

  ret

draw_empty:
  call check_position
  cp 0
  ret nz
  ; prepare attributes for user (blue ink)
  ; TODO clear sprite

  ld a, (selection_y) ; selection row
  inc a
  ld b, a
  ld a, (selection_x) ; slection column
  inc a
  ld c, a

  call find_attr_row

  ld a, PAPER_ATTR+NUMBER_INK; editable number ink
  ex de, hl
  ld (hl), a
  inc hl
  ld (hl), a; x +1
  ld de, 31
  add hl, de
  ld (hl), a; y +1
  inc hl
  ld (hl), a; x +1; y +1

  ; draw empty number
  ld hl, empty_number
  call draw_number

  ; store 0
  ld b, 0
  call update_selection_number

  ret

draw_1:
  call check_position
  cp a, 0
  ret nz ; return if position isn't free

  ld hl, numbers
  call draw_number

  ; store 1
  ld b, 1
  call update_selection_number

  ret

draw_2:
  call check_position
  cp a, 0
  ret nz ; return if position isn't free

  ld hl, numbers
  ld de, 32
  add hl, de
  call draw_number

  ; store 2
  ld b, 2
  call update_selection_number

  ret

draw_3:
  call check_position
  cp a, 0
  ret nz ; return if position isn't free

  ld hl, numbers
  ld de, 64
  add hl, de
  call draw_number

  ; store 3
  ld b, 3
  call update_selection_number

  ret

draw_4:
  call check_position
  cp a, 0
  ret nz ; return if position isn't free

  ld hl, numbers
  ld de, 96
  add hl, de
  call draw_number

  ; store 4
  ld b, 4
  call update_selection_number

  ret

check_position:
  ld a, (user_enabled)
  cp a, 0
  ret z; return if user not enabled

  ld hl, levels
  ld a, (selection_index)
  ld d, 0
  ld e, a
  add hl, de
  ld a, (hl)
  and 7
  ret

current_user_selection: ; read current selected number and returns in register a
  ld hl, user_selection
  ld a, (selection_index)
  ld d, 0
  ld e, a
  add hl, de
  ld a, (hl)
  ret

update_selection_number: ; write number stored in b into current user_selection
  ; TODO write current number into user_selection array

  ld hl, user_selection
  ld a, (selection_index)
  ld d, 0
  ld e, a
  add hl, de
  ld a, b ; number to write
  ld (hl), a

  ret

draw_number: ; draw number inside selected box,  number sprite in hl
  ld a, (selection_x)
  inc a
  ld c, a; set number column as selection_x + 1
  ld a, (selection_y)
  inc a
  ld b, a; set number row as selection_y + 1

  call draw_4x4_sprite

  call sound_effect1 ; make some noise

  ; reset key
  ld a, 0
  ld (LAST_KEY), a

  ret

move_right:
  ; check right limit (18)
  ld a, (selection_x)
  cp a, 18
  ret z

  call reset_selection; reset selection by setting black ink color for current box

  call move_selection_right; move selection right

  ; draw new seleciton with red ink color
    ld a, PAPER_ATTR+SELECTION_INK
  ld (selection_attr), a
  call draw_selection

  ; reset key
  ld a, 0
  ld (LAST_KEY), a
  ret

move_selection_right:
  ld a, (selection_x)
  add a, 6
  ld (selection_x), a
  ; move selection index +1
  ld a, (selection_index)
  inc a
  ld (selection_index), a
  ret

move_left:
  ; check left limit (0)
  ld a, (selection_x)
  cp a, 0
  ret z

  call reset_selection; reset selection by setting black ink color for current box

  call move_selection_left ; move selection left

  ; draw new selection with red ink color
  ld a, PAPER_ATTR+SELECTION_INK
  ld (selection_attr), a

  call draw_selection

  ; reset key
  ld a, 0
  ld (LAST_KEY), a
  ret

move_selection_left:
  ld a, (selection_x)
  ld b, 6
  sub b
  ld (selection_x), a
  ; move selection index -1
  ld a, (selection_index)
  dec a
  ld (selection_index), a
  ret

move_down:
  ; check bottom limit (18)
  ld a, (selection_y)
  cp a, 18
  ret z

  call reset_selection; reset selection by setting black ink color for current box

  call move_selection_down ; move selection down

  ; draw new seleciton with red ink color
    ld a, PAPER_ATTR+SELECTION_INK
  ld (selection_attr), a
  call draw_selection

  ; reset key
  ld a, 0
  ld (LAST_KEY), a
  ret

move_selection_down:
  ld a, (selection_y)
  add a, 6
  ld (selection_y), a
  ; move selection index +4
  ld a, (selection_index)
  add a, 4
  ld (selection_index), a
  ret

move_up:
  ; check upper limit (0)
  ld a, (selection_y)
  cp a, 0
  ret z

  call reset_selection; reset selection by setting black ink color for current box

  call move_selection_up ; move selection up

  ; draw new seleciton with red ink color
  ld a, PAPER_ATTR+SELECTION_INK
  ld (selection_attr), a

  call draw_selection

  ; reset key
  ld a, 0
  ld (LAST_KEY), a
  ret

move_selection_up:
  ld a, (selection_y)
  ld b, 6
  sub b
  ld (selection_y), a
  ; move selection index -4
  ld a, (selection_index)
  ld b, 4
  sub b
  ld (selection_index), a
  ret

reset_selection:
  ld a, PAPER_ATTR
  ld (selection_attr), a
  call draw_selection
  ret

draw_selection:  ;draw selection row: selection_y,  column: selection_x

  ld a, (selection_y) ; selection row
  ld b, a
  ld a, (selection_x) ; slection column
  ld c, a

  call find_attr_row

  ex de, hl

  ; top selection
  call h_selection

  ld de, 32 - 4
  add hl, de

  ; middle selection
  call v_selection

  ; bottom selection
  call h_selection

  ret

v_selection:
  ld a, (selection_attr)
  ld b, 2
v_selection_loop:
  ld (hl), a
  ld de, 3
  add hl, de
  ld (hl), a
  ld de, 32 - 3
  add hl, de
  djnz v_selection_loop

  ret

h_selection:
  ld a, (selection_attr)
  ld b, 4
h_selection_loop:
  ld (hl), a
  inc l
  djnz h_selection_loop
  ret

draw_grid:
  ld b, 4
grid_loop:
  push bc

  ld a, 0
  ld (box_x), a
  ld b, 4
row_loop:
  push bc
  ld a, (box_y)
  ld b, a
  ld a, (box_x)
  ld c, a
  call draw_box

  ld a, (box_x) ; inc x + 6
  add a, 6
  ld (box_x), a

  pop bc
  djnz row_loop

  ld a, (box_y); inc y + 6
  add a, 6
  ld (box_y), a

  pop bc

  djnz grid_loop

  ret

cls:
  xor a
  out ($FE),a
  ld hl,$4000
  ld de,$4001
  ld bc,6143
  ld (hl),a
  ldir
  ld hl,$5800
  ld de,$5801
  ld bc,767
  ld (hl),PAPER_ATTR
  ldir
  ret

draw_box: ; draw box in position:  column: c,  row: b
  call find_video_row
  push bc
  ex de, hl
  ld a, l
  call h_border
  ld l, a
  inc h
  ld b, 7
border_top_loop2:
  ld (hl), 128
  ld a, l
  inc l
  inc l
  inc l
  ld (hl), 1
  ld l, a
  inc h
  djnz border_top_loop2

  ; middle part
  pop bc; middle 1
  inc b
  call find_video_row
  push bc
  ld b, 8
  ex de, hl
  call v_border

  pop bc; middle 2
  inc b
  call find_video_row
  push bc
  ld b, 8
  ex de, hl
  call v_border

  ; bottom part
  pop bc
  inc b
  call find_video_row
  ld b, 7
  ex de, hl
  call v_border
  ; bottom border line
  call h_border

  ret

v_border: ; vertical border length is stored in b register
v_loop:
  ld (hl), 128 ; left border
  ld a, l
  inc l
  inc l
  inc l
  ld (hl), 1 ; right border
  ld l, a
  inc h
  djnz v_loop
  ret

h_border:
  ld b, 4
h_loop:
  ld (hl), 255
  inc hl
  djnz h_loop
  ret

draw_4x4_sprite: ; Display 4x4 sprites starting at (b, c) b = row  c = column in this order: top left, bottom left, top right, bottom right, sprite source starteng at hl
  push bc
  call draw_sprite
  pop bc
  inc b
  push bc
  call draw_sprite
  pop bc
  dec b
  inc c
  push bc
  call draw_sprite
  pop bc
  inc b
  call draw_sprite

  ret

draw_sprite: ; Display character/sprite hl at (b, c) b = row  c = column
  call find_video_row; find screen address for char
  ld b, 8 ; number of pixel high
char_loop:
  ld a, (hl) ; source graphics
  ex de, hl  ; switch de <-> hl
  ld (hl), a ; transfer to screen
  ex de, hl  ; switch back
  inc hl     ; next piece of data
  inc d      ; next pixel line
  djnz char_loop
  ret

find_video_row: ; find video memory adress for cell at:  b = row  c = column and store result in de
  ld a, b
  and 24; current row segment (0,1,2)
  or 64 ; 01000000 spectrum video memory start
  ld d, a; high byte is ready
  ld a, b
  and 7;  which row within segment?
  rrca ; rotate to positions 6,7,8  (multiply by 32)
  rrca
  rrca
  add a, c; add column number
  ld e, a; low byte is ready
  ret

find_attr_row: ; find video attributes memory address for cell at: b = row c = column and store result in de
  ld a, b; load row into a
  and 24; current row segment
  rra ; rotate segment number to position 0,1
  rra ;
  rra ;
  or 88; 01011000
  ld d, a; high byte is ready
  ld a, b; load row again
  and 7;  which row within segment?
  rrca ; rotate to positions 6,7,8  (multiply by 32)
  rrca
  rrca
  add a, c; add column number
  ld e, a; low byte is ready
  ret

empty_number:
  DB 000,000,000,000,000,000,000,000
  DB 000,000,000,000,000,000,000,000
  DB 000,000,000,000,000,000,000,000
  DB 000,000,000,000,000,000,000,000

arrow_right:
  DB 000,004,002,001,000,000,000,000
  DB 000,000,000,000,000,001,002,004
  DB 000,000,000,000,128,064,032,016
  DB 008,016,032,064,128,000,000,000

arrow_left:
  DB 000,000,000,000,000,001,002,004
  DB 008,004,002,001,000,000,000,000
  DB 000,016,032,064,128,000,000,000
  DB 000,000,000,000,128,064,032,016

arrow_down:
  DB 000,000,000,000,064,032,016,008
  DB 004,002,001,000,000,000,000,000
  DB 000,000,000,000,001,002,004,008
  DB 016,032,064,128,000,000,000,000

arrow_up:
  DB 000,000,000,000,001,002,004,008
  DB 016,032,064,128,000,000,000,000
  DB 000,000,000,000,000,128,064,032
  DB 016,008,004,002,000,000,000,000

load_level:
  call reset_selection_position
  ld hl, levels ; load level 1
  ld b, 4 ; for rows
load_rows_loop:
  push bc

  ; reset x selection
  ld a, 0
  ld (selection_x), a

  ld b, 4 ; for columns
load_cols_loop:
  push bc

  push hl
  call load_box
  pop hl
  inc hl

  call move_selection_right

  pop bc
  djnz load_cols_loop

  call move_selection_down

  ; fix selection_index
  ld a, (selection_index)
  sub a, 4
  ld (selection_index), a

  pop bc
  djnz load_rows_loop

  ret

load_box: ; load and display box information stored in adress hl
  ld a, (hl)
  push af
  and 7; take number information

  cp 0
  push af
  call z, draw_empty
  pop af
  cp 1
  push af
  call z, draw_1
  pop af
  cp 2
  push af
  call z, draw_2
  pop af
  cp 3
  push af
  call z, draw_3
  pop af
  cp 4
  call z, draw_4

  pop af  ; load info byte again

  ; arrows
  bit 4, a ; compare right arrow bit
  push af
  call nz, draw_arrow_right
  pop af
  bit 5, a; compare left arrow bit
  push af
  call nz, draw_arrow_left
  pop af
  bit 6, a; compare down arrow bit
  push af
  call nz, draw_arrow_down
  pop af
  bit 7, a; compare up arrow bit
  call nz, draw_arrow_up

  ret

check_level: ; check if user selection array matched solved level

  ld b, 16; check all 16 numbers
  ld de, 0; array index
check_loop:
  ld hl, levels_solutions
  add hl, de
  ld a, (hl)
  ld hl, user_selection
  add hl, de
  ld c, (hl)
  cp c
  ret nz

  inc de

  djnz check_loop

  ret

levels:
  ; level 1
  DB 64, 0, 0, 64, 0, 0, 0, 0, 19, 0, 32, 0, 0, 0, 32, 0

levels_solutions:
  ; level 1 solution
  DB 4, 1, 3, 2,  2, 3, 4, 1,  3, 2, 1, 4,  1, 4, 2, 3

numbers:
  ; Original seven-segment digit 1, generated for this adaptation.
  DB 0,0,0,0,0,0,0,0
  DB 0,0,0,0,0,0,0,0
  DB 0,0,24,24,24,24,24,24
  DB 24,24,24,24,24,24,0,0
  ; Original seven-segment digit 2, generated for this adaptation.
  DB 0,15,15,0,0,0,0,15
  DB 31,24,24,24,24,31,15,0
  DB 0,240,248,24,24,24,24,248
  DB 240,0,0,0,0,240,240,0
  ; Original seven-segment digit 3, generated for this adaptation.
  DB 0,15,15,0,0,0,0,15
  DB 15,0,0,0,0,15,15,0
  DB 0,240,248,24,24,24,24,248
  DB 248,24,24,24,24,248,240,0
  ; Original seven-segment digit 4, generated for this adaptation.
  DB 0,0,24,24,24,24,24,31
  DB 15,0,0,0,0,0,0,0
  DB 0,0,24,24,24,24,24,248
  DB 248,24,24,24,24,24,0,0
