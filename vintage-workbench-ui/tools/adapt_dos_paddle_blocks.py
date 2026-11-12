from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parent.parent
game=root/'src/games/dos-paddle-blocks'
s=(game/'upstream/pong.asm').read_text()
lic=(game/'upstream/LICENSE').read_text()
def replace(a,b,n=1):
 global s
 assert s.count(a)==n,(a[:80],s.count(a),n)
 s=s.replace(a,b)
header='''; PADDLE BLOCKS - Second Life adaptation of mhbemani/pong-8086-asm
; Upstream b94679b1b85ee2f55b97e21485456e11bfbc24d5
; Original game, collision code and digit art: Mohamad Hosein Bemani.
; Changes: 8086-safe register saves, BIOS tick pacing, launch/replay states,
; explicit segment initialization, visible control legend and safe video page.
; AI-assisted Second Life changes: same MIT terms, to the extent rights exist.
; https://github.com/mhbemani/pong-8086-asm
;
'''+''.join('; '+line+'\n' for line in lic.splitlines())+'''
bits 16
cpu 8086
; Save only the seven general registers used here; SP is not changed by callers.
%macro save_all 0
 push ax
 push cx
 push dx
 push bx
 push bp
 push si
 push di
%endmacro
%macro restore_all 0
 pop di
 pop si
 pop bp
 pop bx
 pop dx
 pop cx
 pop ax
%endmacro

'''
s=header+s
s=s.replace('pusha','save_all').replace('popa','restore_all')
replace('    border_color equ 0x03 ', '    border_color equ 0x03 ; TRY: change 0x03 to 0x0D')
replace('    last_tick dw 0             ', '''    last_tick dw 0
    frame_tick dw 0
    game_state db 0 ; 0 ready, 1 playing, 2 missed, 3 won
    ready_message db 'PADDLE BLOCKS  SPACE:launch  R:restart',0
    play_message db 'ARROWS:move  R:restart  ESC:quit      ',0
    lost_message db 'BALL MISSED!  R:restart  ESC:quit    ',0
    won_message db 'YOU WON!  R:restart  ESC:quit        ',0''')
replace('main:\n    mov ax, 0x13', '''main:
    push cs
    pop ds
    push cs
    pop es
    cld
restart_game:
    mov word [paddle_x],130
    mov word [ball_x],160
    mov word [ball_y],100
    mov word [ball_dx],1
    mov word [ball_dy],1
    mov word [score],0
    mov byte [ball_color],0x0F
    mov byte [ball_color_index],0
    mov byte [hits_since_last_block],0
    mov byte [hits_needed_for_block],3
    mov byte [game_state],0
    mov ax, 0x13''')
replace('    call draw_score\n\ngame_loop:', '    call draw_score\n    call draw_status\n\ngame_loop:')
replace('    cmp ah, 0x4B        ; Left arrow', '''    cmp al, 'r'
    je restart_game
    cmp al, 'R'
    je restart_game
    cmp al, ' '
    jne .not_launch
    cmp byte [game_state],0
    jne no_key_press
    mov byte [game_state],1
    xor ah,ah
    int 1Ah
    mov [frame_tick],dx
    call draw_status
    jmp no_key_press
.not_launch:
    cmp ah, 0x4B        ; Left arrow''')
replace('no_key_press:\n    call update_ball', '''no_key_press:
    cmp byte [game_state],1
    jne game_loop
    ; One physics step per BIOS tick (~18.2 Hz), independent of host CPU speed.
    xor ah,ah
    int 1Ah
    cmp dx,[frame_tick]
    je game_loop
    mov [frame_tick],dx
    call update_ball''')
replace('    call delay\n','')
replace('    jge exit_game\n\n    ret','''    jl .alive
    mov byte [game_state],2
    call draw_status
.alive:
    ret''')
replace('    add si, ax\n    mov al, [si]', '    xor ah,ah\n    add si, ax\n    mov al, [si]')
replace('    je game_won','''    jne .not_won
    mov byte [game_state],3
    call draw_status
.not_won:''')
replace('    mov ah, 0x0C\n    int 0x10\n    pop dx', '    xor bh,bh\n    mov ah, 0x0C\n    int 0x10\n    pop dx')
a=s.index('delay:\n'); b=s.index('draw_score:\n',a); s=s[:a]+s[b:]
a=s.index('game_won:\n'); b=s.index('init_blocks:\n',a)
s=s[:a]+'''draw_status:
    save_all
    mov si,ready_message
    cmp byte [game_state],0
    je .print
    mov si,play_message
    cmp byte [game_state],1
    je .print
    mov si,lost_message
    cmp byte [game_state],2
    je .print
    mov si,won_message
.print:
    mov ah,2
    xor bh,bh
    xor dx,dx
    int 10h
.next:
    lodsb
    test al,al
    jz .done
    mov ah,0Eh
    mov bx,000Fh
    int 10h
    jmp .next
.done:
    restore_all
    ret

'''+s[b:]
replace('    imul ax, 5           ', '''    push bx
    mov bx,ax
    shl ax,1
    shl ax,1
    add ax,bx
    pop bx''')
# All direct BIOS pixel calls require page zero; protect BX where it is live.
replace('    mov ah, 0Ch\n    int 10h','    xor bh,bh\n    mov ah, 0Ch\n    int 10h')
replace('    mov ah, 0x0C\n    int 0x10                ; Draw pixel','    xor bh,bh\n    mov ah, 0x0C\n    int 0x10                ; Draw pixel')
replace('    jnz near .block_loop','    jz .blocks_done\n    jmp .block_loop\n.blocks_done:')
s='\n'.join(line.rstrip() for line in s.splitlines())+'\n'
assert s.isascii() and len(s.encode())<=32768
(game/'main.asm').write_text(s)
(game/'LICENSE.txt').write_text(lic)
print(len(s),hashlib.sha256(s.encode()).hexdigest())
