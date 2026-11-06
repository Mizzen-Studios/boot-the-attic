/* Original Second Life diagnostic: real 8086/DOS .COM, no proprietary ROM.
 * Assemble with GNU binutils using build.sh. Prints each input byte in hex.
 */
.code16
.arch i8086
.section .text
.global _start
_start:
    push %cs
    pop %ds
    mov $0x0003, %ax
    int $0x10
    mov $banner, %dx
    mov $0x09, %ah
    int $0x21
again:
    mov $0x01, %ah
    int $0x21
    mov %al, %bl
    mov $result, %dx
    mov $0x09, %ah
    int $0x21
    mov %bl, %al
    mov $4, %cl
    shr %cl, %al
    call nibble
    mov %bl, %al
    call nibble
    mov $newline, %dx
    mov $0x09, %ah
    int $0x21
    jmp again
nibble:
    and $0x0f, %al
    cmp $9, %al
    jbe digit
    add $7, %al
digit:
    add $'0', %al
    mov %al, %dl
    mov $0x02, %ah
    int $0x21
    ret
banner:
    .ascii "SECOND LIFE / BROWSER DOS\r\n"
    .ascii "Genuine 8086 .COM running in v86 + FreeDOS WebAssembly\r\n"
    .ascii "The emulated CPU calculates each key's ASCII code.\r\n"
    .ascii "Use Focus keyboard, or the touch keyboard below.\r\n\r\n> $"
result:
    .ascii "  ASCII = 0x$"
newline:
    .ascii "\r\n> $"
