; Move the @ with the Left and Right arrow keys and stop at a wall (NASM, 16-bit .COM).
; The @ lives in text row 10 and starts at column 20. Right arrow moves it one column right
; and Left arrow moves it one column left, but the @ may never go past column WALL_X.
; The green wall is drawn in the column just after that limit, so it moves with WALL_X.
; Edit the WALL_X number to move the limit, then Build & run and press Right many times.
; Everything else stays the same: the @ is yellow on red, the wall is white on green.
bits 16
cpu 8086
org 0x100

WALL_X equ 48
START_X equ 20
ROW_Y   equ 10
PLAYER_ATTR equ 0x4E            ; red background (4), yellow foreground (14)
WALL_ATTR   equ 0x2F            ; green background (2), white foreground (15)
BLANK_ATTR  equ 0x07            ; black background, light grey foreground

start:
    push cs
    pop ds
    mov ax, 3                   ; 80x25 colour text mode, clears the screen
    int 0x10
    mov ah, 1                   ; hide the blinking text cursor so it never overlays the @
    mov cx, 0x2000              ; CH bit 5 set = cursor off, CL = 0
    int 0x10
    mov dl, WALL_X+1            ; the wall: three cells tall, one column past the limit
    mov al, '#'
    mov bl, WALL_ATTR
    mov dh, ROW_Y-1
    call put
    mov dh, ROW_Y
    call put
    mov dh, ROW_Y+1
    call put
    mov byte [column], START_X
    mov bl, PLAYER_ATTR
    mov al, '@'
    call draw
    mov ah, 2                   ; park the cursor below the picture for the caption
    xor bh, bh
    mov dh, 14
    xor dl, dl
    int 0x10
    mov dx, caption
    mov ah, 9
    int 0x21

read_key:
    xor ah, ah                  ; BIOS keyboard read: AH = scan code
    int 0x16
    cmp ah, 0x4D                ; Right arrow
    je go_right
    cmp ah, 0x4B                ; Left arrow
    je go_left
    jmp read_key

go_right:
    cmp byte [column], WALL_X   ; already at the limit: ignore the key
    jae read_key
    call erase
    inc byte [column]
    jmp show

go_left:
    cmp byte [column], 0        ; already at the left edge: ignore the key
    je read_key
    call erase
    dec byte [column]

show:
    mov bl, PLAYER_ATTR
    mov al, '@'
    call draw
    jmp read_key

erase:
    mov bl, BLANK_ATTR
    mov al, ' '
    ; fall through

; AL = character, BL = attribute. Draws at ROW_Y and the current column.
draw:
    mov dh, ROW_Y
    mov dl, [column]
    ; fall through

; DH = row, DL = column, AL = character, BL = colour attribute.
put:
    push ax
    push bx
    mov ah, 2
    xor bh, bh
    int 0x10
    pop bx
    pop ax
    xor bh, bh
    mov ah, 9
    mov cx, 1
    int 0x10
    ret

column: db 0
caption: db "Left/Right move the @. It cannot pass the wall.$"
