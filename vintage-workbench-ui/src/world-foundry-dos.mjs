// Original World Foundry DOS game. BIOS keyboard typematic repeats step one tile.
// Self-contained 8086 COM source, assembled by the existing real NASM backend.
export function generateDOSWorld({world, pixels, signalCount, exit, tilePixels}) {
  const tiles = world?.tiles;
  if (!Array.isArray(tiles) || tiles.length !== 192 || tiles.some(t => !Number.isInteger(t) || t < 0 || t > 3)) throw new Error('DOS world needs 192 tiles (0–3).');
  if (!Number.isInteger(world.start) || world.start < 0 || world.start >= 192 || tiles[world.start] !== 0) throw new Error('DOS player must start on a floor tile.');
  const signals = tiles.filter(t => t === 2).length;
  if (signals < 1 || signals > 16 || tiles.filter(t => t === 3).length !== 1) throw new Error('DOS world needs 1–16 signals and one exit.');
  if (signalCount !== undefined && signalCount !== signals) throw new Error('Signal count does not match world.');
  if (exit !== undefined && exit !== tiles.indexOf(3)) throw new Error('Exit does not match world.');
  if (!Array.isArray(tilePixels) || tilePixels.length !== 6 || tilePixels.some(t => t.length !== 64 || Array.from(t).some(p => !Number.isInteger(p) || p < 0 || p > 3))) throw new Error('DOS needs six 8×8 four-colour tiles.');
  const palette = [0, 3, 10, 15];
  const art = tilePixels.map(tile => Array.from({length:256}, (_, i) => palette[tile[(i >> 5) * 8 + ((i & 15) >> 1)]]));
  return `bits 16
cpu 8086
org 0x100
; Arrow keys move. BIOS typematic repeats are accepted as additional steps.
; Z restarts, Escape returns to DOS. Collect every signal, then enter exit.
start:
 push cs
 pop ds
 cld
 mov ax,0x13
 int 0x10
 mov ax,0xa000
 mov es,ax
reset:
 mov si,original_map
 mov di,map
 mov cx,192
.copy:
 mov al,[si]
 mov [di],al
 inc si
 inc di
 loop .copy
 mov word [player],${world.start}
 mov byte [remaining],${signals}
 mov byte [won],0
 call render
input:
 xor ah,ah
 int 0x16
 cmp al,27
 jne .not_quit
 mov ax,3
 int 0x10
 mov ax,0x4c00
 int 0x21
.not_quit:
 cmp al,'z'
 je reset
 cmp al,'Z'
 je reset
 cmp byte [won],0
 jne input
 mov bx,[player]
 cmp ah,0x48
 je up
 cmp ah,0x50
 je down
 cmp ah,0x4b
 je left
 cmp ah,0x4d
 je right
 jmp input
up:
 cmp bx,16
 jb input
 sub bx,16
 jmp move
down:
 cmp bx,176
 jae input
 add bx,16
 jmp move
left:
 test bl,15
 jz input
 dec bx
 jmp move
right:
 mov ax,bx
 and ax,15
 cmp ax,15
 je input
 inc bx
move:
 mov al,[map+bx]
 cmp al,1
 je input
 cmp al,3
 jne .not_exit
 cmp byte [remaining],0
 jne input
 mov byte [won],1
.not_exit:
 cmp al,2
 jne .not_signal
 mov byte [map+bx],0
 dec byte [remaining]
.not_signal:
 mov [player],bx
 call render
 jmp input

; A full tile redraw keeps restart, collections and exit art deterministic.
render:
 xor bp,bp
.next:
 mov bx,bp
 xor ax,ax
 mov al,[map+bx]
 cmp al,3
 jne .tile
 cmp byte [remaining],0
 jne .tile
 inc ax
.tile:
 cmp bp,[player]
 jne .art
 mov ax,5
.art:
 mov ah,al
 xor al,al
 mov si,tile_art
 add si,ax
 mov ax,bp
 mov bx,16
 xor dx,dx
 div bx
 ; AX=row, DX=column. Destination = row*5120 + column*16 +32.
 mov bx,5120
 mul bx
 mov di,ax
 mov ax,bp
 and ax,15
 mov cl,4
 shl ax,cl
 add di,ax
 add di,32
 mov dx,16
.row:
 mov cx,16
 rep movsb
 add di,304
 dec dx
 jnz .row
 inc bp
 cmp bp,192
 jb .next
 ; Status strip: one green 16-pixel segment per remaining signal.
 mov di,61440
 xor ax,ax
 mov cx,2560
 rep stosb
 mov di,61472
 cmp byte [won],0
 jne .victory
 xor cx,cx
 mov cl,[remaining]
 shl cx,1
 shl cx,1
 shl cx,1
 shl cx,1
 mov al,10
 rep stosb
 ret
.victory:
 mov al,15
 mov cx,256
 rep stosb
 ret
player: dw ${world.start}
remaining: db ${signals}
won: db 0
original_map: db ${tiles.join(',')}
map: times 192 db 0
tile_art:
${art.map(tile => ' db '+tile.join(',')).join('\n')}
`;
}
