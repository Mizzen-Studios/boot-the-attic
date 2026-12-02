; Change a text colour with real BIOS attributes (NASM, 16-bit .COM).
; BIOS text mode 3 has 16 colours, numbered 0-15. Each character cell has one attribute
; byte: background * 16 + foreground. With VGA default attributes, bits 0-3 pick one of
; 16 foreground colours, bits 4-6 pick one of 8 background colours (0-7) and bit 7 is
; blink. Blue is background index 1, so the attribute is 0x1E (blink off); changing
; FG_COLOUR from 14 to 12 gives 0x1C. Edit FG_COLOUR, then Build & run.
; The background, the @ glyph, its place and the ^ marker never change, so you can compare.
bits 16
cpu 8086
org 0x100

FG_COLOUR equ 14
BG_COLOUR equ 1
GLYPH_X equ 36
GLYPH_Y equ 10
MARK_X  equ 36
MARK_Y  equ 11
MARK_FG equ 14

start:
    push cs
    pop ds
    mov ax, 3
    int 0x10
    mov dh, MARK_Y
    mov dl, MARK_X
    mov al, '^'
    mov bl, BG_COLOUR*16+MARK_FG
    call put
    mov dh, GLYPH_Y
    mov dl, GLYPH_X
    mov al, '@'
    mov bl, BG_COLOUR*16+FG_COLOUR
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

caption: db "Compare the @ with the ^ marker.",13,10
    db "Edit FG_COLOUR and rebuild to recolour the @.$"
