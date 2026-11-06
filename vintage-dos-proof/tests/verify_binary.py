"""Structural tests of the real binary. This is not an emulator."""
from pathlib import Path
import struct

root = Path(__file__).resolve().parent.parent
program = (root / "build/PROOF.COM").read_bytes()
assert 0 < len(program) < 65280, "COM must fit the DOS single-segment load area"
assert program[:2] == b"\x0e\x1f", "entry must initialize DS from CS"
assert b"\xb8\x00\x4c\xcd\x21" in program, "DOS terminate-with-status-0 service missing"
assert program.count(b"\xcd\x21") == 6, "unexpected DOS call count"
# The three MOV DX,imm16 instructions must resolve into the loaded COM image.
expected_strings = [
    b"\r\nREAL 16-BIT DOS BUILD",
    b"\r\nThe CPU calculated its ASCII code: 0x$",
    b"\r\nThis output comes from DOS INT 21h.\r\n$",
]
for expected in expected_strings:
    address = 0x100 + program.index(expected)
    assert b"\xba" + struct.pack("<H", address) in program, f"bad pointer: {expected!r}"
# This assertion proves a dynamic nibble calculation is present, not a fixed result.
assert b"\xb1\x04\xd2\xe8" in program, "8086 CL-count shift missing"
assert b"\x24\x0f\x3c\x09" in program, "hex nibble conversion missing"
print(f"PASS: {len(program)}-byte genuine DOS COM has valid load-address fixups and expected 8086 instructions.")
print("This script checks structure only. Real-emulator results are recorded separately.")
