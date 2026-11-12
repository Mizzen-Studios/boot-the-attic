#!/usr/bin/env python3
"""Flatten the pinned MIT snek.nes source for Second Life's ca65 NROM compiler.

Uses Python's standard library only. It does not execute upstream build tools.
Bitmap palette indices become NES two-bit CHR values; original files are retained.
"""
from pathlib import Path
import re
import struct
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
UP = HERE / 'upstream'

def tiles(name):
    raw = (UP / 'images' / name).read_bytes()
    assert raw[:2] == b'BM'
    offset, = struct.unpack_from('<I', raw, 10)
    width, height = struct.unpack_from('<ii', raw, 18)
    bits, = struct.unpack_from('<H', raw, 28)
    compression, = struct.unpack_from('<I', raw, 30)
    assert bits in (4, 8) and compression == 0 and height > 0
    stride = ((width * bits + 31) // 32) * 4
    rows = []
    for y in range(height):
        row = raw[offset + (height - 1 - y) * stride:][:stride]
        rows.append(list(row[:width]) if bits == 8 else [(row[x//2] >> (4 if x%2 == 0 else 0)) & 15 for x in range(width)])
    result = []
    for y in range(0, height, 8):
        for x in range(0, width, 8):
            pixels = [rows[y+dy][x+dx] for dy in range(8) for dx in range(8)]
            encoded = bytes(sum(((pixels[dy*8+dx] >> bit) & 1) << (7-dx) for dx in range(8)) for bit in (0, 1) for dy in range(8))
            result.append((encoded, (pixels[0] // 4) % 4))
    return result

def bytes_asm(data):
    lines, pending = [], []
    def flush():
        if pending:
            lines.append('.byte ' + ','.join(str(b) for b in pending))
            pending.clear()
    i = 0
    while i < len(data):
        j = i + 1
        while j < len(data) and data[j] == data[i]: j += 1
        if j-i >= 3:
            flush()
            lines.append(f'.res {j-i},${data[i]:02X}')
            i = j
        else:
            pending.append(data[i]); i += 1
            if len(pending) == 32: flush()
    flush()
    return '\n'.join(lines)

def compact_table(name, directive):
    values = re.findall(r'\$(?:[0-9a-fA-F]+)|\b\d+\b', (UP/name).read_text())
    values = [str(int(v[1:],16)) if v.startswith('$') else v for v in values]
    return '\n'.join(directive + ' ' + ','.join(values[i:i+32]) for i in range(0, len(values), 32))

def main():
    body = (UP/'main.asm').read_text()
    body = body[body.index('.feature'):]
    body = body.replace('.segment "OAM"', '.segment "BSS"\nOamStart:')
    body = body.replace('.segment "PLAYFIELD" ; starts at $400', '.res $200-(*-OamStart)\n; Playfield remains at $0400, matching the original lookup tables.')
    body = body.replace('.segment "VECTORS0"', '.segment "VECTORS"')
    body = body.replace('.segment "PAGE0"', '.segment "CODE"')
    start, end = body.index('.segment "CHR0"'), body.index('SpriteId =')
    body = body[:start] + body[end:]
    body = body.replace('.segment "CHR1"', '')
    body = body.replace('.feature addrsize\n', '').replace('.feature leading_dot_in_identifiers\n', '')
    body = body.replace('SPEED = 10', 'SPEED = 10\nFIELD_COLOR = $09')
    body = body.replace('.byte $19, $09, $17, $27', '.byte $19, FIELD_COLOR, $17, $27')
    # Reset transient state on a new game, and restore the upstream decimal
    # counter call which was commented out in the pinned revision.
    body = body.replace('GameReset:', 'GameReset:\n    lda #0\n    sta Survive\n    sta Elongate\n    sta Collided')
    body = body.replace('    sta TmpY\n    ;jmp BinToDec\n    rts', '    sta TmpY\n    jmp BinToDec')
    body = body.replace('    lda Countdown+1\n    sbc #1', '    lda Countdown+1\n    sbc #0')
    replacements = {
        'utils.asm': (UP/'utils.asm').read_text(),
        'rand.inc': compact_table('rand.inc', '.word'),
        'coords.inc': compact_table('coords.inc', '.byte'),
    }
    map_values = [max(0, int(x.strip())-1) for x in ET.parse(UP/'layouts/playfield.tmx').find('.//data').text.split(',')]
    replacements['playfield.i'] = bytes_asm(map_values)
    background = tiles('background-tiles.bmp')
    unique, ids, palettes = [], [], []
    for encoded, pal in background:
        if encoded not in unique: unique.append(encoded); palettes.append(pal)
        ids.append(unique.index(encoded))
    assert len(unique) == 11
    mt = ['.word '+','.join(f'Meta{i}' for i in range(11))]
    for i in range(11):
        src = [i*2, i*2+1, i*2+22, i*2+23]
        pal = palettes[ids[src[0]]]
        assert all(palettes[ids[j]] == pal for j in src)
        mt.append(f'Meta{i}: .byte 2,2,{pal},4,' + ','.join(str(ids[j]+128) for j in src))
    replacements['background-tiles.i'] = '\n'.join(mt)
    for name, text in replacements.items():
        body = body.replace(f'.include "{name}"', text)
    # Compact comments and whitespace, while retaining exact upstream sources
    # alongside this editable source and including the full MIT grant below.
    body = '\n'.join(line.split(';')[0].strip() for line in body.splitlines())
    body = re.sub(r'\n{2,}', '\n', body).strip()
    body = body.replace('AddressPointer', 'Pointer')
    assert '.include ' not in body and '.incbin ' not in body
    chr_data = b''.join(x[0] for x in tiles('snek.bmp')[:32])
    chr_data += b''.join(x[0] for x in tiles('font.bmp')[32:128])
    chr_data += b''.join(unique) + bytes((16-len(unique))*16)
    chr_data += bytes([0xCC]) * (0xF00-len(chr_data))
    chr_data += b''.join(x[0] for x in tiles('font.bmp')[240:256])
    chr_data += bytes([0xCC]) * 0x1000
    assert len(chr_data) == 8192
    license = (UP/'LICENSE.md').read_text()
    header = '; SNEK, by Zorchenhimer. MIT-licensed existing homebrew game.\n'
    header += '; Upstream: https://github.com/zorchenhimer/nes-snek\n'
    header += '; Pinned commit: cb18007c9194b7ff579353115c26091f319806ef\n'
    header += '; Second Life adaptation: single-file iNES NROM-256; original code/art.\n'
    header += '; Enter: start/pause/restart. Arrow keys: turn. Eat food, avoid walls/self.\n'
    header += '; Experiment: change FIELD_COLOR from $09 to $0C; rebuild.\n'
    header += '; SPEED is frames per movement. Larger values mean a slower snake.\n'
    header += '; Bitmap assets are inlined below; no external files or runtime library.\n'
    header += '; Adaptation and reset/counter fixes are assistant-authored, MIT.\n;\n'
    header += '\n'.join('; '+line for line in license.splitlines())+'\n\n'
    header += '.segment "HEADER"\n.byte $4E,$45,$53,$1A,2,1,1,0\n.res 8,0\n'
    source = header + body + '\n.segment "CHARS"\n' + bytes_asm(chr_data) + '\n'
    source.encode('ascii')
    assert len(source.encode()) <= 32768, len(source.encode())
    (HERE/'main.asm').write_text(source)
    (HERE/'LICENSE.txt').write_text(license)
    print(f'main.asm: {len(source.encode())} bytes; CHR: {len(chr_data)} bytes')

if __name__ == '__main__': main()
