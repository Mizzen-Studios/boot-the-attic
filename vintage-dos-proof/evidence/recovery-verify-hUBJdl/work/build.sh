#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p build evidence
# .arch i8086 rejects instructions unavailable on an original 8086 CPU.
as --32 -o build/PROOF.o src/PROOF.S
ld -m elf_i386 -T src/com.ld -Map=evidence/linker.map -o build/PROOF.COM build/PROOF.o
code_end=$(nm build/PROOF.o | awk '$3 == "code_end" { print $1 }')
stop=$((0x100 + 0x$code_end))
objdump -D -b binary -m i8086 --adjust-vma=0x100 --stop-address="$stop" build/PROOF.COM > evidence/disassembly.txt
sha256sum src/PROOF.S src/com.ld build/PROOF.COM > evidence/SHA256SUMS
{
    date -u '+UTC: %Y-%m-%dT%H:%M:%SZ'
    as --version | head -1
    ld --version | head -1
    printf 'COM bytes: '
    wc -c < build/PROOF.COM
    printf '\n'
    cat evidence/SHA256SUMS
} > evidence/build.txt
python3 tests/verify_binary.py
