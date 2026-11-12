#!/usr/bin/env python3
"""Deterministically adapt the pinned MIT TMPx source to the shipped ca65 editor.

Only assembler syntax, startup framing and an editable colour constant change.
The compact form removes comments/whitespace and encodes repeated data bytes with
.res; the test compares its executable bytes with the fully commented port.
"""
from pathlib import Path
import argparse
import re
import hashlib

ROOT=Path(__file__).resolve().parents[1]/'src/games/c64-wild-snake-boa'
PIN='e2393669b9b93e4d680b62423e2efae1282695b7'
IMPLIED={'rts','inx','iny','dex','dey','pha','pla','txa','tay','tax','tya','clc','sec','sed','cld','nop','lsr','asl','sei','cli'}
HEADER='''; Wild Snake Boa by Tobiasz Stamborski (2021). SPDX-License-Identifier: MIT
; ca65 adaptation for Second Life. Retain LICENSE.txt and LICENSING.md.
; FIRST EDIT: change TITLE_COLOR=1 to TITLE_COLOR=7, rebuild, watch the snake.
; Space starts. Arrow keys steer on joystick port 2. Avoid walls and your tail.
TITLE_COLOR=1
'''


def adapt(source, compact=False):
    before,rest=source.split('    *=$801',1)
    source=before+'.segment "CODE"\n.org $080d\njmp init\n'+rest[rest.index('init\n'):]
    source=source.replace('    lda #1\n    sta $d027','    lda #TITLE_COLOR\n    sta $d027',1)
    lines=[]
    for raw in source.splitlines():
        code,separator,comment=raw.partition(';')
        line=code.strip()
        if line.startswith('.offs'): continue
        if line.startswith('*='): line='.res '+line[2:]+'-*,0'
        if line=='.block': line='.scope'
        if line=='.bend': line='.endscope'
        if line.startswith('.screen '):
            value=re.fullmatch(r'.screen\s+"([^"]*)"',line).group(1)
            line='.byte '+','.join(str(ord(c.upper())&63 if c.isalpha() else ord(c)) for c in value)
        if re.fullmatch(r'\w+',line) and line.lower() not in IMPLIED: line+=':'
        if compact and line.startswith('.byte '):
            values=[x.strip() for x in line[6:].split(',')]
            values=[str(int(v[1:],16) if v.startswith('$') else int(v)) for v in values]
            pieces=[]
            pending=[]
            i=0
            while i<len(values):
                end=i+1
                while end<len(values) and values[end]==values[i]: end+=1
                if end-i>=5:
                    if pending: pieces.append('.byte '+','.join(pending)); pending=[]
                    pieces.append('.res '+str(end-i)+','+values[i]); i=end
                else: pending.append(values[i]); i+=1
            if pending: pieces.append('.byte '+','.join(pending))
            line='\n'.join(pieces)
        if compact:
            line=re.sub(r'\s*=\s*','=',line)
            if line: lines.append(line)
        else:
            if separator: line+=(' ' if line else '')+';'+comment
            lines.append(line)
    return HEADER+'\n'.join(lines)+'\n'


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    original=(ROOT/'upstream/snake.s').read_bytes()
    assert hashlib.sha1(b'blob '+str(len(original)).encode()+b'\0'+original).hexdigest()==PIN,'Upstream source pin differs'
    for name,compact in [('main.asm',True),('annotated.asm',False)]:
        content=adapt(original.decode(),compact).encode()
        if compact:
            assert content.isascii() and len(content)<=32768
        if args.check: assert (ROOT/name).read_bytes()==content, name+' is not reproducible'
        else: (ROOT/name).write_bytes(content)
        print(name,len(content),hashlib.sha256(content).hexdigest())

if __name__=='__main__': main()
