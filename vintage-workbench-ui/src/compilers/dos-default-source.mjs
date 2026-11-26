export const DEFAULT_DOS_ASM = `; Genuine NASM syntax, compiled entirely in this browser.
; Edit the banner, Build & run, then type into the live DOS machine.
bits 16
cpu 8086
org 0x100

start:
    push cs
    pop ds
    mov ax, 3
    int 0x10
    mov dx, banner
    mov ah, 9
    int 0x21
again:
    mov ah, 1
    int 0x21
    mov bl, al
    mov dx, result
    mov ah, 9
    int 0x21
    mov al, bl
    mov cl, 4
    shr al, cl
    call nibble
    mov al, bl
    call nibble
    mov dx, newline
    mov ah, 9
    int 0x21
    jmp again
nibble:
    and al, 15
    cmp al, 9
    jbe digit
    add al, 7
digit:
    add al, '0'
    mov dl, al
    mov ah, 2
    int 0x21
    ret
banner:
    db "SECOND LIFE / BROWSER-BUILT DOS",13,10
    db "Full NASM compiler. Real v86 CPU. Your source.",13,10
    db "Type a key to calculate its ASCII code.",13,10,13,10,"> $"
result: db "  ASCII = 0x$"
newline: db 13,10,"> $"
`;
