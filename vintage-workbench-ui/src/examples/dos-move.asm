; Move a character with real BIOS text coordinates (NASM, 16-bit .COM).
; BIOS text mode 3 is 80 columns (0-79) by 25 rows (0-24).
; Column 0 is the left edge and row 0 is the top. Each step is one character cell.
; Edit START_X, then Build & run. The ^ marker never moves, so you can compare.
bits 16
cpu 8086
org 0x100

START_X equ 20
START_Y equ 10
MARK_X  equ 20
MARK_Y  equ 11

start:
    push cs
    pop ds
    mov ax, 3
    int 0x10
    mov dh, MARK_Y
    mov dl, MARK_X
    mov al, '^'
    mov bl, 0x0b
    call put
    mov dh, START_Y
    mov dl, START_X
    mov al, '@'
    mov bl, 0x4e
    call put
    mov ah, 2
    xor bh, bh
    mov dh, 14
    xor dl, dl
    int 0x10
    mov dx, caption
    mov ah, 9
    int 0x21
wait_key:
    mov ah, 8
    int 0x21
    jmp wait_key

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

caption: db "Compare the yellow @ with the ^ marker.",13,10
    db "Edit START_X and rebuild to move the @.$"
