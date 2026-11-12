"""Deterministic, documented DASM-to-ca65 adaptation of pinned upstream source."""
from pathlib import Path
import hashlib, re, json

ROOT = Path(__file__).resolve().parent
UPSTREAM = ROOT / 'upstream'
OUT = ROOT / 'project'
REPOSITORY = ROOT.parents[2]
EDITOR_SOURCE = REPOSITORY / 'src/examples/library/2048-2600.asm'
OUT.mkdir(exist_ok=True)
EXPECTED = {
    '2048.asm': '7a1f797f672f1b5ee5f64a2d0300da4fcf0fd110',
    'graphics.asm': '1a0123c6569437133ba3d8f84e7957da4ee2c7a9',
    'LICENSE': 'b2abb55904a1a7dcb35ce431327a7af7a25413bd',
    'README.md': '4c1cc10983fcf4d31158ed1618b65fd1982d527b',
}
for name, expected in EXPECTED.items():
    data = (UPSTREAM / name).read_bytes()
    actual = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
    assert actual == expected, (name, expected, actual)

# Independently enumerated numeric hardware addresses, not copied vcs.h text.
HARDWARE = '''; Atari 2600 TIA and RIOT register addresses.
VSYNC = $00
VBLANK = $01
WSYNC = $02
NUSIZ0 = $04
NUSIZ1 = $05
COLUP0 = $06
COLUP1 = $07
COLUPF = $08
COLUBK = $09
CTRLPF = $0A
PF0 = $0D
PF1 = $0E
PF2 = $0F
RESP0 = $10
RESP1 = $11
AUDC0 = $15
AUDC1 = $16
AUDF0 = $17
AUDF1 = $18
AUDV0 = $19
AUDV1 = $1A
GRP0 = $1B
GRP1 = $1C
HMP0 = $20
HMP1 = $21
VDELP0 = $25
VDELP1 = $26
HMOVE = $2A
INPT4 = $0C
INPT5 = $0D
SWCHA = $0280
SWCHB = $0282
INTIM = $0284
TIM64T = $0296
'''
source = (UPSTREAM / '2048.asm').read_text()
graphics = (UPSTREAM / 'graphics.asm').read_text()
assert source.splitlines()[1051].strip() == 'lda #'
source = re.sub(r'^\s*PROCESSOR 6502\s*$', '.setcpu "6502"', source, flags=re.M)
source = re.sub(r'^\s*INCLUDE "vcs.h"\s*$', HARDWARE, source, flags=re.M)
source = re.sub(r'^\s*ORG \$F800.*$', '.segment "CODE"\n.res $800, $FF ; Place original 2 KiB body at $F800 in the 4 KiB cartridge.', source, flags=re.M)
source = re.sub(r'^\s*INCLUDE "graphics.asm"[^\n]*$', lambda _: '; BEGIN unchanged upstream graphics.asm\n' + graphics + '; END upstream graphics.asm', source, flags=re.M)
source = re.sub(r'(?m)^(\s*)REPEAT\b', r'\1.repeat', source)
source = re.sub(r'(?m)^(\s*)REPEND\b', r'\1.endrepeat', source)
source = re.sub(r'(?m)^\s*ORG \$FFFA\s*$', '.segment "VECTORS"', source)
source = re.sub(r'(?m)^\s*END\s*$', '; ca65 end of program', source)
source = re.sub(r'(?m)^(\s*)lda #\s*$', r'\1lda #0 ; Explicit operand for malformed upstream line 1052; A is overwritten before use.', source)
header = '''; 2048 2600 by Carlos Duarte do Nascimento (Chester), 2014.
; Original 2048 game Copyright (c) 2014 Gabriele Cirulli.
; Adapted for SECOND LIFE's real ca65/ld65 and 6502.ts Atari 2600 path.
; Upstream: https://github.com/chesterbr/2048-2600
; Pinned commit: 35de3c1b3b7bc4c3aadc8cf7fe630050a6984761
; See LICENSING.md for exact transformations and preserved upstream files.
; Try: change ScoreColor = $28 to ScoreColor = $C8, then rebuild.
'''
full = header + source
(ROOT / 'main-full-comments.asm').write_text(full)
# Editor version drops explanatory comments only; keeps all code and the entire
# MIT grant including the additional source-level Gabriele Cirulli attribution.
license_notice = source[source.index('; The MIT License (MIT)'):]
lines = []
for line in source.splitlines():
    code = line.split(';', 1)[0].rstrip()
    if code.strip(): lines.append(code)
compact = header + '\n'.join(lines) + '\n\n' + license_notice
assert compact.isascii()
assert len(compact.encode()) <= 32768
(OUT / 'main.asm').write_text(compact)
EDITOR_SOURCE.parent.mkdir(parents=True, exist_ok=True)
EDITOR_SOURCE.write_text(compact)
(OUT / 'LICENSE.txt').write_bytes((UPSTREAM / 'LICENSE').read_bytes())
print(json.dumps({'fullBytes': len(full.encode()), 'editorBytes': len(compact.encode()), 'editorSha256': hashlib.sha256(compact.encode()).hexdigest()}, indent=2))
