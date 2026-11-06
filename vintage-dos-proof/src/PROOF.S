/* Genuine 8086 real-mode DOS .COM program. GNU assembler AT&T syntax.
 * Build with the supplied build.sh. No runtime libraries or copied ROMs.
 */
.code16
.arch i8086
.section .text
.global _start
_start:
    push %cs
    pop %ds

    mov $banner, %dx
    mov $0x09, %ah
    int $0x21

    /* DOS reads and echoes one real input character. */
    mov $0x01, %ah
    int $0x21
    mov %al, %bl

    mov $result, %dx
    mov $0x09, %ah
    int $0x21

    /* Calculate the two hexadecimal digits at runtime. */
    mov %bl, %al
    mov $4, %cl
    shr %cl, %al
    call print_nibble
    mov %bl, %al
    call print_nibble

    mov $finish, %dx
    mov $0x09, %ah
    int $0x21

    mov $0x4c00, %ax
    int $0x21

print_nibble:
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

code_end:
banner:
    .ascii "\r\nREAL 16-BIT DOS BUILD\r\n"
    .ascii "Source -> assembler -> PROOF.COM -> DOS\r\n"
    .ascii "Type one printable character: $"
result:
    .ascii "\r\nThe CPU calculated its ASCII code: 0x$"
finish:
    .ascii "\r\nThis output comes from DOS INT 21h.\r\n$"
