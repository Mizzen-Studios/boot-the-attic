; SPDX-License-Identifier: MIT
; Original guest diagnostic: issue ATAPI START STOP UNIT / eject on secondary.
; NASM 2.16.03 -f bin -o cdeject.com cdeject.asm
bits 16
org 100h
 mov dx,176h
 mov al,0a0h
 out dx,al
 mov dx,171h
 xor al,al
 out dx,al
 mov dx,174h
 mov al,12
 out dx,al
 inc dx
 xor al,al
 out dx,al
 mov dx,177h
 mov al,0a0h
 out dx,al
 mov cx,65535
wait_drq:
 in al,dx
 test al,8
 jnz packet
 loop wait_drq
 mov dx,failmsg
 jmp done
packet:
 mov dx,170h
 mov si,command
 mov cx,6
 rep outsw
 mov dx,passmsg
done:
 mov ah,9
 int 21h
 mov ax,4c00h
 int 21h
command db 1bh,0,0,0,2,0,0,0,0,0,0,0
passmsg db 'EJECT SENT',13,10,'$'
failmsg db 'EJECT FAILED',13,10,'$'
