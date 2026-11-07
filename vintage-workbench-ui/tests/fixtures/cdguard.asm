; SPDX-License-Identifier: MIT
; Original guest test. DOS must deny a file create on D:, and the emulator must
; reject raw secondary-master ATA writes even when bus-master DMA is triggered.
; Assemble: NASM 2.16.03 -f bin -o cdguard.com cdguard.asm
bits 16
org 100h
start:
 mov dx, name
 xor cx,cx
 mov ah,3ch
 int 21h
 jnc dosfail
 ; Read PCI IDE BAR4 because SeaBIOS may relocate bus-master ports.
 mov dx,0cf8h
 mov eax,8000f020h
 out dx,eax
 mov dx,0cfch
 in eax,dx
 and ax,0fff0h
 add ax,8
 mov [dma],ax
 ; Set a valid physical-region table: a zero-filled 2048-byte buffer.
 xor eax,eax
 mov ax,ds
 shl eax,4
 add eax,buffer
 mov [prd],eax
 xor eax,eax
 mov ax,ds
 shl eax,4
 add eax,prd
 mov dx,[dma]
 add dx,4
 out dx,eax
 mov dx,[dma]
 xor al,al
 out dx,al
 ; Secondary master, one sector, LBA 16 (the primary volume descriptor).
 mov dx,176h
 mov al,0e0h
 out dx,al
 mov dx,172h
 mov al,1
 out dx,al
 inc dx
 mov al,16
 out dx,al
 inc dx
 xor al,al
 out dx,al
 inc dx
 out dx,al
 mov dx,177h
 mov al,0cah
 out dx,al
 in al,dx
 test al,1
 jz atafail
 ; Exercise the actual DMA write entrypoint, not only the command dispatcher.
 mov dx,[dma]
 mov al,1
 out dx,al
 mov dx,[dma]
 add dx,2
 in al,dx
 and al,3
 cmp al,2
 jne dmafail
 mov dx,[dma]
 xor al,al
 out dx,al
 mov dx,passmsg
 jmp print
dosfail:
 mov dx,dosmsg
 jmp print
atafail:
 mov dx,atamsg
 jmp print
dmafail:
 mov dx,dmamsg
print:
 mov ah,9
 int 21h
 mov ax,4c00h
 int 21h
name db 'D:\DENIED.TXT',0
passmsg db 'CDGUARD PASS',13,10,'$'
dosmsg db 'CDGUARD FAIL DOS',13,10,'$'
atamsg db 'CDGUARD FAIL ATA',13,10,'$'
dmamsg db 'CDGUARD FAIL DMA',13,10,'$'
dma dw 0
align 4
prd dd 0
 dw 2048
 dw 8000h
buffer times 2048 db 0
